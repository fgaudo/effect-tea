// The bridge to React, in a DOM (happy-dom): the tests every bridge passes (`bridge.test_suite.ts`), drawn with `Draw`
// from a program the suite starts, with controlled elements as React's documentation draws them; where React reads the
// model; `Host`; what an application does beside the program, as `docs/records/hosted-react.md` tested it; a view drawn
// alone, as a user's test draws one; one program drawn by React and by snabbdom together; then the premises of the
// bridge on React (`docs/premises.md`).
import {
  type App,
  type Dispatch,
  forwardTo,
  type MessageOf,
  type ModelOf,
  program,
  ProgramDefect,
  reject,
  start,
  type Started,
  type Subscription
} from "@fgaudo/effect-tea"
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Channel from "effect/Channel"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as Opt from "effect/Option"
import {
  act,
  Activity,
  type Attributes,
  Component,
  createElement,
  type ErrorInfo,
  Fragment,
  memo,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  startTransition,
  StrictMode,
  Suspense,
  use,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  useTransition
} from "react"
import type { Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { h } from "snabbdom"
import { counter, type Message as CounterMessage, type Model as CounterModel } from "../examples/counter/counter.ts"
import { view as counterView } from "../examples/counter/view-react.tsx"
import { Draft, form, type Message as FormMessage, type Model as FormModel } from "../examples/form/form.ts"
import { Storage } from "../examples/form/storage.ts"
import { view as formView } from "../examples/form/view-react.tsx"
import { view as snabbdomFormView } from "../examples/form/view-snabbdom.ts"
import type { Message as VolumeMessage, Model as VolumeModel } from "../examples/volume/volume.ts"
import { type Recorder, recorderKey } from "../src/recording.ts"
import {
  type Bridge,
  bridgeTests,
  button,
  type controls,
  desk,
  type Dictation,
  type draft,
  drawing,
  type DrawInto,
  element,
  forked,
  type gated,
  holdFrames,
  lid,
  lock,
  note,
  scheduler,
  settle,
  setValue,
  state,
  type steps,
  stop,
  type
} from "./bridge.test_suite.ts"
import type { Fork, HostProps, View } from "./react.ts"
import { drawInto as drawWithSnabbdom } from "./snabbdom.ts"

// React DOM reads the DOM when it is loaded: the bridge and React DOM are loaded once there is one.
let bridge: typeof import("./react.ts")
let flushSync: typeof import("react-dom").flushSync
let createPortal: typeof import("react-dom").createPortal
let createRoot: typeof import("react-dom/client").createRoot
let hydrateRoot: typeof import("react-dom/client").hydrateRoot

beforeAll(async () => {
  GlobalRegistrator.register()
  holdFrames()
  bridge = await import("./react.ts")
  const reactDom = await import("react-dom")
  flushSync = reactDom.flushSync
  createPortal = reactDom.createPortal
  const client = await import("react-dom/client")
  createRoot = client.createRoot
  hydrateRoot = client.hydrateRoot
})

afterAll(() => GlobalRegistrator.unregister())

// React asks the environment to say it acts, and only for the call.
const acting = async (work: () => void | Promise<void>) => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  try {
    await act(work)
  } finally {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false })
  }
}

// The roots a test made: unmounted after it, inside `act`. Unmounted, a `Host` interrupts its run, which `settle` lets
// through.
const roots: Array<Root> = []

// What reached `reportError` that no test took: a test that awaits a report puts its own in its place. Bun's own fails
// the test it is called in, and runs the tests after it inside the call, there inside the `act` and the commit that
// reported, which never end: such a report fails its test once the test has ended instead.
const unexpected: Array<unknown> = []
const bunReportError = globalThis.reportError
beforeAll(() => {
  globalThis.reportError = (error) => void unexpected.push(error)
})
afterAll(() => {
  globalThis.reportError = bunReportError
})

// The suite's `stop` ends the runs forked with `forked` and stops the bridges kept with `drawing`, the suite's and this
// file's.
afterEach(async () => {
  await acting(stop)
  for (const root of roots.splice(0)) await acting(() => root.unmount())
  settle()
  expect(unexpected.splice(0)).toEqual([])
})

// What a handler scheduled, or a notice from outside React: React renders it in a microtask, which `flushSync` takes
// at once.
const drawn = () => flushSync(() => {})

/** The data of a controlled text field, as React's documentation draws one: `value`, and `onChange`. */
// A controlled text field: its value is the model's, and `send` sends what is typed, the message its model holds
// filled with the text that the element holds.
const field = (value: string, send: (value: string) => void) => ({
  value,
  onChange: (event: { target: { value: string } }) => send(event.target.value)
})

const drawButton = (text: string, onClick: () => void) => createElement("button", { type: "button", onClick }, text)

// The suite starts the program itself: `Draw` draws its `App`, in a React root of its own, which the stop unmounts.
const drawInto: DrawInto<ReactNode> = <Model, Message>(
  root: HTMLElement,
  { app, view }: { readonly app: App<Model, Message>; readonly view: View<Model, Message> }
) => {
  const reactRoot = createRoot(root)
  flushSync(() => reactRoot.render(createElement(bridge.Draw<Model, Message>, { app, view })))
  return () => reactRoot.unmount()
}

// `Draw` in a root the test made, which the test unmounts.
const drawIn = <Model, Message>(root: Root, view: View<Model, Message>) => (app: App<Model, Message>) =>
  flushSync(() => root.render(createElement(bridge.Draw<Model, Message>, { app, view })))

const DraftView = (
  { model, dispatch }: Readonly<{ model: ModelOf<typeof draft>; dispatch: Dispatch<MessageOf<typeof draft>> }>
): ReactNode =>
  createElement(
    "form",
    null,
    createElement("input", field(model.text, (value) => dispatch({ ...model.typed, value }))),
    drawButton("Send", () => dispatch("SendClicked")),
    drawButton("Discard", () => dispatch("DiscardClicked")),
    drawButton("Keep", () => dispatch("Kept")),
    drawButton("Undo", () => dispatch("Undone")),
    createElement("output", null, model.text)
  )

const deskView: View<ModelOf<typeof desk>, MessageOf<typeof desk>> = (model, dispatch) =>
  createElement(
    "main",
    null,
    createElement(DraftView, { model: model.draft, dispatch: forwardTo(dispatch, "Draft") }),
    createElement("ul", null, ...model.sent.map((text, index) => createElement("li", { key: index }, text)))
  )

const volumeView: View<VolumeModel, VolumeMessage> = ({ ringer: { hears, level } }, dispatch) =>
  createElement(
    "main",
    null,
    createElement(
      "div",
      {
        className: "track ringer",
        ...(hears._tag === "Press"
          ? {
            onPointerDown: ({ clientX, currentTarget, pointerId }: ReactPointerEvent<HTMLDivElement>) => {
              const { left, width } = currentTarget.getBoundingClientRect()
              dispatch({ ...hears.press, pointerId, clientX, left, width })
            }
          }
          : hears._tag === "Drag"
          ? {
            onPointerMove: ({ buttons, clientX, pointerId }: ReactPointerEvent) =>
              dispatch({ ...hears.move, pointerId, clientX, buttons }),
            onLostPointerCapture: ({ pointerId }: ReactPointerEvent) => dispatch({ ...hears.end, pointerId })
          }
          : {})
      },
      createElement("div", { className: "fill", style: { width: `${level}%` } })
    ),
    createElement("output", { className: "ringer" }, String(level))
  )

type NoteModel = ModelOf<typeof note>
type NoteMessage = MessageOf<typeof note>

const noteView: View<NoteModel, NoteMessage> = (model, dispatch) =>
  createElement("main", null, createElement("input", field(model.note, (value) => dispatch({ ...model.typed, value }))))

// The control listens to the source in an effect, and puts each result into the element as a key is.
const Dictated = (
  { model, dispatch, source }: Readonly<{ model: NoteModel; dispatch: Dispatch<NoteMessage>; source: Dictation }>
): ReactNode => {
  const [input, setInput] = useState<HTMLInputElement | null>(null)
  useEffect(() => (input === null ? undefined : source.listen((text) => type(input, text))), [input, source])
  return createElement("input", { ...field(model.note, (value) => dispatch({ ...model.typed, value })), ref: setInput })
}

const dictatedView = (source: Dictation): typeof noteView => (model, dispatch) =>
  createElement("main", null, createElement(Dictated, { model, dispatch, source }))

const lidView: View<ModelOf<typeof lid>, MessageOf<typeof lid>> = (model, dispatch) =>
  model._tag === "Opened"
    ? createElement(
      "main",
      null,
      createElement("input", field(model.note, (value) => dispatch({ ...model.typed, value }))),
      drawButton("Close", () => dispatch(model.close)),
      createElement("output", null, model.note)
    )
    : createElement(
      "main",
      null,
      createElement("input", { value: "Closed", readOnly: true }),
      drawButton("Open", () => dispatch(model.open))
    )

const stepsView: View<ModelOf<typeof steps>, MessageOf<typeof steps>> = (model, dispatch) =>
  createElement(
    "main",
    null,
    createElement("input", field(model.text, (value) => dispatch({ ...model.typed, value }))),
    model._tag === "First" ? drawButton("Next", () => dispatch(model.next)) : null,
    createElement("output", null, model.text)
  )

const lockView: View<ModelOf<typeof lock>, MessageOf<typeof lock>> = (model, dispatch) =>
  createElement(
    "main",
    null,
    createElement("input", field(model.text, (value) => dispatch({ ...model.typed, value }))),
    model._tag === "Open" ? drawButton("Lock", () => dispatch(model.lock)) : null,
    createElement("output", null, model.text)
  )

const checkbox = (checked: boolean, send: (value: boolean) => void) =>
  createElement("input", {
    type: "checkbox",
    checked,
    onChange: (event: { target: { checked: boolean } }) => send(event.target.checked)
  })

const controlsView: View<ModelOf<typeof controls>, MessageOf<typeof controls>> = (model, dispatch) =>
  createElement(
    "main",
    null,
    createElement("textarea", field(model.notes, (value) => dispatch({ ...model.notesTyped, value }))),
    createElement(
      "select",
      field(model.choice, (value) => dispatch({ ...model.choiceChosen, value })),
      createElement("option", { value: "tea" }, "Tea"),
      createElement("option", { value: "coffee" }, "Coffee"),
      createElement("option", { value: "water" }, "Water")
    ),
    checkbox(model.agreed, (value) => dispatch({ ...model.agreedChecked, value })),
    createElement("input", {
      type: "range",
      ...field(model.level, (value) => dispatch({ ...model.levelMoved, value }))
    })
  )

const radio = (value: string, chosen: string, send: (value: string) => void) =>
  createElement("input", {
    type: "radio",
    name: "size",
    value,
    checked: value === chosen,
    onChange: (event: { target: { value: string } }) => send(event.target.value)
  })

const gatedView: View<ModelOf<typeof gated>, MessageOf<typeof gated>> = (model, dispatch) =>
  createElement(
    "main",
    null,
    controlsView(model, dispatch),
    radio("small", model.size, (value) => dispatch({ ...model.sizeChosen, value })),
    radio("large", model.size, (value) => dispatch({ ...model.sizeChosen, value })),
    model.freeze === undefined ? null : drawButton("Freeze", () => dispatch("Frozen"))
  )

const react: Bridge<ReactNode> = {
  drawInto,
  drawn: async () => drawn(),
  views: {
    counter: counterView,
    form: formView,
    desk: deskView,
    volume: volumeView,
    note: noteView,
    dictated: dictatedView,
    lid: lidView,
    steps: stepsView,
    lock: lockView,
    controls: controlsView,
    gated: gatedView
  }
}

bridgeTests(react)

const page = () => {
  document.body.innerHTML = "<div id=\"app\"></div><div id=\"aside\"></div>"
  return element<HTMLElement>("#app")
}

const rootIn = (into: HTMLElement) => {
  const root = createRoot(into)
  roots.push(root)
  return root
}

const unmount = async (root: Root) => {
  roots.splice(roots.indexOf(root), 1)
  await acting(() => root.unmount())
  settle()
}

// Draws a program that was started with `Draw` into a root of its own, and runs it.
const drawRun = <Model, Message>({ app, run }: Started<Model, Message>, view: View<Model, Message>) => {
  drawIn(rootIn(page()), view)(app)
  forked(run)
  settle()
}

// The stack on which React reads the model: the run makes a model as it is read, once for each state.
describe("where React reads the model under Draw", () => {
  test("a new state's model is made in the notice, on the stack of whoever sent the message, and not again", () => {
    const made: Array<string> = []
    let sending = false
    const counted = program<{ state: Readonly<{ count: number }>; message: "Increment"; model: number }>().make({
      init: { state: { count: 0 } },
      update: () => (held) => ({ state: { count: held.count + 1 } }),
      makeModel: ({ count }) => {
        made.push(sending ? `${count} while sending` : `${count} after`)
        return count
      }
    })
    const { app, run } = start(counted)
    drawRun({ app, run }, (count, dispatch) => drawButton(String(count), () => dispatch("Increment")))
    expect(made).toEqual(["0 after"])
    sending = true
    app.dispatch("Increment")
    sending = false
    drawn()
    expect(element("button").textContent).toBe("1")
    expect(made).toEqual(["0 after", "1 while sending"])
  })
})

const heldFork: Fork<never> = (effect) => Effect.runFork(effect, { scheduler })

const withStorage = (storage: Storage["Service"]): Fork<Storage> => (effect) =>
  heldFork(effect.pipe(Effect.provideService(Storage, storage)))

// `createElement` does not infer the types of a generic component, as JSX does: a function of its props does.
const host = <
  State,
  Model,
  Message,
  Command = never,
  CommandServices = never,
  SubscriptionServices = never,
  Flags = never,
  Key = never,
  External = never,
  Event = never
>(
  props:
    & HostProps<State, Model, Message, Command, CommandServices, SubscriptionServices, Flags, Key, External, Event>
    & Attributes
) =>
  createElement(
    bridge.Host<
      State,
      Model,
      Message,
      Command,
      CommandServices,
      SubscriptionServices,
      Flags,
      Key,
      External,
      Event
    >,
    props
  )

const hostInto = async (node: ReactNode, into = page()) => {
  const root = rootIn(into)
  await acting(() => root.render(node))
  return root
}

// Lets the run that `Host` forked start the effects of its first state, inside `act`: what `Host` sets as the run goes,
// outside any event of React's, React renders in a lane of its own.
const started = () => acting(() => settle())

// A note's Host, which records what it draws with.
const hostNote = (view: View<NoteModel, NoteMessage> = noteView) => {
  let last: Readonly<{ model: NoteModel; dispatch: Dispatch<NoteMessage> }> | undefined
  const node = host({
    program: note,
    fork: heldFork,
    view: (model, dispatch) => {
      last = { model, dispatch }
      return view(model, dispatch)
    }
  })
  const current = () => {
    if (last === undefined) throw new Error("Nothing is drawn")
    return last
  }
  return { node, note: () => current().model.note, send: (message: NoteMessage) => current().dispatch(message) }
}

// A promise, and what settles it: a witness a test awaits.
const witness = <A>() => {
  let settled: (value: A) => void = () => {}
  const promise = new Promise<A>((resolve) => {
    settled = resolve
  })
  return { promise, settled }
}

// An error boundary, which draws "Crashed" once it has caught what a render threw.
class Boundary extends Component<Readonly<{ children: ReactNode }>, Readonly<{ caught: unknown }>> {
  override state: Readonly<{ caught: unknown }> = { caught: undefined }
  static getDerivedStateFromError(caught: unknown) {
    return { caught }
  }
  override componentDidCatch(_: unknown, __: ErrorInfo) {}
  override render() {
    return this.state.caught === undefined ? this.props.children : createElement("p", null, "Crashed")
  }
}

