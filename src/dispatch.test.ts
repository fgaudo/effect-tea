import { describe, expect, expectTypeOf, test } from "bun:test"
import * as Equal from "effect/Equal"
import * as Hash from "effect/Hash"
import { collectGarbage } from "../test/gc.test_helper.ts"
import { type Dispatch, entriesOf, forwardTo } from "./dispatch.ts"

type Row = Readonly<{ _tag: "Row"; id: number | readonly [string, number]; instance?: number; message: "Inc" }>
type Clock = Readonly<{ _tag: "Clock"; instance?: number; message: "Tick" }>
// A message of the parent's own: its `message` field is data, not a child's message.
type Toast = Readonly<{ _tag: "Toast"; message: string; level: number }>
type Message = Row | Clock | Toast

/** A dispatch that keeps what it is sent. */
const recording = () => {
  const sent: Array<Message> = []
  const dispatch: Dispatch<Message> = (message) => void sent.push(message)
  return { sent, dispatch }
}

/** Ends the current job and collects: a weak reference keeps its target until its job ends. */
const collect = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
  collectGarbage()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

// Drawn by a function of its own, whose frame is gone when collecting: a collector that scans the stack could
// otherwise take a stale reference there for a live one.
const draw = (dispatch: Dispatch<Message>, ids: ReadonlyArray<number>) => {
  for (const id of ids) forwardTo(dispatch, "Row", id)
}

// A dispatch nobody holds, but through a weak reference that tells when it is collected.
const drawnWeakly = (dispatch: Dispatch<Message>, id: number) => new WeakRef(forwardTo(dispatch, "Row", id))

/**
 * Of the entries of `dispatch` for its rows, how many are left once collections are done with them, and which of the
 * dispatches `drawn` are: none may stay. An entry is told by its dispatch, and not by its id: on Bun, a
 * `FinalizationRegistry` holds what its last callback was given, the id with it, until it calls back again.
 */
const stillKept = async (dispatch: Dispatch<Message>, drawn: Readonly<Record<string, WeakRef<object>>>) => {
  const left = () => ({
    entries: entriesOf(dispatch, "Row"),
    drawn: Object.keys(drawn).filter((name) => drawn[name]?.deref() !== undefined)
  })
  for (let collection = 0; collection < 10 && left().entries > 0; collection++) await collect()
  return left()
}

const range = (from: number, count: number) => Array.from({ length: count }, (_, index) => from + index)

/**
 * The entries left for the rows of `dispatch` once collections are done with them. A collector may keep a few
 * dispatches nobody holds for a while: it is given a few collections, and the entries it keeps are those.
 */
const entriesLeft = async (dispatch: Dispatch<Message>, atMost: number) => {
  let left = entriesOf(dispatch, "Row")
  for (let collection = 0; collection < 10 && left > atMost; collection++) {
    await collect()
    left = entriesOf(dispatch, "Row")
  }
  return left
}

describe("Dispatch", () => {
  test("sends a message with a call that returns nothing, as what forwardTo gives does", () => {
    expectTypeOf<Dispatch<Message>>().returns.toBeVoid()
    expectTypeOf(forwardTo(recording().dispatch, "Clock")).returns.toBeVoid()
  })
})

