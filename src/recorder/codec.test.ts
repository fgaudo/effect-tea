import { describe, expect, test } from "bun:test"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as Schema from "effect/Schema"
import * as fc from "fast-check"
import { child, childById, childWhen, program } from "../compose.ts"
import type { MessageOf } from "../program.ts"
import { start } from "../run.ts"
import { sessionCodec } from "./codec.ts"
import {
  expectPlaysAgain,
  limits,
  note,
  noteSchemas,
  office,
  officeFlags,
  officeInside,
  officeSchemas,
  polled,
  polledSchemas,
  recordRun,
  watches,
  watchesSchemas
} from "./programs.test_helper.ts"
import { record } from "./record.ts"
import { replay } from "./replay.ts"
import type { Session } from "./session.ts"
import { shrink } from "./shrink.ts"

const clicked = <const Message>(message: Message) =>
  ({ message, origin: { _tag: "Dispatch" }, outcome: "Applied" }) as const
const text = <T>(codec: Schema.Codec<T, Schema.Json>, session: T) => JSON.stringify(Schema.encodeSync(codec)(session))
const read = <T>(codec: Schema.Codec<T, Schema.Json>, json: string) => Schema.decodeUnknownSync(codec)(JSON.parse(json))

describe("a session as JSON", () => {
  const codec = sessionCodec(polled, polledSchemas)
  const whole: Session<typeof polled> = { _tag: "FromStart", steps: [clicked("Read")] }
  const cut: Session<typeof polled> = {
    _tag: "FromState",
    state: { polling: true, reads: 4 },
    steps: [clicked("Read")]
  }

  test("names its format, and says where it begins", () => {
    const steps = [{ message: "Read", origin: { _tag: "Dispatch" }, outcome: "Applied" }]
    expect(JSON.parse(text(codec, whole))).toEqual({ format: 1, _tag: "FromStart", steps })
    expect(JSON.parse(text(codec, cut))).toEqual({
      format: 1,
      _tag: "FromState",
      state: { polling: true, reads: 4 },
      steps
    })
    expect(read(codec, text(codec, whole))).toEqual(whole)
    expect(read(codec, text(codec, cut))).toEqual(cut)
  })

  test("is refused in another format, or in none, with what to do", () => {
    const other = text(codec, whole).replace("\"format\":1", "\"format\":2")
    expect(() => read(codec, other)).toThrow("a session of format 2, where this version of effect-tea reads 1")
    for (const json of ["{\"steps\":[]}", "[]", "null"]) {
      expect(() => read(codec, json)).toThrow("play it with the version that wrote it")
    }
  })

  test("is refused with a field that no schema names, as it is written and as it is read", () => {
    const typed = program<
      { state: string; message: Readonly<{ _tag: "Typed"; at: Readonly<{ x: number; y?: number }> }> }
    >()
      .make({
        init: { state: "" },
        update: () => (state) => ({ state }),
        makeViewModel: (state) => state
      })
    // The optional field is deep in the message, where the types do not look.
    const lossy = sessionCodec(typed, {
      message: Schema.TaggedStruct("Typed", { at: Schema.Struct({ x: Schema.Finite }) }),
      state: Schema.String
    })
    const steps = (y: object) => [clicked({ _tag: "Typed", at: { x: 1, ...y } } as const)]
    for (const beginning of [{ _tag: "FromStart" }, { _tag: "FromState", state: "a" }] as const) {
      const without = { ...beginning, steps: steps({}) }
      expect(read(lossy, text(lossy, without))).toEqual(without)
      expect(() => text(lossy, { ...beginning, steps: steps({ y: 2 }) })).toThrow("y")
      const json = JSON.stringify({ format: 1, ...beginning, steps: steps({ y: 2 }) })
      expect(() => read(lossy, json)).toThrow("y")
    }
  })

  test("whose state is refused says what is wrong in it", () => {
    const json = text(codec, cut).replace("\"reads\":4", "\"reads\":\"4\"")
    expect(() => read(codec, json)).toThrow("[\"state\"][\"reads\"]")
    expect(() => text(codec, { ...cut, state: { polling: true, reads: 1.5 } })).toThrow("[\"state\"][\"reads\"]")
  })

  test("may be a part of a report, whose own codec writes it", () => {
    const report = Schema.toCodecJson(Schema.Struct({ user: Schema.Int, session: codec }))
    const written = Schema.encodeSync(report)({ user: 1, session: cut })
    expect(Schema.decodeUnknownSync(report)(JSON.parse(JSON.stringify(written)))).toEqual({ user: 1, session: cut })
  })

  test("holds flags, what the program was told, and a child that has no message", () => {
    const opened = Schema.Struct({ at: Schema.Option(Schema.DateTimeUtc) })
    type Opened = typeof opened.Type
    const about = program<{ state: Opened; message: "Read"; flags: Opened }>().make({
      init: (state) => ({ state }),
      update: () => (state) => ({ state }),
      makeViewModel: (state) => state
    })
    const banner = program<{ state: string }>().make({ init: { state: "hello" }, makeViewModel: (state) => state })
    type Own = Readonly<{ about: Opt.Option<Opened> }>
    const pages = program<{ state: Own; flags: Opened; external: Readonly<{ _tag: "Left" }> }>().withChildren({
      Banner: child(banner),
      About: childWhen(about, { flags: (state: Own) => state.about, key: (state) => state.about })
    }).make({
      init: (flags) => ({ state: { about: Opt.some(flags) } }),
      external: () => () => ({ state: { about: Opt.none() } }),
      makeViewModel: (_, children) => children.Banner()
    })
    const pagesCodec = sessionCodec(pages, {
      external: Schema.TaggedStruct("Left", {}),
      flags: opened,
      state: Schema.Struct({ about: Schema.Option(opened) }),
      children: { Banner: { state: Schema.String }, About: { message: Schema.Literal("Read"), state: opened } }
    })
    for (const limit of [2, 10]) {
      const recorder = record(pages, { limit })
      let last: unknown
      const { app, tell } = start(recorder.program, {
        flags: { at: Opt.some(DateTime.makeUnsafe(0)) },
        onApplied: ({ after }) => {
          last = after
        }
      })
      for (let sent = 0; sent < 3; sent++) app.dispatch({ _tag: "About", message: "Read" })
      tell({ _tag: "Left" })
      const session = Opt.getOrThrow(recorder.latest())
      expect(session._tag).toBe(limit === 2 ? "FromState" : "FromStart")
      expectPlaysAgain(pages, read(pagesCodec, text(pagesCodec, session)), last)
    }
  })
})

