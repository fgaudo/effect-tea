import { type Folded, reject, type Transition } from "../update.ts"
import { failure } from "./failure.ts"

/**
 * Applies messages to a state with `update`, one after the other, and collects their commands and events.
 *
 * It tests the rules of `update` alone, without a run, and those of `external` the same way:
 * `applyAll(program.external, [Halted()], state)`. It takes only the test's messages. It fails when `update`
 * rejects one of them, and with the defect itself when `update` dies. The commands and the events are always lists,
 * empty where no step listed any.
 *
 * One that reads an `input` does not compile here, since nobody would give it the value: give it one, as
 * `applyAll((message: Message) => update(message, input), …)`.
 *
 * @param update - The program's `update`, or its `external`, which alone gives the types.
 * @param messages - The test's messages, applied in order.
 * @param from - The state to start from.
 * @returns The last state, with the commands and the events of every step, in order.
 *
 * @example
 * ```ts
 * expect(applyAll(update, ['Increment', 'Increment', 'Decrement'], { count: 0 }).state).toEqual({ count: 1 })
 * ```
 *
 * @see The guide, "Testing tools".
 */
export const applyAll = <State, Message, Command, Event>(
  // Written out, not `Update`: the reason is at `Update`.
  update: (message: Message) => (state: State) => Transition<State, Command, Event>,
  messages: ReadonlyArray<NoInfer<Message>>,
  from: NoInfer<State>
): Folded<State, Command, Event> => {
  // Added to in place: `appendStep` copies the lists at each step, which a long test would pay for quadratically.
  let state = from
  const commands: Array<Command> = []
  const events: Array<Event> = []
  for (const [index, message] of messages.entries()) {
    const result = update(message)(state)
    if (result === reject) throw failure(({ tags }) => `update rejected message ${index} (${tags(message)})`)
    state = result.state
    if (result.commands !== undefined) commands.push(...result.commands)
    if (result.events !== undefined) events.push(...result.events)
  }
  return { state, commands, events }
}
