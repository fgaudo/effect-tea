// A program that reads a value of its parent, started, driven, rehearsed and folded where it has none. That it does what
// it does under a parent is checked over random histories in `composition.test.ts`.
import { describe, expect, expectTypeOf, test } from "bun:test"
import * as Channel from "effect/Channel"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import * as fc from "fast-check"
import {
  type AnyProgram,
  type Applied,
  childById,
  type CommandOf,
  type EventOf,
  type ExternalOf,
  type FlagsOf,
  type MessageOf,
  program,
  reject,
  standalone,
  start,
  type StateOf,
  type ViewModelOf
} from "./index.ts"
import { applyAll, dispatchViolations, drive, rehearse, stateOf } from "./testing/index.ts"

type Role = "guest" | "editor" | "admin"
type Load = Readonly<{ _tag: "Load"; name: string }>
type LeafMessage = Readonly<{ _tag: "Loaded" }> | Readonly<{ _tag: "Asked" }> | Readonly<{ _tag: "Ticked" }>

// It starts with a command, and listens and answers by the role.
const leaf = program<{
  state: Readonly<{ name: string; loaded: boolean; ticks: number }>
  message: LeafMessage
  command: Load
  event: "Promoted"
  external: "Reset"
  output: string
  input: Role
  flags: string
  key: string
}>().make({
  init: (name) => ({ state: { name, loaded: false, ticks: 0 }, commands: [{ _tag: "Load", name }] }),
  update: (message, role) => (state) => {
    switch (message._tag) {
      case "Loaded":
        return { state: { ...state, loaded: true } }
      case "Ticked":
        return { state: { ...state, ticks: state.ticks + 1 } }
      case "Asked":
        return role === "guest" ? reject : { state, events: ["Promoted"] }
    }
  },
  external: (_, role) => (state) => ({ state: role === "admin" ? { ...state, ticks: 0 } : state }),
  runCommand: () => Effect.succeedSome({ _tag: "Loaded" } as const),
  output: ({ name }, role) => `${name} as ${role}`,
  subscriptions: ({ name }, role) => role === "admin" ? [name] : [],
  listen: () => Channel.never,
  makeViewModel: ({ loaded, name, ticks }, role) => ({
    name,
    loaded,
    ticks,
    role,
    ask: role === "guest" ? Opt.none() : Opt.some<LeafMessage>({ _tag: "Asked" })
  })
})

// A parent whose rows are there for whoever may edit them.
const board = program<{
  state: Readonly<{ rows: ReadonlyArray<string>; promotions: number }>
  message: Readonly<{ _tag: "RowAdded"; row: string }>
  event: "Promoted"
  input: Role
}>().withChildren({
  Row: childById(leaf, {
    flags: (state, role) => role === "guest" ? [] : state.rows.map((row) => [row, row] as const),
    input: (_, role) => role
  })
}).make({
  init: () => ({ state: { rows: ["a"], promotions: 0 } }),
  update: ({ row }) => (state) =>
    state.rows.includes(row) ? reject : { state: { ...state, rows: [...state.rows, row] } },
  onEvent: {
    Row: () => (state) => ({ state: { ...state, promotions: state.promotions + 1 }, events: ["Promoted"] })
  },
  makeViewModel: (state, children, role) => ({
    role,
    promotions: state.promotions,
    rows: role === "guest" ? [] : state.rows.map((row) => children.Row(row))
  })
})

const alone = standalone(board)
type Alone = typeof alone
type InputChanged = ExternalOf<Alone>

const given = (input: Role): InputChanged => ({ _tag: "InputChanged", input })
const toRow = (id: string, message: LeafMessage): MessageOf<Alone> => ({ _tag: "Row", id, message })

