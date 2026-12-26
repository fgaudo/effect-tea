import { expect, test } from "bun:test"
import * as Channel from "effect/Channel"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as fc from "fast-check"
import { childById, childWhen, program } from "./compose.ts"
import { type Program, startOf, type StateOf } from "./program.ts"
import { standalone } from "./standalone.ts"
import { reject, type Rejected, type Step, type Transition } from "./update.ts"

// The composition, checked against a model of it written apart, over random histories, at two levels, three and
// four.
// The parent has children by id and a child alone, and reads a value itself, as each child does. Each reaction of a
// script is one step of the parent's own code, and may do at once all that a step may: change what the children read,
// add, drop, start again or reorder children, run commands, raise events, and tell children. A child answers what it
// hears with events, and each makes its parent take the next reaction, so that steps nest. What the parent reads says
// which children are there too, so another value starts and drops some with no step of the parent's. Each of the
// parent's functions writes down what it read, of its children and of its own parent, and each child what it was told,
// so that the states show the order in which all of it happened. The model plays the same functions of the parent by
// the rules that the doc comment of `ParentMaker`'s `make`, and the guide, say of a parent and its children, with a list
// searched from its start, and every child settled at every step, where the library has its shortcuts. An order that
// they do not say is not compared: that of the commands and of the keys. The program is played as it stands alone, so
// that a history gives it values too.

type RowId = Readonly<{ row: number }>
/** What a program reads of its parent, from 0 to 3: an object made anew at each call. */
type Value = Readonly<{ value: number }>
/** What a child is told, by a step: it answers with that many events. */
type External = Readonly<{ _tag: "Poked"; raises: number }>
type Raised = Readonly<{ _tag: "Raised"; at: number }>

const raised = (count: number, from = 0): ReadonlyArray<Raised> =>
  Array.from({ length: count }, (_, at) => ({ _tag: "Raised", at: from + at }))

type LeafFlags = Readonly<{ gen: number }>
type Leaf = Readonly<{ gen: number; heard: ReadonlyArray<string> }>
type LeafMessage = Readonly<{ _tag: "Clicked"; raises: number }> | Readonly<{ _tag: "Refused" }>
type LeafCommand = "First" | "Click" | "Answer"
type LeafKey = Readonly<{ gen: number; odd: boolean; value: number }>

const hears = (leaf: Leaf, what: string): Leaf => ({ ...leaf, heard: [...leaf.heard, what] })

const leaf = program<{
  state: Leaf
  message: LeafMessage
  command: LeafCommand
  event: Raised
  external: External
  flags: LeafFlags
  output: unknown
  input: Value
  key: LeafKey
}>().make({
  init: ({ gen }) => ({ state: { gen, heard: [] }, commands: ["First"] }),
  update: (message, { value }) => (state) =>
    message._tag === "Refused"
      ? reject
      : message.raises === 0
      ? { state }
      : { state: hears(state, `click at ${value}`), commands: ["Click"], events: raised(message.raises) },
  external: ({ raises }, { value }) => (state) => ({
    state: hears(state, `poke at ${value}`),
    commands: ["Answer"],
    events: raised(raises)
  }),
  output: (state, { value }) => [state.heard.length, value],
  runCommand: () => Effect.succeedNone,
  subscriptions: ({ gen, heard }, { value }) =>
    heard.length % 3 === 0 ? [] : [{ gen, odd: heard.length % 3 === 1, value }],
  listen: () => Channel.never,
  makeViewModel: (state, { value }) => ({ state, value })
})

/** What a parent starts from: its first value, and the children of its first state, each with its own flags. */
type ParentFlags<Flags> = Readonly<{
  gen: number
  value: number
  rows: ReadonlyArray<readonly [RowId, Flags]>
  solo: Flags | undefined
  script: ReadonlyArray<Reaction<Flags>>
}>
type Own<Flags> = ParentFlags<Flags> & Readonly<{ seen: ReadonlyArray<unknown> }>
type Telling = Readonly<{ _tag: "Row"; id: RowId; message: External }> | Readonly<{ _tag: "Solo"; message: External }>
/** One step of the parent's own code. What it tells a child that is not there then is left out: it is a defect. */
type Reaction<Flags> = Readonly<{
  value: number | undefined
  dropped: RowId | undefined
  added: readonly [RowId, Flags] | undefined
  restarted: RowId | undefined
  reversed: boolean
  solo: Readonly<{ flags: Flags | undefined }> | undefined
  commands: ReadonlyArray<"Own">
  raises: number
  tells: ReadonlyArray<Telling>
}>
type OwnMessage<Flags> =
  | Readonly<{ _tag: "Reacted"; reaction: Reaction<Flags> }>
  | Readonly<{ _tag: "Scripted"; script: ReadonlyArray<Reaction<Flags>> }>
  | Readonly<{ _tag: "Told"; tells: ReadonlyArray<Telling> }>
  | Readonly<{ _tag: "Refused" }>
