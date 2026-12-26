// The bridges in a real browser, Chromium, Firefox and WebKit, and nowhere else: what happy-dom cannot show. A browser
// takes the focus from an element disabled as the screen refreshes, which happy-dom never does; an IME composes a text
// in the element before it is sent; and an event that the program's own code dispatches before a new state is
// drawn runs the handler of the view drawn before it (the guide's "Bridges", "What is left out"); and so do a
// handler that awaits, and a limit that the element keeps by itself, which the browser applies to what a user types,
// with keys that Playwright sends as a user's. Run by
// `bun run test:browsers` (`tools/browser/vitest.config.ts`), never by `bun run test`, which leaves it out. The rest of
// the bridges' tests run there too, those of `snabbdom.test.ts` and `react.test.ts`, unchanged.
import {
  type App,
  type MessageOf,
  program as programOf,
  reject,
  start,
  type Started,
  type ViewModelOf
} from "@fgaudo/effect-tea"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as fc from "fast-check"
import { createElement, type ReactNode, useState } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"
import { h, type VNode } from "snabbdom"
import { afterEach, describe, expect, test, vi } from "vitest"
import { cdp, server, userEvent } from "vitest/browser"
import { counter } from "../examples/counter/counter.ts"
import { form } from "../examples/form/form.ts"
import { Storage } from "../examples/form/storage.ts"
import { view as formWithReact } from "../examples/form/view-react.tsx"
import { view as formWithSnabbdom } from "../examples/form/view-snabbdom.ts"
import { view as volumeWithReact } from "../examples/volume/view.tsx"
import { volume } from "../examples/volume/volume.ts"
import {
  button,
  type DrawInto,
  element,
  lock,
  mount,
  note,
  panel,
  row,
  sealed,
  settle,
  stop,
  type,
  type View
} from "./bridge.test_suite.ts"
import { Draw } from "./react.ts"
import { drawInto as drawWithSnabbdom } from "./snabbdom.ts"

afterEach(stop)

/** What a bridge gives these tests: how it draws a program started, and the views of their programs. */
type Bridge<Node> = Readonly<{
  drawInto: DrawInto<Node>
  form: View<Node, ViewModelOf<typeof form>, MessageOf<typeof form>>
  /** The note's controlled `<input>`, whose `maxLength` is `limit` when it is given. */
  note: (limit?: number) => View<Node, ViewModelOf<typeof note>, MessageOf<typeof note>>
  /** The counter's count, and a button whose handler increments twice, awaits `resumed`, then increments again. */
  counter: (resumed: Promise<void>) => View<Node, ViewModelOf<typeof counter>, MessageOf<typeof counter>>
  /** The same button in both states, with a handler only while open. */
  lock: View<Node, ViewModelOf<typeof lock>, MessageOf<typeof lock>>
}>

// A handler that sends twice, awaits, and sends once more.
const awaiting = async (resumed: Promise<void>, send: () => void) => {
  send()
  send()
  await resumed
  send()
}

const snabbdom: Bridge<VNode> = {
  drawInto: drawWithSnabbdom,
  form: formWithSnabbdom,
  note: (limit) => (viewModel, dispatch) =>
    h("main", [
      h("input", {
        props: limit === undefined ? { value: viewModel.note } : { value: viewModel.note, maxLength: limit },
        on: {
          input: (event: Event) => dispatch({ ...viewModel.typed, value: (event.target as HTMLInputElement).value })
        }
      })
    ]),
  counter: (resumed) => (viewModel, dispatch) =>
    h("main", [
      h("output", String(viewModel.count)),
      h("button", { on: { click: () => awaiting(resumed, () => dispatch(viewModel.increment)) } }, "Add")
    ]),
  lock: (viewModel, dispatch) =>
    h("main", [
      viewModel._tag === "Open"
        ? h("button", { on: { click: () => dispatch(viewModel.lock) } }, "Lock")
        : h("button", "Lock")
    ])
}

// `Draw` in a React root of its own, which the bridge's stop unmounts.
const drawWithReact: DrawInto<ReactNode> = <ViewModel, Message>(
  root: HTMLElement,
  { app, view }: { readonly app: App<ViewModel, Message>; readonly view: View<ReactNode, ViewModel, Message> }
) => {
  const reactRoot = createRoot(root)
  flushSync(() => reactRoot.render(createElement(Draw<ViewModel, Message>, { app, view })))
  return () => reactRoot.unmount()
}

const react: Bridge<ReactNode> = {
  drawInto: drawWithReact,
  form: formWithReact,
  note: (limit) => (viewModel, dispatch) =>
    createElement(
      "main",
      null,
      createElement("input", {
        value: viewModel.note,
        maxLength: limit,
        onChange: (event: { target: { value: string } }) => dispatch({ ...viewModel.typed, value: event.target.value })
      })
    ),
  counter: (resumed) => (viewModel, dispatch) =>
    createElement(
      "main",
      null,
      createElement("output", null, String(viewModel.count)),
      createElement("button", {
        type: "button",
        onClick: () => awaiting(resumed, () => dispatch(viewModel.increment))
      }, "Add")
    ),
  lock: (viewModel, dispatch) =>
    createElement(
      "main",
      null,
      createElement(
        "button",
        viewModel._tag === "Open" ? { type: "button", onClick: () => dispatch(viewModel.lock) } : { type: "button" },
        "Lock"
      )
    )
}

// Each bridge draws a new state in a microtask: once a task has run, all it drew is on the page.
const task = () => new Promise<void>((resolve) => setTimeout(resolve))

// A screen refresh, the browser's own: what the browser does to the focus as it refreshes, it has done once this
// resolves.
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

const browserTests = <Node>(name: string, bridge: Bridge<Node>) =>
  describe(name, () => {
    test("a name saved over several screen refreshes is emptied in the input on screen, which keeps the focus throughout", async () => {
      const saved = Deferred.makeUnsafe<void>()
      mount(
        bridge.drawInto,
        bridge.form,
        start(form),
        Effect.provideService(Storage, Storage.of({ save: () => Deferred.await(saved) }))
      )
      settle()
      await task()
      const input = element<HTMLInputElement>("input")
      input.focus()
      const left: Array<string> = []
      input.addEventListener("blur", () => left.push("blur"))
      type(input, "Ada")
      await task()
      button("Save").click()
      settle()
      await frame()
      await frame()
      expect([input.readOnly, document.activeElement]).toEqual([true, input])
      Effect.runSync(Deferred.succeed(saved, undefined))
      settle()
      await task()
      await frame()
      expect(element("input")).toBe(input)
      expect([input.value, input.readOnly, document.activeElement, left]).toEqual(["", false, input, []])
      expect(element("li").textContent).toBe("Ada")
    })

    // An IME is driven only in Chromium, through its protocol (`Input.imeSetComposition`): Playwright drives none in
    // Firefox or WebKit.
    test.runIf(server.browser === "chromium")(
      "a text composed by an IME is stored as it is composed, a value the program puts there ends the composition, and what the IME commits is stored",
      async () => {
        const { app } = mount(bridge.drawInto, bridge.note(), start(note))
        settle()
        await task()
        const input = element<HTMLInputElement>("input")
        input.focus()
        // Vitest types the session as an empty interface, for a provider to fill.
        const ime = cdp() as { send: (method: string, params: object) => Promise<unknown> }
        const shown = () => [app.viewModel().note, input.value]
        await ime.send("Input.imeSetComposition", { text: "か", selectionStart: 1, selectionEnd: 1 })
        await task()
        expect(shown()).toEqual(["か", "か"])
        await ime.send("Input.imeSetComposition", { text: "かな", selectionStart: 2, selectionEnd: 2 })
        await task()
        expect(shown()).toEqual(["かな", "かな"])
        const started: Array<string> = []
        input.addEventListener("compositionstart", () => started.push("again"))
        app.dispatch("Cleared")
        await task()
        expect(shown()).toEqual(["", ""])
        // The IME composes its whole text again, in a composition of its own.
        await ime.send("Input.imeSetComposition", { text: "かなに", selectionStart: 3, selectionEnd: 3 })
        await task()
        expect(shown()).toEqual(["かなに", "かなに"])
        expect(started).toEqual(["again"])
        await ime.send("Input.insertText", { text: "仮名に" })
        await task()
        expect(shown()).toEqual(["仮名に", "仮名に"])
        expect(document.activeElement).toBe(input)
      }
    )

    test("what a handler sends before its first await is drawn while it waits, and what it sends after is drawn apart", async () => {
      const resumed = Promise.withResolvers<void>()
      mount(bridge.drawInto, bridge.counter(resumed.promise), start(counter))
      settle()
      await task()
      button("Add").click()
      await task()
      expect(element("output").textContent).toBe("2")
      resumed.resolve()
      await task()
      expect(element("output").textContent).toBe("3")
    })

    test("what a listener that the browser calls sends twice is drawn once", async () => {
      const { views } = mount(bridge.drawInto, bridge.counter(new Promise<void>(() => {})), start(counter))
      settle()
      await task()
      const before = views()
      await userEvent.click(button("Add"))
      await task()
      expect([views() - before, element("output").textContent]).toEqual([1, "2"])
    })

    // An alarm of the browser's: a limit the element keeps leaves out of what it holds the keys past it, so its handler
    // sends what it holds ("Bridges", "What both do", a controlled element), and no value changed by the
    // element itself is left to show ("What is left out"). It is the killer of no mutation.
    test("a limit that the element keeps by itself, maxlength, keeps what a user types, and the element reports what it holds", async () => {
      const { app } = mount(bridge.drawInto, bridge.note(3), start(note))
      settle()
      await task()
      const input = element<HTMLInputElement>("input")
      await userEvent.type(input, "abcd")
      await task()
      expect([app.viewModel().note, input.value]).toEqual(["abc", "abc"])
    })

    // An alarm of what the guide leaves unspecified ("Bridges", "What is left out", an event that the
    // program's own code dispatches before a new state is drawn). It is the killer of no mutation.
    test("a click that the program's own code makes in the task of a new state, before its draw, runs the handler of the view drawn before", async () => {
      const ignored: Array<MessageOf<typeof lock>> = []
      const { app } = mount(
        bridge.drawInto,
        bridge.lock,
        start(lock, { onIgnored: ({ message }) => void ignored.push(message) })
      )
      settle()
      await task()
      app.dispatch("Locked")
      button("Lock").click()
      expect(ignored).toEqual(["Locked"])
      await task()
      button("Lock").click()
      expect(ignored).toEqual(["Locked"])
    })
  })

