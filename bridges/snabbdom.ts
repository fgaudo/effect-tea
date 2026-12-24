// The bridge to snabbdom, the entry `@fgaudo/effect-tea/snabbdom`, which the examples use.
// The bridge is given the handle of a program that was started, an `App`: it draws `app.model()` as it is called, and
// again once `app.subscribe` tells it of a new state. A view draws native controlled elements: a `value` or a `checked` in
// `props`, the model's, and a listener that calls `dispatch` itself, with the value the element holds. The bridge keeps
// five rules beside snabbdom, each with a test that fails without it:
// - A controlled prop is compared with the element. snabbdom's props module sets `value` only where it differs from the
//   vnode drawn before, and `checked` likewise, so after each draw every element drawn with either is given the vnode's
//   where the element itself differs from it: what the user typed and the state rejected is taken back.
// - But for an element that the user has changed, and that has yet to report it. A browser changes an element, and
//   reports it with `input` or `change` later: once a row has heard the click on its checkbox, or in another task. A
//   draw in between that gave the old value back would lose what the user did. The bridge keeps what each element held
//   as it left it, or as it last reported, and leaves one that holds something else as it is (`controlling`): until it
//   reports, or the user acts elsewhere, since a browser never reports some changes, as those of a form's reset.
// - When it draws: in a microtask after each notice, as React renders a store. The HTML Standard runs the microtasks
//   after each task and after each listener the browser calls, so no event that a browser dispatches begins on a view
//   older than the state: a key is typed over what the program put there. The notices of one task, or of one
//   listener the browser calls, are drawn once. A listener called while a patch runs (a browser calls `blur` as a patch
//   removes the focused element, and the DOM calls `blur` and `focus` as an `insert` hook focuses one) is drawn after
//   that patch, since no microtask runs while the patch is on the stack. And in a microtask after each `input` of
//   an element that has no handler to report it with, as one that the state locks: no message asks for that draw.
// - A draw may so come in the middle of an event, between two of its listeners. The bridge calls the handlers itself,
//   with a module of its own in the place of snabbdom's (`hearing`), so that such a draw changes nothing of the event
//   under way: its listeners run the handlers of the view drawn as it began. With that module an element runs the
//   handlers of the vnode drawn last, through a `thunk` that skipped its view too, which snabbdom's own module leaves
//   with the listener of an older draw.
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
// A controlled element: the props and the handlers of its last vnode, and what it held as the bridge last gave it its
// props, or as it last reported. Where it holds something else, the user has changed it, and it has yet to report that.
type Held = Readonly<{ value?: unknown; checked?: unknown }>
type Controlled = {
  readonly props: Held
  readonly on: On | undefined
  known: Held | undefined
}

const heldBy = (element: Element): Held => {
  const { checked, value } = element as HTMLInputElement
  return { checked, value }
}
const isSame = (one: Held, other: Held): boolean => one.value === other.value && one.checked === other.checked
const isRadio = (element: Element): boolean => (element as HTMLInputElement).type === "radio"

// Whether a handler of the element's own hears it report: the state locks one that has none.
const isHeard = ({ on }: Controlled): boolean => on?.input !== undefined || on?.change !== undefined

// The events by which an element reports what it holds (HTML, "the input element", "the select element"), and those
// that begin an act of the user: the bridge waits no longer for a change of another element.
const reports = ["input", "change"]
const begins = ["keydown", "pointerdown"]

// The elements that the user has changed, and that have yet to report it: what each holds, and the props it was drawn
// with.
type Unreported = ReadonlyMap<Element, Readonly<{ held: Held; props: Held }>>