type OwnKey = Readonly<{ _tag: "Own"; read: ReadonlyArray<unknown> }>
type OwnStep<Flags> = Step<Own<Flags>, "Own", Raised, Telling>

type Outputs = Readonly<{
  Row: Readonly<{ output: (id: RowId) => unknown }>
  Solo: Readonly<{ output: () => Opt.Option<unknown> }>
}>
type ViewModels =
  & Outputs
  & Readonly<{
    Row: ((id: RowId) => unknown) & Readonly<{ instance: (id: RowId) => number }>
    Solo: (() => Opt.Option<unknown>) & Readonly<{ instance: () => Opt.Option<number> }>
  }>

const isRow = (id: RowId) => ([other]: readonly [RowId, unknown]) => Equal.equals(id, other)

const reacted = <Flags extends LeafFlags>(own: Own<Flags>, reaction: Reaction<Flags>): Own<Flags> => {
  const { added, dropped, restarted, reversed, solo, value } = reaction
  const left = dropped === undefined ? own.rows : own.rows.filter((row) => !isRow(dropped)(row))
  const more = added === undefined || left.some(isRow(added[0])) ? left : [...left, added]
  const rows = restarted === undefined
    ? more
    : more.map((row) => isRow(restarted)(row) ? [row[0], { ...row[1], gen: row[1].gen + 1 }] as const : row)
  return {
    ...own,
    value: value ?? own.value,
    rows: reversed ? [...rows].reverse() : rows,
    solo: solo === undefined ? own.solo : solo.flags
  }
}

// The rows but the one that has the number of the value read. The very same list while there is none.
const shown = <Flags>(own: Own<Flags>, { value }: Value) =>
  value === 0 ? own.rows : own.rows.filter(([{ row }]) => row !== value)
const soloOf = <Flags>(own: Own<Flags>, { value }: Value) => value === 3 ? Opt.none() : Opt.fromUndefinedOr(own.solo)

const telling = <Flags>(own: Own<Flags>, tells: ReadonlyArray<Telling>, read: Value) =>
  tells.filter((tell) => tell._tag === "Row" ? shown(own, read).some(isRow(tell.id)) : Opt.isSome(soloOf(own, read)))

const stepOf = <Flags extends LeafFlags>(own: Own<Flags>, reaction: Reaction<Flags>, read: Value): OwnStep<Flags> => {
  const state = reacted(own, reaction)
  // Numbered by the step too, so that the events of two steps taken in one message are told apart.
  const events = raised(reaction.raises, own.seen.length * 10)
  return { state, commands: reaction.commands, events, tell: telling(state, reaction.tells, read) }
}

/** The next reaction of the script, with what the function that takes it saw: none leaves the very same state. */
const scripted = <Flags extends LeafFlags>(own: Own<Flags>, saw: unknown, read: Value): OwnStep<Flags> => {
  const [reaction, ...script] = own.script
  return reaction === undefined ? { state: own } : stepOf({ ...own, script, seen: [...own.seen, saw] }, reaction, read)
}

const outputsOf = <Flags>(own: Own<Flags>, children: Outputs, read: Value): ReadonlyArray<unknown> => [
  read.value,
  ...shown(own, read).map(([id]) => children.Row.output(id)),
  children.Solo.output()
]

const valueOf = <Flags>(own: Own<Flags>, read: Value) => (own.value + read.value) % 4

/** What the declarations of the children say, for `withChildren` and for the model. */
const declared = <Flags extends LeafFlags>() => ({
  Row: {
    flags: (own: Own<Flags>, read: Value) => shown(own, read),
    listening: (own: Own<Flags>, read: Value) =>
      own.rows.flatMap(([id]) => id.row === valueOf(own, read) + 1 ? [] : [id]),
    // As a program's own may, it reads what the state holds only where a child is there: it is asked nowhere else.
    input: (own: Own<Flags>, read: Value): Value => {
      if (shown(own, read).length === 0) throw new Error("the input of Row asked where no row is there")
      return { value: valueOf(own, read) }
    }
  },
  Solo: {
    flags: (own: Own<Flags>, read: Value) => soloOf(own, read),
    // A part of the flags alone, so that other flags often leave the child as it is, and of what the parent reads.
    key: (own: Own<Flags>, read: Value) => {
      if (own.solo === undefined || read.value === 3) throw new Error("the key of Solo asked where it is not there")
      return (own.solo.gen + (read.value === 2 ? 1 : 0)) % 2
    },
    // Two values alone, so that a step often changes what the rows read, and not what this child does.
    input: (own: Own<Flags>, read: Value): Value => {
      if (Opt.isNone(soloOf(own, read))) throw new Error("the input of Solo asked where it is not there")
      return { value: valueOf(own, read) >= 2 ? 2 : 0 }
    },
    listening: (own: Own<Flags>, read: Value) => valueOf(own, read) !== 1
  }
})

