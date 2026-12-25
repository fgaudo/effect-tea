// The recorder (`@fgaudo/effect-tea/recorder`) under `Host` of the bridge to React, whose `tell` is part of the first
// step of the program, and which React starts twice under StrictMode.
import { defect, type Program, program, type ProgramDefect } from "@fgaudo/effect-tea"
import { record, replay, type Session, sessionCodec, shrink } from "@fgaudo/effect-tea/recorder"
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import * as Channel from "effect/Channel"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as Schema from "effect/Schema"
import * as fc from "fast-check"
import {
  act,
  Activity,
  Component,
  createElement,
  type ReactNode,
  startTransition,
  StrictMode,
  Suspense,
  use,
  useState
} from "react"

// React DOM reads the DOM when it is loaded: the bridge and React DOM are loaded once there is one.
let Host: typeof import("./react.ts").Host
let createRoot: typeof import("react-dom/client").createRoot

beforeAll(async () => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Host = (await import("./react.ts")).Host
  createRoot = (await import("react-dom/client")).createRoot
})

afterAll(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: undefined })
  await GlobalRegistrator.unregister()
})

const Panel = Schema.Struct({ customer: Schema.String, locked: Schema.Boolean, loaded: Schema.Array(Schema.String) })
type Panel = typeof Panel.Type
const Loaded = Schema.TaggedStruct("Loaded", { what: Schema.String })
const LockChanged = Schema.TaggedStruct("LockChanged", { locked: Schema.Boolean })
type Load = Readonly<{ _tag: "Load"; what: string }>

class Boundary extends Component<Readonly<{ children?: ReactNode }>> {
  override state = { crashed: false }
  static getDerivedStateFromError() {
    return { crashed: true }
  }
  override render() {
    return this.state.crashed ? "crash" : this.props.children
  }
}

// It loads its customer as it starts, and what the lock says at each change of it: each load is a command. The first one
// never ends. It keeps three loads, and with the bug it dies of a fourth.
const panelWith = (bug: boolean) =>
  program<{
    state: Panel
    model: Panel
    message: typeof Loaded.Type
    command: Load
    external: typeof LockChanged.Type
    flags: string
  }>().make({
    init: (customer) => ({
      state: { customer, locked: false, loaded: [] },
      commands: [{ _tag: "Load", what: "never" }, { _tag: "Load", what: "customer" }]
    }),
    update: ({ what }) => (state) =>
      state.loaded.length < 3
        ? { state: { ...state, loaded: [...state.loaded, what] } }
        : bug
        ? defect("a fourth load")
        : { state },
    external: ({ locked }) => (state) => ({
      state: { ...state, locked },
      commands: [{ _tag: "Load", what: locked ? "nothing" : "rights" }]
    }),
    runCommand: ({ what }) => what === "never" ? Effect.never : Effect.succeedSome({ _tag: "Loaded" as const, what }),
    makeModel: (state) => state
  })
const panel = panelWith(false)
const codec = sessionCodec(panel, { message: Loaded, external: LockChanged, flags: Schema.String, state: Panel })
const throughJson = (session: Session<typeof panel>) =>
  Schema.decodeUnknownSync(codec)(JSON.parse(JSON.stringify(Schema.encodeSync(codec)(session))))

const settled = () => act(() => new Promise<void>((done) => setTimeout(done, 1)))

