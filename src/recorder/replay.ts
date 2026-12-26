import * as HashMap from "effect/HashMap"
import * as Opt from "effect/Option"
import type { Instance, Kept } from "../compose.ts"
import { type AnyProgram, type CommandOf, type InputOf, startOf, type StateOf } from "../program.ts"
import { reject, type Step } from "../update.ts"
import { answering, childrenOf, insideOf, numbered, placeOf } from "./origin.ts"
import type { AnySession, AnyStep, Session } from "./session.ts"

/**
 * What a program does with a session: what `replay` gives.
 *
 * @example
 * ```ts
 * const crashes = ({ alike, died }: Replay<typeof app>) => alike && Opt.isSome(died)
 * ```
 *
 * @see The guide, "Recording a run".
 */
export type Replay<P> = {
  /** The last state, or `None` where `init` threw. */
  readonly state: Opt.Option<StateOf<P>>
  /**
   * What each step came to here, until one that the program died on. `Impossible` is a message that nobody sends in this
   * history: the answer to a command that no step decided, or a message of a key that the state does not list.
   */
  readonly outcomes: ReadonlyArray<"Applied" | "Ignored" | "Died" | "Impossible">
  /** Whether each step came to what it came to in the run, whatever the program then died of. */
  readonly alike: boolean
  /**
   * What the program died of: what `init`, `update`, `external` or `subscriptions` threw, or `makeViewModel` of the
   * last state. It is the defect itself, the `cause` of the `ProgramDefect` of a run.
   */
  readonly died: Opt.Option<unknown>
  /**
   * The commands that the steps of the session decided, and that have no answer at the end, in order. Those of `init` come
   * first where the session is `FromStart`. Where it begins at a `state`, none is of before it, nor of the first step that
   * the program was started from.
   */
  readonly pending: ReadonlyArray<CommandOf<P>>
}

/**
 * Plays a session on a program, with no effect: it calls the program's pure functions as the run does, and runs no
 * command and no subscription, whose messages are in the session.
 *
 * Play it on the program that was recorded to see how a run died, and on the mended one to see that it no longer does.
 *
 * - An answer, or a message of a subscription, plays only where somebody sends it. On a program whose steps list other
 *   commands, or whose states list other keys, an origin is searched by its tags, and a message that nobody sends is
 *   `Impossible`. What a view sent, or whoever started the program, plays in every state, and so does an answer to a
 *   command decided before the `state` that a session begins at.
 * - `makeViewModel` is called on the last state alone: a view model of a state in the middle may never have been read.
 * - A defect of a command, of a subscription, of an option or of a renderer is not met here: `died` is `None`. The
 *   command that a run died in is in `pending`, where a step of the session decided it.
 * - A session that begins at a state plays on a program with the same declarations of children.
 *
 * It does not compile for a program that names an `input`, whose sessions are played on what `standalone` makes of it.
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
 * @see The guide, "Recording a run".
 */
export const replay = <P extends AnyProgram & ([InputOf<P>] extends [never] ? unknown : never)>(
  program: P,
  session: Session<NoInfer<P>>
): Replay<P> => {
  const { decided, died, outcomes, state } = play(program, session as AnySession, byTags(program))
  return {
    state,
    outcomes,
    alike: outcomes.length === session.steps.length &&
      session.steps.every(({ outcome }, index) => outcome === outcomes[index]),
    died,
    pending: decided.flatMap(({ answered, commands }) => commands.filter((_, at) => !answered.has(at)))
  } as Replay<P>
}

/** The commands that a step decided, with the places of those that were answered. */
type Decided = Readonly<{ commands: ReadonlyArray<unknown>; answered: Set<number> }>

type Origin<Tag> = Extract<AnyStep["origin"], { readonly _tag: Tag }>

/** How the message of the step at `index` finds who sends it in the history that is played. */
export type Finds = Readonly<{
  /** The command it answers, among those that each step decided so far, those of the first step first. */
  command: (
    index: number,
    step: Readonly<{ message: unknown; origin: Origin<"Command"> }>,
    decided: ReadonlyArray<Decided>
  ) => Readonly<{ step: number; at: number }> | undefined
  /** The place of its key among those of the state, or -1. */
  key: (
    index: number,
    step: Readonly<{ message: unknown; origin: Origin<"Subscription"> }>,
    keys: ReadonlyArray<unknown>
  ) => number
  /** What a view sends in this state in its place. */
  dispatch: (message: unknown, state: unknown) => unknown
}>

/** What `update` was given: the message, its origin in the history played, and the command, or the key, that sent it. */
type Sent = Readonly<{ message: unknown; origin: AnyStep["origin"]; sender: unknown }>

/** What playing a session gives. */
export type Played = Readonly<{
  state: Opt.Option<unknown>
  outcomes: Replay<AnyProgram>["outcomes"]
  /** What was sent at each step of `outcomes`, and nothing where nobody sent it. */
  sent: ReadonlyArray<Sent | undefined>
  died: Opt.Option<unknown>
  decided: ReadonlyArray<Decided>
}>

const free = () => true