// The elements on screen drawn with a controlled `value` or `checked`, which `module` keeps.
const controlling = (): Readonly<{
  module: Module
  /** Asked before a patch, which changes some elements too. */
  unreported: () => Unreported
  /**
   * Gives each its props back where it differs from them, but those that have yet to report to a handler, unless the
   * patch has drawn them with other props.
   */
  giveBack: (unreported: Unreported) => void
  /** Hears each event of `reports` and `begins`, before any handler of the view. */
  hear: (event: Event) => void
  isLocked: (target: EventTarget | null) => boolean
}> => {
  const controlled = new Map<Element, Controlled>()
  // snabbdom patches an element into the next one drawn in its place: one drawn without either is no longer controlled.
  const drawnAs = (vnode: VNode) => {
    const element = vnode.elm
    if (!(element instanceof Element)) return
    const { on, props } = vnode.data ?? {}
    if (props !== undefined && ("value" in props || "checked" in props)) {
      controlled.set(element, { props, on, known: controlled.get(element)?.known })
    } else controlled.delete(element)
  }
  return {
    module: {
      create: (_, vnode) => drawnAs(vnode),
      update: (_, vnode) => drawnAs(vnode),
      // Forgotten as a patch removes it, though the style module may keep it on screen while it fades.
      destroy: (vnode) => {
        if (vnode.elm instanceof Element) controlled.delete(vnode.elm)
      }
    },
    // A radio that the browser has unchecked, for another that it has checked, never reports.
    unreported: () => {
      const changed = new Map<Element, Readonly<{ held: Held; props: Held }>>()
      for (const [element, { known, props }] of controlled) {
        const held = heldBy(element)
        if (known === undefined || isSame(held, known)) continue
        if (held.checked === true || !isRadio(element)) changed.set(element, { held, props })
      }
      return changed
    },
    // Setting either prop sends no event.
    giveBack: (unreported) => {
      const left = new Set<Element>()
      for (const [element, drawn] of controlled) {
        const was = unreported.get(element)
        if (was === undefined || !isHeard(drawn) || !isSame(was.props, drawn.props)) continue
        // A select whose options the patch has changed may hold one that nobody chose: the user's is chosen again, and
        // where it has gone, the select is given its prop back.
        const field = element as HTMLInputElement
        if (field.value !== was.held.value) field.value = was.held.value as string
        if (isSame(heldBy(element), was.held)) left.add(element)
      }
      for (const [element, drawn] of controlled) {
        if (left.has(element)) continue
        const { props } = drawn
        const field = element as HTMLInputElement
        if ("value" in props && field.value !== props.value) field.value = props.value as string
        if ("checked" in props && field.checked !== props.checked) field.checked = props.checked as boolean
        drawn.known = heldBy(element)
      }
      // The radio that the browser had unchecked for one that has yet to report has just unchecked that one.
      for (const element of left) if (isRadio(element)) (element as HTMLInputElement).checked = true
    },
    // One that hears `change` alone has not reported with its `input`.
    hear: ({ target, type }) => {
      for (const [element, drawn] of controlled) {
        const reported = element === target
          ? reports.includes(type) && (drawn.on?.[type] !== undefined || !isHeard(drawn))
          : begins.includes(type)
        if (reported) drawn.known = heldBy(element)
      }
    },
    isLocked: (target) => {
      const drawn = controlled.get(target as Element)
      return drawn !== undefined && !isHeard(drawn)
    }
  }
}
// #endregion controlled

type Listener = Extract<NonNullable<On[string]>, (...args: never) => unknown>

// An event that an element of the view has heard, and that the browser still dispatches: a browser runs the
// microtasks, and so a draw, between two of its listeners. One may begin inside another: a browser may send the
// click of a checkbox inside the click of its label.
type Under = {
  readonly event: Event
  // The vnode that each element changed by a draw since had as that draw began, none for one that had no handler.
  readonly before: Map<Element, VNode | undefined>
}

// The handlers of the view, called by one listener of the bridge's own, in the place of snabbdom's module: this one
// keeps each element listening for the events of the vnode drawn last.
const hearing = (): Module => {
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
      heard = { event, before: new Map() }
      under = [...under, heard]
    }
    const vnode = heard.before.has(element) ? heard.before.get(element) : drawn.get(element)
    const listeners: Listener | ReadonlyArray<Listener> | undefined = vnode?.data?.on?.[event.type]
    if (vnode === undefined || listeners === undefined) return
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
  return {
    create: (_, vnode) => drawnAs(vnode.elm, vnode),
    update: (_, vnode) => drawnAs(vnode.elm, vnode),
    destroy: (vnode) => drawnAs(vnode.elm, undefined)
  }
}

