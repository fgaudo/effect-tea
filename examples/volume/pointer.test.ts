// The pointers of the page, `pointer.ts`, under the program and its view, in a DOM.
import { type App, start } from "@fgaudo/effect-tea"
import { drawInto } from "@fgaudo/effect-tea/snabbdom"
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import { pointersOf } from "./pointer.ts"
import { view } from "./view.ts"
import { type Message, type Model, Pointer, volume } from "./volume.ts"

/** A turn of the event loop at a time, until `holds`, or a bound that only a failing test reaches. */
const until = async (holds: () => boolean) => {
  for (let turn = 0; turn < 50 && !holds(); turn++) await new Promise((resolve) => setTimeout(resolve, 0))
}

let app: App<Model, Message>
let stop: () => Promise<unknown>
/** Each level that the media's slider was drawn from. */
let levels: Array<number>

const level = () => app.model().media.level

/** Whether no drag is under way: a press may start one. */
const idle = () => Opt.isSome(app.model().media.press)

const track = () => {
  const found = document.querySelector(".track.media")
  if (found === null) throw new Error("no track of the media")
  return found
}

// What the browser reports of one pointer: a finger has an id of its own, and events of its own. `buttons` are those
// held once the event has come, the main one the first bit.
const pointer = (
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  pointerId: number,
  clientX: number,
  { button = 0, buttons = type === "pointerup" ? 0 : 1, on = document as EventTarget } = {}
) => on.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId, clientX, button, buttons }))

beforeAll(() => GlobalRegistrator.register())
afterAll(() => GlobalRegistrator.unregister())

beforeEach(() => {
  document.body.innerHTML = "<div id=\"app\"></div>"
  const root = document.querySelector<HTMLElement>("#app")
  if (root === null) throw new Error("no #app")
  const started = start(volume)
  app = started.app
  const stopDrawing = drawInto(root, { app, view })
  levels = [level()]
  app.subscribe(() => void levels.push(level()))
  const fiber = Effect.runFork(started.run.pipe(Effect.provideService(Pointer, pointersOf(document))))
  stop = () => {
    stopDrawing()
    return Effect.runPromise(Fiber.interrupt(fiber))
  }
  // A track that lies from 0 to 100 across the page: a DOM without a layout gives it no width.
  track().getBoundingClientRect = () => new DOMRect(0, 0, 100, 10)
})

afterEach(() => stop())

describe("the pointers of the page", () => {
  test("the finger that pressed the track drags the slider until it is lifted", async () => {
    pointer("pointerdown", 1, 40, { on: track() })
    pointer("pointermove", 1, 60)
    await until(() => level() === 60)
    pointer("pointermove", 1, 70)
    await until(() => level() === 70)
    pointer("pointerup", 1, 70)
    pointer("pointermove", 1, 80, { buttons: 0 })
    await until(idle)
    expect([level(), idle(), levels.includes(80)]).toEqual([70, true, false])
  })

  // The run starts the drag's subscription in a task after the press, and a browser may send these before that task.
  test("a pointer that presses, moves and is lifted at once leaves the slider where it was lifted", async () => {
    pointer("pointerdown", 1, 40, { on: track() })
    pointer("pointermove", 1, 55)
    pointer("pointerup", 1, 60)
    await until(idle)
    expect([level(), idle()]).toEqual([60, true])
  })

  test("a pointer that the browser cancels leaves the slider where it was last", async () => {
    pointer("pointerdown", 1, 40, { on: track() })
    pointer("pointermove", 1, 60)
    pointer("pointercancel", 1, 0)
    await until(idle)
    expect([level(), idle()]).toEqual([60, true])
  })

  test("a pointer released where it was does not move a slider that quiet hours have lowered since", async () => {
    const ringer = document.querySelector(".track.ringer")
    if (ringer === null) throw new Error("no track of the ringer")
    ringer.getBoundingClientRect = () => new DOMRect(0, 0, 100, 10)
    pointer("pointerdown", 1, 40, { on: ringer })
    pointer("pointermove", 1, 60)
    await until(() => app.model().ringer.level === 60)
    for (const each of ["Quiet hours", "Full volume"]) {
      const button = [...document.querySelectorAll("button")].find(({ textContent }) => textContent === each)
      button?.click()
      await until(() => document.querySelectorAll("button")[1]?.textContent !== each)
    }
    pointer("pointerup", 1, 60)
    await until(() => Opt.isSome(app.model().ringer.press))
    expect([app.model().ringer.level, Opt.isSome(app.model().ringer.press)]).toEqual([30, true])
  })

  // A mouse whose right button is held too sends no `pointerup` as its main one is lifted, but a move.
  test("the main button lifted while another is held ends the drag", async () => {
    pointer("pointerdown", 1, 40, { on: track() })
    pointer("pointermove", 1, 50, { buttons: 3 })
    pointer("pointermove", 1, 60, { buttons: 2 })
    pointer("pointermove", 1, 90, { buttons: 2 })
    await until(idle)
    expect([level(), idle(), levels.includes(90)]).toEqual([60, true, false])
    pointer("pointerup", 1, 90)
  })

  test("a press that comes before the drag listens does not take its release from it", async () => {
    pointer("pointerdown", 1, 40, { on: track() })
    pointer("pointermove", 1, 55)
    pointer("pointerup", 1, 60)
    pointer("pointerdown", 2, 90, { on: document.body })
    pointer("pointerdown", 1, 95, { on: document.body, button: 2, buttons: 2 })
    await until(idle)
    expect([level(), idle(), levels.some((each) => each > 60)]).toEqual([60, true, false])
  })

  // As a menu of the browser's takes it: the next event of the mouse is a move with no button held.
  test("a pointer whose release was lost leaves the slider where it was last", async () => {
    pointer("pointerdown", 1, 40, { on: track() })
    pointer("pointermove", 1, 60)
    pointer("pointermove", 1, 5, { buttons: 0 })
    await until(idle)
    expect([level(), idle(), levels.includes(5)]).toEqual([60, true, false])
  })

  test("the right button of a mouse starts no drag", () => {
    pointer("pointerdown", 1, 20, { on: track(), button: 2, buttons: 2 })
    expect([levels, idle()]).toEqual([[50], true])
    pointer("pointerup", 1, 20, { button: 2 })
  })

  test("a second finger, elsewhere on the page, neither moves the slider that the first drags nor ends its drag", async () => {
    pointer("pointerdown", 1, 40, { on: track() })
    pointer("pointerdown", 2, 90, { on: document.body })
    pointer("pointermove", 2, 95)
    pointer("pointerup", 2, 95)
    pointer("pointermove", 1, 60)
    await until(() => level() === 60)
    pointer("pointermove", 1, 70)
    await until(() => level() === 70)
    expect([level(), idle(), levels.some((each) => each >= 90)]).toEqual([70, false, false])
  })

  // An open problem (`ROADMAP.md`): `Pointer.moves` names a pointer, and a mouse is always the same one, so a second
  // press takes the place of the first where it comes before the drag listens.
  test.failing("a mouse pressed on the track, released, and pressed again beside it before the drag listens drags nothing", async () => {
    pointer("pointerdown", 1, 40, { on: track() })
    pointer("pointerup", 1, 40)
    pointer("pointerdown", 1, 90)
    await until(idle)
    expect([level(), idle()]).toEqual([40, true])
  })
})
