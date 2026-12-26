import { expect, test } from "bun:test"
import * as Channel from "effect/Channel"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as fc from "fast-check"
import { childById, childWhen, program } from "./compose.ts"
import { CompositionDefect } from "./defect.ts"
import { type Program, startOf } from "./program.ts"
import { reject, type Rejected, type Step, type Transition } from "./update.ts"

// The composition, checked against a model of it written apart, over random histories, at two levels and at three.
// The parent has children by id and a child alone, told a value by their declaration. Each reaction of a script is one
// step of the parent's own code, and may do at once all that a step may: change the value, add, drop, start again or
// reorder children, run commands, raise events, and tell children. A child answers what it hears with events, and each
// makes its parent take the next reaction, so that steps nest. Each of the parent's functions writes down what it read
// of its children, and each child what it was told, so that the states show the order in which all of it happened.
// The model plays the same functions of the parent by the rules that the doc comment of `ParentMaker`'s `make`, and the
// guide, say of a parent and its children, with a list searched from its start where the library has its shortcuts. An
// order that they do not say is not compared: that of the commands and of the keys, and see `Reading`.

type RowId = Readonly<{ row: number }>
/** What a child is told: the value, by its declaration, or a poke, by a step, answered with that many events. */
type External = Readonly<{ _tag: "Valued"; value: number }> | Readonly<{ _tag: "Poked"; raises: number }>
type Raised = Readonly<{ _tag: "Raised"; at: number }>

const raised = (count: number, from = 0): ReadonlyArray<Raised> =>
  Array.from({ length: count }, (_, at) => ({ _tag: "Raised", at: from + at }))

type LeafFlags = Readonly<{ gen: number }>
type Leaf = Readonly<{ gen: number; heard: ReadonlyArray<string> }>
type LeafMessage = Readonly<{ _tag: "Clicked"; raises: number }> | Readonly<{ _tag: "Refused" }>
type LeafCommand = "First" | "Click" | "Answer"
type LeafKey = Readonly<{ gen: number; odd: boolean }>

const hears = (leaf: Leaf, what: string): Leaf => ({ ...leaf, heard: [...leaf.heard, what] })

