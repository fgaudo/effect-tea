// `Host` under React's own scheduler, with no `act`, which runs the microtasks before each render: React may end the
// effect of a `Host` that `<Activity>` hides and render it again with no microtask between the two.
import { program } from "@fgaudo/effect-tea"
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, expect, test } from "bun:test"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Opt from "effect/Option"
import {
  Activity,
  Component,
  createElement,
  Fragment,
  type ReactNode,
  StrictMode,
  Suspense,
  use,
  useLayoutEffect,
  useState
} from "react"
import type { Fork } from "./react.ts"

let bridge: typeof import("./react.ts")
let createRoot: typeof import("react-dom/client").createRoot
let flushSync: typeof import("react-dom").flushSync

beforeAll(async () => {
  GlobalRegistrator.register()
  bridge = await import("./react.ts")
  createRoot = (await import("react-dom/client")).createRoot
  flushSync = (await import("react-dom")).flushSync
})
afterAll(() => GlobalRegistrator.unregister())

type Mode = "visible" | "hidden"

// Draws `node` in a root of its own for the time of `work`, and gives what reached `reportError` meanwhile.
const drawing = async (node: ReactNode, work: (into: HTMLElement) => Promise<void>, crashed = () => {}) => {
  const reported: Array<unknown> = []
  const reportError = globalThis.reportError
  globalThis.reportError = (error) => {
    reported.push(error)
    crashed()
  }
  const into = document.body.appendChild(document.createElement("div"))
  const root = createRoot(into, { onCaughtError: () => {} })
  try {
    root.render(node)
    await work(into)
  } finally {
    root.unmount()
    await rendered()
    into.remove()
    globalThis.reportError = reportError
  }
  return reported
}

// Nothing tells that React has no more to render: a window, many times what it takes here.
const rendered = () => new Promise((resolve) => setTimeout(resolve, 40))

// The error boundary of one tab, inside the `<Activity>` that hides the tab.
class Boundary extends Component<Readonly<{ children: ReactNode }>, Readonly<{ hasCrashed: boolean }>> {
  override state = { hasCrashed: false }
  static getDerivedStateFromError() {
    return { hasCrashed: true }
  }
  override render() {
    return this.state.hasCrashed ? "Crashed" : this.props.children
  }
}

// The application closes the tab as it hears of the crash: `Host` sets the death and reports it in one call, so React
// hides the tab in the render that would throw it. It ends the effect of `Host`, and renders the hidden `Host`, in one
// task of its scheduler, before the microtask that takes the death away.
test.failing("a run that dies as Activity hides Host is not thrown once the effect of Host has ended: shown again, it starts anew", async () => {
  const lost = Deferred.makeUnsafe<void>()
  let loads = 0
  const inbox = program<{ state: string; message: "Loaded"; command: "Load" }>().make({
    init: { state: "Loading", commands: ["Load"] },
    update: () => () => ({ state: "Loaded" }),
    runCommand: () =>
      Effect.suspend(() => {
        loads += 1
        return loads === 1
          ? Effect.andThen(Deferred.await(lost), Effect.die(new Error("Lost")))
          : Effect.succeedSome("Loaded" as const)
      }),
    makeModel: (state) => state
  })
  let show = (_: Mode) => {}
  const Tab = (): ReactNode => {
    const [mode, setMode] = useState<Mode>("visible")
    show = setMode
    return createElement(Activity, {
      mode,
      children: createElement(
        Boundary,
        null,
        createElement(bridge.Host<string, string, "Loaded", "Load">, { program: inbox, view: (model) => model })
      )
    })
  }
  const shown: Array<string | null> = []
  const reported = await drawing(createElement(Tab), async (into) => {
    await rendered()
    shown.push(into.textContent)
    Deferred.doneUnsafe(lost, Exit.void)
    await rendered()
    show("visible")
    await rendered()
    shown.push(into.textContent)
  }, () => show("hidden"))
  expect(reported).toMatchObject([{ where: "command" }])
  expect(shown).toEqual(["Loading", "Loaded"])
})

class Drafts extends Context.Service<Drafts, { readonly save: Effect.Effect<void> }>()("Drafts") {}

type RoleChanged = Readonly<{ _tag: "RoleChanged"; canEdit: boolean }>
type DraftLeft = Readonly<{ _tag: "DraftLeft"; text: string }>