browserTests("snabbdom", snabbdom)

browserTests("React", react)

// An alarm of what the guide leaves unspecified ("Bridges", "What is left out", an event that the program's
// own code dispatches before a new state is drawn): what each bridge does then. It is the killer of no mutation.
describe("an input event that the program's own code dispatches in the task of a new state, before its draw", () => {
  const typeThenClear = async <Node>(bridge: Bridge<Node>) => {
    const { app } = mount(bridge.drawInto, bridge.note(), start(note))
    settle()
    await task()
    const input = element<HTMLInputElement>("input")
    input.focus()
    type(input, "hello")
    await task()
    app.dispatch("Cleared")
    input.dispatchEvent(new Event("input", { bubbles: true }))
    const stored = app.viewModel().note
    await task()
    return [stored, input.value]
  }

  test("with snabbdom, stores what the element held over what the program put there", async () => {
    expect(await typeThenClear(snabbdom)).toEqual(["hello", "hello"])
  })

  // React tells a new value from the one it saw last, and sends no `onChange` for an event that brings none.
  test("with React, sends nothing when the element holds the value React saw last, and the program's value is drawn", async () => {
    expect(await typeThenClear(react)).toEqual(["", ""])
  })
})

// What a browser alone does between two listeners of one event, and between two events of one act of the user: it runs
// the microtasks, and so a draw of either bridge. A click on a checkbox toggles it, is heard by its row, and only then
// is reported by the `change` of the checkbox; a click on a label is one click more, on its checkbox; the space key
// clicks the checkbox that has the focus; and a select sends `input`, which its form hears, before its `change`.
type RowViews<Node> = Readonly<{
  drawInto: DrawInto<Node>
  /** A row that a click chooses, and in it a checkbox, in a label where `labelled`. */
  box: (labelled: boolean) => View<Node, ViewModelOf<typeof row>, MessageOf<typeof row>>
  /** A row that a click chooses, and in it the radios of the sizes. */
  radios: View<Node, ViewModelOf<typeof row>, MessageOf<typeof row>>
  /** A form whose `input` chooses the row, and in it a select of the drinks; and whether the renderer keeps what the
   * user chooses until the select reports it. */
  select: Readonly<{ view: View<Node, ViewModelOf<typeof row>, MessageOf<typeof row>>; keeps: () => boolean }>
  /** A panel that a click on its button opens, and a click anywhere on the page then closes. */
  panel: View<Node, ViewModelOf<typeof panel>, MessageOf<typeof panel>>
  /** A panel drawn open, that a click on its button closes, as a click anywhere on the page does. */
  closing: View<Node, ViewModelOf<typeof panel>, MessageOf<typeof panel>>
  toggling: View<Node, ViewModelOf<typeof panel>, MessageOf<typeof panel>>
}>

const sizes = ["small", "large"]
const drinks = ["tea", "coffee", "water"]

const snabbdomRows: RowViews<VNode> = {
  drawInto: drawWithSnabbdom,
  box: (labelled) => (viewModel, dispatch) => {
    const box = h("input", {
      props: { type: "checkbox", checked: viewModel.done },
      on: {
        change: (event) => dispatch({ ...viewModel.doneChecked, value: (event.target as HTMLInputElement).checked })
      }
    })
    return h("ul", [
      h("li", { class: { chosen: viewModel.chosen }, on: { click: () => dispatch(viewModel.choose) } }, [
        labelled ? h("label", [box, "Done"]) : box
      ])
    ])
  },
  radios: (viewModel, dispatch) =>
    h("ul", [
      h(
        "li",
        { class: { chosen: viewModel.chosen }, on: { click: () => dispatch(viewModel.choose) } },
        sizes.map((size) =>
          h("input", {
            props: { type: "radio", name: "size", value: size, checked: viewModel.size === size },
            on: {
              change: (event) => dispatch({ ...viewModel.sizeChosen, value: (event.target as HTMLInputElement).value })
            }
          })
        )
      )
    ]),
  select: {
    view: (viewModel, dispatch) =>
      h("form", { on: { input: () => dispatch(viewModel.choose) } }, [
        h("select", {
          props: { value: viewModel.drink },
          on: {
            change: (event) => dispatch({ ...viewModel.drinkChosen, value: (event.target as HTMLSelectElement).value })
          }
        }, drinks.map((drink) => h("option", { props: { value: drink } }, drink)))
      ]),
    keeps: () => true
  },
  panel: (viewModel, dispatch) =>
    viewModel._tag === "Open"
      ? h("main", { on: { click: () => dispatch(viewModel.dismiss) } }, [h("p", "The panel")])
      : h("main", [h("button", { on: { click: () => dispatch(viewModel.open) } }, "Open")]),
  closing: (viewModel, dispatch) =>
    viewModel._tag === "Open"
      ? h("main", { on: { click: () => dispatch(viewModel.dismiss) } }, [
        h("button", { on: { click: () => dispatch(viewModel.dismiss) } }, "Close")
      ])
      : h("main", [h("p", "Closed")]),
  toggling: (viewModel, dispatch) => {
    const click = () => dispatch(viewModel._tag === "Open" ? viewModel.dismiss : viewModel.open)
    return h("main", { on: { click } }, [h("button", { on: { click } }, viewModel._tag)])
  }
}

const reactRows: RowViews<ReactNode> = {
  drawInto: drawWithReact,
  box: (labelled) => (viewModel, dispatch) => {
    const box = createElement("input", {
      type: "checkbox",
      checked: viewModel.done,
      onChange: (event: { target: { checked: boolean } }) =>
        dispatch({ ...viewModel.doneChecked, value: event.target.checked })
    })
    return createElement(
      "ul",
      null,
      createElement(
        "li",
        { className: viewModel.chosen ? "chosen" : "", onClick: () => dispatch(viewModel.choose) },
        labelled ? createElement("label", null, box, "Done") : box
      )
    )
  },
  radios: (viewModel, dispatch) =>
    createElement(
      "ul",
      null,
      createElement(
        "li",
        { className: viewModel.chosen ? "chosen" : "", onClick: () => dispatch(viewModel.choose) },
        sizes.map((size) =>
          createElement("input", {
            key: size,
            type: "radio",
            name: "size",
            value: size,
            checked: viewModel.size === size,
            onChange: (event: { target: { value: string } }) =>
              dispatch({ ...viewModel.sizeChosen, value: event.target.value })
          })
        )
      )
    ),
  select: {
    view: (viewModel, dispatch) =>
      createElement(
        "form",
        { onInput: () => dispatch(viewModel.choose) },
        createElement(
          "select",
          {
            value: viewModel.drink,
            onChange: (event: { target: { value: string } }) =>
              dispatch({ ...viewModel.drinkChosen, value: event.target.value })
          },
          drinks.map((drink) => createElement("option", { key: drink, value: drink }, drink))
        )
      ),
    keeps: () => server.browser === "firefox"
  },
  panel: (viewModel, dispatch) =>
    viewModel._tag === "Open"
      ? createElement("main", { onClick: () => dispatch(viewModel.dismiss) }, createElement("p", null, "The panel"))
      : createElement(
        "main",
        null,
        createElement("button", { type: "button", onClick: () => dispatch(viewModel.open) }, "Open")
      ),
  closing: (viewModel, dispatch) =>
    viewModel._tag === "Open"
      ? createElement(
        "main",
        { onClick: () => dispatch(viewModel.dismiss) },
        createElement("button", { type: "button", onClick: () => dispatch(viewModel.dismiss) }, "Close")
      )
      : createElement("main", null, createElement("p", null, "Closed")),
  toggling: (viewModel, dispatch) => {
    const onClick = () => dispatch(viewModel._tag === "Open" ? viewModel.dismiss : viewModel.open)
    return createElement("main", { onClick }, createElement("button", { type: "button", onClick }, viewModel._tag))
  }
}

