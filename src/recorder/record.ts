import * as Cause from "effect/Cause"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as Predicate from "effect/Predicate"
import { type Decided, init as startedOf, type Source, type Started } from "../core.ts"
import type { ProgramDefect } from "../defect.ts"
import { type AnyProgram, startOf } from "../program.ts"
import { type Hears, madeKey, type Recorded, type Recorder, recorderKey } from "../recording.ts"
import type { Step } from "../update.ts"
import { answering, type Pieces, tagsOf } from "./origin.ts"
import type { AnyBeginning, AnySession, AnyStep, Session } from "./session.ts"

type Entry = Readonly<{
  message: unknown
  source: Source<unknown>
  outcome: AnyStep["outcome"]
  decided: ReadonlyArray<Decided<unknown>>
}>

/** What a session begins with, beside its steps, and the first step that its messages follow. */
type Beginning = Readonly<{
  said: AnyBeginning
  state: unknown
  decided: ReadonlyArray<Decided<unknown>>
}>

/** The messages of one start of the program. */
type Log = {
  beginning: Beginning
  entries: Array<Entry>
  /** The state after the older half of the entries, where the next cut begins. */
  half: unknown
}

const atState = (state: unknown): Beginning => ({ said: { _tag: "FromState", state }, state, decided: [] })

// Where the log of a start begins, or nothing where an `init` that is not the program's own died: there is no state,
// and the flags would be given to another `init` as they are played. The program's own is the one that it was made with
// (`madeKey`), since a program may be recorded once it is started elsewhere. `initial` is what `init` gave, or nothing.
const beginningOf = (
  program: Pieces,
  start: Parameters<Recorder>[0],
  initial: Opt.Option<Started<unknown, unknown>>
): Beginning | undefined => {
  if (start.init !== (program as Recorded)[madeKey]) {
    return Opt.isSome(initial) ? atState(initial.value.state) : undefined
  }
  const said: AnyBeginning = {
    _tag: "FromStart",
    ...(typeof start.init === "function" ? { flags: start.flags } : {})
  }
  // Of an `init` that died, no message follows, and the state is read by nobody.
  return Opt.isSome(initial) ? { said, ...initial.value } : { said, state: undefined, decided: [] }
}

// What `init` gave, without what the program was told as it started. It is called again only where the program was told
// something, which its first step holds too: it is pure, and it throws again where it died. Its commands are then those of
// the first step, the very ones that the answers come from.
const initialOf = ({ first, flags, init, told }: Parameters<Recorder>[0]): Opt.Option<Started<unknown, unknown>> => {
  if (Opt.isNone(told)) return first
  try {
    const { decided, state } = startedOf(startOf(init, flags))
    return Opt.some({ state, decided: Opt.isSome(first) ? first.value.decided.slice(0, decided.length) : decided })
  } catch {
    return Opt.none()
  }
}

// The steps of a log, each message with its origin. The run is played once more for the states whose keys it needs,
// which the log does not keep: a state for each message would cost the run its memory.
const sessionOf = (program: Pieces, { beginning, entries }: Log): AnySession => {
  // The place of each command, by its identity: an answer comes from the very one that a step decided.
  const places = new Map<unknown, Readonly<{ step: number; at: number }>>()
  const decide = (step: number, decided: ReadonlyArray<Decided<unknown>>) => {
    for (const [at, one] of decided.entries()) places.set(one, { step, at })
  }
  let state = beginning.state
  const originOf = (source: Source<unknown>): AnyStep["origin"] => {
    switch (source._tag) {
      case "Command": {
        // One that no step here decided was decided before the state that the session begins at.
        const place = places.get(source) ?? { step: 0, at: 0 }
        return { _tag: "Command", ...place, tags: tagsOf(program, "command", source.command) }
      }
      case "Subscription": {
        const keys: ReadonlyArray<unknown> = program.subscriptions(state)
        const at = keys.findIndex((key) => Equal.equals(key, source.key))
        return { _tag: "Subscription", at, tags: tagsOf(program, "key", source.key) }
      }
      default:
        return { _tag: source._tag }
    }
  }
  decide(0, beginning.decided)
  const steps = entries.map(({ decided, message, outcome, source }, index): AnyStep => {
    const origin = originOf(source)
    decide(index + 1, decided)
    if (outcome === "Applied") {
      state = (answering(program, origin)(message)(state) as Step<unknown, unknown, unknown>).state
    }
    return { message, origin, outcome }
  })
  return { ...beginning.said, steps }
}

