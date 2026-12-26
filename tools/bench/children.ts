// What a parent's own step costs children by id, by the form of the `flags` that lists them: the same list for the
// same rows, kept in the state; a list made anew at each call, as the guide's "Composition" shows it; and one whose
// flags are made anew too, as `examples/school/course.ts` has. Two steps are measured: one that tells every row,
// each answering with an event that changes the parent's own state, so that the parent takes a step for each row;
// and a message of one row, whose event changes the own state once. Run by hand; not part of `bun run test`.
//
//   bun tools/bench/children.ts [--rows 1000] [--rounds 5]
//   node tools/bench/children.ts …     the same, on V8
//   bun tools/bench/children.ts --help     the same, as the command describes itself
import * as Arr from "effect/Array"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import { childById, type MessageOf, program, reject, type StateOf } from "../../src/index.ts"
import { stateOf } from "../../src/testing/index.ts"
import { main } from "../cli.ts"

type Flags = Readonly<{ label: string }>

type RowEvent = Readonly<{ _tag: "Stopped" }>

const row = program<{
  state: Flags
  message: Readonly<{ _tag: "StopClicked" }>
  external: Readonly<{ _tag: "Halted" }>
  event: RowEvent
  flags: Flags
}>().make({
  init: (flags) => ({ state: flags }),
  update: () => (state) => ({ state, events: [{ _tag: "Stopped" }] }),
  external: () => (state) => ({ state, events: [{ _tag: "Stopped" }] }),
  makeViewModel: (state) => state.label
})

type Listed = Readonly<{ id: number; label: string; flags: Flags }>

type Own = Readonly<{
  rows: ReadonlyArray<Listed>
  // What `flags` gives of `rows`, kept beside them.
  listing: ReadonlyArray<readonly [number, Flags]>
  stopped: number
}>

type OwnMessage = Readonly<{ _tag: "HaltAllClicked" }>

const { withChildren } = program<{ state: Own; message: OwnMessage }>()

const listOf = (flags: (state: Own) => Iterable<readonly [number, Flags]>) =>
  withChildren({ Row: childById(row, { flags }) }).make({
    init: { state: { rows: [], listing: [], stopped: 0 } },
    update: () => (state) => ({
      state,
      tell: state.rows.map(({ id }) => ({ _tag: "Row", id, message: { _tag: "Halted" } }))
    }),
    onEvent: { Row: () => (state) => ({ state: { ...state, stopped: state.stopped + 1 } }) },
    makeViewModel: (state) => state.stopped
  })

const forms = [
  { name: "the same list, kept in the state", list: listOf((state) => state.listing) },
  {
    name: "a list made anew at each call",
    list: listOf((state) => state.rows.map((each) => [each.id, each.flags] as const))
  },
  {
    name: "a list and its flags made anew",
    list: listOf((state) => state.rows.map((each) => [each.id, { label: each.label }] as const))
  }
]

type List = (typeof forms)[number]["list"]

const ownOf = (rows: number): Own => {
  const all = Arr.makeBy(rows, (id): Listed => ({ id, label: `row ${id}`, flags: { label: `row ${id}` } }))
  return { rows: all, listing: all.map((each) => [each.id, each.flags] as const), stopped: 0 }
}

const stopped = (list: List, state: StateOf<List>, message: MessageOf<List>): number => {
  const step = list.update(message)(state)
  if (step === reject) throw new Error("the list rejected a message")
  return list.makeViewModel(step.state)
}

// Milliseconds for one step that tells every row.
const all = (list: List, state: StateOf<List>, rows: number) => {
  const start = performance.now()
  if (stopped(list, state, { _tag: "HaltAllClicked" }) !== rows) throw new Error("a row did not answer")
  return performance.now() - start
}

const messages = 200

// Microseconds for a message of one row, over rows spread across the list.
const one = (list: List, state: StateOf<List>, rows: number) => {
  const start = performance.now()
  for (let i = 0; i < messages; i++) {
    const id = Math.floor((i * rows) / messages)
    if (stopped(list, state, { _tag: "Row", id, message: { _tag: "StopClicked" } }) !== 1) {
      throw new Error("a row did not answer")
    }
  }
  return ((performance.now() - start) * 1000) / messages
}

const median = (rounds: number, measure: () => number) => {
  measure()
  const timings = Arr.sort(Arr.makeBy(rounds, measure), Num.Order)
  return timings[Math.floor(rounds / 2)] ?? Number.NaN
}

const count = (name: string, description: string, fallback: number) =>
  Flag.Int(name).pipe(
    Flag.withDescription(description),
    Flag.withDefault(fallback),
    Flag.filter((value) => value >= 1, () => "a whole number of at least 1")
  )

const command = Command.make(
  "children",
  {
    rows: count("rows", "How many rows the list has: each measure is taken at this number and at twice it", 1000),
    rounds: count("rounds", "How many rounds each measure takes, after one that is not counted", 5)
  },
  Effect.fnUntraced(function*({ rounds, rows }) {
    const runtime = typeof Bun === "undefined" ? `Node ${process.version}` : `Bun ${Bun.version}`
    yield* Console.log(`${runtime}, median of ${rounds} rounds\n`)
    yield* Console.log("| `flags` gives | rows | a step that tells every row | a message of one row |")
    yield* Console.log("| --- | --- | --- | --- |")
    for (const { list, name } of forms) {
      for (const size of [rows, rows * 2]) {
        const state = stateOf(list, ownOf(size))
        const whole = median(rounds, () => all(list, state, size))
        const single = median(rounds, () => one(list, state, size))
        yield* Console.log(`| ${name} | ${size} | ${whole.toFixed(1)} ms | ${single.toFixed(1)} µs |`)
      }
    }
  })
)

main(command)
