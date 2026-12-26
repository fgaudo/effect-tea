// `Host` under React's own scheduler, with no `act`, which runs the microtasks before each render: React may end the
// effect of a `Host` that `<Activity>` hides and render it again with no microtask between the two. And when React runs
// an effect and its cleanup, which `Host` rests on (`docs/premises.md`), with React alone.
import { program, reject, type Step } from "@fgaudo/effect-tea"
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, expect, spyOn, test } from "bun:test"
import * as Channel from "effect/Channel"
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
  startTransition,
  StrictMode,
  Suspense,
  use,
  useEffect,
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
const renders = ["in a task", "at once", "in a transition"] as const
const rendering = (how: typeof renders[number], work: () => void) =>
  how === "at once" ? flushSync(work) : how === "in a transition" ? startTransition(work) : work()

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

// Nothing tells that React has no more to render: a window, many times what it takes here. It is of turns of the loop,
// and not of time alone, since on a loaded machine one timer comes due before the tasks of React have had a turn.
const rendered = async () => {
  for (let turn = 0; turn < 10; turn++) await new Promise((resolve) => setTimeout(resolve, 4))
}
// Does `work` with the clock of React's scheduler held still. The scheduler gives the thread back once a task has run for
// 5 ms, which a loaded machine makes of any task: what React does in one task would be done in two.
const inWholeTasks = async (work: () => Promise<void>) => {
  const clock = spyOn(performance, "now").mockReturnValue(performance.now())
  try {
    await work()
  } finally {
    clock.mockRestore()
  }
}
// React holds back what a fallback stood for, for some 300 ms after it drew the fallback.
const revealed = () => new Promise((resolve) => setTimeout(resolve, 450))

// react.dev says that `<Activity>` cleans up the effects of what it hides, and renders it hidden, not in which order.
test.each(renders)(
  "React cleans up the effects of what Activity hides, and then renders it hidden, with the state that the cleanup set: hidden %s",
  async (how) => {
    const order: Array<string> = []
    let hide = () => {}
    const Probe = (): ReactNode => {
      const [state, set] = useState("clean")
      hide = () => set("set as it is hidden")
      useEffect(() => () => {
        order.push("cleanup")
        set("clean")
      }, [])
      order.push(state)
      return null
    }
    const node = (mode: Mode) => createElement(Activity, { mode, children: createElement(Probe) })
    const root = createRoot(document.createElement("div"))
    root.render(node("visible"))
    await rendered()
    order.length = 0
    rendering(how, () => {
      hide()
      root.render(node("hidden"))
    })
    await rendered()
    expect(order).toEqual(["cleanup", "clean"])
    root.unmount()
    await rendered()
  }
)

// react.dev says that StrictMode runs one more setup and cleanup of each effect in development, not in which task.
const probeInto = (order: Array<string>) => (): ReactNode => {
  useEffect(() => {
    order.push("effect")
    queueMicrotask(() => order.push("microtask"))
    return () => {
      order.push("cleanup")
      queueMicrotask(() => order.push("microtask"))
    }
  }, [])
  return null
}

test.each(renders)(
  "StrictMode runs an effect's cleanup and the effect again before any microtask, mounted %s",
  async (how) => {
    const order: Array<string> = []
    const root = createRoot(document.createElement("div"))
    rendering(how, () => root.render(createElement(StrictMode, null, createElement(probeInto(order)))))
    await rendered()
    expect(order).toEqual(["effect", "cleanup", "effect", "microtask", "microtask", "microtask"])
    root.unmount()
    await rendered()
  }
)

test("StrictMode runs an effect's cleanup and the effect again before any microtask, as Suspense shows it again", async () => {
  const order: Array<string> = []
  const Probe = probeInto(order)
  const gate = Promise.withResolvers<void>()
  const Wait = (): ReactNode => {
    use(gate.promise)
    return null
  }
  const node = (waits: boolean) =>
    createElement(
      StrictMode,
      null,
      createElement(Suspense, { fallback: "Loading" }, createElement(Probe), waits ? createElement(Wait) : null)
    )
  const into = document.createElement("div")
  const root = createRoot(into)
  root.render(node(false))
  await rendered()
  root.render(node(true))
  await rendered()
  expect(into.textContent).toBe("Loading")
  order.length = 0
  gate.resolve()
  await revealed()
  expect(order).toEqual(["cleanup", "effect", "microtask", "microtask"])
  root.unmount()
  await rendered()
})