describe("Host", () => {
  test("draws the first model in the render that mounts it, before its run is forked", async () => {
    const order: Array<string> = []
    await hostInto(host({
      program: counter,
      fork: (effect) => {
        order.push("forked")
        return heldFork(effect)
      },
      view: (model, dispatch) => {
        order.push(`drawn ${model.count}`)
        return counterView(model, dispatch)
      }
    }))
    expect(order).toEqual(["drawn 0", "forked"])
    expect(element("output").textContent).toBe("0")
    await started()
    button("+").click()
    drawn()
    expect(element("output").textContent).toBe("1")
  })

  // No effect runs on a server: the program is started, by plain code, and never run.
  test("on a server, renderToString draws the first model, and starts nothing of init", () => {
    const loads = program<{ state: Readonly<{ loaded: number }>; message: "Loaded"; command: "Load" }>()
    const commands: Array<string> = []
    const loading = loads.make({
      init: { state: { loaded: 7 }, commands: ["Load"] },
      update: () => (held) => ({ state: { loaded: held.loaded + 1 } }),
      runCommand: () => Effect.sync(() => void commands.push("started")).pipe(Effect.as(Opt.none())),
      makeModel: (held) => held
    })
    const html = renderToString(host({
      program: loading,
      view: (model) => createElement("output", null, model.loaded)
    }))
    expect(html).toBe("<output>7</output>")
    expect(commands).toEqual([])
    const { app } = start(loading)
    expect(renderToString(createElement(bridge.Draw<Readonly<{ loaded: number }>, "Loaded">, {
      app,
      view: (model) => createElement("output", null, model.loaded)
    }))).toBe("<output>7</output>")
  })

  test("starts the program with the options of its first render", async () => {
    const applied: Array<CounterMessage> = []
    const ignored: Array<CounterMessage> = []
    const node = (onApplied: (message: CounterMessage) => undefined) =>
      host({
        program: counter,
        options: { onApplied: ({ message }) => onApplied(message) },
        fork: heldFork,
        view: counterView
      })
    const root = await hostInto(node((message) => void applied.push(message)))
    await started()
    await acting(() => root.render(node((message) => void ignored.push(message))))
    button("+").click()
    drawn()
    expect([applied, ignored]).toEqual([["Increment"], []])
  })

  test("interrupts the run as it unmounts, and the run releases what it holds", async () => {
    const ended: Array<string> = []
    const root = await hostInto(host({
      program: counter,
      fork: (effect) => heldFork(effect.pipe(Effect.onInterrupt(() => Effect.sync(() => ended.push("run"))))),
      view: counterView
    }))
    await started()
    expect(ended).toEqual([])
    await unmount(root)
    expect(ended).toEqual(["run"])
    expect(element("#app").childElementCount).toBe(0)
  })

  test("interrupts the fiber that fork returns as it unmounts, which the application may await", async () => {
    const forked: Array<Fiber.Fiber<void, unknown>> = []
    const root = await hostInto(host({
      program: counter,
      fork: (effect) => {
        const fiber = heldFork(effect)
        forked.push(fiber)
        return fiber
      },
      view: counterView
    }))
    await started()
    await unmount(root)
    expect(forked).toHaveLength(1)
    const exit = await Effect.runPromise(Fiber.await(forked[0]!))
    expect(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)).toBe(true)
  })

  test("a new key starts the program anew, from the init of the props of that render", async () => {
    const node = (key: string, program: typeof counter) => host({ key, program, fork: heldFork, view: counterView })
    const later = { ...counter, init: { state: { count: 5 } } }
    const root = await hostInto(node("first", counter))
    await started()
    button("+").click()
    drawn()
    expect(element("output").textContent).toBe("1")
    await acting(() => root.render(node("first", later)))
    expect(element("output").textContent).toBe("1")
    await acting(() => root.render(node("second", later)))
    await started()
    expect(element("output").textContent).toBe("5")
    button("+").click()
    drawn()
    expect(element("output").textContent).toBe("6")
  })

  test("starts a program with flags from the flags of its first render, and draws its first model from them", async () => {
    const node = (flags: "Opened" | "Closed") =>
      host({ program: lid, options: { flags }, fork: heldFork, view: lidView })
    const root = await hostInto(node("Opened"))
    expect(element<HTMLInputElement>("input").value).toBe("draft")
    await started()
    await acting(() => root.render(node("Closed")))
    expect([element<HTMLInputElement>("input").value, button("Close").textContent]).toEqual(["draft", "Close"])
  })

  // React's `<Activity>` destroys the effects of what it hides, and creates them again as it shows it (react.dev,
  // "<Activity>"), keeping the state of its components: `Host`'s `App` stays, of a run that has ended, until the new
  // run gives its own.
  test("hidden by Activity, the run ends; shown again, the program starts from init", async () => {
    const ended: Array<string> = []
    const node = (mode: "visible" | "hidden") =>
      createElement(Activity, {
        mode,
        children: host({
          program: counter,
          fork: (effect) => heldFork(effect.pipe(Effect.onInterrupt(() => Effect.sync(() => ended.push("run"))))),
          view: counterView
        })
      })
    const root = await hostInto(node("visible"))
    await started()
    button("+").click()
    drawn()
    expect(element("output").textContent).toBe("1")
    await acting(() => root.render(node("hidden")))
    settle()
    expect(ended).toEqual(["run"])
    await acting(() => root.render(node("visible")))
    await started()
    expect(element("output").textContent).toBe("0")
  })

  // As where the user's click shows a part that a transition has just hidden: React runs the cleanup and the effect
  // together.
  test("hidden by Activity and shown again in one task, the run goes on, with its state", async () => {
    let forks = 0
    const fork: Fork<never> = (effect) => {
      forks += 1
      return heldFork(effect)
    }
    const node = (mode: "visible" | "hidden") =>
      createElement(Activity, { mode, children: host({ program: counter, fork, view: counterView }) })
    const root = await hostInto(node("visible"))
    await started()
    await acting(() => button("+").click())
    await acting(() => {
      flushSync(() => root.render(node("hidden")))
      flushSync(() => root.render(node("visible")))
    })
    await started()
    await acting(() => button("+").click())
    expect([forks, element("output").textContent]).toEqual([1, "2"])
  })

  test("mounted and unmounted in one task, it runs its program, and interrupts it at once", async () => {
    const runs: Array<string> = []
    const root = rootIn(page())
    await acting(() => {
      flushSync(() =>
        root.render(host({
          program: counter,
          fork: (effect) => {
            runs.push("forked")
            return Effect.runFork(effect.pipe(Effect.onExit(() => Effect.sync(() => runs.push("ended")))))
          },
          view: counterView
        }))
      )
      flushSync(() => root.render(null))
    })
    await started()
    expect(runs).toEqual(["forked", "ended"])
  })

  test("shown by Activity and hidden again in one task, it starts no program anew", async () => {
    let forks = 0
    const node = (mode: "visible" | "hidden") =>
      createElement(Activity, {
        mode,
        children: host({
          program: counter,
          fork: (effect) => {
            forks += 1
            return heldFork(effect)
          },
          view: counterView
        })
      })
    const root = await hostInto(node("visible"))
    await started()
    await acting(() => root.render(node("hidden")))
    await acting(() => {
      flushSync(() => root.render(node("visible")))
      flushSync(() => root.render(node("hidden")))
    })
    expect(forks).toBe(1)
  })

  test("starts the run with the fork of the render that started the program, though another came since", async () => {
    const forks: Array<string> = []
    const Page = (): ReactNode => {
      const [name, setName] = useState("first")
      useLayoutEffect(() => setName("second"), [])
      return host({
        program: counter,
        fork: (effect) => {
          forks.push(name)
          return heldFork(effect)
        },
        view: counterView
      })
    }
    await hostInto(createElement(Page))
    await started()
    expect(forks).toEqual(["first"])
  })

  test("shown again by Activity, starts the run with the fork of the last render", async () => {
    const forks: Array<string> = []
    const forkedBy = (name: string): Fork<never> => (effect) => {
      forks.push(name)
      return heldFork(effect)
    }
    const node = (mode: "visible" | "hidden", fork: Fork<never>) =>
      createElement(Activity, { mode, children: host({ program: counter, fork, view: counterView }) })
    const root = await hostInto(node("visible", forkedBy("first")))
    await started()
    await acting(() => root.render(node("visible", forkedBy("second"))))
    await acting(() => root.render(node("hidden", forkedBy("second"))))
    settle()
    await acting(() => root.render(node("visible", forkedBy("second"))))
    await started()
    expect(forks).toEqual(["first", "second"])
  })

  test("shown again by Activity, starts anew the program of the last render", async () => {
    const node = (mode: "visible" | "hidden", program: typeof counter) =>
      createElement(Activity, { mode, children: host({ program, fork: heldFork, view: counterView }) })
    const later = { ...counter, init: { state: { count: 5 } } }
    const root = await hostInto(node("visible", counter))
    await started()
    await acting(() => root.render(node("visible", later)))
    await acting(() => root.render(node("hidden", later)))
    settle()
    await acting(() => root.render(node("visible", later)))
    await started()
    expect(element("output").textContent).toBe("5")
  })

  test("shown again by Activity, starts the program anew with the options of the last render", async () => {
    const applied: Array<string> = []
    const node = (mode: "visible" | "hidden", name: string) =>
      createElement(Activity, {
        mode,
        children: host({
          program: counter,
          options: { onApplied: () => void applied.push(name) },
          fork: heldFork,
          view: counterView
        })
      })
    const root = await hostInto(node("visible", "first"))
    await started()
    await acting(() => root.render(node("visible", "second")))
    await acting(() => root.render(node("hidden", "second")))
    settle()
    await acting(() => root.render(node("visible", "second")))
    await started()
    button("+").click()
    drawn()
    expect([applied, element("output").textContent]).toEqual([["second"], "1"])
  })

  // Never called: what the compiler refuses.
  test("the types ask for a fork whenever the run needs services, and for a view of the program's model", () => {
    // @ts-expect-error a run that needs services is given the fork that provides them
    const unforked = () => host({ program: form, view: formView })
    // @ts-expect-error a view of another program's model
    const misdrawn = () => host({ program: counter, view: formView })
    expect([unforked, misdrawn]).toHaveLength(2)
  })

  // Never called: what the compiler refuses.
  test("the types ask for options with flags exactly when the program has flags", () => {
    // @ts-expect-error a program with flags is started with them
    const unflagged = () => host({ program: lid, view: lidView })
    // @ts-expect-error a program with no flags is given none
    const flagged = () => host({ program: counter, options: { flags: 1 }, view: counterView })
    expect([unflagged, flagged]).toHaveLength(2)
  })

  test("the program's services come from the runtime the application gives", async () => {
    const saved: Array<string> = []
    const runtime = ManagedRuntime.make(
      Layer.succeed(Storage, Storage.of({ save: (name) => Effect.sync(() => void saved.push(name)) }))
    )
    await hostInto(host({
      program: form,
      fork: (effect) => runtime.runFork(effect, { scheduler }),
      view: formView
    }))
    await started()
    type(element<HTMLInputElement>("input"), "Ada")
    button("Save").click()
    settle()
    drawn()
    expect(saved).toEqual(["Ada"])
    expect(element("li").textContent).toBe("Ada")
    await runtime.dispose()
  })

  test("a dispatch, and each dispatch of forwardTo, is the very same function in every render", async () => {
    const dispatches = new Set<unknown>()
    const forwarded = new Set<unknown>()
    await hostInto(host({
      program: desk,
      fork: heldFork,
      view: (model, dispatch) => {
        dispatches.add(dispatch)
        forwarded.add(forwardTo(dispatch, "Draft"))
        return deskView(model, dispatch)
      }
    }))
    await started()
    for (const text of ["A", "Ad", "Ada"]) {
      type(element<HTMLInputElement>("input"), text)
      drawn()
    }
    expect(element<HTMLInputElement>("input").value).toBe("Ada")
    expect([dispatches.size, forwarded.size]).toEqual([1, 1])
  })

  test("a form typed into and saved, its answer drawn once React renders the notice", async () => {
    await hostInto(
      host({ program: form, fork: withStorage(Storage.of({ save: () => Effect.void })), view: formView })
    )
    await started()
    const input = element<HTMLInputElement>("input")
    type(input, "Ada")
    expect(input.value).toBe("Ada")
    button("Save").click()
    settle()
    drawn()
    expect([input.value, element("li").textContent]).toEqual(["", "Ada"])
  })

  describe("a run that dies", () => {
    type Broken = Readonly<{ broken: "Broke" }>
    const fragile = program<{ state: Readonly<{ count: number }>; model: Broken; message: "Broke" }>().make({
      init: { state: { count: 0 } },
      update: () => () => {
        throw new Error("An update that cannot apply")
      },
      makeModel: () => ({ broken: "Broke" })
    })

    const breakIn = (fork: Fork<never>) =>
      host({
        program: fragile,
        fork,
        view: (model, dispatch) => drawButton("Break", () => dispatch(model.broken))
      })

    test("gives its ProgramDefect to reportError, and throws it as Host renders, for the nearest error boundary", async () => {
      const caught = witness<unknown>()
      const reported: Array<unknown> = []
      const reportError = globalThis.reportError
      globalThis.reportError = (error) => void reported.push(error)
      try {
        const root = createRoot(page(), { onCaughtError: (error) => caught.settled(error) })
        roots.push(root)
        await acting(() => root.render(createElement(Boundary, null, breakIn(heldFork))))
        await started()
        // The defect is recorded in the dispatch, never thrown to the handler, and the run ends with it. Inside `act`:
        // Host sets its state from a fiber, and React's own scheduler, loaded under the DOM of the first file of the
        // tests that imported React, would never run it outside `act` once that DOM is gone.
        await acting(() => {
          button("Break").click()
          settle()
        })
        const error = await caught.promise
        expect(element("#app").textContent).toBe("Crashed")
        expect(error).toBeInstanceOf(ProgramDefect)
        expect(error).toMatchObject({ where: "update" })
        await unmount(root)
        expect([reported.length, reported[0] === error]).toEqual([1, true])
      } finally {
        globalThis.reportError = reportError
      }
    })

    // The fork dies once more as the run ends: the cause it ends with holds two defects.
    test("reports and throws Cause.squash of what the run ended with, one defect of a cause that holds two", async () => {
      const caught = witness<unknown>()
      const released = new Error("A release that cannot complete")
      let fiber: Fiber.Fiber<void, unknown> | undefined
      const reported: Array<unknown> = []
      const reportError = globalThis.reportError
      globalThis.reportError = (error) => void reported.push(error)
      try {
        const root = createRoot(page(), { onCaughtError: (error) => caught.settled(error) })
        roots.push(root)
        await acting(() =>
          root.render(createElement(
            Boundary,
            null,
            breakIn((effect) => {
              fiber = heldFork(effect.pipe(Effect.ensuring(Effect.die(released))))
              return fiber
            })
          ))
        )
        await started()
        await acting(() => {
          button("Break").click()
          settle()
        })
        const error = await caught.promise
        const exit = fiber === undefined ? undefined : await Effect.runPromise(Fiber.await(fiber))
        if (exit === undefined || !Exit.isFailure(exit)) throw new Error("The run did not die")
        expect(exit.cause.reasons.map((reason) => reason._tag)).toEqual(["Die", "Die"])
        expect(error).toBe(Cause.squash(exit.cause))
        expect(error).toMatchObject({ where: "update" })
        expect([reported.length, reported[0] === error]).toEqual([1, true])
      } finally {
        globalThis.reportError = reportError
      }
    })

    // The fiber `fork` returns may fail where the run itself cannot: what it fails with is thrown as a defect is.
    test("a run that fails reports what it failed with, and throws it as Host renders, for the nearest error boundary", async () => {
      const caught = witness<unknown>()
      const failed = new Error("A fork that fails")
      const reported: Array<unknown> = []
      const reportError = globalThis.reportError
      globalThis.reportError = (error) => void reported.push(error)
      try {
        const root = createRoot(page(), { onCaughtError: (error) => caught.settled(error) })
        roots.push(root)
        await acting(() =>
          root.render(createElement(
            Boundary,
            null,
            host({
              program: counter,
              fork: (effect) => Effect.runFork(Effect.raceFirst(effect, Effect.fail(failed)), { scheduler }),
              view: counterView
            })
          ))
        )
        await started()
        expect(await caught.promise).toBe(failed)
        expect(element("#app").textContent).toBe("Crashed")
        expect([reported.length, reported[0]]).toEqual([1, failed])
      } finally {
        globalThis.reportError = reportError
      }
    })

    // The application handles the defect in the fiber it forks: `Host` sees a run that ended well.
    test("what the application handles around the run is not thrown or reported again", async () => {
      const handled = witness<void>()
      let fiber: Fiber.Fiber<void, unknown> | undefined
      const caught: Array<unknown> = []
      const root = createRoot(page(), { onCaughtError: (error) => void caught.push(error) })
      roots.push(root)
      await acting(() =>
        root.render(createElement(
          Boundary,
          null,
          breakIn((effect) => {
            fiber = heldFork(effect.pipe(Effect.catchCause(() => Effect.sync(() => handled.settled()))))
            return fiber
          })
        ))
      )
      await started()
      await acting(() => {
        button("Break").click()
        settle()
      })
      await handled.promise
      if (fiber !== undefined) await Effect.runPromise(Fiber.await(fiber))
      await acting(async () => {})
      expect(caught).toEqual([])
      expect(button("Break")).toBeDefined()
    })

    // The release of a subscription dies as `Host` unmounts and interrupts the fiber `fork` returns. An interrupted
    // fiber cannot recover from what it ends with, so the application runs the program in a fiber of its own,
    // interrupts it as its fiber is, and handles how it ended.
    test("what the application handles around the run is not reported once Host has unmounted", async () => {
      const reported: Array<unknown> = []
      const reportError = globalThis.reportError
      globalThis.reportError = (error) => void reported.push(error)
      try {
        const handled: Array<boolean> = []
        let fiber: Fiber.Fiber<void, unknown> | undefined
        const released = new Error("A release that cannot complete")
        const root = await hostInto(host({
          program: {
            ...counter,
            subscriptions: () => ["held" as const],
            listen: () =>
              Channel.unwrap(
                Effect.acquireRelease(Effect.void, () => Effect.die(released)).pipe(Effect.as(Channel.never))
              )
          },
          fork: (effect) => {
            const running = heldFork(effect)
            const ended = Effect.andThen(Fiber.interrupt(running), Fiber.await(running))
            fiber = heldFork(
              Fiber.await(running).pipe(
                Effect.onInterrupt(() =>
                  Effect.flatMap(
                    ended,
                    (exit) => Effect.sync(() => void handled.push(Exit.isFailure(exit) && Cause.hasDies(exit.cause)))
                  )
                ),
                Effect.asVoid
              )
            )
            return fiber
          },
          view: counterView
        }))
        await started()
        await unmount(root)
        if (fiber !== undefined) await Effect.runPromise(Fiber.await(fiber))
        // A window of absence: nothing a correct run does tells that `Host` reported nothing, so the test waits a turn
        // once the run has ended.
        await new Promise((resolve) => setTimeout(resolve, 0))
        expect([handled, reported]).toEqual([[true], []])
      } finally {
        globalThis.reportError = reportError
      }
    })

    // React calls the view as it renders: what it throws is React's error, not a defect of the program.
    test("a view that throws reaches the nearest error boundary, which unmounts Host and interrupts the run", async () => {
      const ended: Array<string> = []
      const caught = witness<unknown>()
      const thrown = new Error("A view that cannot draw")
      const root = createRoot(page(), { onCaughtError: (error) => caught.settled(error) })
      roots.push(root)
      await acting(() =>
        root.render(createElement(
          Boundary,
          null,
          host({
            program: counter,
            fork: (effect) =>
              heldFork(effect.pipe(Effect.onExit((exit) =>
                Effect.sync(() =>
                  ended.push(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause) ? "interrupted" : "other")
                )
              ))),
            view: (model, dispatch) => {
              if (model.count > 0) {
                throw thrown
              }
              return counterView(model, dispatch)
            }
          })
        ))
      )
      await started()
      await acting(() => button("+").click())
      expect(await caught.promise).toBe(thrown)
      settle()
      expect(element("#app").textContent).toBe("Crashed")
      expect(ended).toEqual(["interrupted"])
    })

    // No model was drawn before it: React's render throws it to the boundary, `Host` never mounts, and nothing runs.
    test("a first model that throws reaches the nearest error boundary, and the run never starts", async () => {
      const thrown = new Error("A first model that cannot be made")
      const forked: Array<unknown> = []
      const caught: Array<unknown> = []
      const root = createRoot(page(), { onCaughtError: (error) => void caught.push(error) })
      roots.push(root)
      await acting(() =>
        root.render(createElement(
          Boundary,
          null,
          host({
            program: {
              ...counter,
              makeModel: () => {
                throw thrown
              }
            },
            fork: (effect) => {
              forked.push(effect)
              return heldFork(effect)
            },
            view: counterView
          })
        ))
      )
      await started()
      expect(element("#app").textContent).toBe("Crashed")
      expect([caught.length, (caught[0] as ProgramDefect).where, forked.length]).toEqual([1, "render", 0])
    })

    // React reads the model in the notice and as it renders. Found by the review of the bridges before 0.8.0: the
    // defect `model()` threw reached the boundary from React's render, which unmounted `Host`, and the run, whose end
    // waits for a release, died of that very defect once `Host` had unmounted. Now `Host` draws the last model that did
    // not throw until the run has ended, and tells the defect then, as any death.
    test("a makeModel that throws reaches the nearest error boundary once the run has ended, and is reported once", async () => {
      const thrown = new Error("A model that cannot be made")
      const gate = Deferred.makeUnsafe<void>()
      const shaky = {
        ...counter,
        subscriptions: () => ["held" as const],
        listen: () =>
          Channel.unwrap(
            Effect.acquireRelease(Effect.void, () => Deferred.await(gate)).pipe(Effect.as(Channel.never))
          ),
        makeModel: (state: Parameters<typeof counter.makeModel>[0]) => {
          if (state.count > 0) throw thrown
          return counter.makeModel(state)
        }
      }
      const caught: Array<unknown> = []
      const reported: Array<unknown> = []
      const reportError = globalThis.reportError
      globalThis.reportError = (error) => void reported.push(error)
      try {
        const root = createRoot(page(), { onCaughtError: (error) => void caught.push(error) })
        roots.push(root)
        let fiber: Fiber.Fiber<void, unknown> | undefined
        await acting(() =>
          root.render(createElement(
            Boundary,
            null,
            host({
              program: shaky,
              fork: (effect) => {
                fiber = heldFork(effect)
                return fiber
              },
              view: counterView
            })
          ))
        )
        await started()
        const before = element("#app").textContent
        await acting(() => button("+").click())
        expect([element("#app").textContent, caught, reported]).toEqual([before, [], []])
        Deferred.doneUnsafe(gate, Exit.void)
        settle()
        if (fiber !== undefined) await Effect.runPromise(Fiber.await(fiber))
        // A window of absence: nothing a correct run does tells that `Host` did not tell twice what the run ended with,
        // so the test waits a turn once the run has ended, then lets React do what that turn asked of it.
        await new Promise((resolve) => setTimeout(resolve, 0))
        await acting(async () => {})
        expect(element("#app").textContent).toBe("Crashed")
        expect(caught[0]).toMatchObject({ where: "render", cause: thrown })
        expect([caught.length, reported.length, reported[0] === caught[0]]).toEqual([1, 1, true])
      } finally {
        globalThis.reportError = reportError
      }
    })

    // A subscription sends two messages in one task: the first makes a model that React reads in its notice without
    // drawing it, the second one that throws. It yields first, so that it sends them in `settle`, inside an act.
    test("a makeModel that throws leaves the last model that did not throw drawn, though Host had not drawn it", async () => {
      const thrown = new Error("A model that cannot be made")
      const gate = Deferred.makeUnsafe<void>()
      const twice = {
        ...counter,
        subscriptions: () => ["twice" as const],
        listen: () =>
          Channel.unwrap(
            Effect.acquireRelease(Effect.void, () => Deferred.await(gate)).pipe(
              Effect.andThen(Effect.yieldNow),
              Effect.as(
                Channel.fromIterable(["Increment", "Increment"] as const).pipe(
                  Channel.concatWith(() => Channel.never)
                )
              )
            )
          ),
        makeModel: (state: Parameters<typeof counter.makeModel>[0]) => {
          if (state.count > 1) {
            drawnAsItThrew.push(...drawn)
            throw thrown
          }
          return counter.makeModel(state)
        }
      }
      const caught: Array<unknown> = []
      const reported: Array<unknown> = []
      const drawn: Array<number> = []
      const drawnAsItThrew: Array<number> = []
      const reportError = globalThis.reportError
      globalThis.reportError = (error) => void reported.push(error)
      const root = createRoot(page(), { onCaughtError: (error) => void caught.push(error) })
      roots.push(root)
      let fiber: Fiber.Fiber<void, unknown> | undefined
      try {
        await acting(() =>
          root.render(createElement(
            Boundary,
            null,
            host({
              program: twice,
              fork: (effect) => {
                fiber = heldFork(effect)
                return fiber
              },
              view: (model, dispatch) => {
                drawn.push(model.count)
                return counterView(model, dispatch)
              }
            })
          ))
        )
        await started()
        expect([element("output").textContent, caught.length]).toEqual(["1", 0])
        expect([new Set(drawnAsItThrew), drawn.at(-1)]).toEqual([new Set([0]), 1])
        Deferred.doneUnsafe(gate, Exit.void)
        await acting(() => settle())
        if (fiber !== undefined) await Effect.runPromise(Fiber.await(fiber))
        await acting(async () => {})
        expect(caught).toMatchObject([{ where: "render", cause: thrown }])
        expect(reported).toEqual(caught)
      } finally {
        globalThis.reportError = reportError
      }
    })

    test("gives what it dies of once Host has unmounted to reportError", async () => {
      const reported = witness<unknown>()
      const reportError = globalThis.reportError
      globalThis.reportError = (error) => reported.settled(error)
      try {
        const released = new Error("A release that cannot complete")
        const root = await hostInto(host({
          program: counter,
          fork: (effect) => heldFork(effect.pipe(Effect.ensuring(Effect.die(released)))),
          view: counterView
        }))
        await started()
        await unmount(root)
        expect(await reported.promise).toBe(released)
      } finally {
        globalThis.reportError = reportError
      }
    })

    // React Native has no `reportError`, the browser's: the bridge falls back as React does, here to an `error` event of
    // the window, which the listener cancels, so that nothing reaches the console.
    test("gives what it dies of once Host has unmounted to an error event, where there is no reportError", async () => {
      const reported = witness<unknown>()
      const reportError = globalThis.reportError
      const listener = (event: ErrorEvent) => {
        event.preventDefault()
        reported.settled(event.error)
      }
      Reflect.deleteProperty(globalThis, "reportError")
      window.addEventListener("error", listener)
      try {
        expect(typeof globalThis.reportError).toBe("undefined")
        const released = new Error("A release that cannot complete")
        const root = await hostInto(host({
          program: counter,
          fork: (effect) => heldFork(effect.pipe(Effect.ensuring(Effect.die(released)))),
          view: counterView
        }))
        await started()
        await unmount(root)
        expect(await reported.promise).toBe(released)
      } finally {
        window.removeEventListener("error", listener)
        globalThis.reportError = reportError
      }
    })

    // The fallbacks of React's own report, past the `error` event: what no listener cancels goes to the console, and
    // where there is no `ErrorEvent`, as on React Native, to `uncaughtException` where the process emits one, and to
    // the console where it does not.
    describe("where there is no reportError", () => {
      const released = new Error("A release that cannot complete")
      const unmountedDying = async () => {
        const root = await hostInto(host({
          program: counter,
          fork: (effect) => heldFork(effect.pipe(Effect.ensuring(Effect.die(released)))),
          view: counterView
        }))
        await started()
        await unmount(root)
      }
      // Takes away `reportError` and the globals named, runs `work`, records what reaches the console and the process
      // until the first of them does, then gives them back. A test stubs `process.emit` alone, and makes a process
      // where there is none, as in a browser.
      const without = async (names: ReadonlyArray<"ErrorEvent" | "emit">, work: () => Promise<void>) => {
        const errorEvent = globalThis.ErrorEvent
        const reportError = globalThis.reportError
        const error = console.error
        const logged: Array<unknown> = []
        const emitted: Array<unknown> = []
        const reached = witness<void>()
        Reflect.deleteProperty(globalThis, "reportError")
        if (names.includes("ErrorEvent")) Reflect.deleteProperty(globalThis, "ErrorEvent")
        const made = typeof globalThis.process === "undefined"
        if (made) Object.assign(globalThis, { process: {} })
        Object.assign(globalThis.process, {
          emit: names.includes("emit") ? undefined : (...args: Array<unknown>) => {
            emitted.push(args)
            reached.settled()
          }
        })
        console.error = (...args: Array<unknown>) => {
          logged.push(args)
          reached.settled()
        }
        try {
          await work()
          await reached.promise
          return { logged, emitted }
        } finally {
          console.error = error
          if (made) Reflect.deleteProperty(globalThis, "process")
          else Reflect.deleteProperty(globalThis.process, "emit")
          globalThis.ErrorEvent = errorEvent
          globalThis.reportError = reportError
        }
      }

      test("gives what it dies of once Host has unmounted to the console, where no listener cancels the error event", async () => {
        const heard: Array<unknown> = []
        const listener = (event: ErrorEvent) => void heard.push(event.error)
        window.addEventListener("error", listener)
        try {
          const { logged, emitted } = await without([], unmountedDying)
          // Vitest's browser mode logs a copy of an error event that a listener hears: only the error itself counts.
          const itself = logged.filter((args) => Array.isArray(args) && args[0] === released)
          expect([heard, itself, emitted]).toEqual([[released], [[released]], []])
        } finally {
          window.removeEventListener("error", listener)
        }
      })

      test("gives what it dies of once Host has unmounted to uncaughtException, where there is no ErrorEvent", async () => {
        const { logged, emitted } = await without(["ErrorEvent"], unmountedDying)
        expect([logged, emitted]).toEqual([[], [["uncaughtException", released]]])
      })

      test("gives what it dies of once Host has unmounted to the console, where there is no ErrorEvent and no process to emit it", async () => {
        const { logged, emitted } = await without(["ErrorEvent", "emit"], unmountedDying)
        expect([logged, emitted]).toEqual([[[released]], []])
      })
    })

    // Found by the review of the premises before 0.8.0: the run dies while `Host` is mounted, and its parent removes
    // `Host` in the same batch, as a button that dispatches and then closes the view would. `Host` kept the defect in a
    // state it never rendered again, and its cleanup, which comes after, found the run already ended.
    test("that dies as its parent removes Host, in one batch, is given to reportError, and is not thrown", async () => {
      const caught: Array<unknown> = []
      const reported: Array<unknown> = []
      const reportError = globalThis.reportError
      globalThis.reportError = (error) => void reported.push(error)
      try {
        let hide: (() => void) | undefined
        let fiber: Fiber.Fiber<void, unknown> | undefined
        const forking: Fork<never> = (effect) => {
          fiber = heldFork(effect)
          return fiber
        }
        const Parent = () => {
          const [shown, setShown] = useState(true)
          hide = () => setShown(false)
          return shown ? breakIn(forking) : createElement("p", null, "Closed")
        }
        const root = createRoot(page(), { onCaughtError: (error) => void caught.push(error) })
        roots.push(root)
        await acting(() => root.render(createElement(Boundary, null, createElement(Parent))))
        await started()
        await acting(() => {
          button("Break").click()
          settle()
          hide?.()
        })
        settle()
        const exit = fiber === undefined ? undefined : await Effect.runPromise(Fiber.await(fiber))
        expect(exit !== undefined && Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true)
        // A window of absence: nothing a correct run does tells that the defect was lost, so the test waits a turn once
        // the run has ended, then lets React do what that turn asked of it.
        await new Promise((resolve) => setTimeout(resolve, 0))
        await acting(async () => {})
        // No render of `Host` threw it before its effect ended: it is given to `reportError`, and not thrown.
        expect([caught, reported.length]).toEqual([[], 1])
        expect(reported[0]).toMatchObject({ where: "update" })
      } finally {
        globalThis.reportError = reportError
      }
    })

    // The run dies while `Host` is shown, and its parent hides `Host` with `<Activity>` in the same batch: `<Activity>`
    // keeps the state that holds the death, which `Host` threw to the boundary as it was shown again, in place of a
    // new run. Found by the review of the whole library of 21 November 2026.
    test("that dies as Activity hides Host, in one batch, is reported once, and shown again starts anew", async () => {
      const caught: Array<unknown> = []
      const reported: Array<unknown> = []
      const reportError = globalThis.reportError
      globalThis.reportError = (error) => void reported.push(error)
      try {
        let show: ((mode: "visible" | "hidden") => void) | undefined
        let fiber: Fiber.Fiber<void, unknown> | undefined
        let forks = 0
        const forking: Fork<never> = (effect) => {
          forks++
          fiber = heldFork(effect)
          return fiber
        }
        const Parent = () => {
          const [mode, setMode] = useState<"visible" | "hidden">("visible")
          show = setMode
          return createElement(Activity, { mode, children: breakIn(forking) })
        }
        const root = createRoot(page(), { onCaughtError: (error) => void caught.push(error) })
        roots.push(root)
        await acting(() => root.render(createElement(Boundary, null, createElement(Parent))))
        await started()
        await acting(() => {
          button("Break").click()
          settle()
          show?.("hidden")
        })
        settle()
        const exit = fiber === undefined ? undefined : await Effect.runPromise(Fiber.await(fiber))
        expect(exit !== undefined && Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true)
        // A window of absence: nothing a correct run does tells that the defect was not reported twice, so the test
        // waits a turn once the run has ended, then lets React do what that turn asked of it.
        await new Promise((resolve) => setTimeout(resolve, 0))
        await acting(async () => {})
        await acting(() => show?.("visible"))
        await started()
        // No render of `Host` threw it before its effect ended: it is given to `reportError`, and not thrown.
        expect([caught, reported.length]).toEqual([[], 1])
        expect(reported[0]).toMatchObject({ where: "update" })
        expect(forks).toBe(2)
      } finally {
        globalThis.reportError = reportError
      }
    })

    // The run ends after `<Activity>` has hidden `Host`, which no render can throw any more: the release of the first
    // run dies as the hide interrupts it.
    test("that dies as Activity hides Host, of a release, is given to reportError once, and shown again forks a new run", async () => {
      const caught: Array<unknown> = []
      const reported: Array<unknown> = []
      const reportError = globalThis.reportError
      globalThis.reportError = (error) => void reported.push(error)
      try {
        const released = new Error("A release that cannot complete")
        const fibers: Array<Fiber.Fiber<void, unknown>> = []
        const forking: Fork<never> = (effect) => {
          const fiber = heldFork(fibers.length === 0 ? effect.pipe(Effect.ensuring(Effect.die(released))) : effect)
          fibers.push(fiber)
          return fiber
        }
        const node = (mode: "visible" | "hidden") =>
          createElement(Boundary, null, createElement(Activity, { mode, children: breakIn(forking) }))
        const root = createRoot(page(), { onCaughtError: (error) => void caught.push(error) })
        roots.push(root)
        await acting(() => root.render(node("visible")))
        await started()
        await acting(() => root.render(node("hidden")))
        settle()
        const exit = await Effect.runPromise(Fiber.await(fibers[0]!))
        expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true)
        // A window of absence: nothing a correct run does tells that the defect was not reported twice, so the test
        // waits a turn once the run has ended, then lets React do what that turn asked of it.
        await new Promise((resolve) => setTimeout(resolve, 0))
        await acting(async () => {})
        await acting(() => root.render(node("visible")))
        await started()
        expect([caught, reported, fibers.length]).toEqual([[], [released], 2])
        expect(button("Break")).toBeDefined()
      } finally {
        globalThis.reportError = reportError
      }
    })

    // `<Activity>` hid `Host`, whose first run still releases what it holds, and showed it again, with a second run. One
    // loss, as of the network, ends the second run, then the release of the first. Found by the review of step 157: the
    // death of the first run took the place of the second's in the state of `Host`, which threw nothing.
    test("the death of a run that Activity ended, which comes after the death of the run on the page, leaves that one thrown", async () => {
      const caught: Array<unknown> = []
      const reported: Array<unknown> = []
      const reportError = globalThis.reportError
      globalThis.reportError = (error) => void reported.push(error)
      try {
        const lost = Deferred.makeUnsafe<void>()
        const closed = Deferred.makeUnsafe<void>()
        const first = new Error("The release of the first run")
        const second = new Error("The second run")
        let runs = 0
        const lines = (): Subscription<CounterMessage> =>
          Channel.unwrap(Effect.suspend(() => {
            const one = ++runs === 1
            return Effect.acquireRelease(
              Effect.void,
              () => one ? Effect.andThen(Deferred.await(closed), Effect.die(first)) : Effect.void
            ).pipe(
              Effect.as(one ? Channel.never : Channel.unwrap(Effect.andThen(Deferred.await(lost), Effect.die(second))))
            )
          }))
        const node = (mode: "visible" | "hidden") =>
          createElement(
            Boundary,
            null,
            createElement(Activity, {
              mode,
              children: host({
                program: { ...counter, subscriptions: () => ["line" as const], listen: lines },
                fork: heldFork,
                view: counterView
              })
            })
          )
        const root = createRoot(page(), { onCaughtError: (error) => void caught.push(error) })
        roots.push(root)
        await acting(() => root.render(node("visible")))
        await started()
        await acting(() => root.render(node("hidden")))
        settle()
        await acting(() => root.render(node("visible")))
        await started()
        expect(runs).toBe(2)
        await acting(() => {
          Deferred.doneUnsafe(lost, Exit.void)
          settle()
          Deferred.doneUnsafe(closed, Exit.void)
          settle()
        })
        // A window of absence: nothing a correct run does tells that no death was thrown, so the test waits a turn, then
        // lets React do what that turn asked of it.
        await new Promise((resolve) => setTimeout(resolve, 0))
        await acting(async () => {})
        expect(element("#app").textContent).toBe("Crashed")
        expect(caught).toMatchObject([{ where: "subscription", cause: second }])
        expect(reported.map((error) => (error as ProgramDefect).cause)).toEqual([second, first])
      } finally {
        globalThis.reportError = reportError
      }
    })

    // One handler sends a message whose model cannot be made, and hides `Host`: the run dies of the defect, and
    // `<Activity>` keeps the program that died, which `Host` draws as it is shown again, before its effect starts the
    // program anew. Found by the review of step 157, where `Host` gave React the model as the program makes it: `Draw`
    // threw the defect of the run that had ended.
    test("a makeModel that throws as Activity hides Host, in one batch, is reported once, and shown again starts anew", async () => {
      const caught: Array<unknown> = []
      const reported: Array<unknown> = []
      const reportError = globalThis.reportError
      globalThis.reportError = (error) => void reported.push(error)
      try {
        const thrown = new Error("A model that cannot be made")
        let show: ((mode: "visible" | "hidden") => void) | undefined
        let forks = 0
        const shaky = {
          ...counter,
          makeModel: (state: Parameters<typeof counter.makeModel>[0]) => {
            if (state.count > 0) throw thrown
            return counter.makeModel(state)
          }
        }
        const Parent = () => {
          const [mode, setMode] = useState<"visible" | "hidden">("visible")
          show = setMode
          return createElement(Activity, {
            mode,
            children: host({
              program: shaky,
              fork: (effect) => {
                forks++
                return heldFork(effect)
              },
              view: counterView
            })
          })
        }
        const root = createRoot(page(), { onCaughtError: (error) => void caught.push(error) })
        roots.push(root)
        await acting(() => root.render(createElement(Boundary, null, createElement(Parent))))
        await started()
        await acting(() => {
          button("+").click()
          show?.("hidden")
        })
        await started()
        await acting(() => show?.("visible"))
        await started()
        expect([element("output").textContent, caught, forks]).toEqual(["0", [], 2])
        expect(reported).toMatchObject([{ where: "render", cause: thrown }])
      } finally {
        globalThis.reportError = reportError
      }
    })

    describe("as Suspense hides Host", () => {
      // The application suspends a part beside `Host`, as a panel that loads: React hides both and keeps `Host` mounted,
      // its run going on, and the run dies then.
      const beside = async (
        work: (page: {
          readonly root: Root
          readonly hide: () => void
          readonly die: () => void
          readonly loaded: () => Promise<void>
          readonly caught: ReadonlyArray<unknown>
          readonly reported: ReadonlyArray<unknown>
        }) => Promise<void>
      ) => {
        const caught: Array<unknown> = []
        const reported: Array<unknown> = []
        const reportError = globalThis.reportError
        globalThis.reportError = (error) => void reported.push(error)
        try {
          let loading: Promise<void> | undefined
          const Panel = (): ReactNode => {
            if (loading !== undefined) use(loading)
            return createElement("p", null, "Panel")
          }
          const lost = Deferred.makeUnsafe<void>()
          const lines: Subscription<CounterMessage> = Channel.unwrap(
            Effect.andThen(Deferred.await(lost), Effect.die(new Error("Lost")))
          )
          const node = () =>
            createElement(
              Boundary,
              null,
              createElement(
                Suspense,
                { fallback: "Loading" },
                createElement(Panel),
                host({
                  program: { ...counter, subscriptions: () => ["line" as const], listen: () => lines },
                  fork: heldFork,
                  view: counterView
                })
              )
            )
          const root = createRoot(page(), { onCaughtError: (error) => void caught.push(error) })
          roots.push(root)
          await acting(() => root.render(node()))
          await started()
          const panel = witness<void>()
          await work({
            root,
            hide: () => {
              loading = panel.promise
              root.render(node())
            },
            die: () => {
              Deferred.doneUnsafe(lost, Exit.void)
              settle()
            },
            loaded: () =>
              acting(async () => {
                panel.settled()
                await panel.promise
              }),
            caught,
            reported
          })
        } finally {
          globalThis.reportError = reportError
        }
      }

      // React may render `Host` with its death and hold that render's commit back, until the fallback has been on the
      // page for 300 ms. A `Host` that threw in that render took the death for told, though no boundary got it. Found
      // by the hunt of 22 December 2026. `act` commits at once what React's own scheduler may hold back, so React's own
      // renders here.
      test("a run that dies, and is unmounted before React shows Host again, is reported once", async () => {
        await beside(async ({ caught, die, hide, reported, root }) => {
          hide()
          while (!element("#app").textContent.includes("Loading")) {
            await new Promise((resolve) => setTimeout(resolve, 0))
          }
          die()
          // React renders `Host` here, and nothing tells that it did: a machine too slow for it lets a loss go unseen.
          await new Promise((resolve) => setTimeout(resolve, 60))
          await unmount(root)
          // A window of absence: nothing tells that the defect was lost, so the test waits a turn once `Host` has gone.
          await new Promise((resolve) => setTimeout(resolve, 0))
          expect(reported).toMatchObject([{ where: "subscription" }])
          expect(caught.filter((error) => error !== reported[0])).toEqual([])
        })
      })

      // When React renders a hidden `Host`, and when it commits what that render threw, is React's: at once here, in
      // `act`.
      test("a run that dies is reported as it ends, and thrown once to the nearest error boundary", async () => {
        await beside(async ({ caught, die, hide, loaded, reported, root }) => {
          await acting(() => {
            hide()
            die()
          })
          expect(reported).toMatchObject([{ where: "subscription" }])
          await loaded()
          expect(element("#app").textContent).toBe("Crashed")
          await unmount(root)
          // A window of absence: nothing a correct run does tells that `Host` did not tell again what it threw.
          await new Promise((resolve) => setTimeout(resolve, 0))
          expect([caught.length, reported.length, caught[0] === reported[0]]).toEqual([1, 1, true])
        })
      })
    })

    // The application loads the next page in a transition, which React holds back while a part of that page loads: the
    // page before stays, with `Host`, and its run dies then. React renders `Host`, which throws, then renders at once
    // again, with every update that waits, the transition too: the next page has no `Host`, or has it behind a part
    // that suspends. No boundary got what `Host` threw, which took the death for told. Found by the review of the
    // premises of 22 December 2026.
    describe("while a transition of the application waits", () => {
      for (const kept of [false, true]) {
        test(
          `a run that dies is reported once, though the next page ${
            kept ? "has a panel that loads before Host, and Host unmounts meanwhile" : "is without Host"
          }`,
          async () => {
            const caught: Array<unknown> = []
            const reported: Array<unknown> = []
            const reportError = globalThis.reportError
            globalThis.reportError = (error) => void reported.push(error)
            try {
              const loading = new Promise<void>(() => {})
              let open = () => {}
              const Panel = ({ next }: Readonly<{ next: boolean }>): ReactNode => {
                if (next) use(loading)
                return createElement("p", null, "Panel")
              }
              const node = breakIn(heldFork)
              const Page = (): ReactNode => {
                const [next, setNext] = useState(false)
                open = () => startTransition(() => setNext(true))
                return createElement(
                  Suspense,
                  { fallback: "Loading" },
                  createElement(Panel, { next }),
                  next && !kept ? null : node
                )
              }
              const root = createRoot(page(), { onCaughtError: (error) => void caught.push(error) })
              roots.push(root)
              await acting(() => root.render(createElement(Boundary, null, createElement(Page))))
              await started()
              await acting(() => open())
              // The transition waits: the page before is on the screen, and its program goes on.
              expect(element("#app").textContent).toBe("PanelBreak")
              await acting(() => {
                button("Break").click()
                settle()
              })
              if (kept) await unmount(root)
              // A window of absence: nothing tells that the defect was lost, so the test waits a turn.
              await new Promise((resolve) => setTimeout(resolve, 0))
              expect(reported).toMatchObject([{ where: "update" }])
              expect(caught.filter((error) => error !== reported[0])).toEqual([])
            } finally {
              globalThis.reportError = reportError
            }
          }
        )
      }
    })

    // One loss, as of the network, ends the run and closes the dialog that holds `Host` and its boundary: the dialog
    // closes itself in an effect of the very commit that has the death. Found by the review of step 149: a `Host` that
    // threw in its layout effect lost the death with the boundary. The boundary gets it here, and goes with it.
    test("that dies in the commit where the dialog around Host closes itself, with its boundary, is reported once", async () => {
      const caught: Array<unknown> = []
      const reported: Array<unknown> = []
      const reportError = globalThis.reportError
      globalThis.reportError = (error) => void reported.push(error)
      try {
        for (const useClosing of [useEffect, useLayoutEffect]) {
          let lose = () => {}
          const Dialog = ({ close }: Readonly<{ close: () => void }>): ReactNode => {
            const [off, setOff] = useState(false)
            lose = () => setOff(true)
            useClosing(() => {
              if (off) close()
            }, [off, close])
            return createElement(Boundary, null, breakIn(heldFork))
          }
          const Parent = (): ReactNode => {
            const [open, setOpen] = useState(true)
            const [close] = useState(() => () => setOpen(false))
            return open ? createElement(Dialog, { close }) : createElement("p", null, "Closed")
          }
          const root = createRoot(page(), { onCaughtError: (error) => void caught.push(error) })
          roots.push(root)
          await acting(() => root.render(createElement(Parent)))
          await started()
          await acting(() => {
            lose()
            button("Break").click()
            settle()
          })
          expect(element("#app").textContent).toBe("Closed")
          // A window of absence: nothing tells that the defect was lost, so the test waits a turn once `Host` has gone.
          await new Promise((resolve) => setTimeout(resolve, 0))
          expect(reported).toMatchObject([{ where: "update" }])
          expect(caught.filter((error) => error !== reported[0])).toEqual([])
          caught.splice(0)
          reported.splice(0)
        }
      } finally {
        globalThis.reportError = reportError
      }
    })
    // Shown again, `Host` starts the program anew, and its first command answers before React has rendered the new
    // `App`, with a state whose model cannot be made. Found by the hunt of 22 December 2026: no model of this start had
    // been read, so `Draw` threw the defect, before the run, whose end waits for a release, had died of it.
    test(
      "a makeModel that throws before Host, shown again by Activity, has drawn the new start, is thrown once the run has ended",
      async () => {
        const caught: Array<unknown> = []
        const reported: Array<unknown> = []
        const reportError = globalThis.reportError
        globalThis.reportError = (error) => void reported.push(error)
        try {
          const gate = Deferred.makeUnsafe<void>()
          const fibers: Array<Fiber.Fiber<void, unknown>> = []
          const loading = program<
            { state: "Loading" | "Loaded"; message: "Answered"; command: "Load"; key: "held"; model: string }
          >().make({
            init: { state: "Loading", commands: ["Load"] },
            update: () => () => ({ state: "Loaded" }),
            // The first load is under way as `Host` is hidden, and the second answers at once.
            runCommand: () =>
              Effect.suspend(() => fibers.length === 1 ? Effect.never : Effect.succeedSome("Answered" as const)),
            subscriptions: () => ["held"],
            listen: () =>
              Channel.unwrap(
                Effect.acquireRelease(Effect.void, () => fibers.length === 1 ? Effect.void : Deferred.await(gate)).pipe(
                  Effect.as(Channel.never)
                )
              ),
            makeModel: (state) => {
              if (state === "Loaded") throw new Error("A model that cannot be made")
              return state
            }
          })
          const node = (mode: "visible" | "hidden") =>
            createElement(
              Boundary,
              null,
              createElement(Activity, {
                mode,
                children: host({
                  program: loading,
                  fork: (effect) => {
                    const fiber = heldFork(effect)
                    fibers.push(fiber)
                    // The scheduler lets the second run go on before React renders.
                    if (fibers.length === 2) settle()
                    return fiber
                  },
                  view: (model) => createElement("output", null, model)
                })
              })
            )
          const root = createRoot(page(), { onCaughtError: (error) => void caught.push(error) })
          roots.push(root)
          await acting(() => root.render(node("visible")))
          await started()
          await acting(() => root.render(node("hidden")))
          settle()
          await acting(() => root.render(node("visible")))
          settle()
          expect([fibers.length, caught, reported]).toEqual([2, [], []])
          Deferred.doneUnsafe(gate, Exit.void)
          await acting(() => settle())
          await Effect.runPromise(Fiber.await(fibers[1]!))
          // A window of absence: nothing a correct run does tells that `Host` did not tell twice what the run ended with.
          await new Promise((resolve) => setTimeout(resolve, 0))
          await acting(async () => {})
          expect(element("#app").textContent).toBe("Crashed")
          expect(caught).toMatchObject([{ where: "render" }])
          expect([reported.length, reported[0] === caught[0]]).toEqual([1, true])
        } finally {
          globalThis.reportError = reportError
        }
      }
    )
  })

  // StrictMode mounts every component, unmounts it, and mounts it again, running its effects each time, in one task:
  // the run that the first effect asks for is the one that the last finds.
  test("in StrictMode, one run starts, which no cleanup interrupts, and it is drawn and typed into", async () => {
    const runs: Array<string> = []
    await hostInto(createElement(
      StrictMode,
      null,
      host({
        program: note,
        fork: (effect) =>
          heldFork(effect.pipe(
            Effect.onInterrupt(() => Effect.sync(() => runs.push("interrupted"))),
            Effect.onExit(() => Effect.sync(() => runs.push("ended")))
          )),
        view: noteView
      })
    ))
    await started()
    expect(runs).toEqual([])
    const input = element<HTMLInputElement>("input")
    type(input, "Ada")
    expect(input.value).toBe("Ada")
  })

  // A program started is run once, and a command interrupted is never started again: so `Host` keeps the commands of
  // `init` from starting twice by keeping one run through the cleanup that StrictMode adds. How often they start
  // is unspecified (`Host`'s doc comment): the test holds the invariant "`Host` keeps one run under StrictMode"
  // (`docs/invariants/bridges.md`), which a run started by the effect cleaned up at once, and never interrupted, would
  // break.
  test("in StrictMode, the commands of init start once", async () => {
    const loads = program<{ state: Readonly<{ loaded: number }>; message: "Loaded"; command: "Load" }>()
    const commands: Array<string> = []
    const answer = Deferred.makeUnsafe<void>()
    let runs = 0
    const loading = loads.make({
      init: { state: { loaded: 0 }, commands: ["Load"] },
      update: () => (held) => ({ state: { loaded: held.loaded + 1 } }),
      runCommand: () =>
        Effect.suspend(() => {
          const count = runs
          commands.push(`started by ${count}`)
          return Deferred.await(answer).pipe(
            Effect.as(Opt.some<"Loaded">("Loaded")),
            Effect.onInterrupt(() => Effect.sync(() => commands.push(`interrupted in ${count}`)))
          )
        }),
      makeModel: (held) => held
    })
    await hostInto(createElement(
      StrictMode,
      null,
      host({
        program: loading,
        fork: (effect) => {
          runs += 1
          return heldFork(effect)
        },
        view: (model) => createElement("output", null, model.loaded)
      })
    ))
    await started()
    Deferred.doneUnsafe(answer, Effect.void)
    settle()
    drawn()
    expect(commands).toEqual(["started by 1"])
    expect(element("output").textContent).toBe("1")
  })

  test("with no fork, runs the commands of init with Effect.runFork, and draws their answer", async () => {
    const answered = witness<void>()
    const loads = program<{ state: Readonly<{ loaded: boolean }>; message: "Loaded"; command: "Load" }>().make({
      init: { state: { loaded: false }, commands: ["Load"] },
      update: () => () => ({ state: { loaded: true } }),
      runCommand: () => Effect.succeedSome("Loaded" as const),
      makeModel: (held) => held
    })
    await hostInto(host({
      program: loads,
      view: (model) => {
        if (model.loaded) answered.settled()
        return createElement("output", null, model.loaded ? "Loaded" : "Loading")
      }
    }))
    await answered.promise
    await acting(async () => {})
    expect(element("output").textContent).toBe("Loaded")
  })

  test("forked with Effect.runFork, draws its first model with no warning of React", async () => {
    const errors: Array<unknown> = []
    const error = console.error
    console.error = (...args: Array<unknown>) => void errors.push(args)
    const drew = witness<void>()
    try {
      await hostInto(host({
        program: counter,
        view: (model, dispatch) => {
          drew.settled()
          return counterView(model, dispatch)
        }
      }))
      await drew.promise
      await acting(async () => {})
      expect(element("output").textContent).toBe("0")
      expect(errors).toEqual([])
    } finally {
      console.error = error
    }
  })

  test("a program unmounted while a command is under way interrupts the command, and draws nothing after", async () => {
    const interrupted: Array<string> = []
    const answer = Deferred.makeUnsafe<void>()
    const storage = Storage.of({
      save: (name) =>
        Deferred.await(answer).pipe(Effect.onInterrupt(() => Effect.sync(() => void interrupted.push(name))))
    })
    const errors: Array<unknown> = []
    const error = console.error
    console.error = (...args: Array<unknown>) => void errors.push(args)
    try {
      const root = await hostInto(host({ program: form, fork: withStorage(storage), view: formView }))
      await started()
      type(element<HTMLInputElement>("input"), "Ada")
      button("Save").click()
      drawn()
      expect(button("Saving…")).toBeDefined()
      settle()
      await unmount(root)
      expect(interrupted).toEqual(["Ada"])
      Deferred.doneUnsafe(answer, Effect.void)
      settle()
      expect(element("#app").childElementCount).toBe(0)
      expect(errors).toEqual([])
    } finally {
      console.error = error
    }
  })

  test("two programs on one page: each input writes into its own run", async () => {
    document.body.innerHTML = "<div id=\"one\"></div><div id=\"two\"></div>"
    const one = hostNote()
    const two = hostNote()
    await hostInto(one.node, element("#one"))
    await hostInto(two.node, element("#two"))
    await started()
    type(element<HTMLInputElement>("#one input"), "Ada")
    type(element<HTMLInputElement>("#two input"), "Bob")
    expect([one.note(), two.note()]).toEqual(["Ada", "Bob"])
  })
})

