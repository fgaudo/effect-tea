import { describe, expect, expectTypeOf, test } from "bun:test"
import * as Equal from "effect/Equal"
import { childById, program } from "../compose.ts"
import { defect, InvariantDefect } from "../defect.ts"
import type { MessageOf, StateOf } from "../program.ts"
import { reject, type Update } from "../update.ts"
import { applyAll } from "./apply-all.ts"
import { type DispatchViolation, dispatchViolations } from "./dispatch-violations.ts"
import { stateOf } from "./state-of.ts"

type State = Readonly<{ count: number; isOpen: boolean }>

// `Increment` repeats on purpose, `Opened` happens once, `Pinged` starts `Ping` every time, `Notified` raises
// `Notify` every time and changes nothing else, `Forbidden` never applies, and `Closed` changes nothing when sent
// again, and nothing at all where the state is closed, though it returns a copy of the state.
type Message = "Increment" | "Opened" | "Closed" | "Pinged" | "Notified" | "Forbidden"

const update: Update<State, Message, "Ping", "Notify"> = (message) => (state) => {
  switch (message) {
    case "Increment":
      return { state: { ...state, count: state.count + 1 } }
    case "Opened":
      return state.isOpen ? reject : { state: { ...state, isOpen: true } }
    case "Closed":
      return { state: { ...state, isOpen: false } }
    case "Pinged":
      return { state, commands: ["Ping"] }
    case "Notified":
      return { state, events: ["Notify" as const] }
    case "Forbidden":
      return reject
  }
}

const closed: State = { count: 0, isOpen: false }

