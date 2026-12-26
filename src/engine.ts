// The engine: a message is applied in the call that sends it. The pure half of a step, `update`, the option that
// hears it, the new state and the keys of that state, is one synchronous thunk, called by a dispatch, a command's
// answer and a subscription's message alike, from whatever fiber or callback sends it. What the step does of effects,
// its subscriptions stopped and started and its commands started, is a job for one fiber of effects, which takes the
// jobs in the order of the states. A step that does none of these makes no job. The engine is made by plain code
// (`build`), and its effects start once `effects` runs: until then a message is applied all the same, and its job
// waits. The half that applies messages is a store (`store`), which a testing tool that plays a program makes alone:
// it performs what each step came to itself, and the store keeps no job.
import * as Arr from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import type * as Exit from "effect/Exit"
import type * as Fiber from "effect/Fiber"
import * as FiberMap from "effect/FiberMap"
import * as FiberSet from "effect/FiberSet"
import { absurd } from "effect/Function"
import * as Opt from "effect/Option"
import * as Queue from "effect/Queue"
import type * as Scope from "effect/Scope"
import type { RunCommand } from "./command.ts"
import * as Core from "./core.ts"
import type { DefectSite } from "./defect.ts"
import { describeByTag } from "./log.ts"
import type { Hears } from "./recording.ts"
import { commandFiber, type Deaths, startFiber, stopping } from "./shell.ts"
import type { Listen, Subscriptions } from "./subscription.ts"
import type { Step, Update } from "./update.ts"

/**
 * Where a message came from: a dispatch, a command, a subscription, or the program's parent, which is whoever started
 * it and told it an external message.
 *
 * `onApplied` and `onIgnored` hear it with each message.
 *
 * @see The guide, "Running".
 */
export type Origin =
  | { readonly _tag: "Dispatch" }
  | { readonly _tag: "Command" }
  | {
    readonly _tag: "Subscription"
    /** The key of the subscription that sent the message. */
    readonly key: unknown
  }
  | { readonly _tag: "Parent" }

/**
 * A message that `update` accepted, or an external message that `external` answered, as `onApplied` hears it.
 *
 * A program without commands leaves `Command` as `never`.
 *
 * When `update` returns the very state it was given, `after` is `before`.
 *
 * @example
 * ```ts
 * const heard: Array<Message> = []
 * const onApplied = ({ message }: Applied<State, Message, Command>) => {
 *   heard.push(message)
 * }
 * ```
 *
 * @see The guide, "Running".
 */
export type Applied<State, Message, Command = never> = {
  /** The message. */
  readonly message: Message
  /** Where it came from. */
  readonly origin: Origin
  /** The state it was applied in. */
  readonly before: State
  /** The state it came to. */
  readonly after: State
  /** The commands it decided. */
  readonly commands: ReadonlyArray<Command>
}

/**
 * A message that `update` rejected, as `onIgnored` hears it.
 *
 * @example
 * ```ts
 * let taps = 0
 * const onIgnored = ({ origin }: Ignored<State, Message>) => {
 *   if (origin._tag === 'Dispatch') taps += 1
 * }
 * ```
 *
 * @see The guide, "Running".
 */
export type Ignored<State, Message> = {
  /** The message. */
  readonly message: Message
  /** Where it came from. */
  readonly origin: Origin
  /** The state it did not apply in. */
  readonly state: State
}

/**
 * The options of a run: what hears each message, and what hears that the run died.
 *
 * `start` takes them, and so does the `Host` of the bridge to React.
 *
 * @example
 * ```ts
 * start(program, {
 *   onApplied: ({ message }) => {
 *     heard.push(message)
 *   }
 * })
 * ```
 *
 * @see The guide, "Running".
 */