// The page a server drew, and React hydrating it with the same tree: what React could not hydrate it records, and
// draws anew.
// The component that draws `Host` is the parent of the program: `tell` is what it tells it, made of its props and its
// state, and `onEvent` hears it (`docs/records/react-as-a-parent.md`).
describe("Host, whose component is the parent of the program", () => {
  // A panel for one customer: the name typed is its own, and whether it may edit is the application's. It counts what it
  // is told, and tells the application of a save that has ended.
  type Panel = Readonly<{ id: string; name: string; canEdit: boolean; told: number }>
  type PanelMessage =
    | Readonly<{ _tag: "NameTyped"; value: string }>
    | Readonly<{ _tag: "SaveClicked" }>
    | Readonly<{ _tag: "Saved"; id: string }>
  type Role = Readonly<{ _tag: "RoleChanged"; canEdit: boolean }>
  type SavedEvent = Readonly<{ _tag: "Saved"; id: string }>
  const panelOf = (log: Array<string> = [], answer: Effect.Effect<void> = Effect.void) =>
    program<{
      state: Panel
      message: PanelMessage
      command: Readonly<{ id: string }>
      external: Role
      event: SavedEvent
      flags: Readonly<{ id: string }>
    }>().make({
      init: ({ id }) => ({ state: { id, name: `name of ${id}`, canEdit: false, told: 0 } }),
      update: (message) => (state) => {
        switch (message._tag) {
          case "NameTyped":
            return state.canEdit ? { state: { ...state, name: message.value } } : reject
          case "SaveClicked":
            return state.canEdit ? { state, commands: [{ id: state.id }] } : reject
          case "Saved":
            return { state, events: [{ _tag: "Saved", id: message.id }] }
        }
      },
      external: ({ canEdit }) => (state) => ({ state: { ...state, canEdit, told: state.told + 1 } }),
      runCommand: ({ id }) =>
        Effect.sync(() => log.push(`started ${id}`)).pipe(
          Effect.andThen(answer),
          Effect.as(Opt.some({ _tag: "Saved", id } as const)),
          Effect.onInterrupt(() => Effect.sync(() => log.push(`interrupted ${id}`)))
        ),
      makeModel: (state) => ({ ...state, typed: { _tag: "NameTyped" } as const })
    })
  const panel = panelOf()
  const panelView: View<ModelOf<typeof panel>, MessageOf<typeof panel>> = (model, dispatch) =>
    createElement(
      "main",
      null,
      createElement("input", {
        ...field(model.name, (value) => dispatch({ ...model.typed, value })),
        readOnly: !model.canEdit
      }),
      drawButton("Save", () => dispatch({ _tag: "SaveClicked" })),
      createElement("output", null, `${model.canEdit ? "open" : "locked"}, told ${model.told}`)
    )
  const role = (canEdit: boolean): Role => ({ _tag: "RoleChanged", canEdit })
  const panelFor = (
    { canEdit, id, onEvent = () => {}, options = {}, program = panel }: {
      readonly canEdit: boolean
      readonly id: string
      readonly onEvent?: (event: SavedEvent) => void
      readonly options?: Readonly<{ onApplied?: () => undefined; onIgnored?: () => undefined }>
      readonly program?: typeof panel
    }
  ) =>
    host({
      key: id,
      program,
      options: { ...options, flags: { id } },
      tell: role(canEdit),
      onEvent,
      fork: heldFork,
      view: panelView
    })
  const input = () => element<HTMLInputElement>("input")
  const output = () => element("output").textContent

  // What reached `reportError` as `work` ran, in the place of the file's own.
  const reportedIn = async (work: () => Promise<void>) => {
    const reported: Array<unknown> = []
    const reportError = globalThis.reportError
    globalThis.reportError = (error) => void reported.push(error)
    try {
      await work()
    } finally {
      globalThis.reportError = reportError
    }
    return reported.map((error) =>
      error instanceof ProgramDefect ? `${error.where}: ${String(error.cause)}` : `raw: ${String(error)}`
    )
  }

  // It gives back what it is told as an event, in its first step too, and raises one more from a command of that step.
  const echo = program<
    { state: number; message: "Loaded" | "Clicked"; command: "Load"; external: number; event: string }
  >().make({
    init: { state: 0, commands: ["Load"] },
    update: (message) => (state) =>
      message === "Loaded" ? { state, events: ["loaded"] } : { state: state + 10, events: [`clicked at ${state}`] },
    external: (value) => () => ({ state: value, events: [`told ${value}`] }),
    runCommand: () => Effect.succeedSome("Loaded" as const),
    makeModel: (state) => state
  })
  const echoView: View<number, "Loaded" | "Clicked"> = (model, dispatch) =>
    drawButton(String(model), () => dispatch("Clicked"))

  for (const strict of [false, true]) {
    const wrap = (node: ReactNode) => strict ? createElement(StrictMode, null, node) : node
    const named = (name: string) => strict ? `${name}, under StrictMode` : name

    test(named("the first tell is drawn first, on a server too, told once, and no option hears it"), async () => {
      const heard: Array<string> = []
      const node = wrap(panelFor({
        id: "a",
        canEdit: true,
        options: { onApplied: () => void heard.push("applied") }
      }))
      expect(renderToString(node)).toContain("open, told 1")
      const first: Array<string | null> = []
      const Look = () => {
        useLayoutEffect(() => {
          first.push(output())
        }, [])
        return null
      }
      await hostInto(createElement("div", null, node, createElement(Look)))
      await started()
      expect([first[0], output(), heard]).toEqual(["open, told 1", "open, told 1", []])
    })

    test(
      named(
        "another tell locks the program, which keeps its element, the focus and what is typed; an equal one tells nothing"
      ),
      async () => {
        const root = await hostInto(wrap(panelFor({ id: "a", canEdit: true })))
        await started()
        const field = input()
        field.focus()
        type(field, "Ada")
        await acting(() => root.render(wrap(panelFor({ id: "a", canEdit: false }))))
        expect([output(), input() === field, field.value, document.activeElement === field, field.readOnly]).toEqual([
          "locked, told 2",
          true,
          "Ada",
          true,
          true
        ])
        await acting(() => root.render(wrap(panelFor({ id: "a", canEdit: false }))))
        expect(output()).toBe("locked, told 2")
      }
    )

    test(named("a render with no tell tells nothing, and the value told before is still the last"), async () => {
      const heard: Array<string> = []
      const node = (tell: number | undefined) =>
        wrap(host({
          program: echo,
          ...(tell === undefined ? {} : { tell }),
          onEvent: (event) => void heard.push(event),
          fork: heldFork,
          view: echoView
        }))
      const root = await hostInto(node(1))
      for (const tell of [undefined, 1, 2]) await acting(() => root.render(node(tell)))
      expect(heard).toEqual(["told 1", "told 2"])
    })

    test(named("a recorder is told of the init that Host was given, and of what its first step answers"), async () => {
      const starts: Array<Parameters<Recorder>[0]> = []
      const later: Array<string> = []
      const recorder: Recorder = (begun) => {
        starts.push(begun)
        return {
          hears: ({ message, source }) => void later.push(`${(message as Role)._tag} from ${source._tag}`),
          dies: () => undefined
        }
      }
      const recorded = { ...panel, [recorderKey]: recorder }
      const root = await hostInto(wrap(panelFor({ id: "a", canEdit: true, program: recorded })))
      await started()
      await acting(() => root.render(wrap(panelFor({ id: "a", canEdit: false, program: recorded }))))
      const state = { id: "a", name: "name of a", canEdit: true, told: 1 }
      expect(starts.length).toBeGreaterThan(0)
      for (const one of starts) {
        expect(one).toEqual({
          flags: { id: "a" },
          init: panel.init,
          told: Opt.some(role(true)),
          first: Opt.some({ state, decided: [] })
        })
      }
      expect(later).toEqual(["RoleChanged from Parent"])
    })

    test(named("a recorder is told of nothing told, where Host is given no tell"), async () => {
      const starts: Array<Parameters<Recorder>[0]> = []
      const recorder: Recorder = (begun) => {
        starts.push(begun)
        return { hears: () => undefined, dies: () => undefined }
      }
      const recorded = { ...echo, [recorderKey]: recorder }
      await hostInto(wrap(host({
        program: recorded,
        onEvent: () => {},
        fork: heldFork,
        view: echoView
      })))
      expect(starts.length).toBeGreaterThan(0)
      for (const { init, told } of starts) expect([init, told]).toEqual([echo.init, Opt.none()])
    })

    test(named("what an option hears of a later tell comes from Parent"), async () => {
      const origins: Array<string> = []
      const node = (canEdit: boolean) =>
        wrap(host({
          program: panel,
          options: { flags: { id: "a" }, onApplied: ({ origin }) => void origins.push(origin._tag) },
          tell: role(canEdit),
          onEvent: () => {},
          fork: heldFork,
          view: panelView
        }))
      const root = await hostInto(node(true))
      await started()
      await acting(() => root.render(node(false)))
      expect(origins).toEqual(["Parent"])
    })

    test(
      named("another key starts it again, told and drawn anew; the save under way is interrupted, and heard by nobody"),
      async () => {
        const log: Array<string> = []
        const heard: Array<string> = []
        const held = panelOf(log, Effect.never)
        const node = (id: string) =>
          wrap(panelFor({ id, canEdit: true, program: held, onEvent: (event) => void heard.push(event.id) }))
        const root = await hostInto(node("a"))
        await started()
        const field = input()
        type(field, "Ada")
        button("Save").click()
        settle()
        await acting(() => root.render(node("b")))
        await started()
        expect([input().value, output(), input() === field]).toEqual(["name of b", "open, told 1", false])
        expect([log, heard]).toEqual([["started a", "interrupted a"], []])
      }
    )

    test(
      named("the event that answers the first tell is heard once, as React keeps the render, and never as it renders"),
      async () => {
        const heard: Array<string> = []
        let rendering = false
        const Kept = () => {
          useLayoutEffect(() => {
            rendering = false
          })
          return null
        }
        const Page = ({ told }: Readonly<{ told: number }>) => {
          rendering = true
          return createElement(
            "div",
            null,
            createElement(Kept),
            host({
              program: echo,
              tell: told,
              onEvent: (event) => void heard.push(rendering ? `${event}, in a render` : event),
              fork: heldFork,
              view: echoView
            })
          )
        }
        const root = await hostInto(wrap(createElement(Page, { told: 1 })))
        expect(heard).toEqual(["told 1"])
        await started()
        expect(heard).toEqual(["told 1", "loaded"])
        await acting(() => root.render(wrap(createElement(Page, { told: 2 }))))
        expect(heard).toEqual(["told 1", "loaded", "told 2"])
      }
    )

    test(
      named("shown again by Activity, it starts from the flags and the tell of the last render, told once"),
      async () => {
        const node = (mode: "visible" | "hidden", id: string, canEdit: boolean) =>
          wrap(createElement(Activity, {
            mode,
            children: host({
              program: panel,
              options: { flags: { id } },
              tell: role(canEdit),
              onEvent: () => {},
              fork: heldFork,
              view: panelView
            })
          }))
        const root = await hostInto(node("visible", "a", true))
        await started()
        type(input(), "Ada")
        await acting(() => root.render(node("hidden", "a", true)))
        settle()
        await acting(() => root.render(node("hidden", "b", false)))
        await acting(() => root.render(node("visible", "b", false)))
        await started()
        expect([input().value, output()]).toEqual(["name of b", "locked, told 1"])
        await acting(() => root.render(node("visible", "b", true)))
        expect(output()).toBe("open, told 2")
      }
    )

    test(
      named("shown again by Activity, the events of its first step are heard once, before those of its commands"),
      async () => {
        const heard: Array<string> = []
        const node = (mode: "visible" | "hidden", told: number) =>
          wrap(createElement(Activity, {
            mode,
            children: host({
              program: echo,
              tell: told,
              onEvent: (event) => void heard.push(event),
              // The commands of the first step answer as the run is forked, before React renders the program anew.
              fork: (effect) => {
                const fiber = heldFork(effect)
                settle()
                return fiber
              },
              view: echoView
            })
          }))
        const root = await hostInto(node("visible", 1))
        await started()
        await acting(() => root.render(node("hidden", 1)))
        settle()
        heard.length = 0
        await acting(() => root.render(node("visible", 2)))
        await started()
        expect(heard).toEqual(["told 2", "loaded"])
      }
    )

    test.each([["flags", 2, 1], ["a value told", 1, 2]] as const)(
      named(
        "shown again by Activity with %s that its start dies of, it reaches the error boundary, and is reported once"
      ),
      async (_, flags, told) => {
        const picky = program<{ state: number; external: number; flags: number }>().make({
          init: (state) => {
            if (state > 1) throw new Error("No such customer")
            return { state }
          },
          external: (value) => () => {
            if (value > 1) throw new Error("No such customer")
            return { state: value }
          },
          makeModel: (state) => state
        })
        const node = (mode: "visible" | "hidden", flags: number, tell: number) =>
          wrap(createElement(
            Boundary,
            null,
            createElement(Activity, {
              mode,
              children: host({ program: picky, options: { flags }, tell, fork: heldFork, view: (model) => model })
            })
          ))
        const reported = await reportedIn(async () => {
          const root = await hostInto(node("visible", 1, 1))
          await started()
          await acting(() => root.render(node("hidden", 1, 1)))
          settle()
          await acting(() => root.render(node("visible", flags, told)))
          await started()
        })
        expect([element("#app").textContent, reported]).toEqual(["Crashed", ["init: Error: No such customer"]])
      }
    )

    test(named("an event is heard in the click that raises it, though the click unmounts Host"), async () => {
      const heard: Array<string> = []
      const Menu = (): ReactNode => {
        const [open, setOpen] = useState(true)
        return createElement(
          "div",
          {
            onClick: () => {
              heard.push("closed")
              setOpen(false)
            }
          },
          open
            ? host({ program: echo, onEvent: (event) => void heard.push(event), fork: heldFork, view: echoView })
            : "Closed"
        )
      }
      await hostInto(wrap(createElement(Menu)))
      await started()
      heard.length = 0
      await acting(() => button("0").click())
      settle()
      expect([heard, element("#app").textContent]).toEqual([["clicked at 0", "closed"], "Closed"])
    })

    // The advice of "Bridges": a save that must end is the application's, in a component that outlives `Host`.
    test.each(["another key", "no Host"] as const)(
      named("a save that the program asks for by an event goes on, and its end is heard, with %s on the page"),
      async (then) => {
        const stored = Promise.withResolvers<void>()
        const ends: Array<string> = []
        const Page = ({ id }: Readonly<{ id: string | undefined }>): ReactNode => {
          const [saving, setSaving] = useState<ReadonlyArray<string>>([])
          const save = async (event: SavedEvent) => {
            setSaving((ids) => [...ids, event.id])
            await stored.promise
            ends.push(event.id)
            setSaving((ids) => ids.filter((other) => other !== event.id))
          }
          return id === undefined
            ? "Closed"
            : panelFor({ id, canEdit: !saving.includes(id), onEvent: save })
        }
        const root = await hostInto(wrap(createElement(Page, { id: "a" })))
        await started()
        await acting(() => {
          button("Save").click()
          settle()
        })
        expect(output()).toBe("locked, told 2")
        await acting(() => root.render(wrap(createElement(Page, { id: then === "no Host" ? undefined : "b" }))))
        await started()
        const drawn = element("#app").textContent
        await acting(async () => {
          stored.resolve()
          await stored.promise
        })
        expect([ends, drawn, element("#app").textContent]).toEqual([
          ["a"],
          then === "no Host" ? "Closed" : "Saveopen, told 1",
          then === "no Host" ? "Closed" : "Saveopen, told 1"
        ])
      }
    )

    test(
      named("onEvent is that of the last render, for an event of a command that an earlier one started"),
      async () => {
        const heard: Array<string> = []
        const answer = Deferred.makeUnsafe<void>()
        const held = panelOf([], Deferred.await(answer))
        const node = (render: number) =>
          panelFor({
            id: "a",
            canEdit: true,
            program: held,
            onEvent: (event) => void heard.push(`${event.id}, of render ${render}`)
          })
        const root = await hostInto(wrap(node(1)))
        await started()
        button("Save").click()
        settle()
        await acting(() => root.render(wrap(node(2))))
        await acting(() => {
          Deferred.doneUnsafe(answer, Effect.void)
          settle()
        })
        expect(heard).toEqual(["a, of render 2"])
      }
    )

    test(named("the application holds the value: an event sets its state, which is told back once"), async () => {
      const Page = (): ReactNode => {
        const [last, setLast] = useState<SavedEvent>()
        return createElement(
          "div",
          null,
          host({
            program: panel,
            options: { flags: { id: "a" } },
            tell: role(last === undefined),
            onEvent: setLast,
            fork: heldFork,
            view: panelView
          })
        )
      }
      await hostInto(wrap(createElement(Page)))
      await started()
      await acting(() => {
        button("Save").click()
        settle()
      })
      expect(output()).toBe("locked, told 2")
    })

    test.each(["in a transition", "hidden by Suspense"] as const)(
      named("a tell %s that waits is told as React shows that render"),
      async (how) => {
        const loaded = Promise.withResolvers<void>()
        let lock = () => {}
        const Wait = ({ on }: Readonly<{ on: boolean }>) => {
          if (on) use(loaded.promise)
          return null
        }
        const Page = (): ReactNode => {
          const [locked, setLocked] = useState(false)
          lock = () => how === "in a transition" ? startTransition(() => setLocked(true)) : setLocked(true)
          return createElement(
            Suspense,
            { fallback: "Loading" },
            panelFor({ id: "a", canEdit: !locked }),
            createElement(Wait, { on: locked })
          )
        }
        await hostInto(wrap(createElement(Page)))
        await started()
        await acting(() => lock())
        expect(output()).toBe("open, told 1")
        await acting(async () => {
          loaded.resolve()
          await loaded.promise
        })
        expect(output()).toBe("locked, told 2")
      }
    )

    // In development, StrictMode runs `Host`'s effects again as `<Suspense>` shows it.
    test(
      named("hidden by Suspense and shown again, the run goes on: what is typed stays, and a save ends"),
      async () => {
        const loaded = Promise.withResolvers<void>()
        const answer = Deferred.makeUnsafe<void>()
        const log: Array<string> = []
        const heard: Array<string> = []
        const program = panelOf(log, Deferred.await(answer))
        const Wait = () => {
          use(loaded.promise)
          return null
        }
        const node = (waits: boolean) =>
          wrap(createElement(
            Suspense,
            { fallback: createElement("p", null, "Loading") },
            panelFor({ id: "a", canEdit: true, program, onEvent: (event) => void heard.push(event.id) }),
            waits ? createElement(Wait) : null
          ))
        const root = await hostInto(node(false))
        await started()
        type(input(), "Ada")
        button("Save").click()
        settle()
        await acting(() => root.render(node(true)))
        expect(element("p").textContent).toBe("Loading")
        await acting(async () => {
          loaded.resolve()
          await loaded.promise
        })
        await started()
        expect([input().value, output(), log]).toEqual(["Ada", "open, told 1", ["started a"]])
        await acting(() => {
          Deferred.doneUnsafe(answer, Effect.void)
          settle()
        })
        expect([heard, log]).toEqual([["a"], ["started a"]])
      }
    )

    // React runs a layout effect before the browser paints, and a passive one in a task of its own: a microtask queued by a
    // layout effect after `Host`'s sees what the page shows as it is painted.
    test(named("a tell is drawn before the browser paints the render that gives it"), async () => {
      const painted: Array<string | null> = []
      const committed = witness<void>()
      const Look = ({ canEdit }: Readonly<{ canEdit: boolean }>) => {
        useLayoutEffect(() => {
          if (!canEdit) queueMicrotask(() => committed.settled(void painted.push(output())))
        }, [canEdit])
        return null
      }
      const node = (canEdit: boolean) =>
        createElement("div", null, panelFor({ id: "a", canEdit }), createElement(Look, { canEdit }))
      const root = await hostInto(wrap(node(true)))
      await started()
      root.render(wrap(node(false)))
      await committed.promise
      expect(painted).toEqual(["locked, told 2"])
    })

    test(
      named(
        "an event raised while a transition of the application waits is heard by the onEvent of the render on the page"
      ),
      async () => {
        const heard: Array<string> = []
        const loaded = Promise.withResolvers<void>()
        let go = () => {}
        const Page = (): ReactNode => {
          const [next, setNext] = useState(false)
          go = () => startTransition(() => setNext(true))
          const node = host({
            program: echo,
            onEvent: (event) => void heard.push(`${event}, ${next ? "next" : "on the page"}`),
            fork: heldFork,
            view: echoView
          })
          const Wait = () => {
            if (next) use(loaded.promise)
            return null
          }
          return createElement(Suspense, { fallback: "Loading" }, node, createElement(Wait))
        }
        await hostInto(wrap(createElement(Page)))
        await started()
        heard.length = 0
        await acting(() => go())
        button("0").click()
        expect(heard).toEqual(["clicked at 0, on the page"])
        await acting(async () => {
          loaded.resolve()
          await loaded.promise
        })
      }
    )

    test(
      named(
        "shown again by Activity, it starts from the render that React kept last, though one came after its effect"
      ),
      async () => {
        const Page = ({ mode }: Readonly<{ mode: "visible" | "hidden" }>): ReactNode => {
          const [canEdit, setCanEdit] = useState(false)
          useLayoutEffect(() => setCanEdit(mode === "visible"), [mode])
          return createElement(Activity, { mode, children: panelFor({ id: "a", canEdit }) })
        }
        const root = await hostInto(wrap(createElement(Page, { mode: "visible" })))
        await started()
        await acting(() => root.render(wrap(createElement(Page, { mode: "hidden" }))))
        settle()
        await acting(() => root.render(wrap(createElement(Page, { mode: "visible" }))))
        await started()
        expect(output()).toBe("open, told 1")
      }
    )

    test(named("an event that the view raises as it is mounted is heard after those of the first step"), async () => {
      const heard: Array<string> = []
      await hostInto(wrap(host({
        program: echo,
        tell: 1,
        onEvent: (event) => void heard.push(event),
        fork: heldFork,
        view: (model, dispatch) =>
          createElement("input", { autoFocus: true, onFocus: () => dispatch("Clicked"), readOnly: true, value: model })
      })))
      await started()
      expect(heard).toEqual(["told 1", "clicked at 1", "loaded"])
    })

    test(named("an event that the view raises in a layout effect is heard by the onEvent of that render"), async () => {
      const heard: Array<string> = []
      const Sends = ({ render, send }: Readonly<{ render: number; send: () => void }>) => {
        useLayoutEffect(() => {
          if (render === 2) send()
          // oxlint-disable-next-line react-hooks/exhaustive-deps -- once, as the second render is drawn
        }, [render])
        return null
      }
      const node = (render: number) =>
        host({
          program: echo,
          onEvent: (event) => void heard.push(`${event}, of render ${render}`),
          fork: heldFork,
          view: (_, dispatch) => createElement(Sends, { render, send: () => dispatch("Clicked") })
        })
      const root = await hostInto(wrap(node(1)))
      await started()
      heard.length = 0
      await acting(() => root.render(wrap(node(2))))
      expect(heard).toEqual(["clicked at 0, of render 2"])
    })

    test(
      named(
        "an application that renders as it hears the first step of a program started again leaves it the newer tell"
      ),
      async () => {
        const heard: Array<string> = []
        let sets = false
        const Page = ({ mode }: Readonly<{ mode: "visible" | "hidden" }>): ReactNode => {
          const [told, setTold] = useState(1)
          return createElement(Activity, {
            mode,
            children: host({
              program: echo,
              tell: told,
              onEvent: (event) => {
                heard.push(event)
                if (sets && event === "told 1") flushSync(() => setTold(2))
              },
              fork: heldFork,
              view: echoView
            })
          })
        }
        const root = await hostInto(wrap(createElement(Page, { mode: "visible" })))
        await started()
        await acting(() => root.render(wrap(createElement(Page, { mode: "hidden" }))))
        settle()
        sets = true
        heard.length = 0
        await acting(() => root.render(wrap(createElement(Page, { mode: "visible" }))))
        await started()
        expect([heard, button("2").textContent]).toEqual([["told 1", "told 2", "loaded"], "2"])
      }
    )

    test(
      named(
        "an onEvent that throws ends the run, reported once and thrown to the error boundary: in onEvent, or in render for the first step"
      ),
      async () => {
        const throwing = (on: string, tell: number) =>
          createElement(
            Boundary,
            null,
            host({
              program: echo,
              tell,
              onEvent: (event) => {
                if (event === on) throw new Error(`on ${on}`)
              },
              fork: heldFork,
              view: echoView
            })
          )
        const later = await reportedIn(async () => {
          await hostInto(wrap(throwing("clicked at 1", 1)))
          await started()
          await acting(() => {
            button("1").click()
            settle()
          })
          expect(element("#app").textContent).toBe("Crashed")
        })
        expect(later).toEqual(["onEvent: Error: on clicked at 1"])
        const first = await reportedIn(async () => {
          await hostInto(wrap(throwing("told 1", 1)))
          await started()
          expect(element("#app").textContent).toBe("Crashed")
        })
        expect(first).toEqual(["render: Error: on told 1"])
      }
    )

    test(named("an onEvent that throws on the first step, as it closes Host, is reported once"), async () => {
      const Page = (): ReactNode => {
        const [open, setOpen] = useState(true)
        return open
          ? host({
            program: echo,
            tell: 1,
            onEvent: () => {
              setOpen(false)
              throw new Error("No such customer")
            },
            fork: heldFork,
            view: echoView
          })
          : "Closed"
      }
      const reported = await reportedIn(async () => {
        await hostInto(wrap(createElement(Page)))
        await started()
      })
      expect([element("#app").textContent, reported]).toEqual(["Closed", ["render: Error: No such customer"]])
    })

    // The run of each begins only once a layer is built, which never is.
    test.each(["in the task that mounted it", "two microtasks later", "as Activity starts it again"] as const)(
      named("a defect met before a run that never begins is reported once, unmounted %s"),
      async (when) => {
        const runtime = ManagedRuntime.make(Layer.effectDiscard(Effect.never))
        let close = () => {}
        let throws = when !== "as Activity starts it again"
        const Page = ({ mode }: Readonly<{ mode: "visible" | "hidden" }>): ReactNode => {
          const [open, setOpen] = useState(true)
          close = () => flushSync(() => setOpen(false))
          return open
            ? createElement(Activity, {
              mode,
              children: host({
                program: echo,
                tell: 1,
                onEvent: () => {
                  if (!throws) return
                  if (when === "as Activity starts it again") close()
                  throw new Error("No such customer")
                },
                fork: runtime.runFork,
                view: echoView
              })
            })
            : "Closed"
        }
        const reported = await reportedIn(async () => {
          const root = rootIn(page())
          const show = (mode: "visible" | "hidden") => flushSync(() => root.render(wrap(createElement(Page, { mode }))))
          show("visible")
          if (when === "two microtasks later") {
            await Promise.resolve()
            await Promise.resolve()
          }
          if (when === "as Activity starts it again") {
            await started()
            show("hidden")
            await started()
            throws = true
            show("visible")
          } else close()
          await started()
        })
        expect([element("#app").textContent, reported]).toEqual(["Closed", ["render: Error: No such customer"]])
        await runtime.dispose()
      }
    )

    test(
      named("unmounted before its run begins, a program that met no defect reports none, and runs nothing"),
      async () => {
        const log: Array<string> = []
        const runtime = ManagedRuntime.make(Layer.effectDiscard(Effect.never))
        const reported = await reportedIn(async () => {
          const root = await hostInto(wrap(host({
            program: panelOf(log),
            options: { flags: { id: "1" } },
            tell: role(true),
            onEvent: () => {},
            fork: runtime.runFork,
            view: panelView
          })))
          await acting(() => button("Save").click())
          await started()
          await acting(() => root.render(null))
          await started()
        })
        expect([log, reported]).toEqual([[], []])
        await runtime.dispose()
      }
    )

    test(
      named("an onEvent that throws on the first step of a program that Activity starts again is reported once"),
      async () => {
        let throws = false
        const node = (mode: "visible" | "hidden") =>
          wrap(createElement(
            Boundary,
            null,
            createElement(Activity, {
              mode,
              children: host({
                program: echo,
                tell: 1,
                onEvent: () => {
                  if (throws) throw new Error("No such customer")
                },
                fork: heldFork,
                view: echoView
              })
            })
          ))
        const reported = await reportedIn(async () => {
          const root = await hostInto(node("visible"))
          await started()
          await acting(() => root.render(node("hidden")))
          settle()
          throws = true
          await acting(() => root.render(node("visible")))
          await started()
        })
        expect([element("#app").textContent, reported]).toEqual(["Crashed", ["render: Error: No such customer"]])
      }
    )

    // React may render the program started anew only once `<Activity>` has hidden it.
    test(named("shown again by Activity, the events of the first step are heard before the run begins"), async () => {
      const log: Array<string> = []
      const node = (mode: "visible" | "hidden") =>
        wrap(createElement(Activity, {
          mode,
          children: host({
            program: echo,
            tell: 1,
            onEvent: (event) => void log.push(event),
            fork: (effect) => {
              log.push("forked")
              return heldFork(effect.pipe(Effect.onExit(() => Effect.sync(() => log.push("ended")))))
            },
            view: echoView
          })
        }))
      const root = await hostInto(node("visible"))
      await started()
      await acting(() => root.render(node("hidden")))
      settle()
      log.length = 0
      flushSync(() => root.render(node("visible")))
      await Promise.resolve()
      await Promise.resolve()
      flushSync(() => root.render(node("hidden")))
      await Promise.resolve()
      await Promise.resolve()
      settle()
      expect(log).toEqual(["told 1", "forked", "ended"])
      await acting(() => root.render(node("visible")))
      expect(log.slice(3)).toEqual(["told 1", "forked"])
    })

    test(
      named("an application that unmounts Host as it hears the first step of a program started again ends its run"),
      async () => {
        const runs: Array<string> = []
        let closes = false
        const Page = ({ mode }: Readonly<{ mode: "visible" | "hidden" }>): ReactNode => {
          const [open, setOpen] = useState(true)
          return open
            ? createElement(Activity, {
              mode,
              children: host({
                program: echo,
                tell: 1,
                onEvent: (event) => {
                  if (closes && event === "told 1") flushSync(() => setOpen(false))
                },
                fork: (effect) => {
                  runs.push("forked")
                  return heldFork(effect.pipe(Effect.onExit(() => Effect.sync(() => runs.push("ended")))))
                },
                view: echoView
              })
            })
            : "Closed"
        }
        const root = await hostInto(wrap(createElement(Page, { mode: "visible" })))
        await started()
        await acting(() => root.render(wrap(createElement(Page, { mode: "hidden" }))))
        settle()
        closes = true
        await acting(() => root.render(wrap(createElement(Page, { mode: "visible" }))))
        await started()
        settle()
        expect([runs, element("#app").textContent]).toEqual([["forked", "ended", "forked", "ended"], "Closed"])
      }
    )
  }

  // Never called: what the compiler refuses.
  test("the types ask for onEvent, and take a tell, exactly where the program has events and external messages", () => {
    const flags = { id: "a" }
    const options = { flags }
    const view = panelView
    const onEvent = (event: SavedEvent): void => void event
    const later = async (event: SavedEvent) => {
      await Promise.resolve(event)
    }
    const written = [
      () => host({ program: panel, options, onEvent, view }),
      () => host({ program: panel, options, onEvent: later, tell: role(true), view }),
      () => host({ program: panel, options, onEvent: ({ id }) => Promise.resolve(id), view })
    ]
    const mistakes = [
      // @ts-expect-error its events would go unheard
      () => host({ program: panel, options, view }),
      // @ts-expect-error an effect, which nothing would run
      () => host({ program: panel, options, onEvent: (event) => Effect.log(event), view }),
      // @ts-expect-error an external message that it does not have
      () => host({ program: panel, options, onEvent, tell: { _tag: "RoleChange", canEdit: true }, view }),
      // @ts-expect-error a message of its own, which is dispatched
      () => host({ program: panel, options, onEvent, tell: { _tag: "SaveClicked" }, view }),
      // @ts-expect-error it has flags all the same
      () => host({ program: panel, onEvent, view }),
      // @ts-expect-error a program with no external messages is told nothing
      () => host({ program: counter, tell: role(true), view: counterView }),
      // @ts-expect-error a program with no events has nothing to hear
      () => host({ program: counter, onEvent, view: counterView })
    ]
    expect([written.length, mistakes.length]).toEqual([3, 7])
  })
})

