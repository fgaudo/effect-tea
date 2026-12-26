// Each page gets a dispatch of its own, which wraps its messages as the parent receives them. `forwardTo` gives
// it the same dispatch every time it is drawn, so a page whose view model has not changed is not drawn again, by
// `memo`.
import { type Dispatch, forwardTo } from "@fgaudo/effect-tea"
import type { View } from "@fgaudo/effect-tea/react"
import * as Opt from "effect/Option"
import { memo } from "react"
import type * as About from "./about.ts"
import type { Message, ViewModel } from "./app.ts"
import type * as Clock from "./clock.ts"

/** What a component that draws a page is given: the page's view model, and a dispatch for its messages. */
type Drawn<ViewModel, Message> = Readonly<{ viewModel: ViewModel; dispatch: Dispatch<Message> }>

const ClockPage = memo(({ viewModel, dispatch }: Drawn<Clock.ViewModel, Clock.Message>) => {
  const { format } = viewModel
  return (
    <main>
      <time>{viewModel.time}</time>
      {format._tag === "Iso"
        ? <button type="button" className="secondary" onClick={() => dispatch(format.toUnix)}>Unix time</button>
        : <button type="button" className="secondary" onClick={() => dispatch(format.toIso)}>ISO time</button>}
      <button type="button" onClick={() => dispatch(viewModel.openAbout)}>About</button>
    </main>
  )
})

const AboutPage = memo(({ viewModel, dispatch }: Drawn<About.ViewModel, About.Message>) => (
  <main>
    {Opt.match(viewModel.openedAt, { onNone: () => null, onSome: (at) => <p>Opened at {at}</p> })}
    <blockquote>{Opt.getOrElse(viewModel.saying, () => "…")}</blockquote>
    <button type="button" className="secondary" onClick={() => dispatch(viewModel.back)}>Back</button>
  </main>
))

export const view: View<ViewModel, Message> = (viewModel, dispatch) => {
  switch (viewModel.page._tag) {
    case "Clock":
      return <ClockPage viewModel={viewModel.page.viewModel} dispatch={forwardTo(dispatch, "Clock")} />
    case "About":
      return <AboutPage viewModel={viewModel.page.viewModel} dispatch={forwardTo(dispatch, "About")} />
  }
}
