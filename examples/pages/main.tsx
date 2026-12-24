import { Host } from "@fgaudo/effect-tea/react"
import { createRoot } from "react-dom/client"
import { app } from "./app.ts"
import { view } from "./view.tsx"

const root = document.getElementById("app")
if (root === null) throw new Error("index.html has no #app element")

createRoot(root).render(<Host program={app} view={view} />)
