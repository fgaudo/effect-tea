// The views of the recipes drawn with React, each alone, with a dispatch that records: every control sends what the
// view model holds for it. `view.test.tsx` draws them with their programs.
import { dispatchViolations } from "@fgaudo/effect-tea/testing"
import { expect, test } from "bun:test"
import * as Opt from "effect/Option"
import { inPage, over } from "../page.test_dom.ts"
import { view as bookingView } from "./booking.tsx"
import { type Message, panel, view as customerView } from "./customer.tsx"
import { menu, view as menuView } from "./menu.tsx"
import { reservation, Seat } from "./reservation.ts"

const sentBy = inPage()

test("the menu's button opens it, and is locked while it is open", () => {
  for (const isOpen of [false, true]) {
    const viewModel = menu.makeViewModel({ isOpen })
    expect(sentBy(menuView, viewModel)).toEqual(viewModel._tag === "Closed" ? [viewModel.open] : [])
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
    }
  }
})
