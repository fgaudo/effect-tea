import { start } from "@fgaudo/effect-tea"
import { drawInto } from "@fgaudo/effect-tea/snabbdom"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Queue from "effect/Queue"
import * as Stream from "effect/Stream"
import { view } from "./view.ts"
import { Pointer, volume } from "./volume.ts"

const root = document.getElementById("app")
if (root === null) throw new Error("index.html has no #app element")

// The pointers held: a mouse, or each finger on the page. Heard in the capture phase, before the track's own listener
// sends `DragStarted`, which is applied in the call that sends it. The drag's subscription starts after, when the run
// starts it, and reads this then: a pointer already released ends its drag at once. A pointer the browser cancels (a
// gesture it takes over, a lost touch) is released too.
const held = new Set<number>()
document.addEventListener("pointerdown", (event) => {
  held.add(event.pointerId)
}, { capture: true })
for (const released of ["pointerup", "pointercancel"] as const) {
  document.addEventListener(released, (event) => {
    held.delete(event.pointerId)
  })
}

// Where one pointer is across the page, until it is released or cancelled: the events of the others are not its own.
const pointer = Pointer.of({
  moves: (pointerId) =>
    Stream.callback<number>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const move = (event: PointerEvent) => {
            if (event.pointerId === pointerId) Queue.offerUnsafe(queue, event.clientX)
          }
          const release = (event: PointerEvent) => {
            if (event.pointerId === pointerId) Queue.endUnsafe(queue)
          }
          document.addEventListener("pointermove", move)
          document.addEventListener("pointerup", release)
          document.addEventListener("pointercancel", release)
          if (!held.has(pointerId)) Queue.endUnsafe(queue)
          return { move, release }
        }),
        ({ move, release }) =>
          Effect.sync(() => {
            document.removeEventListener("pointermove", move)
            document.removeEventListener("pointerup", release)
            document.removeEventListener("pointercancel", release)
          })
      )
    )
})

const { app, run } = start(volume)
drawInto(root, { app, view })
Effect.runFork(
  run.pipe(
    Effect.provideService(Pointer, pointer),
    // The failure of a program that dies is reported; an interruption is no crash.
    Effect.tapCause((cause) => (Cause.hasInterruptsOnly(cause) ? Effect.void : Effect.logError(cause)))
  )
)