const leaf = program<{
  state: Leaf
  message: LeafMessage
  command: LeafCommand
  event: Raised
  external: External
  flags: LeafFlags
  output: unknown
  key: LeafKey
}>().make({
  init: ({ gen }) => ({ state: { gen, heard: [] }, commands: ["First"] }),
  update: (message) => (state) =>
    message._tag === "Refused"
      ? reject
      : message.raises === 0
      ? { state }
      : { state: hears(state, "click"), commands: ["Click"], events: raised(message.raises) },
  external: (message) => (state) =>
    message._tag === "Valued"
      ? { state: hears(state, `value ${message.value}`), commands: ["Answer"], events: raised(state.gen % 3) }
      : { state: hears(state, "poke"), events: raised(message.raises) },
  output: (state) => state.heard.length,
  runCommand: () => Effect.succeedNone,
  subscriptions: ({ gen, heard }) => heard.length % 3 === 0 ? [] : [{ gen, odd: heard.length % 3 === 1 }],
  listen: () => Channel.never,
  makeModel: (state) => state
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
type Models =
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

const telling = <Flags>(own: Own<Flags>, tells: ReadonlyArray<Telling>) =>
  tells.filter((tell) => tell._tag === "Row" ? own.rows.some(isRow(tell.id)) : own.solo !== undefined)

const stepOf = <Flags extends LeafFlags>(own: Own<Flags>, reaction: Reaction<Flags>): OwnStep<Flags> => {
  const state = reacted(own, reaction)
  // Numbered by the step too, so that the events of two steps taken in one message are told apart.
  const events = raised(reaction.raises, own.seen.length * 10)
  return { state, commands: reaction.commands, events, tell: telling(state, reaction.tells) }
}

/** The next reaction of the script, with what the function that takes it read: none leaves the very same state. */
const scripted = <Flags extends LeafFlags>(own: Own<Flags>, read: unknown): OwnStep<Flags> => {
  const [reaction, ...script] = own.script
  return reaction === undefined ? { state: own } : stepOf({ ...own, script, seen: [...own.seen, read] }, reaction)
}

const outputsOf = <Flags>(own: Own<Flags>, children: Outputs): ReadonlyArray<unknown> => [
  ...own.rows.map(([id]) => children.Row.output(id)),
  children.Solo.output()
]

/** What the declarations of the children say, for `withChildren` and for the model. */
const declared = <Flags extends LeafFlags>() => ({
  Row: {
    flags: (own: Own<Flags>) => own.rows,
    listening: (own: Own<Flags>) => own.rows.flatMap(([id]) => id.row === own.value ? [] : [id]),
    tell: (own: Own<Flags>): External => ({ _tag: "Valued", value: own.value })
  },
  Solo: {
    there: (own: Own<Flags>) => Opt.fromUndefinedOr(own.solo),
    // A part of the flags alone, so that other flags often leave the child as it is.
    key: (own: Own<Flags>) => own.solo === undefined ? 0 : own.solo.gen % 2,
    // Two values alone, so that a step often changes what the rows are told, and not what this child is.
    tell: (own: Own<Flags>): External => ({ _tag: "Valued", value: own.value >= 2 ? 2 : 0 })
  }
})

/** What a parent gives `make`, but for its children: the same functions, for the program and for the model. */
const pieces = <Flags extends LeafFlags>() => ({
  init: (flags: ParentFlags<Flags>): Step<Own<Flags>, "Own"> => ({ state: { ...flags, seen: [] }, commands: ["Own"] }),
  update:
    (message: OwnMessage<Flags>, children: Outputs) =>
    (own: Own<Flags>): Transition<Own<Flags>, "Own", Raised, Telling> => {
      switch (message._tag) {
        case "Reacted":
          return stepOf({ ...own, seen: [...own.seen, outputsOf(own, children)] }, message.reaction)
        case "Scripted":
          return { state: { ...own, script: [...own.script, ...message.script] } }
        case "Told":
          return { state: own, tell: telling(own, message.tells) }
        case "Refused":
          return reject
      }
    },
  external: (message: External, children: Outputs) => (own: Own<Flags>): OwnStep<Flags> => {
    const read = outputsOf(own, children)
    if (message._tag === "Valued") return scripted({ ...own, value: message.value }, read)
    const step = scripted(own, read)
    const { events = [], state } = step
    return { ...step, events: [...events, ...raised(message.raises, state.seen.length * 10 + events.length)] }
  },
  onEvent: {
    Row: (id: RowId, event: Raised, children: Outputs) => (own: Own<Flags>) =>
      scripted(own, [id, event, outputsOf(own, children)]),
    Solo: (event: Raised, children: Outputs) => (own: Own<Flags>) => scripted(own, [event, outputsOf(own, children)])
  },
  output: (own: Own<Flags>, children: Outputs): unknown => [own.value, outputsOf(own, children)],
  runCommand: () => Effect.succeedNone,
  subscriptions: (own: Own<Flags>, children: Outputs): ReadonlyArray<OwnKey> => [
    { _tag: "Own", read: outputsOf(own, children) }
  ],
  listen: () => Channel.never,
  makeModel: (own: Own<Flags>, children: Models): unknown => ({
    own,
    rows: own.rows.map(([id]) => [children.Row(id), children.Row.instance(id)]),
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
  key: OwnKey
}

const ofLeaves = declared<LeafFlags>()
const parent = program<ParentTypes<LeafFlags>>()
  .withChildren({
    // The list made anew at each call, as from rows that hold more than their flags. That of `grandparent` is the same
    // one while the own state keeps it.
    Row: childById(leaf, { ...ofLeaves.Row, flags: (own) => own.rows.map(([id, flags]) => [id, flags] as const) }),
    Solo: childWhen(leaf, ofLeaves.Solo)
  })
  .make(pieces<LeafFlags>())

const ofParents = declared<ParentFlags<LeafFlags>>()
const grandparent = program<ParentTypes<ParentFlags<LeafFlags>>>()
  .withChildren({ Row: childById(parent, ofParents.Row), Solo: childWhen(parent, ofParents.Solo) })
  .make(pieces<ParentFlags<LeafFlags>>())

/**
 * How a message is played. One order is said by no sentence, and the library may take any: it comes up while a step is
 * telling the children what their declaration gives, and a child's answer makes the parent take another step that lists
 * them in another order.
 *
 * - `relisted`: whether those still to be told are told in that order, or in the one of the step that is telling them.
 */
type Reading = Readonly<{ relisted: boolean }>
// What the library does comes first: another is played only where it does not agree.
const readings: ReadonlyArray<Reading> = [{ relisted: false }, { relisted: true }]
/** One play of a message by a reading: `unsaid` once the reading made a difference, and what the play reached. */
type Play = { readonly reading: Reading; readonly reached: Set<string>; unsaid: boolean }

type Played<State> = Readonly<{ state: State; commands: ReadonlyArray<unknown>; events: ReadonlyArray<Raised> }>

/** The model of a program: its functions, each with all that its children did. */
type Modelled<Flags, Message, State> = Readonly<{
  start: (flags: Flags, play: Play) => Played<State>
  update: (message: Message, play: Play) => (state: State) => Played<State> | Rejected
  external: (message: External, play: Play) => (state: State) => Played<State>
  output: (state: State) => unknown
  keys: (state: State) => ReadonlyArray<unknown>
  model: (state: State) => unknown
}>

const whole = <State>({ commands = [], events = [], state }: Step<State, unknown, Raised>): Played<State> => ({
  state,
  commands,
  events
})

const leafModel: Modelled<LeafFlags, LeafMessage, Leaf> = {
  start: (flags) => whole(startOf(leaf.init, flags)),
  update: (message) => (state) => {
    const step = leaf.update(message)(state)
    return step === reject ? reject : whole(step as Step<Leaf, LeafCommand, Raised>)
  },
  external: (message) => (state) => whole(leaf.external(message)(state)),
  output: leaf.output,
  keys: leaf.subscriptions,
  model: leaf.makeModel
}

type Name = "Row" | "Solo"
/** A child that is there: its place, the number of its start, its key, its state, and what its declaration told. */
type Slot<State> = Readonly<{
  name: Name
  id: RowId | undefined
  instance: number
  // Of the child alone: an id says who a row is.
  key: number | undefined
  state: State
  told: External | undefined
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

/** What the model throws where the library throws a `CompositionDefect`: an event raised as the program starts. */
const raisedAsItStarts = new Error("raised as it starts")

/** What the model throws where it breaks a promise itself: a child was last told what its parent's state gives. */
const untold = new Error("the model left a child that does not wait without what its declaration gives")

const parentModel = <Flags extends LeafFlags, Message, State>(
  child: Modelled<Flags, Message, State>
): Modelled<ParentFlags<Flags>, ParentMessage<Flags, Message>, ParentState<Flags, State>> => {
  type Kept = Slot<State>
  type Whole = ParentState<Flags, State>
  const functions = pieces<Flags>()
  const { Row, Solo } = declared<Flags>()
  const valueOf = (name: Name, own: Own<Flags>) => (name === "Row" ? Row : Solo).tell(own)
  const listedBy = (own: Own<Flags>): ReadonlyArray<Pick<Kept, "name" | "id" | "key"> & Readonly<{ flags: Flags }>> => [
    ...Row.flags(own).map(([id, flags]) => ({ name: "Row", id, key: undefined, flags }) as const),
    ...Opt.toArray(Solo.there(own)).map((flags) =>
      ({ name: "Solo", id: undefined, key: Solo.key(own), flags }) as const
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
  const childrenOf = (slots: ReadonlyArray<Kept>): Models => {
    const models = readBy(slots, (slot) => child.model(slot.state))
    const outputs = readBy(slots, (slot) => child.output(slot.state))
    const instances = readBy(slots, (slot) => slot.instance) as { Row: () => number; Solo: () => Opt.Option<number> }
    return {
      Row: Object.assign(models.Row, { output: outputs.Row, instance: instances.Row }),
      Solo: Object.assign(models.Solo, { output: outputs.Solo, instance: instances.Solo })
    }
  }
  // What one message does, from the whole state that it finds: `take` is a step of the parent's own code, to its end,
  // and `answer` one of the child of an instance.
  const playing = (began: Whole, play: Play, starting: boolean) => {
    let { own, slots, starts } = began
    const commands: Array<unknown> = []
    const events: Array<Raised> = []
    // The instances whose turn to be told what their declaration gives is still to come.
    const waiting = new Set<number>()
    const reach = (what: string) => play.reached.add(what)
    const at = (instance: number) => slots.find((slot) => slot.instance === instance)
    const put = (slot: Kept) => {
      slots = slots.map((other) => other.instance === slot.instance ? slot : other)
    }
    const isDue = (slot: Kept) => !Equal.equals(slot.told, valueOf(slot.name, own))
    const answer = (slot: Kept, step: Played<State>) => {
      put({ ...slot, state: step.state })
      for (const command of step.commands) commands.push(lift(slot, { command }))
      for (const event of step.events) {
        const { onEvent } = functions
        const children = childrenOf(slots)
        take(
          (slot.id === undefined ? onEvent.Solo(event, children) : onEvent.Row(slot.id, event, children))(own),
          "onEvent"
        )
      }
    }
    // What its declaration gives a child, from the own state as it is.
    const declare = (slot: Kept) => {
      const told = valueOf(slot.name, own)
      put({ ...slot, told })
      answer({ ...slot, told }, child.external(told, play)(slot.state))
    }
    const reconcile = () => {
      const started = new Set<number>()
      const before = slots
      slots = listedBy(own).map(({ flags, id, key, name }) => {
        const found = find(before, name, id)
        if (found !== undefined && found.key === key) return found
        if (found !== undefined) reach("a child started again")
        const { commands: first, state } = child.start(flags, play)
        starts += 1
        const slot: Kept = { name, id, instance: starts, key, state, told: undefined }
        started.add(starts)
        for (const command of first) commands.push(lift(slot, { command }))
        return slot
      })
      if (before.some(({ id, name }) => find(slots, name, id) === undefined)) reach("a child dropped")
      return started
    }
    // The children that a step tells what their declaration gives, each to its end: those of a name whose value it
    // changes, and those that it starts, but for those that wait for their turn in a step that this one is taken in.
    // "Each to its end" is read of one step: the step of a handler is a part of the end of the child that it answers.
    const declareAll = (changed: (name: Name) => boolean, started: ReadonlySet<number>) => {
      const mine = slots.filter(({ instance, name }) => changed(name) || started.has(instance))
        .map(({ instance }) => instance).filter((instance) => {
          if (!waiting.has(instance)) return true
          reach("a child left to its turn, by a step that gives another value")
          return false
        })
      if (started.size > 0 && slots.some((slot) => waiting.has(slot.instance) && isDue(slot))) {
        reach("a child left to its turn, by a step that starts another")
      }
      for (const instance of mine) waiting.add(instance)
      for (;;) {
        const left = slots.filter(({ instance }) => mine.includes(instance) && waiting.has(instance))
        const [relisted] = left
        const [next] = [...left].sort((a, b) => mine.indexOf(a.instance) - mine.indexOf(b.instance))
        if (relisted === undefined || next === undefined) return
        if (relisted !== next) {
          play.unsaid = true
          reach("siblings still to be told, in another order")
        }
        takeTurn(play.reading.relisted ? relisted : next)
      }
    }
    const takeTurn = (slot: Kept) => {
      waiting.delete(slot.instance)
      if (isDue(slot)) declare(slot)
    }
    const take = (step: OwnStep<Flags>, by: "init" | "update" | "external" | "onEvent") => {
      const before = own
      own = step.state
      if (own !== before) reach(`state of ${by}`)
      for (const part of ["commands", "events", "tell"] as const) {
        if ((step[part] ?? []).length > 0) reach(`${part} of ${by}`)
      }
      if (starting && (step.events ?? []).length > 0) throw raisedAsItStarts
      commands.push(...(step.commands ?? []))
      events.push(...(step.events ?? []))
      const started = reconcile()
      // What the step lists is for the children that are there now, whatever the answers to the declarations do.
      const listed = (step.tell ?? []).map((tell) => {
        const slot = find(slots, tell._tag, tell._tag === "Row" ? tell.id : undefined)
        if (slot === undefined) throw new Error("a step of the test tells a child that is not there")
        return { ...slot, message: tell.message }
      })
      const now = own
      declareAll((name) => by === "init" || !Equal.equals(valueOf(name, before), valueOf(name, now)), started)
      for (const { id, instance, message, name } of listed) {
        const slot = at(instance)
        if (slot !== undefined && !waiting.has(instance) && isDue(slot)) throw untold
        if (slot !== undefined && waiting.has(instance)) {
          reach(`a ${name} that a handler tells before its turn`)
          takeTurn(slot)
        }
        const told = at(instance)
        if (told === undefined) {
          reach(`a child to tell that an answer ${find(slots, name, id) === undefined ? "dropped" : "started again"}`)
          continue
        }
        answer(told, child.external(message, play)(told.state))
      }
    }
    const end = (): Played<Whole> => {
      if (slots.some(isDue)) throw untold
      return { state: { own, starts, slots }, commands, events }
    }
    return { answer, take, end }
  }
  return {
    start: (flags, play) => {
      const step = functions.init(flags)
      const { end, take } = playing({ own: step.state, starts: 0, slots: [] }, play, true)
      take(step, "init")
      return end()
    },
    update: (message, play) => (state) => {
      const { answer, end, take } = playing(state, play, false)
      if (message._tag !== "Row" && message._tag !== "Solo") {
        const step = functions.update(message, childrenOf(state.slots))(state.own)
        if (step === reject) return reject
        take(step as OwnStep<Flags>, "update")
        return end()
      }
      const slot = find(state.slots, message._tag, message._tag === "Row" ? message.id : undefined)
      const there = message.instance === undefined || message.instance === slot?.instance
      play.reached.add(
        slot === undefined
          ? "a message for a child that is not there"
          : message.instance === undefined
          ? "a message that names no instance"
          : there
          ? "a message for the instance there"
          : "a message for another instance"
      )
      if (slot === undefined || !there) return reject
      const step = child.update(message.message, play)(slot.state)
      if (step === reject) return reject
      answer(slot, step as Played<State>)
      return end()
    },
    external: (message, play) => (state) => {
      const { end, take } = playing(state, play, false)
      take(functions.external(message, childrenOf(state.slots))(state.own), "external")
      return end()
    },
    output: ({ own, slots }) => functions.output(own, childrenOf(slots)),
    keys: ({ own, slots }) => [
      ...functions.subscriptions(own, childrenOf(slots)),
      ...slots
        .filter(({ id }) => id === undefined || Row.listening(own).some((other) => Equal.equals(id, other)))
        .flatMap((slot) => child.keys(slot.state).map((key) => lift(slot, { key })))
    ],
    model: ({ own, slots }) => functions.makeModel(own, childrenOf(slots))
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
/** The events of the first script are few: one that a handler raises as the program starts ends the history. */
const parentFlags = <Flags>(flags: fc.Arbitrary<Flags>): fc.Arbitrary<ParentFlags<Flags>> =>
  fc.record({
    gen: fc.integer({ min: 0, max: 2 }),
    value: fc.integer({ min: 0, max: 3 }),
    rows: fc.uniqueArray(fc.tuple(id, flags), { minLength: 1, maxLength: 4, selector: ([{ row }]) => row }),
    solo: maybe(flags),
    script: fc.array(
      fc.oneof(
        { weight: 12, arbitrary: reactionOf(flags, 0) },
        { weight: 1, arbitrary: reactionOf(flags, 2) }
      ),
      { maxLength: 4 }
    )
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

/** What a message came to, as it is compared: `Rejected`, `Died` of an event raised as a program started, or a step. */
type Outcome =
  | "Rejected"
  | "Died"
  | Readonly<{
    model: unknown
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
  model: (state: State) => unknown
  output: (state: State) => unknown
  keys: (state: State) => ReadonlyArray<unknown>
}>
const outcomeOf = <State>(
  reader: Reader<State>,
  act: () => Step<State, unknown, unknown> | Rejected
): Readonly<{ outcome: Outcome; state?: State }> => {
  try {
    const step = act()
    if (step === reject) return { outcome: "Rejected" }
    const { commands = [], events = [], state } = step as Step<State, unknown, unknown>
    return {
      state,
      outcome: {
        model: reader.model(state),
        output: reader.output(state),
        keys: unordered(reader.keys(state)),
        commands: unordered(commands),
        events
      }
    }
  } catch (error) {
    const raised = error instanceof CompositionDefect && error.message.includes("as the program starts")
    if (raised || error === raisedAsItStarts) return { outcome: "Died" }
    throw error
  }
}

/** Plays a history on a program and on its model, and compares what each message comes to. */
const agree = <Flags, Message, State, Command, Key, Kept>(
  composed: Program<{
    state: State
    model: unknown
    message: Message
    command: Command
    event: Raised
    external: External
    flags: Flags
    output: unknown
    key: Key
  }>,
  modelled: Modelled<Flags, Message, Kept>,
  flags: Flags,
  messages: ReadonlyArray<Message>,
  reached: Set<string> = new Set()
) => {
  const reader: Reader<State> = {
    model: composed.makeModel,
    output: composed.output,
    keys: composed.subscriptions
  }
  // The model's state by the first reading that the program agrees with, where the message has an order left unsaid.
  const compare = (
    act: () => Step<State, unknown, unknown> | Rejected,
    play: (play: Play) => Played<Kept> | Rejected
  ) => {
    const actual = outcomeOf(reader, act)
    // Pure: called again, as a tool or a test may, it gives the same.
    expect(Equal.equals(outcomeOf(reader, act).outcome, actual.outcome)).toBe(true)
    let first: Outcome | undefined
    for (const reading of readings) {
      const played: Play = { reading, reached, unsaid: false }
      const expected = outcomeOf(modelled, () => play(played))
      if (Equal.equals(expected.outcome, actual.outcome)) {
        reached.add(typeof actual.outcome === "string" ? actual.outcome : "a step")
        return { state: actual.state, kept: expected.state, outcome: actual.outcome }
      }
      first ??= expected.outcome
      if (!played.unsaid) break
    }
    expect(actual.outcome).toEqual(first as Outcome)
    throw new Error("the program and its model disagree")
  }
  let { kept, state } = compare(() => startOf(composed.init, flags), (play) => modelled.start(flags, play))
  for (const message of messages) {
    if (state === undefined || kept === undefined) return
    const [before, was] = [state, kept]
    const next = compare(
      () => composed.update(message)(before) as Step<State, unknown, unknown> | Rejected,
      (play) => modelled.update(message, play)(was)
    )
    if (next.outcome === "Rejected") continue
    kept = next.kept
    state = next.state
  }
}

const ofParent = fc.tuple(parentFlags(leafFlags), fc.array(parentMessage(leafFlags, leafMessage), { maxLength: 12 }))
const ofGrandparent = fc.tuple(
  parentFlags(parentFlags(leafFlags)),
  fc.array(parentMessage(parentFlags(leafFlags), parentMessage(leafFlags, leafMessage)), { maxLength: 12 })
)
const parentModelled = parentModel(leafModel)
const grandparentModelled = parentModel(parentModelled)

// Each runs in one call, and shrinks a failure in it: the memory guard ends one that never does.
test("a parent of children does what its model does, over random histories", async () => {
  await fc.assert(
    fc.property(ofParent, ([flags, messages]) => agree(parent, parentModelled, flags, messages)),
    { numRuns: 300 }
  )
}, Infinity)

test("a parent of parents does what its model does, over random histories", async () => {
  await fc.assert(
    fc.property(ofGrandparent, ([flags, messages]) => agree(grandparent, grandparentModelled, flags, messages)),
    { numRuns: 300 }
  )
}, Infinity)

test(
  "the histories reach each part of a step from each place that makes one, and each case that the model tells apart",
  async () => {
    const reached = new Set<string>()
    // The rarest case, siblings told in another order, comes in some 30 histories of 2000. `external` is called
    // only on a parent that is a child, and its rarest part comes in one history in eight.
    await fc.assert(
      fc.property(ofParent, ([flags, messages]) => agree(parent, parentModelled, flags, messages, reached)),
      { numRuns: 2000 }
    )
    await fc.assert(
      fc.property(
        ofGrandparent,
        ([flags, messages]) => agree(grandparent, grandparentModelled, flags, messages, reached)
      ),
      { numRuns: 100 }
    )
    const expected = [
      "commands of init",
      ...["update", "external", "onEvent"].flatMap((place) =>
        ["state", "commands", "events", "tell"].map((part) => `${part} of ${place}`)
      ),
      "a Row that a handler tells before its turn",
      "a Solo that a handler tells before its turn",
      "a child to tell that an answer dropped",
      "a child to tell that an answer started again",
      "a child dropped",
      "a child started again",
      "a child left to its turn, by a step that gives another value",
      "a child left to its turn, by a step that starts another",
      "siblings still to be told, in another order",
      "a message for a child that is not there",
      "a message that names no instance",
      "a message for the instance there",
      "a message for another instance",
      "a step",
      "Rejected",
      "Died"
    ]
    expect(expected.filter((what) => !reached.has(what))).toEqual([])
  },
  Infinity
)
