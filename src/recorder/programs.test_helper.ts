// The programs that the tests of the recorder play, written as the guide teaches, and what plays each through a run:
// one with commands, a parent of children by id that count the seconds, one whose messages are strings that a button and
// a subscription both send, and one whose equal commands are answered otherwise. Each is made with a bug too, of which a
// run dies. The last reads a value of its parent, and hands it down two levels.
import { expect } from "bun:test"
import * as Arr from "effect/Array"
import * as Channel from "effect/Channel"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import * as Schema from "effect/Schema"
import { TestClock } from "effect/testing"
import * as fc from "fast-check"
import { child, childById, childWhen, program } from "../compose.ts"
import { defect } from "../defect.ts"
import type { AnyProgram, MessageOf, Program } from "../program.ts"
import { start } from "../run.ts"
import { standalone } from "../standalone.ts"
import { reject } from "../update.ts"
import { record } from "./record.ts"
import { replay } from "./replay.ts"
import type { Session } from "./session.ts"

// A note that is saved: a save takes a while, which the note says, and may fail. Two saves may be under way, and a save
// whose text is long is slower, so that answers may come in another order than their commands. With the bug, a third may
// be under way.
const Note = Schema.Struct({ text: Schema.String, saving: Schema.Int, saved: Schema.Array(Schema.String) })
type Note = typeof Note.Type
const NoteMessage = Schema.TaggedUnion({
  Typed: { text: Schema.String },
  SaveClicked: {},
  Saved: { text: Schema.String },
  Failed: { reason: Schema.String }
})
type NoteMessage = typeof NoteMessage.Type
type NoteCommand = Readonly<{ _tag: "Log" }> | Readonly<{ _tag: "Save"; text: string }>

const lessOne = (saving: number) => saving > 2 ? defect("three saves under way") : Math.max(0, saving - 1)

const noteWith = (bug: boolean) =>
  program<{ state: Note; message: NoteMessage; command: NoteCommand; flags: string }>().make({
    init: (text) => ({ state: { text, saving: 0, saved: [] }, commands: [{ _tag: "Log" }, { _tag: "Save", text }] }),
    update: (message) => (state) => {
      switch (message._tag) {
        case "Typed":
          return state.text === message.text ? reject : { state: { ...state, text: message.text } }
        case "SaveClicked":
          return state.saving === 2 && !bug ? reject : {
            state: { ...state, saving: state.saving + 1 },
            commands: [{ _tag: "Save", text: state.text }, { _tag: "Log" }]
          }
        case "Saved":
          return { state: { ...state, saving: lessOne(state.saving), saved: [...state.saved, message.text] } }
        case "Failed":
          return { state: { ...state, saving: lessOne(state.saving) } }
      }
    },
    runCommand: (command) =>
      command._tag === "Log"
        ? Effect.succeedNone
        : Effect.as(
          Effect.sleep(command.text.length * 400),
          Opt.some<NoteMessage>(
            command.text.length % 2 === 0
              ? { _tag: "Saved", text: command.text }
              : { _tag: "Failed", reason: command.text }
          )
        ),
    makeViewModel: (state) => state
  })
export const note = noteWith(false)
export const buggyNote = noteWith(true)
export const noteSchemas = { message: NoteMessage, state: Note, flags: Schema.String }

// A list of stopwatches, each started and stopped by a click, all halted by the list, which numbers them itself. With the
// bug, one that has ticked goes on ticking once it is stopped.
const Watch = Schema.Struct({ seconds: Schema.Int, running: Schema.Boolean })
type Watch = typeof Watch.Type
const WatchMessage = Schema.TaggedUnion({ Toggled: {}, Ticked: {}, RemoveClicked: {} })
type WatchMessage = typeof WatchMessage.Type
type Removed = Readonly<{ _tag: "Removed" }>