/** What a parent gives `make`, but for its children: the same functions, for the program and for the model. */
const pieces = <Flags extends LeafFlags>() => ({
  init: (flags: ParentFlags<Flags>): Step<Own<Flags>, "Own"> => ({ state: { ...flags, seen: [] }, commands: ["Own"] }),
  update:
    (message: OwnMessage<Flags>, children: Outputs, read: Value) =>
    (own: Own<Flags>): Transition<Own<Flags>, "Own", Raised, Telling> => {
      switch (message._tag) {
        case "Reacted":
          return stepOf({ ...own, seen: [...own.seen, outputsOf(own, children, read)] }, message.reaction, read)
        case "Scripted":
          return { state: { ...own, script: [...own.script, ...message.script] } }
        case "Told":
          return { state: own, tell: telling(own, message.tells, read) }
        case "Refused":
          return reject
      }
    },
  external: ({ raises }: External, children: Outputs, read: Value) => (own: Own<Flags>): OwnStep<Flags> => {
    const step = scripted(own, outputsOf(own, children, read), read)
    const { events = [], state } = step
    return { ...step, events: [...events, ...raised(raises, state.seen.length * 10 + events.length)] }
  },
  onEvent: {
    Row: (id: RowId, event: Raised, children: Outputs, read: Value) => (own: Own<Flags>) =>
      scripted(own, [id, event, outputsOf(own, children, read)], read),
    Solo: (event: Raised, children: Outputs, read: Value) => (own: Own<Flags>) =>
      scripted(own, [event, outputsOf(own, children, read)], read)
  },
  output: (own: Own<Flags>, children: Outputs, read: Value): unknown => [own.value, outputsOf(own, children, read)],
  runCommand: () => Effect.succeedNone,
  subscriptions: (own: Own<Flags>, children: Outputs, read: Value): ReadonlyArray<OwnKey> => [
    { _tag: "Own", read: outputsOf(own, children, read) }
  ],
  listen: () => Channel.never,
  makeViewModel: (own: Own<Flags>, children: ViewModels, read: Value): unknown => ({
    own,
    read,
    rows: shown(own, read).map(([id]) => [children.Row(id), children.Row.instance(id)]),
    solo: [children.Solo(), children.Solo.instance()]
  })
})

type ParentTypes<Flags> = {
  state: Own<Flags>
  message: OwnMessage<Flags>
  command: "Own"
  event: Raised
  external: External
  flags: ParentFlags<Flags>
  output: unknown
  input: Value
  key: OwnKey
}

const ofLeaves = declared<LeafFlags>()
const parent = program<ParentTypes<LeafFlags>>()
  .withChildren({
    // The list made anew at each call, as from rows that hold more than their flags. That of `grandparent` is the same
    // one while the own state keeps it.
    Row: childById(leaf, {
      ...ofLeaves.Row,
      flags: (own, read) => shown(own, read).map(([id, flags]) => [id, flags] as const)
    }),
    Solo: childWhen(leaf, ofLeaves.Solo)
  })
  .make(pieces<LeafFlags>())

const ofParents = declared<ParentFlags<LeafFlags>>()
const grandparent = program<ParentTypes<ParentFlags<LeafFlags>>>()
  .withChildren({ Row: childById(parent, ofParents.Row), Solo: childWhen(parent, ofParents.Solo) })
  .make(pieces<ParentFlags<LeafFlags>>())

const ofGrandparents = declared<ParentFlags<ParentFlags<LeafFlags>>>()
const ancestor = program<ParentTypes<ParentFlags<ParentFlags<LeafFlags>>>>()
  .withChildren({ Row: childById(grandparent, ofGrandparents.Row), Solo: childWhen(grandparent, ofGrandparents.Solo) })
  .make(pieces<ParentFlags<ParentFlags<LeafFlags>>>())

