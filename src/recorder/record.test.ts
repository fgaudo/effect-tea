import { describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Channel from "effect/Channel"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import * as Schema from "effect/Schema"
import * as fc from "fast-check"
import { child, program } from "../compose.ts"
import { defect, ProgramDefect } from "../defect.ts"
import type { AnyProgram, Program, StateOf } from "../program.ts"
import { type App, start } from "../run.ts"
import { standalone } from "../standalone.ts"
import { drive } from "../testing/drive.ts"
import { rehearse } from "../testing/rehearse.ts"
import { stateOf } from "../testing/state-of.ts"
import { reject, type Step } from "../update.ts"
import { sessionCodec } from "./codec.ts"
import {
  type Act,
  expectPlaysAgain,
  limits,
  note,
  noteActs,
  noteSchemas,
  office,
  officeActs,
  officeFlags,
  officeInside,
  officeSchemas,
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
import { shrink } from "./shrink.ts"

/** Runs a program that was started until a state whose view model `fits`, and stops it. */
const runUntil = async <ViewModel>(
  app: App<ViewModel, never>,
  run: Effect.Effect<never>,
  fits: (viewModel: ViewModel) => boolean
) => {
  const reached = new Promise<void>((resolve) => {
    app.subscribe(() => {
      if (fits(app.viewModel())) resolve()
    })
  })
  const running = Effect.runFork(run)
  await reached
  await Effect.runPromise(Fiber.interrupt(running))
}

const counter = program<{ state: number; message: "Up" | "Down" }>().make({
  init: { state: 0 },
  update: (message) => (count) => ({ state: message === "Up" ? count + 1 : count - 1 }),
  makeViewModel: (count) => count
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
    "a parent that reads a value, which it hands down two levels",
    all(
      fc.property(
        officeActs,
        // Its seconds pass every small limit.
        fc.oneof(fc.constant(10_000), limits),
        (acts, limit) => plays(office, sessionCodec(office, officeSchemas), acts, { limit, flags: officeFlags })
      ),
      true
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
      makeViewModel: (state) => state
    })
    const page = program<{ state: object }>().withChildren({ Saver: child(saver) }).make({
      init: { state: {} },
      makeViewModel: (_, children) => children.Saver()
    })
    const app = program<{ state: object; message: { readonly _tag: "Moved" }; command: typeof own }>()
      .withChildren({ Page: child(page) }).make({
        init: { state: {}, commands: [own] },
        update: () => (state) => ({ state }),
        runCommand: () => Effect.succeedSome({ _tag: "Moved" as const }),
        makeViewModel: (_, children) => children.Page()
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
        const session = Opt.getOrThrow(recorder.latest())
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
      makeViewModel: (state) => state
    })
    const recorder = record(told)
    const { tell } = start(recorder.program)
    tell("a")
    tell("b")
    const session = Opt.getOrThrow(recorder.latest())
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
      makeViewModel: (count) => count
    })
    const recorder = record(fragile)
    const { app, run } = start(recorder.program)
    for (const message of ["Up", "Broke", "Up"] as const) app.dispatch(message)
    await Effect.runPromiseExit(run)
    const session = Opt.getOrThrow(recorder.latest())
    expect(session.steps.map(({ outcome }) => outcome)).toEqual(["Applied", "Died"])
    const played = replay(fragile, session)
    expect([played.alike, said(played.died)]).toEqual([true, "broken"])
    expect(played.state).toEqual(Opt.some(1))
  })

  test("a run that dies in its init: the flags, and no step", () => {
    const flagged = program<{ state: number; message: "Clicked"; flags: string }>().make({
      init: (text) => ({ state: text === "" ? defect("no text") : text.length }),
      update: () => (state) => ({ state }),
      makeViewModel: (state) => state
    })
    const recorder = record(flagged)
    start(recorder.program, { flags: "" })
    const session = Opt.getOrThrow(recorder.latest())
    expect(session).toEqual({ _tag: "FromStart", flags: "", steps: [] })
    const played = replay(flagged, session)
    expect([played.alike, said(played.died), played.state]).toEqual([true, "no text", Opt.none()])
  })
})

