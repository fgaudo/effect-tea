// `rehearse` plays the program on a store of the engine (`Engine.store`), through the handle the run makes (`partsOf`
// in `run.ts`): `init`, the view models and the thunk that applies a message are the run's. The store applies each
// message in the call that gives it, and runs no effect: a command waits in the ledger until a `run` takes it and runs
// it to its answer, in a fiber of its own, which that call forks, awaits and alone stops, as the run's fiber of a
// command is (`runFirst`), and a subscription's message is one the test hears. The scenario is played in the fiber of
// whoever runs the tool, and plays the program: every order in which messages and answers may arrive is a sequence of
// its calls, and a call waits on no fiber but its command's. There is no fiber of effects, no job and no end of an
// engine, and so nothing that an end, a death or an interruption must cut: a call made after a defect fails with it,
// and a call interrupted stops the command it was running.
import * as Arr from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import type * as Scope from "effect/Scope"
import { type Decided, endedWith, fromDispatch, fromParent, type Generation, type Source } from "../core.ts"
import * as Engine from "../engine.ts"
import { type AnyProgram, type FlagsOption, type Program, runCommandOf } from "../program.ts"
import { partsOf, readEach } from "../run.ts"
import { commandFiber, makeDeaths, stopping } from "../shell.ts"
import { failure, type Names } from "./failure.ts"
import * as Ledger from "./ledger.ts"

/**
 * A rehearsal of a program, which its scenario plays step by step.
 *
 * Nothing reaches `update` by itself: each message comes through one of these calls.
 *
 * A program without commands or events leaves `Command` or `Event` as `never`. `run` and `runAll` ask for
 * `CommandServices`, the services that its commands need.
 *
 * - A call applies its message at once, whole. When it returns, its state, its view model and its events show, and its
 *   commands are pending.
 * - The scenario plays the rehearsal, one call after another. A call made from another fiber, forked or detached, is
 *   unspecified, and so is a call that is interrupted.
 * - A defect of the program stops the program at once, as it ends the run, and the scenario goes on. The call that met
 *   the defect fails with it. From then on `send`, `tell`, `run`, `runAll`, `hear` and `viewModel` fail with it.
 *   `state`, `pending`, `events` and `ignored` stay readable.
 *
 * @example
 * ```ts
 * yield* rehearsal.runAll
 * expect(yield* rehearsal.ignored).toEqual([])
 * ```
 *
 * @see The guide, "Testing tools".
 */
export type Rehearsal<
  State,
  ViewModel,
  Message,
  Command = never,
  Event = never,
  CommandServices = never,
  External = never
> = {
  /** The current state. */
  readonly state: Effect.Effect<State>
  /** The view model of the current state. */
  readonly viewModel: Effect.Effect<ViewModel>
  /**
   * Applies the message `select` finds on the current view model, as a control drawn from it would send it.
   *
   * It sends only what the current view model shows. It fails the test when `select` finds nothing, or when `update`
   * rejects the message.
   *
   * @see The guide, "Testing tools".
   */
  readonly send: (select: (viewModel: ViewModel) => Opt.Option<Message>) => Effect.Effect<void>
  /**
   * Tells the program an external message, as its parent does: the `external` of the program answers it. A program
   * without external messages takes none.
   *
   * @see The guide, "Testing tools".
   */
  readonly tell: (message: External) => Effect.Effect<void>
  /**
   * The commands the program started that have not run yet, oldest first. A message's commands are pending once the
   * call that applied it returns.
   *
   * @see The guide, "Testing tools".
   */
  readonly pending: Effect.Effect<ReadonlyArray<Command>>
  /**
   * Runs a pending command that `select` matches, applies its message, and returns the command.
   *
   * - It runs the oldest pending command that `select` matches. It fails the test when `select` matches nothing.
   * - The command runs through the program's `runCommand`, with the services provided, in a scope of its own, closed
   *   before its answer is applied. It returns once the answer is applied.
   * - An answer that `update` rejects is listed in `ignored`.
   *
   * @see The guide, "Testing tools".
   */
  readonly run: (
    select: (command: Command) => boolean
  ) => Effect.Effect<Command, never, Exclude<CommandServices, Scope.Scope>>
  /**
   * Runs the pending commands, and those they start, until none is left.
   *
   * It runs the oldest pending command again and again, as `run` does, until none is left. An answer that `update`
   * rejects is listed in `ignored`.
   *
   * @see The guide, "Testing tools".
   */
  readonly runAll: Effect.Effect<void, never, Exclude<CommandServices, Scope.Scope>>
  /**
   * Applies a message as the subscription under the key `select` matches would send it. The rehearsal runs no
   * subscription.
   *
   * - `select` is given each key of the current state, as the listing that started its subscription gave it. A key of a
   *   child's subscriptions names the child and its instance, as its parent lists it:
   *   `{ _tag: 'Row', id, instance, key: 'ticks' }`.
   * - It fails the test when `select` matches no key, or more than one, and with what `select` throws.
   * - The test answers for what it says was heard, and for whether the subscription had ended.
   * - A message that `update` rejects is listed in `ignored`.
   *
   * @param select - Whether a key is the one the test hears, as `(key) => key === 'ticks'`, or
   * `(key) => Equal.equals(key, { _tag: 'Clock', instance: 1, key: 'ticks' })` to compare by value, as the run does.
   * @param message - What the subscription sends, as a message of the program.
   *
   * @see The guide, "Testing tools".
   */
  readonly hear: (select: (key: unknown) => boolean, message: Message) => Effect.Effect<void>
  /** The events the program raised for the program's parent, in order. */
  readonly events: Effect.Effect<ReadonlyArray<Event>>
  /**
   * The messages of commands and subscriptions that `update` rejected, in order: an answer that came when the state
   * had moved on, a subscription's message about something no longer there.
   */
  readonly ignored: Effect.Effect<ReadonlyArray<Message>>
}

