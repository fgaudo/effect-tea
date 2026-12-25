import * as Opt from "effect/Option"
import { type AnyProgram, type CommandOf, startOf, type StateOf } from "../program.ts"
import { reject, type Step } from "../update.ts"
import { answering, numbered, placeOf } from "./origin.ts"
import type { AnySession, Session } from "./session.ts"

/**
 * What a program does with a session: what `replay` gives.
 *
 * @example
 * ```ts
 * const crashes = ({ alike, died }: Replay<typeof app>) => alike && Opt.isSome(died)
 * ```
 *
 * @see The guide, "Running".
 */
export type Replay<P> = {
  /** The last state, or `None` where `init` threw. */
  readonly state: Opt.Option<StateOf<P>>
  /**
   * What each step came to here, until one that the program died on. `Impossible` is a message that nobody sends in this
   * history: the answer to a command that no step decided, or a message of a key that the state does not list.
   */
  readonly outcomes: ReadonlyArray<"Applied" | "Ignored" | "Died" | "Impossible">
  /** Whether each step came to what it came to in the run. */
  readonly alike: boolean
  /**
   * What the program died of: what `init`, `update`, `external` or `subscriptions` threw, or `makeModel` of the last
   * state. It is the defect itself, the `cause` of the `ProgramDefect` of a run.
   */
  readonly died: Opt.Option<unknown>
  /**
   * The commands that the steps of the session decided, the first step included, and that have no answer at the end, in
   * order. None is of before the `state` that a session begins at.
   */
  readonly pending: ReadonlyArray<CommandOf<P>>
}

/**
 * Plays a session on a program, with no effect: it calls the program's pure functions as the run does, and runs no
 * command and no subscription, whose messages are in the session.
 *
 * Play it on the program that was recorded to see how a run died, and on the mended one to see that it no longer does.
 *
 * - A message plays only where somebody could send it. On a program whose steps list other commands, or whose states
 *   list other keys, an origin is searched by its tags, and a message that nobody sends is `Impossible`.
 * - `makeModel` is called on the last state alone: a model of a state in the middle may never have been read.
 * - A defect of a command, of a subscription, of an option or of a renderer is not met here: `died` is `None`. The
 *   command that a run died in is in `pending`, where a step of the session decided it.
 * - A session that begins at a state plays on a program with the same declarations of children.
 *
 * @param program - The program to play it on.
 * @param session - What `record` gave, or a codec of `sessionCodec` read.
 * @returns The last state, what each step came to, and what the program died of.
 *
 * @example
 * ```ts
 * const { alike, died } = replay(app, session)
 * ```
 *
 * @see The guide, "Running".
 */
export const replay = <P extends AnyProgram>(program: P, session: Session<NoInfer<P>>): Replay<P> =>
  play(program, session as AnySession) as Replay<P>

const free = () => true

const play = (program: AnyProgram, session: AnySession): Replay<AnyProgram> => {
  // One that begins at a state awaits there the answers to what was decided before it.
  const fromState = "state" in session
  const outcomes: Array<Replay<AnyProgram>["outcomes"][number]> = []
  // The commands that each step decided, those of the first step first, with the places that were answered.
  const decided: Array<Readonly<{ commands: ReadonlyArray<unknown>; answered: Set<number> }>> = []
  const decide = (commands: ReadonlyArray<unknown> = []) => {
    decided.push({ commands, answered: new Set() })
  }
  const ended = (state: Opt.Option<unknown>, died: Opt.Option<unknown>): Replay<AnyProgram> => ({
    state,
    outcomes,
    alike: outcomes.length === session.steps.length &&
      session.steps.every(({ outcome }, index) => outcome === outcomes[index]),
    died,
    pending: decided.flatMap(({ answered, commands }) => commands.filter((_, at) => !answered.has(at))) as never
  })
  let state: unknown
  let keys: ReadonlyArray<unknown> = []
  // What sent a message here, or nothing where nobody did: `None` of a sender that says nothing of the message.
  const senderOf = (
    origin: AnySession["steps"][number]["origin"],
    message: unknown
  ): Opt.Option<unknown> | undefined => {
    if (origin._tag === "Command" && !(fromState && origin.step === 0)) {
      const { answered, commands } = decided[origin.step] ?? { answered: new Set(), commands: [] }
      const at = placeOf(program, "command", commands, origin, message, (at) => !answered.has(at))
      if (at < 0) return undefined
      answered.add(at)
      return Opt.some(commands[at])
    }
    if (origin._tag === "Subscription") {
      const at = placeOf(program, "key", keys, origin, message, free)
      return at < 0 ? undefined : Opt.some(keys[at])
    }
    return Opt.none()
  }
  try {
    const first: Step<unknown, unknown> = fromState ? { state: session.state } : startOf(program.init, session.flags)
    state = first.state
    decide(first.commands)
  } catch (thrown) {
    return ended(Opt.none(), Opt.some(thrown))
  }
  try {
    // The keys of each new state are read, as the run reads them: a mended program makes another history, and one of its
    // states may be a defect. What a program is told first may be a part of its first step, as `Host` makes it: the run
    // then read the keys of the state after it alone.
    const told = session.steps[0]?.origin._tag === "Parent"
    if (!told) keys = program.subscriptions(state)
    for (const [index, { message, origin }] of session.steps.entries()) {
      const sender = senderOf(origin, message)
      if (sender === undefined) {
        decide()
        outcomes.push("Impossible")
        continue
      }
      const kind = origin._tag === "Command" ? "command" : "key"
      const given = Opt.isSome(sender) ? numbered(program, kind, message, sender.value) : message
      let result
      try {
        result = answering(program, origin)(given)(state)
      } catch (thrown) {
        outcomes.push("Died")
        return ended(Opt.some(state), Opt.some(thrown))
      }
      if (result === reject) {
        decide()
        outcomes.push("Ignored")
        continue
      }
      decide(result.commands)
      outcomes.push("Applied")
      if (Object.is(result.state, state) && !(told && index === 0)) continue
      state = result.state
      keys = program.subscriptions(state)
    }
    program.makeModel(state)
  } catch (thrown) {
    return ended(Opt.some(state), Opt.some(thrown))
  }
  return ended(Opt.some(state), Opt.none())
}