type Played<State> = Readonly<{ state: State; commands: ReadonlyArray<unknown>; events: ReadonlyArray<Raised> }>

/** Where a play writes down what it reached. */
type Reached = Set<string>

/** The model of a program: its functions, each with all that its children did, under the value that it reads. */
type Modelled<Flags, Message, State> = Readonly<{
  start: (flags: Flags, read: Value, reached: Reached) => Played<State>
  update: (message: Message, read: Value, reached: Reached) => (state: State) => Played<State> | Rejected
  external: (message: External, read: Value, reached: Reached) => (state: State) => Played<State>
  /** What another value does by itself, which any value may be: every child is settled, whatever it read before. */
  settle: (read: Value, reached: Reached) => (state: State) => Played<State>
  output: (state: State, read: Value) => unknown
  keys: (state: State, read: Value) => ReadonlyArray<unknown>
  viewModel: (state: State, read: Value) => unknown
}>

const whole = <State>({ commands = [], events = [], state }: Step<State, unknown, Raised>): Played<State> => ({
  state,
  commands,
  events
})

const leafModel: Modelled<LeafFlags, LeafMessage, Leaf> = {
  start: (flags) => whole(startOf(leaf.init, flags)),
  update: (message, read) => (state) => {
    const step = leaf.update(message, read)(state)
    return step === reject ? reject : whole(step as Step<Leaf, LeafCommand, Raised>)
  },
  external: (message, read) => (state) => whole(leaf.external(message, read)(state)),
  settle: () => (state) => whole({ state }),
  output: leaf.output,
  keys: leaf.subscriptions,
  viewModel: leaf.makeViewModel
}

type Name = "Row" | "Solo"
/** A child that is there: its place, the number of its start, its key and its state. */
type Slot<State> = Readonly<{
  name: Name
  id: RowId | undefined
  instance: number
  // Of the child alone: an id says who a row is.
  key: number | undefined
  state: State
}>
type ParentState<Flags, State> = Readonly<{
  own: Own<Flags>
  starts: number
  slots: ReadonlyArray<Slot<State>>
}>
type ParentMessage<Flags, Message> =
  | OwnMessage<Flags>
  | Readonly<{ _tag: "Row"; id: RowId; message: Message; instance?: number }>
  | Readonly<{ _tag: "Solo"; message: Message; instance?: number }>