// React runs the effects of a render that no event of the user's asked for in a later task, once the browser has painted:
// what the user does before that task is done here in a microtask of the render's own task, which `acting` and
// `flushSync` would hide.
describe("before React would run its effects", () => {
  // As a render is on the page, types two keys, each after what the one before it drew in microtasks alone, and gives
  // what the field then shows.
  const typist = () => {
    const { promise, settled } = witness<ReadonlyArray<string>>()
    let armed = false
    const keys = async () => {
      const shown: Array<string> = []
      for (const key of ["a", "b"]) {
        const input = element<HTMLInputElement>("input")
        type(input, input.value + key)
        for (let turns = 0; turns < 10; turns += 1) await Promise.resolve()
        shown.push(input.value)
      }
      settled(shown)
    }
    const Typist = ({ model, children }: Readonly<{ model: NoteModel; children: ReactNode }>): ReactNode => {
      useLayoutEffect(() => {
        if (!armed) return
        armed = false
        queueMicrotask(() => void keys())
      }, [model])
      return children
    }
    const view: View<NoteModel, NoteMessage> = (model, dispatch) =>
      createElement(Typist, { model, children: noteView(model, dispatch) })
    return { view, shown: promise, arm: () => void (armed = true) }
  }

  test("the keys typed as Draw first draws are each drawn before the next, and none is lost", async () => {
    const { arm, shown, view } = typist()
    const { app } = start(note)
    arm()
    rootIn(page()).render(createElement(bridge.Draw<NoteModel, NoteMessage>, { app, view }))
    expect(await shown).toEqual(["a", "ab"])
    expect(app.model().note).toBe("ab")
  })

  test("the keys typed as React hydrates Draw are each drawn before the next, and none is lost", async () => {
    const { arm, shown, view } = typist()
    const { app } = start(note)
    const node = createElement(bridge.Draw<NoteModel, NoteMessage>, { app, view })
    const into = page()
    into.innerHTML = renderToString(node)
    arm()
    roots.push(hydrateRoot(into, node))
    expect(await shown).toEqual(["a", "ab"])
  })

  test("the keys typed as Host draws the program that Activity started anew are each drawn before the next", async () => {
    const { arm, shown, view } = typist()
    let forks = 0
    const node = (mode: "visible" | "hidden") =>
      createElement(Activity, {
        mode,
        children: host({
          program: note,
          // The second is of the program started anew, which React has yet to draw.
          fork: (effect) => {
            forks += 1
            if (forks === 2) arm()
            return heldFork(effect)
          },
          view
        })
      })
    const root = await hostInto(node("visible"))
    await started()
    await acting(() => root.render(node("hidden")))
    settle()
    root.render(node("visible"))
    expect(await shown).toEqual(["a", "ab"])
  })

  test("a message that the view sends in a layout effect as it is mounted is drawn before the browser paints", async () => {
    const { promise, settled } = witness<string | null>()
    const Counts = ({ dispatch }: Readonly<{ dispatch: Dispatch<CounterMessage> }>): ReactNode => {
      useLayoutEffect(() => {
        dispatch("Increment")
        queueMicrotask(() => settled(element("output").textContent))
      }, [dispatch])
      return null
    }
    const { app } = start(counter)
    rootIn(page()).render(createElement(bridge.Draw<CounterModel, CounterMessage>, {
      app,
      view: (model, dispatch) =>
        createElement("main", null, createElement("output", null, model.count), createElement(Counts, { dispatch }))
    }))
    expect(await promise).toBe("1")
  })
})