// A draft that gives its text back where it may no longer be edited.
const draft = program<{
  state: string
  message: "SaveClicked" | "Saved"
  command: "Save"
  external: RoleChanged
  event: DraftLeft
}>().make({
  init: { state: "Dear Ada" },
  update: (message) => (state) => message === "SaveClicked" ? { state, commands: ["Save"] } : { state },
  external: ({ canEdit }) => (state) => canEdit ? { state } : { state, events: [{ _tag: "DraftLeft", text: state }] },
  runCommand: () =>
    Effect.gen(function*() {
      const drafts = yield* Drafts
      yield* drafts.save
      return Opt.some("Saved" as const)
    }),
  makeModel: (state) => state
})

// `<Activity>` hides the draft, whose `fork` opens what the program needs, and shows it again with another role. Gives
// the events that the application heard.
const heardWith = async (opens: "before it is hidden" | "after it is shown again") => {
  const open = Deferred.makeUnsafe<void>()
  if (opens === "before it is hidden") Deferred.doneUnsafe(open, Exit.void)
  // `Layer.effect` acquires where nothing interrupts, as any `acquireRelease` does.
  const drafts = Layer.effect(
    Drafts,
    Effect.acquireRelease(Effect.as(Deferred.await(open), { save: Effect.void }), () => Effect.void)
  )
  const fork: Fork<Drafts> = (run) => Effect.runFork(Effect.provide(run, drafts))
  const heard: Array<DraftLeft> = []
  let show = (_: Mode, __: boolean) => {}
  const Page = (): ReactNode => {
    const [{ canEdit, mode }, set] = useState<Readonly<{ mode: Mode; canEdit: boolean }>>({
      mode: "visible",
      canEdit: true
    })
    show = (mode, canEdit) => set({ mode, canEdit })
    return createElement(Activity, {
      mode,
      children: createElement(
        bridge.Host<
          string,
          string,
          "SaveClicked" | "Saved",
          "Save",
          Drafts,
          never,
          never,
          never,
          RoleChanged,
          DraftLeft
        >,
        {
          program: draft,
          tell: { _tag: "RoleChanged", canEdit },
          onEvent: (event) => void heard.push(event),
          fork,
          view: (model) => model
        }
      )
    })
  }
  const reported = await drawing(createElement(Page), async () => {
    await rendered()
    show("hidden", true)
    await rendered()
    show("visible", false)
    await rendered()
    Deferred.doneUnsafe(open, Exit.void)
    await rendered()
  })
  expect(reported).toEqual([])
  return heard
}

const once: ReadonlyArray<DraftLeft> = [{ _tag: "DraftLeft", text: "Dear Ada" }]

test("shown again by Activity with another tell, a program whose run had begun is told it once, and its event is heard once", async () => {
  expect(await heardWith("before it is hidden")).toEqual([...once])
})

// The program that `Host` has ended is told the value too, and answers it: nothing stops it until its `fork` has opened.
test.failing("shown again by Activity with another tell, a program whose fork was still opening is told it once, and its event is heard once", async () => {
  expect(await heardWith("after it is shown again")).toEqual([...once])
})

// A part of the view sends as it is shown, in a layout effect, which React runs again as `<Activity>` shows it: the
// program on the page is still the one that `Host` has ended.
const seenWith = async (opens: "before it is hidden" | "after it is shown again") => {
  const open = Deferred.makeUnsafe<void>()
  if (opens === "before it is hidden") Deferred.doneUnsafe(open, Exit.void)
  const fork: Fork<never> = (run) => Effect.runFork(Effect.andThen(Effect.uninterruptible(Deferred.await(open)), run))
  const heard: Array<string> = []
  const applied: Array<string> = []
  const seen = program<{ state: number; message: "Shown"; event: "Seen" }>().make({
    init: { state: 0 },
    update: () => (times) => ({ state: times + 1, events: ["Seen"] }),
    makeModel: (times) => times
  })
  const Part = ({ shown }: Readonly<{ shown: () => void }>) => {
    useLayoutEffect(() => shown(), [])
    return null
  }
  let show = (_: Mode) => {}
  const Page = (): ReactNode => {
    const [mode, setMode] = useState<Mode>("visible")
    show = setMode
    return createElement(Activity, {
      mode,
      children: createElement(bridge.Host<number, number, "Shown", never, never, never, never, never, never, "Seen">, {
        program: seen,
        options: { onApplied: ({ message }) => void applied.push(message) },
        onEvent: (event) => void heard.push(event),
        fork,
        view: (_, dispatch) => createElement(Part, { shown: () => dispatch("Shown") })
      })
    })
  }
  await drawing(createElement(Page), async () => {
    await rendered()
    show("hidden")
    await rendered()
    show("visible")
    await rendered()
    Deferred.doneUnsafe(open, Exit.void)
    await rendered()
  })
  return { applied, heard }
}

