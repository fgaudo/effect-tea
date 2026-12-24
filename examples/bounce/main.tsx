import { Host } from "@fgaudo/effect-tea/react"
import * as Effect from "effect/Effect"
import * as Queue from "effect/Queue"
import * as Stream from "effect/Stream"
import { createRoot } from "react-dom/client"
import { bounce, Screen } from "./bounce.ts"
import { view } from "./view.tsx"

const root = document.getElementById("app")
if (root === null) throw new Error("index.html has no #app element")

// The instants of the screen's frames, from `requestAnimationFrame`.
const screen = Screen.of({
  frames: Stream.callback<number>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const frame = { id: 0 }
        const next = (now: number) => {
          Queue.offerUnsafe(queue, now)
          frame.id = requestAnimationFrame(next)
        }
        frame.id = requestAnimationFrame(next)
        return frame
      }),
      (frame) => Effect.sync(() => cancelAnimationFrame(frame.id))
    )
  )
})

createRoot(root).render(
  <Host
    program={bounce}
    options={{ flags: { dt: 1000 / 60 } }}
    view={view}
    fork={(run) => Effect.runFork(Effect.provideService(run, Screen, screen))}
  />
)