const rowTests = <Node>(name: string, views: RowViews<Node>) =>
  describe(`${name}, in the middle of an act of the user`, () => {
    // What the program applied, and what it rejected, in the order it was sent.
    const drawnRow = <ViewModel, Message>(
      view: View<Node, ViewModel, Message>,
      started: (heard: Array<unknown>) => Started<ViewModel, Message>
    ) => {
      const heard: Array<unknown> = []
      const { app } = mount(views.drawInto, view, started(heard))
      settle()
      return { app, heard }
    }
    const startedRow = (heard: Array<unknown>) =>
      start(row, {
        onApplied: ({ message }) => void heard.push(message),
        onIgnored: ({ message }) => void heard.push({ rejected: message })
      })
    const startedPanel = (from: typeof panel) => (heard: Array<unknown>) =>
      start(from, {
        onApplied: ({ message }) => void heard.push(message),
        onIgnored: ({ message }) => void heard.push({ rejected: message })
      })

    test("a checkbox in a row that a click chooses stores what the user checks, and then unchecks", async () => {
      const { app, heard } = drawnRow(views.box(false), startedRow)
      await task()
      const box = element<HTMLInputElement>("input")
      await userEvent.click(box)
      await task()
      const first = [app.viewModel().done, box.checked]
      await userEvent.click(box)
      await task()
      expect({ heard, first, second: [app.viewModel().done, box.checked] }).toEqual({
        heard: [
          { _tag: "Chosen" },
          { _tag: "DoneChecked", value: true },
          { rejected: { _tag: "Chosen" } },
          { _tag: "DoneChecked", value: false }
        ],
        first: [true, true],
        second: [false, false]
      })
    })

    test("a checkbox in such a row is checked by a click on its label, which the row hears twice", async () => {
      const { app, heard } = drawnRow(views.box(true), startedRow)
      await task()
      await userEvent.click(element("label"), { position: { x: 40, y: 5 } })
      await task()
      expect({ heard, shown: [app.viewModel().done, element<HTMLInputElement>("input").checked] }).toEqual({
        heard: [{ _tag: "Chosen" }, { rejected: { _tag: "Chosen" } }, { _tag: "DoneChecked", value: true }],
        shown: [true, true]
      })
    })

    test("a checkbox in such a row is checked by the space key", async () => {
      const { app, heard } = drawnRow(views.box(false), startedRow)
      await task()
      const box = element<HTMLInputElement>("input")
      box.focus()
      await userEvent.keyboard(" ")
      await task()
      expect({ heard, shown: [app.viewModel().done, box.checked] }).toEqual({
        heard: [{ _tag: "Chosen" }, { _tag: "DoneChecked", value: true }],
        shown: [true, true]
      })
    })

    test("a radio in such a row is checked by a click, and the one checked before is not", async () => {
      const { app, heard } = drawnRow(views.radios, startedRow)
      await task()
      const [small, large] = [...document.querySelectorAll<HTMLInputElement>("input")]
      await userEvent.click(large!)
      await task()
      expect({ heard, shown: [app.viewModel().size, small!.checked, large!.checked] }).toEqual({
        heard: [{ _tag: "Chosen" }, { _tag: "SizeChosen", value: "large" }],
        shown: ["large", false, true]
      })
    })

    test.each([false, true])(
      "a checkbox that the program rejects, in such a row, shows the view model again (in a label: %s)",
      async (labelled) => {
        const { app, heard } = drawnRow(
          views.box(labelled),
          (rejected) => start(sealed, { onIgnored: ({ message }) => void rejected.push(message) })
        )
        await task()
        const box = element<HTMLInputElement>("input")
        await userEvent.click(labelled ? element("label") : box, labelled ? { position: { x: 40, y: 5 } } : {})
        await task()
        expect({ heard: heard.at(-1), shown: [app.viewModel().done, box.checked] }).toEqual({
          heard: { _tag: "DoneChecked", value: true },
          shown: [false, false]
        })
      }
    )

    // React gives a select the value it was drawn with as it draws the state that the form's handler made, between the
    // `input` of the select and its `change`, in Chromium and in WebKit: `onChange` then sends that value. React does
    // so alone, with no program of the library ("Bridges", "What is left out"): it is the killer of no
    // mutation.
    test(`a select in a form that hears its input ${views.select.keeps() ? "stores" : "loses"} what the user chooses with a key`, async () => {
      const { app, heard } = drawnRow(views.select.view, startedRow)
      await task()
      const select = element<HTMLSelectElement>("select")
      select.focus()
      await userEvent.keyboard("{ArrowDown}")
      await task()
      const chosen = views.select.keeps() ? "coffee" : "tea"
      expect({ heard, shown: [app.viewModel().drink, select.value] }).toEqual({
        heard: [{ _tag: "Chosen" }, { _tag: "DrinkChosen", value: chosen }],
        shown: [chosen, chosen]
      })
    })

    // The draw after the button's listener gives the page its listener: the DOM reads the listeners of an element as
    // the event reaches it.
    test("a click that opens a panel, which a click on the page closes, does not close it again", async () => {
      const { heard } = drawnRow(views.panel, startedPanel(panel))
      await task()
      await userEvent.click(button("Open"))
      await task()
      expect(heard).toEqual(["OpenClicked"])
    })

    test("a click that closes a panel is heard by the page too, whose handler that draw takes away", async () => {
      const { heard } = drawnRow(views.closing, startedPanel({ ...panel, init: { state: "Open" } }))
      await task()
      await userEvent.click(button("Close"))
      await task()
      expect([heard, element("p").textContent]).toEqual([["Dismissed", { rejected: "Dismissed" }], "Closed"])
    })

    test("a click that closes a panel is heard by the page's handler of before, which that draw replaces", async () => {
      const { heard } = drawnRow(views.toggling, startedPanel({ ...panel, init: { state: "Open" } }))
      await task()
      await userEvent.click(button("Open"))
      await task()
      expect([heard, element("button").textContent]).toEqual([["Dismissed", { rejected: "Dismissed" }], "Closed"])
    })
  })

rowTests("snabbdom", snabbdomRows)

rowTests("React", reactRows)

// The media's slider, with snabbdom, as the view of the example draws it with React.
const volumeWithSnabbdom: View<VNode, ViewModelOf<typeof volume>, MessageOf<typeof volume>> = (
  { media: { hears, level } },
  dispatch
) =>
  h("main", [
    h("div.track.media", {
      on: {
        mousedown: (event: MouseEvent) => event.preventDefault(),
        ...(hears._tag === "Press"
          ? {
            pointerdown: ({ clientX, currentTarget, pointerId }: PointerEvent) => {
              const element = currentTarget as Element
              element.setPointerCapture(pointerId)
              const { left, width } = element.getBoundingClientRect()
              dispatch({ ...hears.press, pointerId, clientX, left, width })
            }
          }
          : hears._tag === "Drag"
          ? {
            pointermove: ({ buttons, clientX, pointerId }: PointerEvent) =>
              dispatch({ ...hears.move, pointerId, clientX, buttons }),
            pointerup: ({ clientX, pointerId }: PointerEvent) => dispatch({ ...hears.release, pointerId, clientX }),
            lostpointercapture: ({ pointerId }: PointerEvent) => dispatch({ ...hears.end, pointerId })
          }
          : {})
      }
    }),
    h("output.media", String(level))
  ])