export const watchWith = (bug: boolean) =>
  program<{
    state: Watch
    message: WatchMessage
    event: Removed
    external: Readonly<{ _tag: "Halted" }>
    key: Readonly<{ _tag: "Second" }>
  }>().make({
    init: { state: { seconds: 0, running: false } },
    update: (message) => (state) => {
      switch (message._tag) {
        case "Toggled":
          return { state: { ...state, running: !state.running } }
        case "Ticked":
          return state.running
            ? { state: { ...state, seconds: state.seconds + 1 } }
            : defect("a tick of a stopwatch that is stopped")
        case "RemoveClicked":
          return { state, events: [{ _tag: "Removed" }] }
      }
    },
    external: () => (state) => ({ state: { ...state, running: false } }),
    subscriptions: ({ running, seconds }) => running || (bug && seconds > 0) ? [{ _tag: "Second" }] : [],
    listen: () => Channel.forever(Channel.fromEffect(Effect.as(Effect.sleep("1 second"), { _tag: "Ticked" as const }))),
    makeViewModel: (state) => state
  })

type Watches = Readonly<{ last: number; ids: ReadonlyArray<number> }>
const watchesWith = (bug: boolean) =>
  program<{
    state: Watches
    message: Readonly<{ _tag: "AddClicked" }> | Readonly<{ _tag: "HaltClicked" }>
  }>().withChildren({ Watch: childById(watchWith(bug), { ids: (state: Watches) => state.ids }) }).make({
    init: { state: { last: 0, ids: [] } },
    update: ({ _tag }) => (state) =>
      _tag === "AddClicked"
        ? { state: { last: state.last + 1, ids: [...state.ids, state.last + 1] } }
        : { state, tell: state.ids.map((id) => ({ _tag: "Watch", id, message: { _tag: "Halted" } })) },
    onEvent: { Watch: (id) => (state) => ({ state: { ...state, ids: Arr.filter(state.ids, (one) => one !== id) } }) },
    makeViewModel: ({ ids }, children) => ids.map((id) => children.Watch(id))
  })
export const watches = watchesWith(false)
export const buggyWatches = watchesWith(true)
export const watchesSchemas = {
  message: Schema.TaggedUnion({ AddClicked: {}, HaltClicked: {} }),
  state: Schema.Struct({ last: Schema.Int, ids: Schema.Array(Schema.Int) }),
  children: { Watch: { id: Schema.Int, message: WatchMessage, state: Watch } }
}

// A list that is read again by a button, by its poll while it polls, or by the answer to a retry: always the same
// message, and always the same command. It counts five reads at most, and with the bug it dies of one more.
const Polled = Schema.Struct({ polling: Schema.Boolean, reads: Schema.Int })
type Polled = typeof Polled.Type
const PolledMessage = Schema.Literals(["Read", "Paused", "Resumed", "Retried"])
type PolledMessage = typeof PolledMessage.Type

const polledWith = (bug: boolean) =>
  program<{ state: Polled; message: PolledMessage; command: "Retry"; key: "poll" | "idle" }>().make(
    {
      init: { state: { polling: true, reads: 0 } },
      update: (message) => (state) => {
        switch (message) {
          case "Read":
            return { state: { ...state, reads: state.reads < 5 ? state.reads + 1 : bug ? defect("a sixth read") : 5 } }
          case "Paused":
            return state.polling ? { state: { ...state, polling: false } } : reject
          case "Resumed":
            return state.polling ? reject : { state: { ...state, polling: true } }
          case "Retried":
            return { state, commands: ["Retry", "Retry"] }
        }
      },
      runCommand: () => Effect.as(Effect.sleep("1500 millis"), Opt.some("Read" as const)),
      subscriptions: ({ polling }) => polling ? ["idle", "poll"] : ["idle"],
      listen: (key) =>
        key === "idle"
          ? Channel.never
          : Channel.forever(Channel.fromEffect(Effect.as(Effect.sleep("1 second"), "Read" as const))),
      makeViewModel: (state) => state
    }
  )
export const polled = polledWith(false)
export const buggyPolled = polledWith(true)
export const polledSchemas = { message: PolledMessage, state: Polled }

// A feed that each click loads again: always the same command, whose answers differ, and may come in another order. With
// the bug, it dies of a load that fails while no other is under way.
const Feed = Schema.Struct({ loading: Schema.Int })
type Feed = typeof Feed.Type
const FeedMessage = Schema.TaggedUnion({ RefreshClicked: {}, Loaded: {}, Failed: {} })
type FeedMessage = typeof FeedMessage.Type

