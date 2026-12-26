// `drive` starts the program and runs it: it is told of every state, and reads the view model of each one.
import * as Arr from "effect/Array"
import * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import type * as Scope from "effect/Scope"
import { endedWith } from "../core.ts"
import type { Dispatch } from "../dispatch.ts"
import type { AnyProgram, FlagsOption, Program } from "../program.ts"
import { type App, readEach, type Running, startWith } from "../run.ts"
import { type Deaths, makeDeaths } from "../shell.ts"

/**
 * The user of a program that `drive` runs: it waits for what the view models show, and sends what they show.
 *
 * @example
 * ```ts
 * yield* driver.send((viewModel) => Opt.some(viewModel.increment))
 * const count = yield* driver.waitFor((viewModel) => (viewModel.count === 1 ? Opt.some(viewModel.count) : Opt.none()))
 * ```
 *
 * @see The guide, "Testing tools".
 */
export type Driver<ViewModel, Message, External = never, Event = never> = {
  /** Waits for a view model that `select` maps to `Some`, the current one or a later one, and returns that value. */
  readonly waitFor: <A>(select: (viewModel: ViewModel) => Opt.Option<A>) => Effect.Effect<A>
  /**
   * Waits for a view model on which `select` finds a message, the current one or a later one, and sends it at once, as
   * a control drawn from that view model would: when it returns, `update` has seen the message.
   */
  readonly send: (select: (viewModel: ViewModel) => Opt.Option<Message>) => Effect.Effect<void>
  /** The view model of the current state. After a defect of the program, it fails with the defect. */
  readonly viewModel: Effect.Effect<ViewModel>
  /** The run's own dispatch: for a tap on a view model that the state has moved past since. */
  readonly dispatch: Dispatch<Message>
  /**
   * Tells the program an external message, as whoever starts it does: when it returns, `external` has answered it,
   * unless a defect has stopped the program, which ends `drive`. A program without external messages takes none.
   */
  readonly tell: (message: External) => Effect.Effect<void>
  /**
   * The events the program raised for its parent, in order. A wait looks at the view models alone: an event of a step
   * that leaves the very same state ends none.
   */
  readonly events: Effect.Effect<ReadonlyArray<Event>>
}

/**
 * The options of `drive`, beside `flags` for a program that has them: how long a wait lasts.
 *
 * @example
 * ```ts
 * drive(program, scenario, { patience: '5 seconds' })
 * ```
 *
 * @see The guide, "Testing tools".
 */
export interface DriveOptions {
  /**
   * How long a wait of the scenario lasts before it fails: 2 seconds by default, measured with the real clock, even
   * under Effect's `TestClock`.
   */
  readonly patience?: Duration.Input
}

// What `drive` keeps of the program it reads: the view model it read last, of the current state, a place among the view
// models read for a wait, and what the waits wait on until the next state is current.
type Shown<ViewModel, Message> = Readonly<{
  app: App<ViewModel, Message>
  latest: () => ViewModel
  place: () => Place<ViewModel>
  changed: () => Deferred.Deferred<void>
}>

// A wait's place among the view models read, from the current one: `read` gives each in order, then `None` until the
// next state. A place is let go once its wait ends, however it ends, so that the view models it would read are no
// longer kept.
type Place<ViewModel> = Readonly<{
  read: () => Opt.Option<ViewModel>
  release: () => void
}>