const parentModel = <Flags extends LeafFlags, Message, State>(
  child: Modelled<Flags, Message, State>
): Modelled<ParentFlags<Flags>, ParentMessage<Flags, Message>, ParentState<Flags, State>> => {
  type Kept = Slot<State>
  type Whole = ParentState<Flags, State>
  const functions = pieces<Flags>()
  const { Row, Solo } = declared<Flags>()
  const givenTo = (name: Name, own: Own<Flags>, read: Value) => (name === "Row" ? Row : Solo).input(own, read)
  const listedBy = (
    own: Own<Flags>,
    read: Value
  ): ReadonlyArray<Pick<Kept, "name" | "id" | "key"> & Readonly<{ flags: Flags }>> => [
    ...Row.flags(own, read).map(([id, flags]) => ({ name: "Row", id, key: undefined, flags }) as const),
    ...Opt.toArray(Solo.flags(own, read)).map((flags) =>
      ({ name: "Solo", id: undefined, key: Solo.key(own, read), flags }) as const
    )
  ]
  const find = (slots: ReadonlyArray<Kept>, name: Name, id: RowId | undefined) =>
    slots.find((slot) => slot.name === name && Equal.equals(slot.id, id))
  const lift = ({ id, instance, name }: Kept, what: object) => ({
    _tag: name,
    ...(id === undefined ? {} : { id }),
    instance,
    ...what
  })
  const readBy = (slots: ReadonlyArray<Kept>, read: (slot: Kept) => unknown) => ({
    Row: (id: RowId) => {
      const slot = find(slots, "Row", id)
      if (slot === undefined) throw new Error(`no row ${id.row}`)
      return read(slot)
    },
    Solo: () => Opt.map(Opt.fromUndefinedOr(find(slots, "Solo", undefined)), read)
  })
  const childrenOf = ({ own, slots }: Pick<Whole, "own" | "slots">, read: Value): ViewModels => {
    const viewModels = readBy(slots, (slot) => child.viewModel(slot.state, givenTo(slot.name, own, read)))
    const outputs = readBy(slots, (slot) => child.output(slot.state, givenTo(slot.name, own, read)))
    const instances = readBy(slots, (slot) => slot.instance) as { Row: () => number; Solo: () => Opt.Option<number> }
    return {
      Row: Object.assign(viewModels.Row, { output: outputs.Row, instance: instances.Row }),
      Solo: Object.assign(viewModels.Solo, { output: outputs.Solo, instance: instances.Solo })
    }
  }
  // What one message does, from the whole state that it finds: `take` is a step of the parent's own code, to its end,
  // and `answer` one of the child of an instance.
  const playing = (began: Whole, read: Value, reached: Reached) => {
    let { own, slots, starts } = began
    const commands: Array<unknown> = []
    const events: Array<Raised> = []
    const at = (instance: number) => slots.find((slot) => slot.instance === instance)
    const answer = (slot: Kept, step: Played<State>) => {
      slots = slots.map((other) => other.instance === slot.instance ? { ...slot, state: step.state } : other)
      for (const command of step.commands) commands.push(lift(slot, { command }))
      for (const event of step.events) {
        const { onEvent } = functions
        const children = childrenOf({ own, slots }, read)
        take(
          (slot.id === undefined ? onEvent.Solo(event, children, read) : onEvent.Row(slot.id, event, children, read))(
            own
          ),
          "onEvent"
        )
      }
    }
    // The children are those that the own state lists under the value read, each settled under the value that it reads.
    const reconcile = (by: string) => {
      const before = slots
      slots = listedBy(own, read).map(({ flags, id, key, name }) => {
        const given = givenTo(name, own, read)
        const found = find(before, name, id)
        if (found !== undefined && found.key === key) {
          const { commands: more, state } = child.settle(given, reached)(found.state)
          if (more.length > 0) reached.add(`a child of a child started by ${by}`)
          for (const command of more) commands.push(lift(found, { command }))
          return { ...found, state }
        }
        reached.add(`a child started ${found === undefined ? "" : "again "}by ${by}`)
        const { commands: first, state } = child.start(flags, given, reached)
        starts += 1
        const slot: Kept = { name, id, instance: starts, key, state }
        for (const command of first) commands.push(lift(slot, { command }))
        return slot
      })
      if (before.some(({ id, name }) => find(slots, name, id) === undefined)) reached.add(`a child dropped by ${by}`)
    }
    const take = (step: OwnStep<Flags>, by: "init" | "update" | "external" | "onEvent") => {
      if (own !== step.state) reached.add(`state of ${by}`)
      own = step.state
      for (const part of ["commands", "events", "tell"] as const) {
        if ((step[part] ?? []).length > 0) reached.add(`${part} of ${by}`)
      }
      commands.push(...(step.commands ?? []))
      events.push(...(step.events ?? []))
      reconcile(by)
      // What the step lists is for the children that are there now, whatever the answers to it do.
      const listed = (step.tell ?? []).map((tell) => {
        const slot = find(slots, tell._tag, tell._tag === "Row" ? tell.id : undefined)
        if (slot === undefined) throw new Error("a step of the test tells a child that is not there")
        return { ...slot, message: tell.message }
      })
      for (const { id, instance, message, name } of listed) {
        const told = at(instance)
        if (told === undefined) {
          reached.add(
            `a child to tell that an answer ${find(slots, name, id) === undefined ? "dropped" : "started again"}`
          )
          continue
        }
        answer(told, child.external(message, givenTo(name, own, read), reached)(told.state))
      }
    }
    const end = (): Played<Whole> => ({ state: { own, starts, slots }, commands, events })
    return { answer, take, reconcile, end }
  }
  return {
    start: (flags, read, reached) => {
      const step = functions.init(flags)
      const { end, take } = playing({ own: step.state, starts: 0, slots: [] }, read, reached)
      take(step, "init")
      return end()
    },
    update: (message, read, reached) => (state) => {
      const { answer, end, take } = playing(state, read, reached)
      if (message._tag !== "Row" && message._tag !== "Solo") {
        const step = functions.update(message, childrenOf(state, read), read)(state.own)
        if (step === reject) return reject
        take(step as OwnStep<Flags>, "update")
        return end()
      }
      const slot = find(state.slots, message._tag, message._tag === "Row" ? message.id : undefined)
      const there = message.instance === undefined || message.instance === slot?.instance
      reached.add(
        slot === undefined
          ? "a message for a child that is not there"
          : message.instance === undefined
          ? "a message that names no instance"
          : there
          ? "a message for the instance there"
          : "a message for another instance"
      )
      if (slot === undefined || !there) return reject
      const step = child.update(message.message, givenTo(slot.name, state.own, read), reached)(slot.state)
      if (step === reject) return reject
      answer(slot, step as Played<State>)
      return end()
    },
    external: (message, read, reached) => (state) => {
      const { end, take } = playing(state, read, reached)
      take(functions.external(message, childrenOf(state, read), read)(state.own), "external")
      return end()
    },
    settle: (read, reached) => (state) => {
      const { end, reconcile } = playing(state, read, reached)
      reconcile("a value")
      return end()
    },
    output: (state, read) => functions.output(state.own, childrenOf(state, read), read),
    keys: (state, read) => [
      ...functions.subscriptions(state.own, childrenOf(state, read), read),
      ...state.slots
        .filter(({ id }) =>
          id === undefined
            ? Solo.listening(state.own, read)
            : Row.listening(state.own, read).some((other) => Equal.equals(id, other))
        )
        .flatMap((slot) =>
          child.keys(slot.state, givenTo(slot.name, state.own, read)).map((key) => lift(slot, { key }))
        )
    ],
    viewModel: (state, read) => functions.makeViewModel(state.own, childrenOf(state, read), read)
  }
}

