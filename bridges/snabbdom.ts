// The bridge to snabbdom, the entry `@fgaudo/effect-tea/snabbdom`, which the examples use.
// The bridge is given the handle of a program that was started, an `App`: it draws `app.model()` as it is called, and
// again once `app.subscribe` tells it of a new state. A view draws native controlled elements: a `value` or a `checked` in
// `props`, the model's, and a listener that calls `dispatch` itself, with the value the element holds. The bridge keeps
// four rules beside snabbdom, each with a test that fails without it:
// - A controlled prop is compared with the element. snabbdom's props module sets `value` only where it differs from the
//   vnode drawn before, and `checked` likewise, so after each draw every element drawn with either is given the vnode's
//   where the element itself differs from it: what the user typed and the state rejected is taken back.
// - When it draws: in a microtask after each notice, as React renders a store. The HTML Standard runs the microtasks
//   after each task and after each listener the browser calls, so no event that a browser dispatches begins on a view
//   older than the state: a key is typed over what the program put there. The notices of one task, or of one
//   listener the browser calls, are drawn once. A listener called while a patch runs (a browser calls `blur` as a patch
//   removes the focused element, and the DOM calls `blur` and `focus` as an `insert` hook focuses one) is drawn after
//   that patch, since no microtask runs while the patch is on the stack. And in a microtask after each `input` of
//   an element that has no handler to report it with, as one that the state locks: no message asks for that draw.
// - A draw may so come in the middle of an event, between two of its listeners, and before another event of the same
//   act of the user: a click on a checkbox toggles it, is heard, and only then is reported with `change`. The bridge
//   calls the handlers itself, with a module of its own in the place of snabbdom's (`hearing`), so that such a draw
//   changes nothing of the event under way: its listeners run the handlers of the view drawn as it began, and its
//   target is not given its prop back until its handler of `input` or of `change` has run. With that module an element runs
//   the handlers of the vnode drawn last, through a `thunk` that skipped its view too, which snabbdom's own module
//   leaves with the listener of an older draw.
// - An element that holds the focus is not moved: a browser takes the focus from what is moved, and the next keys of the
//   user go nowhere. Where snabbdom moves one among its siblings, the bridge moves the siblings around it (`moving`).
//   snabbdom moves some that keep their order too (https://github.com/snabbdom/snabbdom/issues/166): once it does not,
//   the bridge still does this for those that change it.
// Checked with snabbdom 3.6.4, the start of its peer range; the daily job runs its tests with the newest snabbdom 3.
/**
 * The bridge to snabbdom: draws a program with snabbdom 3.6.4 or a newer 3.x, which you install beside the package.
 *
 * @module @fgaudo/effect-tea/snabbdom
 *
 * @see The guide, "Writing a bridge".
 */
import type { App, Dispatch } from "@fgaudo/effect-tea"
import * as Opt from "effect/Option"
import {
  attributesModule,
  classModule,
  datasetModule,
  type DOMAPI,
  htmlDomApi,
  init,
  type Module,
  type On,
  propsModule,
  styleModule,
  type VNode
} from "snabbdom"

/**
 * A view of a program, drawn by this renderer: a pure function of its model, which sends its messages through
 * `dispatch`.
 *
 * @see The guide, "View".
 */
export type View<Model, Message> = (model: Model, dispatch: Dispatch<Message>) => VNode

// #region controlled
// The props of a controlled element, as the vnode drawn last gave them.
type Controlled = Readonly<{ value?: unknown; checked?: unknown }>

// The elements on screen drawn with a controlled `value` or `checked`, each with the props of its last vnode. snabbdom
// patches an element into the next one drawn in its place: one drawn without either is no longer controlled.
const controlledModule = (controlled: Map<Element, Controlled>): Module => {
  const drawnAs = (vnode: VNode) => {
    const element = vnode.elm
    if (!(element instanceof Element)) return
    const props = vnode.data?.props
    if (props !== undefined && ("value" in props || "checked" in props)) controlled.set(element, props)
    else controlled.delete(element)
  }
  return {
    create: (_, vnode) => drawnAs(vnode),
    update: (_, vnode) => drawnAs(vnode),
    // Forgotten as a patch removes it, though the style module may keep it on screen while it fades.
    destroy: (vnode) => {
      if (vnode.elm instanceof Element) controlled.delete(vnode.elm)
    }
  }
}

