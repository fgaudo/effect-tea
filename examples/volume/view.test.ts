// The tracks of the view under a pointer, with the program and the bridge, in a DOM. It captures no pointer: the tests
// send what a pointer does to the track that it pressed, as a browser does once the track has captured it.
import { type App, start } from "@fgaudo/effect-tea"
import { Draw } from "@fgaudo/effect-tea/react"
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { createElement } from "react"
import { view } from "./view.tsx"
import { type Message, type ViewModel, volume } from "./volume.ts"

let app: App<ViewModel, Message>
let stop: () => Promise<void>
/** The pointers that the media's track has captured. */
let captured: Array<number>

// The level that the page shows, by its number and by how much of the track it fills, and what the track listens for,
// which no page shows.
const media = () => {
  const level = document.querySelector("output.media")?.textContent
  expect(track().querySelector<HTMLElement>(".fill")?.style.width).toBe(`${level}%`)
  return { level: Number(level), hears: app.viewModel().media.hears._tag }
}

const track = () => {
  const found = document.querySelector<HTMLElement>(".track.media")
  if (found === null) throw new Error("no track of the media")
  return found
}

// What the browser reports of one pointer: a finger has an id of its own, and events of its own. `buttons` are those
// held once the event has come, the main one the first bit. A browser runs the microtasks after each event, where React
// draws what the event sent, before the next one: `flushSync` draws it here.
const pointer = (
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel" | "lostpointercapture",
  pointerId: number,
  clientX: number,
  { button = 0, buttons = type === "pointerdown" || type === "pointermove" ? 1 : 0, on = track() as HTMLElement } = {}
) => {
  on.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId, clientX, button, buttons }))
  flushSync(() => {})
}

let createRoot: typeof import("react-dom/client").createRoot
let flushSync: typeof import("react-dom").flushSync

// React DOM reads the DOM as it loads, so it is loaded once there is one.
beforeAll(async () => {
  GlobalRegistrator.register()
  flushSync = (await import("react-dom")).flushSync
  createRoot = (await import("react-dom/client")).createRoot
})
afterAll(() => GlobalRegistrator.unregister())

beforeEach(() => {
  document.body.innerHTML = "<div id=\"app\"></div>"
  const root = document.querySelector<HTMLElement>("#app")
  if (root === null) throw new Error("no #app")
  const started = start(volume)
  app = started.app
  const reactRoot = createRoot(root)
  flushSync(() => reactRoot.render(createElement(Draw<ViewModel, Message>, { app, view })))
  const fiber = Effect.runFork(started.run)
  stop = async () => {
    reactRoot.unmount()
    await Effect.runPromise(Fiber.interrupt(fiber))
    // What React has left for a task of its own needs the DOM.
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  captured = []
  // A track that lies from 0 to 100 across the page: a DOM without a layout gives it no width.
  track().getBoundingClientRect = () => new DOMRect(0, 0, 100, 10)
  track().setPointerCapture = (pointerId) => void captured.push(pointerId)
})

afterEach(() => stop())

describe("a track under a pointer", () => {
  test("captures the pointer that presses it, whose moves drag the slider until it is let go of", () => {
    pointer("pointerdown", 7, 40)
    expect([captured, media()]).toEqual([[7], { level: 40, hears: "Drag" }])
    pointer("pointermove", 7, 55)
    expect(media()).toEqual({ level: 55, hears: "Drag" })
    pointer("pointerup", 7, 60)
    pointer("lostpointercapture", 7, 60)
    expect(media()).toEqual({ level: 60, hears: "Press" })
    pointer("pointermove", 7, 80, { buttons: 0 })
    expect(media()).toEqual({ level: 60, hears: "Press" })
  })

  test("leaves the slider where a pointer that the browser cancels was last", () => {
    pointer("pointerdown", 1, 40)
    pointer("pointermove", 1, 60)
    pointer("pointercancel", 1, 0)
    pointer("lostpointercapture", 1, 0)
    expect(media()).toEqual({ level: 60, hears: "Press" })
  })

  // A mouse whose right button is held too sends no `pointerup` as its main one is lifted, but a move.
  test("ends the drag where the main button is lifted while another is held", () => {
    pointer("pointerdown", 1, 40)
    pointer("pointermove", 1, 50, { buttons: 3 })
    pointer("pointermove", 1, 60, { buttons: 2 })
    pointer("pointermove", 1, 90, { buttons: 2 })
    expect(media()).toEqual({ level: 60, hears: "Press" })
  })

  // As a menu of the browser's takes it: the next event of the mouse is a move with no button held.
  test("leaves the slider where a pointer whose release was lost was last", () => {
    pointer("pointerdown", 1, 40)
    pointer("pointermove", 1, 60)
    pointer("pointermove", 1, 5, { buttons: 0 })
    expect(media()).toEqual({ level: 60, hears: "Press" })
  })

  // What the browser would do with the press by itself is seen in a real one alone: it cancels a finger that moves, and
  // takes a press on selected text for a drag of that text.
  test("leaves the browser nothing to do with a press of its own", () => {
    const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true })
    track().dispatchEvent(press)
    expect([press.defaultPrevented, track().style.touchAction]).toEqual([true, "none"])
  })

  test("starts no drag for the right button of a mouse", () => {
    pointer("pointerdown", 1, 20, { button: 2, buttons: 2 })
    expect([captured, media()]).toEqual([[], { level: 50, hears: "Press" }])
  })

  test("is moved by the finger that pressed it, and by no other on it", () => {
    pointer("pointerdown", 1, 40)
    pointer("pointerdown", 2, 90)
    pointer("pointermove", 2, 95)
    pointer("pointerup", 2, 95)
    pointer("lostpointercapture", 2, 95)
    expect([captured, media()]).toEqual([[1], { level: 40, hears: "Drag" }])
    pointer("pointermove", 1, 70)
    expect(media()).toEqual({ level: 70, hears: "Drag" })
  })

  // A mouse is always the same pointer, and may press twice in one task.
  test("is dragged by each press of a mouse on it, and by none beside it, with no pause between them", () => {
    pointer("pointerdown", 1, 40)
    pointer("pointerup", 1, 40)
    pointer("lostpointercapture", 1, 40)
    pointer("pointerdown", 1, 90, { on: document.body })
    pointer("pointermove", 1, 95, { on: document.body })
    pointer("pointerup", 1, 95, { on: document.body })
    expect(media()).toEqual({ level: 40, hears: "Press" })
    pointer("pointerdown", 1, 20)
    pointer("pointermove", 1, 30)
    expect(media()).toEqual({ level: 30, hears: "Drag" })
  })
})