const id = fc.integer({ min: 1, max: 4 }).map((row): RowId => ({ row }))
const maybe = <A>(value: fc.Arbitrary<A>, freq = 2) => fc.option(value, { nil: undefined, freq })
const poke = fc.integer({ min: 0, max: 2 }).map((raises): External => ({ _tag: "Poked", raises }))
const tells = fc.array(
  fc.oneof(
    { weight: 2, arbitrary: fc.tuple(id, poke).map(([id, message]): Telling => ({ _tag: "Row", id, message })) },
    { weight: 1, arbitrary: poke.map((message): Telling => ({ _tag: "Solo", message })) }
  ),
  { maxLength: 3 }
)
const reactionOf = <Flags>(flags: fc.Arbitrary<Flags>, raises: number): fc.Arbitrary<Reaction<Flags>> =>
  fc.record({
    value: maybe(fc.integer({ min: 0, max: 3 }), 3),
    dropped: maybe(id, 3),
    added: maybe(fc.tuple(id, flags), 3),
    restarted: maybe(id, 3),
    reversed: fc.integer({ min: 0, max: 3 }).map((at) => at === 0),
    solo: maybe(fc.record({ flags: maybe(flags, 3) }, { noNullPrototype: true }), 3),
    commands: fc.constantFrom<ReadonlyArray<"Own">>([], [], ["Own"]),
    raises: fc.integer({ min: 0, max: raises }),
    tells
  }, { noNullPrototype: true })
const leafFlags: fc.Arbitrary<LeafFlags> = fc.integer({ min: 0, max: 5 }).map((gen) => ({ gen }))
const parentFlags = <Flags>(flags: fc.Arbitrary<Flags>): fc.Arbitrary<ParentFlags<Flags>> =>
  fc.record({
    gen: fc.integer({ min: 0, max: 2 }),
    value: fc.integer({ min: 0, max: 3 }),
    rows: fc.uniqueArray(fc.tuple(id, flags), { minLength: 1, maxLength: 4, selector: ([{ row }]) => row }),
    solo: maybe(flags),
    script: fc.array(reactionOf(flags, 2), { maxLength: 4 })
  }, { noNullPrototype: true })
const leafMessage: fc.Arbitrary<LeafMessage> = fc.integer({ min: -1, max: 3 }).map((raises) =>
  raises === -1 ? { _tag: "Refused" } : { _tag: "Clicked", raises }
)
const parentMessage = <Flags, Message>(
  flags: fc.Arbitrary<Flags>,
  message: fc.Arbitrary<Message>
): fc.Arbitrary<ParentMessage<Flags, Message>> => {
  const reaction = reactionOf(flags, 2)
  const instance = fc.oneof(
    fc.constant({}),
    fc.integer({ min: 1, max: 6 }).map((instance): { instance?: number } => ({ instance }))
  )
  return fc.oneof(
    { weight: 3, arbitrary: reaction.map((reaction) => ({ _tag: "Reacted", reaction }) as const) },
    {
      weight: 2,
      arbitrary: fc.array(reaction, { maxLength: 5 }).map((script) => ({ _tag: "Scripted", script }) as const)
    },
    { weight: 1, arbitrary: tells.map((tells) => ({ _tag: "Told", tells }) as const) },
    { weight: 1, arbitrary: fc.constant({ _tag: "Refused" } as const) },
    {
      weight: 2,
      arbitrary: fc.tuple(id, message, instance).map(([id, message, named]) =>
        ({ _tag: "Row", id, message, ...named }) as const
      )
    },
    {
      weight: 2,
      arbitrary: fc.tuple(message, instance).map(([message, named]) => ({ _tag: "Solo", message, ...named }) as const)
    }
  )
}