// Draws the program with each value of `tell` in turn, or none, and gives what it drew last. `strict` is React's
// StrictMode, and `waits` says after which of them the loads end.
const hosted = async (
  given: Program<{
    state: Panel
    model: Panel
    message: typeof Loaded.Type
    command: Load
    external: typeof LockChanged.Type
    flags: string
  }>,
  strict: boolean,
  tells: ReadonlyArray<Readonly<{ locked: boolean | undefined; waits: boolean }>>
): Promise<Panel | undefined> => {
  let drawn: Panel | undefined
  const page = (locked: boolean | undefined) => {
    // `createElement` does not infer the types of a generic component: a function of its props does.
    const node = createElement(
      Host<Panel, Panel, typeof Loaded.Type, Load, never, never, string, never, typeof LockChanged.Type>,
      {
        program: given,
        options: { flags: "Ada" },
        ...(locked === undefined ? {} : { tell: { _tag: "LockChanged" as const, locked } }),
        view: (model: Panel) => {
          drawn = model
          return createElement("p", null, model.loaded.join())
        }
      }
    )
    return createElement(Boundary, null, strict ? createElement(StrictMode, null, node) : node)
  }
  const root = createRoot(document.body.appendChild(document.createElement("div")), { onCaughtError: () => {} })
  for (const { locked, waits } of tells) {
    await act(async () => root.render(page(locked)))
    if (waits) await settled()
  }
  await settled()
  await act(async () => root.unmount())
  return drawn
}

const expectPlaysAgain = (session: Session<typeof panel>, drawn: Panel | undefined) => {
  const played = replay(panel, throughJson(session))
  expect([played.alike, played.died]).toEqual([true, Opt.none()])
  // One that begins at a state holds none of the commands decided before it.
  expect(played.pending).toEqual(session._tag === "FromStart" ? [{ _tag: "Load", what: "never" }] : [])
  expect(Equal.equals(played.state, Opt.some(drawn))).toBe(true)
}

test(
  "a random run under Host, StrictMode and `tell` included, is played again through JSON, with small limits too",
  async () => {
    const seen = { cut: 0, told: 0 }
    await fc.assert(
      fc.property(
        fc.array(
          fc.record({ locked: fc.constantFrom(true, false, undefined), waits: fc.boolean() }),
          { minLength: 1, maxLength: 6 }
        ),
        fc.boolean(),
        fc.constantFrom(1, 2, 3, 4, 5, 10_000),
        async (tells, strict, limit) => {
          const recorder = record(panel, { limit })
          const drawn = await hosted(recorder.program, strict, tells)
          const session = Opt.getOrThrow(recorder.latest())
          expect(session.steps.length).toBeLessThanOrEqual(limit)
          if (session._tag === "FromState") seen.cut++
          else {
            expect(session.flags).toBe("Ada")
            const [first] = tells
            if (first?.locked !== undefined) {
              seen.told++
              expect(session.steps[0]).toEqual({
                message: { _tag: "LockChanged", locked: first.locked },
                origin: { _tag: "Parent" },
                outcome: "Applied"
              })
            }
          }
          expectPlaysAgain(session, drawn)
        }
      ),
      { numRuns: 60 }
    )
    expect(Math.min(seen.cut, seen.told)).toBeGreaterThan(5)
  },
  Infinity
)

test(
  "a random run under Host that dies is shrunk to a part that dies of the same defect, and never dies on the mended program",
  async () => {
    const buggy = panelWith(true)
    const seen = { cut: 0, told: 0 }
    // `Host` gives it what each run died of, which fails the test otherwise.
    const { reportError } = globalThis
    globalThis.reportError = () => {}
    await fc.assert(
      fc.property(
        fc.array(fc.record({ locked: fc.boolean(), waits: fc.boolean() }), { minLength: 5, maxLength: 12 }),
        fc.boolean(),
        fc.constantFrom(2, 3, 5, 10_000, 10_000),
        async (tells, strict, limit) => {
          const recorder = record(buggy, { limit })
          await hosted(recorder.program, strict, tells)
          const session = throughJson(Opt.getOrThrow(recorder.latest()))
          const { died } = replay(buggy, session)
          if (Opt.isNone(died)) return
          const small = throughJson(Opt.getOrThrow(shrink(buggy, session)))
          const played = replay(buggy, small)
          expect([played.alike, (Opt.getOrThrow(played.died) as Error).message]).toEqual([true, "a fourth load"])
          if (session._tag === "FromState") {
            seen.cut++
            return
          }
          // Three changes of the lock, and the answers to four loads, that of the customer among them.
          expect(small.steps.length).toBe(7)
          if (small.steps[0]?.origin._tag === "Parent") seen.told++
          for (const one of [session, small]) expect(replay(panel, one).died).toEqual(Opt.none())
        }
      ),
      { numRuns: 60 }
    ).finally(() => {
      globalThis.reportError = reportError
    })
    expect(Math.min(seen.cut, seen.told)).toBeGreaterThan(5)
  },
  Infinity
)