// A parent of every kind of child: a page that is there while it is open, again as another is opened, and rows by id,
// which start from flags and read its lock, and a lamp that starts again as the lock changes. It is a child itself, of a
// parent with no message, whose theme it reads, in the key of its lamp too.
const Seed = Schema.Struct({ seed: Schema.Int })
type Seed = typeof Seed.Type
const Part = Schema.Struct({ seed: Schema.Int, bumps: Schema.Int })
const part = program<
  { state: typeof Part.Type; message: "Bumped"; flags: Seed; input: boolean }
>().make({
  init: ({ seed }) => ({ state: { seed, bumps: 0 } }),
  update: () => (state) => ({ state: { ...state, bumps: state.bumps + 1 } }),
  makeViewModel: (state, isLocked) => ({ ...state, isLocked })
})
const lamp = program<{ state: number; message: "Pressed"; command: "Warm" }>().make({
  init: { state: 0, commands: ["Warm"] },
  update: () => (state) => ({ state: state + 1 }),
  runCommand: () => Effect.succeedSome("Pressed" as const),
  makeViewModel: (state) => state
})
const Shelf = Schema.Struct({
  page: Schema.Option(Seed),
  rows: Schema.Array(Schema.Struct({ id: Schema.Struct({ row: Schema.Int }), flags: Seed })),
  locked: Schema.Boolean
})
type Shelf = typeof Shelf.Type
const ShelfMessage = Schema.TaggedUnion({
  PageOpened: { seed: Schema.Int },
  RowAdded: { row: Schema.Int, seed: Schema.Int },
  LockClicked: {}
})
type ShelfMessage = typeof ShelfMessage.Type
const shelf = program<{ state: Shelf; message: ShelfMessage; input: string }>().withChildren({
  Page: childWhen(part, {
    flags: (state: Shelf) => state.page,
    key: (state) => state.page,
    input: ({ locked }: Shelf) => locked
  }),
  Row: childById(part, {
    flags: (state: Shelf) => state.rows.map(({ flags: { seed }, id }) => [id, { seed }] as const),
    input: ({ locked }: Shelf) => locked
  }),
  Lamp: child(lamp, { key: ({ locked }: Shelf, theme: string) => [locked, theme] })
}).make({
  init: () => ({ state: { page: Opt.none(), rows: [], locked: false } }),
  update: (message) => (state) => {
    switch (message._tag) {
      case "PageOpened":
        return { state: { ...state, page: Opt.some({ seed: message.seed }) } }
      case "RowAdded": {
        const added = { id: { row: message.row }, flags: { seed: message.seed } }
        return { state: { ...state, rows: [...state.rows.filter(({ id }) => id.row !== message.row), added] } }
      }
      case "LockClicked":
        return { state: { ...state, locked: !state.locked } }
    }
  },
  makeViewModel: (_, children) => children.Page()
})
const shelves = program<{ state: Readonly<{ theme: string }> }>()
  .withChildren({ Shelf: child(shelf, { input: ({ theme }) => theme }) })
  .make({
    init: { state: { theme: "dark" } },
    makeViewModel: (_, children) => children.Shelf()
  })