describe("hydrated by hydrateRoot", () => {
  type Loading = Readonly<{ note: string; loaded: boolean }>
  type Typed = Readonly<{ _tag: "NoteTyped"; value: string }>
  const commands: Array<string> = []
  const loading = program<{ state: Loading; message: "Loaded" | Typed; command: "Load" }>().make({
    init: { state: { note: "", loaded: false }, commands: ["Load"] },
    update: (message) => (held) =>
      message === "Loaded" ? { state: { ...held, loaded: true } } : { state: { ...held, note: message.value } },
    runCommand: () =>
      Effect.sync(() => {
        commands.push("started")
        return Opt.some("Loaded" as const)
      }),
    makeModel: (held) => ({ ...held, typed: { _tag: "NoteTyped" } as const })
  })
  const loadingView: View<ModelOf<typeof loading>, MessageOf<typeof loading>> = (model, dispatch) =>
    createElement(
      "main",
      null,
      createElement("input", field(model.note, (value) => dispatch({ ...model.typed, value }))),
      createElement("output", null, model.loaded ? "Loaded" : "Loading")
    )
  const hydrate = async (node: () => ReactNode) => {
    const into = page()
    into.innerHTML = renderToString(node())
    const input = element<HTMLInputElement>("input")
    const recovered: Array<unknown> = []
    await acting(() =>
      void roots.push(hydrateRoot(into, node(), { onRecoverableError: (error) => void recovered.push(error) }))
    )
    return { input, recovered }
  }

  test("Host keeps the elements the server drew, and forks its run once React has hydrated them", async () => {
    commands.length = 0
    const { input, recovered } = await hydrate(() =>
      host({
        program: loading,
        // Forked on Effect's own scheduler, the run applies at once what `init` starts: forked before the render that
        // hydrates, that render would draw "Loaded".
        fork: (effect) => {
          commands.push("forked")
          return Effect.runFork(effect)
        },
        view: (model, dispatch) => {
          commands.push(`drawn ${model.loaded ? "Loaded" : "Loading"}`)
          return loadingView(model, dispatch)
        }
      })
    )
    expect(element("input")).toBe(input)
    // Drawn on the server, then by the render that hydrates.
    expect([recovered.map(String), commands, state()]).toEqual([
      [],
      ["drawn Loading", "drawn Loading", "forked", "started", "drawn Loaded"],
      ["Loaded"]
    ])
    await acting(() => type(input, "Ada"))
    expect(element("input")).toBe(input)
    expect(input.value).toBe("Ada")
  })

  test("Host started with flags keeps the elements the server drew from the same flags", async () => {
    const { input, recovered } = await hydrate(() =>
      host({ program: lid, options: { flags: "Opened" }, fork: heldFork, view: lidView })
    )
    expect(element("input")).toBe(input)
    expect([recovered.map(String), input.value, state()]).toEqual([[], "draft", ["draft"]])
    await started()
    await acting(() => type(input, "draft!"))
    expect([element("input"), state()]).toEqual([input, ["draft!"]])
  })

  test("Host told a value keeps the elements the server drew, told the same", async () => {
    const role = program<{ state: string; external: string }>().make({
      init: { state: "guest" },
      external: (role) => () => ({ state: role }),
      makeModel: (role) => role
    })
    const { input, recovered } = await hydrate(() =>
      host({
        program: role,
        tell: "admin",
        fork: heldFork,
        view: (role) => createElement("input", { value: role, readOnly: true })
      })
    )
    expect(element("input")).toBe(input)
    expect([recovered.map(String), input.value]).toEqual([[], "admin"])
  })

  test("Draw keeps the elements the server drew of the state current as React hydrates it", async () => {
    commands.length = 0
    const { app, run } = start(loading)
    const { input, recovered } = await hydrate(() =>
      createElement(bridge.Draw<ModelOf<typeof loading>, MessageOf<typeof loading>>, { app, view: loadingView })
    )
    expect(element("input")).toBe(input)
    expect([recovered.map(String), state()]).toEqual([[], ["Loading"]])
    forked(run)
    await acting(() => settle())
    expect([commands, state()]).toEqual([["started"], ["Loaded"]])
    type(input, "Ada")
    drawn()
    expect(element("input")).toBe(input)
    expect(app.model().note).toBe("Ada")
  })
})