describe("dispatchViolations", () => {
  const repeatable = (message: Message) => message === "Increment"

  test("accepts one-shot actions that guard themselves, repeatable ones, and messages that change nothing again", () => {
    expect(dispatchViolations(update, { state: closed, held: ["Opened", "Increment"], repeatable })).toEqual([])
    expect(
      dispatchViolations(update, { state: { ...closed, isOpen: true }, held: ["Closed", "Increment"], repeatable })
    )
      .toEqual([])
  })

  test("reports a message whose step does nothing: the same state by Equal, a copy included, repeatable or not", () => {
    expect(dispatchViolations(update, { state: closed, held: ["Closed"] })).toEqual([{
      _tag: "Inert",
      message: "Closed"
    }])
    expect(dispatchViolations(update, { state: closed, held: ["Closed"], repeatable: () => true }))
      .toEqual([{ _tag: "Inert", message: "Closed" }])
  })

  test("spares a message inert on purpose in the state, and only a step that does nothing", () => {
    const inert = (message: Message, state: State) => message === "Closed" && !state.isOpen
    expect(dispatchViolations(update, { state: closed, held: ["Closed"], inert })).toEqual([])
    expect(dispatchViolations(update, { state: { ...closed, isOpen: true }, held: ["Closed"], inert: () => false }))
      .toEqual([])
    expect(dispatchViolations(update, { state: closed, held: ["Increment", "Pinged"], inert: () => true }))
      .toEqual([{ _tag: "ActsTwice", message: "Increment" }, { _tag: "ActsTwice", message: "Pinged" }])
  })

  test("reports a message update rejects in the state the view model was made from", () => {
    expect(dispatchViolations(update, { state: closed, held: ["Forbidden"], repeatable }))
      .toEqual([{ _tag: "Rejected", message: "Forbidden" }])
  })

  test("reports a message that changes the state again when sent twice", () => {
    expect(dispatchViolations(update, { state: closed, held: ["Increment"] }))
      .toEqual([{ _tag: "ActsTwice", message: "Increment" }])
  })

  test("reports a message that starts a command again when sent twice, though the state stays the same", () => {
    expect(dispatchViolations(update, { state: closed, held: ["Pinged"], repeatable }))
      .toEqual([{ _tag: "ActsTwice", message: "Pinged" }])
  })

  test("reports a message that raises an event again when sent twice, unless it repeats on purpose", () => {
    expect(dispatchViolations(update, { state: closed, held: ["Notified"], repeatable }))
      .toEqual([{ _tag: "ActsTwice", message: "Notified" }])
    expect(dispatchViolations(update, {
      state: closed,
      held: ["Notified"],
      repeatable: (message) => message === "Notified"
    })).toEqual([])
  })

  test("asks repeatable by the message and the state it checks in", () => {
    // `Increment` repeats only from a count of 0, which the state after its first step no longer has.
    const fromZero = (message: Message, state: State) => message === "Increment" && state.count === 0
    expect(dispatchViolations(update, { state: closed, held: ["Increment"], repeatable: fromZero })).toEqual([])
    expect(dispatchViolations(update, { state: { ...closed, count: 1 }, held: ["Increment"], repeatable: fromZero }))
      .toEqual([{ _tag: "ActsTwice", message: "Increment" }])
  })

  test("takes the state and the messages from update, and checks the record against them", () => {
    expectTypeOf(dispatchViolations(update, { state: closed, held: ["Opened"], candidates: ["Closed"] }))
      .toEqualTypeOf<ReadonlyArray<DispatchViolation<Message>>>()
    dispatchViolations(update, {
      state: closed,
      held: [],
      repeatable: (message, state) => {
        expectTypeOf(message).toEqualTypeOf<Message>()
        expectTypeOf(state).toEqualTypeOf<State>()
        return false
      },
      inert: (message, state) => {
        expectTypeOf(message).toEqualTypeOf<Message>()
        expectTypeOf(state).toEqualTypeOf<State>()
        return false
      },
      withheld: (message, state) => {
        expectTypeOf(message).toEqualTypeOf<Message>()
        expectTypeOf(state).toEqualTypeOf<State>()
        return false
      }
    })
    const never = () => [
      // @ts-expect-error: a candidate that is no message of `update`'s.
      dispatchViolations(update, { state: closed, held: [], candidates: ["Unknown"] }),
      // @ts-expect-error: a state that is not `update`'s.
      dispatchViolations(update, { state: { count: 0 }, held: [] }),
      // @ts-expect-error: no messages held.
      dispatchViolations(update, { state: closed })
    ]
    expect(never).toBeDefined()
  })

  test("the update of a program that reads a value is refused, and taken once it is given one", () => {
    const { update } = program<{ state: number; message: "Up"; input: "locked" | "open" }>().make({
      init: { state: 0 },
      update: (_, lock) => (count) => lock === "locked" ? reject : { state: count + 1 },
      makeViewModel: (count) => count
    })
    // @ts-expect-error: nobody gives it the value.
    expect(() => dispatchViolations(update, { state: 0, held: ["Up"] })).toBeDefined()
    expect(dispatchViolations((message: "Up") => update(message, "locked"), { state: 0, held: ["Up"] }))
      .toEqual([{ _tag: "Rejected", message: "Up" }])
  })

  test("the InvariantDefect of defect fails it, as any error update throws, for a message held or a candidate", () => {
    const broken: Update<State, Message, "Ping", "Notify"> = (message) => (state) =>
      message === "Forbidden" ? defect("No Forbidden arrives here") : update(message)(state)
    expect(() => dispatchViolations(broken, { state: closed, held: ["Forbidden"] })).toThrow(InvariantDefect)
    expect(() => dispatchViolations(broken, { state: closed, held: [], candidates: ["Forbidden"] }))
      .toThrow(InvariantDefect)
  })
})

type Form = Readonly<{ isOpen: boolean; isSaving: boolean; text: string }>

// `Copied` returns a copy of the state, `Pinged` starts `Ping` and `Notified` raises `Notify`, each changing nothing
// else.
type FormMessage =
  | Readonly<{ _tag: "Opened" }>
  | Readonly<{ _tag: "Closed" }>
  | Readonly<{ _tag: "Typed"; text: string }>
  | Readonly<{ _tag: "Copied" }>
  | Readonly<{ _tag: "Pinged" }>
  | Readonly<{ _tag: "Notified" }>