/** What a message came to, as it is compared: `Rejected`, or a step. */
type Outcome =
  | "Rejected"
  | Readonly<{
    viewModel: unknown
    output: unknown
    keys: ReadonlyArray<unknown>
    commands: ReadonlyArray<unknown>
    events: ReadonlyArray<unknown>
  }>

/** Lists that hold the same things, in any order, are the same. */
const unordered = (list: ReadonlyArray<unknown>) =>
  list.map((item) => [JSON.stringify(item), item] as const).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([, item]) => item)

type Reader<State> = Readonly<{
  viewModel: (state: State) => unknown
  output: (state: State) => unknown
  keys: (state: State) => ReadonlyArray<unknown>
}>
const outcomeOf = <State>(
  reader: Reader<State>,
  step: Step<State, unknown, unknown> | Rejected
): Readonly<{ outcome: Outcome; state?: State }> => {
  if (step === reject) return { outcome: "Rejected" }
  const { commands = [], events = [], state } = step as Step<State, unknown, unknown>
  return {
    state,
    outcome: {
      viewModel: reader.viewModel(state),
      output: reader.output(state),
      keys: unordered(reader.keys(state)),
      commands: unordered(commands),
      events
    }
  }
}

/** What a history gives a program that stands alone: another value, something told, or a message. */
type Sent<Message> =
  | Readonly<{ _tag: "InputChanged"; input: Value }>
  // Started again elsewhere, from the state that it is in, under another value.
  | Readonly<{ _tag: "Restarted"; input: Value }>
  | External
  | Readonly<{ _tag: "Sent"; message: Message }>

/** Plays a history on a program that stands alone and on its model, and compares what each message comes to. */
const agree = <Flags, Message, State, Command, Key, Kept>(
  composed: Program<{
    state: State
    viewModel: unknown
    message: Message
    command: Command
    event: Raised
    external: Exclude<Sent<unknown>, { _tag: "Sent" | "Restarted" }>
    flags: Readonly<{ input: Value; flags: Flags }>
    output: unknown
    key: Key
  }>,
  restart: (state: State, input: Value) => Step<State, unknown, never>,
  modelled: Modelled<Flags, Message, Kept>,
  { first, flags }: Readonly<{ first: Value; flags: Flags }>,
  history: ReadonlyArray<Sent<Message>>,
  reached: Reached = new Set()
) => {
  const reader: Reader<State> = {
    viewModel: composed.makeViewModel,
    output: composed.output,
    keys: composed.subscriptions
  }
  let read = first
  const compare = (act: () => Step<State, unknown, unknown> | Rejected, expected: Played<Kept> | Rejected) => {
    const actual = outcomeOf(reader, act())
    // Pure: called again, as a tool or a test may, it gives the same.
    expect(Equal.equals(outcomeOf(reader, act()).outcome, actual.outcome)).toBe(true)
    const { outcome, state: kept } = outcomeOf<Kept>({
      viewModel: (state) => modelled.viewModel(state, read),
      output: (state) => modelled.output(state, read),
      keys: (state) => modelled.keys(state, read)
    }, expected)
    if (!Equal.equals(outcome, actual.outcome)) {
      expect(actual.outcome).toEqual(outcome)
      throw new Error("the program and its model disagree")
    }
    reached.add(typeof outcome === "string" ? outcome : "a step")
    return { state: actual.state, kept }
  }
  let { kept, state } = compare(
    () => startOf(composed.init, { input: first, flags }),
    modelled.start(flags, first, reached)
  ) as Readonly<{ state: State; kept: Kept }>
  for (const sent of history) {
    const [before, was] = [state, kept]
    if (sent._tag === "InputChanged" || sent._tag === "Restarted") read = sent.input
    const next = compare(
      () =>
        sent._tag === "Sent"
          ? composed.update(sent.message)(before)
          : sent._tag === "Restarted"
          ? restart(before, sent.input)
          : composed.external(sent)(before),
      sent._tag === "Sent"
        ? modelled.update(sent.message, read, reached)(was)
        : sent._tag === "Poked"
        ? modelled.external(sent, read, reached)(was)
        : modelled.settle(read, reached)(was)
    )
    if (next.state === undefined || next.kept === undefined) continue
    kept = next.kept
    state = next.state
  }
}

