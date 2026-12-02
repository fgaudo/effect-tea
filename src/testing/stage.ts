// What `rehearse` and `simulate` share: the program on a store of the engine (`Engine.store`), which applies each
// message in the call that gives it and runs no effect; the ledger of the commands pending; a call decided in one thunk
// with the check of the register; a command taken and run to its answer in a fiber of its own, which its call forks,
// awaits and alone stops, as the run's fiber of a command is (`runFirst`); and the scenario, played in the fiber of
// whoever runs the tool (`play`). So the scenario plays the program: every order in which messages and answers may
// arrive is a sequence of its calls, and a call waits on no fiber but its command's. There is no fiber of effects, no
// job and no end of an engine, and so nothing that an end, a death or an interruption must cut: a call made after a
// defect fails with it, and a call interrupted stops the command it was running.
import * as Arr from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import type * as Scope from "effect/Scope"
import type { RunCommand } from "../command.ts"
import { type Arrived, endedWith, fromCommand, fromDispatch, type Source } from "../core.ts"
import type * as Engine from "../engine.ts"
import { commandFiber, type Deaths, stopping } from "../shell.ts"
import * as Ledger from "./ledger.ts"

/** What a take of the oldest pending command a `select` matches came to: none, or the command, run to its answer. */
export type Ran<Command> =
  | Readonly<{ _tag: "None"; pending: ReadonlyArray<Command> }>
  | Readonly<{ _tag: "Ran"; command: Command }>

// What a call fails with once the program has died: the defects, in the order they were recorded.
const failed = (register: Deaths): Opt.Option<Effect.Effect<never>> => {
  const dies = register.all()
  return Arr.isReadonlyArrayNonEmpty(dies) ? Opt.some(Effect.failCause(Cause.fromReasons<never>(dies))) : Opt.none()
}

/**
 * Fails with the defects recorded so far, if any: else runs `effect`. It guards no call of the program: one that must
 * not follow a death has its own check, the only one, in the thunk that calls it (`call`), since the scheduler may
 * yield between this check and `effect`.
 */
export const deadOr = (register: Deaths) => <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  Effect.suspend(() => Opt.getOrElse(failed(register), () => effect))

