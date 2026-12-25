import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import type { Source } from "../core.ts"
import { type AnyProgram, startOf } from "../program.ts"
import { type Hears, madeKey, type Recorded, type Recorder, recorderKey } from "../recording.ts"
import type { Step } from "../update.ts"
import { answering, tagsOf } from "./origin.ts"
import type { AnyBeginning, AnySession, AnyStep, Session } from "./session.ts"

type Entry = Readonly<{
  message: unknown
  source: Source<unknown>
  outcome: AnyStep["outcome"]
  commands: ReadonlyArray<unknown>
}>

/** What a session begins with, beside its steps, and the first step that its messages follow. */
type Beginning = Readonly<{
  said: AnyBeginning
  state: unknown
  commands: ReadonlyArray<unknown>
}>

/** The messages of one start of the program. */
type Log = {
  beginning: Beginning
  entries: Array<Entry>
  /** The state after the older half of the entries, where the next cut begins. */
  half: unknown
}

const atState = (state: unknown): Beginning => ({ said: { _tag: "FromState", state }, state, commands: [] })

// Where the log of a start begins, or nothing where an `init` that is not the program's own died: there is no state,
// and the flags would be given to another `init` as they are played. The program's own is the one that it was made with
// (`madeKey`), since a program may be recorded once it is started elsewhere. `step` is what `init` gave, or nothing.
const beginningOf = (
  program: AnyProgram,
  start: Parameters<Recorder>[0],
  step: Opt.Option<Step<unknown, unknown>>
): Beginning | undefined => {
  if (start.init !== (program as Recorded)[madeKey]) {
    return Opt.isSome(step) ? atState(step.value.state) : undefined
  }
  const said: AnyBeginning = {
    _tag: "FromStart",
    ...(typeof start.init === "function" ? { flags: start.flags } : {})
  }
  // Of an `init` that died, no message follows, and the state is read by nobody.
  return Opt.isSome(step)
    ? { said, state: step.value.state, commands: step.value.commands ?? [] }
    : { said, state: undefined, commands: [] }
}

// What `init` gave, without what the program was told as it started. It is called again only where the program was told
// something, which its first step holds too: it is pure, and it throws again where it died. Its commands are then those of
// the first step, the very values that the answers carry, and not their copies.
const initialOf = ({ first, flags, init, told }: Parameters<Recorder>[0]): Opt.Option<Step<unknown, unknown>> => {
  if (Opt.isNone(told)) return first
  try {
    const { commands = [], state } = startOf(init, flags)
    return Opt.some({
      state,
      commands: Opt.isSome(first) ? (first.value.commands ?? []).slice(0, commands.length) : commands
    })
  } catch {
    return Opt.none()
  }
}

// The steps of a log, each message with its origin. The run is played once more for the states whose keys it needs,
// which the log does not keep: a state for each message would cost the run its memory.
const sessionOf = (program: AnyProgram, { beginning, entries }: Log): AnySession => {
  // The places of the commands with no answer yet, by identity, since a step decides the very value that its answer
  // carries. Two that are one value, as two equal strings, answer one for the other.
  const places = new Map<unknown, Array<Readonly<{ step: number; at: number }>>>()
  const decide = (step: number, commands: ReadonlyArray<unknown>) => {
    for (const [at, command] of commands.entries()) {
      const known = places.get(command)
      if (known === undefined) places.set(command, [{ step, at }])
      else known.push({ step, at })
    }
  }
  let state = beginning.state
  const originOf = (source: Source<unknown>): AnyStep["origin"] => {
    switch (source._tag) {
      case "Command": {
        // One that no step here decided was decided before the state that the session begins at.
        const place = places.get(source.command)?.shift() ?? { step: 0, at: 0 }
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
  decide(0, beginning.commands)
  const steps = entries.map(({ commands, message, outcome, source }, index): AnyStep => {
    const origin = originOf(source)
    decide(index + 1, commands)
    if (outcome === "Applied") {
      state = (answering(program, origin)(message)(state) as Step<unknown, unknown, unknown>).state
    }
    return { message, origin, outcome }
  })
  return { ...beginning.said, steps }
}

/**
 * Records a program: gives the program that keeps the messages of its run, and `session`, which reads them.
 *
 * Start the `program` that it gives in the place of yours, with `start`, `Host`, `drive` or `rehearse`. It runs as yours
 * does.
 *
 * - `session()` is what the run was given so far: read it as a run dies, before the program starts again. It is `None`
 *   before a start alone, and where the program was started from another `init`, which threw.
 * - A session holds at most `limit` messages, 10,000 by default. When it is full, the older half goes, and the session
 *   begins at the state that the others began in.
 * - A program started from another `init` records the same, whichever comes first: `record({ ...program, init })`, or
 *   `{ ...record(program).program, init }`. Record a program with flags first: where `init` is a step, the types of the
 *   other form have none, and the codec made for the program refuses its session.
 * - The program recorded is the one that is started. A recorded program declared as a child records nothing.
 * - Where a program starts more than once, the session is of its latest start, or of an earlier one that was sent a
 *   message since. Two starts that run at once, as those of two `Host`, take a `record` each.
 *
 * A `limit` that is not a whole number from 1 is an error, thrown here.
 *
 * @param program - The program to record, made with `make`.
 * @param options - `limit`, the most messages that a session holds.
 * @returns The program to start, and `session`, which gives what its run was given.
 *
 * @example
 * ```ts
 * const recorder = record(app)
 * const { app: handle, run } = start(recorder.program)
 * Effect.runPromiseExit(run).then(() => Opt.map(recorder.session(), report))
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
  /** What the run was given so far, or `None` before a start. */
  readonly session: () => Opt.Option<Session<P>>
} => {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error(`record: a limit of ${limit}: give a whole number of messages, from 1`)
  }
  // How many go when a log is full: the larger half of an odd limit.
  const older = Math.ceil(limit / 2)
  let current: Log | undefined
  const recorder: Recorder = (start) => {
    const initial = initialOf(start)
    const beginning = beginningOf(program, start, initial)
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
        commands: step?._tag === "Applied" ? step.commands : []
      })
    }
    // What the program was told as it started is its first message, which `external` died on where there is no first
    // step.
    if (Opt.isSome(start.told) && Opt.isSome(initial)) {
      const { commands = [], state: before } = initial.value
      hears({
        message: start.told.value,
        source: { _tag: "Parent" },
        before,
        arrived: Opt.map(start.first, (first) => ({
          _tag: "Applied",
          next: first.state,
          changed: true,
          commands: (first.commands ?? []).slice(commands.length),
          events: []
        }))
      })
    }
    return hears
  }
  return {
    program: { ...program, [recorderKey]: recorder },
    session: () => current === undefined ? Opt.none() : Opt.some(sessionOf(program, current) as Session<P>)
  }
}
