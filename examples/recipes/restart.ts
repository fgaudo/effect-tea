// Two notes that go on after a crash, from the step that their run gave as it died.
import {
  childById,
  type CommandOf,
  defect,
  type Execution,
  program,
  reject,
  start,
  type StateOf,
  type Step
} from "@fgaudo/effect-tea"
import { record } from "@fgaudo/effect-tea/recorder"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"

export class Disk extends Context.Service<
  Disk,
  { readonly write: (text: string) => Effect.Effect<void> }
>()("examples/recipes/Disk") {}

type Text = Readonly<{ text: string }>
export type Note = Data.TaggedEnum<{ Open: Text; Saving: Text }>
export const Note = Data.taggedEnum<Note>()

export type Message = Data.TaggedEnum<{ TextTyped: { value: string }; SaveClicked: object; Saved: object }>
const Message = Data.taggedEnum<Message>()

type Save = Readonly<{ _tag: "Save"; text: string }>

const runCommand = ({ text }: Save): Execution<Message, Disk> =>
  Effect.flatMap(Effect.service(Disk), (disk) => disk.write(text)).pipe(Effect.as(Message.Saved()), Effect.asSome)

export const note = program<{ state: Note; message: Message; command: Save }>().make({
  init: { state: Note.Open({ text: "" }) },
  update: (message) => (state) => {
    switch (message._tag) {
      case "TextTyped":
        return state._tag === "Open" ? { state: Note.Open({ text: message.value }) } : reject
      case "SaveClicked":
        return state._tag === "Open"
          ? { state: Note.Saving({ text: state.text }), commands: [{ _tag: "Save", text: state.text }] }
          : reject
      case "Saved":
        return state._tag === "Saving" ? { state: Note.Open({ text: state.text }) } : defect("Saved while not saving")
    }
  },
  runCommand,
  makeViewModel: ({ _tag, text }) =>
    _tag === "Saving"
      ? { _tag, text } as const
      : { _tag: "Open", text, typed: { _tag: "TextTyped" }, save: Message.SaveClicked() } as const
})

export type Name = "home" | "work"

export const notes = program<{ state: ReadonlyArray<Name> }>().withChildren({
  Note: childById(note, { ids: (names) => names })
}).make({
  init: { state: ["home", "work"] },
  makeViewModel: (names, children) => names.map((name) => ({ name, note: children.Note(name) }))
})

// #region start
/** Keeps what each run was given: after a crash, `session` gives what led to it. */
export const recorder = record(notes)

export type First = Step<StateOf<typeof notes>, CommandOf<typeof notes>>

/** Starts the notes from `init`. After a crash, `again` gives the step to start them from. */
export const startNotes = (init: First) => {
  let last = Opt.none<First>()
  const { app, run } = start({ ...recorder.program, init }, {
    onDied: (step) => {
      last = Opt.some(step)
    }
  })
  return { app, run, again: () => last }
}
// #endregion start