// The error boundary of one tab.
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
// task of its scheduler, before the microtask that ends the run.
test.each([
  ["inside Activity", true],
  ["around it", false]
])(
  "a run that dies as Activity hides Host is not thrown once the effect of Host has ended: shown again, it starts anew, with the boundary %s",
  async (_, inside) => {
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
      makeViewModel: (state) => state
    })
    let show = (_: Mode) => {}
    const Tab = (): ReactNode => {
      const [mode, setMode] = useState<Mode>("visible")
      show = setMode
      const loading = createElement(bridge.Host<string, string, "Loaded", "Load">, {
        program: inbox,
        view: (viewModel) => viewModel
      })
      return inside
        ? createElement(Activity, { mode, children: createElement(Boundary, null, loading) })
        : createElement(Boundary, null, createElement(Activity, { mode, children: loading }))
    }
    const shown: Array<string | null> = []
    const reported = await drawing(createElement(Tab), async (into) => {
      await rendered()
      shown.push(into.textContent)
      await inWholeTasks(() => {
        Deferred.doneUnsafe(lost, Exit.void)
        return rendered()
      })
      show("visible")
      await rendered()
      shown.push(into.textContent)
    }, () => show("hidden"))
    expect(reported).toMatchObject([{ where: "command" }])
    expect(shown).toEqual(["Loading", "Loaded"])
  }
)

class Drafts extends Context.Service<Drafts, { readonly save: Effect.Effect<void> }>()("Drafts") {}

type Role = "guest" | "editor"

// A draft that only an editor may save.
const draft = program<{ state: string; message: "SaveClicked" | "Saved"; command: "Save"; input: Role }>().make({
  init: { state: "Dear Ada" },
  update: (message, role) => (state) =>
    message === "Saved" ? { state } : role === "editor" ? { state, commands: ["Save"] } : reject,
  runCommand: () =>
    Effect.gen(function*() {
      const drafts = yield* Drafts
      yield* drafts.save
      return Opt.some("Saved" as const)
    }),
  makeViewModel: (state, role) => `${state}, for ${role}`
})

// The draft in `<Activity>`, which lists what its options hear.
const drafted = (mode: Mode, role: Role, fork: Fork<Drafts>, heard: Array<unknown>) =>
  createElement(Activity, {
    mode,
    children: createElement(
      bridge.Host<string, string, "SaveClicked" | "Saved", "Save", Drafts, never, never, never, never, never, Role>,
      {
        program: draft,
        options: { onApplied: ({ message }) => void heard.push(message) },
        input: role,
        fork,
        view: (viewModel) => viewModel
      }
    )
  })

// `<Activity>` hides the draft, whose `fork` opens what the program needs, and shows it again with another role. Gives
// what the options heard, and what the page shows.
const heardWith = async (opens: "before it is hidden" | "after it is shown again") => {
  const open = Deferred.makeUnsafe<void>()
  if (opens === "before it is hidden") Deferred.doneUnsafe(open, Exit.void)
  // `Layer.effect` acquires where nothing interrupts, as any `acquireRelease` does.
  const drafts = Layer.effect(
    Drafts,
    Effect.acquireRelease(Effect.as(Deferred.await(open), { save: Effect.void }), () => Effect.void)
  )
  const fork: Fork<Drafts> = (run) => Effect.runFork(Effect.provide(run, drafts))
  const heard: Array<unknown> = []
  let show = (_: Mode, __: Role) => {}
  const Page = (): ReactNode => {
    const [{ mode, role }, set] = useState<Readonly<{ mode: Mode; role: Role }>>({ mode: "visible", role: "editor" })
    show = (mode, role) => set({ mode, role })
    return drafted(mode, role, fork, heard)
  }
  const shown: Array<string | null> = []
  const reported = await drawing(createElement(Page), async (into) => {
    await rendered()
    show("hidden", "editor")
    await rendered()
    show("visible", "guest")
    await rendered()
    Deferred.doneUnsafe(open, Exit.void)
    await rendered()
    shown.push(into.textContent)
  })
  expect(reported).toEqual([])
  return { heard, shown }
}

// The program that `Host` starts anew starts under the value, and the one that it has ended is given it no more.
test("shown again by Activity with another input, a program whose run had begun starts anew under it, and none is told it", async () => {
  expect(await heardWith("before it is hidden")).toEqual({ heard: [], shown: ["Dear Ada, for guest"] })
})

// Nothing stops the program that `Host` has ended until its `fork` has opened: given the value, it would answer it.
test("shown again by Activity with another input, a program whose fork was still opening starts anew under it, and none is told it", async () => {
  expect(await heardWith("after it is shown again")).toEqual({ heard: [], shown: ["Dear Ada, for guest"] })
})

