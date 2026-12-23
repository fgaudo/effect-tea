import { start } from "@fgaudo/effect-tea"
import { drawInto } from "@fgaudo/effect-tea/snabbdom"
import * as Effect from "effect/Effect"
import { logCrash } from "../crash.ts"
import { namedTimers } from "./named-timers.ts"
import { Bell } from "./timer.ts"
import { namedTimersView } from "./view.ts"

const root = document.getElementById("app")
if (root === null) throw new Error("index.html has no #app element")

// #region bell
// A short beep, made with the Web Audio API. A browser may start a sound only as the user acts on the page, and a timer
// ends long after: so the page has one `AudioContext`, which each click resumes, and which stays open for the bell.
const audio = new AudioContext()
document.addEventListener("click", () => void audio.resume())
const bell = Bell.of({
  ring: Effect.sync(() => {
    const tone = audio.createOscillator()
    tone.connect(audio.destination)
    tone.start()
    tone.stop(audio.currentTime + 0.3)
  })
})

const { app, run } = start(namedTimers)
drawInto(root, { app, view: namedTimersView })
Effect.runFork(
  run.pipe(
    Effect.provideService(Bell, bell),
    logCrash
  )
)
// #endregion bell
