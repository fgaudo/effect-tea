import type { Dispatch } from "@fgaudo/effect-tea"
import type { View } from "@fgaudo/effect-tea/react"
import type { DOMAttributes, MouseEvent } from "react"
import type { Hears, Message, Track, ViewModel } from "./volume.ts"

// The track captures the pointer that presses it, so it hears that pointer wherever it goes, until it is let go of.
// Each message is filled with what the event and the element report.
const heard = (hears: Hears, dispatch: Dispatch<Message>): DOMAttributes<HTMLElement> => {
  switch (hears._tag) {
    case "Nothing":
      return {}
    case "Press":
      return {
        // Only the main button of a mouse drags, which is the one that a finger reports: the track captures no other.
        onPointerDown: ({ button, clientX, currentTarget, pointerId }) => {
          if (button !== 0) return
          currentTarget.setPointerCapture(pointerId)
          const { left, width } = currentTarget.getBoundingClientRect()
          dispatch({ ...hears.press, pointerId, clientX, left, width })
        }
      }
    case "Drag":
      return {
        onPointerMove: ({ buttons, clientX, pointerId }) => dispatch({ ...hears.move, pointerId, clientX, buttons }),
        onPointerUp: ({ clientX, pointerId }) => dispatch({ ...hears.release, pointerId, clientX }),
        onLostPointerCapture: ({ pointerId }) => dispatch({ ...hears.end, pointerId })
      }
  }
}

// The browser does nothing of its own with a press on the track. It would take a finger that moves for a scroll, and
// cancel it, which `touchAction` rules out. And a mouse that drags off the track would select the text around, so that
// Chromium and WebKit may take the next press for a drag of that text.
const onMouseDown = (event: MouseEvent) => event.preventDefault()

const track = (name: string, { hears, level, max }: Track, dispatch: Dispatch<Message>) => (
  <div
    className={`track ${name}`}
    style={{ touchAction: "none" }}
    onMouseDown={onMouseDown}
    {...heard(hears, dispatch)}
  >
    <div className="fill" style={{ width: `${level}%` }} />
    <div className="cap" style={{ left: `${max}%` }} />
  </div>
)

export const view: View<ViewModel, Message> = (viewModel, dispatch) => {
  const { sound, limit } = viewModel
  return (
    <main>
      <section className="volume">
        <h2>Media</h2>
        {track("media", viewModel.media, dispatch)}
        <output className="media">{viewModel.media.level}</output>
        {sound._tag === "Muted"
          ? <button type="button" onClick={() => dispatch(sound.unmute)}>Unmute</button>
          : <button type="button" onClick={() => dispatch(sound.mute)}>Mute</button>}
      </section>
      <section className="volume">
        <h2>Ringer</h2>
        {track("ringer", viewModel.ringer, dispatch)}
        <output className="ringer">{viewModel.ringer.level}</output>
        {limit._tag === "Quiet"
          ? <button type="button" onClick={() => dispatch(limit.full)}>Full volume</button>
          : <button type="button" onClick={() => dispatch(limit.quiet)}>Quiet hours</button>}
      </section>
    </main>
  )
}
