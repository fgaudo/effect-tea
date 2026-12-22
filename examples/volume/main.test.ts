// The page itself, `main.ts`, in a DOM: the pointer it gives the program.
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, test } from "bun:test"

/** A turn of the event loop at a time, until `holds`, or a bound that only a failing test reaches. */
const until = async (holds: () => boolean) => {
  for (let turn = 0; turn < 50 && !holds(); turn++) await new Promise((resolve) => setTimeout(resolve, 0))
}

/** The turns that the run takes to start a drag's subscription, or to hear what the pointer did. */
const settled = () => until(() => false)

const level = () => document.querySelector("output.media")?.textContent

const track = () => {
  const found = document.querySelector(".track.media")
  if (found === null) throw new Error("no track of the media")
  return found
}

// What the browser reports of one pointer: a finger has an id of its own, and events of its own.
const pointer = (type: string, pointerId: number, clientX: number, on: EventTarget = document, button = 0) =>
  on.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId, clientX, button }))

beforeAll(async () => {
  GlobalRegistrator.register()
  document.body.innerHTML = "<div id=\"app\"></div>"
  await import("./main.ts")
  // A track that lies from 0 to 100 across the page: a DOM without a layout gives it no width.
  track().getBoundingClientRect = () => new DOMRect(0, 0, 100, 10)
})

afterAll(() => GlobalRegistrator.unregister())

describe("the pointer of the page", () => {
  test("the finger that pressed the track drags the slider until it is lifted", async () => {
    pointer("pointerdown", 1, 40, track())
    await settled()
    pointer("pointermove", 1, 60)
    await until(() => level() === "60")
    expect(level()).toBe("60")
    pointer("pointerup", 1, 60)
    await settled()
    pointer("pointermove", 1, 80)
    await settled()
    expect(level()).toBe("60")
  })

  test("the right button of a mouse starts no drag", async () => {
    pointer("pointerdown", 1, 40, track())
    pointer("pointerup", 1, 40)
    await settled()
    expect(level()).toBe("40")
    pointer("pointerdown", 1, 20, track(), 2)
    try {
      await settled()
      pointer("pointermove", 1, 30)
      await settled()
      expect(level()).toBe("40")
    } finally {
      pointer("pointerup", 1, 30, document, 2)
      await settled()
    }
  })

  test("a second finger, moved elsewhere on the page, does not move the slider that the first drags", async () => {
    pointer("pointerdown", 1, 40, track())
    await settled()
    try {
      expect(level()).toBe("40")
      pointer("pointerdown", 2, 90, document.body)
      pointer("pointermove", 2, 95)
      await settled()
      expect(level()).toBe("40")
    } finally {
      pointer("pointerup", 1, 40)
      await settled()
    }
  })

  test("a second finger lifted leaves the drag of the first going on", async () => {
    pointer("pointerdown", 1, 40, track())
    await settled()
    try {
      expect(level()).toBe("40")
      pointer("pointerdown", 2, 90, document.body)
      pointer("pointerup", 2, 90)
      await settled()
      pointer("pointermove", 1, 70)
      await settled()
      expect(level()).toBe("70")
    } finally {
      pointer("pointerup", 1, 40)
      await settled()
    }
  })
})