export interface RunOptions<State, Message, Command = unknown> {
  /**
   * Hears each message `update` accepts, and each external message that whoever started the program tells it, which
   * `external` answers.
   *
   * - It is a function, not an effect, and returns nothing. The types refuse one that returns a value.
   * - The run calls it in the step of each message, before the next one, before the listeners are told, and before the
   *   message's commands start. A slow one holds up the whole program, and the call that sent the message: offer what
   *   it hears to an unbounded queue, and do the slow work in a fiber run beside the run, with `Effect.all`, which keeps
   *   the defects of both.
   * - A defect in it ends the run. A failure that it catches holds back no command: what a command must wait for, as a
   *   save, is a command too.
   * - From a defect on, the run applies no message. So it hears, at the latest, the step under way at the defect.
   *
   * @example
   * ```ts
   * const main = Effect.gen(function*() {
   *   const heard = yield* Queue.unbounded<Applied<State, Message, Command>>()
   *   const report = Queue.take(heard).pipe(Effect.flatMap(sendToDevtools), Effect.forever)
   *   const { app, run } = start(program, {
   *     onApplied: (applied) => {
   *       Queue.offerUnsafe(heard, applied)
   *     }
   *   })
   *   drawInto(root, { app, view })
   *   yield* Effect.all([run, report], { concurrency: "unbounded" })
   * })
   * ```
   *
   * @see The guide, "Running".
   */
  // `void | undefined`, here and in `onIgnored`: `void` alone would take a function that returns an effect, which nothing
  // would run, and `undefined` alone would refuse one declared apart with no return type.
  readonly onApplied?: (applied: Applied<State, Message, Command>) => void | undefined
  /**
   * Hears each message `update` rejects, which the run ignores.
   *
   * - It only watches: the message stays ignored.
   * - It hears the answer that the library rejects for an instance of a child that is gone. It does not hear what a
   *   subscription sent once its key is gone, which the run drops before `update`.
   * - It is a function, not an effect, and returns nothing. The types refuse one that returns a value.
   * - The run calls it in the step of each message, before the next one. A slow one holds up the whole program, and
   *   the call that sent the message: offer what it hears to an unbounded queue, and do the slow work in a fiber run
   *   beside the run, with `Effect.all`.
   * - A defect in it ends the run.
   *
   * @see The guide, "Running".
   */
  readonly onIgnored?: (ignored: Ignored<State, Message>) => void | undefined
  /**
   * Hears, once a run has died, the step to start the program again from, as `{ ...program, init: step }`: its last
   * state, and the commands that have no answer in that state, in the order in which the program decided them.
   *
   * - The commands are those that the run died in, those that it stopped, those that it had not started, and those whose
   *   answer came too late, or died in `update`, `onApplied` or `subscriptions`. A command may have done its work, so
   *   asking twice must do no harm. Not among them is one whose answer was applied, or rejected, nor one that had ended
   *   with no message before the run began to end.
   * - The commands of the children are among them, those of a child that is no longer there too.
   * - It is a function, not an effect, and returns nothing. The types refuse one that returns a value.
   * - The run calls it once, as the last thing it does: what its commands and its subscriptions acquired is released, and
   *   no message is applied any more. It does not hear a run that was interrupted and met no defect, nor one whose `init`
   *   threw, which has no state.
   * - A defect in it joins the others in the run's cause.
   *
   * @example
   * ```ts
   * let last = Opt.none<Step<State, Command>>()
   * const { app, run } = start(program, {
   *   onDied: (step) => {
   *     last = Opt.some(step)
   *   }
   * })
   * const again = () => Opt.map(last, (init) => start({ ...program, init }))
   * ```
   *
   * @see The guide, "Running".
   * @see The guide, "Recipes".
   */
  readonly onDied?: (step: Step<State, Command>) => void | undefined
}

// The command of an answer is told to a recorder alone (`docs/rejected/api.md`, "The command in the `Origin`").
const originOf = <K>(source: Core.Source<K>): Origin => {
  switch (source._tag) {
    case "Subscription":
      return { _tag: "Subscription", key: source.key }
    case "Command":
      return { _tag: "Command" }
    default:
      return source
  }
}

/**
 * What a step leaves to the fiber of effects, in the order it is done. A job that only tells (`after`) has `done`, and
 * nothing else to do.
 */
type Job<Command, K> = Readonly<{
  gone: ReadonlyArray<readonly [K, Core.Generation]>
  fresh: ReadonlyArray<readonly [K, Core.Generation]>
  decided: ReadonlyArray<Core.Decided<Command>>
  done?: () => void
}>

