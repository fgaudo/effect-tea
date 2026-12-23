// For the tests of the notes, under `bun test`, and of their view, under React Native's jest preset: the two run apart.
import * as Opt from "effect/Option"
import type * as Note from "./note.ts"
import type { Message, Model } from "./notes.ts"

/** What the view of a page sends, in the order it draws it: what is typed is filled with the text given. */
const noteMessagesOf = (page: Note.Model, text: string): ReadonlyArray<Note.Message> =>
  page._tag === "Reading" ? [page.edit] : [{ ...page.typed, value: text }, page.save, page.cancel]

/**
 * What the view sends, in the order the test of the view acts: the header's Close, then the page's controls, what is
 * typed filled with the text given, each naming the page's instance; or the list's notes.
 */
export const notesMessagesOf = (model: Model, text: string): ReadonlyArray<Message> => {
  if (model._tag === "List") return model.notes.map(({ open }) => open)
  return [
    ...Opt.toArray(model.close),
    ...noteMessagesOf(model.model, text).map((message) => ({
      _tag: "Note" as const,
      instance: model.instance,
      message
    }))
  ]
}
