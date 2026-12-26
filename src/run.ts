// The run: a program started by plain code, and the effect that runs its effects (`docs/records/store-and-effects.md`).
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Core from "./core.ts"
import type { Dispatch } from "./dispatch.ts"
import type { RunOptions } from "./engine.ts"
import * as Engine from "./engine.ts"
import {
  type AnyProgram,
  type EventsOption,
  externalOf,
  type FlagsOption,
  listenOf,
  type Program,
  runCommandOf,
  startOf
} from "./program.ts"
import { madeKey, type Recorded, recorderKey } from "./recording.ts"
import * as Shell from "./shell.ts"
import type { Step, Update } from "./update.ts"

/**
 * A handle on a program that was started, which a renderer reads.
 *
 * A renderer reads the view model when it draws, and is told of each new state in the call that made it. One that draws
 * later reads the latest view model when it draws.
 *
 * @example
 * ```ts
 * const draw = (app: App<ViewModel, Message>) => {
 *   console.log(app.viewModel().count)
 *   app.dispatch(app.viewModel().increment)
 * }
 * ```
 *
 * @see The guide, "Running".
 * @see The guide, "Writing a bridge".
 */
export interface App<ViewModel, Message> {
  /**
   * The view model of the current state. It is made when it is read, once while that state is the current one, so every
   * read then gives the very same view model. When `makeViewModel` throws, the defect is a defect in `'render'`,
   * recorded once while that state is the current one, and `viewModel()` throws it.
   *
   * @see The guide, "Guarantees".
   */
  readonly viewModel: () => ViewModel
  /**
   * Tells `listener` of each new state, once it is the current one, in the call that made it, and returns what stops
   * it. No listener is told of a rejected message, nor of the very same state. A stop takes effect at once: a listener
   * stopped during a notice is not told of it. One added during a notice is told from the next state. A listener that
   * throws is a defect in `'render'`, and the others are still told of that state.
   *
   * @see The guide, "Running".
   */
  readonly subscribe: (listener: () => void) => () => void
  /**
   * The program's dispatch: it applies the message before it returns, or, where another message is being applied, as
   * in a listener, right after that one. It is the very same function for the whole run.
   *
   * @see The guide, "Running".
   * @see The guide, "View".
   */
  readonly dispatch: Dispatch<Message>
  /**
   * Takes what a renderer threw as it drew, for a defect in `'render'`: from then on the program applies no message,
   * and its run dies of it. It is for a renderer that draws outside a listener, as in a microtask, where nothing of the
   * run calls it. A defect that `viewModel()` threw, of `makeViewModel` or of `init`, is taken as it is, and stays one
   * defect. Once the run has ended, it throws back what the run's cause does not hold.
   *
   * @see The guide, "Running".
   */
  readonly die: (thrown: unknown) => void
}

/**
 * A program started: `app`, the handle a renderer reads, `run`, the effect that runs the program's effects, and, for a
 * program with external messages, `tell`, by which whoever started it tells it one, as its parent.
 *
 * - The handle is made by plain code, with no fiber: `init`, the first state and its keys. A message sent before `run`
 *   starts is applied all the same, and its effects wait for `run`.
 * - `run` starts the subscriptions and the commands of the states, in their order, and dies with the defects of the
 *   program. It never succeeds: whoever runs the program ends it by interrupting `run`.
 * - A program started is run once: a second `run` dies. One whose `run` is interrupted before it begins is as one
 *   never run: its messages are applied with no effect, and it reports no defect. Whether a later `run` of it dies
 *   is unspecified.
 * - Nothing checks that `run` runs. Until it does, no defect is reported: from a defect on, the program applies no
 *   message, and `run` dies of it once it runs.
 * - An `init` that takes flags and throws is a defect in `'init'`: the handle is made all the same, `viewModel()`
 *   throws the defect, and `run` dies of it. The first children of a parent with neither flags nor an `input` start as
 *   `make` makes the parent. A defect in `subscriptions` on the first state is recorded as the program starts too, and
 *   `run` dies of it.
 *
 * @example
 * ```ts
 * const { app, run }: Started<ViewModel, Message> = start(counter)
 * drawInto(root, { app, view })
 * Effect.runPromise(run)
 * ```
 *
 * @see The guide, "Running".
 * @see The guide, "Guarantees".
 */
export type Started<ViewModel, Message, R = never, External = never> =
  & {
    /** The handle a renderer reads. */
    readonly app: App<ViewModel, Message>
    /** Runs the effects of the program, until it is interrupted or a defect ends it. */
    readonly run: Effect.Effect<never, never, R>
  }
  & ([External] extends [never] ? unknown : {
    /**
     * Tells the program an external message, which its `external` answers. It is applied as `dispatch` applies one of
     * the program's own: before `tell` returns, or, where another message is being applied, right after that one. It
     * is there exactly when the program has external messages.
     *
     * @see The guide, "Running".
     */
    readonly tell: (message: External) => void
  })

