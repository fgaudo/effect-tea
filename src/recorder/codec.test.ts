import { describe, expect, test } from "bun:test"
import * as DateTime from "effect/DateTime"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as Schema from "effect/Schema"
import * as fc from "fast-check"
import { child, childById, childWhen, program } from "../compose.ts"
import type { AnyProgram, MessageOf } from "../program.ts"
import { start } from "../run.ts"
import { sessionCodec } from "./codec.ts"
import {
  type Act,
  expectPlaysAgain,
  note,
  noteSchemas,
  polled,
  polledSchemas,
  recordRun,
  watches,
  watchesActs,
  watchesSchemas
} from "./programs.test_helper.ts"
import { record } from "./record.ts"
import type { Session } from "./session.ts"

const { message: noteMessage, state: noteState } = noteSchemas
const clicked = <const Message>(message: Message) =>
  ({ message, origin: { _tag: "Dispatch" }, outcome: "Applied" }) as const
const text = <T>(codec: Schema.Codec<T, Schema.Json>, session: T) => JSON.stringify(Schema.encodeSync(codec)(session))
const read = <T>(codec: Schema.Codec<T, Schema.Json>, json: string) => Schema.decodeUnknownSync(codec)(JSON.parse(json))

describe("a session as JSON", () => {
  const codec = sessionCodec(polled, polledSchemas)
  const whole: Session<typeof polled> = { steps: [clicked("Read")] }
  const cut: Session<typeof polled> = { state: { polling: true, reads: 4 }, steps: [clicked("Read")] }

  test("names its format, and says where it begins", () => {
    const steps = `[{"message":"Read","origin":{"_tag":"Dispatch"},"outcome":"Applied"}]`
    expect(JSON.parse(text(codec, whole))).toEqual({ format: 1, steps: JSON.parse(steps) })
    expect(JSON.parse(text(codec, cut))).toEqual({ format: 1, state: cut.state, steps: JSON.parse(steps) } as never)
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
        makeModel: (state) => state
      })
    // The optional field is deep in the message, where the types do not look.
    const lossy = sessionCodec(typed, {
      message: Schema.TaggedStruct("Typed", { at: Schema.Struct({ x: Schema.Finite }) }),
      state: Schema.String
    })
    const steps = (y: object) => [clicked({ _tag: "Typed", at: { x: 1, ...y } } as const)]
    expect(read(lossy, text(lossy, { steps: steps({}) }))).toEqual({ steps: steps({}) })
    for (const beginning of [{}, { state: "a" }]) {
      expect(() => text(lossy, { ...beginning, steps: steps({ y: 2 }) })).toThrow("y")
      const json = JSON.stringify({ format: 1, ...beginning, steps: steps({ y: 2 }) })
      expect(() => read(lossy, json)).toThrow("y")
    }
  })

  test("whose state is refused is never read as one that begins at the start", () => {
    const json = text(codec, cut).replace("\"reads\":4", "\"reads\":\"4\"")
    expect(() => read(codec, json)).toThrow("reads")
    const without = sessionCodec(polled, { message: polledSchemas.message })
    expect(() => read(without, text(codec, cut))).toThrow("state")
    expect(read(without, text(codec, whole))).toEqual(whole)
  })

  test("may be a part of a report, whose own codec writes it", () => {
    const report = Schema.toCodecJson(Schema.Struct({ user: Schema.Int, session: codec }))
    const written = Schema.encodeSync(report)({ user: 1, session: cut })
    expect(Schema.decodeUnknownSync(report)(JSON.parse(JSON.stringify(written)))).toEqual({ user: 1, session: cut })
  })

  test("holds flags, what the program was told, and the state of a parent whose children have flags", () => {
    const opened = Schema.Struct({ at: Schema.Option(Schema.DateTimeUtc) })
    type Opened = typeof opened.Type
    const about = program<{ state: Opened; message: "Read"; flags: Opened }>().make({
      init: (state) => ({ state }),
      update: () => (state) => ({ state }),
      makeModel: (state) => state
    })
    const clock = program<{ state: number; message: "Ticked" }>().make({
      init: { state: 0 },
      update: () => (state) => ({ state: state + 1 }),
      makeModel: (state) => state
    })
    type Own = Readonly<{ about: Opt.Option<Opened> }>
    const pages = program<{ state: Own; flags: Opened; external: Readonly<{ _tag: "Left" }> }>().withChildren({
      Clock: child(clock),
      About: childWhen(about, { there: (state: Own) => state.about })
    }).make({
      init: (flags) => ({ state: { about: Opt.some(flags) } }),
      external: () => () => ({ state: { about: Opt.none() } }),
      makeModel: (_, children) => children.Clock()
    })
    const instance = <Key extends Schema.Top, State extends Schema.Top>(key: Key, state: State) =>
      Schema.Struct({ instance: Schema.Int, key, state })
    const pagesCodec = sessionCodec(pages, {
      message: Schema.Union([
        Schema.TaggedStruct("Clock", { instance: Schema.optionalKey(Schema.Int), message: Schema.Literal("Ticked") }),
        Schema.TaggedStruct("About", { instance: Schema.optionalKey(Schema.Int), message: Schema.Literal("Read") })
      ]),
      external: Schema.TaggedStruct("Left", {}),
      flags: opened,
      state: Schema.Struct({
        own: Schema.Struct({ about: Schema.Option(opened) }),
        starts: Schema.Int,
        children: Schema.Struct({
          Clock: Schema.Option(instance(Schema.Undefined, Schema.Int)),
          About: Schema.Option(instance(opened, opened))
        })
      })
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
      app.dispatch({ _tag: "Clock", message: "Ticked" })
      app.dispatch({ _tag: "About", message: "Read" })
      app.dispatch({ _tag: "Clock", message: "Ticked" })
      tell({ _tag: "Left" })
      const session = Opt.getOrThrow(recorder.session())
      expect("state" in session).toBe(limit === 2)
      expectPlaysAgain(pages, read(pagesCodec, text(pagesCodec, session)), last)
    }
  })
})

