import { Host } from "@fgaudo/effect-tea/react"
import { createRoot } from "react-dom/client"
import { view } from "./view.tsx"
import { volume } from "./volume.ts"

const root = document.getElementById("app")
if (root === null) throw new Error("index.html has no #app element")

createRoot(root).render(<Host program={volume} view={view} />)