const partSchemas = { message: Schema.Literal("Bumped"), state: Part }
const shelfSchemas = {
  message: ShelfMessage,
  state: Shelf,
  children: {
    Page: partSchemas,
    Row: { ...partSchemas, id: Schema.Struct({ row: Schema.Int }) },
    Lamp: { message: Schema.Literal("Pressed"), state: Schema.Int }
  }
}
const inShelf = (message: MessageOf<typeof shelf>) => ({ send: { _tag: "Shelf" as const, message } })
const seed = fc.constantFrom(1, 2)
const shelvesActs = fc.array(
  fc.oneof(
    fc.record({ _tag: fc.constant("PageOpened" as const), seed }),
    fc.record({ _tag: fc.constant("RowAdded" as const), row: seed, seed }),
    fc.constant({ _tag: "LockClicked" as const }),
    fc.constant({ _tag: "Page" as const, message: "Bumped" as const }),
    fc.constant({ _tag: "Lamp" as const, message: "Pressed" as const }),
    seed.map((row) => ({ _tag: "Row" as const, id: { row }, message: "Bumped" as const }))
  ).map(inShelf),
  { minLength: 5, maxLength: 25, size: "max" }
)
// Every kind of child is there, and goes on, in the session of a small limit.
const everyChild = [
  inShelf({ _tag: "PageOpened", seed: 1 }),
  inShelf({ _tag: "RowAdded", row: 1, seed: 2 }),
  inShelf({ _tag: "Row", id: { row: 1 }, message: "Bumped" }),
  inShelf({ _tag: "Page", message: "Bumped" }),
  inShelf({ _tag: "LockClicked" }),
  inShelf({ _tag: "RowAdded", row: 2, seed: 1 })
]

// The JSON leaves out the `key` of each child, which the state of its parent gives. Were it another by `Equal`, the
// next step would start the child again.
test(
  "a parent plays on from the state that its JSON gives as from that of the run, its children's children too",
  async () => {
    const codec = sessionCodec(shelves, {
      state: Schema.Struct({ theme: Schema.String }),
      children: { Shelf: shelfSchemas }
    })
    let cut = 0
    await fc.assert(
      fc.property(shelvesActs, limits, async (acts, limit) => {
        const { last, session } = await recordRun(shelves, acts, { limit })
        const back = read(codec, text(codec, session))
        if (session._tag === "FromState") {
          cut++
          const { state } = replay(shelves, { ...back, steps: [] })
          expect(Equal.equals(state, Opt.some(session.state))).toBe(true)
        }
        expectPlaysAgain(shelves, back, last)
      }),
      { numRuns: 100, examples: [[everyChild, 3]] }
    )
    expect(cut).toBeGreaterThan(10)
  },
  Infinity
)

test("a program that reads plays on from the state that its JSON gives, whose children start by the value", async () => {
  const codec = sessionCodec(office, officeSchemas)
  const input = { who: 2, canEdit: true }
  const { last, session } = await recordRun(office, [
    { tell: { _tag: "InputChanged", input } },
    "half a second",
    "half a second",
    "half a second"
  ], { limit: 2, flags: officeFlags })
  // The desk by id is the same for another person, so its load is answered first, before the session begins.
  const tags = (name: string) => ({ _tag: "Command", step: 0, at: 0, tags: `Floor › ${name} › Load` })
  expect(session.steps.map(({ origin }) => origin)).toEqual([tags("Front"), tags("Meeting")] as never)
  const back = read(codec, text(codec, session))
  expect(back).toMatchObject({ _tag: "FromState", state: { input, state: { own: "north" } } })
  expectPlaysAgain(office, back, last)
})