const updateForm: Update<Form, FormMessage, "Ping", "Notify"> = (message) => (state) => {
  switch (message._tag) {
    case "Opened":
      return state.isOpen ? reject : { state: { ...state, isOpen: true } }
    case "Closed":
      return state.isOpen ? { state: { ...state, isOpen: false } } : reject
    case "Typed":
      return { state: { ...state, text: message.text } }
    case "Copied":
      return { state: { ...state } }
    case "Pinged":
      return { state, commands: ["Ping"] }
    case "Notified":
      return { state, events: ["Notify" as const] }
  }
}

const opened: FormMessage = { _tag: "Opened" }
const shut: FormMessage = { _tag: "Closed" }
const typed = (text: string): FormMessage => ({ _tag: "Typed", text })
const copied: FormMessage = { _tag: "Copied" }
const pinged: FormMessage = { _tag: "Pinged" }
const notified: FormMessage = { _tag: "Notified" }

const idle: Form = { isOpen: false, isSaving: false, text: "" }

describe("dispatchViolations, of the candidates", () => {
  test("reports what update accepts and the view model does not hold", () => {
    expect(dispatchViolations(updateForm, { state: { ...idle, isOpen: true }, held: [], candidates: [opened, shut] }))
      .toEqual([{ _tag: "Missing", message: shut }])
  })

  test("ignores what update rejects, and what the view model holds, compared by value", () => {
    expect(dispatchViolations(updateForm, { state: idle, held: [{ _tag: "Opened" }], candidates: [opened, shut] }))
      .toEqual([])
    expect(dispatchViolations(updateForm, { state: idle, held: [typed("milk")], candidates: [typed("milk")] }))
      .toEqual([])
  })

  test("ignores what the view model withholds on purpose", () => {
    const withheld = (message: FormMessage, state: Form) => message._tag === "Typed" && state.isSaving
    expect(dispatchViolations(updateForm, {
      state: { ...idle, isSaving: true },
      held: [],
      candidates: [typed("milk")],
      withheld
    })).toEqual([])
    expect(dispatchViolations(updateForm, { state: idle, held: [], candidates: [typed("milk")], withheld }))
      .toEqual([{ _tag: "Missing", message: typed("milk") }])
  })

  test("asks withheld by the message and the state it checks in", () => {
    // Typing is withheld only while the text is empty, which the state after its step no longer has.
    const whileEmpty = (message: FormMessage, state: Form) => message._tag === "Typed" && state.text === ""
    const asked = { held: [], candidates: [typed("milk")], withheld: whileEmpty }
    expect(dispatchViolations(updateForm, { state: idle, ...asked })).toEqual([])
    expect(dispatchViolations(updateForm, { state: { ...idle, text: "tea" }, ...asked }))
      .toEqual([{ _tag: "Missing", message: typed("milk") }])
  })

  test("leaves out a candidate whose step does nothing: the same state by Equal, a copy included", () => {
    expect(dispatchViolations(updateForm, { state: idle, held: [], candidates: [typed(""), copied] })).toEqual([])
  })

  test("reports a candidate that starts a command or raises an event, though the state stays the same", () => {
    expect(dispatchViolations(updateForm, { state: idle, held: [], candidates: [pinged, notified] }))
      .toEqual([{ _tag: "Missing", message: pinged }, { _tag: "Missing", message: notified }])
  })

  test("reports both ways at once, what is sent first", () => {
    expect(dispatchViolations(updateForm, { state: idle, held: [shut], candidates: [opened] }))
      .toEqual([{ _tag: "Rejected", message: shut }, { _tag: "Missing", message: opened }])
  })
})

