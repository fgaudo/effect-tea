// The application, drawn by `Root`: `counter` and `form` are started by their `Host`, and `notes` by the application
// itself, which answers the device's back button from its `App`.
import { type App, start } from "@fgaudo/effect-tea"
import { Draw, type Fork, Host } from "@fgaudo/effect-tea/react"
import * as Effect from "effect/Effect"
import { BackHandler } from "react-native"
import { counter } from "../counter/counter.ts"
import { logCrash } from "../crash.ts"
import { form } from "../form/form.ts"
import { Storage, StorageError } from "../form/storage.ts"
import { type Message as NotesMessage, notes, type ViewModel as NotesViewModel } from "./notes.ts"
import { counterView, formView, notesView } from "./views.tsx"

// A slow storage that refuses "error", to show a failure.
const storage = Storage.of({
  save: (name) =>
    Effect.sleep("500 millis").pipe(
      Effect.andThen(name === "error" ? Effect.fail(new StorageError({ cause: name })) : Effect.void)
    )
})

const fork: Fork<Storage> = (run) => Effect.runFork(Effect.provideService(run, Storage, storage))

// #region back
/**
 * What a press of the device's back button does, as the platform asks at the press whether the app takes it: the
 * message of the view model of the current state is applied, and the press is taken; with none, it goes to the
 * platform, which leaves the app.
 */
export const pressBack = (app: App<NotesViewModel, NotesMessage>) => (): boolean => {
  const viewModel = app.viewModel()
  if (viewModel._tag === "List") return false
  app.dispatch(viewModel.back)
  return true
}

const { app: notesApp, run: notesRun } = start(notes)
// One listener for as long as the program runs: once it has died, a press goes to the platform.
const listener = BackHandler.addEventListener("hardwareBackPress", pressBack(notesApp))
Effect.runFork(
  notesRun.pipe(
    Effect.ensuring(Effect.sync(() => listener.remove())),
    logCrash
  )
)
// #endregion back

// Each `Host` runs its program while it is mounted. A run that dies is reported, and thrown to the nearest error
// boundary, or with none to React Native's handler of an error that nothing caught.
export const Root = () => (
  <>
    <Host program={counter} view={counterView} />
    <Host program={form} view={formView} fork={fork} />
    <Draw app={notesApp} view={notesView} />
  </>
)