// Plain code: the program started, the handle there before any fiber, so that the driver's dispatch is the program's
// from the scenario's first step, and `init` has been called before it begins, as in `rehearse`. Told of every state,
// `drive` reads the view model of each one, in the listener, on whatever stack made the state, and wakes the waits only
// once the call that applied it has returned, its step done, as the engine offers its jobs (`owe`): so a wait it wakes
// runs outside the step, wherever Effect resumes it, and a `send` it makes is applied before it returns. Nothing else
// wakes the scenario inside a step: `drive` takes no option that hears one. A view model that throws is recorded once,
// in `'render'`, where it is read (`readEach`, as `rehearse` reads them).
const driven = <ViewModel, Message, R, External>(
  starting: (deaths: Deaths, began: () => void) => Running<ViewModel, Message, R, External>
) => {
  // What the program's fibers die of, the defects of `makeViewModel` a read meets included, as `drive` ends with it.
  const deaths = makeDeaths(() => true)
  const running = Deferred.makeUnsafe<void>()
  // The view models read, in order, the latest last: `viewModels[0]` is the one at `oldest`, counted from the first.
  // Those before the latest are kept only while a wait has still to read them: a wait woken by a state may run after
  // another wait woken by it has sent, and so made a later state, and it still looks at the view model that woke it.
  const viewModels: Array<ViewModel> = []
  let oldest = 0
  // Where each wait has read to: the place of the next view model it reads.
  const places = new Set<{ at: number }>()
  const trim = () => {
    let kept = oldest + viewModels.length - 1
    for (const place of places) kept = Math.min(kept, place.at)
    if (kept <= oldest) return
    viewModels.splice(0, kept - oldest)
    oldest = kept
  }
  const place = (): Place<ViewModel> => {
    const held = { at: oldest + viewModels.length - 1 }
    places.add(held)
    return {
      read: () => {
        if (held.at >= oldest + viewModels.length) return Opt.none()
        const viewModel = viewModels[held.at - oldest] as ViewModel
        held.at++
        return Opt.some(viewModel)
      },
      release: () => {
        places.delete(held)
        trim()
      }
    }
  }
  let changed = Deferred.makeUnsafe<void>()
  // Whether a wake of the waits is owed: one for every state made before it is done.
  let told = false
  const wake = () => {
    told = false
    const woken = changed
    changed = Deferred.makeUnsafe<void>()
    Deferred.doneUnsafe(woken, Effect.void)
  }
  // Said once the run has started the effects of the first state, unless the program has died by then: of `init`, of
  // its first keys, of its first view model, or of what the first state started. The check and the notice are one
  // thunk.
  const { app, run, tell, owe } = starting(
    deaths,
    () => {
      if (!deaths.dead()) Deferred.doneUnsafe(running, Effect.void)
    }
  )
  const { first, unsubscribe } = readEach(app, (viewModel) => {
    viewModels.push(viewModel)
    trim()
    if (told) return
    told = true
    owe(wake)
  })
  if (Opt.isSome(first)) viewModels.push(first.value)
  const now: Shown<ViewModel, Message> = {
    app,
    latest: () => viewModels[viewModels.length - 1] as ViewModel,
    place,
    changed: () => changed
  }
  return { deaths, began: Deferred.await(running), now, run, tell, unsubscribe }
}

// The external messages of a program, read through the program, whose type is always inferred: one without them gives
// `External` nothing to be inferred from, and the driver that carried it would leave the scenario's types `unknown`, as
// `rehearse.ts` says of its own.
type Told<P, T> = P extends { readonly external: unknown } ? T : never

// The services that the run `startWith` gives needs, as `run.ts` says where it writes them.
type Needed<Command, CommandServices, Key, SubscriptionServices> = Exclude<
  ([Command] extends [never] ? never : CommandServices) | ([Key] extends [never] ? never : SubscriptionServices),
  Scope.Scope
>