// Never called: what the types take and refuse, written as a user writes it.
export const checkedByTheTypes = (session: Session<typeof note>, listed: Session<typeof watches>) => {
  const { flags, message, state } = noteSchemas
  Schema.encodeSync(sessionCodec(note, noteSchemas))(session)
  Schema.encodeSync(sessionCodec(watches, watchesSchemas))(listed)
  // @ts-expect-error -- a program with flags gives their schema
  sessionCodec(note, { message, state })
  // @ts-expect-error -- flags of another type
  sessionCodec(note, { message, state, flags: Schema.Int })
  // @ts-expect-error -- flags of a program that has none
  sessionCodec(polled, { ...polledSchemas, flags })
  // @ts-expect-error -- a session may begin at a state
  sessionCodec(note, { message, flags })
  // @ts-expect-error -- what a program is told, of one that is told nothing
  sessionCodec(note, { ...noteSchemas, external: Schema.String })
  // @ts-expect-error -- a field of the state left out
  sessionCodec(note, { message, state: Schema.Struct({ text: Schema.String, saving: Schema.Int }), flags })
  const cases = { Typed: { text: Schema.String }, SaveClicked: {}, Saved: { text: Schema.String } }
  // @ts-expect-error -- a message left out: a run that was sent it could not be written
  sessionCodec(note, { message: Schema.TaggedUnion(cases), state, flags })
  // @ts-expect-error -- a field of one message left out
  sessionCodec(note, { message: Schema.TaggedUnion({ ...cases, Failed: {} }), state, flags })
  // @ts-expect-error -- a message that the program does not take
  sessionCodec(note, { message: Schema.Union([message, Schema.TaggedStruct("Gone", {})]), state, flags })
  // @ts-expect-error -- a case of the state left out
  sessionCodec(note, { message, state: Schema.Struct({ ...state.fields, saving: Schema.Literal(1) }), flags })

  // An optional field, of a message or of the state, which only some values have.
  type Moved = Readonly<{ _tag: "Moved"; x: number; y?: number }>
  const moving = program<{ state: Readonly<{ x: number; y?: number }>; message: Moved }>().make({
    init: { state: { x: 0 } },
    update: ({ _tag, ...state }) => () => ({ state }),
    makeViewModel: (state) => state
  })
  const x = Schema.Finite
  const y = Schema.optionalKey(Schema.Finite)
  sessionCodec(moving, { message: Schema.TaggedStruct("Moved", { x, y }), state: Schema.Struct({ x, y }) })
  // @ts-expect-error -- the one of a message left out
  sessionCodec(moving, { message: Schema.TaggedStruct("Moved", { x }), state: Schema.Struct({ x, y }) })
  // @ts-expect-error -- the one of the state left out
  sessionCodec(moving, { message: Schema.TaggedStruct("Moved", { x, y }), state: Schema.Struct({ x }) })

  // An optional field of one message of several.
  type Stopped = Readonly<{ _tag: "Stopped" }>
  const stopping = program<{ state: Readonly<{ x: number; y?: number }>; message: Moved | Stopped }>().make({
    init: moving.init,
    update: () => (state) => ({ state }),
    makeViewModel: moving.makeViewModel
  })
  const place = Schema.Struct({ x, y })
  sessionCodec(stopping, { message: Schema.TaggedUnion({ Moved: { x, y }, Stopped: {} }), state: place })
  // @ts-expect-error -- it is left out
  sessionCodec(stopping, { message: Schema.TaggedUnion({ Moved: { x }, Stopped: {} }), state: place })

  // The session of another program, and of one recorded once it was given another `init`, whose types have no flags.
  replay(note, session)
  // @ts-expect-error -- a session of another program, played
  replay(polled, session)
  // @ts-expect-error -- and shrunk
  shrink(polled, session)
  const elsewhere = Opt.getOrThrow(record({ ...note, init: { state: { text: "", saving: 0, saved: [] } } }).latest())
  // @ts-expect-error -- the codec of the program refuses it
  Schema.encodeSync(sessionCodec(note, noteSchemas))(elsewhere)

  // What it is told, by a program that is told something.
  type Lock = Readonly<{ _tag: "LockChanged"; locked: boolean }>
  const panel = program<{ state: boolean; message: "Loaded"; external: Lock }>().make({
    init: { state: false },
    update: () => (state) => ({ state }),
    external: ({ locked }) => () => ({ state: locked }),
    makeViewModel: (state) => state
  })
  const own = { message: Schema.Literal("Loaded"), state: Schema.Boolean }
  const lock = Schema.TaggedStruct("LockChanged", { locked: Schema.Boolean })
  sessionCodec(panel, { ...own, external: lock })
  // @ts-expect-error -- a program that is told something gives its schema
  sessionCodec(panel, own)
  // @ts-expect-error -- what it is told, left out in part
  sessionCodec(panel, { ...own, external: Schema.TaggedStruct("LockChanged", { locked: Schema.Literal(true) }) })

  // A program that reads a value: its sessions are of what `standalone` makes, as is what plays them.
  const recordedOffice = Opt.getOrThrow(record(officeInside).latest())
  const alone: Session<typeof office> = recordedOffice
  replay(office, recordedOffice)
  shrink(office, alone)
  Schema.encodeSync(sessionCodec(office, officeSchemas))(recordedOffice)
  // @ts-expect-error -- it is played as it stands alone
  replay(officeInside, recordedOffice)
  // @ts-expect-error -- and shrunk so
  shrink(officeInside, recordedOffice)
  // @ts-expect-error -- and written so
  sessionCodec(officeInside, officeSchemas)
  const { external: renamed, flags: name, input, ...floors } = officeSchemas
  // @ts-expect-error -- the schema of the value left out
  sessionCodec(office, { ...floors, external: renamed, flags: name })
  // @ts-expect-error -- a value of another type
  sessionCodec(office, { ...officeSchemas, input: Schema.String })
  // @ts-expect-error -- a case of the value left out
  sessionCodec(office, { ...officeSchemas, input: Schema.Struct({ ...input.fields, canEdit: Schema.Literal(true) }) })
  // @ts-expect-error -- its own flags left out
  sessionCodec(office, { ...floors, external: renamed, input })
  // @ts-expect-error -- its own external messages left out
  sessionCodec(office, { ...floors, flags: name, input })
  // @ts-expect-error -- the value of a program that reads none
  sessionCodec(polled, { ...polledSchemas, input })

  // The children, each by its name. What a child is told, and what it starts from, are in no session of its parent: the
  // schemas of a program that has them serve where it is a child too.
  const { children: { Watch }, ...list } = watchesSchemas
  sessionCodec(watches, { ...list, children: { Watch: { ...Watch, external: lock, flags } } })
  // @ts-expect-error -- a child left out
  sessionCodec(watches, list)
  const { id, ...unnamed } = Watch
  // @ts-expect-error -- children by id, and no schema of their ids
  sessionCodec(watches, { ...list, children: { Watch: unnamed } })
  // @ts-expect-error -- ids of another type
  sessionCodec(watches, { ...list, children: { Watch: { ...unnamed, id: Schema.String } } })
  const { Ticked, Toggled } = unnamed.message.cases
  // @ts-expect-error -- a message of a child left out
  sessionCodec(watches, { ...list, children: { Watch: { ...Watch, message: Schema.Union([Ticked, Toggled]) } } })
  const stopped = Schema.Struct({ ...unnamed.state.fields, running: Schema.Literal(false) })
  // @ts-expect-error -- a case of a child's state left out
  sessionCodec(watches, { ...list, children: { Watch: { id, message: unnamed.message, state: stopped } } })
  // Flags, and ids, that are a union: a schema of one case would throw on the other.
  type Side = "left" | "right"
  const door = program<{ state: Side; flags: Side }>().make({
    init: (state) => ({ state }),
    makeViewModel: (state) => state
  })
  const hall = program<{ state: ReadonlyArray<Side> }>().withChildren({
    Door: childById(door, { flags: (sides: ReadonlyArray<Side>) => sides.map((side) => [side, side] as const) })
  }).make({ init: { state: [] }, makeViewModel: (state) => state })
  const side = Schema.Literals(["left", "right"])
  const left = Schema.Literal("left")
  sessionCodec(door, { state: side, flags: side })
  // @ts-expect-error -- a case of the flags left out
  sessionCodec(door, { state: side, flags: left })
  // @ts-expect-error -- messages of a program that has none
  sessionCodec(door, { state: side, flags: side, message: Schema.Literal("Opened") })
  sessionCodec(hall, { state: Schema.Array(side), children: { Door: { id: side, state: side } } })
  // @ts-expect-error -- a case of the ids left out
  sessionCodec(hall, { state: Schema.Array(side), children: { Door: { id: left, state: side } } })
  const shelvesState = Schema.Struct({ theme: Schema.String })
  sessionCodec(shelves, { state: shelvesState, children: { Shelf: shelfSchemas } })
  // @ts-expect-error -- the id of a child alone, which has none
  sessionCodec(shelves, { state: shelvesState, children: { Shelf: { ...shelfSchemas, id: Schema.Int } } })
  const nested = { ...shelfSchemas, children: { ...shelfSchemas.children, Page: { state: Part } } }
  // @ts-expect-error -- the messages of a child of a child left out
  sessionCodec(shelves, { state: shelvesState, children: { Shelf: nested } })
}
