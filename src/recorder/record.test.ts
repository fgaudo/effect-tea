import { describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Channel from "effect/Channel"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import * as Schema from "effect/Schema"
import * as fc from "fast-check"
import { child, program } from "../compose.ts"
import { defect, ProgramDefect } from "../defect.ts"
import type { AnyProgram, Program, StateOf } from "../program.ts"
import { start } from "../run.ts"
import { drive } from "../testing/drive.ts"
import { rehearse } from "../testing/rehearse.ts"
import type { Step } from "../update.ts"
import { sessionCodec } from "./codec.ts"
import {
  type Act,
  expectPlaysAgain,
  limits,
  note,
  noteActs,
  noteSchemas,
  polled,
  polledActs,
  polledSchemas,
  recordRun,
  throughJson,
  watches,
  watchesActs,
  watchesSchemas
} from "./programs.test_helper.ts"
import { record } from "./record.ts"
import { replay } from "./replay.ts"
import type { Session } from "./session.ts"

const counter = program<{ state: number; message: "Up" | "Down" }>().make({
  init: { state: 0 },
  update: (message) => (count) => ({ state: message === "Up" ? count + 1 : count - 1 }),
  makeModel: (count) => count
})

const said = (thrown: Opt.Option<unknown>) => (Opt.getOrThrow(thrown) as Error).message

describe("a random run is recorded, written as JSON, and played again to its last state", () => {
  // What a session has of each run, so that no property passes for never meeting it.
  const seen = { cut: 0, whole: 0, awaited: 0 }
  const plays = async <P extends AnyProgram, Message>(
    recorded: P,
    codec: Schema.Codec<Session<P>, Schema.Json>,
    acts: ReadonlyArray<Act<Message>>,
    options: Readonly<{ limit: number; flags?: unknown }>
  ) => {
    const { heard, last, session } = await recordRun(recorded, acts, options)
    const { limit } = options
    expect(session._tag).toBe(heard.length > limit ? "FromState" : "FromStart")
    expect(session.steps.length).toBeLessThanOrEqual(limit)
    expect(session.steps.length).toBeGreaterThanOrEqual(Math.min(heard.length, Math.floor(limit / 2) + 1))
    const read = throughJson(codec, session)
    expect(read.steps).toEqual(session.steps)
    expectPlaysAgain(recorded, read, last)
    if (session._tag === "FromStart") seen.whole++
    else {
      seen.cut++
      if (session.steps.some(({ origin }) => origin._tag === "Command" && origin.step === 0)) seen.awaited++
    }
  }
  const all = (property: Parameters<typeof fc.assert>[0], awaits: boolean) => async () => {
    Object.assign(seen, { cut: 0, whole: 0, awaited: 0 })
    await fc.assert(property, { numRuns: 150 })
    expect(Math.min(seen.cut, seen.whole)).toBeGreaterThan(10)
    if (awaits) expect(seen.awaited).toBeGreaterThan(5)
  }

  test(
    "a program with commands, some of them under way as the session is cut",
    all(
      fc.property(
        noteActs,
        limits,
        fc.string({ maxLength: 4 }),
        (acts, limit, flags) => plays(note, sessionCodec(note, noteSchemas), acts, { limit, flags })
      ),
      true
    ),
    Infinity
  )

  test(
    "a parent of children by id, and their subscriptions",
    all(
      fc.property(
        watchesActs,
        limits,
        (acts, limit) => plays(watches, sessionCodec(watches, watchesSchemas), acts, { limit })
      ),
      false
    ),
    Infinity
  )

  test(
    "messages that are strings, which a button, a subscription and a command all send",
    all(
      fc.property(
        polledActs,
        limits,
        (acts, limit) => plays(polled, sessionCodec(polled, polledSchemas), acts, { limit })
      ),
      true
    ),
    Infinity
  )
})

describe("what a session holds", () => {
  test("each message with who sent it, by the place and the tags of the command or of the key", async () => {
    const { session } = await recordRun(note, [
      { send: { _tag: "SaveClicked" as const } },
      "half a second",
      "half a second",
      "half a second"
    ], { flags: "ab" })
    expect(session).toEqual({
      _tag: "FromStart",
      flags: "ab",
      steps: [
        { message: { _tag: "SaveClicked" }, origin: { _tag: "Dispatch" }, outcome: "Applied" },
        {
          message: { _tag: "Saved", text: "ab" },
          origin: { _tag: "Command", step: 0, at: 1, tags: "Save" },
          outcome: "Applied"
        },
        {
          message: { _tag: "Saved", text: "ab" },
          origin: { _tag: "Command", step: 1, at: 0, tags: "Save" },
          outcome: "Applied"
        }
      ]
    })
  })

  test("the tags of what a parent wraps for a child, and those of its own that look wrapped", async () => {
    // Its own command has the fields of one that a parent wraps, which it is not.
    const own = { _tag: "Move", instance: 3, command: { _tag: "Secret" } } as const
    const saver = program<{ state: number; message: "Saved"; command: { readonly _tag: "Save" } }>().make({
      init: { state: 0, commands: [{ _tag: "Save" }] },
      update: () => (state) => ({ state: state + 1 }),
      runCommand: () => Effect.succeedSome("Saved" as const),
      makeModel: (state) => state
    })
    const page = program<{ state: object }>().withChildren({ Saver: child(saver) }).make({
      init: { state: {} },
      makeModel: (_, children) => children.Saver()
    })
    const app = program<{ state: object; message: { readonly _tag: "Moved" }; command: typeof own }>()
      .withChildren({ Page: child(page) }).make({
        init: { state: {}, commands: [own] },
        update: () => (state) => ({ state }),
        runCommand: () => Effect.succeedSome({ _tag: "Moved" as const }),
        makeModel: (_, children) => children.Page()
      })
    const { last, session } = await recordRun(app, [])
    expect(session.steps.map(({ origin }) => origin)).toEqual([
      { _tag: "Command", step: 0, at: 0, tags: "Move" },
      { _tag: "Command", step: 0, at: 1, tags: "Page › Saver › Save" }
    ])
    expectPlaysAgain(app, session, last)
  })

  test("a key that each state makes anew is found by its value", async () => {
    const { session } = await recordRun(watches, [
      { send: { _tag: "AddClicked" as const } },
      { send: { _tag: "Watch" as const, id: 1, message: { _tag: "Toggled" as const } } },
      ...Array.from({ length: 4 }, () => "half a second" as const)
    ])
    const ticked = { _tag: "Subscription", at: 0, tags: "Watch › Second" }
    expect(session.steps.slice(2).map(({ origin }) => origin)).toEqual([ticked, ticked] as never)
  })

  test("past the limit, the last messages, and the state that they began in", () => {
    for (const limit of [1, 2, 3, 5, 8]) {
      const recorder = record(counter, { limit })
      const { app } = start(recorder.program)
      for (let sent = 1; sent <= 30; sent++) {
        app.dispatch("Up")
        const session = Opt.getOrThrow(recorder.session())
        expect(session.steps.length).toBeLessThanOrEqual(limit)
        expect(session.steps.length).toBeGreaterThanOrEqual(Math.min(sent, Math.floor(limit / 2) + 1))
        expect(session._tag).toBe(sent > limit ? "FromState" : "FromStart")
        expect(session._tag === "FromState" ? session.state : 0).toBe(sent - session.steps.length)
        expectPlaysAgain(counter, session, sent)
      }
    }
  })

  test("what the program is told by whoever started it", () => {
    const told = program<{ state: string; message: never; external: string }>().make({
      init: { state: "" },
      external: (message) => (state) => ({ state: state + message }),
      makeModel: (state) => state
    })
    const recorder = record(told)
    const { tell } = start(recorder.program)
    tell("a")
    tell("b")
    const session = Opt.getOrThrow(recorder.session())
    expect(session.steps.map(({ message, origin }) => [message, origin._tag])).toEqual([["a", "Parent"], [
      "b",
      "Parent"
    ]])
    expectPlaysAgain(told, session, "ab")
  })

  test("a run that dies: the message that update died on, and none after it", async () => {
    const fragile = program<{ state: number; message: "Up" | "Broke" }>().make({
      init: { state: 0 },
      update: (message) => (count) => message === "Broke" ? defect("broken") : { state: count + 1 },
      makeModel: (count) => count
    })
    const recorder = record(fragile)
    const { app, run } = start(recorder.program)
    for (const message of ["Up", "Broke", "Up"] as const) app.dispatch(message)
    await Effect.runPromiseExit(run)
    const session = Opt.getOrThrow(recorder.session())
    expect(session.steps.map(({ outcome }) => outcome)).toEqual(["Applied", "Died"])
    const played = replay(fragile, session)
    expect([played.alike, said(played.died)]).toEqual([true, "broken"])
    expect(played.state).toEqual(Opt.some(1))
  })

  test("a run that dies in its init: the flags, and no step", () => {
    const flagged = program<{ state: number; message: "Clicked"; flags: string }>().make({
      init: (text) => ({ state: text === "" ? defect("no text") : text.length }),
      update: () => (state) => ({ state }),
      makeModel: (state) => state
    })
    const recorder = record(flagged)
    start(recorder.program, { flags: "" })
    const session = Opt.getOrThrow(recorder.session())
    expect(session).toEqual({ _tag: "FromStart", flags: "", steps: [] })
    const played = replay(flagged, session)
    expect([played.alike, said(played.died), played.state]).toEqual([true, "no text", Opt.none()])
  })
})

describe("which start a session is of", () => {
  test("none before a start, nor of a recorded child of the program that is started", () => {
    const recorder = record(counter)
    expect(recorder.session()).toEqual(Opt.none())
    const parent = program<{ state: object }>().withChildren({ Counter: child(recorder.program) }).make({
      init: { state: {} },
      makeModel: (_, children) => children.Counter()
    })
    const { app } = start(parent)
    app.dispatch({ _tag: "Counter", message: "Up" })
    expect(app.model()).toBe(1)
    expect(recorder.session()).toEqual(Opt.none())
  })

  test("the latest one, or an earlier one that was sent a message since, as under StrictMode", () => {
    const recorder = record(counter)
    const first = start(recorder.program)
    first.app.dispatch("Up")
    const second = start(recorder.program)
    expect(Opt.getOrThrow(recorder.session()).steps).toEqual([])
    first.app.dispatch("Up")
    expect(Opt.getOrThrow(recorder.session()).steps.length).toBe(2)
    second.app.dispatch("Down")
    expect(Opt.getOrThrow(recorder.session()).steps.map(({ message }) => message)).toEqual(["Down"])
  })

  test("one from another init begins at its state, and awaits the answers to its commands", async () => {
    const recorder = record(note)
    const { app, run } = start({
      ...recorder.program,
      init: { state: { text: "kept", saving: 1, saved: [] }, commands: [{ _tag: "Save", text: "" }] }
    } as unknown as Program<{ state: unknown; model: unknown; message: unknown }>)
    const running = Effect.runPromiseExit(Effect.timeout(run, "20 millis"))
    app.dispatch({ _tag: "Typed", text: "more" })
    await running
    const session = Opt.getOrThrow(recorder.session())
    expect(session).toEqual({
      _tag: "FromState",
      state: { text: "kept", saving: 1, saved: [] },
      steps: [
        { message: { _tag: "Typed", text: "more" }, origin: { _tag: "Dispatch" }, outcome: "Applied" },
        {
          message: { _tag: "Saved", text: "" },
          origin: { _tag: "Command", step: 0, at: 0, tags: "Save" },
          outcome: "Applied"
        }
      ]
    })
    expectPlaysAgain(note, session, { text: "more", saving: 0, saved: [""] })
  })

  test("one recorded once it was started elsewhere begins at its state, as one started elsewhere once recorded", () => {
    const from = <P extends typeof counter | typeof watches>(program: P, state: StateOf<P>) => {
      const init = { state }
      const before = record({ ...program, init })
      const after = record(program)
      return [[before, before.program], [after, { ...after.program, init }]] as const
    }
    for (const [recorder, given] of from(counter, 4)) {
      start(given).app.dispatch("Up")
      const session = Opt.getOrThrow(recorder.session())
      expect(session).toMatchObject({ _tag: "FromState", state: 4 })
      expectPlaysAgain(counter, session, 5)
    }
    // The same of a parent, whose own `init` the library makes.
    const added = watches.update({ _tag: "AddClicked" })(watches.init.state) as Step<StateOf<typeof watches>, never>
    for (const [recorder, given] of from(watches, added.state)) {
      start(given).app.dispatch({ _tag: "Watch", id: 1, message: { _tag: "Toggled" } })
      const session = Opt.getOrThrow(recorder.session())
      expect(session._tag === "FromState" ? session.state : undefined).toBe(added.state)
      expect(replay(watches, session)).toMatchObject({ alike: true, outcomes: ["Applied"], died: Opt.none() })
    }
  })

  test("none of one from another init that threw, whose state nobody knows", () => {
    const recorder = record(note)
    start({ ...recorder.program, init: (_: string) => defect("another init") }, { flags: "a" })
    expect(recorder.session()).toEqual(Opt.none())
  })
})

test("a recorded program runs under start, drive and rehearse as the program does, and each records the same", async () => {
  const sessions = await Promise.all([true, false].map(async (recorded) => {
    const recorders = [record(note), record(note), record(note)] as const
    const given = recorders.map((recorder) => recorded ? recorder.program : note) as [
      typeof note,
      typeof note,
      typeof note
    ]
    const states: Array<unknown> = []
    const { app, run } = start(given[0], { flags: "" })
    const running = Effect.runPromiseExit(Effect.timeout(run, "20 millis"))
    app.dispatch({ _tag: "SaveClicked" })
    await running
    states.push(app.model())
    await Effect.runPromise(drive(given[1], (driver) =>
      Effect.gen(function*() {
        yield* driver.send(() => Opt.some({ _tag: "SaveClicked" as const }))
        states.push(yield* driver.waitFor((model) => model.saved.length === 2 ? Opt.some(model) : Opt.none()))
      }), { flags: "" }))
    await Effect.runPromise(rehearse(given[2], (rehearsal) =>
      Effect.gen(function*() {
        yield* rehearsal.send(() => Opt.some({ _tag: "SaveClicked" as const }))
        yield* rehearsal.runAll
        states.push(yield* rehearsal.model)
      }), { flags: "" }))
    return { states, sessions: recorders.map(({ session }) => session()) }
  }))
  const [recorded, plain] = sessions
  expect(recorded?.states).toEqual(plain?.states as never)
  const [first, ...others] = recorded?.sessions ?? []
  expect(Opt.getOrThrow(first ?? Opt.none()).steps.length).toBe(3)
  for (const other of others) expect(other).toEqual(first as never)
})

test("a defect that no replay meets is told by the run alone, and the command that died is pending", async () => {
  type Command = Readonly<{ _tag: "Log" }> | Readonly<{ _tag: "Send"; to: number }>
  const sending = program<{ state: number; message: "Clicked"; command: Command; key: string }>().make({
    init: { state: 0 },
    update: () => (state) => ({ state: state + 1, commands: [{ _tag: "Log" }, { _tag: "Send", to: state + 1 }] }),
    runCommand: (command) =>
      command._tag === "Send" && command.to === 2 ? Effect.die("no network") : Effect.succeedNone,
    subscriptions: () => [],
    listen: () => Channel.never,
    makeModel: (state) => state
  })
  const recorder = record(sending)
  const { app, run } = start(recorder.program)
  app.dispatch("Clicked")
  app.dispatch("Clicked")
  const thrown = await Effect.runPromise(Effect.sandbox(run).pipe(Effect.flip, Effect.map(Cause.squash)))
  expect(thrown).toBeInstanceOf(ProgramDefect)
  expect(thrown).toHaveProperty("where", "command")
  const played = replay(sending, Opt.getOrThrow(recorder.session()))
  expect([played.alike, played.died]).toEqual([true, Opt.none()])
  expect(played.pending).toContainEqual({ _tag: "Send", to: 2 })
})

test("a limit that is no whole number from 1 is refused", () => {
  for (const limit of [0, -1, 2.5, Number.NaN, Infinity]) {
    expect(() => record(counter, { limit })).toThrow("give a whole number of messages, from 1")
  }
})
