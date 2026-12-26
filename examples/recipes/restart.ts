// Notes that go on after a crash, from the last state that a message made.
import { defect, type Execution, program, reject, start, type Step } from "@fgaudo/effect-tea"
import { record } from "@fgaudo/effect-tea/recorder"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"

export class Disk extends Context.Service<
  Disk,
  { readonly write: (text: string) => Effect.Effect<void> }
>()("examples/recipes/Disk") {}

export type State = Data.TaggedEnum<{ Open: { text: string }; Saving: { text: string } }>
export const State = Data.taggedEnum<State>()

export type Message = Data.TaggedEnum<{ TextTyped: { value: string }; SaveClicked: object; Saved: object }>
const Message = Data.taggedEnum<Message>()

export type Command = Readonly<{ _tag: "Save"; text: string }>

const runCommand = ({ text }: Command): Execution<Message, Disk> =>
  Effect.flatMap(Effect.service(Disk), (disk) => disk.write(text)).pipe(Effect.as(Message.Saved()), Effect.asSome)

export const notes = program<{ state: State; message: Message; command: Command }>().make({
  init: { state: State.Open({ text: "" }) },
  update: (message) => (state) => {
    switch (message._tag) {
      case "TextTyped":
        return state._tag === "Open" ? { state: State.Open({ text: message.value }) } : reject
      case "SaveClicked":
        return state._tag === "Open"
          ? { state: State.Saving({ text: state.text }), commands: [{ _tag: "Save", text: state.text }] }
          : reject
      case "Saved":
        return state._tag === "Saving" ? { state: State.Open({ text: state.text }) } : defect("Saved while not saving")
    }
  },
  runCommand,
  makeViewModel: ({ _tag, text }) =>
    _tag === "Saving"
      ? { _tag, text } as const
      : { _tag: "Open", text, typed: { _tag: "TextTyped" }, save: Message.SaveClicked() } as const
})

// #region start
/** Keeps what each run was given: after a crash, `session` gives what led to it. */
export const recorder = record(notes)

/** Starts the notes from `init`. After a crash, `again` gives the step to start them from. */
export const startNotes = (init: Step<State, Command>) => {
  let last = init.state
  const { app, run } = start({ ...recorder.program, init }, {
    onApplied: ({ after }) => {
      last = after
    }
  })
  const again = (): Step<State, Command> => ({
    state: last,
    // The answer to the last run's save never comes here, so the save is asked again.
    commands: last._tag === "Saving" ? [{ _tag: "Save", text: last.text }] : []
  })
  return { app, run, again }
}
// #endregion start
