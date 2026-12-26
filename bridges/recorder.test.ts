// The recorder (`@fgaudo/effect-tea/recorder`) under `Host` of the bridge to React, which gives the program the value
// that it reads, and which React starts twice under StrictMode.
import { defect, program, type ProgramDefect, standalone } from "@fgaudo/effect-tea"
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

const Panel = Schema.Struct({ customer: Schema.String, loaded: Schema.Array(Schema.String) })
type Panel = typeof Panel.Type
const Rights = Schema.Struct({ level: Schema.Finite })
type Rights = typeof Rights.Type
type Shown = Readonly<{ input: Rights; state: Panel }>
const Message = Schema.Union([
  Schema.TaggedStruct("Loaded", { what: Schema.String }),
  Schema.TaggedStruct("RightsSeen", { level: Schema.Finite })
])
type Message = typeof Message.Type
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

// It loads its customer as it starts, and what the rights that it reads let it see, at each change of them: a subscription
// under the rights asks for it, and each load is a command. The first one never ends. It keeps three loads, and with the
// bug it dies of a fourth.
const panelWith = (bug: boolean) =>
  program<{
    state: Panel
    viewModel: Shown
    message: Message
    command: Load
    key: string
    input: Rights
    flags: string
  }>().make({
    init: (customer) => ({
      state: { customer, loaded: [] },
      commands: [{ _tag: "Load", what: "never" }, { _tag: "Load", what: "customer" }]
    }),
    update: (message) => (state) =>
      message._tag === "RightsSeen"
        ? { state, commands: [{ _tag: "Load", what: `rights ${message.level}` }] }
        : state.loaded.length < 3
        ? { state: { ...state, loaded: [...state.loaded, message.what] } }
        : bug
        ? defect("a fourth load")
        : { state },
    runCommand: ({ what }) => what === "never" ? Effect.never : Effect.succeedSome({ _tag: "Loaded" as const, what }),
    subscriptions: (_, { level }) => [String(level)],
    listen: (level) => Channel.end({ _tag: "RightsSeen" as const, level: Number(level) }),
    makeViewModel: (state, input) => ({ input, state })
  })
const panel = panelWith(false)
const alone = standalone(panel)
const codec = sessionCodec(alone, { message: Message, input: Rights, flags: Schema.String, state: Panel })
const throughJson = (session: Session<typeof panel>) =>
  Schema.decodeUnknownSync(codec)(JSON.parse(JSON.stringify(Schema.encodeSync(codec)(session))))

const settled = () => act(() => new Promise<void>((done) => setTimeout(done, 1)))

// Draws the program with the rights of each render in turn, and gives what it drew last. `strict` is React's StrictMode,
// and `waits` says after which of them the loads end.
const hosted = async (
  given: typeof panel,
  strict: boolean,
  renders: ReadonlyArray<Rights & Readonly<{ waits: boolean }>>
): Promise<Shown | undefined> => {
  let drawn: Shown | undefined
  const page = (level: number) => {
    // `createElement` does not infer the types of a generic component: a function of its props does.
    const node = createElement(
      Host<Panel, Shown, Message, Load, never, never, string, string, never, never, Rights>,
      {
        program: given,
        options: { flags: "Ada" },
        input: { level },
        view: (viewModel) => {
          drawn = viewModel
          return createElement("p", null, viewModel.state.loaded.join())
        }
      }
    )
    return createElement(Boundary, null, strict ? createElement(StrictMode, null, node) : node)
  }
  const root = createRoot(document.body.appendChild(document.createElement("div")), { onCaughtError: () => {} })
  for (const { level, waits } of renders) {
    await act(async () => root.render(page(level)))
    if (waits) await settled()
  }
  await settled()
  await act(async () => root.unmount())
  return drawn
}

const expectPlaysAgain = (session: Session<typeof panel>, drawn: Shown | undefined) => {
  const played = replay(alone, throughJson(session))
  expect([played.alike, played.died]).toEqual([true, Opt.none()])
  // One that begins at a state holds none of the commands decided before it.
  expect(played.pending).toEqual(session._tag === "FromStart" ? [{ _tag: "Load", what: "never" }] : [])
  expect(Equal.equals(played.state, Opt.some(drawn))).toBe(true)
}

// The rights of each render, the same as those of the one before at times: they are then given to nobody.
const rendersOf = (sizes: Readonly<{ minLength: number; maxLength: number }>) =>
  fc.array(fc.record({ level: fc.nat(2), waits: fc.boolean() }), sizes)