describe("the session of a run that died is asked for by what it died of", () => {
  const fragile = program<{ state: number; message: "Up" | "Broke" }>().make({
    init: { state: 0 },
    update: (message) => (count) => message === "Broke" ? defect(`broken at ${count}`) : { state: count + 1 },
    makeViewModel: (count) => count
  })
  const messagesOf = Opt.map(({ steps }: Session<typeof fragile>) => steps.map(({ message }) => message))

  test("by its cause, or by a defect of it, whichever start was sent a message last", async () => {
    const recorder = record(fragile)
    const [first, second] = [start(recorder.program), start(recorder.program)]
    first.app.dispatch("Up")
    first.app.dispatch("Broke")
    second.app.dispatch("Broke")
    start(recorder.program).app.dispatch("Up")
    for (const [{ run }, messages] of [[first, ["Up", "Broke"]], [second, ["Broke"]]] as const) {
      const cause = await Effect.runPromise(Effect.flip(Effect.sandbox(run)))
      // Beside what else the application around the run ended with.
      const beside = Cause.combine(Cause.die(new Error("a layer")), cause)
      for (const died of [cause, beside, Cause.squash(cause) as ProgramDefect]) {
        expect(messagesOf(recorder.session(died))).toEqual(Opt.some([...messages]))
      }
    }
    expect(messagesOf(recorder.latest())).toEqual(Opt.some(["Up"]))
  })

  test("by a defect that is told before the run ends, and with nothing that came after it", async () => {
    const recorder = record(counter)
    const { app, run } = start(recorder.program)
    app.dispatch("Up")
    app.die(new Error("a renderer"))
    app.dispatch("Up")
    const cause = await Effect.runPromise(Effect.flip(Effect.sandbox(run)))
    expect(Opt.map(recorder.session(cause), ({ steps }) => steps.length)).toEqual(Opt.some(1))
  })

  test("by whoever its death wakes, on the stack that records it", async () => {
    const recorder = record(counter)
    const { app, run } = start(recorder.program)
    const read: Array<number> = []
    const ended = Effect.runPromiseExit(Effect.onError(run, (cause) =>
      Effect.sync(() => {
        read.push(...Opt.toArray(Opt.map(recorder.session(cause), ({ steps }) => steps.length)))
      })))
    app.dispatch("Up")
    app.die(new Error("a renderer"))
    await ended
    expect(read).toEqual([1])
    // As `runPromise` rejects, too.
    const again = start(recorder.program)
    again.app.die(new Error("a renderer"))
    const thrown = await Effect.runPromise(again.run).then(() => undefined, (rejected: unknown) => rejected)
    expect(Opt.map(recorder.session(thrown as ProgramDefect), ({ steps }) => steps)).toEqual(Opt.some([]))
  })

  test("none of a run that was stopped, of a defect of another program, nor of what its defect wraps", async () => {
    const recorder = record(fragile)
    const other = record(fragile)
    const stopped = await Effect.runPromise(
      Effect.flip(Effect.sandbox(Effect.raceFirst(start(recorder.program).run, Effect.interrupt)))
    )
    const { app, run } = start(other.program)
    app.dispatch("Broke")
    const cause = await Effect.runPromise(Effect.flip(Effect.sandbox(run)))
    const { cause: thrown } = Cause.squash(cause) as ProgramDefect
    for (const died of [stopped, cause, Cause.squash(cause) as ProgramDefect, Cause.die(thrown), Cause.die("a text")]) {
      expect(recorder.session(died)).toEqual(Opt.none())
    }
    expect(Opt.isSome(other.session(cause))).toBe(true)
  })

  // Never called: what a run died of is always given, as the run or React gives it.
  void ((exit: Exit.Exit<never>, thrown: unknown) => {
    const { session } = record(fragile)
    // @ts-expect-error -- with no argument, it would be the session of whichever run
    session()
    // @ts-expect-error -- an exit, whose cause it is that a run died of
    session(exit)
    // @ts-expect-error -- whatever an error boundary is given, which may be no defect of a program
    session(thrown)
    return thrown instanceof ProgramDefect ? session(thrown) : Opt.none()
  })
})

