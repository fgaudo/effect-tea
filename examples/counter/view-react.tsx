import type { View } from "@fgaudo/effect-tea/react"
import type { Message, ViewModel } from "./counter.ts"

// The view of `counter/view-snabbdom.ts`, in React: the same view model, the same messages.
export const view: View<ViewModel, Message> = (viewModel, dispatch) => (
  <main className="counter">
    {viewModel._tag === "Counting"
      ? <button type="button" onClick={() => dispatch(viewModel.decrement)}>−</button>
      : <button type="button" disabled>−</button>}
    <output>{viewModel.count}</output>
    <button type="button" onClick={() => dispatch(viewModel.increment)}>+</button>
  </main>
)
