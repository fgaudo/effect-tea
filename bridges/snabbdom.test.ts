// The bridge to snabbdom, in a DOM (happy-dom), whose draws a test awaits: the tests every bridge passes
// (`bridge.test_suite.ts`), drawn with controlled elements, and those of snabbdom alone: when it draws, a listener
// called while a patch runs, what a draw after a handler throws, an element it no longer gives its prop
// back to, what it draws of a node, and the buttons and the fields of the examples whose props snabbdom's props module
// never removes; then the premises of the bridge on snabbdom (`docs/premises.md`).
import {
  type App,
  type Dispatch,
  forwardTo,
  type MessageOf,
  type ModelOf,
  program,
  ProgramDefect,
  reject,
  start
} from "@fgaudo/effect-tea"
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import * as Stream from "effect/Stream"
import * as fc from "fast-check"
import { type DOMAPI, h, htmlDomApi, init, propsModule, thunk, type VNode } from "snabbdom"
import { counter, type Message as CounterMessage, type Model as CounterModel } from "../examples/counter/counter.ts"
import { view as counterView } from "../examples/counter/view-snabbdom.ts"
import { form } from "../examples/form/form.ts"
import { Storage } from "../examples/form/storage.ts"
import { view as formView } from "../examples/form/view-snabbdom.ts"
import { list, type Message as ListMessage, type Model as ListModel } from "../examples/list/list.ts"
import type * as Stopwatch from "../examples/list/stopwatch.ts"
import { Scanner, Server, ServerError, stocktake } from "../examples/stocktake/stocktake.ts"
import { view as stocktakeView } from "../examples/stocktake/view.ts"
import { Bell, Phase, timer } from "../examples/timer/timer.ts"
import { timerView } from "../examples/timer/view.ts"
import type { Message as VolumeMessage, Model as VolumeModel } from "../examples/volume/volume.ts"
import {
  type Bridge,
  bridgeTests,
  button,
  type controls,
  type desk,
  type Dictation,
  type draft,
  drawing,
  element,
  forked,
  type gated,
  holdFrames,
  type lid,
  type lock,
  mount,
  type note,
  panel,
  row,
  sealed,
  setChecked,
  settle,
  type steps,
  stop,
  type
} from "./bridge.test_suite.ts"
import { drawInto, type View } from "./snabbdom.ts"

beforeAll(() => {
  GlobalRegistrator.register()
  holdFrames()
})

afterAll(() => GlobalRegistrator.unregister())

afterEach(stop)

/**
 * The data of a controlled text field: its value is the model's, and `send` sends what is typed, the message its model
 * holds filled with the text that the element holds.
 */
const field = (value: string, send: (value: string) => void) => ({
  props: { value },
  on: { input: (event: Event) => send((event.target as HTMLInputElement).value) }
})

const draftView = (model: ModelOf<typeof draft>, dispatch: Dispatch<MessageOf<typeof draft>>): VNode =>
  h("form", [
    h("input", field(model.text, (value) => dispatch({ ...model.typed, value }))),
    h("button", { props: { type: "button" }, on: { click: () => dispatch("SendClicked") } }, "Send"),
    h("button", { props: { type: "button" }, on: { click: () => dispatch("DiscardClicked") } }, "Discard"),
    h("button", { props: { type: "button" }, on: { click: () => dispatch("Kept") } }, "Keep"),
    h("button", { props: { type: "button" }, on: { click: () => dispatch("Undone") } }, "Undo"),
    h("output", model.text)
  ])

const deskView: View<ModelOf<typeof desk>, MessageOf<typeof desk>> = (model, dispatch) =>
  h("main", [
    draftView(model.draft, forwardTo(dispatch, "Draft")),
    h("ul", model.sent.map((text) => h("li", text)))
  ])

const volumeView: View<VolumeModel, VolumeMessage> = ({ ringer: { hears, level } }, dispatch) =>
  h("main", [
    h("div.track.ringer", {
      on: hears._tag === "Press"
        ? {
          pointerdown: ({ clientX, currentTarget, pointerId }: PointerEvent) => {
            const { left, width } = (currentTarget as Element).getBoundingClientRect()
            dispatch({ ...hears.press, pointerId, clientX, left, width })
          }
        }
        : hears._tag === "Drag"
        ? {
          pointermove: ({ buttons, clientX, pointerId }: PointerEvent) =>
            dispatch({ ...hears.move, pointerId, clientX, buttons }),
          lostpointercapture: ({ pointerId }: PointerEvent) => dispatch({ ...hears.end, pointerId })
        }
        : {}
    }, [h("div.fill", { style: { width: `${level}%` } })]),
    h("output.ringer", String(level))
  ])

const noteView: View<ModelOf<typeof note>, MessageOf<typeof note>> = (model, dispatch) =>
  h("main", [h("input", field(model.note, (value) => dispatch({ ...model.typed, value })))])

// Never called: what the compiler refuses of a message the view fills, held by the model with `as const`.
test("the types refuse a view that leaves out a field of what an element gives, or fills one with another type", () => {
  const unfilled: View<ModelOf<typeof note>, MessageOf<typeof note>> = (model, dispatch) =>
    // @ts-expect-error the value of what is typed is left out
    h("input", field(model.note, () => dispatch({ ...model.typed })))
  const misfilled: View<ModelOf<typeof note>, MessageOf<typeof note>> = (model, dispatch) =>
    // @ts-expect-error the value of what is typed is a string
    h("input", field(model.note, (value) => dispatch({ ...model.typed, value: value.length })))
  expect([unfilled, misfilled]).toHaveLength(2)
})

// The control listens to the source from the element's insertion: each result is put into the element on screen as a
// key is, and sent by the element's own listener.
const dictatedView = (source: Dictation): View<ModelOf<typeof note>, MessageOf<typeof note>> => (model, dispatch) =>
  h("main", [
    h("input", {
      ...field(model.note, (value) => dispatch({ ...model.typed, value })),
      hook: {
        insert: (vnode) => {
          const input = vnode.elm as HTMLInputElement
          const stopped = source.listen((text) => type(input, text))
          ;(vnode.data ??= {}).stop = stopped
        },
        destroy: (vnode) => (vnode.data?.["stop"] as (() => void) | undefined)?.()
      }
    })
  ])

const lidView: View<ModelOf<typeof lid>, MessageOf<typeof lid>> = (model, dispatch) =>
  model._tag === "Opened"
    ? h("main", [
      h("input", {
        ...field(model.note, (value) => dispatch({ ...model.typed, value })),
        props: { value: model.note, readOnly: false }
      }),
      h("button", { on: { click: () => dispatch(model.close) } }, "Close"),
      h("output", model.note)
    ])
    : h("main", [
      h("input", { props: { value: "Closed", readOnly: true } }),
      h("button", { on: { click: () => dispatch(model.open) } }, "Open")
    ])

const stepsView: View<ModelOf<typeof steps>, MessageOf<typeof steps>> = (model, dispatch) =>
  h("main", [
    h("input", field(model.text, (value) => dispatch({ ...model.typed, value }))),
    ...(model._tag === "First" ? [h("button", { on: { click: () => dispatch(model.next) } }, "Next")] : []),
    h("output", model.text)
  ])

const lockView: View<ModelOf<typeof lock>, MessageOf<typeof lock>> = (model, dispatch) =>
  h("main", [
    h("input", field(model.text, (value) => dispatch({ ...model.typed, value }))),
    ...(model._tag === "Open" ? [h("button", { on: { click: () => dispatch(model.lock) } }, "Lock")] : []),
    h("output", model.text)
  ])

const checkbox = (checked: boolean, send: (value: boolean) => void) =>
  h("input", {
    props: { type: "checkbox", checked },
    on: { change: (event: Event) => send((event.target as HTMLInputElement).checked) }
  })

const controlsView: View<ModelOf<typeof controls>, MessageOf<typeof controls>> = (model, dispatch) =>
  h("main", [
    h("textarea", field(model.notes, (value) => dispatch({ ...model.notesTyped, value }))),
    h("select", field(model.choice, (value) => dispatch({ ...model.choiceChosen, value })), [
      h("option", { props: { value: "tea" } }, "Tea"),
      h("option", { props: { value: "coffee" } }, "Coffee"),
      h("option", { props: { value: "water" } }, "Water")
    ]),
    checkbox(model.agreed, (value) => dispatch({ ...model.agreedChecked, value })),
    h("input", {
      ...field(model.level, (value) => dispatch({ ...model.levelMoved, value })),
      props: { type: "range", value: model.level }
    })
  ])

const radio = (value: string, chosen: string, send: (value: string) => void) =>
  h("input", {
    props: { type: "radio", name: "size", value, checked: value === chosen },
    on: { change: (event: Event) => send((event.target as HTMLInputElement).value) }
  })

const gatedView: View<ModelOf<typeof gated>, MessageOf<typeof gated>> = (model, dispatch) =>
  h("main", [
    controlsView(model, dispatch),
    radio("small", model.size, (value) => dispatch({ ...model.sizeChosen, value })),
    radio("large", model.size, (value) => dispatch({ ...model.sizeChosen, value })),
    ...(model.freeze === undefined ? [] : [h("button", { on: { click: () => dispatch("Frozen") } }, "Freeze")])
  ])

// The bridge draws a notice in a microtask: one queued after it resolves once it has drawn.
const drawn = () => new Promise<void>((resolve) => queueMicrotask(resolve))

const snabbdom: Bridge<VNode> = {
  drawInto,
  drawn,
  views: {
    counter: counterView,
    form: formView,
    desk: deskView,
    volume: volumeView,
    note: noteView,
    dictated: dictatedView,
    lid: lidView,
    steps: stepsView,
    lock: lockView,
    controls: controlsView,
    gated: gatedView
  }
}

bridgeTests(snabbdom)