// A sheet of counts by id, which `update` stores where the state has a count, and a view model that shows rows by the
// state's own list, as a broken `makeViewModel` would: a row may be editable where the state has no count, or read-only
// where it has one.
type Sheet = Readonly<{
  counts: Readonly<Record<string, string>>
  rows: ReadonlyArray<Readonly<{ id: string; editable: boolean }>>
}>

type CountTyped = Readonly<{ _tag: "CountTyped"; id: string; value: string }>

const Sheet = program<{ state: Sheet; message: CountTyped }>()

const sheet = Sheet.make({
  init: { state: { counts: {}, rows: [] } },
  update: ({ id, value }) => (state) =>
    Object.hasOwn(state.counts, id) ? { state: { ...state, counts: { ...state.counts, [id]: value } } } : reject,
  makeViewModel: ({ counts, rows }) =>
    rows.map(({ id, editable }) => ({
      id,
      text: counts[id] ?? "",
      editable,
      typed: { _tag: "CountTyped", id } as const
    }))
})

type Row = ReturnType<typeof sheet.makeViewModel>[number]

// What is typed, filled with a text other than the one the row shows, so that its step does something.
const typedOver = ({ typed, text }: Row): MessageOf<typeof sheet> => ({ ...typed, value: `${text}0` })

describe("dispatchViolations, of what an element gives", () => {
  test("Rejected finds a field that update does not store, and Missing a field the view model shows as read-only", () => {
    const state: Sheet = {
      counts: { milk: "1", tea: "2" },
      rows: [{ id: "milk", editable: true }, { id: "eggs", editable: true }, { id: "tea", editable: false }]
    }
    const rows = sheet.makeViewModel(state)
    expect(dispatchViolations(sheet.update, {
      state,
      held: rows.filter(({ editable }) => editable).map(typedOver),
      candidates: rows.map(typedOver)
    })).toEqual([
      { _tag: "Rejected", message: { _tag: "CountTyped", id: "eggs", value: "0" } },
      { _tag: "Missing", message: { _tag: "CountTyped", id: "tea", value: "20" } }
    ])
  })
})

// A state shared by the tests of a program with children by id, as "Testing" writes them: the view model of the state
// is checked with `dispatchViolations`, and the step of a message by `Equal`, against a state made with `stateOf`. Not
// with `toEqual`: the check hashes the state, and Effect keeps the hash in the nodes of a `HashMap`, which `toEqual`
// reads.
describe("dispatchViolations, and the state it was given, then compared by value", () => {
  const counter = program<{ state: Readonly<{ count: number }>; message: "Clicked" }>().make({
    init: { state: { count: 0 } },
    update: () => ({ count }) => ({ state: { count: count + 1 } }),
    makeViewModel: ({ count }) => ({ count, click: "Clicked" as const })
  })
  const counters = program<{ state: Readonly<{ ids: ReadonlyArray<number> }> }>().withChildren({
    Counter: childById(counter, { ids: (state) => state.ids })
  }).make({
    init: { state: { ids: [] } },
    makeViewModel: ({ ids }, children) => ids.map((id) => ({ id, ...children.Counter(id) }))
  })
  const clicked = (id: number): MessageOf<typeof counters> => ({ _tag: "Counter", id, message: "Clicked" })
  const checked = (state: StateOf<typeof counters>) =>
    dispatchViolations(counters.update, {
      state,
      held: counters.makeViewModel(state).map(({ id }) => clicked(id)),
      repeatable: () => true
    })

  test("a step from a state that it has checked equals the state that stateOf makes", () => {
    const state = stateOf(counters, { ids: [1, 2] })
    const once = stateOf(counters, { ids: [1, 2] }, { Counter: [[1, { count: 1 }]] })
    expect(checked(state)).toEqual([])
    expect(Equal.equals(applyAll(counters.update, [clicked(1)], state).state, once)).toBe(true)
    expect(Equal.equals(state, once)).toBe(false)
  })
})