/**
 * Records a program: gives the program that keeps the messages of its runs, and what reads them.
 *
 * Start the `program` that it gives in the place of yours, with `start`, `Host`, `drive` or `rehearse`. It runs as yours
 * does.
 *
 * - `session(died)` is what the run that died of `died` was given: the cause that it ended with, or a `ProgramDefect` of
 *   it, as `reportError` and an error boundary get it. It is `None` of a run that was stopped, of a defect of another
 *   program, and where the program was started from another `init`, which threw.
 * - `latest()` is what the latest start was given so far, or an earlier one that was sent a message since. It is for a
 *   test, and `None` before a start, and after one from another `init`, which threw.
 * - One `record` serves every start of its program, runs that go on at once included: make it once, outside a component.
 * - A session holds at most `limit` messages, 10,000 by default. When it is full, the older half goes, and the session
 *   begins at the state that the others began in.
 * - A program started from another `init` records the same, whichever comes first: `record({ ...program, init })`, or
 *   `{ ...record(program).program, init }`. Record a program with flags first: where `init` is a step, the types of the
 *   other form have none, and the codec made for the program refuses its session.
 * - The program recorded is the one that is started. A recorded program declared as a child records nothing.
 *
 * A `limit` that is not a whole number from 1 is an error, thrown here.
 *
 * @param program - The program to record, made with `make`.
 * @param options - `limit`, the most messages that a session holds.
 * @returns The program to start, `session`, of a run that died, and `latest`, of the latest start.
 *
 * @example
 * ```ts
 * const recorder = record(app)
 * const { app: handle, run } = start(recorder.program)
 * Effect.runFork(Effect.onError(run, (cause) => Effect.sync(() => Opt.map(recorder.session(cause), report))))
 * ```
 *
 * @see The guide, "Recording a run".
 */
export const record = <P extends AnyProgram>(
  program: P,
  { limit = 10_000 }: { readonly limit?: number } = {}
): {
  /** The program to start, in the place of the one given. */
  readonly program: P
  /** What the run that died of `died` was given: the cause that it ended with, or a defect of it. */
  readonly session: (died: Cause.Cause<unknown> | ProgramDefect) => Opt.Option<Session<P>>
  /** What the latest start was given so far, or `None` before one. */
  readonly latest: () => Opt.Option<Session<P>>
} => {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error(`record: a limit of ${limit}: give a whole number of messages, from 1`)
  }
  // Without the `init` that it was given, which may hold a first step that nothing else holds: what is closed over here
  // lives as long as the run.
  const { init: _, ...pieces } = program as AnyProgram
  // How many go when a log is full: the larger half of an odd limit.
  const older = Math.ceil(limit / 2)
  let current: Log | undefined
  const diedOf = new WeakMap<object, Log>()
  const recorder: Recorder = (start) => {
    const initial = initialOf(start)
    const beginning = beginningOf(pieces, start, initial)
    const log: Log | undefined = beginning === undefined ? undefined : { beginning, entries: [], half: undefined }
    current = log
    const hears: Hears = ({ arrived, before, message, source }) => {
      if (log === undefined) return
      // Of two starts, as React makes under StrictMode, the one that is sent messages is the run's.
      current = log
      // Where the messages after the older half begin, which is here again where the cut leaves a half.
      if (log.entries.length === older) log.half = before
      if (log.entries.length === limit) {
        log.beginning = atState(log.half)
        log.entries = log.entries.slice(older)
        if (log.entries.length === older) log.half = before
      }
      const step = Opt.getOrUndefined(arrived)
      log.entries.push({
        message,
        source,
        outcome: step === undefined ? "Died" : step._tag === "Applied" ? "Applied" : "Ignored",
        decided: step?._tag === "Applied" ? step.decided : []
      })
    }
    // What the program was told as it started is its first message, which `external` died on where there is no first
    // step.
    if (Opt.isSome(start.told) && Opt.isSome(initial)) {
      const { decided, state: before } = initial.value
      hears({
        message: start.told.value,
        source: { _tag: "Parent" },
        before,
        arrived: Opt.map(start.first, (first) => ({
          _tag: "Applied",
          next: first.state,
          changed: true,
          commands: [],
          decided: first.decided.slice(decided.length),
          events: []
        }))
      })
    }
    // Held as long as someone holds the defect, and by nothing of the recorder's.
    const dies = (defect: unknown) => {
      if (log !== undefined && Predicate.isObject(defect)) diedOf.set(defect, log)
    }
    return { hears, dies }
  }
  return {
    program: { ...program, [recorderKey]: recorder },
    session: (died) => {
      const defects = Cause.isCause(died)
        ? died.reasons.flatMap((reason) => Cause.isDieReason(reason) ? [reason.defect] : [])
        : [died]
      for (const defect of defects) {
        const log = Predicate.isObject(defect) ? diedOf.get(defect) : undefined
        if (log !== undefined) return Opt.some(sessionOf(pieces, log) as Session<P>)
      }
      return Opt.none()
    },
    latest: () => Opt.map(Opt.fromUndefinedOr(current), (log) => sessionOf(pieces, log) as Session<P>)
  }
}