// The DOM that snabbdom is given, which never moves an element that holds the focus: it moves, to the other side of it,
// the siblings between the element and its new place, in their order. `module` knows the elements that a patch has
// removed, and stands before the style module, which starts their fade.
const moving = (): Readonly<{ module: Module; domApi: DOMAPI }> => {
  const removed = new WeakSet<Node>()
  // Whether siblings have moved around the focus since the browser last laid the page out for `module`.
  let isReset = false
  // `moveBefore` keeps what `insertBefore` resets in the element moved, as its scroll. WebKit has none yet.
  const move = (parent: Node, node: Node, before: Node | null): void => {
    if ("moveBefore" in parent) (parent as Element).moveBefore(node, before)
    else htmlDomApi.insertBefore(parent, node, before)
  }
  return {
    module: {
      destroy: ({ elm }) => {
        if (elm !== undefined) removed.add(elm)
      },
      // An element that this patch has moved around the focus, or that is in one, may have no style to fade from until
      // the browser lays the page out: with no transition to end, it would never go. In WebKit it has none, and in
      // Firefox none inside an element moved with `moveBefore`. The style module asks for the layout once in a patch,
      // maybe before the move. A move that snabbdom asks for of an element without the focus asks for no layout, or a
      // patch would lay the page out once for each row: nothing goes from that element later in the same patch
      // (`docs/premises.md`).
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
            isReset = true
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
 * - It draws in a microtask after each `input` event of a controlled element drawn with no handler of `input` or of
 *   `change` too: so a checkbox that the state locks shows the model again once the user has clicked it.
 * - It draws each model whole, and nothing between two draws. A model that is the very one drawn last is not drawn
 *   again.
 * - After each draw, an element drawn with a `value` or a `checked` in `props` is given it back where the element
 *   differs from it: what the user typed and the program rejected is taken back. The element is not replaced, and
 *   keeps its focus. Where it keeps its value, it keeps its caret and its selection too.
 * - But an element that the user has changed, and whose handler of `input` or `change` has yet to hear it, is left as
 *   it is, unless the view now draws it with another value than before: a checkbox that a click toggled, in a row that
 *   hears the click, still holds what was clicked when its `change` reports it. A select keeps the option chosen where
 *   the draw lists other options too, as long as it is among them. The bridge waits so until the first draw after the
 *   user next presses a key or a pointer elsewhere in the view, since some changes are never reported, as those of a
 *   form's reset. A text field reports with `change` only later, as it loses the focus: give it a handler of `input`.
 * - An element with a `key` that a view draws again, in another place among its siblings, is moved there, and keeps its
 *   focus: so does a field in a row with a `key`, as the rows are listed in another order.
 * - snabbdom may make an element with no `key` anew, or take it for another, where siblings before it come, go or
 *   change: the user's next keys are lost, or go to another field. So a view gives a `key` to a field, or to the element
 *   around it, drawn there.
 * - A browser runs the microtasks between two listeners of one event too, so a draw may come in the middle of an event
 *   that an element of the view has heard. Such a draw changes no handler of that event: each element that still hears
 *   it runs the handlers that it had as the event began.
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
  const controlled = controlling()
  const moved = moving()
  const patch = init([
    classModule,
    propsModule,
    attributesModule,
    datasetModule,
    moved.module,
    styleModule,
    hearing(),
    controlled.module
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
    // Before the patch, which changes elements too.
    const unreported = controlled.unreported()
    if (Opt.isNone(last) || last.value !== model) {
      tree = patch(tree, view(model, dispatch))
      last = Opt.some(model)
    }
    controlled.giveBack(unreported)
  }
  // #endregion draw
  // #region notice
  let queued = false
  // Once it is stopped, a draw it asked for before is not made: the root may be another program's by then.
  let stopped = false
  let unsubscribe = () => {}
  const listening = new AbortController()
  const stop = () => {
    stopped = true
    unsubscribe()
    listening.abort()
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
  const { signal } = listening
  for (const type of [...reports, ...begins]) root.addEventListener(type, controlled.hear, { capture: true, signal })
  // An element that the state locks has no handler, so no message asks for the draw that gives it its prop back.
  const locked = ({ target }: Event) => {
    if (controlled.isLocked(target)) notice()
  }
  root.addEventListener("input", locked, { signal })
  attempt()
  return stop
  // #endregion handle
}