// Gives each controlled element its prop back where the element differs from it. Setting either sends no event.
// Each of `held` is left as it is: the target of an event under way, whose handler of `input` or of `change` has yet
// to run. Where one is a radio, so is every radio: the browser has unchecked another for it, and checking that one
// again would uncheck it.
const giveBack = (controlled: Map<Element, Controlled>, held: ReadonlyArray<Element>): void => {
  const radio = held.some((element) => (element as HTMLInputElement).type === "radio")
  for (const [element, props] of controlled) {
    const field = element as HTMLInputElement
    if (held.includes(element) || (radio && field.type === "radio")) continue
    if ("value" in props && field.value !== props.value) field.value = props.value as string
    if ("checked" in props && field.checked !== props.checked) field.checked = props.checked as boolean
  }
}
// #endregion controlled

type Listener = Extract<NonNullable<On[string]>, (...args: never) => unknown>

// The events by which an element reports the value that it holds (HTML, "the input element", "the select element").
const reports = (type: string): boolean => type === "input" || type === "change"

// An event that an element of the view has heard, and that the browser still dispatches: a browser runs the
// microtasks, and so a draw, between two of its listeners. One may begin inside another: a browser may send the
// click of a checkbox inside the click of its label.
type Under = {
  readonly event: Event
  // The events, of `input` and `change`, by which the event's own target may still report what it holds to a handler of
  // its own: not one that has come since, as this event or inside it, and neither once such a handler has run.
  readonly awaited: Set<string>
  // The vnode that each element changed by a draw since had as that draw began, none for one that had no handler.
  readonly before: Map<Element, VNode | undefined>
}

// The handlers of the view, called by one listener of the bridge's own, in the place of snabbdom's module: `module`
// keeps each element listening for the events of the vnode drawn last, `unreported` says whether an `input` event leaves
// its target with no handler that reports what it holds, and `held` gives the elements that a draw leaves as they
// are (`giveBack`).
const hearing = (): Readonly<{
  module: Module
  unreported: (event: Event) => boolean
  held: () => ReadonlyArray<Element>
}> => {
  // The vnode drawn last of each element that has handlers: a `thunk` that skips its view gives its own, with the
  // handlers of the view it drew last.
  const drawn = new WeakMap<Element, VNode>()
  let under: ReadonlyArray<Under> = []
  // The handlers that a draw took away while an event was under way: each listens until none is.
  const left: Array<readonly [element: Element, type: string]> = []
  const underWay = (): ReadonlyArray<Under> => {
    if (under.some(({ event }) => event.eventPhase === Event.NONE)) {
      under = under.filter(({ event }) => event.eventPhase !== Event.NONE)
    }
    if (under.length === 0) {
      for (const [element, type] of left.splice(0)) {
        if (drawn.get(element)?.data?.on?.[type] === undefined) element.removeEventListener(type, hear)
      }
    }
    return under
  }
  // Called as snabbdom's module calls a handler, with the vnode as `this` and as its second argument, and a list of
  // them in order.
  const hear = (event: Event): void => {
    const element = event.currentTarget as Element
    let heard = underWay().find((each) => each.event === event)
    if (heard === undefined) {
      heard = { event, awaited: new Set(["input", "change"]), before: new Map() }
      under = [...under, heard]
      // The target hears it first: a handler of it that a draw gives the target since hears the next one.
      for (const each of under) if (each.event.target === event.target) each.awaited.delete(event.type)
    }
    const vnode = heard.before.has(element) ? heard.before.get(element) : drawn.get(element)
    const listeners: Listener | ReadonlyArray<Listener> | undefined = vnode?.data?.on?.[event.type]
    if (vnode === undefined || listeners === undefined) return
    for (const each of under) if (reports(event.type) && each.event.target === element) each.awaited.clear()
    for (const listener of Array.isArray(listeners) ? listeners : [listeners]) listener.call(vnode, event, vnode)
  }
  // An element drawn anew is on the path of no event under way, and one removed stays on it, with its listeners.
  const drawnAs = (element: Node | undefined, vnode: VNode | undefined): void => {
    if (!(element instanceof Element)) return
    const was = drawn.get(element)
    const had = was?.data?.on
    const has = vnode?.data?.on
    if (vnode === undefined || has === undefined) drawn.delete(element)
    else drawn.set(element, vnode)
    if (had === has) return
    const events = underWay()
    for (const { before } of events) if (!before.has(element)) before.set(element, was)
    if (vnode === undefined) return
    for (const type of Object.keys(has ?? {})) if (had?.[type] === undefined) element.addEventListener(type, hear)
    for (const type of Object.keys(had ?? {})) {
      if (has?.[type] !== undefined) continue
      if (events.length > 0) left.push([element, type])
      else element.removeEventListener(type, hear)
    }
  }
  const reporting = (element: Element, awaited: ReadonlySet<string>): boolean =>
    Object.keys(drawn.get(element)?.data?.on ?? {}).some((type) => awaited.has(type))
  return {
    module: {
      create: (_, vnode) => drawnAs(vnode.elm, vnode),
      update: (_, vnode) => drawnAs(vnode.elm, vnode),
      destroy: (vnode) => drawnAs(vnode.elm, undefined)
    },
    // An event that no element of the view has heard is none under way: its target has no handler of it.
    unreported: (event) => {
      const { target } = event
      const awaited = underWay().find((each) => each.event === event)?.awaited ?? new Set(["change"])
      return target instanceof Element && awaited.size > 0 && !reporting(target, awaited)
    },
    // A target that the view gave no such handler has nothing to report with.
    held: () =>
      underWay().flatMap(({ event: { target }, awaited }) =>
        target instanceof Element && reporting(target, awaited) ? [target] : []
      )
  }
}

