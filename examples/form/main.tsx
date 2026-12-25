import { start } from "@fgaudo/effect-tea"
import { Draw } from "@fgaudo/effect-tea/react"
import { record } from "@fgaudo/effect-tea/recorder"
import { drawInto } from "@fgaudo/effect-tea/snabbdom"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import { createRoot } from "react-dom/client"
import { logCrash } from "../crash.ts"
import { form } from "./form.ts"
import { reportOf } from "./session.ts"
import { Storage, StorageError } from "./storage.ts"
import { view as reactView } from "./view-react.tsx"
import { view as snabbdomView } from "./view-snabbdom.ts"

const element = (id: string) => {
  const found = document.getElementById(id)
  if (found === null) throw new Error(`index.html has no #${id} element`)
  return found
}

// A slow storage that refuses "error", to show a failure.
const storage = Storage.of({
  save: (name) =>
    Effect.sleep("500 millis").pipe(
      Effect.andThen(name === "error" ? Effect.fail(new StorageError({ cause: name })) : Effect.void)
    )
})

// #region run
const recorder = record(form)
const { app, run } = start(recorder.program)

// Beside the crash, what led to it: an application sends both to whoever mends it. A run that is stopped died of nothing,
// and has no session here.
const logSession = (cause: Cause.Cause<never>) =>
  Opt.match(recorder.session(cause), {
    onNone: () => Effect.void,
    onSome: (session) => Effect.logError(JSON.stringify(reportOf(form, session)))
  })
Effect.runFork(
  run.pipe(
    Effect.provideService(Storage, storage),
    logCrash,
    Effect.onError(logSession)
  )
)
// #endregion run

// One program, started once and drawn by both renderers over the same handle: what is typed or saved in either is
// drawn by both.
drawInto(element("snabbdom"), { app, view: snabbdomView })
createRoot(element("react")).render(<Draw app={app} view={reactView} />)