// `drive` itself: `drive`, below, gives it its types (`Told`).
const driving = Effect.fnUntraced(function*<
  State,
  ViewModel,
  Message,
  Command = never,
  CommandServices = never,
  SubscriptionServices = never,
  A = unknown,
  E = never,
  R = never,
  Flags = never,
  Key = never,
  External = never,
  Output = never,
  Event = never
>(
  program: Program<{
    state: State
    viewModel: ViewModel
    message: Message
    command: Command
    commandServices: CommandServices
    subscriptionServices: SubscriptionServices
    flags: Flags
    key: Key
    external: External
    output: Output
    event: Event
  }>,
  scenario: (driver: Driver<ViewModel, Message, External, Event>) => Effect.Effect<A, E, R>,
  // `drive` gives the flags of a program with flags alone.
  { flags, patience = "2 seconds" }: DriveOptions & Readonly<{ flags?: Flags }> = {}
): Effect.fn.Return<A, E, Needed<Command, CommandServices, Key, SubscriptionServices> | R> {
  // Added to in place, and copied as they are read.
  const events: Array<Event> = []
  const { deaths, began, now, run, tell, unsubscribe } = driven<
    ViewModel,
    Message,
    Needed<Command, CommandServices, Key, SubscriptionServices>,
    External
  >((deaths, began) =>
    // The flags alone, and the list of the events: no option of `start` that hears each step.
    startWith(
      program,
      { flags, onEvent: (event) => events.push(event) },
      deaths,
      began
    )
  )
  // The first view model `select` maps to `Some`, the current one or a later one, each read in order from the wait's
  // place: what the waits wait on is taken before the view models are read, in one step, so that no state made in
  // between is missed. The place is taken where nothing interrupts, so that a wait that runs out of patience at once
  // still lets it go.
  const first = <B>(
    { latest, place, changed }: Shown<ViewModel, Message>,
    select: (viewModel: ViewModel) => Opt.Option<B>
  ) => {
    const look = Effect.acquireUseRelease(Effect.sync(place), (at) => {
      const scan: Effect.Effect<B> = Effect.suspend(() => {
        const next = changed()
        for (let viewModel = at.read(); Opt.isSome(viewModel); viewModel = at.read()) {
          const found = select(viewModel.value)
          if (Opt.isSome(found)) return Effect.succeed(found.value)
        }
        return Effect.andThen(Deferred.await(next), scan)
      })
      return scan
    }, (at) => Effect.sync(at.release))
    return look.pipe(
      Effect.timeoutOption(patience),
      // Measured with the real clock: under a `TestClock` that nobody adjusts, a wait would never end.
      Effect.provideService(Clock.Clock, Clock.Clock.defaultValue()),
      Effect.flatMap(Opt.match({
        onNone: () =>
          Effect.die(
            new Error(
              `No view model showed what the test waits for within ${
                Duration.format(Duration.fromInputUnsafe(patience))
              }`,
              { cause: latest() }
            )
          ),
        onSome: Effect.succeed
      }))
    )
  }
  const driverOf = (now: Shown<ViewModel, Message>): Driver<ViewModel, Message, External, Event> => ({
    waitFor: (select) => first(now, select),
    // Selected and sent in one step, in the thunk that looks at the view model, as a handler drawn from that view model
    // sends it: sent once the wait has returned, past its race with the patience, it could find a later state.
    send: (select) => first(now, (viewModel) => Opt.map(select(viewModel), now.app.dispatch)),
    viewModel: Effect.suspend(() => {
      const dies = deaths.all()
      return Arr.isReadonlyArrayNonEmpty(dies)
        ? Effect.failCause(Cause.fromReasons<never>(dies))
        : Effect.succeed(now.latest())
    }),
    dispatch: now.app.dispatch,
    tell: (message) => Effect.sync(() => tell(message)),
    events: Effect.sync(() => [...events])
  })
  // Stopped and awaited however `drive` ends, interrupted by whoever runs it too: its exit holds what the program
  // dies of as it releases what it holds.
  return yield* Effect.uninterruptibleMask(Effect.fnUntraced(function*(restore) {
    // Not `restore(run)`: it would give the run the region of whoever runs `drive`, uninterruptible where that is,
    // when a fiber forked here is interruptible all the same (`Effect.forkChild`).
    const fiber = yield* Effect.forkChild(run)
    // A run that ends first, of a defect, ends `drive`, whatever the scenario was doing.
    const ended = yield* Effect.exit(restore(Effect.raceFirst(
      // The scenario begins once the run has started the effects of the first state, as a user meets a program that
      // runs: a run that ends first ends `drive`, the scenario never begun.
      Effect.flatMap(began, () =>
        // Suspended, so that a scenario that throws before it returns its effect fails here, past nothing of the end.
        Effect.asSome(Effect.exit(Effect.suspend(() => scenario(driverOf(now)))))),
      Effect.as(Fiber.await(fiber), Opt.none())
    )))
    yield* Fiber.interrupt(fiber)
    const stopped = yield* Fiber.await(fiber)
    unsubscribe()
    // What the scenario ended with, or how `drive` was interrupted. Once the run has ended, of a defect as of
    // anything else, what the scenario ended with is dropped. Interrupted, the run dies of what its fibers die of as
    // they release what they hold, as when whoever runs it interrupts it: the defects first, in the order they died.
    const outcome = Exit.isSuccess(ended) ? ended.value : Opt.some(Exit.failCause(ended.cause))
    return yield* endedWith(deaths.all(), Opt.getOrElse(outcome, () => stopped))
  }))
})