/** How each load of a run ends, in turn, and the first again after the last. */
type FeedAnswers = ReadonlyArray<Readonly<{ after: number; fails: boolean }>>

export const feedWith = (bug: boolean, answers: FeedAnswers) => {
  let loads = 0
  return program<{ state: Feed; message: FeedMessage; command: Readonly<{ _tag: "Load" }> }>().make({
    init: { state: { loading: 0 } },
    update: ({ _tag }) => ({ loading }) =>
      _tag === "RefreshClicked"
        ? { state: { loading: loading + 1 }, commands: [{ _tag: "Load" }] }
        : {
          state: { loading: bug && _tag === "Failed" && loading === 1 ? defect("the last load failed") : loading - 1 }
        },
    runCommand: () =>
      Effect.suspend(() => {
        const { after, fails } = answers[loads++ % answers.length] as FeedAnswers[number]
        return Effect.as(Effect.sleep(after), Opt.some<FeedMessage>({ _tag: fails ? "Failed" : "Loaded" }))
      }),
    makeViewModel: (state) => state
  })
}
export const feedSchemas = { message: FeedMessage, state: Feed }
export const feedAnswers = fc.array(
  fc.record({ after: fc.constantFrom(500, 1000, 1500), fails: fc.boolean() }),
  { minLength: 1, maxLength: 6 }
)

// An office whose desks are open to whoever has the role, which each level hands to the next as it is: the office to
// its floor, and the floor to its desks. A desk loads as it starts, and counts the seconds while it is open. The front
// desk is another for another person. With the bug, a desk that has counted goes on once nobody may edit it, and dies
// of it.
const Role = Schema.Struct({ who: Schema.Int, canEdit: Schema.Boolean })
type Role = typeof Role.Type
const Desk = Schema.Struct({ loaded: Schema.Boolean, open: Schema.Boolean, seconds: Schema.Int })
type Desk = typeof Desk.Type
const DeskMessage = Schema.TaggedUnion({ Loaded: {}, OpenClicked: {}, Ticked: {} })
type DeskMessage = typeof DeskMessage.Type

const deskWith = (bug: boolean) =>
  program<{ state: Desk; message: DeskMessage; command: Readonly<{ _tag: "Load" }>; key: "second"; input: Role }>()
    .make({
      init: { state: { loaded: false, open: false, seconds: 0 }, commands: [{ _tag: "Load" }] },
      update: ({ _tag }, { canEdit }) => (state) => {
        switch (_tag) {
          case "Loaded":
            return { state: { ...state, loaded: true } }
          case "OpenClicked":
            return canEdit ? { state: { ...state, open: !state.open } } : reject
          case "Ticked":
            return canEdit
              ? { state: { ...state, seconds: state.seconds + 1 } }
              : defect("a second of a desk that nobody may edit")
        }
      },
      runCommand: () => Effect.as(Effect.sleep(1500), Opt.some({ _tag: "Loaded" as const })),
      subscriptions: ({ open, seconds }, { canEdit }) => open && (canEdit || (bug && seconds > 0)) ? ["second"] : [],
      listen: () =>
        Channel.forever(Channel.fromEffect(Effect.as(Effect.sleep("1 second"), { _tag: "Ticked" as const }))),
      makeViewModel: (state, { canEdit }) => ({ ...state, canEdit })
    })

const Floor = Schema.Struct({ desks: Schema.Array(Schema.Int) })
type Floor = typeof Floor.Type
const FloorMessage = Schema.TaggedUnion({ DeskAdded: { desk: Schema.Int } })