test("a view shown again by Activity sends nothing to a program that Host has ended, whose run had begun", async () => {
  expect(await seenWith("before it is hidden")).toEqual({ applied: ["Shown"], heard: ["Seen"] })
})

test.failing("a view shown again by Activity sends nothing to a program that Host has ended, whose fork was still opening", async () => {
  expect(await seenWith("after it is shown again")).toEqual({ applied: ["Shown"], heard: ["Seen"] })
})

// The program counts, and dies of "Broke".
const frail = program<{ state: number; message: "Counted" | "Broke" }>().make({
  init: { state: 0 },
  update: (message) => (state) => {
    if (message === "Broke") throw new Error("Broken")
    return { state: state + 1 }
  },
  makeModel: (state) => state
})

// The run dies once the effect of `Host` has ended, and before the microtask that ends the run. Shown again in that very
// task, the run goes on, and so it is thrown, as under StrictMode, whose extra cleanup and setup are such a task.
test.each([
  ["in the same task, it is thrown", "Crashed"],
  ["later, it starts anew", "Shown 0"]
])("a run that dies just as Activity has hidden Host is reported once; shown again %s", async (when, page) => {
  let send = (_: "Counted" | "Broke") => {}
  let show = (_: Mode) => {}
  const Tab = (): ReactNode => {
    const [mode, setMode] = useState<Mode>("visible")
    show = setMode
    return createElement(Activity, {
      mode,
      children: createElement(
        Boundary,
        null,
        createElement(bridge.Host<number, number, "Counted" | "Broke">, {
          program: frail,
          view: (state, dispatch) => {
            send = dispatch
            return `Shown ${state}`
          }
        })
      )
    })
  }
  const shown: Array<string | null> = []
  const reported = await drawing(createElement(Tab), async (into) => {
    await rendered()
    send("Counted")
    await rendered()
    flushSync(() => show("hidden"))
    send("Broke")
    if (when.startsWith("later")) await rendered()
    flushSync(() => show("visible"))
    await rendered()
    shown.push(into.textContent)
  })
  expect(reported).toMatchObject([{ where: "update" }])
  expect(shown).toEqual([page])
})

// A part of the view sends as `<Suspense>` shows it again, and the run dies on the stack of that layout effect, before
// StrictMode's extra cleanup and setup, which end no run.
test.each([["", false], [", under StrictMode", true]])(
  "a run that dies as Suspense shows Host again is thrown%s",
  async (_, strict) => {
    let armed = false
    const Part = ({ shown }: Readonly<{ shown: () => void }>) => {
      useLayoutEffect(() => shown(), [])
      return null
    }
    const Wait = ({ on }: Readonly<{ on: Promise<void> | undefined }>) => {
      if (on !== undefined) use(on)
      return null
    }
    let wait = (_: Promise<void>) => {}
    const Page = (): ReactNode => {
      const [on, setOn] = useState<Promise<void> | undefined>(undefined)
      wait = setOn
      return createElement(
        Boundary,
        null,
        createElement(
          Suspense,
          { fallback: "Loading" },
          createElement(bridge.Host<number, number, "Counted" | "Broke">, {
            program: frail,
            view: (state, dispatch) => [
              `Shown ${state}`,
              createElement(Part, { key: "part", shown: () => armed ? dispatch("Broke") : undefined })
            ]
          }),
          createElement(Wait, { on })
        )
      )
    }
    const shown: Array<string | null> = []
    const reported = await drawing(
      createElement(strict ? StrictMode : Fragment, null, createElement(Page)),
      async (into) => {
        await rendered()
        shown.push(into.textContent)
        const gate = Promise.withResolvers<void>()
        wait(gate.promise)
        await rendered()
        shown.push(into.textContent)
        armed = true
        gate.resolve()
        // React holds back what a fallback stood for, for some 300 ms after it drew the fallback.
        await new Promise((resolve) => setTimeout(resolve, 450))
        armed = false
        shown.push(into.textContent)
      }
    )
    expect(reported).toMatchObject([{ where: "update" }])
    expect(shown).toEqual(["Shown 0", "Loading", "Crashed"])
  }
)