/**
 * Runs a program and plays a scenario on its view models, as a user would.
 *
 * - It sends what the view models show, through the run's dispatch. The program's subscriptions run.
 * - It is told of each new state, as a renderer is, and reads the view model of each one. So a defect of
 *   `makeViewModel` fails it, as the run dies of one.
 * - A wait that lasts longer than `patience` fails. `patience` is 2 seconds by default, measured with the real clock.
 *   The error's `cause` is the latest view model.
 * - Time in `drive` is real. A view model may be past when its message arrives, so a rejected message is ignored, as in
 *   a run.
 * - A wait looks at the current view model and at later ones. One that ends once a view model shows a step does not
 *   wait for the step's commands: they start after it, and a scenario that ends there may end the run before they
 *   start.
 * - The program's commands run as soon as they start. To hold a command, give the program a service that waits on a
 *   `Deferred` that the scenario completes.
 * - A view model shows neither that a command has started nor that a subscription has. To wait for one, give the
 *   program a service that completes a `Deferred` when it is called, and await it in the scenario.
 * - To start from another state, give it the program with another `init`.
 * - It lists the events of the program in `events`, and takes no option of `start`, so it hears no step. A test that
 *   hears each step starts the program with `start`, giving it `onApplied`, forks its `run`, and at its end interrupts
 *   that fiber and reads its exit.
 * - When the scenario ends, or when whoever runs `drive` interrupts it, `drive` interrupts the run and waits for it.
 *   It then fails, as the run dies, on a defect of what the program releases as it stops.
 * - A defect of the program fails `drive` with the `ProgramDefect` the run dies with. The defect comes first in the
 *   cause, before what the scenario ended with, a defect of what the program releases too, and also when a wait
 *   matched a view model read before it. A defect of the first state, of its subscriptions or of its view model, fails
 *   it before the scenario begins.
 *
 * @param program - The program to run.
 * @param scenario - What the user, and whoever starts the program, do, through the {@link Driver} it is given.
 * @param options - `flags`, when the program has them, and `patience`.
 * @returns What `scenario` returns, once the program has stopped.
 *
 * @example
 * ```ts
 * const count = yield* drive(
 *   counter,
 *   Effect.fnUntraced(function*(driver) {
 *     yield* driver.send((viewModel) => Opt.some(viewModel.increment))
 *     return yield* driver.waitFor((viewModel) => (viewModel.count === 1 ? Opt.some(viewModel.count) : Opt.none()))
 *   }),
 * )
 * ```
 *
 * @see The guide, "Testing tools".
 * @see The guide, "Running".
 */
export const drive = <
  P extends AnyProgram,
  State,
  ViewModel,
  Message,
  Command = never,
  CommandServices = never,
  SubscriptionServices = never,
  A = unknown,
  E = never,
  R = never,
  Flags = never,
  Key = never,
  External = never,
  Output = never,
  Event = never
>(
  program:
    & P
    & Program<{
      state: State
      viewModel: ViewModel
      message: Message
      command: Command
      commandServices: CommandServices
      subscriptionServices: SubscriptionServices
      flags: Flags
      key: Key
      external: Told<P, External>
      output: Output
      event: Event
    }>,
  scenario: (driver: Driver<ViewModel, Message, Told<P, External>, Event>) => Effect.Effect<A, E, R>,
  ...options: [Flags] extends [never] ? [options?: DriveOptions]
    : [options: DriveOptions & FlagsOption<NoInfer<Flags>>]
): Effect.Effect<A, E, Needed<Command, CommandServices, Key, SubscriptionServices> | R> =>
  driving(program, scenario, ...options)