const value = fc.integer({ min: 0, max: 3 }).map((value): Value => ({ value }))
const historyOf = <Flags, Message>(flags: fc.Arbitrary<Flags>, message: fc.Arbitrary<Message>) =>
  fc.tuple(
    fc.record({ first: value, flags }, { noNullPrototype: true }),
    fc.array(
      fc.oneof(
        { weight: 2, arbitrary: value.map((input): Sent<Message> => ({ _tag: "InputChanged", input })) },
        { weight: 1, arbitrary: value.map((input): Sent<Message> => ({ _tag: "Restarted", input })) },
        { weight: 1, arbitrary: poke },
        { weight: 9, arbitrary: message.map((message): Sent<Message> => ({ _tag: "Sent", message })) }
      ),
      { maxLength: 14 }
    )
  )
const ofParent = historyOf(parentFlags(leafFlags), parentMessage(leafFlags, leafMessage))
const ofGrandparent = historyOf(
  parentFlags(parentFlags(leafFlags)),
  parentMessage(parentFlags(leafFlags), parentMessage(leafFlags, leafMessage))
)
const parentModelled = parentModel(leafModel)
const grandparentModelled = parentModel(parentModelled)
const parentAlone = standalone(parent)
const grandparentAlone = standalone(grandparent)
const parentAgain = ({ state }: StateOf<typeof parentAlone>, input: Value) =>
  standalone({ ...parent, init: { state } }).init({ input })
const grandparentAgain = ({ state }: StateOf<typeof grandparentAlone>, input: Value) =>
  standalone({ ...grandparent, init: { state } }).init({ input })

const ofAncestor = historyOf(
  parentFlags(parentFlags(parentFlags(leafFlags))),
  parentMessage(
    parentFlags(parentFlags(leafFlags)),
    parentMessage(parentFlags(leafFlags), parentMessage(leafFlags, leafMessage))
  )
)
const ancestorModelled = parentModel(grandparentModelled)
const ancestorAlone = standalone(ancestor)
const ancestorAgain = ({ state }: StateOf<typeof ancestorAlone>, input: Value) =>
  standalone({ ...ancestor, init: { state } }).init({ input })

// Each runs in one call, and shrinks a failure in it: the memory guard ends one that never does.
test("a parent of children does what its model does, over random histories", async () => {
  await fc.assert(
    fc.property(ofParent, ([flags, messages]) => agree(parentAlone, parentAgain, parentModelled, flags, messages)),
    { numRuns: 300 }
  )
}, Infinity)

test("a parent of parents does what its model does, over random histories", async () => {
  await fc.assert(
    fc.property(
      ofGrandparent,
      ([flags, messages]) => agree(grandparentAlone, grandparentAgain, grandparentModelled, flags, messages)
    ),
    { numRuns: 300 }
  )
}, Infinity)

// Here alone does what is asked of a parent that a step starts, under a value that it never had, show: the declarations
// of its own children throw where no child is there, and `Row`'s listing never does.
test("and at four levels", async () => {
  await fc.assert(
    fc.property(
      ofAncestor,
      ([flags, messages]) => agree(ancestorAlone, ancestorAgain, ancestorModelled, flags, messages)
    ),
    { numRuns: 300 }
  )
}, Infinity)

test(
  "the histories reach each part of a step from each place that makes one, and each case that the model tells apart",
  async () => {
    const reached = new Set<string>()
    await fc.assert(
      fc.property(
        ofParent,
        ([flags, messages]) => agree(parentAlone, parentAgain, parentModelled, flags, messages, reached)
      ),
      { numRuns: 2000 }
    )
    // Its rarest part comes in one history of 14: 100 would miss it in one run of some 2000.
    await fc.assert(
      fc.property(
        ofGrandparent,
        ([flags, messages]) => agree(grandparentAlone, grandparentAgain, grandparentModelled, flags, messages, reached)
      ),
      { numRuns: 300 }
    )
    const expected = [
      "commands of init",
      ...["update", "external", "onEvent"].flatMap((place) =>
        ["state", "commands", "events", "tell"].map((part) => `${part} of ${place}`)
      ),
      ...["init", "update", "external", "onEvent", "a value"].map((by) => `a child started by ${by}`),
      ...["update", "external", "onEvent", "a value"].flatMap((by) => [
        `a child dropped by ${by}`,
        `a child started again by ${by}`,
        `a child of a child started by ${by}`
      ]),
      "a child to tell that an answer dropped",
      "a child to tell that an answer started again",
      "a message for a child that is not there",
      "a message that names no instance",
      "a message for the instance there",
      "a message for another instance",
      "a step",
      "Rejected"
    ]
    expect(expected.filter((what) => !reached.has(what))).toEqual([])
  },
  Infinity
)