test(
  "a random run under Host, StrictMode and `input` included, is played again through JSON, with small limits too",
  async () => {
    const seen = { cut: 0, changed: 0 }
    await fc.assert(
      fc.property(
        rendersOf({ minLength: 1, maxLength: 6 }),
        fc.boolean(),
        fc.constantFrom(1, 2, 3, 4, 5, 10_000),
        async (renders, strict, limit) => {
          const recorder = record(panel, { limit })
          const drawn = await hosted(recorder.program, strict, renders)
          const session = Opt.getOrThrow(recorder.latest())
          expect(session.steps.length).toBeLessThanOrEqual(limit)
          if (session._tag === "FromState") seen.cut++
          else {
            const levels = renders.map(({ level }) => level)
            expect(session.flags).toStrictEqual({ input: { level: levels[0] as number }, flags: "Ada" })
            const changes = levels.slice(1).filter((level, before) => level !== levels[before])
            if (changes.length > 0) seen.changed++
            expect(session.steps.filter(({ origin }) => origin._tag === "Parent")).toEqual(
              changes.map((level) => ({
                message: { _tag: "InputChanged", input: { level } },
                origin: { _tag: "Parent" },
                outcome: "Applied"
              }))
            )
          }
          expectPlaysAgain(session, drawn)
        }
      ),
      { numRuns: 200 }
    )
    expect(Math.min(seen.cut, seen.changed)).toBeGreaterThan(5)
  },
  Infinity
)

test(
  "a random run under Host that dies is shrunk to a part that dies of the same defect, and never dies on the mended program",
  async () => {
    const buggy = panelWith(true)
    const buggyAlone = standalone(buggy)
    const seen = { cut: 0, whole: 0 }
    // `Host` gives it what each run died of, which fails the test otherwise.
    const { reportError } = globalThis
    globalThis.reportError = () => {}
    await fc.assert(
      fc.property(
        rendersOf({ minLength: 5, maxLength: 12 }),
        fc.boolean(),
        fc.constantFrom(2, 3, 5, 10_000, 10_000),
        async (renders, strict, limit) => {
          const recorder = record(buggy, { limit })
          await hosted(recorder.program, strict, renders)
          const session = throughJson(Opt.getOrThrow(recorder.latest()))
          const { died } = replay(buggyAlone, session)
          if (Opt.isNone(died)) return
          const small = throughJson(Opt.getOrThrow(shrink(buggyAlone, session)))
          const played = replay(buggyAlone, small)
          expect([played.alike, (Opt.getOrThrow(played.died) as Error).message]).toEqual([true, "a fourth load"])
          if (session._tag === "FromState") {
            seen.cut++
            return
          }
          seen.whole++
          // The answers to four loads, that of the customer among them, the messages that asked for the three others, and
          // the rights under which they did, but for those that the run may have started under.
          expect([9, 10]).toContain(small.steps.length)
          for (const one of [session, small]) expect(replay(alone, one).died).toEqual(Opt.none())
        }
      ),
      { numRuns: 200 }
    ).finally(() => {
      globalThis.reportError = reportError
    })
    expect(Math.min(seen.cut, seen.whole)).toBeGreaterThan(5)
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
      makeViewModel: (state) => state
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

  test("where a view throws under React, there is none: neither React nor the run, which is stopped, has one", async () => {
    const { draw, ends, latest, leaves, panel, read, send } = customers()
    let breaks = () => {}
    const Photo = (): ReactNode => {
      const [broken, setBroken] = useState(false)
      breaks = () => setBroken(true)
      if (broken) throw new Error("a photo that cannot be drawn")
      return null
    }
    await draw(panel("Ada", createElement(Photo)))
    await send("Ada", typed("Adam"))
    await act(async () => breaks())
    await leaves()
    await settled()
    expect(read).toEqual({ run: [Opt.none()], react: [Opt.none()] })
    expect(Opt.isSome(latest())).toBe(true)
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

describe("the session of a program that reads begins with the value of the render that starts it", () => {
  test("in its flags, alone for a program that has none of its own", async () => {
    const sign = program<{ state: string; viewModel: string; message: "Clicked"; input: string }>().make({
      init: { state: "Ada" },
      update: () => (state) => ({ state }),
      makeViewModel: (name, role) => `${name}, ${role}`
    })
    const recorder = record(sign)
    const into = document.body.appendChild(document.createElement("div"))
    const root = createRoot(into)
    const node = createElement(
      Host<string, string, "Clicked", never, never, never, never, never, never, never, string>,
      { program: recorder.program, input: "admin", view: (viewModel) => viewModel }
    )
    await act(async () => root.render(node))
    const drawn = into.textContent
    await act(async () => root.unmount())
    const session: Session<typeof sign> = Opt.getOrThrow(recorder.latest())
    expect(session).toStrictEqual({ _tag: "FromStart", flags: { input: "admin" }, steps: [] })
    expect([drawn, replay(standalone(sign), session).state]).toEqual([
      "Ada, admin",
      Opt.some({ input: "admin", state: "Ada" })
    ])
  })

  test("in its state, for one started from another init, whose commands are answered", async () => {
    const recorder = record(panel)
    const kept: Panel = { customer: "Bea", loaded: ["before"] }
    const again = {
      ...recorder.program,
      init: (_: string) => ({ state: kept, commands: [{ _tag: "Load", what: "customer" }] as const })
    }
    const drawn = await hosted(again, false, [{ level: 1, waits: true }])
    const session = Opt.getOrThrow(recorder.latest())
    expect(session).toMatchObject({ _tag: "FromState", state: { input: { level: 1 }, state: kept } })
    expect(session.steps).toHaveLength(3)
    expectPlaysAgain(session, drawn)
  })
})