// The DOM that snabbdom is given, which never moves an element that holds the focus: it moves, to the other side of it,
// the siblings between the element and its new place, in their order. `module` knows the elements that a patch has
// removed, and stands before the style module, which starts their fade.
const moving = (): Readonly<{ module: Module; domApi: DOMAPI }> => {
  const removed = new WeakSet<Node>()
  // Whether an element has moved since the browser last laid the page out for `module`.
  let isReset = false
  // `moveBefore` keeps what `insertBefore` resets in the element moved, as its scroll. WebKit has none yet.
  const move = (parent: Node, node: Node, before: Node | null): void => {
    isReset = true
    if ("moveBefore" in parent) (parent as Element).moveBefore(node, before)
    else htmlDomApi.insertBefore(parent, node, before)
  }
  return {
    module: {
      destroy: ({ elm }) => {
        if (elm !== undefined) removed.add(elm)
      },
      // An element that this patch has moved, or that is in one, may have no style to fade from until the browser lays
      // the page out: with no transition to end, it would never go. In WebKit it has none, and in Firefox none inside
      // an element moved with `moveBefore`. The style module asks for the layout once in a patch, maybe before the
      // move.
      remove: ({ data, elm }, done) => {
        if (isReset && data?.style?.["remove"] !== undefined) {
          ;(elm as Element).getBoundingClientRect()
          isReset = false
        }
        done()
      }
    },
    domApi: {
      ...htmlDomApi,
      insertBefore: (parent, node, before) => {
        if (node.parentNode !== parent) return htmlDomApi.insertBefore(parent, node, before)
        // None where the root has no parent.
        const focused = (parent.getRootNode() as Partial<DocumentOrShadowRoot>).activeElement ?? null
        if (focused === null || !node.contains(focused)) return move(parent, node, before)
        const later = before === null
          || (node.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
        // From the last to the first, each before the one moved last: in WebKit an `li` that moves costs a time that
        // grows with how many follow it, so that from the first to the last, the moves from one end of a list to the
        // other would cost its square (https://bugs.webkit.org/show_bug.cgi?id=337442).
        const end = later ? node : before.previousSibling
        let place = later ? node : node.nextSibling
        let each = later ? (before === null ? parent.lastChild : before.previousSibling) : node.previousSibling
        while (each !== null && each !== end) {
          const next = each.previousSibling
          // One that the style module keeps on screen while it fades stays where it is: moved with `insertBefore`, its
          // transition would never end, and it would never go.
          if (!removed.has(each)) {
            move(parent, each, place)
            place = each
          }
          each = next
        }
      }
    }
  }
}

/**
 * Draws the model of the current state of `app` into `root` with `view`, patching the tree it drew before, and returns
 * what stops it: for a program that was started.
 *
 * - It empties `root` as it is called, and `root` then holds the view's top element and nothing else. `root` keeps its
 *   place in the page, and may have no parent.
 * - It draws as it is called, then in a microtask after each new state, wherever its message comes from, and after each
 *   message a handler of the view sends, whether it made a new state or not: once the code that sent it returns, and
 *   before the browser handles the next event. What a task, or a listener that the browser calls, sends until it
 *   returns is drawn once.
 * - It draws in a microtask after each `input` event of an element drawn with no handler too: so a checkbox that the
 *   state locks shows the model again once the user has clicked it.
 * - It draws each model whole, and nothing between two draws. A model that is the very one drawn last is not drawn
 *   again.
 * - After each draw, an element drawn with a `value` or a `checked` in `props` is given it back where the element
 *   differs from it: what the user typed and the program rejected is taken back. The element is not replaced, and
 *   keeps its focus. Where it keeps its value, it keeps its caret and its selection too.
 * - An element with a `key` that a view draws again, in another place among its siblings, is moved there, and keeps its
 *   focus: so does a field in a row with a `key`, as the rows are listed in another order.
 * - snabbdom may make an element with no `key` anew, or take it for another, where siblings of it come, go or change:
 *   the user's next keys are lost, or go to another field. So a view gives a `key` to a field, or to the element around
 *   it, drawn there.
 * - A browser runs the microtasks between two listeners of one event too, so a draw may come in the middle of an event
 *   that an element of the view has heard. Such a draw changes no handler of that event: each element that still hears
 *   it runs the handlers that it had as the event began. And it gives the target of the event nothing back, where the
 *   target has a handler of `input` or of `change` that may still hear what was done, until one of them has run: a
 *   checkbox that a click toggled, in a row that hears the click, still holds what was clicked when its `change`
 *   reports it. Where the target is a radio, it leaves the others of its group too. A target that neither event then
 *   reaches is given its prop back by the first draw after the event.
 * - snabbdom never removes a prop. So a view gives a prop it changes in every state: `disabled: false` too.
 * - It draws a node's `class`, `props`, `attrs`, `dataset` and `style` with snabbdom's modules, and `on` with one of
 *   its own. Unlike a prop, a class, an attribute or a data entry that a later vnode leaves out is removed.
 * - What a listener sends while a patch runs, as a `blur` that the patch makes, is drawn after that patch, in a
 *   microtask of its own.
 * - What a view or `makeModel` throws as it is drawn ends the run, the first draw's too: it draws nothing more, and
 *   the program's `run` dies of it, in `'render'`. A draw that throws once the run has ended is an error of
 *   the page, thrown out of its microtask.
 * - The run does not stop it: whoever started the program calls what it returns, or does not. Once it is stopped, a
 *   draw it asked for before is not made. Whether a handler of what it drew still sends its message then is
 *   unspecified.
 *
 * @example
 * ```ts
 * const { app, run } = start(counter)
 * drawInto(document.getElementById("app")!, { app, view })
 * Effect.runPromise(run)
 * ```
 *
 * @see The guide, "Writing a bridge".
 * @see The guide, "What an element gives".
 */
export const drawInto = <Model, Message>(root: Element, { app, view }: {
  /** The handle of a program that was started. */
  readonly app: App<Model, Message>
  /** Draws its model. */
  readonly view: View<Model, Message>
}): () => void => {
  // #region draw
  const controlled = new Map<Element, Controlled>()
  const heard = hearing()
  const moved = moving()
  const patch = init([
    classModule,
    propsModule,
    attributesModule,
    datasetModule,
    moved.module,
    styleModule,
    heard.module,
    controlledModule(controlled)
  ], moved.domApi)
  // A child of the bridge's own, which the first patch replaces with the view's top element: so `root` keeps its
  // place, with a parent or without one, and holds what the view draws and nothing else.
  const place = root.ownerDocument.createElement("div")
  root.replaceChildren(place)
  let tree: Element | VNode = place
  let last: Opt.Option<Model> = Opt.none()
  // Draws the model of the current state, then gives the controlled elements their props back.
  const draw = (): void => {
    const model = app.model()
    if (Opt.isNone(last) || last.value !== model) {
      tree = patch(tree, view(model, dispatch))
      last = Opt.some(model)
    }
    giveBack(controlled, heard.held())
  }
  // #endregion draw
  // #region notice
  let queued = false
  // Once it is stopped, a draw it asked for before is not made: the root may be another program's by then.
  let stopped = false
  let unsubscribe = () => {}
  // An element that the state locks has no handler, so no message asks for the draw that gives it its prop back. One
  // that reports with its `change` has yet to: a draw before it would have its handler read the old value.
  const unreported = (event: Event) => {
    if (heard.unreported(event)) notice()
  }
  const stop = () => {
    stopped = true
    unsubscribe()
    root.removeEventListener("input", unreported)
  }
  // What a draw throws is the run's to die of, in `'render'`: a microtask is called by nothing of the run. A defect
  // of `makeModel` is the one the run recorded where the model was read, so it is still one defect.
  const attempt = () => {
    try {
      draw()
    } catch (error) {
      stop()
      app.die(error)
    }
  }
  const notice = () => {
    if (queued) return
    queued = true
    queueMicrotask(() => {
      queued = false
      if (!stopped) attempt()
    })
  }
  // #endregion notice
  // #region dispatch
  // The dispatch the view is given, the same in every draw: it applies the message, then asks for a draw, whether
  // the message made a new state or not, so that what the element shows and the state rejected is taken back.
  const dispatch: Dispatch<Message> = (message) => {
    app.dispatch(message)
    notice()
  }
  // #endregion dispatch
  // #region handle
  unsubscribe = app.subscribe(notice)
  root.addEventListener("input", unreported)
  attempt()
  return stop
  // #endregion handle
}
