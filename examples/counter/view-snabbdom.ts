import type { View } from "@fgaudo/effect-tea/snabbdom"
import { h } from "snabbdom"
import type { Message, ViewModel } from "./counter.ts"

// snabbdom's props module never removes a prop, so both cases of a button set `disabled`: a button patched
// from disabled to enabled would stay disabled otherwise.
export const view: View<ViewModel, Message> = (viewModel, dispatch) =>
  h("main.counter", [
    viewModel._tag === "Counting"
      ? h("button", { props: { disabled: false }, on: { click: () => dispatch(viewModel.decrement) } }, "−")
      : h("button", { props: { disabled: true } }, "−"),
    h("output", String(viewModel.count)),
    h("button", { on: { click: () => dispatch(viewModel.increment) } }, "+")
  ])