describe("when the bridge to snabbdom draws", () => {
  test("a notice from a command is drawn in a microtask, once", async () => {
    const answers: Array<string> = []
    const app = mount(
      drawInto,
      formView,
      start(form),
      Effect.provideService(Storage, Storage.of({ save: () => Effect.void }))
    )
    settle()
    const input = element<HTMLInputElement>("input")
    type(input, "Ada")
    await drawn()
    button("Save").click()
    // Not drawn while the task that clicked runs.
    expect(button("Save").disabled).toBe(false)
    await drawn()
    expect(button("Saving…").disabled).toBe(true)
    const views = app.views()
    // The save's answer is applied in the command's fiber, and drawn once that task is done.
    settle()
    answers.push(input.value)
    expect(app.views()).toBe(views)
    await drawn()
    answers.push(input.value)
    expect(app.views()).toBe(views + 1)
    await drawn()
    expect(app.views()).toBe(views + 1)
    expect(answers).toEqual(["Ada", ""])
    expect(element("li").textContent).toBe("Ada")
  })

  test("what one task sends, two clicks and a message from outside the view, is drawn once", async () => {
    const app = mount(drawInto, counterView, start(counter))
    settle()
    const views = app.views()
    button("+").click()
    button("+").click()
    app.app.dispatch("Increment")
    expect(app.views()).toBe(views)
    await drawn()
    expect([app.views(), element("output").textContent]).toEqual([views + 1, "3"])
    await drawn()
    expect(app.views()).toBe(views + 1)
  })

  // Another program may draw into the same root by then.
  test("a draw asked for before the bridge is stopped is not made once it is stopped", async () => {
    document.body.innerHTML = "<div id=\"app\"></div>"
    const { app, run } = start(counter)
    const stopDrawing = drawInto(element("#app"), { app, view: counterView })
    forked(run)
    settle()
    button("+").click()
    stopDrawing()
    await drawn()
    expect([app.model().count, element("output").textContent]).toEqual([1, "0"])
  })

  test("once it is stopped, neither a new state nor an input in its root asks for a draw", async () => {
    document.body.innerHTML = "<div id=\"app\"></div>"
    const root = element("#app")
    const { app, run } = start(counter)
    const stopDrawing = drawInto(root, {
      app,
      view: (model) => h("input", { props: { value: String(model.count) } })
    })
    forked(run)
    settle()
    await drawn()
    const asked = { count: 0 }
    const queue = globalThis.queueMicrotask
    const countedAs = (act: () => void) => {
      asked.count = 0
      globalThis.queueMicrotask = (task) => {
        asked.count += 1
        queue(task)
      }
      try {
        act()
      } finally {
        globalThis.queueMicrotask = queue
      }
      return asked.count
    }
    const send = () => app.dispatch(app.model().increment)
    const input = () => void element("input").dispatchEvent(new Event("input", { bubbles: true }))
    const started = [countedAs(send), (await drawn(), countedAs(input))]
    await drawn()
    stopDrawing()
    const stopped = [countedAs(send), countedAs(input)]
    expect({ started, stopped }).toEqual({ started: [1, 1], stopped: [0, 0] })
  })

  // The lock of "What an element gives": the model holds no message, so the view draws no handler.
  test("a checkbox that the state locks, drawn with no handler, shows the model again once it is clicked", async () => {
    mount(drawInto, (model) => h("input", { props: { type: "checkbox", checked: model.done } }), start(sealed))
    settle()
    const box = element<HTMLInputElement>("input")
    setChecked(box, true)
    const clicked = box.checked
    await drawn()
    expect([clicked, box.checked]).toEqual([true, false])
  })

  test("asks for no screen refresh", async () => {
    const requests = { count: 0 }
    const request = globalThis.requestAnimationFrame
    globalThis.requestAnimationFrame = (callback) => {
      requests.count += 1
      return request(callback)
    }
    try {
      mount(drawInto, formView, start(form), Effect.provideService(Storage, Storage.of({ save: () => Effect.void })))
      settle()
      type(element<HTMLInputElement>("input"), "Ada")
      button("Save").click()
      settle()
      await drawn()
      expect(requests.count).toBe(0)
    } finally {
      globalThis.requestAnimationFrame = request
    }
  })

  // A listener may be called while a patch runs: here the DOM calls `blur` as an `insert` hook focuses the element it
  // inserts (HTML, "focus update steps"), and a browser calls it too as a patch removes the focused element.
  describe("a message a listener sends while a patch runs", () => {
    type Desk = Readonly<{ editing: boolean; left: number }>
    const editor = program<{ state: Desk; message: "Edit" | "Left" }>().make({
      init: { state: { editing: false, left: 0 } },
      update: (message: "Edit" | "Left") => (held) =>
        message === "Edit" ? { state: { ...held, editing: true } } : { state: { ...held, left: held.left + 1 } },
      makeModel: (held) => held
    })
    const editorView: View<Desk, "Edit" | "Left"> = (model, dispatch) =>
      h("main", [
        h("input#name", { on: { blur: () => dispatch("Left") } }),
        ...(model.editing
          ? [h("input#detail", { hook: { insert: (vnode) => (vnode.elm as HTMLInputElement).focus() } })]
          : [h("button", { on: { click: () => dispatch("Edit") } }, "Edit")]),
        h("output", String(model.left))
      ])

    // A patch inside the patch under way would patch a tree that no longer matches the page.
    test("is drawn once that patch is done, in a microtask of its own, and the run goes on", async () => {
      document.body.innerHTML = "<div id=\"app\"></div>"
      const { app, run } = start(editor)
      drawing(drawInto(element("#app"), { app, view: editorView }))
      const fiber = forked(run)
      settle()
      element<HTMLInputElement>("#name").focus()
      button("Edit").click()
      // What the listener sent while the patch ran is drawn in a microtask that patch's draw queued, before this one.
      await drawn()
      expect(document.activeElement).toBe(element("#detail"))
      expect(element("output").textContent).toBe("1")
      expect([...document.querySelectorAll("main > *")].map((drawn) => drawn.id || drawn.tagName)).toEqual([
        "name",
        "detail",
        "OUTPUT"
      ])
      settle()
      expect(fiber.pollUnsafe()).toBeUndefined()
    })

    // The last hook a patch calls is an `insert` one: the span's, inserted after the input that the listener's
    // message was sent from, reads the screen as the patch ends.
    test("leaves every part of the screen showing the model the patch drew, and the next draw shows the next whole", async () => {
      document.body.innerHTML = "<div id=\"app\"></div>"
      const { app, run } = start(editor)
      const shown = () => [
        element<HTMLElement>("main").title,
        element("output.left").textContent,
        element<HTMLInputElement>("input#detail").value,
        element("output.again").textContent
      ]
      const ended: Array<Readonly<{ drawn: number; current: number; shown: ReadonlyArray<unknown> }>> = []
      const partsView: View<Desk, "Edit" | "Left"> = (model, dispatch) =>
        h("main", { props: { title: String(model.left) } }, [
          h("output.left", String(model.left)),
          h("input#name", { on: { blur: () => dispatch("Left") } }),
          ...(model.editing
            ? [
              h("input#detail", {
                props: { value: String(model.left) },
                hook: { insert: (vnode) => (vnode.elm as HTMLInputElement).focus() }
              }),
              h("span", {
                hook: {
                  insert: () => void ended.push({ drawn: model.left, current: app.model().left, shown: shown() })
                }
              })
            ]
            : [h("button", { on: { click: () => dispatch("Edit") } }, "Edit")]),
          h("output.again", String(model.left))
        ])
      drawing(drawInto(element("#app"), { app, view: partsView }))
      forked(run)
      settle()
      element<HTMLInputElement>("#name").focus()
      button("Edit").click()
      await drawn()
      expect(ended).toEqual([{ drawn: 0, current: 1, shown: ["0", "0", "0", "0"] }])
      expect(shown()).toEqual(["1", "1", "1", "1"])
    })
  })
})

// A browser runs the microtasks after each listener that it calls, and so a draw between two listeners of one event,
// and between two events of one act of the user (`browser.test.ts`). A DOM that a script drives runs none until the
// script returns: happy-dom, and a browser too for an event that a script dispatches. So these tests hold the
// microtasks that the bridge queues, and run them as a browser would: `after(element, type)` adds a listener of the
// test's own, which the element calls after the bridge's, and the microtasks run once more as the act ends.
const asBrowser = (act: (after: (element: Element, type: string) => void) => void) => {
  const queue = globalThis.queueMicrotask
  const held: Array<() => void> = []
  const checkpoint = () => {
    for (let task = held.shift(); task !== undefined; task = held.shift()) task()
  }
  globalThis.queueMicrotask = (task) => void held.push(task)
  try {
    act((element, type) => element.addEventListener(type, checkpoint))
    checkpoint()
  } finally {
    globalThis.queueMicrotask = queue
  }
}

// A user's click on a checkbox or a radio, as a browser makes it: the element is toggled, the click is sent, and then
// the events that report it. Chromium and WebKit report nothing of a radio that a listener of the click unchecked.
const clickedByUser = (input: HTMLInputElement) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked")?.set?.call(input, !input.checked)
  input.dispatchEvent(new Event("click", { bubbles: true }))
  if (input.type === "radio" && !input.checked) return
  input.dispatchEvent(new Event("input", { bubbles: true }))
  input.dispatchEvent(new Event("change", { bubbles: true }))
}