const dragTests = <Node>(
  name: string,
  { drawInto }: Bridge<Node>,
  view: View<Node, ViewModelOf<typeof volume>, MessageOf<typeof volume>>
) =>
  // The bridge draws the handlers of the drag before the browser sends the first move, and the track, which has
  // captured the mouse, hears it off the track too: the slider is where the mouse is as the page hears the release,
  // before the track does. The second drag shows that the first one selected no text: here WebKit would take its press
  // for a drag of that text. The end of each drag is awaited, since Playwright may say that it has made one before the
  // page hears of it.
  test(`${name}: a slider follows the mouse that pressed it, and stays where it is let go of, off the slider too`, async ({ onTestFinished }) => {
    let ended = () => {}
    const { app } = mount(
      drawInto,
      view,
      start(volume, {
        onApplied: ({ after, before }) => {
          if (before.drag._tag === "Dragging" && after.drag._tag === "Idle") ended()
        }
      })
    )
    settle()
    await task()
    const track = element<HTMLElement>(".track.media")
    const aside = element<HTMLElement>("#aside")
    for (const each of [track, aside]) Object.assign(each.style, { width: "200px", height: "40px" })
    const levels: Array<number> = []
    const level = () => void levels.push(app.viewModel().media.level)
    const heard = new AbortController()
    onTestFinished(() => heard.abort())
    document.addEventListener("pointerdown", level, { signal: heard.signal })
    document.addEventListener("pointerup", level, { capture: true, signal: heard.signal })
    for (const [from, to] of [[40, 150], [20, 60]] as const) {
      levels.length = 0
      const end = new Promise<void>((resolve) => {
        ended = resolve
      })
      await userEvent.dragAndDrop(track, aside, {
        sourcePosition: { x: from, y: 20 },
        targetPosition: { x: to, y: 30 }
      })
      await end
      expect([...levels, app.viewModel().media.level, app.viewModel().media.hears._tag])
        .toEqual([from / 2, to / 2, to / 2, "Press"])
    }
  })

dragTests("snabbdom", snabbdom, volumeWithSnabbdom)

dragTests("React", react, volumeWithReact)

// React alone, with no program of the library: what "Bridges" leaves out of a select ("What is left out"),
// and the roadmap keeps for a report to React. It is the killer of no mutation.
test(`React by itself ${server.browser === "firefox" ? "keeps" : "loses"} what the user chooses in a select whose form hears its input`, async () => {
  document.body.innerHTML = "<div id=\"app\"></div>"
  const sent: Array<string> = []
  const Form = () => {
    const [touched, setTouched] = useState(0)
    const [drink, setDrink] = useState("tea")
    return createElement(
      "form",
      { onInput: () => setTouched(touched + 1) },
      createElement("select", {
        value: drink,
        onChange: (event: { target: { value: string } }) => {
          sent.push(event.target.value)
          setDrink(event.target.value)
        }
      }, drinks.map((each) => createElement("option", { key: each, value: each }, each)))
    )
  }
  const reactRoot = createRoot(element("#app"))
  flushSync(() => reactRoot.render(createElement(Form)))
  const select = element<HTMLSelectElement>("select")
  select.focus()
  await userEvent.keyboard("{ArrowDown}")
  await task()
  const seen = [sent, select.value]
  reactRoot.unmount()
  const chosen = server.browser === "firefox" ? "coffee" : "tea"
  expect(seen).toEqual([[chosen], chosen])
})

// Each control in a row that hears one of the events of the act that changes it, with what the control reports
// stored or rejected: what the rule of fixes asks for the moment between two listeners of an event
// (`docs/invariants.md`, "Who may act, and when"). A browser orders the events of an act, sends one inside another or
// after it, and none for a control that a listener set back: each differs from one browser to another.
type RowViewModel = ViewModelOf<typeof row>
type Control = Readonly<{
  name: string
  /** The tag of the message that reports it. */
  reports: MessageOf<typeof row>["_tag"]
  draw: (viewModel: RowViewModel, dispatch: (message: MessageOf<typeof row>) => void) => ReadonlyArray<VNode>
  /** The user's act, and the events of it that the row may hear. */
  act: () => Promise<void>
  heardBy: ReadonlyArray<string>
  /** What the control shows, and what the view model holds for it. */
  shown: () => unknown
  held: (viewModel: Readonly<Record<string, unknown>>) => unknown
}>

const inputs = () => [...document.querySelectorAll<HTMLInputElement>("input")]
const keyed = (key: string) => async () => {
  element<HTMLElement>("input, select").focus()
  await userEvent.keyboard(key)
}
const pressed = ["mousedown", "mouseup", "click"]

const controlsInARow: ReadonlyArray<Control> = [
  {
    name: "a checkbox that a click checks",
    reports: "DoneChecked",
    draw: (viewModel, dispatch) => [
      h("input", {
        props: { type: "checkbox", checked: viewModel.done },
        on: {
          change: (event) => dispatch({ ...viewModel.doneChecked, value: (event.target as HTMLInputElement).checked })
        }
      })
    ],
    act: () => userEvent.click(element("input")),
    heardBy: pressed,
    shown: () => element<HTMLInputElement>("input").checked,
    held: (viewModel) => viewModel["done"]
  },
  {
    name: "a checkbox whose own click sends too, that a click checks",
    reports: "DoneChecked",
    draw: (viewModel, dispatch) => [
      h("input", {
        props: { type: "checkbox", checked: viewModel.done },
        on: {
          click: () => dispatch(viewModel.choose),
          change: (event) => dispatch({ ...viewModel.doneChecked, value: (event.target as HTMLInputElement).checked })
        }
      })
    ],
    act: () => userEvent.click(element("input")),
    heardBy: pressed,
    shown: () => element<HTMLInputElement>("input").checked,
    held: (viewModel) => viewModel["done"]
  },
  {
    name: "a checkbox that the space key checks",
    reports: "DoneChecked",
    draw: (viewModel, dispatch) => [
      h("input", {
        props: { type: "checkbox", checked: viewModel.done },
        on: {
          change: (event) => dispatch({ ...viewModel.doneChecked, value: (event.target as HTMLInputElement).checked })
        }
      })
    ],
    act: keyed(" "),
    heardBy: ["keydown", "keyup", "click"],
    shown: () => element<HTMLInputElement>("input").checked,
    held: (viewModel) => viewModel["done"]
  },
  {
    name: "a radio that a click checks",
    reports: "SizeChosen",
    draw: (viewModel, dispatch) =>
      sizes.map((size) =>
        h("input", {
          props: { type: "radio", name: "size", value: size, checked: viewModel.size === size },
          on: {
            change: (event) => dispatch({ ...viewModel.sizeChosen, value: (event.target as HTMLInputElement).value })
          }
        })
      ),
    act: () => userEvent.click(inputs()[1]!),
    heardBy: pressed,
    shown: () => inputs().find((input) => input.checked)?.value,
    held: (viewModel) => viewModel["size"]
  },
  {
    name: "a range that a click moves",
    reports: "LevelMoved",
    draw: (viewModel, dispatch) => [
      h("input", {
        props: { type: "range", value: viewModel.level },
        on: { input: (event) => dispatch({ ...viewModel.levelMoved, value: (event.target as HTMLInputElement).value }) }
      })
    ],
    act: () => userEvent.click(element("input")),
    heardBy: pressed,
    shown: () => element<HTMLInputElement>("input").value,
    held: (viewModel) => viewModel["level"]
  },
  {
    name: "a range that reports with both its events, that a click moves",
    reports: "LevelMoved",
    draw: (viewModel, dispatch) => {
      const moved = (event: Event) =>
        dispatch({ ...viewModel.levelMoved, value: (event.target as HTMLInputElement).value })
      return [h("input", { props: { type: "range", value: viewModel.level }, on: { input: moved, change: moved } })]
    },
    act: () => userEvent.click(element("input")),
    heardBy: pressed,
    shown: () => element<HTMLInputElement>("input").value,
    held: (viewModel) => viewModel["level"]
  },
  {
    name: "a select that a key changes",
    reports: "DrinkChosen",
    draw: (viewModel, dispatch) => [
      h("select", {
        props: { value: viewModel.drink },
        on: {
          change: (event) => dispatch({ ...viewModel.drinkChosen, value: (event.target as HTMLSelectElement).value })
        }
      }, drinks.map((drink) => h("option", { props: { value: drink } }, drink)))
    ],
    act: keyed("{ArrowDown}"),
    heardBy: ["keydown", "keyup", "input"],
    shown: () => element<HTMLSelectElement>("select").value,
    held: (viewModel) => viewModel["drink"]
  },
  {
    name: "a text field that a key types into",
    reports: "NoteTyped",
    draw: (viewModel, dispatch) => [
      h("input", {
        props: { value: viewModel.note },
        on: { input: (event) => dispatch({ ...viewModel.noteTyped, value: (event.target as HTMLInputElement).value }) }
      })
    ],
    act: keyed("a"),
    heardBy: ["keydown", "keyup", "input"],
    shown: () => element<HTMLInputElement>("input").value,
    held: (viewModel) => viewModel["note"]
  }
]

type RowDrawn = Readonly<{
  bridge: string
  controls: ReadonlyArray<Control>
  /** Draws a control in a row that hears `type`, or nothing where there is none, in a run of `program`. */
  draw: (
    control: Control,
    type: string | undefined,
    started: Started<RowViewModel, MessageOf<typeof row>>
  ) => { readonly app: App<RowViewModel, MessageOf<typeof row>> }
  /** What the bridge leaves out (the guide's "Bridges", "What is left out"). */
  leftOut: (control: Control, type: string) => boolean
}>