// As a replay finds them, on a program that may be another than the recorded one.
export const byTags = (program: AnyProgram): Finds => ({
  command: (_, { message, origin }, decided) => {
    const { step } = origin
    const { answered, commands } = decided[step] ?? { answered: new Set(), commands: [] }
    const at = placeOf(program, "command", commands, origin, message, (at) => !answered.has(at))
    return at < 0 ? undefined : { step, at }
  },
  key: (_, { message, origin }, keys) => placeOf(program, "key", keys, origin, message, free),
  dispatch: (message) => message
})

type Slot = Opt.Option<Instance<unknown>> | HashMap.HashMap<unknown, Instance<unknown>>

// The state that a session begins at, as the program keeps it: each child with the `key` that its parent gives, of its
// own state and of what it reads, which the JSON of a session leaves out. In a state that the program made, it is equal
// to the one kept. Children by id, which have no `key`, stay in the order of the map given, in which the run listed
// their keys: it may be another than that of the list, where two ids have one `Hash`.
const keyed = (program: object, state: unknown, input?: unknown): unknown => {
  const inside = insideOf(program)
  if (inside !== undefined) {
    const whole = state as Readonly<{ input: unknown; state: unknown }>
    return { input: whole.input, state: keyed(inside, whole.state, whole.input) }
  }
  const said = childrenOf(program)
  if (said === undefined) return state
  const { children, own, starts } = state as Kept<unknown, Readonly<Record<string, Slot>>>
  const slots = Object.entries(said).map(([name, { given, listed, program }]) => {
    const slot = children[name] as Slot
    const entries = Opt.isOption(slot)
      ? Opt.toArray(slot).map((entry) => [undefined, entry] as const)
      : Array.from(slot)
    const keys = HashMap.fromIterable(listed(own, input))
    const there = entries.filter(([id]) => HashMap.has(keys, id))
    // Asked once for all the children of the name, and only where one is there, as the parent asks for it.
    const read = there.length === 0 ? undefined : given(own, input)
    // By a method of an array: a declaration of the child may throw, and no callback given to Effect may.
    const kept = there.map(([id, { instance, state }]) =>
      [id, { instance, key: Opt.getOrUndefined(HashMap.get(keys, id)), state: keyed(program, state, read) }] as const
    )
    return [name, Opt.isOption(slot) ? Opt.fromUndefinedOr(kept[0]?.[1]) : HashMap.fromIterable(kept)]
  })
  return { own, starts, children: Object.fromEntries(slots) }
}

/** Plays a session, whose messages find who sends them by `finds`. */
export const play = (program: AnyProgram, session: AnySession, finds: Finds): Played => {
  // One that begins at a state awaits there the answers to what was decided before it.
  const fromState = session._tag === "FromState"
  const outcomes: Array<Played["outcomes"][number]> = []
  const sent: Array<Sent | undefined> = []
  const decided: Array<Decided> = []
  const decide = (commands: ReadonlyArray<unknown> = []) => {
    decided.push({ commands, answered: new Set() })
  }
  const ended = (state: Opt.Option<unknown>, died: Opt.Option<unknown>): Played => ({
    state,
    outcomes,
    sent,
    died,
    decided
  })
  let state: unknown
  let keys: ReadonlyArray<unknown> = []
  const sentAt = (index: number, { message, origin }: AnyStep): Sent | undefined => {
    switch (origin._tag) {
      case "Command": {
        if (fromState && origin.step === 0) return { message, origin, sender: undefined }
        const place = finds.command(index, { message, origin }, decided)
        if (place === undefined) return undefined
        const { answered, commands } = decided[place.step] as Decided
        answered.add(place.at)
        const sender = commands[place.at]
        return { message: numbered(program, "command", message, sender), origin: { ...origin, ...place }, sender }
      }
      case "Subscription": {
        const at = finds.key(index, { message, origin }, keys)
        if (at < 0) return undefined
        const sender = keys[at]
        return { message: numbered(program, "key", message, sender), origin: { ...origin, at }, sender }
      }
      case "Dispatch":
        return { message: finds.dispatch(message, state), origin, sender: undefined }
      case "Parent":
        return { message, origin, sender: undefined }
    }
  }
  try {
    const first: Step<unknown, unknown> = fromState ? { state: session.state } : startOf(program.init, session.flags)
    state = first.state
    decide(first.commands)
  } catch (thrown) {
    return ended(Opt.none(), Opt.some(thrown))
  }
  try {
    if (fromState) state = keyed(program, state)
    // The keys of each new state are read, as the run reads them: a mended program makes another history, and one of its
    // states may be a defect.
    keys = program.subscriptions(state)
    for (const [index, step] of session.steps.entries()) {
      const given = sentAt(index, step)
      sent.push(given)
      if (given === undefined) {
        decide()
        outcomes.push("Impossible")
        continue
      }
      let result
      try {
        result = answering(program, given.origin)(given.message)(state)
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
      if (Object.is(result.state, state)) continue
      state = result.state
      keys = program.subscriptions(state)
    }
    program.makeViewModel(state)
  } catch (thrown) {
    return ended(Opt.some(state), Opt.some(thrown))
  }
  return ended(Opt.some(state), Opt.none())
}
