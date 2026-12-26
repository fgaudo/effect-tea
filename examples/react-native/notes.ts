// A list of notes, and a page over it that shows one. The page is a child declared with `childWhen`, started again at
// each visit. A press of the device's back button cancels the page's edit, or closes the page: the parent reads which
// from the page's output. The view model holds the message of a press while the page is there to take it, and `App.tsx`
// reads it there at each press, so that the press is taken by the state current as the platform asks. The header
// closes the page only where it shows no edit.
import { childWhen, defect, type MessageOf, program, reject, type StateOf, type ViewModelOf } from "@fgaudo/effect-tea"
import * as Arr from "effect/Array"
import * as Data from "effect/Data"
import * as Opt from "effect/Option"
import * as Note from "./note.ts"

/** The parent's own state: the notes, and the one open, by its place in the list. */
export type Own = Readonly<{ notes: ReadonlyArray<string>; open: Opt.Option<number> }>

type OwnMessage = Data.TaggedEnum<{
  NoteOpened: { index: number }
  CloseClicked: object
  BackPressed: object
}>

// Not exported, so that no view calls its constructors, as the guide's "View model" says.
const OwnMessage = Data.taggedEnum<OwnMessage>()

// Whether the page closes, at a tap on the header or at a press of back: where it shows no edit. Where it shows one,
// back cancels the edit, and the header shows no Close.
const closes = ({ editing }: Note.Output) => !editing

/**
 * How the parent takes what its page saved: into the note open, which the page was started from. A page is there only
 * while a note is open, since a parent's children are those its state lists.
 */
export const saved = (event: Note.Event) => (state: Own) =>
  Opt.match(Opt.flatMap(state.open, (index) => Arr.replace(state.notes, index, event.text)), {
    onNone: () => defect("A note was saved while none was open"),
    onSome: (notes) => ({ state: { notes, open: Opt.none<number>() } })
  })

export const notes = program<{ state: Own; message: OwnMessage }>().withChildren({
  // There while a note is open, and started from its text: a note opened again starts again, and so does another one.
  Note: childWhen(Note.note, {
    flags: (state) => Opt.flatMap(state.open, (index) => Opt.map(Arr.get(state.notes, index), (text) => ({ text }))),
    key: (state) => state.open
  })
}).make({
  init: { state: { notes: ["Milk", "Call the plumber", "Return the books"], open: Opt.none() } },
  update: (message, children) => (state) => {
    switch (message._tag) {
      // A second tap, from the list still on screen as the page opens, changes nothing, and neither does a place that
      // the list does not have: the state holds the index of a note only.
      case "NoteOpened":
        return Opt.isNone(state.open) && Number.isInteger(message.index) &&
            Opt.isSome(Arr.get(state.notes, message.index))
          ? { state: { ...state, open: Opt.some(message.index) } }
          : reject
      // A tap on the header drawn before an edit began changes nothing, and neither does one drawn before the page
      // closed, while no other is open. One of an earlier visit would close the page open now: the views send none,
      // since a `Pressable` taken off the screen calls no handler.
      case "CloseClicked":
        return Opt.exists(children.Note.output(), closes) ? { state: { ...state, open: Opt.none() } } : reject
      // A press is sent from the view model, which holds it only while the page is there. A message of the view model
      // may arrive in any state, as "Rejections and defects" says, and one with no page is rejected.
      case "BackPressed":
        return Opt.match(children.Note.output(), {
          onNone: () => reject,
          onSome: (page) =>
            closes(page)
              ? { state: { ...state, open: Opt.none() } }
              : { state, tell: [{ _tag: "Note", message: { _tag: "BackPressed" } }] }
        })
    }
  },
  onEvent: { Note: saved },
  // The page is read once, with the number of its instance, which its view's dispatch and key are given.
  makeViewModel: (state, children) =>
    Opt.match(
      Opt.all({ instance: children.Note.instance(), viewModel: children.Note(), output: children.Note.output() }),
      {
        onNone: () => ({
          _tag: "List" as const,
          notes: Arr.map(state.notes, (text, index) => ({ text, open: OwnMessage.NoteOpened({ index }) }))
        }),
        onSome: ({ instance, viewModel, output }) => ({
          _tag: "Note" as const,
          instance,
          viewModel,
          close: closes(output) ? Opt.some(OwnMessage.CloseClicked()) : Opt.none(),
          back: OwnMessage.BackPressed()
        })
      }
    )
})

/** The parent's whole state: its own, and the page that the library keeps. */
export type State = StateOf<typeof notes>

export type ViewModel = ViewModelOf<typeof notes>

/** The parent's messages: its own, and `{ _tag: 'Note', message }`, made by the library from the page's. */
export type Message = MessageOf<typeof notes>