const rowOfSnabbdom = (
  control: Control,
  type: string | undefined,
  viewModel: RowViewModel,
  dispatch: (message: MessageOf<typeof row>) => void
) =>
  h("ul", [
    h("li", type === undefined ? {} : { on: { [type]: () => dispatch(viewModel.choose) } }, [
      ...control.draw(viewModel, dispatch)
    ])
  ])

// The same tree in React's elements, so that each control is written once: a control reports with `onChange`, by
// `input` or by `change`, as React names both.
const reactHandlers: Readonly<Record<string, string>> = {
  click: "onClick",
  mousedown: "onMouseDown",
  mouseup: "onMouseUp",
  keydown: "onKeyDown",
  keyup: "onKeyUp",
  input: "onInput"
}
const asReact = (node: VNode | string, key: number): ReactNode => {
  if (typeof node === "string") return node
  const handlers = Object.entries(node.data?.on ?? {}).map(([type, handler]) => {
    const reports = node.sel !== "li" && (type === "input" || type === "change")
    return [reports ? "onChange" : reactHandlers[type] ?? type, handler] as const
  })
  return createElement(
    node.sel ?? "",
    { key, ...node.data?.props, ...Object.fromEntries(handlers) },
    node.children === undefined || node.children.length === 0 ? node.text : node.children.map(asReact)
  )
}

const rowsDrawn: ReadonlyArray<RowDrawn> = [
  {
    bridge: "snabbdom",
    controls: controlsInARow,
    draw: (control, type, started) =>
      mount(
        drawWithSnabbdom,
        (viewModel: RowViewModel, dispatch) => rowOfSnabbdom(control, type, viewModel, dispatch),
        started
      ),
    leftOut: () => false
  },
  {
    bridge: "React",
    // React has one name for both events, `onChange`.
    controls: controlsInARow.filter(({ name }) => !name.includes("reports with both its events")),
    draw: (control, type, started) =>
      mount(
        drawWithReact,
        (viewModel: RowViewModel, dispatch) => asReact(rowOfSnabbdom(control, type, viewModel, dispatch), 0),
        started
      ),
    leftOut: (control, type) => control.reports === "DrinkChosen" && type === "input" && server.browser !== "firefox"
  }
]

describe.each(rowsDrawn)("$bridge, each control in a row that hears an event of the act that changes it", (drawn) => {
  for (const control of drawn.controls) {
    for (const type of control.heardBy) {
      const played = drawn.leftOut(control, type) ? test.skip : test
      const acted = async (program: typeof row) => {
        const rejected: Array<MessageOf<typeof row>> = []
        const { app } = drawn.draw(
          control,
          type,
          start(program, { onIgnored: ({ message }) => void rejected.push(message) })
        )
        settle()
        await task()
        const first = control.shown()
        await control.act()
        await task()
        return { first, shown: control.shown(), held: control.held(app.viewModel()), rejected }
      }

      played(`${control.name}, in a row that hears ${type}, shows what the program stored`, async () => {
        const { first, shown, held } = await acted(row)
        expect([shown, shown === first]).toEqual([held, false])
      })

      played(
        `${control.name}, in a row that hears ${type}, shows the view model again once the program rejected it`,
        async () => {
          const { first, shown, held, rejected } = await acted(sealed)
          expect([shown, held, rejected.some((message) => message._tag === control.reports)]).toEqual([
            first,
            first,
            true
          ])
        }
      )
    }
  }
})

// The lock of "What an element gives": the view model holds no message for the control, so the view draws it with no
// handler, and no message asks for a draw. Firefox sends no `change` for the second key in a range that was given its
// value back after the first, nor any browser one for a key in a text field, before the user leaves it.
const lockedControls = (controls: ReadonlyArray<Control>) =>
  controls
    .filter(({ name }) => !name.includes("whose own click sends too"))
    .flatMap((control): ReadonlyArray<Control> =>
      control.reports === "LevelMoved"
        ? [control, { ...control, name: "a range that two keys move", act: keyed("{ArrowRight}{ArrowRight}") }]
        : [control]
    )
const withNoHandler = (nodes: ReadonlyArray<VNode>) =>
  nodes.map((node) => ({ ...node, data: { props: node.data?.props ?? {} } }))

describe.each(rowsDrawn)("$bridge, each control that the state locks, drawn with no handler", (drawn) => {
  const acted = async (control: Control, type: string | undefined, program: typeof row) => {
    const { app } = drawn.draw(control, type, start(program))
    settle()
    await task()
    const first = control.shown()
    await control.act()
    await task()
    return { first, shown: control.shown(), held: control.held(app.viewModel()) }
  }
  for (const control of lockedControls(drawn.controls)) {
    const locked: Control = {
      ...control,
      draw: (viewModel, dispatch) => withNoHandler(control.draw(viewModel, dispatch))
    }
    for (const type of [undefined, ...control.heardBy]) {
      const where = type === undefined ? "" : `, in a row that hears ${type},`
      test(`${control.name}${where} shows the view model again`, async () => {
        const { first, shown, held } = await acted(locked, type, sealed)
        expect([shown, held]).toEqual([first, first])
      })
    }

    // The message of the row gives the control its handler, between two listeners of an event of the act.
    const unlocked: Control = {
      ...control,
      draw: (viewModel, dispatch) =>
        viewModel.chosen ? control.draw(viewModel, dispatch) : withNoHandler(control.draw(viewModel, dispatch))
    }
    for (const type of control.heardBy) {
      const played = drawn.leftOut(control, type) ? test.skip : test
      played(
        `${control.name}, in a row that unlocks it as it hears ${type}, shows what the program holds`,
        async () => {
          const { shown, held } = await acted(unlocked, type, row)
          expect(shown).toEqual(held)
        }
      )
    }
  }
})

// A choice made with the keys, once the program has set the select. WebKit sends no `change` for one that is the last
// it sent, or what the select held as it last got the focus or its list was last opened, to a page of its own as to a
// bridge: what "Bridges" leaves out. Once it sends one, these tests fail in WebKit, and the sentence goes.
// They are the killer of no mutation.
type Chooser = Readonly<{
  /** The program sets the drink, by something else than the select. */
  put: (drink: string) => void
  /** The drink that the program holds. */
  held: () => string
}>

const drinkSelect = (viewModel: RowViewModel, dispatch: (message: MessageOf<typeof row>) => void) =>
  h("select", {
    props: { value: viewModel.drink },
    on: { change: (event) => dispatch({ ...viewModel.drinkChosen, value: (event.target as HTMLSelectElement).value }) }
  }, drinks.map((drink) => h("option", { props: { value: drink } }, drink)))

const chooserOf =
  <Node>(drawInto: DrawInto<Node>, view: View<Node, RowViewModel, MessageOf<typeof row>>) =>
  (program: typeof row): Chooser => {
    const { app } = mount(drawInto, view, start(program))
    settle()
    return {
      put: (drink) => app.dispatch({ ...app.viewModel().drinkChosen, value: drink }),
      held: () => app.viewModel().drink
    }
  }

const choosers: ReadonlyArray<Readonly<{ by: string; draw: (program: typeof row) => Chooser }>> = [
  {
    by: "plain code",
    draw: (program) => {
      document.body.innerHTML = "<select></select>"
      const select = element<HTMLSelectElement>("select")
      select.append(...drinks.map((drink) => new Option(drink, drink)))
      let held = "tea"
      const put = (drink: string) => {
        held = drink
        queueMicrotask(() => void (select.value = held))
      }
      select.addEventListener("change", () => put(program === sealed ? held : select.value))
      return { put, held: () => held }
    }
  },
  { by: "snabbdom", draw: chooserOf(drawWithSnabbdom, drinkSelect) },
  { by: "React", draw: chooserOf(drawWithReact, (viewModel, dispatch) => asReact(drinkSelect(viewModel, dispatch), 0)) }
]

const presses = (key: string) => () => userEvent.keyboard(key)
const refocused = () => {
  element<HTMLSelectElement>("select").blur()
  element<HTMLSelectElement>("select").focus()
}

/** What the select shows and what the program holds, once all is done: where the choice is sent, and where it is not. */
type Choice = Readonly<{
  choice: string
  program: typeof row
  acts: ReadonlyArray<(chooser: Chooser) => unknown>
  sent: readonly [shown: string, held: string]
  lost: readonly [shown: string, held: string]
}>
const choices: ReadonlyArray<Choice> = [
  {
    choice: "rejected, and made again",
    program: sealed,
    acts: [presses("{ArrowDown}"), presses("{ArrowDown}")],
    sent: ["tea", "tea"],
    lost: ["coffee", "tea"]
  },
  {
    choice: "stored, taken back by the program, and made again",
    program: row,
    acts: [presses("{ArrowDown}"), ({ put }) => put("tea"), presses("{ArrowDown}")],
    sent: ["coffee", "coffee"],
    lost: ["coffee", "tea"]
  },
  {
    choice: "of what the select held as it got the focus, once the program has set another",
    program: row,
    acts: [({ put }) => put("coffee"), presses("{ArrowUp}")],
    sent: ["tea", "tea"],
    lost: ["tea", "coffee"]
  }
]