// The rehearsal itself: `rehearse`, below, gives it its types (`Commanded`).
const rehearsing = Effect.fnUntraced(function*<
  State,
  ViewModel,
  Message,
  Command = never,
  Event = never,
  CommandServices = never,
  SubscriptionServices = never,
  A = unknown,
  E = never,
  R = never,
  Flags = never,
  Key = never,
  External = never
>(
  program: Program<{
    state: State
    viewModel: ViewModel
    message: Message
    command: Command
    commandServices: CommandServices
    subscriptionServices: SubscriptionServices
    event: Event
    flags: Flags
    key: Key
    external: External
  }>,
  scenario: (
    rehearsal: Rehearsal<State, ViewModel, Message, Command, Event, CommandServices, External>
  ) => Effect.Effect<A, E, R>,
  // `rehearse` gives the options of a program with flags alone.
  { flags }: Readonly<{ flags?: Flags }> = {}
): Effect.fn.Return<A, E, R> {
  type CommandNeeds = Exclude<CommandServices, Scope.Scope>
  // The register of the run: what the thunk and the commands die of, the program's defects and what is thrown outside
  // every function of the program alike, as the run keeps them. The tool's own failures of a call (nothing to send, a
  // control that does nothing) fail the call, and are no defect. The rehearsal fails with what is recorded at its end,
  // and what the test asks for after the first defect fails with it, as nothing happens in a run that died.
  const register = makeDeaths(() => true)
  // What a call fails with once the program has died: the defects, in the order they were recorded.
  const failed = (): Opt.Option<Effect.Effect<never>> => {
    const dies = register.all()
    return Arr.isReadonlyArrayNonEmpty(dies) ? Opt.some(Effect.failCause(Cause.fromReasons<never>(dies))) : Opt.none()
  }
  // The check of the register and what a call does are one thunk, since the scheduler may yield at any other operation:
  // it is the only check of the register, and after a defect `decide` is not called.
  const call = <A, E, R>(decide: () => Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.suspend(() => Opt.getOrElse(failed(), decide))
  // The handle the run makes, `init` called with the flags and a defect of it recorded in `'init'`, over a store. An
  // `init` that threw leaves no store: the rehearsal fails with the register.
  const { app, engine: store, first } = partsOf(
    program,
    { flags },
    register,
    Engine.store<State, Message | External, Command, Key, Event>
  )
  if (store === undefined) return yield* call(() => Effect.never)
  // There is no renderer: the rehearsal reads the view model of each state through the handle, as `drive` does, so that
  // the view model of each new state is made in the thunk that makes the state, and the first whatever the first keys
  // did, and a defect of `makeViewModel` is recorded where it is read, in `'render'`, the step going on whole.
  readEach(app, () => undefined)
  yield* call(() => Effect.void)
  const runCommand = runCommandOf(program)
  const pendingOf = () => Ledger.pendingOf(ledger).map(({ command }) => command)
  // Written by the thunks of the calls alone, each in one transition (`ledger.ts`).
  let ledger = Ledger.owe(Ledger.start<Decided<Command>>(), first)
  // Added to in place, and copied as they are read: a copy at each message would make a long test quadratic.
  const events: Array<Event> = []
  const ignored: Array<Message | External> = []
  // In the thunk of a call: a message given to the store, and what the call ends with. The step is the store's, whole
  // as `send` returns: what it came to is listed here, its commands pending from this thunk on, and the call ends with
  // the defects where the step met one. A step that came to nothing died, of `update` or of `subscriptions`, which the
  // store recorded where it happened, or the program had died before it, under an answer. A defect of a later view
  // model is recorded where the listener reads it, and the step goes on whole: the call that applied it fails with the
  // defect all the same. A scenario has no way into a step, so no message waits behind another. A message that `update`
  // rejects ends the call with `rejected`, where it is given, and is listed in `ignored` where it is not.
  const applying = (
    source: Source<Key>,
    message: Message | External,
    rejected?: () => Effect.Effect<void>
  ): Effect.Effect<void> => {
    const arrived = store.send(message, source)
    if (Opt.isNone(arrived)) {
      return Opt.getOrElse(
        failed(),
        () => Effect.die(new Error("A message a tool gave the store came to nothing: a bug of effect-tea"))
      )
    }
    const step = arrived.value
    switch (step._tag) {
      // No call gives the store a message whose start is no longer active: `hear` finds its key in the current state,
      // in the thunk that applies its message.
      case "Dropped":
        return Effect.void
      case "Ignored":
        if (rejected !== undefined) return rejected()
        ignored.push(message)
        break
      case "Applied":
        events.push(...step.events)
        ledger = Ledger.owe(ledger, step.decided)
    }
    return Opt.getOrElse(failed(), () => Effect.void)
  }
  // What the test sends fails with, where `update` rejected it.
  const doesNothing = (message: Message) => () =>
    Effect.die(
      failure(({ tags }) =>
        `update rejected ${
          tags(message)
        }, which the view model of the same state shows: a control that does nothing. A tap on a view model drawn before is `
        + "a message applied to a later state: test it with applyAll, or with update itself."
      )
    )
  // Selected on the view model of the state it applies to, in the thunk that applies it.
  const send = (select: (viewModel: ViewModel) => Opt.Option<Message>) =>
    call(() => {
      const viewModel = app.viewModel()
      return Opt.match(select(viewModel), {
        onNone: () => Effect.die(new Error("The view model does not show what the test sends", { cause: viewModel })),
        onSome: (message) => applying(fromDispatch, message, doesNothing(message))
      })
    })
  // In a thunk: the one key of the current state that `select` matches, as the program listed it, with its start, or
  // the effect the call ends with. What `select` throws is the test's, and fails the call.
  const startOf = (select: (key: unknown) => boolean): readonly [Key, Generation] | Effect.Effect<never> => {
    const keys = Arr.fromIterable(store.active().keys)
    const matched = keys.filter(([key]) => select(key))
    if (matched.length === 1) return matched[0]!
    return Effect.die(
      matched.length === 0 ? noKeyMatches(Arr.map(keys, ([key]) => key)) : keysMatch(Arr.map(matched, ([key]) => key))
    )
  }
  // In one thunk: the key `select` matches in the current state, and the message applied as its start sends it.
  const hear = (select: (key: unknown) => boolean, message: Message): Effect.Effect<void> =>
    call(() => {
      const found = startOf(select)
      if (Effect.isEffect(found)) return found
      const [key, generation] = found
      return applying({ _tag: "Subscription", key, generation }, message)
    })
  // Calls the program where the call is decided, in the thunk that checks the register: what it throws is a defect of
  // the effect it would have returned, in the site and the scope that effect gets.
  const calling = <A, E, R>(called: () => Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => {
    try {
      return called()
    } catch (defect) {
      return Effect.die(defect)
    }
  }
  // The answer of a command, applied in a thunk of its own once the command's scope has closed. The store checks the
  // register as it applies: an answer that comes once the program has died is applied by nobody.
  const answer = (decided: Decided<Command>) => (message: Message) => Effect.suspend(() => applying(decided, message))
  // Runs the effect that `runCommand` returned for `command` as the run's fiber of a command runs it (`commandFiber`),
  // in a fiber of its own: in a scope of its own, dying in `'command'`, its answer applied once the scope has closed.
  // Only the rehearsal stops that fiber, with the run's mark (`stopping`), as only the run stops a fiber of the
  // program: so the command tells the stop of whoever runs the tool, which is none of its own, from an interruption
  // that the program makes, a defect, and one that the program makes of that fiber reaches no other. The fork, the wait
  // and the stop are in the region of `runFirst`, interruptible in the wait alone: so the effect begins as `runCommand`
  // has been called, as in the run, and an interruption as the call sets up stops the fiber too. The stop of a fiber
  // that has ended does nothing. The fiber is never joined, as the run joins none: what it died of is in the register,
  // and its exit would add the interruptions that it received. So the call fails with how it was interrupted, or with
  // the defects, as every call after a defect does.
  const inOwnFiber = Effect.fnUntraced(function*(
    command: Command,
    running: Effect.Effect<void, never, CommandNeeds>,
    restore: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  ) {
    // oxlint-disable-next-line no-restricted-properties -- the one fork of a rehearsal, a command's own fiber
    const fiber = yield* Effect.forkChild(running, { startImmediately: true })
    // oxlint-disable-next-line no-restricted-properties -- the one wait of a rehearsal, for its command's fiber
    yield* Effect.ensuring(restore(Fiber.await(fiber)), stopping(fiber))
    return yield* Opt.getOrElse(failed(), () => Effect.succeedSome(command))
  })
  // Checks the register, takes the oldest pending command `select` matches, or finds none (`Ledger.take`), and calls
  // `runCommand`, all in one thunk, in a region nothing interrupts but in the wait for the command (`inOwnFiber`). It
  // gives the command, run to its answer, or none.
  const runFirst = (
    select: (command: Command) => boolean
  ): Effect.Effect<Opt.Option<Command>, never, CommandNeeds> =>
    Effect.uninterruptibleMask((restore) =>
      call(() => {
        const taking = Ledger.take(ledger, ({ command }) => select(command))
        if (Opt.isNone(taking)) return Effect.succeedNone
        const [decided, taken] = taking.value
        const { command } = decided
        ledger = taken
        return inOwnFiber(command, commandFiber(register, calling(() => runCommand(command)), answer(decided)), restore)
      })
    )
  const run = (select: (command: Command) => boolean) =>
    Effect.flatMap(
      runFirst(select),
      Opt.match({
        onNone: () =>
          Effect.die(
            failure(({ tags }) => `No pending command matches (pending: ${describeAll(tags, pendingOf())})`)
          ),
        onSome: (command) => Effect.succeed(command)
      })
    )
  // Ends on a take that finds nothing, never on a count of the commands pending made before it.
  const runAll: Effect.Effect<void, never, CommandNeeds> = Effect.flatMap(
    runFirst(() => true),
    (ran) => Opt.isNone(ran) ? Effect.void : runAll
  )
  // What the test reads of the state stays readable once the rehearsal died; what it asks of the program, its view
  // model included, fails.
  const rehearsal: Rehearsal<State, ViewModel, Message, Command, Event, CommandServices, External> = {
    state: Effect.sync(() => store.current()),
    viewModel: call(() => Effect.succeed(app.viewModel())),
    send,
    tell: (message) => call(() => applying(fromParent, message)),
    pending: Effect.sync(pendingOf),
    run,
    runAll,
    hear,
    events: Effect.sync(() => [...events]),
    // None that the parent told: `external` answers each with a step, never with `reject`.
    ignored: Effect.sync(() => [...ignored] as ReadonlyArray<Message>)
  }
  // The scenario runs in the fiber of whoever runs the tool, and forks nothing but the fibers of its commands, which
  // `runFirst` stops. A defect of the program comes first, as the run keeps first what ended it, then what the scenario
  // ended with, or how it was interrupted, but for the defects already among them, by their identity: the read of the
  // register is in a region nothing interrupts but in the scenario, so that an interruption keeps the defects too. A
  // rehearsal that died checks nothing more of its commands.
  const result = yield* Effect.uninterruptibleMask((restore) =>
    Effect.flatMap(Effect.exit(restore(scenario(rehearsal))), (ended) => endedWith(register.all(), ended))
  )
  // A command of a message applied before the end fails the rehearsal: its answer would still arrive.
  const pending = pendingOf()
  if (pending.length > 0) {
    return yield* Effect.die(
      failure(({ tags }) => `Commands still pending when the scenario ended: ${describeAll(tags, pending)}`)
    )
  }
  return result
})

// The errors of a call that name its key, each made in the call's fiber.
const noKeyMatches = (keys: ReadonlyArray<unknown>) =>
  failure((names) =>
    `No key of the current state matches what the test selects: its keys are ${
      keys.length === 0 ? "none" : Arr.map(keys, names.key).join(", ")
    }`
  )

const keysMatch = (keys: ReadonlyArray<unknown>) =>
  failure((names) =>
    `More than one key of the current state matches what the test selects: ${Arr.map(keys, names.key).join(", ")}`
  )

const describeAll = (tags: Names["tags"], values: ReadonlyArray<unknown>) =>
  values.length === 0 ? "none" : values.map(tags).join(", ")

/**
 * Rehearses a program without running it, step by step: the test decides when each message arrives.
 *
 * - It starts from the program's `init`. To start elsewhere, give it the program with another `init`.
 * - It acts through what the current view model shows. Commands wait until the test runs them. It runs no subscription:
 *   a subscription's message is one the test hears.
 * - The test fails when a command is left pending at the end. A command's answer would still arrive, since a command
 *   cannot be cancelled.
 * - Each message applies at once, whole, one at a time.
 * - A command holds nothing once its `run` has returned. When whoever runs the rehearsal interrupts it, the rehearsal
 *   stops the command that is running, and waits for what it releases.
 * - It reads the subscriptions and makes the view model of each new state, as the run and a renderer told of each state
 *   do, and makes the first view model even when the first subscriptions die. So a defect there fails it, as the run
 *   dies of one, and so does a command that the program interrupts, itself or by another fiber.
 * - A defect of the program stops the program at once, as it ends the run, and fails the rehearsal with the
 *   `ProgramDefect` the run dies with, even when the scenario catches it, once the scenario has ended. The defect
 *   comes first in the cause, and the rehearsal checks nothing more of its commands. A defect of the first state, of its
 *   subscriptions or of its view model, fails it before the scenario begins. A test that expects a defect wraps
 *   `rehearse` itself.
 *
 * @param program - The program to rehearse.
 * @param scenario - What the test does, through the {@link Rehearsal} it is given.
 * @param options - `{ flags }`, for a program with flags alone: a program without flags is rehearsed with no options.
 * @returns What `scenario` returns.
 *
 * @example
 * ```ts
 * rehearse(
 *   form,
 *   Effect.fnUntraced(function*(rehearsal) {
 *     yield* rehearsal.send(({ editor }) =>
 *       editor._tag === 'Saving' ? Opt.none() : Opt.some({ ...editor.typed, value: 'Ada' })
 *     )
 *     yield* rehearsal.send(({ editor }) => (editor._tag === 'Named' ? Opt.some(editor.save) : Opt.none()))
 *     expect((yield* rehearsal.viewModel).editor._tag).toBe('Saving')
 *     yield* rehearsal.run((command) => command._tag === 'Save')
 *   }),
 * )
 * ```
 *
 * @see The guide, "Testing tools".
 * @see The guide, "Running".
 */
export const rehearse = <
  P extends AnyProgram,
  State,
  ViewModel,
  Message,
  Command = never,
  Event = never,
  CommandServices = never,
  SubscriptionServices = never,
  A = unknown,
  E = never,
  R = never,
  Flags = never,
  Key = never,
  External = never
>(
  program:
    & P
    & Program<{
      state: State
      viewModel: ViewModel
      message: Message
      command: Command
      commandServices: Commanded<P, CommandServices>
      subscriptionServices: Listened<P, SubscriptionServices>
      event: Event
      flags: Flags
      key: Listened<P, Key>
      external: Told<P, External>
    }>,
  scenario: (
    rehearsal: Rehearsal<
      State,
      ViewModel,
      Message,
      Commanded<P, Command>,
      Event,
      Commanded<P, CommandServices>,
      Told<P, External>
    >
  ) => Effect.Effect<A, E, R>,
  ...options: [Flags] extends [never] ? [] : [options: FlagsOption<NoInfer<Flags>>]
): Effect.Effect<A, E, R> =>
  rehearsing(
    program,
    // `Commanded<P, Command>` is `Command`, which is `never` too where the program has no `runCommand`.
    scenario as (
      rehearsal: Rehearsal<
        State,
        ViewModel,
        Message,
        Command,
        Event,
        Commanded<P, CommandServices>,
        Told<P, External>
      >
    ) => Effect.Effect<A, E, R>,
    ...options
  )

// A program without commands gives `Command` and `CommandServices` nothing to be inferred from, and an alias that
// carries one still unfixed leaves the errors and the services of a scenario written
// `Effect.fnUntraced(function*(rehearsal) { … })` `unknown` wherever it reads `rehearsal`. So each is read through
// the program, whose type is always inferred: `never` when it has no `runCommand`, and otherwise inferred as any type,
// from every piece that names it.
type Commanded<P, T> = P extends { readonly runCommand: unknown } ? T : never
// The same for a program without keys, which gives `Key` and `SubscriptionServices` nothing to be inferred from.
type Listened<P, T> = P extends { readonly listen: unknown } ? T : never
// And for one without external messages.
type Told<P, T> = P extends { readonly external: unknown } ? T : never