const officeWith = (bug: boolean) => {
  const desk = deskWith(bug)
  const floor = program<{ state: Floor; message: typeof FloorMessage.Type; input: Role }>().withChildren({
    Front: child(desk, { key: (_: Floor, { who }: Role) => who, input: (_: Floor, role: Role) => role }),
    Meeting: childWhen(desk, {
      there: (_: Floor, { canEdit }: Role) => canEdit,
      key: ({ desks }: Floor, { who }: Role) => [desks.length, who],
      input: (_: Floor, role: Role) => role
    }),
    // Whoever may not edit sees all the desks but the last.
    Desk: childById(desk, {
      ids: ({ desks }: Floor, { canEdit }: Role) => canEdit ? desks : desks.slice(0, -1),
      input: (_: Floor, role: Role) => role
    })
  }).make({
    init: () => ({ state: { desks: [1] } }),
    update: ({ desk }) => ({ desks }) => desks.includes(desk) ? reject : { state: { desks: [...desks, desk] } },
    makeViewModel: (_, children) => children.Front()
  })
  return program<{ state: string; input: Role; external: Readonly<{ _tag: "Renamed"; name: string }>; flags: string }>()
    .withChildren({ Floor: child(floor, { input: (_: string, role: Role) => role }) })
    .make({
      init: (name) => ({ state: name }),
      external: ({ name }) => () => ({ state: name }),
      makeViewModel: (name, children) => ({ name, front: children.Floor() })
    })
}
/** The office as its parent declares it. */
export const officeInside = officeWith(false)
export const office = standalone(officeInside)
export const buggyOffice = standalone(officeWith(true))
const desk = { message: DeskMessage, state: Desk }
export const officeSchemas = {
  input: Role,
  state: Schema.String,
  flags: Schema.String,
  external: Schema.TaggedStruct("Renamed", { name: Schema.String }),
  children: {
    Floor: {
      message: FloorMessage,
      state: Floor,
      children: { Front: desk, Meeting: desk, Desk: { ...desk, id: Schema.Int } }
    }
  }
}
/** What the office starts from: who may edit it, and its name. */
export const officeFlags = { input: { who: 1, canEdit: true }, flags: "north" }

/** What the run heard of a message: where it came from, and what it came to, as a session says them. */
type Heard = Readonly<{ message: unknown; origin: string; outcome: string }>

/** Half a second goes by, a message is sent, or the program is told one. */
export type Act<Message> = "half a second" | Readonly<{ send: Message }> | Readonly<{ tell: unknown }>

/** Small limits, odd ones among them, and none, under which a run of a property fits whole. */
export const limits = fc.constantFrom(1, 2, 3, 4, 5, 7, 12, 10_000)

const actsOf = <Message>(messages: fc.Arbitrary<Message>): fc.Arbitrary<ReadonlyArray<Act<Message>>> =>
  fc.array(
    fc.oneof(
      { weight: 1, arbitrary: fc.constant("half a second" as const) },
      { weight: 2, arbitrary: messages.map((send) => ({ send })) }
    ),
    { minLength: 5, maxLength: 50, size: "max" }
  )

export const noteActs = actsOf(fc.oneof(
  fc.string({ maxLength: 4 }).map((text) => ({ _tag: "Typed" as const, text })),
  fc.constant({ _tag: "SaveClicked" as const })
))

export const watchesActs = actsOf(fc.oneof(
  fc.constantFrom({ _tag: "AddClicked" as const }, { _tag: "HaltClicked" as const }),
  fc.tuple(fc.integer({ min: 1, max: 4 }), fc.constantFrom("Toggled" as const, "RemoveClicked" as const)).map(
    ([id, _tag]) => ({ _tag: "Watch" as const, id, message: { _tag } })
  )
)).map((acts) => [
  { send: { _tag: "AddClicked" as const } },
  { send: { _tag: "Watch" as const, id: 1, message: { _tag: "Toggled" as const } } },
  ...acts
])

export const polledActs = actsOf(
  fc.constantFrom("Read" as const, "Paused" as const, "Resumed" as const, "Retried" as const)
)

