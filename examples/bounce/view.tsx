import type { View } from "@fgaudo/effect-tea/react"
import type { Message, ViewModel } from "./bounce.ts"

export const view: View<ViewModel, Message> = (viewModel, dispatch) => (
  <main>
    <div className="court">
      <div className="ball" style={{ bottom: `calc((100% - 2rem) * ${viewModel.height / 100})` }} />
    </div>
    <button type="button" onClick={() => dispatch(viewModel.throw)}>Throw</button>
  </main>
)