/**
 * The half of an engine that applies messages: its state, its keys and its listeners, made by plain code, outside any
 * fiber, from `init`'s step. It runs no effect and keeps no job: whoever makes one alone, a testing tool that plays a
 * program, performs what each step came to (`send`).
 */
export interface Store<State, Message, K = never, Command = unknown, Event = unknown> {
  /** The current state: the one the last message applied made, at once. */
  readonly current: () => State
  /**
   * Hears each new state, once it is the current one: never for a rejected message, nor for the very same state.
   * Returns what stops it, at once: a listener stopped during a notice is not told of it, and one added during a notice
   * is told from the next.
   */
  readonly subscribe: (listener: () => void) => () => void
  /**
   * Applies a message at once: when it returns, `update` has heard it, and so has `onApplied` or `onIgnored`. One sent
   * while another is being applied, as a listener sends one, is applied right after it, before the outer call returns.
   * Returns nothing: a defect is recorded, never thrown to the caller.
   */
  readonly dispatch: (message: Message) => void
  /**
   * Applies a message at once, as `source` sends it, as `dispatch` applies one of a dispatch, and returns what it came
   * to, once its step is done: nothing where it waits behind a step under way, where the engine no longer applies, its
   * end marked or a defect recorded, or where a defect stopped its step. The step of a message sent meanwhile is
   * applied before it returns, and told to nobody.
   */
  readonly send: (message: Message, source: Core.Source<K>) => Opt.Option<Core.Arrived<State, Command, Event>>
  /** The keys of the current state, each with its start. */
  readonly active: () => Core.Active<K>
  /**
   * Calls `call` as a call of the engine, and returns what it returns: outside a step it is the outermost call, and a
   * defect recorded in it wakes nobody before it has returned; in one it is part of the step. For the read of a view
   * model, which writes what it made and may record a defect. `call` sends no message.
   */
  readonly enter: <A>(call: () => A) => A
}

/**
 * The engine applies each message as it is sent, as a store does, and leaves the effects of its steps to a fiber that
 * `effects` starts. It is made by plain code, outside any fiber: `init`'s step, the first state and its keys. Until
 * `effects` runs, a message is applied all the same, and the jobs wait.
 */
export interface Engine<State, Message, R = never, K = never, Command = unknown, Event = unknown>
  extends Store<State, Message, K, Command, Event>
{
  /**
   * Starts the effects in the scope it is run in: it forks the fiber of effects, which does every job, those that
   * waited first, in the order of the states. The scope's end stops the engine, interrupts its fibers and waits for
   * them, whose defects are in the register. Run once, by `run`, and by the tests of the engine (`make`).
   */
  readonly effects: Effect.Effect<void, never, Exclude<R, Scope.Scope> | Scope.Scope>
  /**
   * Succeeds once a fiber of the run, or a function of the program called in the thunk, has recorded a defect, and no
   * step is under way: a defect recorded during a step wakes nothing before the outermost call returns.
   */
  readonly died: Effect.Effect<void>
  /**
   * Runs the engine, and ends it. Called in a region nothing interrupts, whose `restore` it is given: the effects are
   * started and a death is awaited, both where `restore` lets whoever runs the engine interrupt it. However that ends,
   * of a death or of an interruption, the end follows: the mark, the fiber of effects stopped, then every other fiber
   * at once, their releases awaited. It gives what the effects ended with, an interruption or nothing, since what the
   * fibers died of is in the register. Run once. Whoever must know when the first jobs are done asks `after` before it
   * runs.
   */
  readonly run: (
    restore: <A, E, R1>(effect: Effect.Effect<A, E, R1>) => Effect.Effect<A, E, R1>
  ) => Effect.Effect<Exit.Exit<void>, never, Exclude<R, Scope.Scope>>
  /**
   * Tells `onDied` the step to start the program again from, where the register holds a defect. Called once, after `run`,
   * in the thunk that then reads the register: so no defect comes between the two, and what `onDied` throws is read too.
   */
  readonly tellDeath: () => void
  // What `drive` is given, through `startWith`, and the run does not use.
  /**
   * A job that only tells: the fiber of effects calls `done` once it has done every job before it. Asked in a step, it
   * comes after that step's job where a listener asks it, and before where `update` or an option does, and waits until
   * the outermost call returns. `done` throws nothing.
   */
  readonly after: (done: () => void) => void
  /**
   * Calls `owed` once no step is under way: at once outside a step, and otherwise as the outermost call returns, once
   * its steps are done, after what it owed before. Where `drive` wakes what waits on a step, so that nothing it wakes
   * acts inside a step. `owed` throws nothing.
   */
  readonly owe: (owed: () => void) => void
}