const inFloor = (message: MessageOf<typeof office>["message"]) => ({
  send: { _tag: "Floor" as const, message }
})
const deskSent = fc.constant({ _tag: "OpenClicked" as const })
export const officeActs = fc.array(
  fc.oneof(
    { weight: 5, arbitrary: fc.constant("half a second" as const) },
    {
      weight: 2,
      arbitrary: fc.record({ who: fc.constantFrom(1, 1, 1, 2), canEdit: fc.boolean() }).map((input) => ({
        tell: { _tag: "InputChanged" as const, input }
      }))
    },
    { weight: 1, arbitrary: fc.constantFrom("north", "south").map((name) => ({ tell: { _tag: "Renamed", name } })) },
    { weight: 1, arbitrary: fc.integer({ min: 1, max: 4 }).map((desk) => inFloor({ _tag: "DeskAdded", desk })) },
    {
      weight: 2,
      arbitrary: fc.oneof(
        fc.tuple(fc.constantFrom("Front" as const, "Meeting" as const), deskSent)
          .map(([_tag, message]) => inFloor({ _tag, message })),
        fc.tuple(fc.integer({ min: 1, max: 3 }), deskSent).map(([id, message]) =>
          inFloor({ _tag: "Desk", id, message })
        )
      )
    }
  ),
  { minLength: 5, maxLength: 50, size: "max" }
).map((acts) => [
  inFloor({ _tag: "Front", message: { _tag: "OpenClicked" } }),
  "half a second" as const,
  "half a second" as const,
  ...acts
])

export const feedActs = actsOf(fc.constant({ _tag: "RefreshClicked" as const }))

/** The session as a report brings it back: written as JSON, and read. */
export const throughJson = <T>(codec: Schema.Codec<T, Schema.Json>, session: T): T =>
  Schema.decodeUnknownSync(codec)(JSON.parse(JSON.stringify(Schema.encodeSync(codec)(session))))

/**
 * Records a run under the test clock, does each act, and stops it, unless it died. It gives the session, the last state,
 * and what the options heard. The last of what they heard are the steps of the session, which it checks: they hear
 * nothing of the message that the run died on.
 */
export const recordRun = <P extends AnyProgram, Message>(
  recorded: P,
  acts: ReadonlyArray<Act<Message>>,
  { flags, limit }: Readonly<{ flags?: unknown; limit?: number }> = {}
): Promise<Readonly<{ session: Session<P>; last: unknown; heard: ReadonlyArray<Heard> }>> =>
  Effect.gen(function*() {
    const recorder = record(recorded, limit === undefined ? {} : { limit })
    const heard: Array<Heard> = []
    const { init } = recorded
    let last: unknown = (typeof init === "function" ? init(flags) : init).state
    const { app, run, tell } = start(
      recorder.program as unknown as Program<
        { state: unknown; viewModel: unknown; message: Message; flags: unknown; external: unknown }
      >,
      {
        flags,
        onApplied: ({ after, message, origin }) => {
          last = after
          heard.push({ message, origin: origin._tag, outcome: "Applied" })
        },
        onIgnored: ({ message, origin }) => {
          heard.push({ message, origin: origin._tag, outcome: "Ignored" })
        }
      }
    )
    const fiber = yield* Effect.forkChild(Effect.exit(run))
    yield* TestClock.adjust(0)
    for (const act of acts) {
      if (act === "half a second") yield* TestClock.adjust(500)
      else {
        if ("send" in act) app.dispatch(act.send)
        else tell(act.tell)
        yield* TestClock.adjust(0)
      }
    }
    yield* Fiber.interrupt(fiber)
    const session = Opt.getOrThrow(recorder.latest())
    const said = session.steps.filter(({ outcome }) => outcome !== "Died")
      .map(({ message, origin, outcome }) => ({ message, origin: origin._tag, outcome }))
    // Each key is found in the state that its message came to, though its list is made anew.
    for (const { origin } of session.steps) if (origin._tag === "Subscription") expect(origin.at).toBeGreaterThan(-1)
    expect(said).toEqual(heard.slice(heard.length - said.length) as never)
    return { session, last, heard }
  }).pipe(Effect.provide(TestClock.layer()), Effect.scoped, Effect.runPromise)

/** Fails where a session does not play again as the run went, to its last state. */
export const expectPlaysAgain = <P extends AnyProgram>(program: P, session: Session<P>, last: unknown) => {
  const played = replay(program, session)
  expect(played.died).toEqual(Opt.none())
  expect(played.outcomes).toEqual(session.steps.map(({ outcome }) => outcome))
  expect(played.alike).toBe(true)
  expect(Equal.equals(Opt.getOrThrow(played.state), last)).toBe(true)
}
