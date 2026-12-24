import { start } from "@fgaudo/effect-tea"
import { Draw } from "@fgaudo/effect-tea/react"
import * as Effect from "effect/Effect"
import { createRoot } from "react-dom/client"
import { logCrash } from "../crash.ts"
import { list } from "./list.ts"
import { view } from "./view.tsx"

const root = document.getElementById("app")
if (root === null) throw new Error("index.html has no #app element")

// #region run
const { app, run } = start(list)
createRoot(root).render(<Draw app={app} view={view} />)
Effect.runFork(logCrash(run))
// #endregion run