/**
 * Records what a function of the program threw where plain code called it, in `where`, wrapped in a `ProgramDefect` as
 * `diesIn` wraps a defect (`Core.wrapDefects`), but for one `wrapped` accepts, which is recorded as it is; and returns
 * what it recorded, the same object each time it is recorded again. No fiber is made for it.
 *
 * The defect is recorded before what `details` throws, which is then thrown: a message whose tag throws as it is read
 * again, to say what a defect was on, loses neither of the two.
 */
export const recordThrown = (
  deaths: Deaths,
  where: DefectSite,
  thrown: unknown,
  details: () => Readonly<{ key?: unknown; on?: unknown }> = () => ({}),
  wrapped: (defect: unknown) => boolean = () => false
): unknown => {
  let said: Readonly<{ key?: unknown; on?: unknown }>
  try {
    said = details()
  } catch (failed) {
    deaths.record(Core.wrapDefects(Cause.die(thrown), where, {}, wrapped))
    throw failed
  }
  const cause = Core.wrapDefects(Cause.die(thrown), where, said, wrapped)
  deaths.record(cause)
  const [reason] = cause.reasons
  return reason !== undefined && Cause.isDieReason(reason) ? reason.defect : thrown
}

/** What a store is made of: the pure pieces of a program, the register, and the options that hear each message. */
export type Config<State, Message, Command, K, Event = unknown> =
  & Readonly<{
    /** Where the fibers of the run, and the thunk, record what they die of, shared with whoever runs the engine. */
    deaths: Deaths
    /**
     * The defects that a function called in the thunk may throw and are recorded already, in `'render'` where they were
     * thrown, and are taken as they are: those of a view model, which `start` records where it is read. By default,
     * none.
     */
    rendered?: (defect: unknown) => boolean
    init: Core.Started<State, Command>
    update: Update<State, Message, Command, Event>
    /** Answers what the parent tells, in the place of `update`. By default, nothing is told. */
    external?: Update<State, Message, Command, Event>
    subscriptions: Subscriptions<State, K>
    /** Hears each event of a step, as its parent. By default, nobody does. */
    onEvent?: (event: Event) => unknown
    /** Hears each message, of a program that a recorder records. By default, nobody does. */
    hears?: Hears | undefined
  }>
  & RunOptions<NoInfer<State>, NoInfer<Message>, NoInfer<Command>>

/**
 * What the fibers of a start and of a command run: the program's `listen` and `runCommand`, in the bodies of
 * `startFiber` and `commandFiber`, called inside the fiber, so that a defect in them is the subscription's, with its
 * key, or the command's.
 */
export type Fibers<Message, Command, R, K> = Readonly<{
  runCommand: RunCommand<Command, Message, R>
  listen: Listen<K, Message, R>
}>

