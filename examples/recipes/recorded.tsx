// The panel of one customer, whose crash is reported with the session of its run, whatever panel React has started since.
import { defect, program, ProgramDefect, type ViewModelOf } from "@fgaudo/effect-tea"
import { Host, type View } from "@fgaudo/effect-tea/react"
import { record, type Session } from "@fgaudo/effect-tea/recorder"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import { Component, type ReactNode, useInsertionEffect, useRef } from "react"

export type Customer = Readonly<{ id: string; name: string }>
export type Message = Readonly<{ _tag: "NameTyped"; value: string }> | Readonly<{ _tag: "SaveClicked" }>
type Command = Readonly<{ _tag: "Save"; name: string }>

export class Store extends Context.Service<Store, { readonly save: (name: string) => Effect.Effect<void> }>()(
  "examples/recipes/Store"
) {}

// With two bugs: the first step dies of no name, and `update` of a name taken out.
export const panel = program<{ state: string; message: Message; command: Command; flags: Customer }>().make({
  init: ({ name }) => name === "" ? defect("a customer with no name") : { state: name },
  update: (message) => (name) =>
    message._tag === "SaveClicked"
      ? { state: name, commands: [{ _tag: "Save", name }] }
      : message.value === ""
      ? defect("a name taken out")
      : { state: message.value },
  runCommand: ({ name }) =>
    Effect.flatMap(Effect.service(Store), (store) => store.save(name)).pipe(Effect.as(Opt.none())),
  makeViewModel: (name) => ({ name, typed: { _tag: "NameTyped" }, save: { _tag: "SaveClicked" } }) as const
})

const view: View<ViewModelOf<typeof panel>, Message> = ({ name, save, typed }, dispatch) => (
  <>
    <input value={name} onChange={(event) => dispatch({ ...typed, value: event.target.value })} />
    <button onClick={() => dispatch(save)}>Save</button>
  </>
)

type CrashPageProps = Readonly<{ onCrash: (thrown: unknown) => void; children: ReactNode }>

class CrashPage extends Component<CrashPageProps> {
  override state = { crashed: false }
  static getDerivedStateFromError() {
    return { crashed: true }
  }
  override componentDidCatch(thrown: unknown) {
    this.props.onCrash(thrown)
  }
  override render() {
    return this.state.crashed ? <p>This panel has crashed.</p> : this.props.children
  }
}

type PanelProps = Readonly<{
  customer: Customer
  store: Store["Service"]
  report: (session: Session<typeof panel>) => void
}>

// #region panel
const recorder = record(panel)
// A run that dies is told by the run and by React, with the same defect.
const reported = new WeakSet<ProgramDefect>()

/** The panel of one customer. Give it the `key` that `Host` would have: `<Panel key={customer.id} … />`. */
export const Panel = ({ customer, report, store }: PanelProps) => {
  // `Host` keeps the `fork` of its first render, which would call the `report` of that render: read here, it is the last.
  // React runs this effect before the layout effects and `componentDidCatch` of the same render, which may tell a crash.
  const latest = useRef(report)
  useInsertionEffect(() => {
    latest.current = report
  })
  const crashed = (thrown: unknown) => {
    // What the view threw is no defect of the program, and has no session: an application reports it without one.
    if (!(thrown instanceof ProgramDefect) || reported.has(thrown)) return
    reported.add(thrown)
    Opt.map(recorder.session(thrown), (session) => latest.current(session))
  }
  return (
    <CrashPage onCrash={crashed}>
      <Host
        program={recorder.program}
        options={{ flags: customer }}
        view={view}
        fork={(run) =>
          Effect.runFork(
            run.pipe(
              Effect.provideService(Store, store),
              Effect.onError((cause) => Effect.sync(() => crashed(Cause.squash(cause))))
            )
          )}
      />
    </CrashPage>
  )
}
// #endregion panel