// The second render comes as the first is drawn, before React has cleaned up the effect of what that one hides: the run
// that `Host` gives the value goes on, and no other starts under it.
test("hidden by Activity and shown again at once with another input, a program is told it once, and goes on", async () => {
  const forks: Array<string> = []
  const fork: Fork<Drafts> = (run) => {
    forks.push("forked")
    return Effect.runFork(Effect.provideService(run, Drafts, { save: Effect.void }))
  }
  const heard: Array<unknown> = []
  let hide = () => {}
  const Page = (): ReactNode => {
    const [{ mode, role }, set] = useState<Readonly<{ mode: Mode; role: Role }>>({ mode: "visible", role: "editor" })
    hide = () => set({ mode: "hidden", role })
    useLayoutEffect(() => {
      if (mode === "hidden") queueMicrotask(() => set({ mode: "visible", role: "guest" }))
    }, [mode])
    return drafted(mode, role, fork, heard)
  }
  const shown: Array<string | null> = []
  await drawing(createElement(Page), async (into) => {
    await rendered()
    hide()
    await rendered()
    shown.push(into.textContent)
  })
  expect([forks, heard, shown]).toEqual([
    ["forked"],
    [{ _tag: "InputChanged", input: "guest" }],
    ["Dear Ada, for guest"]
  ])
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
    makeViewModel: (times) => times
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

test("a view shown again by Activity sends nothing to a program that Host has ended, whose fork was still opening", async () => {
  expect(await seenWith("after it is shown again")).toEqual({ applied: ["Shown"], heard: ["Seen"] })
})

// The program counts, and dies of "Broke".
const frail = program<{ state: number; message: "Counted" | "Broke" }>().make({
  init: { state: 0 },
  update: (message) => (state) => {
    if (message === "Broke") throw new Error("Broken")
    return { state: state + 1 }
  },
  makeViewModel: (state) => state
})

// The run dies once the effect of `Host` has ended, and before the microtask that ends the run. Shown again in that very
// task, the run goes on, and so it is thrown, as under StrictMode, whose extra cleanup and setup are such a task. No
// page promises it of `<Activity>`.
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

// The run meets its defect while the effect of `Host` lasts, and ends once what it holds is released: by then `Host` has
// gone, and draws no page that could offer to start the program again. No page promises that `onDied` does not hear it.
test.each<[string, ReadonlyArray<Mode | "gone">, Readonly<{ heard: number; page: string }>]>([
  ["while the effect of Host lasts is heard by onDied, and thrown", [], { heard: 1, page: "Crashed" }],
  ["once Activity has hidden Host is reported alone", ["hidden"], { heard: 0, page: "" }],
  ["once Activity has hidden Host and shown it again is reported alone", ["hidden", "visible"], {
    heard: 0,
    page: "Shown 0"
  }],
  ["once Host has been unmounted is reported alone", ["gone"], { heard: 0, page: "Gone" }]
])("a run that has met a defect, and ends %s", async (_, modes, { heard, page }) => {
  const left = Deferred.makeUnsafe<void>()
  // It holds a line, which each run gives back once `left` is done.
  const holding = program<{ state: number; message: "Counted" | "Broke"; key: "line" }>().make({
    init: { state: 0 },
    update: frail.update,
    subscriptions: () => ["line"],
    listen: () =>
      Channel.unwrap(Effect.as(Effect.acquireRelease(Effect.void, () => Deferred.await(left)), Channel.never)),
    makeViewModel: (state) => state
  })
  const steps: Array<Step<number>> = []
  let send = (_: "Counted" | "Broke") => {}
  let show = (_: Mode | "gone") => {}
  const Tab = (): ReactNode => {
    const [mode, setMode] = useState<Mode | "gone">("visible")
    show = setMode
    return mode === "gone" ? "Gone" : createElement(Activity, {
      mode,
      children: createElement(bridge.Host<number, number, "Counted" | "Broke", never, never, never, never, "line">, {
        program: holding,
        options: { onDied: (step) => void steps.push(step) },
        view: (state, dispatch) => {
          send = dispatch
          return `Shown ${state}`
        }
      })
    })
  }
  const shown: Array<string | null> = []
  const reported = await drawing(createElement(Boundary, null, createElement(Tab)), async (into) => {
    await rendered()
    send("Counted")
    send("Broke")
    await rendered()
    // Not ended yet: nothing is heard or thrown.
    expect([steps, into.textContent]).toEqual([[], "Shown 1"])
    for (const mode of modes) {
      flushSync(() => show(mode))
      await rendered()
    }
    Deferred.doneUnsafe(left, Exit.void)
    await rendered()
    shown.push(into.textContent)
  })
  expect(steps).toEqual(Array.from({ length: heard }, () => ({ state: 1, commands: [] })))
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
        await revealed()
        armed = false
        shown.push(into.textContent)
      }
    )
    expect(reported).toMatchObject([{ where: "update" }])
    expect(shown).toEqual(["Shown 0", "Loading", "Crashed"])
  }
)