// A parent whose children start from flags, and are told its lock: a page there while it is open, and rows by id.
const Seed = Schema.Struct({ seed: Schema.Int })
type Seed = typeof Seed.Type
const Part = Schema.Struct({ seed: Schema.Int, bumps: Schema.Int, locked: Schema.Boolean })
const part = program<
  { state: typeof Part.Type; message: "Bumped"; flags: Seed; external: Readonly<{ locked: boolean }> }
>().make({
  init: ({ seed }) => ({ state: { seed, bumps: 0, locked: false } }),
  update: () => (state) => ({ state: { ...state, bumps: state.bumps + 1 } }),
  external: ({ locked }) => (state) => ({ state: { ...state, locked } }),
  makeModel: (state) => state
})
const Shelf = Schema.Struct({
  page: Schema.Option(Seed),
  rows: Schema.Array(Schema.Struct({ id: Schema.Int, flags: Seed })),
  locked: Schema.Boolean
})
type Shelf = typeof Shelf.Type
type ShelfMessage =
  | Readonly<{ _tag: "PageOpened"; seed: number }>
  | Readonly<{ _tag: "RowAdded"; id: number; seed: number }>
  | Readonly<{ _tag: "LockClicked" }>
const shelf = program<{ state: Shelf; message: ShelfMessage }>().withChildren({
  Page: childWhen(part, { there: (state: Shelf) => state.page, tell: ({ locked }: Shelf) => ({ locked }) }),
  Row: childById(part, {
    flags: (state: Shelf) => state.rows.map(({ flags, id }) => [id, flags] as const),
    tell: ({ locked }: Shelf) => ({ locked })
  })
}).make({
  init: { state: { page: Opt.none(), rows: [], locked: false } },
  update: (message) => (state) => {
    switch (message._tag) {
      case "PageOpened":
        return { state: { ...state, page: Opt.some({ seed: message.seed }) } }
      case "RowAdded":
        return {
          state: {
            ...state,
            rows: [...state.rows.filter(({ id }) => id !== message.id), {
              id: message.id,
              flags: { seed: message.seed }
            }]
          }
        }
      case "LockClicked":
        return { state: { ...state, locked: !state.locked } }
    }
  },
  makeModel: (_, children) => children.Page()
})
const PartInstance = Schema.Struct({ instance: Schema.Int, key: Seed, state: Part })
const shelfState = Schema.Struct({
  own: Shelf,
  starts: Schema.Int,
  children: Schema.Struct({ Page: Schema.Option(PartInstance), Row: Schema.HashMap(Schema.Int, PartInstance) })
})
const seed = fc.constantFrom(1, 2)
const shelfActs = fc.array(
  fc.oneof(
    fc.record({ _tag: fc.constant("PageOpened" as const), seed }),
    fc.record({ _tag: fc.constant("RowAdded" as const), id: seed, seed }),
    fc.constant({ _tag: "LockClicked" as const }),
    fc.constant({ _tag: "Page" as const, message: "Bumped" as const }),
    seed.map((id) => ({ _tag: "Row" as const, id, message: "Bumped" as const }))
  ).map((send) => ({ send })),
  { minLength: 5, maxLength: 25, size: "max" }
)