describe("a program that reads a value, standing alone", () => {
  test("start gives it the first value, and tells it another, a step that the options hear, an equal one too", async () => {
    const heard: Array<Applied<StateOf<Alone>, MessageOf<Alone> | InputChanged, CommandOf<Alone>>> = []
    const events: Array<string> = []
    const { app, run, tell } = start(alone, {
      flags: { input: "guest" },
      onEvent: (event) => {
        events.push(event)
      },
      onApplied: (applied) => {
        heard.push(applied)
      }
    })
    expect(app.viewModel().rows).toEqual([])
    let drawn = 0
    app.subscribe(() => drawn++)
    tell(given("editor"))
    expect(app.viewModel().rows).toHaveLength(1)
    tell(given("editor"))
    expect(drawn).toBe(1)
    app.dispatch(toRow("a", { _tag: "Asked" }))
    expect(events).toEqual(["Promoted"])
    expect(heard.map(({ commands, message, origin }) => [message._tag, origin._tag, commands.length])).toEqual([
      ["InputChanged", "Parent", 1],
      ["InputChanged", "Parent", 0],
      ["Row", "Dispatch", 0]
    ])
    // The commands of a child that a value starts are run.
    const loaded = new Promise<void>((done) => {
      app.subscribe(() => app.viewModel().rows[0]?.loaded === true && done())
    })
    const stopped = new AbortController()
    void Effect.runPromise(run, { signal: stopped.signal }).catch(() => undefined)
    await loaded
    stopped.abort()
  })

  test("drive and rehearse take it as any program", async () => {
    const flags = { flags: { input: "guest" as Role } }
    const rows = await Effect.runPromise(drive(
      alone,
      Effect.fnUntraced(function*(driver) {
        yield* driver.tell(given("admin"))
        return yield* driver.waitFor(({ rows }) => Opt.filter(Opt.fromUndefinedOr(rows[0]), ({ loaded }) => loaded))
      }),
      flags
    ))
    expect([rows.name, rows.role]).toEqual(["a", "admin"])
    const pending = await Effect.runPromise(rehearse(
      standalone(leaf),
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.runAll
        const before = yield* rehearsal.viewModel
        yield* rehearsal.tell(given("admin"))
        yield* rehearsal.send(({ ask }) => ask)
        yield* rehearsal.hear((key) => key === "x", { _tag: "Ticked" })
        yield* rehearsal.tell("Reset")
        return [before.role, (yield* rehearsal.viewModel).ticks, yield* rehearsal.events]
      }),
      { flags: { input: "guest", flags: "x" } }
    ))
    expect(pending).toEqual(["guest", 0, ["Promoted"]])
  })

  test("a parent started from a state kept under another value is settled as it starts", () => {
    const kept = stateOf(standalone(board), { input: "guest", state: { rows: ["x"], promotions: 3 } }).state
    const { app } = start(standalone({ ...board, init: { state: kept } }), {
      flags: { input: "editor" },
      onEvent: () => undefined
    })
    expect(app.viewModel().rows.map(({ name }) => name)).toEqual(["x"])
  })

  test("an equal value that is an object, made anew, leaves the very same state, and another makes another", () => {
    const reader = standalone(
      program<{ state: number; input: Readonly<{ role: Role }> }>().make({
        init: { state: 0 },
        makeViewModel: (_, { role }) => role
      })
    )
    const { state } = reader.init({ input: { role: "guest" } })
    const under = (role: Role) => reader.external({ _tag: "InputChanged", input: { role } })(state).state
    expect(under("guest")).toBe(state)
    expect(under("admin")).toEqual({ input: { role: "admin" }, state: 0 })
  })

  const role = fc.constantFrom<Role>("guest", "editor", "admin")

  test("a test folds it, and finds what its view model wrongly shows, with the value in its state", async () => {
    const { commands, state } = applyAll(alone.external, [given("admin"), given("guest"), given("editor")], {
      ...alone.init({ input: "guest" }).state
    })
    expect(alone.makeViewModel(state).rows).toHaveLength(1)
    expect(commands).toHaveLength(2)
    const reader = standalone(leaf)
    // What leaves the program's state as it is leaves the whole one.
    const loaded = { input: "guest" as Role, state: { name: "x", loaded: true, ticks: 0 } }
    expect(applyAll(reader.external, ["Reset"], loaded).state).toBe(loaded)
    const states = role.map((input) => ({ input, state: { name: "x", loaded: true, ticks: 0 } }))
    const wrong = (_: unknown) => ({ _tag: "Asked" } as const)
    expect(dispatchViolations(reader.update, { state: loaded, held: [wrong(loaded)] })).toHaveLength(1)
    await fc.assert(fc.property(states, (state) => {
      expect(
        dispatchViolations(reader.update, {
          state,
          held: Opt.toArray(reader.makeViewModel(state).ask),
          repeatable: () => true
        })
      ).toEqual([])
    }))
  })

  test("the types", () => {
    const clashing = program<{ state: null; input: Role; external: Readonly<{ _tag: "InputChanged" }> }>().make({
      init: { state: null },
      external: () => (state) => ({ state }),
      makeViewModel: () => null
    })
    // @ts-expect-error: the name of the library's own external message.
    expect(() => standalone(clashing)).toBeDefined()
    // @ts-expect-error: a program that reads is given its value.
    expect(() => stateOf(board, { rows: [], promotions: 0 })).toBeDefined()
    expectTypeOf<FlagsOf<Alone>>().toEqualTypeOf<Readonly<{ input: Role }>>()
    expectTypeOf<EventOf<Alone>>().toEqualTypeOf<"Promoted">()
    expectTypeOf<ViewModelOf<Alone>>().toEqualTypeOf<ViewModelOf<typeof board>>()
    expectTypeOf<StateOf<Alone>["input"]>().toEqualTypeOf<Role>()
    // @ts-expect-error: a program that reads nothing stands alone as it is.
    expect(() => standalone(alone)).toBeDefined()
    // @ts-expect-error: the first value is missing.
    expect(() => start(alone, { flags: {}, onEvent: () => undefined })).toBeDefined()
    // @ts-expect-error: another value than the one that it reads.
    expect(() => start(alone, { flags: { input: "owner" }, onEvent: () => undefined })).toBeDefined()
    const _: AnyProgram = alone
    expect(_).toBeDefined()
  })
})
