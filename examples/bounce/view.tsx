import type { View } from "@fgaudo/effect-tea/react"
import type { Message, Model } from "./bounce.ts"

export const view: View<Model, Message> = (model, dispatch) => (
  <main>
    <div className="court">
      <div className="ball" style={{ bottom: `calc((100% - 2rem) * ${model.height / 100})` }} />
    </div>
    <button type="button" onClick={() => dispatch(model.throw)}>Throw</button>
  </main>
)