describe.each(choosers)("$by, a choice made with the keys in a select that the program has set", ({ draw }) => {
  const played = async (program: typeof row, acts: Choice["acts"]) => {
    const chooser = draw(program)
    await task()
    const select = element<HTMLSelectElement>("select")
    select.focus()
    for (const act of acts) {
      await act(chooser)
      await task()
    }
    return [select.value, chooser.held()]
  }

  test.each(choices)("$choice, is lost in WebKit alone", async ({ program, acts, sent, lost }) => {
    expect(await played(program, acts)).toEqual(server.browser === "webkit" ? lost : sent)
  })

  test("rejected, and made again after a new focus, is sent, and the view model is shown again", async () => {
    const acts = [presses("{ArrowDown}"), refocused, presses("{ArrowDown}")]
    expect(await played(sealed, acts)).toEqual(["tea", "tea"])
  })

  // The other browsers have no such limit, and each has keys of its own to open a list.
  test.runIf(server.browser === "webkit")(
    "rejected, and made again after the list was opened and closed, is sent, and the view model is shown again",
    async () => {
      const acts = [presses("{ArrowDown}"), presses(" "), frame, presses("{Escape}"), frame, presses("{ArrowDown}")]
      expect(await played(sealed, acts)).toEqual(["tea", "tea"])
    }
  )
})

// A draw that changes, by its patch, what a control that has yet to report holds, or what a radio beside it holds.
test(
  "with snabbdom, a select whose form hears its input, and lists other options, stores the drink chosen",
  async () => {
    const { app } = mount(
      drawWithSnabbdom,
      (viewModel: RowViewModel, dispatch) =>
        h("form", { on: { input: () => dispatch(viewModel.choose) } }, [
          h(
            "select",
            {
              props: { value: viewModel.drink },
              on: {
                change: (event) =>
                  dispatch({ ...viewModel.drinkChosen, value: (event.target as HTMLSelectElement).value })
              }
            },
            (viewModel.chosen ? ["tea", "water", "coffee"] : ["tea", "coffee"]).map((drink) =>
              h("option", { props: { value: drink } }, drink)
            )
          )
        ]),
      start(row)
    )
    settle()
    await task()
    element<HTMLSelectElement>("select").focus()
    await userEvent.keyboard("{ArrowDown}")
    await task()
    expect(app.viewModel().drink).toBe("coffee")
  }
)

test(
  "with snabbdom, a radio that the program rejects, in a row whose click checks a radio of another group, shows the view model again",
  async () => {
    type Parcel = Readonly<{ size: string; bag: string }>
    type Given = Readonly<{ _tag: "SizeChosen" | "BagChosen"; value: string }>
    const parcel = programOf<{ state: Parcel; message: Readonly<{ _tag: "Chosen" }> | Given }>().make({
      init: { state: { size: "small", bag: "small" } },
      update: (message) => (held) =>
        message._tag === "SizeChosen"
          ? reject
          : { state: { ...held, bag: message._tag === "Chosen" ? "large" : message.value } },
      makeViewModel: (held) => ({
        ...held,
        choose: { _tag: "Chosen" } as const,
        sizeChosen: { _tag: "SizeChosen" } as const,
        bagChosen: { _tag: "BagChosen" } as const
      })
    })
    mount(
      drawWithSnabbdom,
      (viewModel: ViewModelOf<typeof parcel>, dispatch: (message: MessageOf<typeof parcel>) => void) =>
        h("ul", [
          h("li", { on: { click: () => dispatch(viewModel.choose) } }, [
            ...sizes.map((size) =>
              h("input", {
                props: { type: "radio", name: "size", value: size, checked: viewModel.size === size },
                on: {
                  change: (event) =>
                    dispatch({ ...viewModel.sizeChosen, value: (event.target as HTMLInputElement).value })
                }
              })
            ),
            ...sizes.map((bag) =>
              h("input", {
                props: { type: "radio", name: "bag", value: bag, checked: viewModel.bag === bag },
                on: {
                  change: (event) =>
                    dispatch({ ...viewModel.bagChosen, value: (event.target as HTMLInputElement).value })
                }
              })
            )
          ])
        ]),
      start(parcel)
    )
    settle()
    await task()
    await userEvent.click(inputs()[1]!)
    await task()
    expect(inputs().map(({ checked }) => checked)).toEqual([true, false, false, true])
  }
)

// The draw that the click asks for gives the radios of a group with no key the names of the other's, one by one, and takes
// away the one clicked: the browser unchecks some of them as it does.
test("with snabbdom, groups of radios with no key show the view model again, listed anew by the click that checks one", async () => {
  const { app } = mount(
    drawWithSnabbdom,
    (viewModel: RowViewModel, dispatch) => {
      const groups = [["gift"], ["small", "large"]].map((values) =>
        h(
          "p",
          values.map((value) =>
            h("input", {
              props: { type: "radio", name: values[0]!, value, checked: value !== "large" },
              on: { change: () => undefined }
            })
          )
        )
      )
      const listed = [groups[0]!, h("b", "and"), groups[1]!]
      return h(
        "main",
        { on: { click: () => dispatch(viewModel.choose) } },
        viewModel.chosen ? listed.reverse() : listed
      )
    },
    start(row)
  )
  settle()
  await task()
  await userEvent.click(inputs()[2]!)
  await task()
  expect([app.viewModel().chosen, ...inputs().map(({ checked, value }) => `${value} ${checked}`)])
    .toEqual([true, "small true", "large false", "gift true"])
})

// The lock of "What an element gives": the view model holds no message, so the view draws no handler that reports.
test.each([false, true])(
  "with snabbdom, a checkbox drawn with no handler that reports, in a row that a click chooses, shows the view model again (with a handler of focus: %s)",
  async (focused) => {
    const { app } = mount(
      drawWithSnabbdom,
      (viewModel: RowViewModel, dispatch) =>
        h("ul", [
          h("li", { on: { click: () => dispatch(viewModel.choose) } }, [
            h("input", {
              props: { type: "checkbox", checked: viewModel.done },
              on: focused ? { focus: () => dispatch(viewModel.choose) } : {}
            })
          ])
        ]),
      start(row)
    )
    settle()
    await task()
    const box = element<HTMLInputElement>("input")
    await userEvent.click(box)
    await task()
    expect([app.viewModel().chosen, app.viewModel().done, box.checked]).toEqual([true, false, false])
  }
)

// As a player whose length is known once it has loaded: the range cannot hold the position until then.
test("with snabbdom, a range shows the value of its view model once a draw gives it the bounds that hold it", async () => {
  const { app } = mount(
    drawWithSnabbdom,
    (viewModel: RowViewModel, dispatch) =>
      h("input", {
        props: { type: "range", max: viewModel.note, value: "150" },
        on: {
          input: (event) => dispatch({ ...viewModel.levelMoved, value: (event.target as HTMLInputElement).value })
        }
      }),
    start(row)
  )
  settle()
  const range = element<HTMLInputElement>("input")
  const shown: Array<string> = []
  for (const max of ["0", "300", "100", "200"]) {
    app.dispatch({ _tag: "NoteTyped", value: max })
    await task()
    shown.push(range.value)
  }
  expect(shown).toEqual(["0", "150", "100", "150"])
})

// A browser sends the `change` of a text field once the press that takes its focus has begun, and so once a handler of that
// press has sent a message. It stands before the texts dragged below: the first press after a drag has no `pointerdown` in
// Playwright's WebKit.
test.each(["pointerdown", "mousedown"])(
  "with snabbdom, a text field that reports with change alone keeps what is typed, as the user presses what hears %s",
  async (type) => {
    const { app } = mount(
      drawWithSnabbdom,
      (viewModel: RowViewModel, dispatch) =>
        h("main", [
          h("input", {
            props: { value: viewModel.note },
            on: {
              change: (event) => dispatch({ ...viewModel.noteTyped, value: (event.target as HTMLInputElement).value })
            }
          }),
          h("button", { on: { [type]: () => dispatch(viewModel.choose) } }, "Choose")
        ]),
      start(row)
    )
    settle()
    await task()
    const field = element<HTMLInputElement>("input")
    field.focus()
    await userEvent.keyboard("tea")
    await userEvent.click(button("Choose"))
    await task()
    expect([app.viewModel().chosen, app.viewModel().note, field.value]).toEqual([true, "tea", "tea"])
  }
)