describe("a makeModel that throws under Draw", () => {
  // The application started the program: nothing gives the defect to `die`, and the run records it where it was read.
  test("is thrown as Draw renders, for the nearest error boundary, and the run dies of that one defect", async () => {
    const thrown = new Error("A model that cannot be made")
    const fragile = {
      ...counter,
      makeModel: (state: Parameters<typeof counter.makeModel>[0]) => {
        if (state.count > 0) throw thrown
        return counter.makeModel(state)
      }
    }
    const caught = witness<unknown>()
    const { app, run } = start(fragile)
    const root = createRoot(page(), { onCaughtError: (error) => caught.settled(error) })
    roots.push(root)
    await acting(() =>
      root.render(createElement(
        Boundary,
        null,
        createElement(bridge.Draw<CounterModel, CounterMessage>, {
          app,
          view: counterView
        })
      ))
    )
    const fiber = forked(run)
    settle()
    await acting(() => button("+").click())
    const error = await caught.promise
    settle()
    const exit = fiber.pollUnsafe()
    if (exit === undefined || !Exit.isFailure(exit)) throw new Error("The run did not die")
    expect(element("#app").textContent).toBe("Crashed")
    expect(error).toBeInstanceOf(ProgramDefect)
    expect(error).toMatchObject({ where: "render", cause: thrown })
    expect(exit.cause.reasons.map((reason) => reason._tag === "Die" ? reason.defect : reason._tag)).toEqual([error])
  })
})

