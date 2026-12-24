// Each page gets a dispatch of its own, which wraps its messages as the parent receives them. `forwardTo` gives
// it the same dispatch every time it is drawn, so a page whose model has not changed is not drawn again, by `memo`.
import { type Dispatch, forwardTo } from "@fgaudo/effect-tea"
import type { View } from "@fgaudo/effect-tea/react"
import * as Opt from "effect/Option"
import { memo } from "react"
import type * as About from "./about.ts"
import type { Message, Model } from "./app.ts"
import type * as Clock from "./clock.ts"

/** What a component that draws a page is given: the page's model, and a dispatch for its messages. */
type Drawn<Model, Message> = Readonly<{ model: Model; dispatch: Dispatch<Message> }>

const ClockPage = memo(({ model, dispatch }: Drawn<Clock.Model, Clock.Message>) => {
  const { format } = model
  return (
    <main>
      <time>{model.time}</time>
      {format._tag === "Iso"
        ? <button type="button" className="secondary" onClick={() => dispatch(format.toUnix)}>Unix time</button>
        : <button type="button" className="secondary" onClick={() => dispatch(format.toIso)}>ISO time</button>}
      <button type="button" onClick={() => dispatch(model.openAbout)}>About</button>
    </main>
  )
})

const AboutPage = memo(({ model, dispatch }: Drawn<About.Model, About.Message>) => (
  <main>
    {Opt.match(model.openedAt, { onNone: () => null, onSome: (at) => <p>Opened at {at}</p> })}
    <blockquote>{Opt.getOrElse(model.saying, () => "…")}</blockquote>
    <button type="button" className="secondary" onClick={() => dispatch(model.back)}>Back</button>
  </main>
))

export const view: View<Model, Message> = (model, dispatch) => {
  switch (model.page._tag) {
    case "Clock":
      return <ClockPage model={model.page.model} dispatch={forwardTo(dispatch, "Clock")} />
    case "About":
      return <AboutPage model={model.page.model} dispatch={forwardTo(dispatch, "About")} />
  }
}
