// The pointers of a page, a mouse or a finger, for the drags of `volume.ts`: where each one held is, and where those
// released lately were. A drag's subscription starts a moment after the press, when the run starts it, and a pointer
// may have moved by then, or been released: so what came before is kept, and given first.
import * as Effect from "effect/Effect"
import * as Queue from "effect/Queue"
import * as Stream from "effect/Stream"
import { Pointer } from "./volume.ts"

/** Where a pointer is across the page, and whether it is still held. */
type At = Readonly<{ clientX: number; held: boolean }>

// Where a move leaves a pointer. It is held while its main button is, which a finger reports too: a mouse sends such a
// move as that button is lifted before another. With no button at all, its release was lost, as to a menu of the
// browser's: it was released where it was last.
const movedTo = (at: At, { buttons, clientX }: PointerEvent): At =>
  buttons === 0 ? { ...at, held: false } : { clientX, held: (buttons & 1) === 1 }

/** How many pointers are kept: a drag that starts late still finds its own, though others have pressed since. */
const kept = 10

/** The pointers of `page`, heard for as long as it lives, in the capture phase: before the track sends the press. */
export const pointersOf = (page: Document) => {
  const pointers = new Map<number, At>()
  const listeners = new Set<(pointerId: number, at: At) => void>()
  const put = (pointerId: number, at: At) => {
    pointers.set(pointerId, at)
    for (const listener of Array.from(listeners)) listener(pointerId, at)
  }
  // The main button alone starts a drag, as in the view: another, pressed later, replaces nothing.
  page.addEventListener("pointerdown", ({ button, clientX, pointerId }) => {
    if (button !== 0) return
    for (const [other, { held }] of Array.from(pointers)) {
      if (pointers.size >= kept && !held) pointers.delete(other)
    }
    pointers.delete(pointerId)
    put(pointerId, { clientX, held: true })
  }, { capture: true })
  const heard = (type: "pointermove" | "pointerup" | "pointercancel", next: (at: At, event: PointerEvent) => At) =>
    page.addEventListener(type, (event) => {
      const at = pointers.get(event.pointerId)
      if (at?.held === true) put(event.pointerId, next(at, event))
    }, { capture: true })
  heard("pointermove", movedTo)
  heard("pointerup", (_, { clientX }) => ({ clientX, held: false }))
  // The browser cancels a pointer for a gesture that it takes over, or a lost touch: it was released where it was last.
  heard("pointercancel", (at) => ({ ...at, held: false }))
  return Pointer.of({
    moves: (pointerId) =>
      Stream.callback<number>((queue) =>
        Effect.acquireRelease(
          Effect.sync(() => {
            // A release where the pointer already was is no move: the bounds may have changed the level since.
            let told: number | undefined
            const tell = ({ clientX, held }: At) => {
              if (held || clientX !== told) Queue.offerUnsafe(queue, clientX)
              told = clientX
              if (!held) Queue.endUnsafe(queue)
            }
            const listener = (moved: number, at: At) => {
              if (moved === pointerId) tell(at)
            }
            listeners.add(listener)
            const at = pointers.get(pointerId)
            if (at === undefined) Queue.endUnsafe(queue)
            else tell(at)
            return listener
          }),
          (listener) => Effect.sync(() => void listeners.delete(listener))
        )
      )
  })
}
