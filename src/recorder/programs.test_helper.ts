// The programs that the tests of the recorder play, written as the guide teaches, and what plays each through a run:
// one with commands, a parent of children by id that count the seconds, and one whose messages are strings that a button
// and a subscription both send.
import { expect } from "bun:test"
import * as Arr from "effect/Array"
import * as Channel from "effect/Channel"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import * as Schema from "effect/Schema"
import { TestClock } from "effect/testing"
import { childById, program } from "../compose.ts"
import type { AnyProgram, Program } from "../program.ts"
import { start } from "../run.ts"
import { reject } from "../update.ts"
import { record } from "./record.ts"
import { replay } from "./replay.ts"
import type { Session } from "./session.ts"

// A note that is saved: a save takes a while, which the note says, and may fail. Two saves may be under way, and a save
// whose text is long is slower, so that answers may come in another order than their commands.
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

export const note = program<{ state: Note; message: NoteMessage; command: NoteCommand; flags: string }>().make({
  init: (text) => ({ state: { text, saving: 0, saved: [] }, commands: [{ _tag: "Log" }, { _tag: "Save", text }] }),
  update: (message) => (state) => {
    switch (message._tag) {
      case "Typed":
        return state.text === message.text ? reject : { state: { ...state, text: message.text } }
      case "SaveClicked":
        return state.saving === 2 ? reject : {
          state: { ...state, saving: state.saving + 1 },
          commands: [{ _tag: "Save", text: state.text }, { _tag: "Log" }]
        }
      case "Saved":
        return { state: { ...state, saving: Math.max(0, state.saving - 1), saved: [...state.saved, message.text] } }
      case "Failed":
        return { state: { ...state, saving: Math.max(0, state.saving - 1) } }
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
  makeModel: (state) => state
})
export const noteSchemas = { message: NoteMessage, state: Note, flags: Schema.String }

// A list of stopwatches, each started and stopped by a click, all halted by the list, which numbers them itself.
const Watch = Schema.Struct({ seconds: Schema.Int, running: Schema.Boolean })
type Watch = typeof Watch.Type
const WatchMessage = Schema.TaggedUnion({ Toggled: {}, Ticked: {}, RemoveClicked: {} })
type WatchMessage = typeof WatchMessage.Type
type Removed = Readonly<{ _tag: "Removed" }>

const watch = program<{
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
        return { state: { ...state, seconds: state.seconds + 1 } }
      case "RemoveClicked":
        return { state, events: [{ _tag: "Removed" }] }
    }
  },
  external: () => (state) => ({ state: { ...state, running: false } }),
  subscriptions: ({ running }) => running ? [{ _tag: "Second" }] : [],
  listen: () => Channel.forever(Channel.fromEffect(Effect.as(Effect.sleep("1 second"), { _tag: "Ticked" as const }))),
  makeModel: (state) => state
})

type Watches = Readonly<{ last: number; ids: ReadonlyArray<number> }>
export const watches = program<{
  state: Watches
  message: Readonly<{ _tag: "AddClicked" }> | Readonly<{ _tag: "HaltClicked" }>
}>().withChildren({ Watch: childById(watch, { ids: (state: Watches) => state.ids }) }).make({
  init: { state: { last: 0, ids: [] } },
  update: ({ _tag }) => (state) =>
    _tag === "AddClicked"
      ? { state: { last: state.last + 1, ids: [...state.ids, state.last + 1] } }
      : { state, tell: state.ids.map((id) => ({ _tag: "Watch", id, message: { _tag: "Halted" } })) },
  onEvent: { Watch: (id) => (state) => ({ state: { ...state, ids: Arr.filter(state.ids, (one) => one !== id) } }) },
  makeModel: ({ ids }, children) => ids.map((id) => children.Watch(id))
})
export const watchesSchemas = {
  message: Schema.Union([
    Schema.TaggedStruct("AddClicked", {}),
    Schema.TaggedStruct("HaltClicked", {}),
    Schema.TaggedStruct("Watch", { id: Schema.Int, instance: Schema.optionalKey(Schema.Int), message: WatchMessage })
  ]),
  state: Schema.Struct({
    own: Schema.Struct({ last: Schema.Int, ids: Schema.Array(Schema.Int) }),
    starts: Schema.Int,
    children: Schema.Struct({
      Watch: Schema.HashMap(
        Schema.Int,
        Schema.Struct({ instance: Schema.Int, key: Schema.Undefined, state: Watch })
      )
    })
  })
}

// A list that is read again by a button, by its poll while it polls, or by the answer to a retry: always the same
// message, and always the same command.
const Polled = Schema.Struct({ polling: Schema.Boolean, reads: Schema.Int })
type Polled = typeof Polled.Type
const PolledMessage = Schema.Literals(["Read", "Paused", "Resumed", "Retried"])
type PolledMessage = typeof PolledMessage.Type

export const polled = program<{ state: Polled; message: PolledMessage; command: "Retry"; key: "poll" | "idle" }>().make(
  {
    init: { state: { polling: true, reads: 0 } },
    update: (message) => (state) => {
      switch (message) {
        case "Read":
          return { state: { ...state, reads: state.reads + 1 } }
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
    makeModel: (state) => state
  }
)
export const polledSchemas = { message: PolledMessage, state: Polled }

/** What the run heard of a message: where it came from, and what it came to, as a session says them. */
type Heard = Readonly<{ message: unknown; origin: string; outcome: string }>

/** Half a second goes by, or a message is sent. */
export type Act<Message> = "half a second" | Readonly<{ send: Message }>

/**
 * Records a run under the test clock, does each act, and stops it. It gives the session, the last state, and what the
 * options heard. The last of what they heard are the steps of the session, which it checks.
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
    const { app, run } = start(
      recorder.program as unknown as Program<{ state: unknown; model: unknown; message: Message; flags: unknown }>,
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
        app.dispatch(act.send)
        yield* TestClock.adjust(0)
      }
    }
    yield* Fiber.interrupt(fiber)
    const session = Opt.getOrThrow(recorder.session())
    const said = session.steps.map(({ message, origin, outcome }) => ({ message, origin: origin._tag, outcome }))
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
