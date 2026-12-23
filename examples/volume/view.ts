import type { Dispatch } from "@fgaudo/effect-tea"
import type { View } from "@fgaudo/effect-tea/snabbdom"
import { h, type VNode } from "snabbdom"
import type { Hears, Message, Model, Track } from "./volume.ts"

// The track captures the pointer that presses it, so it hears that pointer wherever it goes, until it is let go of.
// Each message is filled with what the event and the element report.
const heard = (hears: Hears, dispatch: Dispatch<Message>) => {
  switch (hears._tag) {
    case "Nothing":
      return {}
    case "Press":
      return {
        // Only the main button of a mouse drags, which is the one that a finger reports.
        pointerdown: ({ button, clientX, currentTarget, pointerId }: PointerEvent) => {
          if (button !== 0) return
          const element = currentTarget as Element
          element.setPointerCapture(pointerId)
          const { left, width } = element.getBoundingClientRect()
          dispatch({ ...hears.press, pointerId, clientX, left, width })
        }
      }
    case "Drag":
      return {
        // A move without the main button ends the drag: the button was lifted while another is held, or its release was
        // lost, as to a menu of the browser's.
        pointermove: ({ buttons, clientX, pointerId }: PointerEvent) =>
          dispatch((buttons & 1) === 1 ? { ...hears.move, pointerId, clientX } : { ...hears.end, pointerId }),
        // Where the pointer is let go of is a move of its own: a browser may send the last move after it.
        pointerup: ({ clientX, pointerId }: PointerEvent) => dispatch({ ...hears.move, pointerId, clientX }),
        // It follows a release, and a pointer that the browser cancels, for a gesture that it takes over.
        lostpointercapture: ({ pointerId }: PointerEvent) => dispatch({ ...hears.end, pointerId })
      }
  }
}

// The browser does nothing of its own with a press on the track. A drag off it would select the text around, and WebKit
// would take the next press for a drag of that text, whose release it never sends.
const mousedown = (event: MouseEvent) => event.preventDefault()

const track = (name: string, { hears, level, max }: Track, dispatch: Dispatch<Message>): VNode =>
  h(`div.track.${name}`, { on: { mousedown, ...heard(hears, dispatch) } }, [
    h("div.fill", { style: { width: `${level}%` } }),
    h("div.cap", { style: { left: `${max}%` } })
  ])

export const view: View<Model, Message> = (model, dispatch) => {
  const { sound, limit } = model
  return h("main", [
    h("section.volume", [
      h("h2", "Media"),
      track("media", model.media, dispatch),
      h("output.media", String(model.media.level)),
      sound._tag === "Muted"
        ? h("button", { on: { click: () => dispatch(sound.unmute) } }, "Unmute")
        : h("button", { on: { click: () => dispatch(sound.mute) } }, "Mute")
    ]),
    h("section.volume", [
      h("h2", "Ringer"),
      track("ringer", model.ringer, dispatch),
      h("output.ringer", String(model.ringer.level)),
      limit._tag === "Quiet"
        ? h("button", { on: { click: () => dispatch(limit.full) } }, "Full volume")
        : h("button", { on: { click: () => dispatch(limit.quiet) } }, "Quiet hours")
    ])
  ])
}