/** The program on a store, as a tool plays it. */
export interface Stage<Message, Command, Event, CommandServices, Key> {
  /** The commands `update` started that no `run` has taken, oldest first. */
  readonly pending: () => ReadonlyArray<Command>
  /** The events `update` raised, in order. */
  readonly events: () => ReadonlyArray<Event>
  /** The answers and the subscriptions' messages that `update` rejected, in order. */
  readonly ignored: () => ReadonlyArray<Message>
  /**
   * A call of the test's, decided in one thunk with the check of the register, the only one: after a defect, `decide`
   * is not called, and the call fails with the defects.
   */
  readonly call: <A, E, R>(decide: () => Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  /**
   * In the thunk of a call: a message of a subscription given to the store, and what the call ends with, the defects
   * where its step met one. Its commands are pending as this returns. A message `update` rejects is listed in
   * `ignored`.
   */
  readonly apply: (source: Source<Key>, message: Message) => Effect.Effect<void>
  /**
   * In the thunk of a call: a message of the test's applied as a dispatch, and what the call ends with, as `apply`
   * gives it. A message `update` rejects ends the call with `rejected`.
   */
  readonly dispatch: (message: Message, rejected: () => Effect.Effect<void>) => Effect.Effect<void>
  /**
   * Runs the oldest pending command `select` matches, in a fiber of its own, until its answer is applied; or finds
   * none. Interrupted, it stops that fiber, and waits for what it releases.
   */
  readonly runFirst: (
    select: (command: Command) => boolean
  ) => Effect.Effect<Ran<Command>, never, Exclude<CommandServices, Scope.Scope>>
  /** Runs the oldest pending command until none is left. */
  readonly runAll: Effect.Effect<void, never, Exclude<CommandServices, Scope.Scope>>
  /** Plays `scenario`, in the fiber that runs the stage: what the scenario ended with, or the defects first. */
  readonly play: <A, E, R>(scenario: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
}

/**
 * Makes the stage over a store made with `register`, given the commands of the first step, pending from the start.
 * `accepted` is told of each message `update` accepted in a step that the store made, in the thunk that applied it: not
 * of one whose step then died, of `subscriptions`.
 */
export const make = <State, Message, Command, Event, CommandServices, Key>(
  config: Readonly<{
    register: Deaths
    store: Engine.Store<State, Message, Key, Command, Event>
    first: ReadonlyArray<Command>
    runCommand: RunCommand<Command, Message, CommandServices>
    accepted?: (message: Message, arrived: Extract<Arrived<State, Command, Event>, { _tag: "Applied" }>) => void
  }>
): Stage<Message, Command, Event, CommandServices, Key> => {
  const { register, store, first, runCommand, accepted = () => undefined } = config
  type CommandNeeds = Exclude<CommandServices, Scope.Scope>
  // The check of the register and what the call does are one thunk, since the scheduler may yield at any other
  // operation: no check of the register stands in front of this one.
  const call = <A, E, R>(decide: () => Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.suspend(() => Opt.getOrElse(failed(register), decide))
  // Written by the thunks of the calls alone, each in one transition (`ledger.ts`).
  let ledger = Ledger.owe(Ledger.start<Command>(), first)
  // Added to in place, and copied as they are read: a copy at each message would make a long test quadratic.
  const events: Array<Event> = []
  const ignored: Array<Message> = []
  // The step is the store's, whole as `send` returns: what it came to is listed here, its commands pending from this
  // thunk on, and the call ends with the defects where the step met one. A step that came to nothing died, of `update`,
  // of an option or of `subscriptions`, which the store recorded where it happened, or the program had died before it,
  // under an answer. A defect of a later model is recorded where the listener reads it, and the step goes on whole: the
  // call that applied it fails with the defect all the same. A scenario has no way into a step, so no message waits
  // behind another.
  const applying = (
    source: Source<Key>,
    message: Message,
    rejected: Opt.Option<() => Effect.Effect<void>>
  ): Effect.Effect<void> => {
    const arrived = store.send(message, source)
    if (Opt.isNone(arrived)) {
      return Opt.getOrElse(
        failed(register),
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
        if (Opt.isSome(rejected)) return rejected.value()
        ignored.push(message)
        break
      case "Applied":
        events.push(...step.events)
        ledger = Ledger.owe(ledger, step.commands)
        accepted(message, step)
    }
    return Opt.getOrElse(failed(register), () => Effect.void)
  }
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
  const answer = (message: Message) => Effect.suspend(() => applying(fromCommand, message, Opt.none()))
  // Runs the effect that `runCommand` returned for `command` as the run's fiber of a command runs it (`commandFiber`),
  // in a fiber of its own: in a scope of its own, dying in `'command'`, its answer applied once the scope has closed.
  // Only the stage stops that fiber, with the run's mark (`stopping`), as only the run stops a fiber of the program: so
  // the command tells the stop of whoever runs the tool, which is none of its own, from an interruption that the
  // program makes, a defect, and one that the program makes of that fiber reaches no other. The fork, the wait and the
  // stop are in the region of `runFirst`, interruptible in the wait alone: so the effect begins as `runCommand` has
  // been called, as in the run, and an interruption as the call sets up stops the fiber too. The stop of a fiber that
  // has ended does nothing. The fiber is never joined, as the run joins none: what it died of is in the register, and
  // its exit would add the interruptions that it received. So the call fails with how it was interrupted, or with the
  // defects, as every call after a defect does.
  const inOwnFiber = Effect.fnUntraced(function*(
    command: Command,
    running: Effect.Effect<void, never, CommandNeeds>,
    restore: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  ) {
    // oxlint-disable-next-line no-restricted-properties -- the one fork of a stage, a command's own fiber
    const fiber = yield* Effect.forkChild(running, { startImmediately: true })
    // oxlint-disable-next-line no-restricted-properties -- the one wait of a stage, for its command's fiber
    yield* Effect.ensuring(restore(Fiber.await(fiber)), stopping(fiber))
    return yield* Opt.getOrElse(failed(register), () => Effect.succeed<Ran<Command>>({ _tag: "Ran", command }))
  })
  // Checks the register, takes the oldest pending command `select` matches, or finds none (`Ledger.take`), and calls
  // `runCommand`, all in one thunk, in a region nothing interrupts but in the wait for the command (`inOwnFiber`).
  const runFirst = (select: (command: Command) => boolean): Effect.Effect<Ran<Command>, never, CommandNeeds> =>
    Effect.uninterruptibleMask((restore) =>
      call(() => {
        const taking = Ledger.take(ledger, select)
        if (Opt.isNone(taking)) {
          return Effect.succeed<Ran<Command>>({ _tag: "None", pending: Ledger.pendingOf(ledger) })
        }
        const [command, taken] = taking.value
        ledger = taken
        return inOwnFiber(command, commandFiber(register, calling(() => runCommand(command)), answer), restore)
      })
    )
  // Ends on a take that finds nothing, never on a count of `pending` made before it.
  const runAll: Effect.Effect<void, never, CommandNeeds> = Effect.flatMap(
    runFirst(() => true),
    (ran) => ran._tag === "None" ? Effect.void : runAll
  )
  // The scenario runs in the fiber of whoever runs the tool, and forks nothing but the fibers of its commands, which
  // `runFirst` stops. A defect of the program comes first, as the run keeps first what ended it, then what the scenario
  // ended with, or how it was interrupted, but for the defects already among them, by their identity: the read of the
  // register is in a region nothing interrupts but in the scenario, so that an interruption keeps the defects too.
  const play = <A, E, R>(scenario: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.uninterruptibleMask((restore) =>
      Effect.flatMap(Effect.exit(restore(scenario)), (ended) => endedWith(register.all(), ended))
    )
  return {
    pending: () => Ledger.pendingOf(ledger),
    events: () => [...events],
    ignored: () => [...ignored],
    call,
    apply: (source, message) => applying(source, message, Opt.none()),
    dispatch: (message, rejected) => applying(fromDispatch, message, Opt.some(rejected)),
    runFirst,
    runAll,
    play
  }
}