describe("a view that throws under Draw", () => {
  test("is an error of the application: the nearest error boundary gets what it threw, as it is", async () => {
    const thrown = new Error("A view that cannot draw")
    const caught = witness<unknown>()
    const { app, run } = start(counter)
    const root = createRoot(page(), { onCaughtError: (error) => caught.settled(error) })
    roots.push(root)
    await acting(() =>
      root.render(createElement(
        Boundary,
        null,
        createElement(bridge.Draw<CounterModel, CounterMessage>, {
          app,
          view: (model, dispatch) => {
            if (model.count > 0) throw thrown
            return counterView(model, dispatch)
          }
        })
      ))
    )
    forked(run)
    settle()
    await acting(() => button("+").click())
    expect(await caught.promise).toBe(thrown)
    settle()
    expect(element("#app").textContent).toBe("Crashed")
  })
})

describe("what the bridge to React leaves out", () => {
  // An alarm of what the guide leaves unspecified ("Bridges", "What is left out", a value that a script
  // writes): React keeps the value it gave a controlled input, through the element's own `value`, a script's write goes
  // there too, so the input event finds no change, and React calls no `onChange`. It rests on React alone, and is the
  // killer of no mutation.
  test("a text a script writes into an input, and announces with an input event, is lost, where one typed is stored", () => {
    const { app, run } = start(note)
    drawRun({ app, run }, noteView)
    const input = element<HTMLInputElement>("input")
    type(input, "Ada")
    drawn()
    expect(app.model().note).toBe("Ada")
    input.value = "Bob"
    input.dispatchEvent(new Event("input", { bubbles: true }))
    drawn()
    expect(app.model().note).toBe("Ada")
  })
})