// "Guarantees", "A parent starts elsewhere from a state that it made": the whole state holds all that the run keeps of
// the children, so one read back from JSON starts the same run. A `key` read back is the flags of a child: were it
// another by `Equal`, the next step would start the child again.
describe("a parent started from a state that the schema of its whole state read back runs as from the state itself", () => {
  const runsAlike = async <P extends AnyProgram, State, Message>(
    parent: P,
    schema: Schema.Codec<State, any>,
    before: ReadonlyArray<Act<Message>>,
    after: ReadonlyArray<Act<Message>>
  ) => {
    const codec = Schema.toCodecJson(schema)
    const state = (await recordRun(parent, before)).last as State
    const back = Schema.decodeUnknownSync(codec)(JSON.parse(JSON.stringify(Schema.encodeSync(codec)(state))))
    expect(back).not.toBe(state)
    const one = await recordRun({ ...parent, init: { state } }, after)
    const other = await recordRun({ ...parent, init: { state: back } }, after)
    expect(other.heard).toEqual(one.heard)
    expect(Equal.equals(other.last, one.last)).toBe(true)
  }

  test("with children by id that listen", async () => {
    await fc.assert(
      fc.property(watchesActs, watchesActs, (before, after) => runsAlike(watches, watchesSchemas.state, before, after)),
      { numRuns: 30 }
    )
  }, Infinity)

  test("with children that start from flags, and are told a value of its state", async () => {
    await fc.assert(
      fc.property(shelfActs, shelfActs, (before, after) => runsAlike(shelf, shelfState, before, after)),
      { numRuns: 50 }
    )
  }, Infinity)
})

