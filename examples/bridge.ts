// A small bridge to snabbdom, which the guide shows to whoever writes one to another renderer ("Writing a bridge"): no
// example draws with it. With snabbdom, a program is drawn with the package's bridge, `@fgaudo/effect-tea/snabbdom`.
// The page says what this one does not do, so what a program meets there is unspecified, and no bug: a draw may change
// the event under way; it takes back what the user changed and the browser has yet to report; an element that the state
// locks keeps what the user changed until the next draw; an element that moves may lose its focus; and that of a
// `thunk` may keep the handler of an older draw. The tests that it passes run in `bridges/example.test.ts`.

// #region bridge
import type { App, Dispatch } from "@fgaudo/effect-tea"
import {
  attributesModule,
  classModule,
  eventListenersModule,
  init,
  propsModule,
  styleModule,
  type VNode
} from "snabbdom"

export type View<ViewModel, Message> = (viewModel: ViewModel, dispatch: Dispatch<Message>) => VNode

export const drawInto = <ViewModel, Message>(root: Element, { app, view }: {
  readonly app: App<ViewModel, Message>
  readonly view: View<ViewModel, Message>
}): () => void => {
  // The elements on screen, each with the props of its last draw.
  const drawn = new Map<HTMLInputElement, { readonly value?: string; readonly checked?: boolean }>()
  const keep = (_: VNode, { data, elm }: VNode) => void drawn.set(elm as HTMLInputElement, data?.props ?? {})
  const patch = init([
    attributesModule,
    classModule,
    eventListenersModule,
    propsModule,
    styleModule,
    { create: keep, update: keep, destroy: ({ elm }) => void drawn.delete(elm as HTMLInputElement) }
  ])
  let tree: Element | VNode = document.createElement("div")
  root.replaceChildren(tree)
  let last: { readonly viewModel: ViewModel } | undefined
  const draw = () => {
    const viewModel = app.viewModel()
    if (last?.viewModel !== viewModel) tree = patch(tree, view(viewModel, dispatch))
    last = { viewModel }
    // snabbdom sets a prop only where the view changed it: what the user typed and the state rejected is taken back here.
    for (const [element, { checked, value }] of drawn) {
      if (value !== undefined && element.value !== value) element.value = value
      if (checked !== undefined && element.checked !== checked) element.checked = checked
    }
  }
  let queued = false
  let stopped = false
  const askForDraw = () => {
    if (queued) return
    queued = true
    queueMicrotask(() => {
      queued = false
      if (!stopped) attempt()
    })
  }
  const dispatch: Dispatch<Message> = (message) => {
    app.dispatch(message)
    askForDraw()
  }
  const unsubscribe = app.subscribe(askForDraw)
  const stop = () => {
    stopped = true
    unsubscribe()
  }
  const attempt = () => {
    try {
      draw()
    } catch (error) {
      stop()
      app.die(error)
    }
  }
  attempt()
  return stop
}
// #endregion bridge