describe("a draw in the middle of an event, between two of its listeners", () => {
  // What the program applied, and what it rejected, in the order it was sent.
  const options = (heard: Array<unknown>) => ({
    onApplied: ({ message }: { readonly message: unknown }) => void heard.push(message),
    onIgnored: ({ message }: { readonly message: unknown }) => void heard.push({ rejected: message })
  })
  const boxOf = (model: ModelOf<typeof row>, dispatch: Dispatch<MessageOf<typeof row>>) =>
    checkbox(model.done, (value) => dispatch({ ...model.doneChecked, value }))
  const rowView = (
    inside: (model: ModelOf<typeof row>, dispatch: Dispatch<MessageOf<typeof row>>) => ReadonlyArray<VNode>
  ): View<ModelOf<typeof row>, MessageOf<typeof row>> =>
  (model, dispatch) =>
    h("ul", [
      h("li", { class: { chosen: model.chosen }, on: { click: () => dispatch(model.choose) } }, [
        ...inside(model, dispatch)
      ])
    ])

  test("gives the page no handler for the event under way: a click that opens a panel does not close it", () => {
    const heard: Array<unknown> = []
    mount(
      drawInto,
      (model, dispatch) =>
        model._tag === "Open"
          ? h("main", { on: { click: () => dispatch(model.dismiss) } }, [h("p", "The panel")])
          : h("main", [h("button", { on: { click: () => dispatch(model.open) } }, "Open")]),
      start(panel, options(heard))
    )
    settle()
    asBrowser((after) => {
      after(button("Open"), "click")
      button("Open").click()
    })
    expect([heard, element("p").textContent]).toEqual([["OpenClicked"], "The panel"])
  })

  test("takes from the page no handler for the event under way: a click that closes a panel is heard by the page too", () => {
    const heard: Array<unknown> = []
    mount(
      drawInto,
      (model, dispatch) =>
        model._tag === "Open"
          ? h("main", { on: { click: () => dispatch(model.dismiss) } }, [
            h("button", { on: { click: () => dispatch(model.dismiss) } }, "Close")
          ])
          : h("main", [h("p", "Closed")]),
      start({ ...panel, init: { state: "Open" } }, options(heard))
    )
    settle()
    asBrowser((after) => {
      after(button("Close"), "click")
      button("Close").click()
    })
    expect([heard, element("p").textContent]).toEqual([["Dismissed", { rejected: "Dismissed" }], "Closed"])
  })

  // A row by id, which its own button removes, or whose button changes what a click on the row sends.
  const rowsOf = (heard: Array<unknown>, act: "Delete" | "Choose") => {
    type Rows = Readonly<{ there: boolean; chosen: boolean }>
    const rows = program<{ state: Rows; message: "Delete" | "Choose" | "Unchoose" }>().make({
      init: { state: { there: true, chosen: false } },
      update: (message) => (held) => {
        if (message === "Delete") return held.there ? { state: { ...held, there: false } } : reject
        if (message === "Choose") return held.chosen ? reject : { state: { ...held, chosen: true } }
        return held.chosen ? { state: { ...held, chosen: false } } : reject
      },
      makeModel: ({ chosen, there }) => ({ there, toggle: chosen ? "Unchoose" as const : "Choose" as const })
    })
    mount(
      drawInto,
      (model, dispatch) =>
        h(
          "ul",
          model.there
            ? [h("li", { on: { click: () => dispatch(model.toggle) } }, [
              h("button", { on: { click: () => dispatch(act) } }, act)
            ])]
            : []
        ),
      start(rows, options(heard))
    )
    settle()
    asBrowser((after) => {
      after(button(act), "click")
      button(act).click()
    })
  }

  test("takes no handler from an element that it removes: a click that deletes a row is heard by the row too", () => {
    const heard: Array<unknown> = []
    rowsOf(heard, "Delete")
    expect([heard, document.querySelectorAll("li").length]).toEqual([["Delete", "Choose"], 0])
  })

  test("changes no handler for the event under way: a click that a button and its row choose by does not undo itself", () => {
    const heard: Array<unknown> = []
    rowsOf(heard, "Choose")
    expect(heard).toEqual(["Choose", { rejected: "Choose" }])
  })

  // The second draw changes the page's handler again: the click still runs the one of before the first.
  test("a second draw during the event changes no handler of it either", () => {
    type Layers = Readonly<{ open: boolean; touched: number }>
    const layers = program<{ state: Layers; message: "OpenClicked" | "Touched" | "Dismissed" }>().make({
      init: { state: { open: false, touched: 0 } },
      update: (message) => (held) =>
        message === "Touched"
          ? { state: { ...held, touched: held.touched + 1 } }
          : { state: { ...held, open: message === "OpenClicked" } },
      makeModel: (held) => held
    })
    const heard: Array<unknown> = []
    mount(
      drawInto,
      (model, dispatch) =>
        h("main", { on: model.open ? { click: () => dispatch("Dismissed") } : {} }, [
          h("section", { on: { click: () => dispatch("Touched") } }, [
            h("button", { on: { click: () => dispatch("OpenClicked") } }, "Open")
          ])
        ]),
      start(layers, options(heard))
    )
    settle()
    asBrowser((after) => {
      after(button("Open"), "click")
      after(element("section"), "click")
      button("Open").click()
    })
    expect(heard).toEqual(["OpenClicked", "Touched"])
  })

  test("leaves a checkbox as its click toggled it, in a row that hears the click before the checkbox reports it", () => {
    const heard: Array<unknown> = []
    const { app } = mount(drawInto, rowView((model, dispatch) => [boxOf(model, dispatch)]), start(row, options(heard)))
    settle()
    const box = element<HTMLInputElement>("input")
    asBrowser((after) => {
      after(element("li"), "click")
      clickedByUser(box)
    })
    expect({ heard, shown: [app.model().done, box.checked] }).toEqual({
      heard: [{ _tag: "Chosen" }, { _tag: "DoneChecked", value: true }],
      shown: [true, true]
    })
  })

  test("leaves a checkbox that has yet to report with its change as its click toggled it, once it has sent its input", () => {
    const { app } = mount(drawInto, (model, dispatch) => boxOf(model, dispatch), start(row))
    settle()
    const box = element<HTMLInputElement>("input")
    asBrowser((after) => {
      after(element("#app"), "input")
      clickedByUser(box)
    })
    expect([app.model().done, box.checked]).toEqual([true, true])
  })

  // Either event reports what the checkbox holds: a view may hear `input` alone.
  test("leaves a checkbox that reports with input alone as its click toggled it, in a row that hears the click", () => {
    const heard: Array<unknown> = []
    const { app } = mount(
      drawInto,
      rowView((model, dispatch) => [
        h("input", {
          props: { type: "checkbox", checked: model.done },
          on: {
            input: (event: Event) =>
              dispatch({ ...model.doneChecked, value: (event.target as HTMLInputElement).checked })
          }
        })
      ]),
      start(row, options(heard))
    )
    settle()
    const box = element<HTMLInputElement>("input")
    asBrowser((after) => {
      after(element("li"), "click")
      clickedByUser(box)
    })
    expect({ heard, shown: [app.model().done, box.checked] }).toEqual({
      heard: [{ _tag: "Chosen" }, { _tag: "DoneChecked", value: true }],
      shown: [true, true]
    })
  })

  const listed = [["small", "large"], ["large", "small"]].map((sizes) => ({ sizes }))

  test.each(listed)(
    "leaves the radios as a click on one left them, in a row that hears the click before the radio reports it: $sizes",
    ({ sizes }) => {
      const heard: Array<unknown> = []
      const { app } = mount(
        drawInto,
        rowView((model, dispatch) =>
          sizes.map((size) => radio(size, model.size, (value) => dispatch({ ...model.sizeChosen, value })))
        ),
        start(row, options(heard))
      )
      settle()
      const [small, large] = ["small", "large"].map((size) => element<HTMLInputElement>(`[value=${size}]`))
      asBrowser((after) => {
        after(element("li"), "click")
        clickedByUser(large!)
      })
      expect({ heard, shown: [app.model().size, small!.checked, large!.checked] }).toEqual({
        heard: [{ _tag: "Chosen" }, { _tag: "SizeChosen", value: "large" }],
        shown: ["large", false, true]
      })
    }
  )

  // The browser has unchecked the radio checked before, and reports nothing of it.
  test.each(listed)(
    "checks again the radio that a click unchecked, once the radio clicked has reported, and the program rejected it: $sizes",
    ({ sizes }) => {
      const { app } = mount(
        drawInto,
        rowView((model, dispatch) =>
          sizes.map((size) => radio(size, model.size, (value) => dispatch({ ...model.sizeChosen, value })))
        ),
        start(sealed)
      )
      settle()
      const [small, large] = ["small", "large"].map((size) => element<HTMLInputElement>(`[value=${size}]`))
      asBrowser((after) => {
        after(element("li"), "click")
        after(large!, "change")
        clickedByUser(large!)
      })
      expect([app.model().size, small!.checked, large!.checked]).toEqual(["small", true, false])
    }
  )

  // The radio that the draw takes off the page reports nothing that the others wait for.
  test("checks again the radio that a click unchecked, where the draw removes the radio clicked", () => {
    const { app } = mount(
      drawInto,
      rowView((model, dispatch) =>
        (model.chosen ? ["small"] : ["small", "large"]).map((size) =>
          radio(size, model.size, (value) => dispatch({ ...model.sizeChosen, value }))
        )
      ),
      start(row)
    )
    settle()
    const [small, large] = [...document.querySelectorAll<HTMLInputElement>("input")]
    asBrowser((after) => {
      after(element("li"), "click")
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "checked")?.set?.call(large, true)
      large!.dispatchEvent(new Event("click", { bubbles: true }))
    })
    expect([app.model().size, large!.isConnected, small!.checked]).toEqual(["small", false, true])
  })

  // The radio of the bag that the click's draw removes was checked by the program, and leaves no other to check again.
  test("leaves a radio as its click checked it, where the draw removes the radios of another group", () => {
    const heard: Array<unknown> = []
    const { app } = mount(
      drawInto,
      rowView((model, dispatch) => [
        ...["small", "large"].map((size) =>
          radio(size, model.size, (value) => dispatch({ ...model.sizeChosen, value }))
        ),
        ...(model.chosen ? [] : ["paper", "cloth"]).map((bag) =>
          h("input", { props: { type: "radio", name: "bag", value: bag, checked: bag === "paper" } })
        )
      ]),
      start(row, options(heard))
    )
    settle()
    const [small, large] = [...document.querySelectorAll<HTMLInputElement>("input")]
    asBrowser((after) => {
      after(element("li"), "click")
      clickedByUser(large!)
    })
    expect({ heard, shown: [app.model().size, small!.checked, large!.checked] }).toEqual({
      heard: [{ _tag: "Chosen" }, { _tag: "SizeChosen", value: "large" }],
      shown: ["large", false, true]
    })
  })

  // Chromium and WebKit report nothing of the radio clicked, which the draw has unchecked: nothing asks for another draw.
  test("checks again the radio that a click unchecked, where the draw gives a locked radio its prop back", () => {
    mount(
      drawInto,
      rowView((model, dispatch) => [
        radio("small", model.size, (value) => dispatch({ ...model.sizeChosen, value })),
        h("input", { props: { type: "radio", name: "size", value: "sold", checked: false } })
      ]),
      start(row)
    )
    settle()
    const [small, sold] = [...document.querySelectorAll<HTMLInputElement>("input")]
    asBrowser((after) => {
      after(element("li"), "click")
      clickedByUser(sold!)
    })
    expect([small!.checked, sold!.checked]).toEqual([true, false])
  })

  // The checkbox had its prop back once its `input` was heard: its `change` reports nothing that the next click undoes.
  test("leaves a checkbox as its click toggled it, where the row's click unlocks it after one that found it locked", () => {
    const heard: Array<unknown> = []
    const doors = program<{ state: Readonly<{ clicks: number; done: boolean }>; message: "Clicked" | boolean }>()
      .make({
        init: { state: { clicks: 0, done: false } },
        update: (message) => (held) => ({
          state: message === "Clicked" ? { ...held, clicks: held.clicks + 1 } : { ...held, done: message }
        }),
        makeModel: (held) => held
      })
    mount(
      drawInto,
      (model, dispatch) =>
        h("ul", [
          h("li", { on: { click: () => dispatch("Clicked") } }, [
            h("input", {
              props: { type: "checkbox", checked: model.done },
              on: model.clicks < 2 ? {} : { change: (event) => dispatch((event.target as HTMLInputElement).checked) }
            })
          ])
        ]),
      start(doors, options(heard))
    )
    settle()
    const box = element<HTMLInputElement>("input")
    const shown: Array<boolean> = []
    asBrowser((after) => {
      for (const type of ["click", "input", "change"]) after(element("#app"), type)
      for (const _ of [1, 2]) {
        clickedByUser(box)
        shown.push(box.checked)
      }
    })
    expect({ heard, shown }).toEqual({ heard: ["Clicked", "Clicked", true], shown: [false, true] })
  })

  // Chromium sends such an event as a patch removes the element that holds the focus.
  test("runs no handler of an element that a draw has removed, for an event that begins after", async () => {
    const heard: Array<unknown> = []
    const { app } = mount(
      drawInto,
      (model, dispatch) =>
        h(
          "main",
          model._tag === "Open" ? [h("button", { on: { blur: () => dispatch(model.dismiss) } }, "Close")] : []
        ),
      start({ ...panel, init: { state: "Open" } }, options(heard))
    )
    settle()
    const removed = button("Close")
    app.dispatch("Dismissed")
    await drawn()
    removed.dispatchEvent(new Event("blur"))
    expect(heard).toEqual(["Dismissed"])
  })

  // The draw checks the medium, and so unchecks the radio clicked, of which Chromium would then report nothing.
  test("leaves a radio as its click checked it, where the draw has the program check another of its group", () => {
    const heard: Array<unknown> = []
    const { app } = mount(
      drawInto,
      rowView((model, dispatch) =>
        ["small", "large", "medium"].map((size) =>
          radio(
            size,
            model.chosen && model.size === "small" ? "medium" : model.size,
            (value) => dispatch({ ...model.sizeChosen, value })
          )
        )
      ),
      start(row, options(heard))
    )
    settle()
    const sizes = [...document.querySelectorAll<HTMLInputElement>("input")]
    asBrowser((after) => {
      after(element("li"), "click")
      clickedByUser(sizes[1]!)
    })
    expect({ heard, shown: [app.model().size, ...sizes.map(({ checked }) => checked)] }).toEqual({
      heard: [{ _tag: "Chosen" }, { _tag: "SizeChosen", value: "large" }],
      shown: ["large", false, true, false]
    })
  })

  // The lock of "What an element gives": the model holds no message, so the view draws no handler that reports, and
  // no draw comes after the event for a checkbox held during it.
  test("gives a checkbox drawn with no handler that reports its prop back, in a row that hears its input", () => {
    const { app } = mount(
      drawInto,
      (model, dispatch) =>
        h("ul", [
          h("li", { on: { input: () => dispatch(model.choose) } }, [
            h("input", {
              props: { type: "checkbox", checked: model.done },
              on: { focus: () => dispatch(model.choose) }
            })
          ])
        ]),
      start(row)
    )
    settle()
    const box = element<HTMLInputElement>("input")
    asBrowser((after) => {
      after(element("li"), "input")
      after(element("#app"), "input")
      clickedByUser(box)
    })
    expect([app.model().chosen, app.model().done, box.checked]).toEqual([true, false, false])
  })

  // The draw between the two listeners gives the range a handler of the event under way, which hears the next one alone.
  test.each([
    { during: "", inside: false },
    // As Firefox sends it.
    { during: ", sent inside a mousedown that the form hears too", inside: true }
  ])(
    "gives a range that the state locks its prop back, though its form unlocks the state as it hears the range's input$during",
    ({ inside }) => {
      type Level = Readonly<{ _tag: "Applied" | "Editing"; level: string }>
      type Sent = Readonly<{ _tag: "EditBegun" }> | Readonly<{ _tag: "LevelMoved"; value: string }>
      const settings = program<{ state: Level; message: Sent }>().make({
        init: { state: { _tag: "Applied", level: "0" } },
        update: (message) => (held) => {
          if (message._tag === "EditBegun") {
            return held._tag === "Applied"
              ? { state: { ...held, _tag: "Editing" } }
              : reject
          }
          return held._tag === "Editing" ? { state: { ...held, level: message.value } } : reject
        },
        makeModel: ({ _tag, level }) =>
          _tag === "Applied"
            ? { _tag, level, edit: { _tag: "EditBegun" } as const }
            : { _tag, level, moved: { _tag: "LevelMoved" } as const }
      })
      const heard: Array<unknown> = []
      const { app } = mount(
        drawInto,
        (model, dispatch) =>
          h("form", {
            on: {
              mousedown: () => undefined,
              ...(model._tag === "Applied" ? { input: () => dispatch(model.edit) } : {})
            }
          }, [
            h("input", {
              props: { type: "range", value: model.level },
              on: model._tag === "Editing"
                ? {
                  input: (event: Event) => dispatch({ ...model.moved, value: (event.target as HTMLInputElement).value })
                }
                : {}
            })
          ]),
        start(settings, { onApplied: ({ message }) => void heard.push(message) })
      )
      settle()
      const range = element<HTMLInputElement>("input")
      asBrowser((after) => {
        after(element("form"), "input")
        after(element("#app"), "input")
        if (!inside) return type(range, "50")
        element("#app").addEventListener("mousedown", () => type(range, "50"))
        range.dispatchEvent(new Event("mousedown", { bubbles: true }))
      })
      expect({ heard, shown: [app.model().level, range.value] }).toEqual({
        heard: [{ _tag: "EditBegun" }],
        shown: ["0", "0"]
      })
    }
  )

  // Firefox sends the `input` of a range inside the `mousedown` that moves it, where Chromium and WebKit send it once
  // that event has ended (`browser.test.ts`): the range has reported, though no handler of its own hears `mousedown`.
  test("gives a range its prop back once its handler has heard an event sent inside the one under way, and the program rejected it", () => {
    const { app } = mount(
      drawInto,
      (model, dispatch) =>
        h("ul", [
          h("li", { on: { mousedown: () => dispatch(model.choose) } }, [
            h("input", {
              props: { type: "range", value: model.level },
              on: {
                input: (event: Event) =>
                  dispatch({ ...model.levelMoved, value: (event.target as HTMLInputElement).value })
              }
            })
          ])
        ]),
      start(sealed)
    )
    settle()
    const range = element<HTMLInputElement>("input")
    asBrowser((after) => {
      after(element("li"), "mousedown")
      element("ul").addEventListener("mousedown", () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(range, "50")
        range.dispatchEvent(new Event("input", { bubbles: true }))
      })
      after(range, "input")
      range.dispatchEvent(new Event("mousedown", { bubbles: true }))
    })
    expect([app.model().level, range.value]).toEqual(["0", "0"])
  })

  test("gives a checkbox its prop back once its change has reported what was clicked, and the program rejected it", () => {
    const { app } = mount(drawInto, rowView((model, dispatch) => [boxOf(model, dispatch)]), start(sealed))
    settle()
    const box = element<HTMLInputElement>("input")
    asBrowser((after) => {
      after(element("li"), "click")
      after(box, "change")
      clickedByUser(box)
    })
    expect([app.model().done, box.checked]).toEqual([false, false])
  })

  // A browser sends the `change` of a text field only as the user leaves it: the key would stay until then.
  test("gives a text field that reports with input and with change its prop back once its input is rejected", () => {
    const { app } = mount(
      drawInto,
      (model, dispatch) => {
        const typed = (event: Event) =>
          dispatch({ ...model.noteTyped, value: (event.target as HTMLInputElement).value })
        return h("input", { props: { value: model.note }, on: { input: typed, change: typed } })
      },
      start(sealed)
    )
    settle()
    const field = element<HTMLInputElement>("input")
    asBrowser((after) => {
      after(field, "input")
      type(field, "a key")
    })
    expect(field.value).toBe(app.model().note)
  })

  // Firefox sends the `change` of the range once the `mousedown` has ended: that event awaits it no more.
  test("gives a range that reports with input and with change its prop back once its input, sent inside the event under way, is rejected", () => {
    const { app } = mount(
      drawInto,
      (model, dispatch) => {
        const moved = (event: Event) =>
          dispatch({ ...model.levelMoved, value: (event.target as HTMLInputElement).value })
        return h("ul", [
          h("li", { on: { mousedown: () => dispatch(model.choose) } }, [
            h("input", { props: { type: "range", value: model.level }, on: { input: moved, change: moved } })
          ])
        ])
      },
      start(sealed)
    )
    settle()
    const range = element<HTMLInputElement>("input")
    asBrowser((after) => {
      after(element("li"), "mousedown")
      element("ul").addEventListener("mousedown", () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(range, "50")
        range.dispatchEvent(new Event("input", { bubbles: true }))
      })
      after(range, "input")
      range.dispatchEvent(new Event("mousedown", { bubbles: true }))
    })
    expect([app.model().level, range.value]).toEqual(["0", "0"])
  })

  // A lock leaves the checkbox no handler that would hear its `change`.
  test("gives a checkbox its prop back where its form locks it as it hears the checkbox's input", () => {
    const { app } = mount(
      drawInto,
      (model, dispatch) =>
        h("form", { on: { input: () => dispatch(model.choose) } }, [
          model.chosen
            ? h("input", { props: { type: "checkbox", checked: model.done } })
            : boxOf(model, dispatch)
        ]),
      start(row)
    )
    settle()
    const box = element<HTMLInputElement>("input")
    asBrowser((after) => {
      after(element("form"), "input")
      after(element("#app"), "input")
      clickedByUser(box)
    })
    expect([app.model().chosen, app.model().done, box.checked]).toEqual([true, false, false])
  })

  // The form's handler of `input` is not the checkbox's own, which hears its `change`.
  test("leaves a checkbox as its click toggled it until its change, in a form that hears its input first", () => {
    const { app } = mount(
      drawInto,
      (model, dispatch) =>
        h("form", { on: { input: () => dispatch(model.choose) } }, [
          h("input", {
            props: { type: "checkbox", checked: model.done },
            on: {
              change: (event: Event) =>
                dispatch({ ...model.doneChecked, value: (event.target as HTMLInputElement).checked })
            }
          })
        ]),
      start(row)
    )
    settle()
    const box = element<HTMLInputElement>("input")
    asBrowser((after) => {
      after(element("form"), "input")
      clickedByUser(box)
    })
    expect([app.model().done, box.checked]).toEqual([true, true])
  })

  // As a field that a language's keyboard composes a word in, with a handler that waits for the word: a value given back
  // would end the composition.
  test("gives an element whose handler has heard its input, and sent nothing, no prop back", () => {
    mount(
      drawInto,
      (model) => h("input", { props: { value: model.note }, on: { input: () => undefined } }),
      start(row)
    )
    settle()
    const field = element<HTMLInputElement>("input")
    asBrowser((after) => {
      after(element("#app"), "input")
      type(field, "a key")
    })
    expect(field.value).toBe("a key")
  })

  test("leaves a checkbox as its click toggled it, though a handler of its own has heard the click, until its change", () => {
    const heard: Array<unknown> = []
    const { app } = mount(
      drawInto,
      (model, dispatch) =>
        h("input", {
          props: { type: "checkbox", checked: model.done },
          on: {
            click: () => dispatch(model.choose),
            change: (event: Event) =>
              dispatch({ ...model.doneChecked, value: (event.target as HTMLInputElement).checked })
          }
        }),
      start(row, options(heard))
    )
    settle()
    const box = element<HTMLInputElement>("input")
    asBrowser((after) => {
      after(box, "click")
      clickedByUser(box)
    })
    expect({ heard, shown: [app.model().done, box.checked] }).toEqual({
      heard: [{ _tag: "Chosen" }, { _tag: "DoneChecked", value: true }],
      shown: [true, true]
    })
  })

  // A checkbox that reports with its click has no handler of `input` or of `change`: nothing is held for it.
  test("gives a checkbox that reports with its click its prop back at once, where the program rejected it", () => {
    const { app } = mount(
      drawInto,
      (model, dispatch) =>
        h("input", {
          props: { type: "checkbox", checked: model.done },
          on: {
            click: (event: Event) =>
              dispatch({ ...model.doneChecked, value: (event.target as HTMLInputElement).checked })
          }
        }),
      start(sealed)
    )
    settle()
    const box = element<HTMLInputElement>("input")
    asBrowser((after) => {
      after(box, "click")
      clickedByUser(box)
    })
    expect([app.model().done, box.checked]).toEqual([false, false])
  })
})