// What a store and an engine are made of, with no fiber and no effect: what the thunk reads and writes, the keys of the
// first state, and, where the effects are `performed`, the first job, which waits with every later one until `effects`
// runs. `performed` says whether a fiber of effects will do the jobs: an engine's (`performing`), never a store's,
// whose steps leave nothing to keep.
const assemble = <State, Message, Command, K, Event>(
  config: Config<State, Message, Command, K, Event>,
  performed: boolean
) => {
  const {
    deaths,
    rendered = () => false,
    init: started,
    update,
    external = absurd as Update<State, Message, Command, Event>,
    subscriptions,
    onApplied = () => undefined,
    onIgnored = () => undefined,
    onDied = () => undefined,
    onEvent = () => undefined,
    hears
  } = config
  const { recorded, died, dead } = deaths
  // The first step, `started`, is read by the body of this function alone, as `firstKeys` is: the closures below live as
  // long as the engine, and one that read either would keep the first state and its commands for the whole run.
  // What the thunk reads and writes, on the caller's stack: no fiber runs between its operations.
  let current = started.state
  // The keys of the current state, made true of it in the thunk that makes it: a subscription's message is dropped as
  // soon as its key is gone, though the fiber of effects has not stopped it yet, or not started it.
  let active: Core.Active<K> = Core.noneActive
  // Set by the end, once no step is under way: from then on nothing sent is applied. The one check of it, and of a
  // death, is in `apply`.
  let stopped = false
  // The commands that the steps up to the current state decided, and that have no answer in it, in the order decided:
  // with `current`, what `onDied` hears. Written where a step's state becomes the current one, so that the two agree, and
  // where a command ends with no message. A store keeps none, as it keeps no job.
  const unanswered = new Set<Core.Source<K>>()
  // The messages sent while one is being applied, applied after it, in the order they were sent.
  const pending: Array<Readonly<{ message: Message; source: Core.Source<K> }>> = []
  let applying = false
  // What the outermost call owes as it returns: the offer of its jobs first, then, in the order owed, the wake of what
  // waits on a death, the mark of an end, and what a testing tool wakes. Owed outside a step, it is done at once. So
  // neither the fiber of effects, nor the end, nor a fiber that waits begins inside a step, wherever Effect resumes a
  // fiber that a step woke, and what is owed during the call comes after its jobs, as it would right after the call.
  let owed: Array<() => void> = []
  const owe = (thunk: () => void) => {
    if (applying) owed.push(thunk)
    else thunk()
  }
  // What a fiber that a step may resume waits on: it goes on once no step is under way.
  const outside: Effect.Effect<void> = Effect.callback<void>((resume) => owe(() => resume(Effect.void)))
  // The one place where a call of the engine is the outermost, or part of the one under way. What `call` throws goes on
  // once what it owed is done.
  const enter = <A>(call: () => A): A => {
    if (applying) return call()
    applying = true
    try {
      return call()
    } finally {
      applying = false
      // A thunk that applies a message makes an outermost call of its own, which does what it owes as it returns,
      // before the next thunk here.
      const due = owed
      owed = []
      for (const thunk of due) thunk()
    }
  }
  const listeners = new Set<() => void>()
  // The jobs not offered yet, in the order of the states, and the queue the fiber of effects takes them from, once
  // `effects` has made it. The thunk only adds to `waiting`: they are offered once, as the outermost `apply` returns.
  // Unbounded, and offered with a call that never waits: a bounded queue would refuse a job when full.
  let waiting: Array<Job<Command, K>> = []
  let jobs: Queue.Queue<Job<Command, K>> | undefined
  // Stopped first as the engine ends, and awaited: nothing forks a fiber while the end reads those to interrupt.
  let effects: Fiber.Fiber<unknown, never> | undefined
  // An end that comes during a step is marked as the outermost call returns, in the thunk it owes: whoever runs the
  // program may stop it on the stack of a listener, where a `Deferred` it waits for was completed.
  const end: Effect.Effect<void> = Effect.callback<void>((resume) =>
    owe(() => {
      stopped = true
      resume(Effect.void)
    })
  )
  // Applies nothing sent once no step is under way, then interrupts the fiber of effects and waits for it to end: the
  // end does it first, before it stops what sends to the engine.
  const stop = Effect.andThen(end, Effect.suspend(() => effects === undefined ? Effect.void : stopping(effects)))
  // A function of the program, called in the thunk: what it throws is recorded where it happened, and the step stops
  // there. It is never thrown to whoever sent the message, whose fiber would take it for its own. What a read of the
  // view model threw is recorded already, whichever function read it.
  const attempt = <A>(
    where: DefectSite,
    f: () => A,
    details?: () => Readonly<{ on?: unknown }>
  ): Opt.Option<A> => {
    try {
      return Opt.some(f())
    } catch (thrown) {
      recordThrown(deaths, where, thrown, details, rendered)
      return Opt.none()
    }
  }
  // The jobs that wait go to the fiber of effects, once there is one.
  const offer = () => {
    if (jobs === undefined || waiting.length === 0) return
    const taken = waiting
    waiting = []
    Queue.offerAllUnsafe(jobs, taken)
  }
  // What a step that is taken leaves unanswered: no longer the command that its message answers, which is the message's
  // very source, and each command that it decided.
  const answered = (source: Core.Source<K>, decided: ReadonlyArray<Core.Decided<Command>> = []) => {
    if (!performed) return
    unanswered.delete(source)
    for (const one of decided) unanswered.add(one)
  }
  answered(Core.fromDispatch, started.decided)
  // Decided from the step alone: a step that stops, starts and commands nothing leaves the fiber of effects nothing to
  // do, and costs no job.
  const queue = (job: Job<Command, K>) => {
    if (performed && (job.gone.length > 0 || job.fresh.length > 0 || job.decided.length > 0)) waiting.push(job)
  }
  // A listener that throws is a defect of the renderer's; the others are still told. The copy keeps a listener added
  // during a notice for the next one, so one that subscribes on every notice cannot loop; the check skips one that an
  // earlier listener stopped, which may have torn down what it draws.
  const tell = () => {
    for (const listener of Array.from(listeners)) {
      if (listeners.has(listener)) attempt("render", listener)
    }
  }
  // Whoever started the program hears its events, as the listeners are told: one that throws on an event is a defect,
  // and the others are still heard.
  const raise = (events: ReadonlyArray<Event>) => {
    for (const event of events) attempt("onEvent", () => onEvent(event))
  }
  // The pure half of a step, in one synchronous thunk: the check of the message's start, `update`, or `external` for
  // what the parent tells, the option that hears it, the new state and its keys. Then its job, the listeners and the
  // events, once the state is current. It gives what the message came to, and nothing where a defect stopped the step.
  const applyOne = (message: Message, source: Core.Source<K>): Opt.Option<Core.Arrived<State, Command, Event>> => {
    const before = current
    const arrived = attempt(
      "update",
      () => Core.arrive(source._tag === "Parent" ? external : update, before, active, source, message),
      () => ({ on: describeByTag(message) })
    )
    // Before the options, which may stop the step: the recorder hears of every message that the program was given.
    if (Opt.isNone(arrived) || arrived.value._tag !== "Dropped") hears?.({ message, source, arrived, before })
    if (Opt.isNone(arrived)) return arrived
    const step = arrived.value
    switch (step._tag) {
      case "Dropped":
        return arrived
      case "Ignored": {
        answered(source)
        const ignored: Ignored<State, Message> = { message, origin: originOf(source), state: before }
        if (Opt.isNone(attempt("onIgnored", () => onIgnored(ignored)))) return Opt.none()
        return arrived
      }
      case "Applied": {
        const { next, changed, commands, decided, events } = step
        const applied: Applied<State, Message, Command> = {
          message,
          origin: originOf(source),
          before,
          after: next,
          commands
        }
        if (Opt.isNone(attempt("onApplied", () => onApplied(applied)))) return Opt.none()
        // The very same state is the current one already, and has the keys it had.
        if (!changed) {
          answered(source, decided)
          queue({ gone: [], fresh: [], decided })
          raise(events)
          return arrived
        }
        // The keys are the program's, and so are their `Equal` and `Hash`: `Core.reconcile` compares them, and nothing
        // else in the run does.
        const reconciled = attempt("subscriptions", () => Core.reconcile(active, subscriptions(next)))
        // A state whose keys are a defect is never current, as one that `onApplied` died of: no listener is told of it.
        if (Opt.isNone(reconciled)) return Opt.none()
        const { gone, fresh, active: keys } = reconciled.value
        current = next
        active = keys
        answered(source, decided)
        queue({ gone, fresh, decided })
        tell()
        raise(events)
        return arrived
      }
    }
  }
  // The outermost call gives what its own message came to, the first it applies.
  const apply = (message: Message, source: Core.Source<K>): Opt.Option<Core.Arrived<State, Command, Event>> => {
    pending.push({ message, source })
    if (applying) return Opt.none()
    return enter(() => {
      owed.push(offer)
      let arrived: Opt.Option<Core.Arrived<State, Command, Event>> = Opt.none()
      try {
        // The one check of whether the engine still applies, before each message, in the thunk that applies it, since
        // the scheduler may yield at any other operation: no fiber can die or end the engine between the check and
        // `update`, and a defect of `update` dies in `update`. A message sent after the end, or after a death, is
        // applied by nobody, though messages may still be sent until whoever runs the engine ends it: what is left is
        // dropped.
        for (let first = true; !stopped && !dead() && pending.length > 0; first = false) {
          const next = pending.shift()
          if (next === undefined) break
          const came = applyOne(next.message, next.source)
          if (first) arrived = came
        }
      } catch (thrown) {
        // What the program throws, `attempt` records, so what reaches here was thrown outside it: by the engine's own
        // code, or by what it reads of a message to say what a defect was on. It is recorded as it is, with no site,
        // never thrown to whoever sent the message, and the run dies of it.
        deaths.record(Cause.die(thrown))
      }
      pending.length = 0
      return arrived
    })
  }
  const sending = (source: Core.Source<K>) => (message: Message) => Effect.sync(() => void apply(message, source))
  // The keys of the first state. A defect of `subscriptions` here is recorded as one in a step: the engine applies
  // nothing, and the run dies of it.
  const firstKeys = attempt("subscriptions", () => Core.reconcile(Core.noneActive, subscriptions(current)))
  if (Opt.isSome(firstKeys)) {
    active = firstKeys.value.active
    // The job of the first state, the first one done.
    queue({ gone: [], fresh: firstKeys.value.fresh, decided: started.decided })
  }
  const store: Store<State, Message, K, Command, Event> = {
    current: () => current,
    subscribe: (listener) => {
      // A function of its own for each call, so that the same listener subscribed twice is stopped once each time.
      const entry = () => listener()
      listeners.add(entry)
      return () => {
        listeners.delete(entry)
      }
    },
    dispatch: (message) => void apply(message, Core.fromDispatch),
    send: apply,
    active: () => active,
    enter
  }
  const performing = <R>(
    { runCommand, listen }: Fibers<Message, Command, R, K>
  ): Engine<State, Message, R, K, Command, Event> => ({ ...store, ...effectsOf(runCommand, listen) })
  // The effects of an engine, over the store: the fiber of effects, the fibers of its jobs, and the end.
  const effectsOf = <R>(runCommand: RunCommand<Command, Message, R>, listen: Listen<K, Message, R>) => {
    // Untraced: a span of its own would be the one its fibers log into (see `underExternalSpan` in `shell.ts`).
    const effectsIn = Effect.gen(function*() {
      // The run's context, its scope included: what a command or a subscription acquires goes into a scope of its own,
      // which `scopedIn` puts in front of this one.
      const context = yield* Effect.context<Exclude<R, Scope.Scope>>()
      const queued = yield* Effect.acquireRelease(Queue.unbounded<Job<Command, K>>(), Queue.shutdown)
      // The fiber of effects and the commands.
      const fibers = yield* FiberSet.make<unknown, never>()
      // Kept by their start, as every register of a start is, never by their key: a `FiberMap` keyed by `K` would call
      // the program's `Equal` and `Hash` again at each `get` and `run`, for what the start says already.
      const subscriptionFibers = yield* FiberMap.make<Core.Generation, void, never>()
      // Added after the queue and the sets, so run before they close, as a scope runs its finalizers in the reverse
      // order they were added (`Scope.close`): the end stops the fiber of effects, reads the fibers to stop, interrupts
      // those itself, all at once, and waits for them to release what they hold. What they die of is in the register,
      // which whoever runs the engine reads once it has ended.
      yield* Effect.addFinalizer(() =>
        Effect.andThen(
          stop,
          Effect.suspend(() => {
            const running: ReadonlyArray<Fiber.Fiber<unknown, never>> = [
              ...fibers,
              ...Arr.map(Arr.fromIterable(subscriptionFibers), ([, fiber]) => fiber)
            ]
            return Effect.forEach(running, stopping, { concurrency: "unbounded", discard: true })
          })
        )
      )
      // `runCommand` and `listen` are called by the job, inside the fiber it forks (`commandFiber`, `startFiber`), so
      // that a defect in them is the command's, or the subscription's, with its key.
      const start = (decided: Core.Decided<Command>) =>
        commandFiber(
          deaths,
          Effect.suspend(() => runCommand(decided.command)),
          sending(decided),
          Effect.sync(() => void unanswered.delete(decided))
        ).pipe(
          Effect.provideContext(context),
          FiberSet.run(fibers)
        )
      // The stops of a job are awaited together, before any start of that job or a later one: a key that comes back
      // finds its old subscription released. The next message does not wait for them: the effects of the next state do.
      const perform = Effect.fnUntraced(function*({ gone, fresh, decided, done }: Job<Command, K>) {
        yield* Effect.forEach(
          gone,
          ([, generation]) =>
            FiberMap.get(subscriptionFibers, generation).pipe(
              Effect.flatMap(Opt.match({ onNone: () => Effect.void, onSome: stopping }))
            ),
          { concurrency: "unbounded", discard: true }
        )
        for (const [key, generation] of fresh) {
          yield* startFiber(deaths, key, () => listen(key), sending({ _tag: "Subscription", key, generation })).pipe(
            Effect.provideContext(context),
            FiberMap.run(subscriptionFibers, generation)
          )
        }
        yield* Effect.forEach(decided, start, { discard: true })
        if (done !== undefined) done()
      })
      // The fork, its assignment and the queue given are one step nothing interrupts: interrupted between the fork and
      // the assignment, the fiber that starts the effects would close its scope with a fiber of effects `stop` does not
      // know of. The fiber of effects is interruptible all the same, as a fiber forked where nothing interrupts is
      // (`FiberSet.run`). It does every job, those of the first state and of the messages sent before too, offered once
      // it is kept: so the effects of the first state start as those of every later one do, never on the run's fiber.
      yield* Effect.gen(function*() {
        while (true) yield* perform(yield* Queue.take(queued))
      }).pipe(
        Effect.provideContext(context),
        recorded,
        FiberSet.run(fibers),
        Effect.map((fiber) => {
          effects = fiber
          jobs = queued
          offer()
        }),
        Effect.uninterruptible
      )
    })
    const dying = Effect.andThen(died, outside)
    const tellDeath = () => {
      if (!dead()) return
      const commands = Array.from(unanswered as ReadonlySet<Core.Decided<Command>>, ({ command }) => command)
      attempt("onDied", () => onDied({ state: current, commands }))
    }
    // The effects of the states until a defect, in a scope whose end is the end of the engine. Then the mark of the end
    // once more, which waits for a step under way: the scope's own stop is added after steps that can be interrupted,
    // at a yield of the scheduler, and a scope interrupted before that closes without it.
    const run: Engine<State, Message, R, K, Command, Event>["run"] = (restore) =>
      Effect.exit(restore(effectsIn.pipe(Effect.andThen(dying), Effect.scoped))).pipe(
        Effect.tap(() => end)
      )
    return {
      effects: effectsIn,
      died: dying,
      run,
      tellDeath,
      after: (done: () => void) => {
        waiting.push({ gone: [], fresh: [], decided: [], done })
        owe(offer)
      },
      owe
    }
  }
  return { store, performing }
}