// Never called: what the types refuse, written as a user writes it.
export const refusedByTheTypes = (
  session: Session<typeof note>,
  listed: Session<typeof watches>,
  listMessage: Schema.Codec<MessageOf<typeof watches>, any>
) => {
  const flags = Schema.String
  const cases = { Typed: { text: Schema.String }, SaveClicked: {}, Saved: { text: Schema.String } }
  // @ts-expect-error -- a message left out: a run that was sent it could not be written
  sessionCodec(note, { message: Schema.TaggedUnion(cases), flags })
  // @ts-expect-error -- a message that the program does not take
  sessionCodec(note, { message: Schema.Union([noteMessage, Schema.TaggedStruct("Gone", {})]), flags })
  // @ts-expect-error -- a program with flags gives their schema
  sessionCodec(note, { message: noteMessage })
  // @ts-expect-error -- flags of another type
  sessionCodec(note, { message: noteMessage, flags: Schema.Int })
  sessionCodec(watches, {
    // @ts-expect-error -- a child's message without its `instance`, which would be lost
    message: Schema.Union([
      Schema.TaggedStruct("AddClicked", {}),
      Schema.TaggedStruct("HaltClicked", {}),
      Schema.TaggedStruct("Watch", {
        id: Schema.Int,
        message: Schema.TaggedUnion({ Toggled: {}, Ticked: {}, RemoveClicked: {} })
      })
    ])
  })
  sessionCodec(watches, {
    // @ts-expect-error -- a message of a child left out
    message: Schema.Union([
      Schema.TaggedStruct("AddClicked", {}),
      Schema.TaggedStruct("HaltClicked", {}),
      Schema.TaggedStruct("Watch", {
        id: Schema.Int,
        instance: Schema.optionalKey(Schema.Int),
        message: Schema.TaggedUnion({ Toggled: {}, Ticked: {} })
      })
    ])
  })

  // What it is told, by a program that is told something.
  type Lock = Readonly<{ _tag: "LockChanged"; locked: boolean }>
  const panel = program<{ state: boolean; message: "Loaded"; external: Lock }>().make({
    init: { state: false },
    update: () => (state) => ({ state }),
    external: ({ locked }) => () => ({ state: locked }),
    makeModel: (state) => state
  })
  const message = Schema.Literal("Loaded")
  sessionCodec(panel, { message, external: Schema.TaggedStruct("LockChanged", { locked: Schema.Boolean }) })
  // @ts-expect-error -- a program that is told something gives its schema
  sessionCodec(panel, { message })
  // @ts-expect-error -- what it is told, left out in part
  sessionCodec(panel, { message, external: Schema.TaggedStruct("LockChanged", { locked: Schema.Literal(true) }) })

  // A session that may begin at a state needs a schema of it.
  const without = sessionCodec(note, { message: noteMessage, flags })
  Schema.encodeSync(sessionCodec(note, noteSchemas))(session)
  if (session.state === undefined) Schema.encodeSync(without)(session)
  // @ts-expect-error -- a session that may begin at a state, and no schema of it
  Schema.encodeSync(without)(session)
  Schema.encodeSync(sessionCodec(watches, { message: listMessage, state: watchesSchemas.state }))(listed)
  // @ts-expect-error -- the same, of a program without flags
  Schema.encodeSync(sessionCodec(watches, { message: listMessage }))(listed)
  // @ts-expect-error -- the parent's own state alone
  sessionCodec(watches, { message: listMessage, state: watchesSchemas.state.fields.own })
  const stopped = Schema.Struct({ seconds: Schema.Int, running: Schema.Literal(false) })
  const halved = Schema.Struct({
    ...watchesSchemas.state.fields,
    children: Schema.Struct({
      Watch: Schema.HashMap(Schema.Int, Schema.Struct({ instance: Schema.Int, key: Schema.Undefined, state: stopped }))
    })
  })
  const keyed = Schema.Struct({
    ...watchesSchemas.state.fields,
    children: Schema.Struct({
      Watch: Schema.HashMap(
        Schema.Int,
        Schema.Struct({
          instance: Schema.Int,
          key: Schema.Unknown,
          state: Schema.Struct({ seconds: Schema.Int, running: Schema.Boolean })
        })
      )
    })
  })
  // @ts-expect-error -- a child's `key` of any value, which would throw as the session is written
  sessionCodec(watches, { message: listMessage, state: keyed })
  // @ts-expect-error -- a case of a child's state left out
  sessionCodec(watches, { message: listMessage, state: halved })
  const once = Schema.Struct({ ...noteState.fields, saving: Schema.Literal(1) })
  // @ts-expect-error -- a case of the state left out
  sessionCodec(note, { message: noteMessage, flags, state: once })
}