describe("what an application does beside the program", () => {
  test("a field drawn alone, and then in a fragment beside a note, is kept, with its focus", () => {
    drawRun<NoteModel, NoteMessage>(start(note), (model, dispatch) => {
      const input = createElement("input", field(model.note, (value) => dispatch({ ...model.typed, value })))
      return model.note === "" ? input : createElement(Fragment, null, input, createElement("p", null, "Too short"))
    })
    const input = element<HTMLInputElement>("input")
    input.focus()
    type(input, "a")
    drawn()
    expect(element("p").textContent).toBe("Too short")
    expect(element("input")).toBe(input)
    expect(document.activeElement).toBe(input)
  })

  test("a field a component mounts from its own state shows the program's value, and what is typed is stored", async () => {
    const Toggle = ({ children }: Readonly<{ children: ReactNode }>): ReactNode => {
      const [shown, setShown] = useState(false)
      return createElement("div", null, drawButton("Show", () => setShown(true)), shown ? children : null)
    }
    const app = hostNote((model, dispatch) =>
      createElement(
        "main",
        null,
        createElement(
          Toggle,
          null,
          createElement("input", field(model.note, (value) => dispatch({ ...model.typed, value })))
        )
      )
    )
    await hostInto(app.node)
    await started()
    app.send({ _tag: "NoteTyped", value: "Ada" })
    drawn()
    await acting(() => button("Show").click())
    const input = element<HTMLInputElement>("input")
    expect(input.value).toBe("Ada")
    type(input, "Adam")
    expect(app.note()).toBe("Adam")
  })

  // React restores a controlled element to the props it was drawn with once its handler has run, when the render it
  // scheduled made no change: so a key the state rejects is taken back, though `memo` skips the field.
  test("a key the state rejects, in a field that memo skips, is taken back", async () => {
    type Typed = ModelOf<typeof lock>["typed"]
    // Its props are the same while the state is: the text, what is typed as the model holds it, and the dispatch.
    const Field = memo((
      { value, typed, dispatch }: Readonly<{ value: string; typed: Typed; dispatch: Dispatch<MessageOf<typeof lock>> }>
    ) => createElement("input", field(value, (text) => dispatch({ ...typed, value: text }))))
    const view: View<ModelOf<typeof lock>, MessageOf<typeof lock>> = (model, dispatch) =>
      createElement(
        "main",
        null,
        createElement(Field, { value: model.text, typed: model.typed, dispatch }),
        model._tag === "Open" ? drawButton("Lock", () => dispatch(model.lock)) : null
      )
    const { app, run } = start(lock)
    drawRun({ app, run }, view)
    const input = element<HTMLInputElement>("input")
    type(input, "Ada")
    await acting(() => button("Lock").click())
    type(input, "Ada!")
    drawn()
    expect([input.value, app.model().text]).toEqual(["Ada", "Ada"])
  })

  test("a field Suspense hides, and shows again, shows the value the program put there meanwhile", async () => {
    let pending: Promise<void> | undefined
    let release = () => {}
    const Gate = (): ReactNode => {
      if (pending !== undefined) use(pending)
      return null
    }
    const app = hostNote((model, dispatch) =>
      createElement(
        "main",
        null,
        createElement(
          Suspense,
          { fallback: "Loading" },
          createElement(Gate),
          createElement("input", field(model.note, (value) => dispatch({ ...model.typed, value })))
        ),
        createElement("output", null, model.note)
      )
    )
    await hostInto(app.node)
    await started()
    const typedInto = element<HTMLInputElement>("input")
    type(typedInto, "Ada")
    expect(state()).toEqual(["Ada"])
    pending = new Promise((resolve) => {
      release = () => {
        pending = undefined
        resolve()
      }
    })
    await acting(() => app.send("Cleared"))
    expect(state()).toEqual([""])
    await acting(async () => release())
    expect(element("input")).toBe(typedInto)
    expect(typedInto.value).toBe("")
    type(typedInto, "Bob")
    expect(app.note()).toBe("Bob")
  })

  // React renders a store's change in no transition: one made in `startTransition` is drawn as any other.
  test("a key whose message is sent in startTransition is stored, and drawn before React renders any transition", async () => {
    const app = hostNote((model, dispatch) =>
      createElement(
        "main",
        null,
        createElement(
          "input",
          field(model.note, (value) => startTransition(() => dispatch({ ...model.typed, value })))
        ),
        createElement("output", null, model.note)
      )
    )
    await hostInto(app.node)
    await started()
    const input = element<HTMLInputElement>("input")
    type(input, "Ada")
    drawn()
    expect([app.note(), input.value, state()]).toEqual(["Ada", "Ada", ["Ada"]])
  })

  test("while a transition of the application waits, a new state is drawn, and the transition draws the state current when it ends", async () => {
    let pending: Promise<void> | undefined
    let release = () => {}
    const Gate = (): ReactNode => {
      if (pending !== undefined) use(pending)
      return createElement("p", null, "More")
    }
    const More = ({ children }: Readonly<{ children: ReactNode }>): ReactNode => {
      const [shown, setShown] = useState(false)
      const [waiting, startShowing] = useTransition()
      return createElement(
        "div",
        null,
        drawButton(waiting ? "Waiting" : "Show", () => startShowing(() => setShown(true))),
        shown ? createElement(Gate) : null,
        children
      )
    }
    const app = hostNote((model) => createElement(More, null, createElement("output", null, model.note)))
    await hostInto(app.node)
    await started()
    pending = new Promise((resolve) => {
      release = () => {
        pending = undefined
        resolve()
      }
    })
    await acting(() => button("Show").click())
    expect(button("Waiting").textContent).toBe("Waiting")
    expect(document.querySelector("p")).toBeNull()
    app.send({ _tag: "NoteTyped", value: "Ada" })
    drawn()
    expect(state()).toEqual(["Ada"])
    expect(document.querySelector("p")).toBeNull()
    await acting(async () => release())
    expect([element("p").textContent, button("Show").textContent, state()]).toEqual(["More", "Show", ["Ada"]])
  })

  test("a part drawn from useDeferredValue of the model shows it later, and the field shows the program's value at once", async () => {
    const Later = ({ note }: Readonly<{ note: string }>): ReactNode =>
      createElement("output", null, useDeferredValue(note))
    const app = hostNote((model, dispatch) =>
      createElement(
        "main",
        null,
        createElement("input", field(model.note, (value) => dispatch({ ...model.typed, value }))),
        createElement(Later, { note: model.note })
      )
    )
    await hostInto(app.node)
    await started()
    const input = element<HTMLInputElement>("input")
    // `act` renders what React deferred once its callback has returned.
    let first: ReadonlyArray<unknown> = []
    await acting(() => {
      type(input, "Ada")
      drawn()
      first = [app.note(), input.value, state()]
    })
    expect(first).toEqual(["Ada", "Ada", [""]])
    expect(state()).toEqual(["Ada"])
  })

  test("an input drawn through a portal writes into its run", async () => {
    const app = hostNote((model, dispatch) =>
      createElement(
        "main",
        null,
        createPortal(
          createElement("input", field(model.note, (value) => dispatch({ ...model.typed, value }))),
          element("#aside")
        )
      )
    )
    await hostInto(app.node)
    await started()
    const input = element<HTMLInputElement>("#aside input")
    type(input, "Ada")
    expect([input.value, app.note()]).toEqual(["Ada", "Ada"])
  })

  // As a component of a library is: it keeps the text it shows in its own state, takes `value` and `onChange`, and
  // takes a new `value` from its props in an effect.
  test("a component with state of its own and value and onChange props stores what is typed, and shows the program's", async () => {
    const Library = (
      { value, onChange }: Readonly<{ value: string; onChange: (value: string) => void }>
    ): ReactNode => {
      const [text, setText] = useState(value)
      useEffect(() => setText(value), [value])
      return createElement("input", {
        value: text,
        onChange: (event: { target: { value: string } }) => {
          setText(event.target.value)
          onChange(event.target.value)
        }
      })
    }
    const app = hostNote((model, dispatch) =>
      createElement(
        "main",
        null,
        createElement(Library, {
          value: model.note,
          onChange: (value: string) => dispatch({ ...model.typed, value })
        })
      )
    )
    await hostInto(app.node)
    await started()
    const input = element<HTMLInputElement>("input")
    await acting(() => type(input, "Ada"))
    expect([input.value, app.note()]).toEqual(["Ada", "Ada"])
    await acting(() => app.send("Cleared"))
    expect(input.value).toBe("")
  })
})

describe("a view drawn alone, with a dispatch that records", () => {
  // A view is a function: the test draws it in a root of its own, with no program, acts on each control, and compares
  // what was sent with what the model holds. It finds only the controls it acts on.
  const sentBy = <Model, Message>(
    view: View<Model, Message>,
    model: Model,
    acts: () => void
  ): ReadonlyArray<Message> => {
    const sent: Array<Message> = []
    const root = rootIn(page())
    flushSync(() => root.render(view(model, (message) => void sent.push(message))))
    acts()
    return sent
  }

  // What the model holds, in the order the test acts: −, then +.
  const counterMessagesOf = (model: CounterModel): ReadonlyArray<CounterMessage> =>
    model._tag === "Counting" ? [model.decrement, model.increment] : [model.increment]

  test.each([0, 2])("the counter's view sends what its model holds, at %d", (count) => {
    const model = counter.makeModel({ count })
    expect(sentBy(counterView, model, () => {
      button("−").click()
      button("+").click()
    })).toEqual(counterMessagesOf(model))
  })

  // What the model holds, in the order the test acts: what is typed, filled with the text given, where the model shows
  // an editor, then Save. A click of a disabled button sends nothing.
  const formMessagesOf = ({ editor }: FormModel, text: string): ReadonlyArray<FormMessage> =>
    editor._tag === "Saving"
      ? []
      : [{ ...editor.typed, value: text }, ...(editor._tag === "Named" ? [editor.save] : [])]

  test.each(
    [
      ["Blank", Draft.Editing({ name: "", failed: Opt.none() })],
      ["Named", Draft.Editing({ name: "Ada", failed: Opt.none() })],
      ["Saving", Draft.Saving({ name: "Ada" })]
    ] as const
  )("the form's view sends what its model holds, %s", (_, draft) => {
    const model = form.makeModel({ draft, saved: [] })
    expect(sentBy(formView, model, () => {
      type(element<HTMLInputElement>("input"), "Ada!")
      element<HTMLButtonElement>("button").click()
    })).toEqual(formMessagesOf(model, "Ada!"))
  })
})

// One program, drawn by snabbdom and by `Draw` at once, each in a root of its own inside `#app`, over the one `App`.
describe("together, React beside snabbdom", () => {
  // The bridge to snabbdom draws a notice in a microtask, as React renders one: the test awaits it.
  const microtask = () => new Promise<void>((resolve) => queueMicrotask(resolve))

  test("a click in either renderer is drawn by both", async () => {
    page().innerHTML = "<div id=\"snabbdom\"></div><div id=\"react\"></div>"
    const { app, run } = start(counter)
    drawing(
      drawWithSnabbdom(element("#snabbdom"), {
        app,
        view: (model, dispatch) =>
          h("main", [
            h("output", String(model.count)),
            h("button", {
              on: { click: () => dispatch(model.increment) }
            }, "+")
          ])
      })
    )
    drawIn(rootIn(element("#react")), counterView)(app)
    forked(run)
    settle()
    const counts = () => [element("#snabbdom output").textContent, element("#react output").textContent]
    expect(counts()).toEqual(["0", "0"])
    element<HTMLButtonElement>("#react button:last-of-type").click()
    drawn()
    await microtask()
    expect(counts()).toEqual(["1", "1"])
    element<HTMLButtonElement>("#snabbdom button").click()
    drawn()
    await microtask()
    expect(counts()).toEqual(["2", "2"])
  })

  test("each input shows what was typed into the other, and keeps its element", async () => {
    page().innerHTML = "<div id=\"snabbdom\"></div><div id=\"react\"></div>"
    const { app, run } = start(form)
    drawing(drawWithSnabbdom(element("#snabbdom"), { app, view: snabbdomFormView }))
    drawIn(rootIn(element("#react")), formView)(app)
    forked(run.pipe(Effect.provideService(Storage, Storage.of({ save: () => Effect.void }))))
    settle()
    const inSnabbdom = element<HTMLInputElement>("#snabbdom input")
    const inReact = element<HTMLInputElement>("#react input")
    type(inReact, "Ada")
    drawn()
    await microtask()
    expect([inSnabbdom.value, inReact.value]).toEqual(["Ada", "Ada"])
    type(inSnabbdom, "Adam")
    drawn()
    await microtask()
    expect(element("#snabbdom input")).toBe(inSnabbdom)
    expect(element("#react input")).toBe(inReact)
    expect([inSnabbdom.value, inReact.value]).toEqual(["Adam", "Adam"])
  })
})

// The premises of the bridge on React (`docs/premises.md`), checked on React alone. Of the first, react.dev
// ("<input>") says that a controlled input's state is updated synchronously in `onChange`, of a state variable, not of
// a store.
describe("React, as the bridge rests on it", () => {
  test("a controlled input keeps what is typed, its caret and its selection when a store read with useSyncExternalStore is updated during its onChange", () => {
    let value = "Ada"
    const listeners = new Set<() => void>()
    const subscribe = (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    }
    const set = (next: string) => {
      value = next
      // oxlint-disable-next-line unicorn/no-useless-spread -- a listener may subscribe or unsubscribe while it is told
      for (const listener of [...listeners]) listener()
    }
    const Field = (): ReactNode =>
      createElement("input", {
        value: useSyncExternalStore(subscribe, () => value),
        onChange: (event: { target: { value: string } }) => set(event.target.value)
      })
    flushSync(() => rootIn(page()).render(createElement(Field)))
    const input = element<HTMLInputElement>("input")
    input.focus()
    // A key in the middle: the caret after it.
    setValue(input, "Adda")
    input.setSelectionRange(2, 2)
    input.dispatchEvent(new Event("input", { bubbles: true }))
    drawn()
    expect([input.value, input.selectionStart, input.selectionEnd, value]).toEqual(["Adda", 2, 2, "Adda"])
    // A key that leaves a selection, as an autocompletion does.
    setValue(input, "Addas")
    input.setSelectionRange(3, 5)
    input.dispatchEvent(new Event("input", { bubbles: true }))
    drawn()
    expect([input.value, input.selectionStart, input.selectionEnd, value]).toEqual(["Addas", 3, 5, "Addas"])
    expect(document.activeElement).toBe(input)
  })

  // react.dev ("useSyncExternalStore") says that React renders again when the store changes, not when. The update is
  // made outside any event of React's, as a command's answer or a subscription's message is, and the check is a
  // microtask queued after it: it runs after a microtask the update queued, before any task.
  test("React renders a store read with useSyncExternalStore, updated outside its events, in a microtask", async () => {
    let value = "Ada"
    const listeners = new Set<() => void>()
    const subscribe = (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    }
    const Shown = (): ReactNode => createElement("p", null, useSyncExternalStore(subscribe, () => value))
    flushSync(() => rootIn(page()).render(createElement(Shown)))
    value = "Bob"
    // oxlint-disable-next-line unicorn/no-useless-spread -- a listener may subscribe or unsubscribe while it is told
    for (const listener of [...listeners]) listener()
    const shown = await new Promise<string | null>((resolve) => queueMicrotask(() => resolve(element("p").textContent)))
    expect(shown).toBe("Bob")
  })

  // react.dev says that StrictMode runs one more setup and cleanup of each effect in development, not in which task.
  test("StrictMode runs an effect's cleanup in the task of the effect, before any microtask", async () => {
    const order: Array<string> = []
    let both = () => {}
    const ran = new Promise<void>((resolve) => {
      both = resolve
    })
    const Probe = (): ReactNode => {
      useEffect(() => {
        order.push("effect")
        queueMicrotask(() => {
          order.push("microtask")
          if (order.filter((step) => step === "microtask").length === 2) both()
        })
        return () => void order.push("cleanup")
      }, [])
      return null
    }
    await hostInto(createElement(StrictMode, null, createElement(Probe)))
    await ran
    expect(order).toEqual(["effect", "cleanup", "effect", "microtask", "microtask"])
  })

  test("StrictMode runs an effect's cleanup and the effect in one task as Suspense shows it again", async () => {
    const order: Array<string> = []
    const loaded = Promise.withResolvers<void>()
    const Probe = (): ReactNode => {
      useEffect(() => {
        order.push("effect")
        return () => {
          order.push("cleanup")
          queueMicrotask(() => order.push("microtask"))
        }
      }, [])
      return null
    }
    const Wait = () => {
      use(loaded.promise)
      return null
    }
    const node = (waits: boolean) =>
      createElement(
        StrictMode,
        null,
        createElement(Suspense, { fallback: "Loading" }, createElement(Probe), waits ? createElement(Wait) : null)
      )
    const root = await hostInto(node(false))
    await acting(() => root.render(node(true)))
    expect(element("#app").textContent).toBe("Loading")
    order.length = 0
    await acting(async () => {
      loaded.resolve()
      await loaded.promise
    })
    expect(order).toEqual(["cleanup", "effect", "microtask"])
  })
})
