import { start } from "@fgaudo/effect-tea"
import { drawInto } from "@fgaudo/effect-tea/snabbdom"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { pointersOf } from "./pointer.ts"
import { view } from "./view.ts"
import { Pointer, volume } from "./volume.ts"

const root = document.getElementById("app")
if (root === null) throw new Error("index.html has no #app element")

const { app, run } = start(volume)
drawInto(root, { app, view })
Effect.runFork(
  run.pipe(
    Effect.provideService(Pointer, pointersOf(document)),
    // The failure of a program that dies is reported; an interruption is no crash.
    Effect.onError((cause) => (Cause.hasInterruptsOnly(cause) ? Effect.void : Effect.logError(cause)))
  )
)