/** What `startWith` gives: the program started, its `tell` whatever the program has, and the engine's `owe`. */
export type Running<ViewModel, Message, R, External> =
  & Started<ViewModel, Message, R>
  & Readonly<{ tell: (message: External) => void; owe: (owed: () => void) => void }>

type Made<ViewModel> =
  | Readonly<{ made: true; viewModel: ViewModel }>
  | Readonly<{ made: false; defect: unknown }>

// What a handle is made of: the engine, or the store, is missing when `init` threw, and there is no state. `first` is
// the commands of the first step, for a testing tool, and none where `init` threw. `end` is given the defects of the
// run's cause, in the thunk where the run reads them from its register.
type Parts<ViewModel, Message, Command, Built> = Readonly<{
  app: App<ViewModel, Message>
  engine: Built | undefined
  first: ReadonlyArray<Core.Decided<Command>>
  end: (deaths: ReadonlyArray<Cause.Die>) => void
}>

// The options of a start as one value, whatever the program has: `start` checks them.
type StartOptions<State, Message, Command, Event> =
  & RunOptions<State, Message, Command>
  & Readonly<{ flags?: unknown; onEvent?: (event: Event) => unknown }>

/**
 * The handle and what applies its messages, by plain code, outside any fiber: `init`, the engine or the store that
 * `make` makes of the program's pure pieces, and the view model of the current state, made when it is read. The run
 * makes the engine, with the program's `runCommand` and `listen` (`startWith`); a testing tool that plays the program
 * itself makes the store alone (`Engine.store`), and reads its view models through the handle, as a renderer does.
 */
export const partsOf = <
  State,
  ViewModel,
  Message,
  Command,
  CommandServices,
  SubscriptionServices,
  Flags,
  Key,
  Event,
  External,
  Built extends Engine.Store<State, Message | External, Key, Command, Event>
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
  options: StartOptions<State, Message | External, Command, Event>,
  deaths: Shell.Deaths,
  make: (config: Engine.Config<State, Message | External, Command, Key, Event>) => Built
): Parts<ViewModel, Message, Command, Built> => {
  const { flags, ...runOptions } = options
  // Apart from the program, which holds the state of its `init`: the handle lives as long as the run.
  const { makeViewModel } = program
  // The defects the handle threw to a reader, recorded where they were thrown: those of `makeViewModel`, and that of an
  // `init` that threw. The sites of a step and `die` take them as they are, so that a defect that a renderer, or an
  // option, gives back is one defect, wherever it read it.
  const thrownToReaders = new Set<unknown>()
  const isThrown = (defect: unknown) => thrownToReaders.has(defect)
  // The defects of the run's cause, once the run has read them. A defect given to `die` that they lack is in no cause:
  // it is thrown back to the renderer, never kept in silence. The record and the check are one thunk, the record
  // first, since it may end the run on its stack; and so are the end and the read.
  let ended: ReadonlyArray<Cause.Die> | undefined
  const die = (thrown: unknown) => {
    const defect = Engine.recordThrown(deaths, "render", thrown, undefined, isThrown)
    if (ended !== undefined && !ended.some((death) => death.defect === defect)) throw defect
  }
  const end = (read: ReadonlyArray<Cause.Die>) => {
    ended = read
  }
  // What a recorder is told of this start, once its first step is made, or has died. No closure reads it, nor the
  // program: one would keep the first step for the whole run.
  const { init: own, [madeKey]: made, [recorderKey]: recorder, ...pieces } = program as AnyProgram & Recorded
  const recorded = { flags, pieces, init: own, isOwn: own === made }
  // A step is data: only an `init` that makes it from the flags can throw.
  let init: Step<State, Command>
  try {
    init = startOf(program.init, flags)
  } catch (thrown) {
    const defect = Engine.recordThrown(deaths, "init", thrown)
    const recording = recorder?.({ ...recorded, first: Opt.none() })
    if (recording !== undefined) deaths.heard(recording.dies)
    thrownToReaders.add(defect)
    const dead: App<ViewModel, Message> = {
      viewModel: () => {
        throw defect
      },
      subscribe: () => () => undefined,
      dispatch: () => undefined,
      die
    }
    return { app: dead, engine: undefined, first: [], end }
  }
  const started = Core.init(init)
  const recording = recorder?.({ ...recorded, first: Opt.some(started) })
  if (recording !== undefined) deaths.heard(recording.dies)
  const engine = make({
    ...runOptions,
    deaths,
    rendered: isThrown,
    init: started,
    // The engine gives each of the two only what its source sends: `external` what the parent tells, `update` the rest.
    update: program.update as Update<State, Message | External, Command, Event>,
    external: externalOf(program) as Update<State, Message | External, Command, Event>,
    subscriptions: program.subscriptions,
    hears: recording?.hears
  })
  const viewModelOf = (state: State): Made<ViewModel> => {
    try {
      return { made: true, viewModel: makeViewModel(state) }
    } catch (thrown) {
      // Recorded here, wherever the view model is read: in a listener, or outside any fiber.
      const defect = Engine.recordThrown(deaths, "render", thrown)
      thrownToReaders.add(defect)
      return { made: false, defect }
    }
  }
  // The view model of the current state, or the defect `makeViewModel` threw, from the first read of it: a view model
  // is made only when it is read, and once for each state, a failed one too. A new state lets go of it, read again or
  // not. The listener that does is the first of all, so no other reads the view model of the state before.
  let last: Made<ViewModel> | undefined
  engine.subscribe(() => {
    last = undefined
  })
  const viewModel = (): ViewModel => {
    // Made in a call of the engine: a defect recorded there may end the run once `last` holds it, on this stack, where
    // whoever runs the program may read the view model again.
    const read = last ?? engine.enter(() => (last = viewModelOf(engine.current())))
    if (read.made) return read.viewModel
    throw read.defect
  }
  return {
    app: { viewModel, subscribe: engine.subscribe, dispatch: engine.dispatch, die },
    engine,
    first: started.decided,
    end
  }
}