// HTML has a browser report what the user changed in a task of its own: Firefox changes a drop-down select in one task,
// and sends its `input` and its `change` in a later one. And one act may change two elements before it reports either, as
// a text dragged from a field into another does in WebKit (`browser.test.ts`). So a draw may come before the report.
describe("a draw that comes before a browser has reported what the user changed", () => {
  type RowView = View<ModelOf<typeof row>, MessageOf<typeof row>>
  const selectView = (drinksOf: (note: string) => ReadonlyArray<string>): RowView => (model, dispatch) =>
    h("main", [
      h("select", {
        props: { value: model.drink },
        on: {
          change: (event) => dispatch({ ...model.drinkChosen, value: (event.target as HTMLSelectElement).value })
        }
      }, drinksOf(model.note).map((drink) => h("option", { props: { value: drink } }, drink))),
      h("output", model.note)
    ])
  const drinks = ["tea", "coffee"]
  // A message that no control sends, as an answer or a tick.
  const noted = async (app: App<unknown, MessageOf<typeof row>>, value: string) => {
    app.dispatch({ _tag: "NoteTyped", value })
    await drawn()
    expect(element("output").textContent).toBe(value)
  }

  test("leaves a select as the user changed it, however many draws come, until it reports the choice", async () => {
    const { app } = mount(drawInto, selectView(() => drinks), start(row))
    settle()
    const select = element<HTMLSelectElement>("select")
    select.selectedIndex = 1
    await noted(app, "one")
    await noted(app, "two")
    select.dispatchEvent(new Event("input", { bubbles: true }))
    select.dispatchEvent(new Event("change", { bubbles: true }))
    expect([app.model().drink, select.value]).toEqual(["coffee", "coffee"])
  })

  test("leaves a field that one act changed with another, as the other reports, until it reports in its turn", async () => {
    const { app } = mount(
      drawInto,
      (model, dispatch) =>
        h("main", [
          h("input#from", field(model.note, (value) => dispatch({ ...model.noteTyped, value }))),
          h("input#into", field(model.level, (value) => dispatch({ ...model.levelMoved, value })))
        ]),
      start(row)
    )
    settle()
    app.dispatch({ _tag: "NoteTyped", value: "dragged" })
    await drawn()
    const [from, into] = [element<HTMLInputElement>("#from"), element<HTMLInputElement>("#into")]
    asBrowser((after) => {
      after(from, "input")
      from.value = ""
      into.value = "dragged"
      from.dispatchEvent(new Event("input", { bubbles: true }))
      into.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect([app.model().note, app.model().level, from.value, into.value]).toEqual(["", "dragged", "", "dragged"])
  })

  test("gives a select the other value that the program has set, though the select has yet to report the user's choice", async () => {
    const { app } = mount(drawInto, selectView(() => [...drinks, "water"]), start(row))
    settle()
    const select = element<HTMLSelectElement>("select")
    select.selectedIndex = 1
    app.dispatch({ _tag: "DrinkChosen", value: "water" })
    await drawn()
    expect(select.value).toBe("water")
  })

  test("gives a select its prop back where the draw itself has changed what it holds, as it lists its options anew", async () => {
    const { app } = mount(drawInto, selectView((note) => note === "" ? drinks : ["coffee", "tea"]), start(row))
    settle()
    await noted(app, "one")
    expect(element<HTMLSelectElement>("select").value).toBe("tea")
  })

  // Chromium and WebKit send no `input` for an option that a letter chooses in a list box, and a `change` alone.
  test("gives a select that hears input alone its prop back in the draw after its change", async () => {
    const { app } = mount(
      drawInto,
      (model) =>
        h("main", [
          h(
            "select",
            { props: { value: model.drink }, on: { input: () => undefined } },
            drinks.map((drink) => h("option", { props: { value: drink } }, drink))
          ),
          h("output", model.note)
        ]),
      start(row)
    )
    settle()
    const select = element<HTMLSelectElement>("select")
    select.selectedIndex = 1
    select.dispatchEvent(new Event("change", { bubbles: true }))
    await noted(app, "one")
    expect(select.value).toBe("tea")
  })

  // As where the handler of the first report awaits something before it sends.
  test("leaves a text field as the user went on typing in it, after a report that sent nothing", async () => {
    const { app } = mount(
      drawInto,
      (model) =>
        h("main", [
          h("input", { props: { value: model.level }, on: { change: () => undefined } }),
          h("output", model.note)
        ]),
      start(row)
    )
    settle()
    const input = element<HTMLInputElement>("input")
    input.value = "tea"
    input.dispatchEvent(new Event("change", { bubbles: true }))
    input.value = "tea and milk"
    await noted(app, "one")
    expect(input.value).toBe("tea and milk")
  })

  test("leaves a select as the user changed it again, to the choice that a draw has taken back", async () => {
    const { app } = mount(
      drawInto,
      (model) =>
        h("main", [
          h(
            "select",
            { props: { value: model.drink }, on: { change: () => undefined } },
            drinks.map((drink) => h("option", { props: { value: drink } }, drink))
          ),
          h("output", model.note)
        ]),
      start(row)
    )
    settle()
    const select = element<HTMLSelectElement>("select")
    select.selectedIndex = 1
    select.dispatchEvent(new Event("change", { bubbles: true }))
    await noted(app, "one")
    const shown = [select.value]
    select.selectedIndex = 1
    await noted(app, "two")
    expect([...shown, select.value]).toEqual(["tea", "coffee"])
  })

  test("leaves the value of a checkbox to its attribute, which a draw changes", async () => {
    const { app } = mount(
      drawInto,
      (model) =>
        h("main", [
          h("input", {
            props: { type: "checkbox", checked: model.done },
            attrs: { value: `drink ${model.note}` },
            on: { change: () => undefined }
          }),
          h("output", model.note)
        ]),
      start(row)
    )
    settle()
    await noted(app, "one")
    expect(element<HTMLInputElement>("input").value).toBe("drink one")
  })

  test("checks the radio of the size that the program has set, and unchecks the other", async () => {
    const { app } = mount(
      drawInto,
      (model, dispatch) =>
        h(
          "main",
          ["small", "large"].map((size) => radio(size, model.size, (value) => dispatch({ ...model.sizeChosen, value })))
        ),
      start(row)
    )
    settle()
    app.dispatch({ _tag: "SizeChosen", value: "large" })
    await drawn()
    expect([...document.querySelectorAll("input")].map(({ checked }) => checked)).toEqual([false, true])
  })

  // As where a command loads the options. A browser then chooses the first one by itself.
  test.each([{ first: [] }, { first: [""] }, { first: ["coffee"] }])(
    "gives a select its prop back once a draw lists the option that has it, after $first",
    async ({ first }) => {
      const { app } = mount(drawInto, selectView((note) => note === "" ? first : ["", "coffee", "tea"]), start(row))
      settle()
      await noted(app, "one")
      expect(element<HTMLSelectElement>("select").value).toBe("tea")
    }
  )

  // snabbdom draws a row with no key in the place of another, and gives its radios the names of the other's one by one: a
  // browser unchecks one of the two that have the same name meanwhile.
  test("keeps the radios of rows with no key as the model has them, where a draw lists the rows in another order", async () => {
    const { app } = mount(
      drawInto,
      (model) =>
        h("main", [
          ...(model.note === "" ? ["first", "second"] : ["second", "first"]).map((name) =>
            h(
              "p",
              ["small", "large"].map((size) =>
                h("input", {
                  props: { type: "radio", name, value: size, checked: size === "small" },
                  on: { change: () => undefined }
                })
              )
            )
          ),
          h("output", model.note)
        ]),
      start(row)
    )
    settle()
    await noted(app, "one")
    expect([...document.querySelectorAll("input")].map(({ checked }) => checked)).toEqual([true, false, true, false])
  })

  // snabbdom sets the value of the select before it draws the option that has it.
  test(
    "gives a select that has yet to report the other value that the program has set, with an option that the same draw adds",
    async () => {
      const { app } = mount(drawInto, selectView((note) => note === "" ? drinks : [...drinks, note]), start(row))
      settle()
      const select = element<HTMLSelectElement>("select")
      select.selectedIndex = 1
      app.dispatch({ _tag: "DrinkChosen", value: "water" })
      await noted(app, "water")
      expect(select.value).toBe("water")
    }
  )

  // snabbdom makes the option that the user chose into another: the select would report a drink that nobody chose.
  test.each([
    { listed: ["tea", "water", "coffee"], reported: "coffee" },
    { listed: ["tea", "water"], reported: "tea" }
  ])(
    "a select that has yet to report, as a draw lists $listed, reports the drink chosen where it is listed, or the model's: $reported",
    async ({ listed, reported }) => {
      const { app } = mount(drawInto, selectView((note) => note === "" ? drinks : listed), start(row))
      settle()
      const select = element<HTMLSelectElement>("select")
      select.selectedIndex = 1
      expect(select.value).toBe("coffee")
      await noted(app, "one")
      select.dispatchEvent(new Event("input", { bubbles: true }))
      select.dispatchEvent(new Event("change", { bubbles: true }))
      expect(app.model().drink).toBe(reported)
    }
  )

  // The click chooses the row, whose bag is then large: that draw checks a radio of the bag while the one clicked has yet
  // to report.
  test(
    "checks again the radio that a click unchecked, once the program rejected it, though the same click has the program check a radio of another group",
    () => {
      type Parcel = Readonly<{ size: string; bag: string }>
      type Given = Readonly<{ _tag: "SizeChosen" | "BagChosen"; value: string }>
      const parcel = program<{ state: Parcel; message: Readonly<{ _tag: "Chosen" }> | Given }>().make({
        init: { state: { size: "small", bag: "small" } },
        update: (message) => (held) =>
          message._tag === "SizeChosen"
            ? reject
            : { state: { ...held, bag: message._tag === "Chosen" ? "large" : message.value } },
        makeModel: (held) => ({
          ...held,
          choose: { _tag: "Chosen" } as const,
          sizeChosen: { _tag: "SizeChosen" } as const,
          bagChosen: { _tag: "BagChosen" } as const
        })
      })
      const { app } = mount(
        drawInto,
        (model, dispatch) =>
          h("ul", [
            h("li", { on: { click: () => dispatch(model.choose) } }, [
              ...["small", "large"].map((size) =>
                radio(size, model.size, (value) => dispatch({ ...model.sizeChosen, value }))
              ),
              ...["small", "large"].map((bag) =>
                h("input", {
                  props: { type: "radio", name: "bag", value: bag, checked: bag === model.bag },
                  on: {
                    change: (event) => dispatch({ ...model.bagChosen, value: (event.target as HTMLInputElement).value })
                  }
                })
              )
            ])
          ]),
        start(parcel)
      )
      settle()
      const [small, large] = [...document.querySelectorAll<HTMLInputElement>("input")]
      asBrowser((after) => {
        after(element("li"), "click")
        after(large!, "change")
        clickedByUser(large!)
      })
      expect([app.model().size, small!.checked, large!.checked]).toEqual(["small", true, false])
    }
  )
})

// Where each defect of a run that died was met.
const sites = (exit: Exit.Exit<never> | undefined) =>
  exit !== undefined && Exit.isFailure(exit)
    ? exit.cause.reasons.map((reason) =>
      reason._tag === "Die" && reason.defect instanceof ProgramDefect ? reason.defect.where : reason._tag
    )
    : exit

describe("what a draw after a handler throws", () => {
  // The errors a listener throws, which the DOM reports and never gives to the code that dispatched the event.
  const reported = () => {
    const errors: Array<unknown> = []
    const listener = (event: Event) => void errors.push((event as ErrorEvent).error)
    const error = console.error
    window.addEventListener("error", listener)
    console.error = () => undefined
    return {
      errors,
      done: () => {
        window.removeEventListener("error", listener)
        console.error = error
      }
    }
  }

  const ending = async (view: View<CounterModel, CounterMessage>, program: typeof counter = counter) => {
    document.body.innerHTML = "<div id=\"app\"></div>"
    const { app, run } = start(program)
    drawing(drawInto(element("#app"), { app, view }))
    const fiber = forked(run)
    settle()
    const errors = reported()
    try {
      button("+").click()
      await drawn()
    } finally {
      errors.done()
    }
    settle()
    return { exit: fiber.pollUnsafe(), errors: errors.errors }
  }

  test("by the view, ends the run at once, in render, and the handler gets nothing", async () => {
    const { exit, errors } = await ending((model, dispatch) => {
      if (model.count === 1) throw new Error("A view that cannot draw")
      return counterView(model, dispatch)
    })
    expect(errors).toEqual([])
    expect(sites(exit)).toEqual(["render"])
  })

  // The run records a defect of `makeModel` where the model is read: `die` is given that very defect.
  test("by makeModel, ends the run at once, with one defect, in render, and the handler gets nothing", async () => {
    const thrown = new Error("A model that cannot be made")
    const fragile = {
      ...counter,
      makeModel: (state: Parameters<typeof counter.makeModel>[0]) => {
        if (state.count === 1) throw thrown
        return counter.makeModel(state)
      }
    }
    const { exit, errors } = await ending(counterView, fragile)
    expect(errors).toEqual([])
    expect(sites(exit)).toEqual(["render"])
  })

  // The tree it drew last stays on screen: its handlers still call the bridge's dispatch, which asks for a draw.
  test("by the view, stops the bridge, which draws nothing more when a button on screen is clicked", async () => {
    const drawnWith: Array<number> = []
    await ending((model, dispatch) => {
      drawnWith.push(model.count)
      if (model.count === 1) throw new Error("A view that cannot draw")
      return counterView(model, dispatch)
    })
    button("+").click()
    await drawn()
    expect(drawnWith).toEqual([0, 1])
  })

  // The run was interrupted between the click and its draw: its cause holds no defect, and cannot take one.
  test("by the view once the run has ended, is thrown out of the microtask, as an error of the page", async () => {
    const thrown = new Error("A view that cannot draw")
    document.body.innerHTML = "<div id=\"app\"></div>"
    const { app, run } = start(counter)
    drawing(drawInto(element("#app"), {
      app,
      view: (model, dispatch) => {
        if (model.count === 1) throw thrown
        return counterView(model, dispatch)
      }
    }))
    const fiber = forked(run)
    settle()
    const errors = reported()
    try {
      button("+").click()
      const ended = Effect.runPromise(Fiber.interrupt(fiber))
      settle()
      await ended
      await drawn()
    } finally {
      errors.done()
    }
    const exit = fiber.pollUnsafe()
    expect(exit !== undefined && Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)).toBe(true)
    expect(errors.errors).toHaveLength(1)
    expect(errors.errors[0]).toBeInstanceOf(ProgramDefect)
    expect(errors.errors[0]).toMatchObject({ where: "render", cause: thrown })
  })
})

describe("what the first draw throws", () => {
  // Drawn by the call that starts the bridge, which nothing of the run calls: the run dies of it all the same.
  test("by the view, ends the run, in render, and drawInto throws nothing", () => {
    document.body.innerHTML = "<div id=\"app\"></div>"
    const { app, run } = start(counter)
    const draw = () =>
      drawInto(element("#app"), {
        app,
        view: () => {
          throw new Error("A view that cannot draw")
        }
      })
    expect(draw).not.toThrow()
    const fiber = forked(run)
    settle()
    expect(sites(fiber.pollUnsafe())).toEqual(["render"])
  })

  // The run records the defect where the first model was read, and `die` is given that very one.
  test("by makeModel, ends the run with one defect, in render, and drawInto throws nothing", () => {
    document.body.innerHTML = "<div id=\"app\"></div>"
    const thrown = new Error("A first model that cannot be made")
    const { app, run } = start({
      ...counter,
      makeModel: () => {
        throw thrown
      }
    })
    const draw = () => drawInto(element("#app"), { app, view: counterView })
    expect(draw).not.toThrow()
    const fiber = forked(run)
    settle()
    const exit = fiber.pollUnsafe()
    expect(sites(exit)).toEqual(["render"])
    expect(exit !== undefined && Exit.isFailure(exit) && Cause.squash(exit.cause)).toMatchObject({ cause: thrown })
  })

  // `model()` of a program whose `init` threw throws that very defect, and the first draw gives what it threw to `die`.
  // Found by the review of the bridges before 0.8.0: `die` takes only a model's defect as it is, so the run dies of the
  // defect of `init` and of a second one, in render, wrapping it.
  test("by an init that threw, ends the run with the one defect of init", () => {
    document.body.innerHTML = "<div id=\"app\"></div>"
    const thrown = new Error("An init that cannot start")
    const failing = program<
      { state: Readonly<{ count: number }>; model: CounterModel; message: CounterMessage; flags: number }
    >().make({
      init: () => {
        throw thrown
      },
      update: counter.update,
      makeModel: counter.makeModel
    })
    const { app, run } = start(failing, { flags: 0 })
    drawing(drawInto(element("#app"), { app, view: counterView }))
    const fiber = forked(run)
    settle()
    expect(sites(fiber.pollUnsafe())).toEqual(["init"])
  })
})

describe("an element the bridge no longer gives its value back to", () => {
  type Shown = Readonly<{ controlled: boolean; text: string }>
  const shown = program<{ state: Shown; message: "Released" | "Removed" }>().make({
    init: { state: { controlled: true, text: "kept" } },
    update: (message: "Released" | "Removed") => (held) =>
      message === "Released" ? { state: { ...held, controlled: false } } : { state: { ...held, text: "" } },
    makeModel: (held) => held
  })

  test("drawn in the same place without a value, keeps what is typed into it through later draws", async () => {
    mount(drawInto, (model: Shown, dispatch: Dispatch<"Released" | "Removed">) =>
      h("main", [
        model.controlled ? h("input", { props: { value: model.text } }) : h("input"),
        h("button", { on: { click: () => dispatch("Released") } }, "Release"),
        h("button", { on: { click: () => dispatch("Removed") } }, "Change"),
        h("output", model.text)
      ]), start(shown))
    settle()
    const input = element<HTMLInputElement>("input")
    button("Release").click()
    await drawn()
    expect(element("input")).toBe(input)
    type(input, "typed")
    button("Change").click()
    await drawn()
    expect(element("output").textContent).toBe("")
    expect(input.value).toBe("typed")
  })

  // The style module keeps an element a patch removes on screen until its `remove` styles are done.
  test("removed, though the style module keeps it on screen as it fades, is left as it is through later draws", async () => {
    mount(drawInto, (model: Shown, dispatch: Dispatch<"Released" | "Removed">) =>
      h("main", [
        ...(model.controlled
          ? [h("input", {
            props: { value: model.text },
            style: { opacity: "1", transition: "opacity 1s", remove: { opacity: "0" } }
          })]
          : []),
        h("button", { on: { click: () => dispatch("Released") } }, "Release"),
        h("button", { on: { click: () => dispatch("Removed") } }, "Change"),
        h("output", model.text)
      ]), start(shown))
    settle()
    const input = element<HTMLInputElement>("input")
    button("Release").click()
    await drawn()
    expect(input.isConnected).toBe(true)
    type(input, "typed")
    button("Change").click()
    await drawn()
    expect(element("output").textContent).toBe("")
    expect(input.value).toBe("typed")
  })
})

// The counter's output is marked while the count is odd, and named by its count while it is above zero.
describe("what the bridge to snabbdom draws of a node", () => {
  const markedView: View<CounterModel, CounterMessage> = (model, dispatch) =>
    h("main", [
      h(
        "output",
        model.count % 2 === 1
          ? { class: { odd: true }, attrs: { "aria-label": "odd" }, dataset: { count: String(model.count) } }
          : model.count > 0
          ? { dataset: { count: String(model.count) } }
          : {},
        String(model.count)
      ),
      h("button", { on: { click: () => dispatch(model.increment) } }, "+")
    ])
  const marks = () => {
    const output = element("output")
    return [output.className, output.getAttribute("aria-label"), (output as HTMLElement).dataset["count"]]
  }

  test("its class, attrs and dataset, and removes those a later vnode leaves out", async () => {
    mount(drawInto, markedView, start(counter))
    settle()
    const drawnMarks = [marks()]
    button("+").click()
    await drawn()
    drawnMarks.push(marks())
    button("+").click()
    await drawn()
    drawnMarks.push(marks())
    expect(drawnMarks).toEqual([["", null, undefined], ["odd", "odd", "1"], ["", null, "2"]])
  })
})

// A browser takes the focus from an element that is moved, which happy-dom may not: `browser.test.ts` checks the focus,
// and these, in happy-dom too, which elements a draw moves.
describe("a draw that lists the siblings of the element that holds the focus anew", () => {
  type Rows = ReadonlyArray<string>
  const rows = program<{ state: Rows; message: Rows }>().make({
    init: { state: ["a", "b", "c", "d"] },
    update: (listed) => () => ({ state: listed }),
    makeModel: (listed) => listed
  })
  const rowsView: View<Rows, Rows> = (model) =>
    h(
      "ul",
      model.map((id) =>
        h("li", { key: id, attrs: { id }, style: { transition: "opacity 1s", remove: { opacity: "0" } } }, [h("input")])
      )
    )
  const listed = () => [...document.querySelectorAll("li")].map(({ id }) => id)
  // Draws `to` with the focus in the row `focused`, and gives the rows that the draw moved.
  const drawnWith = async (app: App<Rows, Rows>, focused: string, to: Rows) => {
    const field = element<HTMLInputElement>(`#${focused} input`)
    field.focus()
    const records: Array<MutationRecord> = []
    const observer = new MutationObserver((given) => void records.push(...given))
    observer.observe(element("ul"), { childList: true })
    app.dispatch(to)
    await drawn()
    const moved = movedOf([...records, ...observer.takeRecords()]).map((node) => (node as Element).id)
    observer.disconnect()
    expect(document.activeElement).toBe(field)
    return moved
  }
  // Every choice of the rows, in every order.
  const ordersOf = (ids: Rows): ReadonlyArray<Rows> => [
    [],
    ...ids.flatMap((id) => ordersOf(ids.filter((each) => each !== id)).map((rest) => [id, ...rest]))
  ]

  test.each(["a", "b", "c", "d"])("does not move it, and moves the others around it: %s", async (focused) => {
    for (const to of ordersOf(["a", "b", "c", "d", "e"]).filter((ids) => ids.includes(focused))) {
      const { app } = mount(drawInto, rowsView, start(rows))
      settle()
      expect(await drawnWith(app, focused, to)).not.toContain(focused)
      expect(listed().filter((id) => to.includes(id))).toEqual([...to])
      await stop()
    }
  })

  test("moves them in a root with no parent too", async () => {
    const root = document.createElement("div")
    const { app, run } = start(rows)
    drawInto(root, { app, view: rowsView })
    forked(run)
    settle()
    app.dispatch(["d", "b", "a", "c"])
    await drawn()
    expect([...root.querySelectorAll("li")].map(({ id }) => id)).toEqual(["d", "b", "a", "c"])
  })

  // With no key, snabbdom takes the first of two fields for the one that was alone, and the focus goes to it.
  test("keeps a field with a key, and its focus, where another field comes above it", async () => {
    const formView: View<Rows, Rows> = (model) =>
      h("form", [
        model.length > 0 ? null : h("label", { key: "company" }, [h("input")]),
        h("label", { key: "email" }, [h("input")]),
        h("button")
      ])
    const { app } = mount(drawInto, formView, start(rows))
    settle()
    const field = element<HTMLInputElement>("input")
    field.focus()
    app.dispatch([])
    await drawn()
    expect([...document.querySelectorAll("input")].indexOf(field)).toBe(1)
    expect(document.activeElement).toBe(field)
  })

  // With no key, snabbdom makes this field anew: it finds one so only from the siblings on one side of it.
  test("keeps a field with a key, and its focus, where the siblings on both sides of it change", async () => {
    const formView: View<Rows, Rows> = (model) =>
      h("form", [
        h(model.length > 0 ? "p.hint" : "p.error"),
        h("input", { key: "name" }),
        h(model.length > 0 ? "button" : "p.locked")
      ])
    const { app } = mount(drawInto, formView, start(rows))
    settle()
    const field = element<HTMLInputElement>("input")
    field.focus()
    app.dispatch([])
    await drawn()
    expect(element("form").children).toHaveLength(3)
    expect(element("p.error").nextElementSibling).toBe(field)
    expect(field.nextElementSibling).toBe(element("p.locked"))
    expect(document.activeElement).toBe(field)
  })

  test("does not move a row that the style module keeps on screen while it fades", async () => {
    const { app } = mount(drawInto, rowsView, start(rows))
    settle()
    await drawnWith(app, "a", ["a", "c", "d"])
    expect(listed()).toEqual(["a", "b", "c", "d"])
    expect((await drawnWith(app, "a", ["c", "d", "a"])).sort()).toEqual(["c", "d"])
    expect(listed()).toEqual(["c", "d", "a", "b"])
  })

  // Each row has a note that fades as it goes. snabbdom takes the note of a row away, moves the row, and goes on to the
  // next: a layout before each fade, once a row has moved, would cost the square of the rows. The style module asks for
  // one in a patch, and the bridge for one more where it has moved the rows around the focus.
  test.each(["nowhere", "r0", "r20", "r39"])(
    "asks for two layouts at most, however many rows it moves and however many fade in them: focus %s",
    async (focused) => {
      const notedView: View<Rows, Rows> = (model) =>
        h(
          "ul",
          model.map((id, at) =>
            h("li", { key: id, attrs: { id } }, [
              h("input"),
              ...(model[0] === "r0"
                ? [h("p", { key: "note", style: { transition: "opacity 1s", remove: { opacity: "0" } } }, String(at))]
                : [])
            ])
          )
        )
      const { app } = mount(drawInto, notedView, start(rows))
      settle()
      const ids = Array.from({ length: 40 }, (_, at) => `r${at}`)
      app.dispatch(ids)
      await drawn()
      if (focused !== "nowhere") element<HTMLInputElement>(`#${focused} input`).focus()
      const layouts = countLayouts()
      app.dispatch([...ids].reverse())
      await drawn()
      expect(layouts()).toBeLessThanOrEqual(2)
      expect(listed()).toEqual([...ids].reverse())
    }
  )
})

// It holds the example's view, not the bridge: it fails once the "−" loses its key, and no mutation of the library
// names it.
describe("the buttons of the timer", () => {
  const quiet = Bell.of({ ring: Effect.void })
  const oneMinute = { ...timer, init: { state: { minutes: 1, phase: Phase.Setting() } } }

  test("only the \"−\" of one minute is disabled, through a start and a reset", async () => {
    mount(drawInto, timerView, start(oneMinute), Effect.provideService(Bell, quiet))
    settle()
    expect(button("−").disabled).toBe(true)
    button("Start").click()
    settle()
    await drawn()
    expect([button("Pause").disabled, button("Reset").disabled]).toEqual([false, false])
    button("Reset").click()
    settle()
    await drawn()
    expect([button("−").disabled, button("+").disabled, button("Start").disabled]).toEqual([true, false, false])
  })
})

// snabbdom patches a count's `<input>` from read-only to editable, and its props module never removes a prop: the lock
// of a sheet being submitted must not outlast the failure that gives the counts back.
describe("the counts of the stocktake", () => {
  const items = [{ id: "bolts", code: "C-BOLT", name: "Bolts", expected: 12 }]
  const unplugged = Scanner.of({ scans: Stream.empty })

  test("are read-only while submitted, and editable again once the submit has failed", async () => {
    // The submit is refused once the test opens the gate, so that the sheet being submitted is drawn first.
    const gate = Deferred.makeUnsafe<void>()
    const refusing = Server.of({
      load: () => Effect.succeed(items),
      submit: () => Effect.andThen(Deferred.await(gate), Effect.fail(new ServerError({ message: "refused" })))
    })
    mount(
      drawInto,
      stocktakeView,
      start(stocktake, { flags: { aisle: "A3" } }),
      (run) => run.pipe(Effect.provideService(Server, refusing), Effect.provideService(Scanner, unplugged))
    )
    settle()
    await drawn()
    type(element<HTMLInputElement>("input.count"), "12")
    await drawn()
    button("Submit count").click()
    await drawn()
    expect(element<HTMLInputElement>("input.count").readOnly).toBe(true)
    Deferred.doneUnsafe(gate, Exit.void)
    settle()
    // The failure is the answer of a command, drawn once the task that applied it is done.
    await drawn()
    expect(element("p.error").textContent).toBe("refused")
    expect(element<HTMLInputElement>("input.count").readOnly).toBe(false)
  })
})

// A view of the program of `examples/list`, each stopwatch drawn by a thunk whose own element is its one button.
// The list is never locked here, so each stopwatch has its controls.
const stopwatchButton = (model: Stopwatch.Model, dispatch: Dispatch<Stopwatch.Message>): VNode => {
  const { watch } = Opt.getOrThrow(model.controls)
  return watch._tag === "Running"
    ? h("button", { on: { click: () => dispatch(watch.stop) } }, "Stop")
    : h("button", { on: { click: () => dispatch(watch.start) } }, "Start")
}

const listView: View<ListModel, ListMessage> = (model, dispatch) =>
  h("main", [
    h("button", { on: { click: () => dispatch(model.add) } }, "Add a stopwatch"),
    h(
      "ul",
      model.stopwatches.map(({ id, model }) =>
        thunk("button", String(id), stopwatchButton, [model, forwardTo(dispatch, "Stopwatch", id)])
      )
    )
  ])

describe("a thunk whose own element has a listener", () => {
  test("drawn, skipped, then drawn again, its element's listener runs the handlers of the view drawn last", async () => {
    const ignored: Array<unknown> = []
    mount(drawInto, listView, start(list, { onIgnored: ({ message }) => void ignored.push(message) }))
    settle()
    button("Add a stopwatch").click()
    await drawn()
    // The first stopwatch's thunk skips its view here: its model and its dispatch are the very same.
    button("Add a stopwatch").click()
    await drawn()
    const [, first] = document.querySelectorAll("button")
    first!.click()
    await drawn()
    first!.click()
    await drawn()
    const texts = [...document.querySelectorAll("button")].map((found) => found.textContent)
    expect({ texts, ignored }).toEqual({ texts: ["Add a stopwatch", "Start", "Start"], ignored: [] })
  })
})

// The nodes that were in the element observed, and that a patch took out and put in again.
const movedOf = (records: ReadonlyArray<MutationRecord>): ReadonlyArray<Node> => {
  const removed = new Set(records.flatMap(({ removedNodes }) => [...removedNodes]))
  return [...new Set(records.flatMap(({ addedNodes }) => [...addedNodes]))].filter((node) => removed.has(node))
}

/**
 * Counts how many times the page is laid out for a script, by the two ways that the bridge and snabbdom's style module
 * ask for it, neither of which reads what it gets, until what this returns is called, which gives the count.
 */
const countLayouts = (): () => number => {
  let layouts = 0
  const rect = Object.getOwnPropertyDescriptor(Element.prototype, "getBoundingClientRect") ?? {}
  const left = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetLeft") ?? {}
  Object.defineProperty(Element.prototype, "getBoundingClientRect", { ...rect, value: () => void (layouts += 1) })
  Object.defineProperty(HTMLElement.prototype, "offsetLeft", { ...left, get: () => void (layouts += 1) })
  return () => {
    Object.defineProperty(Element.prototype, "getBoundingClientRect", rect)
    Object.defineProperty(HTMLElement.prototype, "offsetLeft", left)
    return layouts
  }
}

// The premises of the bridge on snabbdom (`docs/premises.md`), each checked on snabbdom alone: its README describes the
// reuse of keyed elements only, and says that `update` runs as an element is updated, nothing of the vnodes it skips.
describe("snabbdom, as the bridge rests on it", () => {
  test("snabbdom reuses an <input> with no key in the same place", () => {
    document.body.innerHTML = "<div id=\"app\"></div>"
    const patch = init([propsModule])
    let tree = patch(element("#app"), h("main", [h("input", { props: { placeholder: "alone" } })]))
    const drawn = element<HTMLInputElement>("input")
    // Then with the siblings on one side of it as they were, whatever those on the other do.
    const input = (placeholder: string) => h("input", { props: { placeholder } })
    const lists = [
      [input("one comes below"), h("p")],
      [h("p.error"), input("one comes above"), h("p")],
      [h("p.hint"), input("the one above changes"), h("p")],
      [h("p.hint"), input("the one below changes"), h("button")],
      [h("p.hint"), input("the one below goes")]
    ]
    for (const children of lists) {
      tree = patch(tree, h("main", children))
      expect(element("input")).toBe(drawn)
    }
    expect(drawn.placeholder).toBe("the one below goes")
  })

  test("snabbdom calls a module's update hook on every element h draws again, one h is given no data for included", () => {
    document.body.innerHTML = "<div id=\"app\"></div>"
    const updated: Array<unknown> = []
    const patch = init([propsModule, { update: (_, vnode) => void updated.push(vnode.elm) }])
    const first = patch(element("#app"), h("main", [h("input", { props: { placeholder: "first" } })]))
    const drawn = element<HTMLInputElement>("input")
    patch(first, h("main", [h("input")]))
    expect(updated).toContain(drawn)
  })

  test("snabbdom moves an element only by insertBefore of the DOM it is given, only among its siblings, and takes nothing out of it after", async () => {
    const lists = fc.array(fc.option(fc.record({ id: fc.nat(8), keyed: fc.boolean(), nested: fc.nat(2) })), {
      maxLength: 8
    })
    const list = (rows: ReadonlyArray<{ id: number; keyed: boolean; nested: number } | null>) =>
      h(
        "ul",
        rows.map((row, index) =>
          row === null || rows.findIndex((each) => each?.id === row.id) < index
            ? null
            : row.nested === 0
            // With no children at all, which snabbdom takes away by a path of its own.
            ? h("li", row.keyed ? { key: row.id } : {})
            : h(
              "li",
              row.keyed ? { key: row.id } : {},
              Array.from({ length: row.nested }, (_, at) => h("p", String(at)))
            )
        )
      )
    let moves = 0
    let takenFirst = 0
    await fc.assert(fc.property(fc.array(lists, { minLength: 2, maxLength: 4 }), (listings) => {
      document.body.innerHTML = "<div id=\"app\"></div>"
      const asked = new Set<Node>()
      const insertBefore: DOMAPI["insertBefore"] = (parent, node, before) => {
        if (node.parentNode !== null) {
          expect(node.parentNode === parent).toBe(true)
          asked.add(node)
        }
        htmlDomApi.insertBefore(parent, node, before)
      }
      const taken = new Set<Node>()
      const removeChild: DOMAPI["removeChild"] = (parent, child) => {
        expect([...asked].filter((node) => node.contains(child)).length).toBe(0)
        taken.add(parent)
        htmlDomApi.removeChild(parent, child)
      }
      const patch = init([], { ...htmlDomApi, insertBefore, removeChild })
      const observer = new MutationObserver(() => {})
      let drawn: VNode | Element = element("#app")
      for (const rows of listings) {
        drawn = patch(drawn, list(rows))
        const moved = movedOf(observer.takeRecords())
        expect(moved.filter((node) => !asked.has(node)).length).toBe(0)
        moves += moved.length
        takenFirst += moved.filter((node) => taken.has(node)).length
        asked.clear()
        taken.clear()
        observer.observe(document.body, { childList: true, subtree: true })
      }
      observer.disconnect()
    }))
    expect(moves).toBeGreaterThan(0)
    expect(takenFirst).toBeGreaterThan(0)
  })
})
