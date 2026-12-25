// The views of the recipes drawn with React, each alone, with a dispatch that records: every control sends what the model
// holds for it. `view.test.tsx` draws them with their programs.
import { dispatchViolations } from "@fgaudo/effect-tea/testing"
import { expect, test } from "bun:test"
import * as Opt from "effect/Option"
import { inPage, over } from "../page.test_dom.ts"
import { view as bookingView } from "./booking.tsx"
import { panel, view as customerView } from "./customer.tsx"
import { menu, view as menuView } from "./menu.tsx"
import { reservation, Seat } from "./reservation.ts"

const sentBy = inPage()

test("the menu's button opens it, and is locked while it is open", () => {
  for (const isOpen of [false, true]) {
    const model = menu.makeModel({ isOpen })
    expect(sentBy(menuView, model)).toEqual(model._tag === "Closed" ? [model.open] : [])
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
    const model = reservation.makeModel({ attempts: 1, seat })
    expect(sentBy(bookingView, model)).toEqual(
      model._tag === "None" ? [model.reserve] : model._tag === "Reserved" ? [model.giveUp] : []
    )
  }
})

test("the customer's field and button send what the panel accepts, and no blank name is saved", () => {
  const tell = (canEdit: boolean, isSaving: boolean) => ({ _tag: "PanelChanged", canEdit, isSaving }) as const
  for (const name of ["Ada", " "]) {
    const { state: locked } = panel.init({ id: "1", name })
    for (const [canEdit, isSaving] of [[true, false], [true, true], [false, false]] as const) {
      const { state } = panel.external(tell(canEdit, isSaving))(locked)
      const model = panel.makeModel(state)
      const held = model._tag === "Open"
        ? [{ ...model.typed, value: over(name) }, ...Opt.toArray(model.save)]
        : []
      expect(sentBy(customerView, model)).toEqual(held)
      // `tell` locks the panel once the application has heard of the save, before the user's next act. A save of a
      // blank name is not shown, and `update` leaves the value of a message to the view.
      const saves = { _tag: "SaveClicked" } as const
      expect(dispatchViolations(panel.update, {
        state,
        held,
        candidates: [{ _tag: "NameTyped", value: over(name) }, saves],
        repeatable: ({ _tag }) => _tag === "SaveClicked",
        withheld: ({ _tag }) => _tag === "SaveClicked" && name.trim() === ""
      })).toEqual([])
    }
  }
})