// "Recording a run": the session of a crash is asked for by what the run died of, around the run that `fork` is given or
// in an error boundary. One `record` serves every `Host` of the page, and each start that React makes.
describe("the session of a run that dies under Host is its own", () => {
  type Said = Readonly<{ _tag: "Typed"; text: string }> | Readonly<{ _tag: "SaveClicked" }>
  type Shown = Readonly<{ text: string }>
  const typed = (text: string): Said => ({ _tag: "Typed", text })
  const saveClicked: Said = { _tag: "SaveClicked" }

  // A panel of a customer, whose save the test ends, and whose run is told to leave what it holds as it ends.
  const customers = () => {
    const failed = Promise.withResolvers<void>()
    const left = Promise.withResolvers<void>()
    const joined = Promise.withResolvers<void>()
    const customer = program<{ state: Shown; message: Said; command: "Save"; flags: string; key: "presence" }>().make({
      init: (text) => ({ state: { text: text === "" ? defect("no customer") : text } }),
      update: (message) => (state) =>
        message._tag === "SaveClicked"
          ? { state, commands: ["Save"] }
          : message.text === ""
          ? defect("no text")
          : { state: { text: message.text } },
      runCommand: () =>
        Effect.andThen(Effect.promise(() => failed.promise), Effect.die(new Error("no disk"))).pipe(
          Effect.onInterrupt(() =>
            Effect.andThen(Effect.promise(() => left.promise), Effect.die(new Error("no leave")))
          )
        ),
      subscriptions: () => ["presence"],
      listen: () =>
        Channel.unwrap(
          Effect.as(
            Effect.acquireRelease(Effect.sync(() => joined.resolve()), () => Effect.promise(() => left.promise)),
            Channel.never
          )
        ),
      makeModel: (state) => state
    })
    const recorder = record(customer)
    // Each crash, told by the run (`fork`) and by React.
    const read = { run: [] as Array<unknown>, react: [] as Array<unknown> }
    const messagesOf = (died: Parameters<typeof recorder.session>[0]) =>
      Opt.map(recorder.session(died), (session) => ({
        flags: session._tag === "FromStart" ? session.flags : undefined,
        messages: session.steps.map(({ message }) => message)
      }))
    const sends = new Map<string, (message: Said) => void>()
    const panel = (flags: string, inside?: ReactNode) =>
      createElement(
        Host<Shown, Shown, Said, "Save", never, never, string, "presence">,
        {
          key: flags,
          program: recorder.program,
          options: { flags },
          view: (_, dispatch) => {
            sends.set(flags, dispatch)
            return inside ?? null
          },
          fork: (run) =>
            Effect.runFork(Effect.onError(run, (cause) => Effect.sync(() => void read.run.push(messagesOf(cause)))))
        }
      )
    const { reportError } = globalThis
    globalThis.reportError = () => {}
    const root = createRoot(document.body.appendChild(document.createElement("div")), {
      onCaughtError: (thrown) => void read.react.push(messagesOf(thrown as ProgramDefect))
    })
    return {
      latest: recorder.latest,
      read,
      /** Once the run of the first panel holds what it releases as it ends. */
      joins: () => act(() => joined.promise),
      panel,
      draw: (node: ReactNode) => act(async () => root.render(createElement(Boundary, null, node))),
      send: (flags: string, message: Said) => act(async () => sends.get(flags)?.(message)),
      fails: () => act(async () => failed.resolve()),
      leaves: () => act(async () => left.resolve()),
      ends: async () => {
        left.resolve()
        await act(async () => root.unmount())
        await settled()
        globalThis.reportError = reportError
      }
    }
  }
  const session = (flags: string, ...messages: ReadonlyArray<Said>) => Opt.some({ flags, messages })

  test("told by `fork` and by React alike, with its flags and every message", async () => {
    const { draw, ends, leaves, panel, read, send } = customers()
    await draw(panel("Ada"))
    await send("Ada", typed("Adam"))
    await send("Ada", typed(""))
    await leaves()
    await settled()
    const whole = session("Ada", typed("Adam"), typed(""))
    expect(read).toEqual({ run: [whole], react: [whole] })
    await ends()
  })

  test("where it dies as Host first renders, which React alone tells", async () => {
    const { draw, ends, panel, read } = customers()
    await draw(panel(""))
    expect(read).toEqual({ run: [], react: [session("")] })
    await ends()
  })

  test("where another customer is opened, and sent messages, before the run that died has released what it holds", async () => {
    const { draw, ends, joins, leaves, panel, read, send } = customers()
    await draw(panel("Ada"))
    await joins()
    await send("Ada", typed(""))
    await draw(createElement(Boundary, { key: "another" }, panel("Bea")))
    await send("Bea", typed("Bob"))
    expect(read.run).toEqual([])
    await leaves()
    await settled()
    expect(read.run).toEqual([session("Ada", typed(""))])
    await ends()
  })

  test("where React has started the program for a render that it threw away", async () => {
    const { draw, ends, fails, leaves, panel, read, send } = customers()
    const loading = new Promise<void>(() => {})
    const Photo = (): ReactNode => use(loading) as never
    let open = (_: string) => {}
    const Page = (): ReactNode => {
      const [opened, setOpened] = useState("Ada")
      open = (flags) => startTransition(() => setOpened(flags))
      return opened === "Ada" ? panel(opened) : panel(opened, createElement(Photo))
    }
    await draw(createElement(Suspense, { fallback: "Loading" }, createElement(Page)))
    await send("Ada", typed("Adam"))
    await send("Ada", saveClicked)
    await act(async () => open("Bea"))
    await fails()
    await leaves()
    await settled()
    expect(read.run).toEqual([session("Ada", typed("Adam"), saveClicked)])
    await ends()
  })

  test("where <Activity> has started the program again before the first run dies of its release", async () => {
    const { draw, ends, latest, leaves, panel, read, send } = customers()
    const shown = (mode: "visible" | "hidden") => createElement(Activity, { mode, children: panel("Ada") })
    await draw(shown("visible"))
    await send("Ada", saveClicked)
    await draw(shown("hidden"))
    await settled()
    await draw(shown("visible"))
    expect(Opt.map(latest(), ({ steps }) => steps)).toEqual(Opt.some([]))
    await leaves()
    await settled()
    expect(read.run).toEqual([session("Ada", saveClicked)])
    await ends()
  })
})