describe("which start the latest session is of", () => {
  test("none before a start, nor of a recorded child of the program that is started", () => {
    const recorder = record(counter)
    expect(recorder.latest()).toEqual(Opt.none())
    const parent = program<{ state: object }>().withChildren({ Counter: child(recorder.program) }).make({
      init: { state: {} },
      makeViewModel: (_, children) => children.Counter()
    })
    const { app } = start(parent)
    app.dispatch({ _tag: "Counter", message: "Up" })
    expect(app.viewModel()).toBe(1)
    expect(recorder.latest()).toEqual(Opt.none())
  })

  test("the latest one, or an earlier one that was sent a message since, as under StrictMode", () => {
    const recorder = record(counter)
    const first = start(recorder.program)
    first.app.dispatch("Up")
    const second = start(recorder.program)
    expect(Opt.getOrThrow(recorder.latest()).steps).toEqual([])
    first.app.dispatch("Up")
    expect(Opt.getOrThrow(recorder.latest()).steps.length).toBe(2)
    second.app.dispatch("Down")
    expect(Opt.getOrThrow(recorder.latest()).steps.map(({ message }) => message)).toEqual(["Down"])
  })

  test("one from another init begins at its state, and awaits the answers to its commands", async () => {
    const recorder = record(note)
    const { app, run } = start({
      ...recorder.program,
      init: { state: { text: "kept", saving: 1, saved: [] }, commands: [{ _tag: "Save", text: "" }] }
    } as unknown as Program<{ state: unknown; viewModel: unknown; message: unknown }>)
    const running = runUntil(app, run, (viewModel) => (viewModel as StateOf<typeof note>).saved.length === 1)
    app.dispatch({ _tag: "Typed", text: "more" })
    await running
    const session = Opt.getOrThrow(recorder.latest())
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
      const session = Opt.getOrThrow(recorder.latest())
      expect(session).toMatchObject({ _tag: "FromState", state: 4 })
      expectPlaysAgain(counter, session, 5)
    }
    // The same of a parent, whose own `init` the library makes.
    const added = watches.update({ _tag: "AddClicked" })(watches.init.state) as Step<StateOf<typeof watches>, never>
    for (const [recorder, given] of from(watches, added.state)) {
      start(given).app.dispatch({ _tag: "Watch", id: 1, message: { _tag: "Toggled" } })
      const session = Opt.getOrThrow(recorder.latest())
      expect(session._tag === "FromState" ? session.state : undefined).toBe(added.state)
      expect(replay(watches, session)).toMatchObject({ alike: true, outcomes: ["Applied"], died: Opt.none() })
    }
  })

  test("none of one from another init that threw, whose state nobody knows, though another started before", async () => {
    const recorder = record(note)
    start(recorder.program, { flags: "a" })
    expect(Opt.isSome(recorder.latest())).toBe(true)
    const { run } = start({ ...recorder.program, init: (_: string) => defect("another init") }, { flags: "a" })
    expect(recorder.latest()).toEqual(Opt.none())
    // Nor is there one by what it died of.
    const cause = await Effect.runPromise(Effect.flip(Effect.sandbox(run)))
    expect(cause.reasons.filter(Cause.isDieReason)).toHaveLength(1)
    expect(recorder.session(cause)).toEqual(Opt.none())
  })

  test("one from another init, whose replay leaves pending what its steps decided, and nothing of its first step", () => {
    const saving = program<{ state: number; message: "Up"; command: "Load" | "Save" }>().make({
      init: { state: 0 },
      update: () => (count) => ({ state: count + 1, commands: ["Save"] }),
      runCommand: () => Effect.succeedNone,
      makeViewModel: (count) => count
    })
    const recorder = record({ ...saving, init: { state: 4, commands: ["Load"] as const } })
    start(recorder.program).app.dispatch("Up")
    const { alike, pending, state } = replay(saving, Opt.getOrThrow(recorder.latest()))
    expect([alike, state, pending]).toEqual([true, Opt.some(5), ["Save"]])
  })
})

