import { start } from "@fgaudo/effect-tea"
import { drawInto } from "@fgaudo/effect-tea/snabbdom"
import * as Effect from "effect/Effect"
import { logCrash } from "../crash.ts"
import { view } from "./view.ts"
import { volume } from "./volume.ts"

const root = document.getElementById("app")
if (root === null) throw new Error("index.html has no #app element")

const { app, run } = start(volume)
drawInto(root, { app, view })
Effect.runFork(logCrash(run))