describe("the first step of a program that Host tells something", () => {
  test("of one started from another init: its session begins at the state of that init, before what it was told", async () => {
    const recorder = record(panel)
    const kept: Panel = { customer: "Bea", locked: false, loaded: ["before"] }
    const again = {
      ...recorder.program,
      init: (_: string) => ({ state: kept, commands: [{ _tag: "Load", what: "customer" }] as const })
    }
    const drawn = await hosted(again, false, [{ locked: true, waits: true }])
    const session = Opt.getOrThrow(recorder.latest())
    expect(session).toMatchObject({ _tag: "FromState", state: kept })
    expect(session.steps).toEqual([
      { message: { _tag: "LockChanged", locked: true }, origin: { _tag: "Parent" }, outcome: "Applied" },
      {
        message: { _tag: "Loaded", what: "customer" },
        origin: { _tag: "Command", step: 0, at: 0, tags: "Load" },
        outcome: "Applied"
      },
      {
        message: { _tag: "Loaded", what: "nothing" },
        origin: { _tag: "Command", step: 1, at: 0, tags: "Load" },
        outcome: "Applied"
      }
    ])
    expectPlaysAgain(session, drawn)
  })

  test("the commands decided before what it was told, each found by its answer", async () => {
    const recorder = record(panel)
    const drawn = await hosted(recorder.program, false, [{ locked: true, waits: true }])
    const session = Opt.getOrThrow(recorder.latest())
    expect(session.steps.map(({ origin }) => origin)).toEqual([
      { _tag: "Parent" },
      { _tag: "Command", step: 0, at: 1, tags: "Load" },
      { _tag: "Command", step: 1, at: 0, tags: "Load" }
    ])
    expectPlaysAgain(session, drawn)
  })

  test("one whose subscriptions rest on what it was told, which no run asks of the state before", async () => {
    type Room = Readonly<{ room?: string }>
    const chat = program<{ state: Room; model: Room; message: "Heard"; external: string; key: string }>().make({
      init: { state: {} },
      update: () => (state) => ({ state }),
      external: (room) => () => ({ state: { room } }),
      subscriptions: ({ room }) => [room ?? defect("no room")],
      listen: () => Channel.end("Heard" as const).pipe(Channel.mapDone((message) => message)),
      makeModel: (state) => state
    })
    const recorder = record(chat)
    const root = createRoot(document.body.appendChild(document.createElement("div")))
    const node = createElement(
      Host<Room, Room, "Heard", never, never, never, never, string, string>,
      { program: recorder.program, tell: "a", view: () => null }
    )
    await act(async () => root.render(node))
    await settled()
    await act(async () => root.unmount())
    const session = Opt.getOrThrow(recorder.latest())
    expect(session.steps.map(({ message }) => message)).toEqual(["a", "Heard"])
    const played = replay(chat, session)
    expect([played.alike, played.died]).toEqual([true, Opt.none()])
    // The keys are those of the state after it, though it is the very same.
    const same = program<{ state: string; model: string; message: "Heard"; external: string; key: string }>().make({
      init: { state: "a" },
      update: () => (state) => ({ state }),
      external: () => (state) => ({ state }),
      subscriptions: (room) => [room],
      listen: () => Channel.never,
      makeModel: (state) => state
    })
    const steps = [
      { message: "a", origin: { _tag: "Parent" }, outcome: "Applied" },
      { message: "Heard", origin: { _tag: "Subscription", at: 0, tags: "a" }, outcome: "Applied" }
    ] as const
    expect(replay(same, { _tag: "FromStart", steps }).outcomes).toEqual(["Applied", "Applied"])
  })

  test("an init that dies was told nothing, and an external that dies of it is a step that died", async () => {
    for (const where of ["init", "external"]) {
      const dying = program<{ state: boolean; model: boolean; message: "Clicked"; external: string; flags: string }>()
        .make({
          init: () => ({ state: where === "init" ? defect("init") : false }),
          update: () => (state) => ({ state }),
          external: () => () => defect("external"),
          makeModel: (state) => state
        })
      const recorder = record(dying)
      const root = createRoot(document.body.appendChild(document.createElement("div")), { onCaughtError: () => {} })
      const node = createElement(
        Host<boolean, boolean, "Clicked", never, never, never, string, never, string>,
        { program: recorder.program, options: { flags: "a" }, tell: "Locked", view: () => null }
      )
      await act(async () => root.render(createElement(Boundary, null, node)))
      const session = Opt.getOrThrow(recorder.latest())
      expect(session).toEqual({
        _tag: "FromStart",
        flags: "a",
        steps: where === "init" ? [] : [{ message: "Locked", origin: { _tag: "Parent" }, outcome: "Died" }]
      })
      const played = replay(dying, session)
      expect([played.alike, (Opt.getOrThrow(played.died) as Error).message]).toEqual([true, where])
      await act(async () => root.unmount())
    }
  })
})
