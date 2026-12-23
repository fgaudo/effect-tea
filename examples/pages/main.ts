import { start } from "@fgaudo/effect-tea"
import { drawInto } from "@fgaudo/effect-tea/snabbdom"
import * as Effect from "effect/Effect"
import { logCrash } from "../crash.ts"
import { app } from "./app.ts"
import { view } from "./view.ts"

const root = document.getElementById("app")
if (root === null) throw new Error("index.html has no #app element")

const { app: handle, run } = start(app)
drawInto(root, { app: handle, view })
Effect.runFork(logCrash(run))