/**
 * `start`, with its options as one value, recording what the program dies of in `deaths`: for a testing tool, which
 * passes the options on as it got them, and reads what the fibers died of. `began` is called once the fiber of effects
 * has done the jobs of the first state and of the messages sent before the run (`Engine.after`), unless the run ends
 * first: a fiber forked for the run starts when the scheduler says, and one interrupted before it begins leaves the
 * program as it was, not stopped. It gives the engine's `owe` too, for a tool that wakes what waits on a step, which
 * calls what it is given at once where `init` threw.
 */
export const startWith = <
  State,
  ViewModel,
  Message,
  Command,
  CommandServices,
  SubscriptionServices,
  Flags,
  Key,
  External,
  Event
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
  options: StartOptions<State, Message | External, Command, Event>,
  deaths: Shell.Deaths,
  began?: () => void
): Running<ViewModel, Message, Needed<Command, CommandServices, Key, SubscriptionServices>, External> => {
  const fibers: Engine.Fibers<Message | External, Command, CommandServices | SubscriptionServices, Key> = {
    runCommand: runCommandOf(program),
    listen: listenOf(program)
  }
  const { app, engine, end } = partsOf(program, options, deaths, (config) => Engine.build({ ...config, ...fibers }))
  let begun = false
  // Not an `Effect.fn`: a span of its own would be the one the run's fibers log into (`underExternalSpan` in
  // `shell.ts`). The region nothing interrupts is the first operation of the run, and holds the check of `begun`, its
  // mark, and the run of the engine with its end (`Engine.run`): a fiber interrupted before it leaves the handle as it
  // was, and one that has marked it always stops the engine, though interrupted at a yield of the scheduler before the
  // scope of the effects has added the engine's own stop. With no engine, `init` threw, and the register holds its
  // defect.
  const run = Effect.uninterruptibleMask((restore) =>
    Effect.suspend(() => {
      if (begun) return Effect.die(new Error("A program that was started is run once: start it again to run it again"))
      begun = true
      // The fiber of the run, the engine's fibers and its thunk record what they die of in one place: the defects come
      // first in the cause, in the order they died, then the rest of what the run ended with (an interruption by
      // whoever runs it), but for the defects already among them, by their identity. The read is the end of the run.
      if (engine !== undefined && began !== undefined) engine.after(began)
      return (engine === undefined ? Effect.exit(restore(Effect.void)) : engine.run(restore)).pipe(
        Effect.flatMap((exit) => {
          // Once every fiber has ended, so that a program started again finds released what this one held, and in the
          // thunk of the read: a defect that a renderer gives `die` at a yield before it is told, and one after is in no
          // cause.
          engine?.tellDeath()
          const read = deaths.all()
          end(read)
          return Core.endedWith(read, exit)
        })
      )
    })
  )
  // What `Needed` leaves out is never asked: a program without commands calls no `runCommand`, one without keys no
  // `listen`. And the run never succeeds: its effects succeed only once the register holds a defect, which the read
  // puts in what it fails with.
  return {
    app,
    run: run as Effect.Effect<never, never, Needed<Command, CommandServices, Key, SubscriptionServices>>,
    // Where `init` threw, told to nobody, as a dispatch is.
    tell: (message) => void engine?.send(message, Core.fromParent),
    owe: engine === undefined ? (owed) => owed() : engine.owe
  }
}

