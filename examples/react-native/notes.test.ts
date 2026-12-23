// The program of the notes, which needs no React Native: `bun test` runs these. Its view, and the listener of the back
// button, are tested in `views.test_jest.tsx`.
import { InvariantDefect, reject } from "@fgaudo/effect-tea"
import { applyAll, dispatchViolations, stateOf } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Arr from "effect/Array"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as fc from "fast-check"
import * as Note from "./note.ts"
import { notesMessagesOf } from "./notes.test_reader.ts"
import { type Message, type Model, notes, saved, type State } from "./notes.ts"

describe("notes", () => {
  const opened = (index: number) => ({ _tag: "NoteOpened", index }) as const
  // A message of the page, as its view's dispatch sends it: naming the instance it was drawn for, the first by default.
  const onPage = (message: Note.Message, instance = 1): Message => ({ _tag: "Note", instance, message })
  const edit = onPage({ _tag: "EditClicked" })
  const backPressed: Message = { _tag: "BackPressed" }
  const pageOf = (state: State) => Opt.map(state.children.Note, (note) => note.state)
  const list = notes.init.state
  const reading = stateOf(notes, { ...list.own, open: Opt.some(0) }, { Note: Note.State.Reading({ text: "Milk" }) })
  const editing = stateOf(notes, { ...list.own, open: Opt.some(0) }, {
    Note: Note.State.Editing({ text: "Milk", draft: "Mil" })
  })

  // Any valid state, made anew on each draw: the list, or one of its notes open, whose page holds the text it has in
  // the list, since a save closes the page.
  const state: fc.Arbitrary<State> = fc.array(fc.string(), { maxLength: 4 }).chain((texts) => {
    const closed = fc.constant(null).map(() => stateOf(notes, { notes: texts, open: Opt.none() }, {}))
    if (texts.length === 0) return closed
    const open = fc.record({
      index: fc.nat({ max: texts.length - 1 }),
      draft: fc.option(fc.string())
    }).map(({ draft, index }) => {
      const text = texts[index] ?? ""
      return stateOf(notes, { notes: texts, open: Opt.some(index) }, {
        Note: draft === null ? Note.State.Reading({ text }) : Note.State.Editing({ text, draft })
      })
    })
    return fc.oneof(closed, open)
  })

  test("a note opens, is edited and saved, and the list holds what was saved", () => {
    const typed = onPage({ _tag: "DraftTyped", value: "Oat milk" })
    const { state } = applyAll(notes.update, [opened(0), edit, typed, onPage({ _tag: "SaveClicked" })], list)
    expect(state.own).toEqual({ notes: ["Oat milk", "Call the plumber", "Return the books"], open: Opt.none() })
    expect(state.children.Note).toEqual(Opt.none())
  })

  test("a note is opened only from a list, and only at a place the list has", () => {
    const { state } = applyAll(notes.update, [opened(1)], list)
    expect(state.own).toEqual({ ...list.own, open: Opt.some(1) })
    expect(pageOf(state)).toEqual(Opt.some(Note.State.Reading({ text: "Call the plumber" })))
    expect(notes.update(opened(0))(state)).toBe(reject)
    for (const index of [-1, 3, 0.5]) expect(notes.update(opened(index))(list)).toBe(reject)
  })

  test("the header closes a page that shows no edit, and is rejected during an edit", () => {
    const { state } = applyAll(notes.update, [{ _tag: "CloseClicked" }], reading)
    expect(state.own).toEqual(list.own)
    expect(state.children.Note).toEqual(Opt.none())
    expect(notes.update({ _tag: "CloseClicked" })(editing)).toBe(reject)
    expect(notes.update({ _tag: "CloseClicked" })(list)).toBe(reject)
  })

  test("back cancels an edit, then closes the page", () => {
    const cancelled = applyAll(notes.update, [opened(0), edit, backPressed], list).state
    expect(pageOf(cancelled)).toEqual(Opt.some(Note.State.Reading({ text: "Milk" })))
    expect(applyAll(notes.update, [backPressed], cancelled).state.own.open).toEqual(Opt.none())
  })

  test("a note opened again starts again, and a message of the earlier visit is rejected", () => {
    const { state } = applyAll(notes.update, [opened(0), edit, backPressed, backPressed, opened(0)], list)
    expect(pageOf(state)).toEqual(Opt.some(Note.State.Reading({ text: "Milk" })))
    expect(notes.makeModel(state)).toMatchObject({ _tag: "Note", instance: 2 })
    expect(notes.update(edit)(state)).toBe(reject)
    expect(pageOf(applyAll(notes.update, [onPage({ _tag: "EditClicked" }, 2)], state).state)).toEqual(
      Opt.some(Note.State.Editing({ text: "Milk", draft: "Milk" }))
    )
  })

  test("the model holds a press of back only while a note is open", () => {
    expect([list, reading, editing].map((state) => "back" in notes.makeModel(state))).toEqual([false, true, true])
  })

  test("rejects a press of back while no note is open", () => {
    expect(notes.update(backPressed)(list)).toBe(reject)
  })

  // A page is there only while a note is open, and only a page saves.
  test("dies on a save while no note is open", () => {
    expect(() => saved({ _tag: "Saved", text: "Oat milk" })(list.own)).toThrow(InvariantDefect)
  })

  describe("the page", () => {
    const shown = Note.State.Reading({ text: "Milk" })
    const drafted = Note.State.Editing({ text: "Milk", draft: "Mil" })
    const nothing = { commands: [], events: [] }

    test("Edit begins an edit from the text, and is rejected during one", () => {
      expect(applyAll(Note.update, [{ _tag: "EditClicked" }], shown)).toEqual({
        state: Note.State.Editing({ text: "Milk", draft: "Milk" }),
        ...nothing
      })
      expect(Note.update({ _tag: "EditClicked" })(drafted)).toBe(reject)
    })

    test("what is typed becomes the draft, and is rejected outside an edit", () => {
      expect(applyAll(Note.update, [{ _tag: "DraftTyped", value: "Oat milk" }], drafted)).toEqual({
        state: Note.State.Editing({ text: "Milk", draft: "Oat milk" }),
        ...nothing
      })
      expect(Note.update({ _tag: "DraftTyped", value: "Oat milk" })(shown)).toBe(reject)
    })

    test("Save shows the draft and raises it, and is rejected outside an edit", () => {
      expect(applyAll(Note.update, [{ _tag: "SaveClicked" }], drafted)).toEqual({
        state: Note.State.Reading({ text: "Mil" }),
        commands: [],
        events: [{ _tag: "Saved", text: "Mil" }]
      })
      expect(Note.update({ _tag: "SaveClicked" })(shown)).toBe(reject)
    })

    test("Cancel shows the text again, and is rejected outside an edit", () => {
      expect(applyAll(Note.update, [{ _tag: "CancelClicked" }], drafted)).toEqual({ state: shown, ...nothing })
      expect(Note.update({ _tag: "CancelClicked" })(shown)).toBe(reject)
    })

    test("a press of back that its parent tells it cancels an edit, and leaves a note shown as it was", () => {
      const back: Note.External = { _tag: "BackPressed" }
      expect(applyAll(Note.note.external, [back], drafted)).toEqual({ state: shown, ...nothing })
      expect(applyAll(Note.note.external, [back], shown)).toEqual({ state: shown, ...nothing })
    })
  })

  const noteMessages = (text: string): ReadonlyArray<Note.Message> =>
    Object.values(
      {
        EditClicked: [{ _tag: "EditClicked" }],
        DraftTyped: [{ _tag: "DraftTyped", value: text }],
        SaveClicked: [{ _tag: "SaveClicked" }],
        CancelClicked: [{ _tag: "CancelClicked" }]
      } satisfies { [Tag in Note.Message["_tag"]]: ReadonlyArray<Extract<Note.Message, { _tag: Tag }>> }
    ).flat()

  // What a user could ask in a state, a place past the list's end among them. The page's messages name the instance that
  // the model gives, and none is there where the model shows no page, which has no number. What is typed is the text
  // given, as in the reader.
  const userMessages = (state: State, model: Model, text: string): ReadonlyArray<Message> =>
    Object.values(
      {
        NoteOpened: Arr.makeBy(state.own.notes.length + 1, opened),
        CloseClicked: [{ _tag: "CloseClicked" }],
        BackPressed: [backPressed],
        Note: model._tag === "Note"
          ? noteMessages(text).map((message) => ({ _tag: "Note", instance: model.instance, message }))
          : []
      } satisfies { [Tag in Message["_tag"]]: ReadonlyArray<Extract<Message, { _tag: Tag }>> }
    ).flat()

  test("the model holds what update accepts, all of it, and each but back acts once when sent twice", () => {
    fc.assert(fc.property(state, fc.string(), (before, typed) => {
      const model = notes.makeModel(before)
      // The text that the draft holds already changes nothing.
      fc.pre(!(model._tag === "Note" && model.model._tag === "Editing" && model.model.draft === typed))
      expect(dispatchViolations(notes.update, {
        state: before,
        // What the view sends, and the press of back, which `pressBack` sends from the model.
        held: [...notesMessagesOf(model, typed), ...(model._tag === "Note" ? [model.back] : [])],
        candidates: userMessages(before, model, typed),
        // Each press is sent from the model of the state current at the press: a second one steps back again.
        repeatable: (message) => message._tag === "BackPressed"
      })).toEqual([])
    }))
  })

  // Two equal states built apart, by the same seed drawn twice, give two equal models, which a function in a model
  // would break, being made anew by each `makeModel`.
  test("the model is data: equal states, built apart, have equal models", () => {
    fc.assert(fc.property(fc.integer(), (seed) => {
      const [one] = fc.sample(state, { seed, numRuns: 1 })
      const [other] = fc.sample(state, { seed, numRuns: 1 })
      if (one === undefined || other === undefined) throw new Error("nothing sampled")
      expect(one).not.toBe(other)
      expect(Equal.equals(notes.makeModel(one), notes.makeModel(other))).toBe(true)
    }))
  })
})