describe("forwardTo", () => {
  test("wraps a child's messages as the parent receives them, with the id of a child by id", () => {
    const { sent, dispatch } = recording()
    forwardTo(dispatch, "Clock")("Tick")
    forwardTo(dispatch, "Row", 7)("Inc")
    expect(sent).toEqual([{ _tag: "Clock", message: "Tick" }, { _tag: "Row", id: 7, message: "Inc" }])
  })

  test("given an instance, wraps each message with its number, and with nothing else of what named it", () => {
    const { sent, dispatch } = recording()
    forwardTo(dispatch, { _tag: "Clock", instance: 2 })("Tick")
    forwardTo(dispatch, { _tag: "Row", id: 7, instance: 3 })("Inc")
    // An instance held in a view model, with the view model beside it.
    const held = { _tag: "Row", id: ["milk", 1], instance: 4, viewModel: "a row" } as const
    forwardTo(dispatch, held)("Inc")
    expect(sent).toEqual([
      { _tag: "Clock", instance: 2, message: "Tick" },
      { _tag: "Row", id: 7, instance: 3, message: "Inc" },
      { _tag: "Row", id: ["milk", 1], instance: 4, message: "Inc" }
    ])
  })

  test("gives each of two children a dispatch of its own, alone, at one id, and at one number of an instance", () => {
    type Side<Name> = Readonly<{ _tag: Name; instance?: number; message: "Tick" }>
    type Cell<Name> = Readonly<{ _tag: Name; id: number; message: "Inc" }>
    const sent: Array<unknown> = []
    const dispatch: Dispatch<Side<"Left"> | Side<"Right"> | Cell<"Row"> | Cell<"Column">> = (message) =>
      void sent.push(message)
    forwardTo(dispatch, "Left")("Tick")
    forwardTo(dispatch, "Right")("Tick")
    forwardTo(dispatch, "Row", 7)("Inc")
    forwardTo(dispatch, "Column", 7)("Inc")
    forwardTo(dispatch, { _tag: "Left", instance: 1 })("Tick")
    forwardTo(dispatch, { _tag: "Right", instance: 1 })("Tick")
    expect(sent).toEqual([
      { _tag: "Left", message: "Tick" },
      { _tag: "Right", message: "Tick" },
      { _tag: "Row", id: 7, message: "Inc" },
      { _tag: "Column", id: 7, message: "Inc" },
      { _tag: "Left", instance: 1, message: "Tick" },
      { _tag: "Right", instance: 1, message: "Tick" }
    ])
  })

  test("gives one function for an instance every time it is asked for, and another for another instance or for none", () => {
    const { sent, dispatch } = recording()
    const second = forwardTo(dispatch, { _tag: "Row", id: 1, instance: 2 })
    const clock = forwardTo(dispatch, { _tag: "Clock", instance: 5 })
    expect(forwardTo(dispatch, { _tag: "Row", id: 1, instance: 2 })).toBe(second)
    expect(forwardTo(dispatch, { _tag: "Clock", instance: 5 })).toBe(clock)
    // An id compared by value: a tuple made anew is the same id.
    const pair = forwardTo(dispatch, { _tag: "Row", id: ["milk", 1], instance: 2 })
    expect(forwardTo(dispatch, { _tag: "Row", id: ["milk", 1], instance: 2 })).toBe(pair)
    const third = forwardTo(dispatch, { _tag: "Row", id: 1, instance: 3 })
    const there = forwardTo(dispatch, "Row", 1)
    expect(new Set([second, third, there, forwardTo(dispatch, { _tag: "Row", id: 2, instance: 2 })]).size).toBe(4)
    expect(forwardTo(dispatch, "Clock")).not.toBe(clock)
    // Each still sends for its own instance, once the others are made.
    second("Inc")
    third("Inc")
    there("Inc")
    expect(sent).toEqual([
      { _tag: "Row", id: 1, instance: 2, message: "Inc" },
      { _tag: "Row", id: 1, instance: 3, message: "Inc" },
      { _tag: "Row", id: 1, message: "Inc" }
    ])
  })

  test("keeps ten entries at most for the instances nobody holds, frame after frame", async () => {
    const { dispatch } = recording()
    const drawInstances = (from: number) => {
      for (const instance of range(from, 1_000)) forwardTo(dispatch, { _tag: "Row", id: 1, instance })
    }
    for (let frame = 0; frame < 20; frame++) {
      drawInstances(frame * 1_000)
      await collect()
    }
    expect(await entriesLeft(dispatch, 10)).toBeLessThanOrEqual(10)
  }, 30_000)

  test("keeps neither the first instance made nor the last, nor any between, once nobody holds them", async () => {
    const { dispatch } = recording()
    const drawInstance = (instance: number) => new WeakRef(forwardTo(dispatch, { _tag: "Row", id: 1, instance }))
    const first = drawInstance(0)
    for (const instance of range(1, 1_000)) drawInstance(instance)
    const last = drawInstance(1_001)
    expect(entriesOf(dispatch, "Row")).toBe(1_002)
    expect(await stillKept(dispatch, { first, last })).toEqual({ entries: 0, drawn: [] })
  })

  test("gives a function someone holds every time it is asked for, through collections and new ids", async () => {
    const { dispatch } = recording()
    const clock = forwardTo(dispatch, "Clock")
    const row = forwardTo(dispatch, "Row", 1)
    for (let round = 0; round < 20; round++) {
      for (let id = 2; id < 2_000; id++) forwardTo(dispatch, "Row", round * 10_000 + id)
      await collect()
      expect(forwardTo(dispatch, "Clock")).toBe(clock)
      expect(forwardTo(dispatch, "Row", 1)).toBe(row)
    }
  })

  // A list whose rows get ids that are never reused, as the guide advises.
  // Two hundred full collections take about six seconds on V8 (`bun run test:node`).
  test("keeps ten entries at most for the ids nobody holds, frame after frame", async () => {
    const { dispatch } = recording()
    for (let frame = 0; frame < 200; frame++) {
      draw(dispatch, range(frame * 1_000, 1_000))
      await collect()
    }
    expect(await entriesLeft(dispatch, 10)).toBeLessThanOrEqual(10)
  }, 30_000)

  test("keeps neither the first id made nor the last, nor any between, once nobody holds them", async () => {
    const { dispatch } = recording()
    const first = drawnWeakly(dispatch, 0)
    draw(dispatch, range(1, 1_000))
    const last = drawnWeakly(dispatch, 1_001)
    expect(entriesOf(dispatch, "Row")).toBe(1_002)
    expect(await stillKept(dispatch, { first, last })).toEqual({ entries: 0, drawn: [] })
  })

  test("lets go of what a long list held once the list is no longer drawn", async () => {
    const { dispatch } = recording()
    draw(dispatch, range(0, 100_000))
    expect(entriesOf(dispatch, "Row")).toBe(100_000)
    expect(await entriesLeft(dispatch, 1_000)).toBeLessThanOrEqual(1_000)
  })

  // The entry of a collected dispatch goes after the collection, when a new dispatch may have taken its place. The
  // new one is made in the job of the collection that took the first, before the collector's callback can run.
  test("keeps the entry of a new dispatch made for the id of a collected one", async () => {
    const { dispatch } = recording()
    const first = drawnWeakly(dispatch, 1)
    let row: Dispatch<"Inc"> | undefined
    for (let collection = 0; collection < 10 && row === undefined; collection++) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      collectGarbage()
      if (first.deref() === undefined) row = forwardTo(dispatch, "Row", 1)
    }
    if (row === undefined) throw new Error("The first dispatch was never collected")
    await collect()
    await collect()
    expect(forwardTo(dispatch, "Row", 1)).toBe(row)
    expect(entriesOf(dispatch, "Row")).toBe(1)
  })

  // Asked for twice in the job of the collection that took the first: the entry of the first is still there, since the
  // collector's callback cannot run before that job ends.
  test("gives the same dispatch for the id of a collected one each time, before the collected one's entry has gone", async () => {
    const { dispatch } = recording()
    const first = drawnWeakly(dispatch, 1)
    let rows: ReadonlyArray<Dispatch<"Inc">> = []
    for (let collection = 0; collection < 10 && rows.length === 0; collection++) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      collectGarbage()
      if (first.deref() === undefined) rows = [forwardTo(dispatch, "Row", 1), forwardTo(dispatch, "Row", 1)]
    }
    if (rows.length === 0) throw new Error("The first dispatch was never collected")
    expect(rows[1]).toBe(rows[0])
    expect(entriesOf(dispatch, "Row")).toBe(1)
  })

  // One bucket holds the entries of ids that collide, and goes with the last of them, in any order of collection.
  test("lets go of collected dispatches whose ids collide", async () => {
    class Colliding implements Equal.Equal {
      [Equal.symbol](that: Equal.Equal): boolean {
        return this === that
      }
      [Hash.symbol](): number {
        return 0
      }
    }
    const sent: Array<unknown> = []
    const dispatch: Dispatch<Readonly<{ _tag: "Row"; id: Colliding; message: "Inc" }>> = (message) =>
      void sent.push(message)
    const drawAll = () => {
      for (let drawn = 0; drawn < 4; drawn++) forwardTo(dispatch, "Row", new Colliding())
    }
    drawAll()
    expect(entriesOf(dispatch, "Row")).toBe(4)
    for (let collection = 0; collection < 10 && entriesOf(dispatch, "Row") > 0; collection++) await collect()
    expect(entriesOf(dispatch, "Row")).toBe(0)
  })

  test("tells ids apart by value, as subscription keys are", () => {
    const { sent, dispatch } = recording()
    const row = forwardTo(dispatch, "Row", ["milk", 1])
    expect(forwardTo(dispatch, "Row", ["milk", 1])).toBe(row)
    expect(forwardTo(dispatch, "Row", ["milk", 2])).not.toBe(row)
    row("Inc")
    expect(sent).toEqual([{ _tag: "Row", id: ["milk", 1], message: "Inc" }])
  })

  test("takes only the literal name of a child", () => {
    const { dispatch } = recording()
    const name: string = "Clock"
    // @ts-expect-error: any string could name any child, whose messages would be mixed up.
    expect(() => forwardTo(dispatch, name)("Tick")).toBeDefined()
    // @ts-expect-error: a message of the parent's own, which would be sent without its `level`.
    expect(() => forwardTo(dispatch, "Toast")("hello")).toBeDefined()
    // @ts-expect-error: a child by id needs its id.
    expect(() => forwardTo(dispatch, "Row")("Inc")).toBeDefined()
  })

  test("says that a name is no child's, or that it is not a literal", () => {
    const { dispatch } = recording()
    const name: string = "Clock"
    const unknown: Readonly<{ "is not a child": "Clok" }> = forwardTo(dispatch, "Clok")
    const any: Readonly<{ "is not the literal name of a child": string }> = forwardTo(dispatch, name)
    expect([unknown, any]).toHaveLength(2)
  })

  test("takes an instance by the literal name of its child, with the child's id exactly where it is one by id", () => {
    const { dispatch } = recording()
    const name: string = "Clock"
    expectTypeOf(forwardTo(dispatch, { _tag: "Clock", instance: 1 })).toEqualTypeOf<Dispatch<"Tick">>()
    expectTypeOf(forwardTo(dispatch, { _tag: "Row", id: 7, instance: 1 })).toEqualTypeOf<Dispatch<"Inc">>()
    // @ts-expect-error: any string could name any child.
    expect(() => forwardTo(dispatch, { _tag: name, instance: 1 })("Tick")).toBeDefined()
    // @ts-expect-error: a message of the parent's own.
    expect(() => forwardTo(dispatch, { _tag: "Toast", instance: 1 })("hello")).toBeDefined()
    // @ts-expect-error: a child by id needs its id.
    expect(() => forwardTo(dispatch, { _tag: "Row", instance: 1 })("Inc")).toBeDefined()
    // @ts-expect-error: an id of the child's own type.
    expect(() => forwardTo(dispatch, { _tag: "Row", id: "7", instance: 1 })("Inc")).toBeDefined()
    // @ts-expect-error: a child alone has no id.
    expect(() => forwardTo(dispatch, { _tag: "Clock", id: 7, instance: 1 })("Tick")).toBeDefined()
    // @ts-expect-error: an instance has a number: a name alone is given as a string.
    expect(() => forwardTo(dispatch, { _tag: "Clock" })).toBeDefined()
    // @ts-expect-error: the id of an instance is named with it, and not after it.
    expect(() => forwardTo(dispatch, { _tag: "Row", id: 7, instance: 1 }, 7)).toBeDefined()
    // An id written in the call, as the name form takes it: a tuple, though the id's type is not readonly.
    type Loose = Readonly<{ _tag: "Pair"; id: [string, number]; instance?: number; message: "Inc" }>
    const loose: Dispatch<Loose> = () => {}
    expectTypeOf(forwardTo(loose, "Pair", ["milk", 1])).toEqualTypeOf<Dispatch<"Inc">>()
    expectTypeOf(forwardTo(loose, { _tag: "Pair", id: ["milk", 1], instance: 1 })).toEqualTypeOf<Dispatch<"Inc">>()
    // @ts-expect-error: an id of another shape.
    expect(() => forwardTo(loose, { _tag: "Pair", id: [1, "milk"], instance: 1 })("Inc")).toBeDefined()
    const noId: Readonly<{ "is a child by id, and its instance is named with its id": "Row" }> = forwardTo(dispatch, {
      _tag: "Row",
      instance: 1
    })
    const anId: Readonly<{ "is a child alone, and its instance is named with no id": "Clock" }> = forwardTo(
      dispatch,
      { _tag: "Clock", id: 7, instance: 1 }
    )
    expect([noId, anId]).toHaveLength(2)
  })

  test("takes an instance only for a message that names one, which update then checks", () => {
    type Note = Readonly<{ _tag: "Note"; message: string }>
    const dispatch: Dispatch<Message | Note> = () => {}
    expectTypeOf(forwardTo(dispatch, "Note")).toEqualTypeOf<Dispatch<string>>()
    // @ts-expect-error: a message with no `instance` would carry one that nothing reads.
    expect(() => forwardTo(dispatch, { _tag: "Note", instance: 1 })("hello")).toBeDefined()
    const none: Readonly<{ "is a message that names no instance": "Note" }> = forwardTo(dispatch, {
      _tag: "Note",
      instance: 1
    })
    expect(none).toBeDefined()
  })

  test("takes one child's name, never a union of them, whose messages would be mixed up", () => {
    type Other = Readonly<{ _tag: "Watch"; instance?: number; message: "Tock" }>
    const dispatch: Dispatch<Message | Other> = () => {}
    const either = "Clock" as "Clock" | "Watch"
    // @ts-expect-error: a `Tock` could be sent as the Clock's.
    expect(() => forwardTo(dispatch, either)("Tock")).toBeDefined()
    // @ts-expect-error: nor by an instance.
    expect(() => forwardTo(dispatch, { _tag: either, instance: 1 })("Tock")).toBeDefined()
    const union: Readonly<{ "is not the literal name of a child": "Clock" | "Watch" }> = forwardTo(dispatch, either)
    expect(union).toBeDefined()
  })

  test("a grandchild's dispatch is made from its parent's, each by its name or by its instance", () => {
    type Home = Readonly<{ _tag: "Home"; instance?: number; message: Message }>
    const sent: Array<Home> = []
    const dispatch: Dispatch<Home> = (message) => void sent.push(message)
    const row = forwardTo(forwardTo(dispatch, { _tag: "Home", instance: 1 }), { _tag: "Row", id: 7, instance: 3 })
    expectTypeOf(row).toEqualTypeOf<Dispatch<"Inc">>()
    const clock = forwardTo(forwardTo(dispatch, "Home"), { _tag: "Clock", instance: 2 })
    expectTypeOf(clock).toEqualTypeOf<Dispatch<"Tick">>()
    row("Inc")
    clock("Tick")
    forwardTo(forwardTo(dispatch, { _tag: "Home", instance: 1 }), "Row", 7)("Inc")
    expect(sent).toEqual([
      { _tag: "Home", instance: 1, message: { _tag: "Row", id: 7, instance: 3, message: "Inc" } },
      { _tag: "Home", message: { _tag: "Clock", instance: 2, message: "Tick" } },
      { _tag: "Home", instance: 1, message: { _tag: "Row", id: 7, message: "Inc" } }
    ])
  })

  test("gives a dispatch for a message of the parent's own that has exactly the shape of a child's", () => {
    type Note = Readonly<{ _tag: "Note"; message: string }>
    const sent: Array<Message | Note> = []
    const dispatch: Dispatch<Message | Note> = (message) => void sent.push(message)
    const note = forwardTo(dispatch, "Note")
    expectTypeOf(note).toEqualTypeOf<Dispatch<string>>()
    note("hello")
    expect(sent).toEqual([{ _tag: "Note", message: "hello" }])
  })
})