describe("a program that reads a value is recorded as it stands alone", () => {
  const [one, other] = [{ who: 1, canEdit: true }, { who: 2, canEdit: false }]
  // The two orders in which a user may write it.
  const orders = (inside: typeof officeInside) => {
    const [first, last] = [record(inside), record(standalone(inside))]
    return [[first.latest, standalone(first.program)], [last.latest, last.program]] as const
  }

  test("whichever of the two is written first, with its first value and each that it was told", () => {
    for (const [latest, recorded] of orders(officeInside)) {
      const { app, tell } = start(recorded, { flags: officeFlags })
      tell({ _tag: "InputChanged", input: other })
      app.dispatch({ _tag: "Floor", message: { _tag: "Front", message: { _tag: "OpenClicked" } } })
      tell({ _tag: "Renamed", name: "south" })
      const session = Opt.getOrThrow(latest())
      expect(session).toEqual({
        _tag: "FromStart",
        flags: officeFlags,
        steps: [
          { message: { _tag: "InputChanged", input: other }, origin: { _tag: "Parent" }, outcome: "Applied" },
          {
            message: { _tag: "Floor", message: { _tag: "Front", message: { _tag: "OpenClicked" } } },
            origin: { _tag: "Dispatch" },
            outcome: "Ignored"
          },
          { message: { _tag: "Renamed", name: "south" }, origin: { _tag: "Parent" }, outcome: "Applied" }
        ]
      })
      const { alike, state } = replay(office, session)
      expect([alike, office.makeViewModel(Opt.getOrThrow(state))]).toEqual([true, app.viewModel()])
    }
  })

  test("from the state that another init gave, settled under the first value", () => {
    const kept = stateOf(office, { input: other, state: "kept" })
    const started = office.external({ _tag: "InputChanged", input: one })(kept).state
    const inside = { ...officeInside, init: (_: string) => ({ state: kept.state }) }
    const [[latestOfFirst, first], [latestOfLast, last]] = orders(inside)
    const elsewhere = record(officeInside)
    for (
      const [latest, recorded] of [
        [latestOfFirst, first],
        [latestOfLast, last],
        [elsewhere.latest, standalone({ ...elsewhere.program, init: inside.init })]
      ] as const
    ) {
      const { app } = start(recorded, { flags: { input: one, flags: "never read" } })
      app.dispatch({ _tag: "Floor", message: { _tag: "DeskAdded", desk: 2 } })
      const session = Opt.getOrThrow(latest())
      expect(session).toMatchObject({ _tag: "FromState", state: started })
      const { alike, state } = replay(office, session)
      expect([alike, office.makeViewModel(Opt.getOrThrow(state))]).toEqual([true, app.viewModel()])
    }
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
    const running = runUntil(app, run, ({ saved }) => saved.length === 2)
    app.dispatch({ _tag: "SaveClicked" })
    await running
    states.push(app.viewModel())
    await Effect.runPromise(drive(given[1], (driver) =>
      Effect.gen(function*() {
        yield* driver.send(() => Opt.some({ _tag: "SaveClicked" as const }))
        states.push(
          yield* driver.waitFor((viewModel) => viewModel.saved.length === 2 ? Opt.some(viewModel) : Opt.none())
        )
      }), { flags: "" }))
    await Effect.runPromise(rehearse(given[2], (rehearsal) =>
      Effect.gen(function*() {
        yield* rehearsal.send(() => Opt.some({ _tag: "SaveClicked" as const }))
        yield* rehearsal.runAll
        states.push(yield* rehearsal.viewModel)
      }), { flags: "" }))
    return { states, sessions: recorders.map(({ latest }) => latest()) }
  }))
  const [recorded, plain] = sessions
  expect(recorded?.states).toEqual(plain?.states as never)
  const [first, ...others] = recorded?.sessions ?? []
  expect(Opt.getOrThrow(first ?? Opt.none()).steps.length).toBe(3)
  for (const other of others) expect(other).toEqual(first as never)
})

