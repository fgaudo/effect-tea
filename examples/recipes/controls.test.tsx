// The views of the recipes drawn with React, each alone, with a dispatch that records: every control sends what the
// view model holds for it, which is what `update` accepts. `view.test.tsx` draws them with their programs.
import { dispatchViolations } from "@fgaudo/effect-tea/testing"
import { expect, test } from "bun:test"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import { inPage, over } from "../page.test_dom.ts"
import { view as bookingView } from "./booking.tsx"
import { type Message, panel, view as customerView } from "./customer.tsx"
import { menu, view as menuView } from "./menu.tsx"
import { answer, type Message as QuizMessage, view as quizView } from "./quiz.tsx"
import { panel as recorded, view as recordedView } from "./recorded.tsx"
import { reservation, Seat } from "./reservation.ts"

const sentBy = inPage()

test("the menu's button opens it, and is locked while it is open", () => {
  for (const isOpen of [false, true]) {
    const viewModel = menu.makeViewModel({ isOpen })
    expect(sentBy(menuView, viewModel)).toEqual(viewModel._tag === "Closed" ? [viewModel.open] : [])
    // An open menu holds the message of Escape, which no control sends.
    expect(dispatchViolations(menu.update, {
      state: { isOpen },
      held: [viewModel._tag === "Closed" ? viewModel.open : viewModel.close],
      candidates: [{ _tag: "OpenClicked" }, { _tag: "Closed" }]
    })).toEqual([])
    expect(Equal.equals(viewModel, menu.makeViewModel({ isOpen }))).toBe(true)
  }
})

test("the seat's button reserves one, or gives up the one held", () => {
  for (
    const seat of [
      Seat.None({ failed: false }),
      Seat.None({ failed: true }),
      Seat.Reserving({ attempt: 1 }),
      Seat.Reserved({ id: "1A" })
    ]
  ) {
    const viewModel = reservation.makeViewModel({ attempts: 1, seat })
    expect(sentBy(bookingView, viewModel)).toEqual(
      viewModel._tag === "None" ? [viewModel.reserve] : viewModel._tag === "Reserved" ? [viewModel.giveUp] : []
    )
  }
})

test("the customer's field and button send what the panel accepts, and no blank name is saved", () => {
  for (const name of ["Ada", " "]) {
    const { state } = panel.init({ id: "1", name })
    for (const [canEdit, isSaving] of [[true, false], [true, true], [false, false]] as const) {
      const access = { canEdit, isSaving }
      const viewModel = panel.makeViewModel(state, access)
      const held = viewModel._tag === "Open"
        ? [{ ...viewModel.typed, value: over(name) }, ...Opt.toArray(viewModel.save)]
        : []
      expect(sentBy(customerView, viewModel)).toEqual(held)
      // `input` locks the panel once the application has heard of the save, before the user's next act.
      const saves = { _tag: "SaveClicked" } as const
      expect(dispatchViolations((message: Message) => panel.update(message, access), {
        state,
        held,
        candidates: [{ _tag: "NameTyped", value: over(name) }, saves],
        repeatable: ({ _tag }) => _tag === "SaveClicked"
      })).toEqual([])
      expect(Equal.equals(viewModel, panel.makeViewModel({ ...state }, { ...access }))).toBe(true)
    }
  }
})

test("the customer's save is an event, with what was typed", () => {
  const ada = { id: "1", name: "Ada" }
  const step = panel.update({ _tag: "SaveClicked" }, { canEdit: true, isSaving: false })(ada)
  expect(step).toEqual({ state: ada, events: [{ _tag: "SaveRequested", ...ada }] })
})

test("the recorded panel's field and button send what it accepts, and save once at a time", () => {
  for (const isSaving of [false, true]) {
    const state = { name: "Ada", isSaving }
    const viewModel = recorded.makeViewModel(state)
    const typed = { _tag: "NameTyped", value: over("Ada") } as const
    const held = viewModel._tag === "Open" ? [{ ...viewModel.typed, value: typed.value }, viewModel.save] : []
    expect(sentBy(recordedView, viewModel)).toEqual(held)
    expect(dispatchViolations(recorded.update, { state, held, candidates: [typed, { _tag: "SaveClicked" }] }))
      .toEqual([])
    expect(Equal.equals(viewModel, recorded.makeViewModel({ ...state }))).toBe(true)
  }
})

test("the quiz's view sends a change as it is drawn, and then what the user types", () => {
  const questions = [Opt.none(), Opt.some("One?"), Opt.some("Two?")]
  for (const asked of questions) {
    for (const question of questions) {
      for (const text of Opt.isSome(asked) ? ["", "1"] : [""]) {
        const state = { asked, text }
        const viewModel = answer.makeViewModel(state, { question })
        const value = over(viewModel.text)
        const held = [
          ...Opt.toArray(viewModel.changed),
          ...Opt.toArray(viewModel.typed).map((typed) => ({ ...typed, value }))
        ]
        expect(sentBy(quizView, viewModel)).toEqual(held)
        expect(dispatchViolations((message: QuizMessage) => answer.update(message, { question }), {
          state,
          held,
          candidates: [
            { _tag: "TextTyped", value },
            ...questions.map((question) => ({ _tag: "QuestionChanged", question }) as const)
          ]
        })).toEqual([])
        expect(Equal.equals(viewModel, answer.makeViewModel({ ...state }, { question }))).toBe(true)
      }
    }
  }
})