// Rows listed by id, each with a text field ("What an element gives", "In each row"), that the program lists anew while
// the user types into one: by a message that no control sends, as an answer or a subscription does, or by the count
// typed itself. The row typed into stays, and so does its element: `drawInto` says that it "keeps its focus", and its
// caret and its selection too.
type Lines = ReadonlyArray<Readonly<{ id: string; count: string }>>
type Listing =
  | Readonly<{ _tag: "Listed"; ids: ReadonlyArray<string> }>
  | Readonly<{
    _tag: "CountTyped"
    id: string
    value: string
  }>
const linesOf = (ids: ReadonlyArray<string>, sorts: boolean) =>
  programOf<{ state: Lines; message: Listing }>().make({
    init: { state: ids.map((id) => ({ id, count: "" })) },
    update: (message) => (held) => {
      if (message._tag === "Listed") {
        return { state: message.ids.map((id) => held.find((line) => line.id === id) ?? { id, count: "" }) }
      }
      if (!held.some(({ id }) => id === message.id)) return reject
      const counted = held.map((line) => (line.id === message.id ? { ...line, count: message.value } : line))
      return { state: sorts ? [...counted].sort((one, other) => Number(one.count) - Number(other.count)) : counted }
    },
    makeViewModel: (held) => held.map((line) => ({ ...line, typed: { _tag: "CountTyped", id: line.id } as const }))
  })
type LinesViewModel = ViewModelOf<ReturnType<typeof linesOf>>

const linesWithSnabbdom = (viewModel: LinesViewModel, dispatch: (message: Listing) => void) =>
  h(
    "ul",
    viewModel.map(({ count, id, typed }) =>
      h("li", { key: id }, [
        h("input", {
          attrs: { id },
          props: { value: count },
          on: { input: (event) => dispatch({ ...typed, value: (event.target as HTMLInputElement).value }) }
        })
      ])
    )
  )
const linesWithReact = (viewModel: LinesViewModel, dispatch: (message: Listing) => void) =>
  createElement(
    "ul",
    null,
    viewModel.map(({ count, id, typed }) =>
      createElement(
        "li",
        { key: id },
        createElement("input", {
          id,
          value: count,
          onChange: (event: { target: { value: string } }) => dispatch({ ...typed, value: event.target.value })
        })
      )
    )
  )

const listings: ReadonlyArray<Readonly<{ listed: string; from: ReadonlyArray<string>; to?: ReadonlyArray<string> }>> = [
  { listed: "without the row above it, and with a new one at the end", from: ["a", "b"], to: ["b", "c"] },
  { listed: "without the rows around it", from: ["a", "b", "c"], to: ["b"] },
  { listed: "in the order of the counts, which the key typed changes", from: ["a", "b", "c"] }
]
const listingTests = <Node>(
  name: string,
  drawInto: DrawInto<Node>,
  view: View<Node, LinesViewModel, Listing>
) => {
  for (const { from, listed, to } of listings) {
    test(`${name}: a field typed into keeps its focus as its rows are listed ${listed}`, async () => {
      const { app } = mount(drawInto, view, start(linesOf(from, to === undefined)))
      settle()
      await task()
      const field = element<HTMLInputElement>("#b")
      field.focus()
      await userEvent.keyboard("1")
      if (to !== undefined) app.dispatch({ _tag: "Listed", ids: to })
      await task()
      const stays = element("#b") === field
      await userEvent.keyboard("2")
      await task()
      expect({
        stays,
        focused: document.activeElement === field,
        count: app.viewModel().find(({ id }) => id === "b")?.count
      })
        .toEqual({ stays: true, focused: true, count: "12" })
    })
  }
}

listingTests("React", drawWithReact, linesWithReact)

listingTests("snabbdom", drawWithSnabbdom, linesWithSnabbdom)

// A text that the user drags from the field of a row into the field of another. A browser may change both fields, and
// only then report one after the other: WebKit does as the text is dropped, and Chromium as the drop is undone. The
// draw of the first report comes while the second field holds what it has yet to report.
const dragged = async <Node>(
  drawInto: DrawInto<Node>,
  view: View<Node, LinesViewModel, Listing>,
  undone: boolean
) => {
  const { app } = mount(drawInto, view, start(linesOf(["a", "b"], false)))
  settle()
  app.dispatch({ _tag: "CountTyped", id: "a", value: "123456" })
  await task()
  const [from, into] = [element<HTMLInputElement>("#a"), element<HTMLInputElement>("#b")]
  const heard: Array<string> = []
  for (const each of [from, into]) {
    each.addEventListener("input", (event) => void heard.push(`${each.id} ${(event as InputEvent).inputType}`))
  }
  from.focus()
  from.select()
  await userEvent.dragAndDrop(from, into, { sourcePosition: { x: 12, y: 10 }, targetPosition: { x: 20, y: 10 } })
  await task()
  if (undone) await userEvent.keyboard("{Control>}z{/Control}")
  await task()
  return { heard, held: app.viewModel().map(({ count }) => count), shown: [from.value, into.value] }
}
const dropped = ["a deleteByDrag", "b insertFromDrop"]
// React by itself gives the second field its old value back before its report, which then carries it ("Bridges",
// "What is left out"): once it keeps what the user did, its tests fail, and the sentence goes. They kill no mutation.
const draggedTests = <Node>(
  name: string,
  drawInto: DrawInto<Node>,
  view: View<Node, LinesViewModel, Listing>,
  keeps: boolean
) => {
  const stores = keeps || server.browser !== "webkit"
  test(
    `${name}: a text dragged from a field into another leaves the first, and is ${
      stores ? "stored in" : "lost by"
    } the second`,
    async () => {
      const second = stores ? "123456" : ""
      expect(await dragged(drawInto, view, false))
        .toEqual({ heard: dropped, held: ["", second], shown: ["", second] })
    }
  )
  // Firefox and WebKit undo the insertion alone.
  test.runIf(server.browser === "chromium")(
    `${name}: a text dragged from a field into another goes back as the drop is undone, and ${
      keeps ? "leaves" : "stays in"
    } the other`,
    async () => {
      const second = keeps ? "" : "123456"
      expect(await dragged(drawInto, view, true)).toEqual({
        heard: [...dropped, "a historyUndo", "b historyUndo"],
        held: ["123456", second],
        shown: ["123456", second]
      })
    }
  )
}

draggedTests("snabbdom", drawWithSnabbdom, linesWithSnabbdom, true)

draggedTests("React", drawWithReact, linesWithReact, false)

// Rows in rows, each with a text field, listed anew by an answer: up to eight rows, each with up to four of its own.
type Nested = Readonly<{ id: string; text: string; rows: ReadonlyArray<Nested> }>
type NestedMessage =
  | Readonly<{ _tag: "Listed"; rows: ReadonlyArray<Nested> }>
  | Readonly<{ _tag: "Typed"; id: string; value: string }>
const typedInto = (rows: ReadonlyArray<Nested>, id: string, value: string): ReadonlyArray<Nested> =>
  rows.map((row) => ({ id: row.id, text: row.id === id ? value : row.text, rows: typedInto(row.rows, id, value) }))
const nestedOf = (rows: ReadonlyArray<Nested>) =>
  programOf<{ state: ReadonlyArray<Nested>; message: NestedMessage }>().make({
    init: { state: rows },
    update: (message) => (held) => ({
      state: message._tag === "Listed" ? message.rows : typedInto(held, message.id, message.value)
    }),
    makeViewModel: (held) => held
  })
type NestedView<Node> = View<Node, ReadonlyArray<Nested>, NestedMessage>

const nestedWithSnabbdom: NestedView<VNode> = (viewModel, dispatch) =>
  h(
    "ul",
    viewModel.map(({ id, rows, text }) =>
      h("li", { key: id }, [
        h("input", {
          attrs: { id },
          props: { value: text },
          on: { input: (event) => dispatch({ _tag: "Typed", id, value: (event.target as HTMLInputElement).value }) }
        }),
        nestedWithSnabbdom(rows, dispatch)
      ])
    )
  )
const nestedWithReact: NestedView<ReactNode> = (viewModel, dispatch) =>
  createElement(
    "ul",
    null,
    viewModel.map(({ id, rows, text }) =>
      createElement(
        "li",
        { key: id },
        createElement("input", {
          id,
          value: text,
          onChange: (event: { target: { value: string } }) => dispatch({ _tag: "Typed", id, value: event.target.value })
        }),
        nestedWithReact(rows, dispatch)
      )
    )
  )

// Two lists that keep the row of one field at least, each kept row at any place among its siblings, and that field.
const idsOf = (rows: ReadonlyArray<Nested>): ReadonlyArray<string> =>
  rows.flatMap(({ id, rows }) => [id, ...idsOf(rows)])