/**
 * Reads the view model of every state through the handle, for a testing tool told of each one: that of each new state
 * in a listener, on whatever stack made the state, given to `read`, and the first one, returned, whatever the first
 * keys did, as a renderer reads it to draw. A view model that throws is recorded once, in `'render'`, where it is read,
 * as the handle records it, and the step goes on whole: the first is then `None`, and `read` is not called for a later
 * one. Returns what stops the listener too.
 */
export const readEach = <ViewModel, Message>(
  app: App<ViewModel, Message>,
  read: (viewModel: ViewModel) => void
): Readonly<{ first: Opt.Option<ViewModel>; unsubscribe: () => void }> => {
  // Subscribed before the first read, so that no state is missed.
  const unsubscribe = app.subscribe(() => read(app.viewModel()))
  try {
    return { first: Opt.some(app.viewModel()), unsubscribe }
  } catch {
    // Recorded where the view model was read, or by `init`: the run dies of it.
    return { first: Opt.none(), unsubscribe }
  }
}

/**
 * Starts a program, by plain code, with no fiber and no effect: it makes the first state and its keys, and calls
 * `init` with the flags for a program that has them. It gives the handle a renderer reads, and `run`, the effect that
 * runs the program's effects.
 *
 * Whoever starts a program is its parent: `onEvent` hears each event the program raises, and `tell` tells the program
 * an external message, which its `external` answers.
 *
 * - A message sent before `run` starts is applied all the same, and its effects wait for `run`. So does the report of
 *   a defect: from the defect on, the program applies no message.
 * - A program started is run once. Whoever runs it ends it by interrupting `run`. Nothing checks that it is run.
 * - An `init` that takes flags and throws gives a handle whose `viewModel()` throws the defect, and whose `run` dies of
 *   it. The first children of a parent with neither flags nor an `input` start as `make` makes the parent.
 * - One message at a time, in the order they were sent. A message is applied in the call that sends it. The
 *   subscriptions it stops and starts, and the start of its commands, follow in the run, in the order of the states.
 *   So the state is ahead of its effects.
 * - The run writes no log of its own.
 * - A message that `update` rejects is ignored, and the state stays as it was.
 * - Each command and each subscription has a scope of its own. What one acquires is released when it ends, never
 *   while it still runs. The next message waits for no release. The effects of the next state wait for that of a
 *   subscription that it stops, and not for that of a command. So keep releases quick.
 * - The span of whoever runs it does not keep what the run's fibers log.
 * - A defect anywhere in the program ends the run, which dies with a `ProgramDefect`. A command or a subscription that
 *   the program interrupts is a defect too. Reporting the crash is the job of the app around the run.
 *
 * @param program - The program to start.
 * @param options - `flags`, when the program has them, `onEvent`, when it has events, and the options of
 * {@link RunOptions}.
 *
 * @example
 * ```ts
 * const { app, run } = start(counter)
 * drawInto(root, { app, view })
 * Effect.runPromise(run)
 * ```
 *
 * @see The guide, "Running".
 * @see The guide, "Guarantees".
 */
export const start = <
  State,
  ViewModel,
  Message,
  Command = never,
  CommandServices = never,
  SubscriptionServices = never,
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
  ...[options = {}]: [Flags | Event] extends [never]
    ? [options?: RunOptions<NoInfer<State>, NoInfer<Message | External>, NoInfer<Command>>]
    : [
      options:
        & RunOptions<NoInfer<State>, NoInfer<Message | External>, NoInfer<Command>>
        & FlagsOption<NoInfer<Flags>>
        & EventsOption<NoInfer<Event>>
    ]
): Started<ViewModel, Message, Needed<Command, CommandServices, Key, SubscriptionServices>, External> => {
  const { app, run, tell } = startWith(program, options, Shell.makeDeaths(() => true))
  // `tell` is there for every program, and `Started` names it for one that has external messages.
  return { app, run, tell }
}

// What a run needs of the services a program names: none of a program without commands, nor without keys, which runs
// no `runCommand`, or no `listen`. A program typed `Program<{ …; commandServices: Db }>` without commands gives
// `CommandServices` from the arguments of the alias, where `CommandServicesOf` reads none. Kept to this module, so
// that a consumer's declarations spell it out, and written again in `testing/drive.ts`.
type Needed<Command, CommandServices, Key, SubscriptionServices> = Exclude<
  ([Command] extends [never] ? never : CommandServices) | ([Key] extends [never] ? never : SubscriptionServices),
  Scope.Scope
>
