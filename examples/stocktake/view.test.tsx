// How much of the page a key draws, with the program under `Host`, in a DOM.
import { Host } from "@fgaudo/effect-tea/react"
import { applyAll } from "@fgaudo/effect-tea/testing"
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, expect, test } from "bun:test"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Stream from "effect/Stream"
import { act } from "react"
import { over, using } from "../page.test_dom.ts"
import { type ItemLine, type ItemViewModel, Scanner, Server, stocktake, type ViewModel } from "./stocktake.ts"
import { view } from "./view.tsx"

let createRoot: typeof import("react-dom/client").createRoot

// React DOM reads the DOM as it loads, so it is loaded once there is one.
beforeAll(async () => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  createRoot = (await import("react-dom/client")).createRoot
})
afterAll(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false })
  await GlobalRegistrator.unregister()
})

// The names of the items that the view drew: it reads the name of an item once as it draws it. The same view model of
// an item gives the same counted one, so the view is given a new one exactly where the program made one.
const counting = () => {
  const drawn: Array<string> = []
  const counted = new WeakMap<ItemViewModel, ItemViewModel>()
  const countedOf = (viewModel: ItemViewModel): ItemViewModel => {
    const known = counted.get(viewModel)
    if (known !== undefined) return known
    const made = {
      ...viewModel,
      get name() {
        drawn.push(viewModel.name)
        return viewModel.name
      }
    }
    counted.set(viewModel, made)
    return made
  }
  const lineOf = ({ id, viewModel }: ItemLine): ItemLine => ({ id, viewModel: countedOf(viewModel) })
  const viewModelOf = (viewModel: ViewModel): ViewModel =>
    viewModel._tag === "Counting" || viewModel._tag === "Closed"
      ? { ...viewModel, items: Arr.map(viewModel.items, lineOf) }
      : viewModel
  return { drawn, viewModelOf }
}

test("a key typed into a count draws its item alone, and a submit draws them all, locked", () => {
  const items = Arr.makeBy(50, (at) => ({ id: `i${at}`, code: `C-${at}`, name: `Item ${at}`, expected: 1 }))
  // Every count is a number, so that they can be submitted.
  const { state } = applyAll(
    stocktake.update,
    [
      { _tag: "Loaded", items },
      ...items.map(({ id }) => ({ _tag: "CountTyped", id, value: "1" }) as const)
    ],
    stocktake.init({ aisle: "A3" }).state
  )
  const { drawn, viewModelOf } = counting()
  const page = document.body.appendChild(document.createElement("div"))
  const root = createRoot(page)
  act(() =>
    root.render(
      <Host
        program={{ ...stocktake, init: { state } }}
        view={(viewModel, dispatch) => view(viewModelOf(viewModel), dispatch)}
        fork={(run) =>
          Effect.runFork(run.pipe(
            Effect.provideService(Server, Server.of({ load: () => Effect.never, submit: () => Effect.never })),
            Effect.provideService(Scanner, Scanner.of({ scans: Stream.never }))
          ))}
      />
    )
  )
  expect(drawn).toHaveLength(items.length)
  drawn.length = 0
  const field = page.querySelectorAll<HTMLInputElement>("input.count")[7]
  if (field === undefined) throw new Error("no count of the eighth item")
  act(() => using(over)(field))
  expect(field.value).toBe("11")
  expect(drawn).toEqual(["Item 7"])
  drawn.length = 0
  act(() => page.querySelector<HTMLButtonElement>("main > button")?.click())
  expect(drawn).toHaveLength(items.length)
  expect(field.readOnly).toBe(true)
  act(() => root.unmount())
})
