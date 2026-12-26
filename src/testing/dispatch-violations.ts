import * as Equal from "effect/Equal"
import * as HashSet from "effect/HashSet"
import { reject, type Step, type Transition } from "../update.ts"

/**
 * A way a view model breaks its agreement with `update` in a state, as `dispatchViolations` finds it.
 *
 * @example
 * ```ts
 * expect(dispatchViolations(update, { state: { count: 0 }, held: ['Decrement'] }))
 *   .toEqual([{ _tag: 'Rejected', message: 'Decrement' }])
 * ```
 *
 * @see The guide, "Testing tools".
 */
export type DispatchViolation<Message> = {
  /**
   * Which check the message breaks:
   * - `Rejected`, a message the view model holds that `update` rejects: a button shown in the wrong state;
   * - `Inert`, a message the view model holds whose step does nothing: a control shown that does nothing;
   * - `ActsTwice`, a message the view model holds that acts again when sent twice from the same view model, as a double
   *   tap would: a one-shot action would happen twice;
   * - `Missing`, a candidate `update` accepts that the view model does not hold: a control missing from the screen.
   */
  readonly _tag: "Rejected" | "Inert" | "ActsTwice" | "Missing"
  /** The message that breaks it. */
  readonly message: Message
}

// The one meaning the tool gives to "changes nothing", for a message held, sent once or twice, and for a candidate
// alike.
const doesNothing = <State, Command, Event>(step: Step<State, Command, Event>, state: State): boolean =>
  Equal.equals(step.state, state)
  && (step.commands?.length ?? 0) === 0
  && (step.events?.length ?? 0) === 0

/**
 * Checks a view model against `update` in a state, both ways, by the messages the view model holds there.
 *
 * It finds four kinds of violation:
 *
 * - `Rejected`: `update` rejects a message the view model holds.
 * - `Inert`: the step of a message the view model holds does nothing. Doing nothing means the same state by `Equal`,
 *   with no commands and no events. Keep states data: a value without structural equality compares by reference. An
 *   `inert` message is not reported.
 * - `ActsTwice`: a message the view model holds acts again when sent twice from the same view model, by the same rule.
 * - `Missing`: a candidate that `update` accepts is not among the messages held, compared by `Equal`. A candidate whose
 *   step does nothing is not missing. A `withheld` candidate is not missing either.
 *
 * Without candidates, it checks only the messages it is given. It calls `update` without a run, and fails with the
 * defect itself when `update` dies.
 *
 * An `update` that reads an `input` does not compile here, since nobody would give it the value: give it one, as
 * `(message: Message) => update(message, input)`.
 *
 * @param update - The program's `update`.
 * @param options - `state`, the state to check in; `held`, the messages the view model of that state holds, as the test
 * reads them from `program.makeViewModel(state)`; `candidates`, what a user could ask for; `repeatable`, the messages
 * meant to act again in a state when sent twice (a "+1"), which must still do something; `inert`, the messages a view
 * model may hold in a state though their step does nothing there; `withheld`, the messages a view model may leave out
 * on purpose in a state.
 * @returns Every violation it finds, so that a test asserts there are none.
 *
 * @example
 * ```ts
 * expect(dispatchViolations(update, {
 *   state: { count },
 *   held: messagesOf(counter.makeViewModel({ count })),
 *   candidates: ['Increment', 'Decrement'],
 *   repeatable: () => true,
 * })).toEqual([])
 * ```
 *
 * @see The guide, "Testing tools".
 */
export const dispatchViolations = <State, Message, Command, Event>(
  // Written out, not `Update`: the reason is at `Update`.
  update: (message: Message) => (state: State) => Transition<State, Command, Event>,
  { state, held, candidates = [], repeatable = () => false, inert = () => false, withheld = () => false }: Readonly<{
    state: State
    held: Iterable<Message>
    candidates?: Iterable<Message>
    repeatable?: (message: Message, state: State) => boolean
    inert?: (message: Message, state: State) => boolean
    withheld?: (message: Message, state: State) => boolean
  }>
): ReadonlyArray<DispatchViolation<Message>> => {
  const shown = Array.from(held)
  const wrong = shown.flatMap((message): ReadonlyArray<DispatchViolation<Message>> => {
    const first = update(message)(state)
    if (first === reject) return [{ _tag: "Rejected", message }]
    // Sent again from the state it leaves, a step that does nothing does nothing again: `ActsTwice` has nothing to ask.
    if (doesNothing(first, state)) return inert(message, state) ? [] : [{ _tag: "Inert", message }]
    if (repeatable(message, state)) return []
    const second = update(message)(first.state)
    return second !== reject && !doesNothing(second, first.state) ? [{ _tag: "ActsTwice", message }] : []
  })
  const asked = Array.from(candidates)
  // Looked up by `Equal`: a list read again for each candidate costs the messages held times the candidates. With no
  // candidate, no message is hashed: `toEqual` may then find two equal values different (the guide's "Testing").
  const shownSet = HashSet.fromIterable(asked.length === 0 ? [] : shown)
  const missing = asked.flatMap((message): ReadonlyArray<DispatchViolation<Message>> => {
    const step = update(message)(state)
    return step !== reject && !doesNothing(step, state) && !withheld(message, state)
        && !HashSet.has(shownSet, message)
      ? [{ _tag: "Missing", message }]
      : []
  })
  return [...wrong, ...missing]
}