/**
 * Makes a store, by plain code: what applies the messages of a program, with no effect and no job. For a testing tool
 * whose scenario plays a program, and that performs itself what each step came to.
 */
export const store = <State, Message, Command, K, Event = unknown>(
  config: Config<State, Message, Command, K, Event>
): Store<State, Message, K, Command, Event> => assemble(config, false).store

/**
 * Makes the engine, with no fiber and no effect: its store, and the first job, which waits with every later one until
 * `effects` runs.
 */
export const build = <State, Message, Command, R, K, Event = unknown>(
  config: Config<State, Message, Command, K, Event> & Fibers<Message, Command, R, K>
): Engine<State, Message, R, K, Command, Event> => assemble(config, true).performing(config)

/**
 * The engine as the tests of the engine make it, in a scope: built, and its effects started at once. Only the tests
 * call it, and read the register they give it once the scope has closed, as the run does.
 */
export const make = <State, Message, Command, R, K, Event = unknown>(
  config: Config<State, Message, Command, K, Event> & Fibers<Message, Command, R, K>
): Effect.Effect<Engine<State, Message, R, K, Command, Event>, never, Exclude<R, Scope.Scope> | Scope.Scope> =>
  Effect.suspend(() => {
    const engine = build<State, Message, Command, R, K, Event>(config)
    return Effect.as(engine.effects, engine)
  })