const nestedRows = fc.shuffledSubarray(["A", "B", "C", "D", "E", "F", "G", "H", "I"], { minLength: 1, maxLength: 8 })
  .chain((ids) =>
    fc.tuple(
      ...ids.map((id) =>
        fc.shuffledSubarray(["p", "q", "r", "s"]).map((under): Nested => ({
          id,
          text: "abc",
          rows: under.map((each) => ({ id: `${id}${each}`, text: "abc", rows: [] }))
        }))
      )
    )
  )
const relistings = fc.tuple(nestedRows, nestedRows, fc.nat()).map(([from, to, picked]) => {
  const kept = idsOf(from).filter((id) => idsOf(to).includes(id))
  return { from, to, id: kept[picked % kept.length] }
})

// `silent` is of a bridge that has the browser send no event for the move: React sends itself the `blur` and the
// `focus` of a field that it moves.
const nestedTests = <Node>(name: string, drawInto: DrawInto<Node>, view: NestedView<Node>, silent: boolean) =>
  test(
    `${name}: a field keeps its focus and its selection wherever its row, or the row around it, moves, and gets the key typed next`,
    async () => {
      await fc.assert(
        fc.property(relistings, async ({ from, id, to }) => {
          fc.pre(id !== undefined)
          const { app } = mount(drawInto, view, start(nestedOf(from)))
          settle()
          await task()
          const field = element<HTMLInputElement>(`#${id}`)
          field.focus()
          field.setSelectionRange(1, 2)
          const heard: Array<string> = []
          for (const type of ["blur", "focus", "change"]) {
            element("#app").addEventListener(type, () => heard.push(type), true)
          }
          app.dispatch({ _tag: "Listed", rows: to })
          await userEvent.keyboard("x")
          await task()
          const listed = [...document.querySelectorAll("input")].map((input) => input.id)
          const focused = document.activeElement === field
          const { selectionEnd, selectionStart, value } = field
          await stop()
          expect({ listed, focused, value, caret: [selectionStart, selectionEnd], heard: silent ? heard : [] })
            .toEqual({ listed: idsOf(to), focused: true, value: "axc", caret: [2, 2], heard: [] })
        }),
        { numRuns: 60 }
      )
    },
    60_000
  )

nestedTests("React", drawWithReact, nestedWithReact, false)

nestedTests("snabbdom", drawWithSnabbdom, nestedWithSnabbdom, true)

// The row that fades would lie among those that the bridge moves around the focus. Moved by `insertBefore`, as WebKit
// moves it, an element loses its transition, and the style module waits for its end to remove it.
test("with snabbdom, a row that fades goes away, though the rows around it change places meanwhile, around the focus", async () => {
  const fading = (viewModel: LinesViewModel) =>
    h(
      "ul",
      viewModel.map(({ id }) =>
        h("li", {
          key: id,
          style: { opacity: "1", transition: "opacity 0.5s", remove: { opacity: "0" } }
        }, [h("input", { attrs: { id }, props: { value: "" } })])
      )
    )
  const { app } = mount(drawWithSnabbdom, fading, start(linesOf(["a", "x", "b"], false)))
  settle()
  await task()
  await frame()
  const field = element<HTMLInputElement>("#a")
  field.focus()
  const gone = element("#x")
  app.dispatch({ _tag: "Listed", ids: ["a", "b"] })
  await task()
  app.dispatch({ _tag: "Listed", ids: ["b", "a"] })
  await task()
  expect([gone.isConnected, document.activeElement === field]).toEqual([true, true])
  await vi.waitFor(() => expect(gone.isConnected).toBe(false), { timeout: 5000 })
  expect([...document.querySelectorAll("input")].map(({ id }) => id)).toEqual(["b", "a"])
})

// The rows that the bridge moves around the focus, it moves with `moveBefore`, which keeps the scroll of what they
// hold. WebKit has none: there, a row that moves loses it, as any element that a page moves.
test("with snabbdom, a row that moves around the focus keeps its scroll where the browser has moveBefore", async () => {
  const scrolled = (viewModel: LinesViewModel) =>
    h(
      "ul",
      viewModel.map(({ id }) =>
        h("li", { key: id }, [
          h("input", { attrs: { id }, props: { value: "" } }),
          h("div", { style: { height: "20px", overflow: "auto" } }, [h("p", { style: { height: "200px" } }, id)])
        ])
      )
    )
  const { app } = mount(drawWithSnabbdom, scrolled, start(linesOf(["a", "b"], false)))
  settle()
  await task()
  element<HTMLInputElement>("#a").focus()
  const box = element("#b").nextElementSibling as HTMLElement
  box.scrollTop = 50
  app.dispatch({ _tag: "Listed", ids: ["b", "a"] })
  await task()
  expect([...document.querySelectorAll("input")].map(({ id }) => id)).toEqual(["b", "a"])
  expect(box.scrollTop).toBe("moveBefore" in Element.prototype ? 50 : 0)
})

// Two lists of rows that fade as they go, drawn by one patch. The first list loses a row, for which the style module
// has the browser lay the page out, once in a patch. Then the bridge moves the rows of the second around the focus, and
// this same patch removes one of them, or a row inside one of them. A row so removed may have no style of before its
// fade: with no transition, it would never go.
type FadingRow = Readonly<{ id: string; rows: ReadonlyArray<FadingRow> }>
type Sections = ReadonlyArray<ReadonlyArray<FadingRow>>
const sections = (state: Sections) =>
  programOf<{ state: Sections; message: Sections }>().make({
    init: { state },
    update: (listed) => () => ({ state: listed }),
    makeViewModel: (listed) => listed
  })
const fadingList = (rows: ReadonlyArray<FadingRow>): VNode =>
  h(
    "ul",
    rows.map(({ id, rows }) =>
      h("li", { key: id, style: { opacity: "1", transition: "opacity 0.1s", remove: { opacity: "0" } } }, [
        h("input", { attrs: { id }, props: { value: "" } }),
        fadingList(rows)
      ])
    )
  )
const fading = (id: string, ...rows: ReadonlyArray<FadingRow>): FadingRow => ({ id, rows })
test.each([
  {
    gone: "from the list of the focus",
    from: [[fading("p"), fading("q")], [fading("a"), fading("x"), fading("b")]],
    to: [[fading("q")], [fading("b"), fading("a")]],
    left: ["q", "b", "a"]
  },
  {
    gone: "from inside a row that moves around the focus",
    from: [[fading("p"), fading("q")], [fading("a"), fading("b", fading("x"), fading("y"))]],
    to: [[fading("q")], [fading("b", fading("y")), fading("a")]],
    left: ["q", "b", "y", "a"]
  }
])(
  "with snabbdom, a row that goes $gone fades and goes, as one goes from another list too",
  async ({ from, left, to }) => {
    const { app } = mount(
      drawWithSnabbdom,
      (viewModel: Sections) => h("main", viewModel.map(fadingList)),
      start(sections(from))
    )
    settle()
    await task()
    await frame()
    element<HTMLInputElement>("#a").focus()
    app.dispatch(to)
    await task()
    expect(document.querySelectorAll("input")).toHaveLength(left.length + 2)
    await vi.waitFor(() => expect([...document.querySelectorAll("input")].map(({ id }) => id)).toEqual(left), {
      timeout: 5000
    })
  }
)

// The row of the focus goes to the other end of its list, and the bridge moves every other row. In WebKit an `li` that
// moves costs a time that grows with how many follow it, so the rows moved from the front cost the length of the list
// each, and from the back nothing: the same rows drawn as `div` are what the moves cost by themselves.
test(
  "with snabbdom, the row of the focus goes to the other end of a list at the cost of its moves, whatever the rows are",
  async () => {
    const ids = Array.from({ length: 2000 }, (_, at) => `r${at}`)
    const tookBy = async (list: string, item: string) => {
      const took: Array<number> = []
      for (let round = 0; round < 3; round += 1) {
        const view = (viewModel: LinesViewModel) =>
          h(
            list,
            viewModel.map(({ id }) => h(item, { key: id }, [h("input", { attrs: { id }, props: { value: id } })]))
          )
        const { app } = mount(drawWithSnabbdom, view, start(linesOf(ids, false)))
        settle()
        await task()
        element<HTMLInputElement>("#r0").focus()
        await frame()
        app.dispatch({ _tag: "Listed", ids: [...ids.slice(1), "r0"] })
        const begun = performance.now()
        await Promise.resolve()
        took.push(performance.now() - begun)
        expect(element(`${list} > :last-child > input`).id).toBe("r0")
        await stop()
      }
      return Math.min(...took)
    }
    const divs = await tookBy("div.list", "div")
    expect(await tookBy("ul.list", "li")).toBeLessThan(10 * Math.max(divs, 5))
  },
  60_000
)