test("two commands that are equal, or the very same object, are told apart, though one was decided before the session", async () => {
  const load = { _tag: "Load" } as const
  for (const command of ["Load", load] as const) {
    // The first load answers once the second is under way, which then dies.
    const answered = Deferred.makeUnsafe<void>()
    const lost = Deferred.makeUnsafe<void>()
    const loads = [Deferred.await(answered), Effect.andThen(Deferred.await(lost), Effect.die("no network"))]
    const loading = program<{ state: number; message: "Clicked" | "Moved" | "Loaded"; command: typeof command }>().make(
      {
        init: { state: 0 },
        update: (message) => (state) => ({ state: state + 1, commands: message === "Clicked" ? [command] : [] }),
        runCommand: () => Effect.as(Effect.suspend(() => loads.shift() ?? Effect.void), Opt.some("Loaded" as const)),
        makeViewModel: (state) => state
      }
    )
    const recorder = record(loading, { limit: 2 })
    const { app, run } = start(recorder.program, {
      onApplied: ({ message }) => {
        if (message === "Loaded") Deferred.doneUnsafe(lost, Exit.void)
      }
    })
    for (const message of ["Clicked", "Moved", "Moved", "Clicked"] as const) app.dispatch(message)
    Deferred.doneUnsafe(answered, Exit.void)
    const cause = await Effect.runPromise(Effect.flip(Effect.sandbox(run)))
    const session = Opt.getOrThrow(recorder.session(cause))
    expect(session.steps.map(({ message }) => message)).toEqual(["Clicked", "Loaded"])
    expect(session.steps[1]?.origin).toMatchObject({ _tag: "Command", step: 0 })
    const { alike, pending } = replay(loading, session)
    expect([alike, pending]).toEqual([true, [command]])
  }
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
    makeViewModel: (state) => state
  })
  const recorder = record(sending)
  const { app, run } = start(recorder.program)
  app.dispatch("Clicked")
  app.dispatch("Clicked")
  const thrown = await Effect.runPromise(Effect.sandbox(run).pipe(Effect.flip, Effect.map(Cause.squash)))
  expect(thrown).toBeInstanceOf(ProgramDefect)
  expect(thrown).toHaveProperty("where", "command")
  const played = replay(sending, Opt.getOrThrow(recorder.latest()))
  expect([played.alike, played.died]).toEqual([true, Opt.none()])
  expect(played.pending).toContainEqual({ _tag: "Send", to: 2 })
})

describe("a defect that no replay meets: the replay dies of nothing, and there is no part of it to find", () => {
  type Defect =
    | "a subscription"
    | "onApplied"
    | "onIgnored"
    | "onEvent"
    | "onDied, of a run that a renderer ended"
    | "a renderer, by die"
    | "a listener"
  const broken = () => {
    throw new Error("broken")
  }
  test.each<[Defect, string]>([
    ["a subscription", "subscription"],
    ["onApplied", "onApplied"],
    ["onIgnored", "onIgnored"],
    ["onEvent", "onEvent"],
    ["onDied, of a run that a renderer ended", "onDied"],
    ["a renderer, by die", "render"],
    ["a listener", "render"]
  ])("of %s", async (dies, where) => {
    const clock = program<{ state: number; message: "Up" | "Refused"; key: "clock"; event: "Counted" }>().make({
      init: { state: 0 },
      update: (message) => (count) => message === "Up" ? { state: count + 1, events: ["Counted"] } : reject,
      subscriptions: (count) => count === 1 ? ["clock"] : [],
      listen: () => dies === "a subscription" ? Channel.die(new Error("broken")) : Channel.never,
      makeViewModel: (count) => count
    })
    const recorder = record(clock)
    const { app, run } = start(recorder.program, {
      onEvent: () => dies === "onEvent" ? broken() : undefined,
      ...(dies === "onDied, of a run that a renderer ended" ? { onDied: broken } : {}),
      ...(dies === "onApplied" ? { onApplied: broken } : {}),
      ...(dies === "onIgnored" ? { onIgnored: broken } : {})
    })
    if (dies === "a listener") app.subscribe(broken)
    app.dispatch("Up")
    app.dispatch("Refused")
    if (dies === "a renderer, by die" || dies === "onDied, of a run that a renderer ended") {
      app.die(new Error("broken"))
    }
    const { reasons } = await Effect.runPromise(Effect.flip(Effect.sandbox(run)))
    expect(reasons.at(-1)).toHaveProperty("defect.where", where)
    const session = Opt.getOrThrow(recorder.latest())
    expect(session.steps.length).toBeGreaterThan(0)
    const { alike, died } = replay(clock, session)
    expect([alike, died]).toEqual([true, Opt.none()])
    expect(shrink(clock, session)).toEqual(Opt.none())
  })
})

test("with no limit given, a session holds 10,000 messages, and is cut by the one after them", () => {
  const recorder = record(counter)
  const { app } = start(recorder.program)
  for (let sent = 0; sent < 10_000; sent++) app.dispatch("Up")
  const { _tag, steps } = Opt.getOrThrow(recorder.latest())
  expect([_tag, steps.length]).toEqual(["FromStart", 10_000])
  app.dispatch("Up")
  const cut = Opt.getOrThrow(recorder.latest())
  expect([cut._tag, cut.steps.length]).toEqual(["FromState", 5001])
})

test("a limit that is no whole number from 1 is refused", () => {
  for (const limit of [0, -1, 2.5, Number.NaN, Infinity]) {
    expect(() => record(counter, { limit })).toThrow("give a whole number of messages, from 1")
  }
})
