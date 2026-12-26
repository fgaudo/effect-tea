// The contract of the testing tools: one program and its inputs given alike to each tool and to the run.
import { describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Channel from "effect/Channel"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Hash from "effect/Hash"
import * as Logger from "effect/Logger"
import * as Metric from "effect/Metric"
import * as Opt from "effect/Option"
import * as Scheduler from "effect/Scheduler"
import type * as Scope from "effect/Scope"
import type * as Tracer from "effect/Tracer"
import { childById, program } from "../compose.ts"
import { ProgramDefect } from "../defect.ts"
import type { Applied, Ignored } from "../engine.ts"
import type { Program } from "../program.ts"
import { type Recorder, recorderKey } from "../recording.ts"
import { type App, start } from "../run.ts"
import { standalone } from "../standalone.ts"
import { reject, type Update } from "../update.ts"
import { applyAll } from "./apply-all.ts"
import { drive } from "./drive.ts"
import { rehearse } from "./rehearse.ts"

// The same program and the same inputs, given to each testing tool and to the run (through `drive`): where the
// engine is deterministic, they must end in the same place.

// A draft saved by `Store`, whose answer waits for `answer`; while it saves, a subscription ticks once.
type Draft = Readonly<{ text: string; isSaving: boolean; saved: ReadonlyArray<string>; ticks: number }>
type Edit =
  | Readonly<{ _tag: "Typed"; text: string }>
  | Readonly<{ _tag: "Save" }>
  | Readonly<{ _tag: "Cancel" }>
  | Readonly<{ _tag: "Stored"; text: string }>
  | Readonly<{ _tag: "Tick" }>
type Store = Readonly<{ _tag: "Store"; text: string }>

const edit: Update<Draft, Edit, Store> = (message) => (draft) => {
  switch (message._tag) {
    case "Typed":
      return draft.isSaving ? reject : { state: { ...draft, text: message.text } }
    case "Save":
      return draft.isSaving || draft.text === ""
        ? reject
        : { state: { ...draft, isSaving: true }, commands: [{ _tag: "Store", text: draft.text }] }
    case "Cancel":
      return draft.isSaving ? { state: { ...draft, isSaving: false } } : reject
    case "Stored":
      return draft.isSaving ? { state: { ...draft, isSaving: false, saved: [...draft.saved, message.text] } } : reject
    case "Tick":
      return draft.isSaving ? { state: { ...draft, ticks: draft.ticks + 1 } } : reject
  }
}

type DraftViewModel = Readonly<{
  draft: Draft
  type: (text: string) => Opt.Option<Edit>
  save: Opt.Option<Edit>
  cancel: Opt.Option<Edit>
}>

const empty: Draft = { text: "", isSaving: false, saved: [], ticks: 0 }

const draftProgram = (
  answer: Effect.Effect<void>,
  ticking: boolean
): Program<{ state: Draft; viewModel: DraftViewModel; message: Edit; command: Store; key: "ticks" }> => ({
  init: { state: empty },
  update: edit,
  runCommand: ({ text }) => Effect.as(answer, Opt.some<Edit>({ _tag: "Stored", text })),
  subscriptions: (draft) => ticking && draft.isSaving ? ["ticks" as const] : [],
  listen: () => Channel.succeed<Edit>({ _tag: "Tick" }).pipe(Channel.concatWith(() => Channel.never)),
  makeViewModel: (draft) => ({
    draft,
    type: (text) => draft.isSaving ? Opt.none() : Opt.some({ _tag: "Typed", text }),
    save: draft.isSaving || draft.text === "" ? Opt.none() : Opt.some({ _tag: "Save" }),
    cancel: draft.isSaving ? Opt.some({ _tag: "Cancel" }) : Opt.none()
  })
})

const idle = ({ draft }: DraftViewModel) => draft.isSaving ? Opt.none() : Opt.some(draft)

// Waits for a view model that `select` maps to `Some`, the current one or a later one, as a listener reads them.
const until = <ViewModel, Message, A>(
  app: App<ViewModel, Message>,
  select: (viewModel: ViewModel) => Opt.Option<A>
): Effect.Effect<A> =>
  Effect.callback<A>((resume) => {
    const look = () => {
      const found = select(app.viewModel())
      if (Opt.isNone(found)) return
      stop()
      resume(Effect.succeed(found.value))
    }
    const stop = app.subscribe(look)
    look()
    return Effect.sync(stop)
  })

// Sends the message that a view model shows, the current one or a later one, as a control drawn from that view model
// would.
const sendFrom = <ViewModel, Message>(
  app: App<ViewModel, Message>,
  select: (viewModel: ViewModel) => Opt.Option<Message>
) => Effect.flatMap(until(app, select), (message) => Effect.sync(() => app.dispatch(message)))

/**
 * Starts the program and races its run with `scenario`, given the handle, and returns what `onApplied` and `onIgnored`
 * heard. A defect that the run meets once the scenario has ended is dropped: no scenario given to it rests on one.
 */
const recorded = Effect.fnUntraced(function*<A>(
  program: ReturnType<typeof draftProgram>,
  scenario: (app: App<DraftViewModel, Edit>) => Effect.Effect<A>,
  // Told the count of the messages ignored so far, each time one is.
  told: (ignored: number) => undefined = () => undefined
) {
  const applied: Array<Applied<Draft, Edit, Store>> = []
  const ignored: Array<Ignored<Draft, Edit>> = []
  const { app, run } = start(program, {
    onApplied: (heard) => void applied.push(heard),
    onIgnored: (heard) => told(ignored.push(heard))
  })
  const result = yield* Effect.raceFirst(run, scenario(app))
  return { result, applied, ignored }
})

// The two that play a program: the run, through `drive`, and `rehearse`. A scenario written for one of them is given to
// the other where it can play it, so that a scenario found in one reaches the other.
type Tool = "the run" | "rehearse"

/**
 * One test for each of the run and `rehearse`, playing the same scenario, with one expectation of what each play ended
 * with. Where `rehearse` cannot play the scenario, it is given, in place of its play, why.
 */
const eachTool = <A>(
  name: (tool: Tool) => string,
  plays: { readonly [tool in Tool]: Effect.Effect<unknown, unknown> | string },
  ended: (exit: Exit.Exit<unknown, unknown>) => A,
  expected: A
) => {
  for (const tool of ["the run", "rehearse"] as const) {
    const play = plays[tool]
    if (typeof play === "string") continue
    test(name(tool), async () => {
      expect(ended(await Effect.runPromiseExit(play))).toEqual(expected)
    })
  }
}

// The name of a test of what the run dies of, and each tool fails on.
const dies = (how: string) => (tool: Tool) =>
  tool === "the run" ? `the run dies ${how}` : `${tool} fails, as the run dies, ${how}`

// What a play that succeeds ended with, or its failure, said.
const valueOf = (exit: Exit.Exit<unknown, unknown>) =>
  Exit.isSuccess(exit) ? exit.value : String(Cause.squash(exit.cause))

// What a play ended with, reason by reason: the site of each defect of the program, and the tag of each other reason.
// A play that succeeds has none.
const reasonsOf = (exit: Exit.Exit<unknown, unknown>): ReadonlyArray<unknown> =>
  Exit.isFailure(exit)
    ? exit.cause.reasons.map((reason) =>
      Cause.isDieReason(reason) && reason.defect instanceof ProgramDefect ? reason.defect.where : reason._tag
    )
    : []

describe("the testing tools and the run, on the same program and inputs", () => {
  test("a session the run records with onApplied plays again with applyAll, step by step", async () => {
    const { applied } = await Effect.runPromise(
      recorded(
        draftProgram(Effect.void, true),
        Effect.fnUntraced(function*(app) {
          yield* sendFrom(app, ({ type }) => type("a"))
          yield* sendFrom(app, ({ save }) => save)
          yield* until(app, ({ draft }) => draft.saved.length === 1 ? Opt.some(draft) : Opt.none())
        })
      )
    )
    const replayed = applied.map((_, index) =>
      applyAll(edit, applied.slice(0, index + 1).map(({ message }) => message), empty)
    )
    expect(replayed.map(({ state }) => state)).toEqual(applied.map(({ after }) => after))
    expect(replayed.at(-1)?.commands).toEqual(applied.flatMap(({ commands }) => commands))
  })

  test("rehearse and the run end in the same state and ignore the same messages, a late answer and a tick included", async () => {
    const program = draftProgram(Effect.void, true)
    const rehearsed = await Effect.runPromise(rehearse(
      program,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(({ type }) => type("a"))
        yield* rehearsal.send(({ save }) => save)
        yield* rehearsal.hear((key) => key === "ticks", { _tag: "Tick" })
        yield* rehearsal.send(({ cancel }) => cancel)
        yield* rehearsal.run(() => true)
        return { state: yield* rehearsal.state, ignored: yield* rehearsal.ignored }
      })
    ))
    const answer = await Effect.runPromise(Deferred.make<void>())
    const allIgnored = await Effect.runPromise(Deferred.make<void>())
    const { result, ignored } = await Effect.runPromise(
      recorded(
        draftProgram(Deferred.await(answer), true),
        Effect.fnUntraced(function*(app) {
          yield* sendFrom(app, ({ type }) => type("a"))
          yield* sendFrom(app, ({ save }) => save)
          yield* until(app, ({ draft }) => draft.ticks === 1 ? Opt.some(draft) : Opt.none())
          yield* sendFrom(app, ({ cancel }) => cancel)
          const cancelled = yield* until(app, idle)
          yield* Deferred.succeed(answer, undefined)
          // The late answer is ignored, so no view model shows it: `onIgnored` tells. Bounded, so that a run that
          // ignores fewer than `rehearse` still ends.
          yield* Effect.timeoutOption(Deferred.await(allIgnored), "1 second")
          return cancelled
        }),
        (count) => void (count === rehearsed.ignored.length && Deferred.doneUnsafe(allIgnored, Exit.void))
      )
    )
    expect(result).toEqual(rehearsed.state)
    expect(ignored.map(({ message }) => message)).toEqual([...rehearsed.ignored])
  })
})

// A panel that its parent locks: a text typed, a save, and the role that the parent tells before the answer of the save
// and after it. Each tool lists the events that the run gives `onEvent`.
describe("whoever starts a program, its parent, in the run and in each tool that has one", () => {
  type Panel = Readonly<{ name: string; canEdit: boolean; isSaving: boolean }>
  type PanelMessage = Readonly<{ _tag: "Typed"; value: string }> | Readonly<{ _tag: "SaveClicked" | "Stored" }>
  type Role = Readonly<{ _tag: "RoleChanged"; canEdit: boolean }>
  type PanelEvent = Readonly<{ _tag: "Saved"; name: string }> | Readonly<{ _tag: "Locked" }>
  const panel = (answer: Effect.Effect<void> = Effect.void) =>
    program<{ state: Panel; message: PanelMessage; command: "Store"; external: Role; event: PanelEvent }>().make({
      init: { state: { name: "", canEdit: true, isSaving: false } },
      update: (message) => (state) => {
        switch (message._tag) {
          case "Typed":
            return state.canEdit ? { state: { ...state, name: message.value } } : reject
          case "SaveClicked":
            return state.canEdit && !state.isSaving
              ? { state: { ...state, isSaving: true }, commands: ["Store"] }
              : reject
          case "Stored":
            return { state: { ...state, isSaving: false }, events: [{ _tag: "Saved", name: state.name }] }
        }
      },
      external: ({ canEdit }) => (state) => {
        if (state.name === "broken") throw new Error("a rule of the panel")
        return { state: { ...state, canEdit }, ...(canEdit ? {} : { events: [{ _tag: "Locked" }] }) }
      },
      runCommand: () => Effect.as(answer, Opt.some({ _tag: "Stored" } as const)),
      makeViewModel: (state) => state
    })
  const typing = (value: string) => () => Opt.some<PanelMessage>({ _tag: "Typed", value })
  const saving = () => Opt.some<PanelMessage>({ _tag: "SaveClicked" })
  const role = (canEdit: boolean): Role => ({ _tag: "RoleChanged", canEdit })
  const saved = ({ isSaving }: Panel) => isSaving ? Opt.none() : Opt.some(isSaving)
  const expected: Readonly<{ viewModel: Panel; events: Array<PanelEvent> }> = {
    viewModel: { name: "Ada", canEdit: true, isSaving: false },
    events: [{ _tag: "Locked" }, { _tag: "Saved", name: "Ada" }]
  }

  // The run, with what `onEvent` and `onApplied` hear.
  const played = Effect.gen(function*() {
    const answer = Deferred.makeUnsafe<void>()
    const events: Array<PanelEvent> = []
    const applied: Array<Applied<Panel, PanelMessage | Role, "Store">> = []
    const { app, run, tell } = start(panel(Deferred.await(answer)), {
      onEvent: (event) => void events.push(event),
      onApplied: (heard) => void applied.push(heard)
    })
    yield* Effect.raceFirst(
      run,
      Effect.gen(function*() {
        yield* sendFrom(app, typing("Ada"))
        yield* sendFrom(app, saving)
        tell(role(false))
        app.dispatch({ _tag: "Typed", value: "late" })
        yield* Deferred.succeed(answer, undefined)
        yield* until(app, saved)
        tell(role(true))
      })
    )
    return { viewModel: app.viewModel(), events, applied }
  })

  test("the run, drive and rehearse, told alike, end in the same state and raise the same events", async () => {
    const run = await Effect.runPromise(played)
    const answer = Deferred.makeUnsafe<void>()
    const driven = await Effect.runPromise(drive(
      panel(Deferred.await(answer)),
      Effect.fnUntraced(function*(driver) {
        yield* driver.send(typing("Ada"))
        yield* driver.send(saving)
        yield* driver.tell(role(false))
        driver.dispatch({ _tag: "Typed", value: "late" })
        yield* Deferred.succeed(answer, undefined)
        yield* driver.waitFor(saved)
        yield* driver.tell(role(true))
        return { viewModel: yield* driver.viewModel, events: yield* driver.events }
      })
    ))
    const rehearsed = await Effect.runPromise(rehearse(
      panel(),
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(typing("Ada"))
        yield* rehearsal.send(saving)
        yield* rehearsal.tell(role(false))
        yield* rehearsal.runAll
        yield* rehearsal.tell(role(true))
        return { viewModel: yield* rehearsal.viewModel, events: yield* rehearsal.events }
      })
    ))
    expect({ viewModel: run.viewModel, events: run.events }).toEqual(expected)
    expect(driven).toEqual(expected)
    expect(rehearsed).toEqual(expected)
  })

  test("a recorder hears the same of the run, of drive and of rehearse, each answer with the command that asked for it", async () => {
    // Each message with its sender. The command of an answer is the very one that a step before it decided.
    const recording = () => {
      const lines: Array<string> = []
      const decided: Array<unknown> = []
      const recorder: Recorder = () => ({
        hears: ({ arrived, message, source }) => {
          const step = Opt.getOrUndefined(arrived)
          if (step?._tag === "Applied") decided.push(...step.decided)
          const from = source._tag === "Command" ? `${source._tag} ${decided.indexOf(source)}` : source._tag
          lines.push(`${(message as Edit | Role)._tag} from ${from}: ${step?._tag ?? "nothing"}`)
        },
        dies: () => undefined
      })
      return { lines, recorder }
    }
    const ofRun = recording()
    const ofDrive = recording()
    const ofRehearse = recording()
    const drafting = ({ recorder }: ReturnType<typeof recording>) => ({
      ...draftProgram(Effect.void, false),
      [recorderKey]: recorder
    })
    const typing = (text: string) => ({ draft }: DraftViewModel) =>
      draft.isSaving ? Opt.none() : Opt.some<Edit>({ _tag: "Typed", text })
    const storing = ({ save }: DraftViewModel) => save
    const saved = (times: number) => ({ draft }: DraftViewModel) =>
      draft.saved.length === times ? Opt.some(draft) : Opt.none()
    const { app, run } = start(drafting(ofRun))
    await Effect.runPromise(Effect.raceFirst(
      run,
      Effect.gen(function*() {
        for (const [at, text] of ["Ada", "Bob"].entries()) {
          yield* sendFrom(app, typing(text))
          yield* sendFrom(app, storing)
          yield* until(app, saved(at + 1))
        }
      })
    ))
    await Effect.runPromise(drive(
      drafting(ofDrive),
      Effect.fnUntraced(function*(driver) {
        for (const [at, text] of ["Ada", "Bob"].entries()) {
          yield* driver.send(typing(text))
          yield* driver.send(storing)
          yield* driver.waitFor(saved(at + 1))
        }
      })
    ))
    await Effect.runPromise(rehearse(
      drafting(ofRehearse),
      Effect.fnUntraced(function*(rehearsal) {
        for (const text of ["Ada", "Bob"]) {
          yield* rehearsal.send(typing(text))
          yield* rehearsal.send(storing)
          yield* rehearsal.runAll
        }
      })
    ))
    const heard = [0, 1].flatMap((at) => [
      "Typed from Dispatch: Applied",
      "Save from Dispatch: Applied",
      `Stored from Command ${at}: Applied`
    ])
    expect(ofRun.lines).toEqual(heard)
    expect(ofDrive.lines).toEqual(heard)
    expect(ofRehearse.lines).toEqual(heard)
  })

  test("a recorder is told of each defect that the run, drive and rehearse die of, the very ones of their cause", async () => {
    const recording = () => {
      const died: Array<unknown> = []
      const recorder: Recorder = () => ({ hears: () => undefined, dies: (defect) => void died.push(defect) })
      // The command dies of two defects at once: its own, and that of what it releases.
      const breaking: Program<{ state: number; viewModel: number; message: "Break"; command: "break" }> = {
        init: { state: 0 },
        update: () => (state) => ({ state: state + 1, commands: ["break"] }),
        runCommand: () =>
          Effect.scoped(Effect.andThen(Effect.addFinalizer(() => Effect.die("releasing")), Effect.die("running"))),
        subscriptions: () => [],
        makeViewModel: (state) => state
      }
      return { died, breaking: { ...breaking, [recorderKey]: recorder } }
    }
    const sending = () => Opt.some("Break" as const)
    const plays = {
      "the run": ({ breaking }: ReturnType<typeof recording>) => {
        const { app, run } = start(breaking)
        app.dispatch("Break")
        return run
      },
      drive: ({ breaking }: ReturnType<typeof recording>) =>
        drive(breaking, (driver) => Effect.andThen(driver.send(sending), Effect.never)),
      rehearse: ({ breaking }: ReturnType<typeof recording>) =>
        rehearse(breaking, (rehearsal) => Effect.andThen(rehearsal.send(sending), rehearsal.runAll))
    }
    for (const [tool, play] of Object.entries(plays)) {
      const told = recording()
      const exit = await Effect.runPromiseExit(play(told))
      const defects = Exit.isFailure(exit)
        ? exit.cause.reasons.flatMap((reason) => Cause.isDieReason(reason) ? [reason.defect] : [])
        : []
      expect([tool, new Set(defects.map((defect) => (defect as ProgramDefect).cause))]).toEqual([
        tool,
        new Set(["running", "releasing"])
      ])
      expect([tool, told.died.length, told.died.every((defect, at) => defect === defects[at])]).toEqual([tool, 2, true])
    }
  })

  // As the doc comment of `applyAll` says: what the parent told is folded by `external`, the rest by `update`.
  test("a session that holds what the parent told plays again with applyAll, one message at a time", async () => {
    const { applied, viewModel } = await Effect.runPromise(played)
    const { external, init, update } = panel()
    const states = [init.state]
    for (const { message } of applied) {
      const from = states.at(-1) ?? init.state
      const { state } = message._tag === "RoleChanged"
        ? applyAll(external, [message], from)
        : applyAll(update, [message], from)
      states.push(state)
    }
    expect(states.slice(1)).toEqual(applied.map(({ after }) => after))
    expect(states.at(-1)).toEqual(viewModel)
    expect(applied.map(({ origin }) => origin._tag)).toEqual([
      "Dispatch",
      "Dispatch",
      "Parent",
      "Command",
      "Parent"
    ])
  })

  test("an external that throws is a defect in update, in the run, in drive and in rehearse", async () => {
    const { app, run, tell } = start(panel(), { onEvent: () => undefined })
    app.dispatch({ _tag: "Typed", value: "broken" })
    tell(role(false))
    const breaking = { init: { state: { name: "broken", canEdit: true, isSaving: false } } }
    const driven = drive(
      { ...panel(), ...breaking },
      (driver) => Effect.andThen(driver.tell(role(false)), Effect.never)
    )
    const rehearsed = rehearse({ ...panel(), ...breaking }, (rehearsal) => rehearsal.tell(role(false)))
    for (const play of [run, driven, rehearsed]) {
      const exit = await Effect.runPromiseExit(play)
      expect(reasonsOf(exit)).toEqual(["update"])
      expect(String(Exit.isFailure(exit) && Cause.squash(exit.cause))).toContain("on RoleChanged")
    }
  })
})

// A board that reads a role, whose rows are there for an editor alone, each loaded by a command: whoever starts it gives
// it the role, before the answers and after them.
describe("a program that reads a value, standing alone, in the run and in each tool", () => {
  type Row = Readonly<{ id: number; isLoaded: boolean }>
  type Role = "guest" | "editor"
  const boardOf = (answer: Effect.Effect<void> = Effect.void) => {
    const row = program<{ state: Row; message: "Loaded"; command: "Load"; flags: number; input: Role }>().make({
      init: (id) => ({ state: { id, isLoaded: false }, commands: ["Load"] }),
      update: () => (state) => ({ state: { ...state, isLoaded: true } }),
      runCommand: () => Effect.as(answer, Opt.some("Loaded" as const)),
      makeViewModel: (state, role) => ({ ...state, role })
    })
    const board = program<{ state: ReadonlyArray<number>; message: number; input: Role }>().withChildren({
      Row: childById(row, {
        flags: (ids, role) => role === "guest" ? [] : ids.map((id) => [id, id] as const),
        input: (_, role) => role
      })
    }).make({
      init: () => ({ state: [1] }),
      update: (id) => (ids) => ({ state: [...ids, id] }),
      makeViewModel: (ids, children, role) => role === "guest" ? [] : ids.map((id) => children.Row(id))
    })
    return standalone(board)
  }
  type ViewModel = ReturnType<ReturnType<typeof boardOf>["makeViewModel"]>
  const flags = { input: "guest" as Role }
  const given = (input: Role) => ({ _tag: "InputChanged", input }) as const
  const adding = () => Opt.some(2)
  const loaded = (rows: ViewModel) =>
    rows.length === 2 && rows.every((row) => row.isLoaded) ? Opt.some(rows) : Opt.none()
  const shown: ViewModel = [{ id: 1, isLoaded: true, role: "editor" }, { id: 2, isLoaded: true, role: "editor" }]

  test("the run, drive and rehearse, given the same values, come to the same view models, and a rehearsal answers no row that a value dropped", async () => {
    const answer = Deferred.makeUnsafe<void>()
    const { app, run, tell } = start(boardOf(Deferred.await(answer)), { flags })
    const ran = await Effect.runPromise(Effect.raceFirst(
      run,
      Effect.gen(function*() {
        const guest = app.viewModel()
        tell(given("editor"))
        tell(given("guest"))
        tell(given("editor"))
        app.dispatch(2)
        yield* Deferred.succeed(answer, undefined)
        return [guest, yield* until(app, loaded)]
      })
    ))
    const driven = await Effect.runPromise(drive(
      boardOf(),
      Effect.fnUntraced(function*(driver) {
        const guest = yield* driver.viewModel
        yield* driver.tell(given("editor"))
        yield* driver.tell(given("guest"))
        yield* driver.tell(given("editor"))
        yield* driver.send(adding)
        return [guest, yield* driver.waitFor(loaded)]
      }),
      { flags }
    ))
    const rehearsed = await Effect.runPromise(rehearse(
      boardOf(),
      Effect.fnUntraced(function*(rehearsal) {
        const guest = yield* rehearsal.viewModel
        yield* rehearsal.tell(given("editor"))
        yield* rehearsal.tell(given("guest"))
        yield* rehearsal.tell(given("editor"))
        yield* rehearsal.send(adding)
        // The first answer is of the row that the second value dropped.
        yield* rehearsal.run(() => true)
        const dropped = yield* rehearsal.viewModel
        yield* rehearsal.runAll
        return [guest, yield* rehearsal.viewModel, dropped.map((row) => row.isLoaded)]
      }),
      { flags }
    ))
    expect([ran, driven]).toEqual([[[], shown], [[], shown]])
    expect(rehearsed).toEqual([[], shown, [false, false]])
  })
})

// A command sees the span of whoever runs the program as an external one, in the run and in each tool, where that is the
// scenario's (`underExternalSpan` in `shell.ts`): that span keeps nothing of what a command
// logs, and is the parent of the spans that a command opens.
describe("what the commands log, under a span of whoever runs the program", () => {
  type Count = Readonly<{ count: number }>
  const times = 3
  const logging = (
    parents: Array<string>
  ): Program<{ state: Count; viewModel: Count; message: "Next"; command: "Go" }> => ({
    init: { state: { count: 0 }, commands: ["Go"] },
    update: () => ({ count }) => ({ state: { count: count + 1 }, commands: count + 1 < times ? ["Go"] : [] }),
    // Logs outside a span of its own, where the span is the one it is given, then opens one.
    runCommand: () =>
      Effect.logInfo("Go").pipe(
        Effect.andThen(
          Effect.orDie(Effect.currentSpan).pipe(
            Effect.map((span) => void parents.push(span.parent._tag === "Some" ? span.parent.value.spanId : "")),
            Effect.withSpan("Go")
          )
        ),
        Effect.as(Opt.some<"Next">("Next"))
      ),
    subscriptions: () => [],
    makeViewModel: (state) => state
  })
  // Plays under a span, and gives how many logs that span kept, and whether it is the parent of each span a command
  // opened.
  const under = Effect.fnUntraced(
    function*(play: (program: ReturnType<typeof logging>) => Effect.Effect<unknown, unknown>) {
      const parents: Array<string> = []
      yield* play(logging(parents))
      const caller = yield* Effect.orDie(Effect.currentSpan)
      return {
        kept: (caller as Tracer.NativeSpan).events.length,
        parents: parents.map((parent) => parent === caller.spanId)
      }
    },
    Effect.withSpan("caller"),
    Effect.provide(Logger.layer([Logger.tracerLogger]))
  )
  eachTool(
    (tool) =>
      tool === "the run"
        ? "the run keeps none of it in that span, which is the parent of the spans they open"
        : `${tool} keeps none of it in that span, which is the parent of the spans they open, as in the run`,
    {
      "the run": under((program) =>
        drive(program, (driver) => driver.waitFor(({ count }) => count === times ? Opt.some(count) : Opt.none()))
      ),
      rehearse: under((program) => rehearse(program, (rehearsal) => rehearsal.runAll))
    },
    valueOf,
    { kept: 0, parents: [true, true, true] }
  )
})

describe("the order of the answers of commands started together", () => {
  // `Go` starts `A` and `B`; `A`'s answer starts `C`. Every command answers at once, and `update` writes down the
  // order in which the answers arrive.
  type Order = Readonly<{ heard: ReadonlyArray<string> }>
  type Answer = Readonly<{ _tag: "Go" }> | Readonly<{ _tag: "Answered"; by: string }>
  const ordered: Program<{ state: Order; viewModel: Order; message: Answer; command: string }> = {
    init: { state: { heard: [] } },
    update: (message) => ({ heard }) =>
      message._tag === "Go"
        ? { state: { heard }, commands: ["A", "B"] }
        : { state: { heard: [...heard, message.by] }, commands: message.by === "A" ? ["C"] : [] },
    runCommand: (command) => Effect.succeedSome<Answer>({ _tag: "Answered", by: command }),
    subscriptions: () => [],
    makeViewModel: (order) => order
  }

  // `rehearse` runs the oldest pending command first.
  eachTool(
    (tool) => `${tool} hears commands that answer at once as they end, before the commands their answers start`,
    {
      "the run": drive(
        ordered,
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(() => Opt.some({ _tag: "Go" }))
          return yield* driver.waitFor(({ heard }) => heard.length === 3 ? Opt.some(heard) : Opt.none())
        })
      ),
      rehearse: rehearse(
        ordered,
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.send(() => Opt.some({ _tag: "Go" }))
          yield* rehearsal.runAll
          return (yield* rehearsal.state).heard
        })
      )
    },
    valueOf,
    ["A", "B", "C"]
  )
})

describe("a subscription that sends A, then ends with B", () => {
  // `rehearse` runs no subscription.
  // Listens under `k` while `listening`; `Stop` and `Listen` make the key go away and come back.
  type Log = Readonly<{ heard: ReadonlyArray<string>; listening: boolean }>
  type Said = "A" | "B" | "Stop" | "Listen"
  const said: Program<{ state: Log; viewModel: Log; message: Said; key: "k" }> = {
    init: { state: { heard: [], listening: true } },
    update: (message) => (log) =>
      message === "Stop" || message === "Listen"
        ? { state: { ...log, listening: message === "Listen" } }
        : { state: { ...log, heard: [...log.heard, message] } },
    subscriptions: ({ listening }) => listening ? ["k" as const] : [],
    listen: () => Channel.succeed<Said>("A").pipe(Channel.concatWith(() => Channel.end<Said>("B"))),
    makeViewModel: (log) => log
  }

  test("in the run, it is heard once to its end, under a key that stays, and again once its key comes back", async () => {
    const heard = await Effect.runPromise(drive(
      said,
      Effect.fnUntraced(function*(driver) {
        yield* driver.waitFor(({ heard }) => heard.length === 2 ? Opt.some(heard) : Opt.none())
        // A window of absence, once both are heard: long enough for a subscription that started again to be heard.
        yield* Effect.sleep("50 millis")
        yield* driver.send(() => Opt.some("Stop"))
        yield* driver.send(() => Opt.some("Listen"))
        return yield* driver.waitFor(({ heard }) => heard.length >= 4 ? Opt.some(heard) : Opt.none())
      })
    ))
    expect(heard).toEqual(["A", "B", "A", "B"])
  })
})

describe("how a stopped subscription ends", () => {
  // `rehearse` runs no subscription.
  // Listening under `ticks` until the first `Tick`, which makes the key go away; the subscription tells `ended` how
  // it ended, as a release that reads its exit sees it.
  type Listening = Readonly<{ listening: boolean }>
  type Listener = Program<{ state: Listening; viewModel: Listening; message: "Tick"; key: "ticks" }>
  const listener = (ended: Deferred.Deferred<string>): Listener => ({
    init: { state: { listening: true } },
    update: () => () => ({ state: { listening: false } }),
    subscriptions: ({ listening }) => listening ? ["ticks" as const] : [],
    listen: () =>
      Channel.succeed<"Tick">("Tick").pipe(
        Channel.concatWith(() => Channel.never),
        Channel.onExit((exit) =>
          Deferred.succeed(
            ended,
            Exit.isSuccess(exit) ? "ended" : Cause.hasInterruptsOnly(exit.cause) ? "interrupted" : "failed"
          )
        )
      ),
    makeViewModel: (listening) => listening
  })

  test("in the run, the subscription whose key went away is interrupted", async () => {
    const end = await Effect.runPromise(Effect.gen(function*() {
      const ended = yield* Deferred.make<string>()
      return yield* drive(listener(ended), () => Deferred.await(ended))
    }))
    expect(end).toBe("interrupted")
  })

  // The run interrupted by whoever runs it keeps such a defect in its cause ("a subscription that dies while an
  // interrupted run releases it is in the cause", `run.test.ts`); `drive` stops the run when the scenario ends.
  test("drive fails, as the run dies, on a defect of what a subscription releases when the scenario ends", async () => {
    const dying: Listener = {
      ...listener(Deferred.makeUnsafe<string>()),
      update: () => (state) => ({ state }),
      subscriptions: () => ["ticks" as const],
      listen: () =>
        Channel.succeed<"Tick">("Tick").pipe(
          Channel.concatWith(() => Channel.never),
          Channel.onExit(() => Effect.die("release"))
        )
    }
    const exit = await Effect.runPromiseExit(drive(dying, (driver) => driver.viewModel))
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    expect(defect instanceof ProgramDefect && defect.where === "subscription" && defect.cause).toBe("release")
  })

  // `Stop` makes the key go away; the subscription ticks once, then waits, and dies as it releases what it holds.
  type Stopping = Program<{ state: Listening; viewModel: Listening; message: "Tick" | "Stop"; key: "ticks" }>
  const stopping: Stopping = {
    init: { state: { listening: true } },
    update: (message) => (state) => message === "Stop" ? { state: { listening: false } } : { state },
    subscriptions: ({ listening }) => listening ? ["ticks" as const] : [],
    listen: () =>
      Channel.succeed<"Tick" | "Stop">("Tick").pipe(
        Channel.concatWith(() => Channel.never),
        Channel.onExit(() => Effect.die("release"))
      ),
    makeViewModel: (listening) => listening
  }
  // Each reason of the cause: the defect a `ProgramDefect` holds, or the tag of what is not a defect.
  const reasonsOf = (exit: Exit.Exit<unknown, unknown>) =>
    Exit.isFailure(exit)
      ? exit.cause.reasons.map((reason) =>
        Cause.isDieReason(reason) && reason.defect instanceof ProgramDefect ? reason.defect.cause : reason._tag
      )
      : []

  test("in the run, a defect of what a stopped subscription releases is all the cause holds", async () => {
    const exit = await Effect.runPromiseExit(drive(
      stopping,
      Effect.fnUntraced(function*(driver) {
        yield* driver.send(() => Opt.some("Stop"))
        return yield* Effect.never
      })
    ))
    expect(reasonsOf(exit)).toEqual(["release"])
  })

  // `Stop` starts `Note` too: the step whose release dies goes on whole, its state written and its commands started,
  // until the end of the run stops its fiber of effects, which may come before they start. The run's renderer is
  // stopped first, so `onApplied` is what shows it.
  const noting: Program<
    { state: Listening; viewModel: Listening; message: "Tick" | "Stop"; command: "Note"; key: "ticks" }
  > = {
    ...stopping,
    update: (message) => (state) =>
      message === "Stop" ? { state: { listening: false }, commands: ["Note"] } : { state },
    runCommand: () => Effect.succeedNone
  }

  test("in the run, the message whose release dies is applied whole, with its commands", async () => {
    const applied: Array<unknown> = []
    const ticked = Deferred.makeUnsafe<void>()
    const { app, run } = start(noting, {
      onApplied: ({ message, after, commands }) => {
        if (message === "Tick") Deferred.doneUnsafe(ticked, Exit.void)
        else applied.push({ after, commands })
      }
    })
    // `Stop` once the subscription runs, so that it has something to release.
    const exit = await Effect.runPromiseExit(Effect.raceFirst(
      run,
      Deferred.await(ticked).pipe(Effect.andThen(Effect.sync(() => app.dispatch("Stop"))), Effect.andThen(Effect.never))
    ))
    expect(reasonsOf(exit)).toEqual(["release"])
    expect(applied).toEqual([{ after: { listening: false }, commands: ["Note"] }])
  })

  // What the subscription releases tells `releasing`, then waits until the test has seen the state `Stop` left: the
  // run makes a state current before it stops the subscriptions the state takes away.
  const awaiting = (releasing: Deferred.Deferred<void>, seen: Deferred.Deferred<void>): Stopping => ({
    ...stopping,
    listen: () =>
      Channel.succeed<"Tick" | "Stop">("Tick").pipe(
        Channel.concatWith(() => Channel.never),
        Channel.onExit(() => Effect.andThen(Deferred.succeed(releasing, undefined), Deferred.await(seen)))
      )
  })

  test("in the run, a stopped subscription releases once the state that stopped it is current", async () => {
    const shown = await Effect.runPromise(Effect.gen(function*() {
      const releasing = yield* Deferred.make<void>()
      const seen = yield* Deferred.make<void>()
      return yield* drive(
        awaiting(releasing, seen),
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(() => Opt.some("Stop"))
          yield* Deferred.await(releasing)
          const shown = yield* driver.waitFor((viewModel) => viewModel.listening ? Opt.none() : Opt.some(viewModel))
          yield* Deferred.succeed(seen, undefined)
          return shown
        })
      )
    }))
    expect(shown).toEqual({ listening: false })
  })
})

describe("what the run dies of, and the tools fail on", () => {
  // A program that listens under `ticks`, and counts what it hears.
  type Row = Readonly<{ seen: number }>
  const row: Program<{ state: Row; viewModel: number; message: "Seen"; key: "ticks" }> = {
    init: { state: { seen: 0 } },
    update: () => ({ seen }) => ({ state: { seen: seen + 1 } }),
    subscriptions: () => ["ticks" as const],
    listen: () => Channel.never,
    makeViewModel: ({ seen }) => seen
  }
  // A program whose subscriptions throw once a message is applied: the run reconciles the keys of the state after with
  // those of the state before, in the thunk of the step.
  const renewing: Program<{ state: Row; viewModel: number; message: "Seen"; key: "ticks" }> = {
    ...row,
    subscriptions: ({ seen }) => {
      if (seen > 0) {
        throw new Error("boom")
      }
      return ["ticks"]
    }
  }
  const diesInSubscriptions = (exit: Exit.Exit<unknown, unknown>) => {
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    return defect instanceof ProgramDefect && defect.where === "subscriptions"
  }

  eachTool(
    dies("in subscriptions, on the subscriptions of a later state"),
    {
      "the run": drive(
        renewing,
        (driver) => Effect.andThen(driver.send(() => Opt.some("Seen")), driver.waitFor(() => Opt.none()))
      ),
      rehearse: rehearse(renewing, (rehearsal) => rehearsal.send(() => Opt.some("Seen")))
    },
    diesInSubscriptions,
    true
  )

  // A subscription that interrupts itself is a defect of the run (`diesIn`), as a command that does is ("the fates of a
  // command, in the run and in each tool").
  const diedIn = (exit: Exit.Exit<unknown, unknown>) => {
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    return defect instanceof ProgramDefect ? defect.where : undefined
  }

  // `listen` is called in the subscription's fiber, as the run calls `runCommand` in the command's: what it throws dies
  // there, with the key it was given.
  type Feed = Readonly<{ _tag: "Feed"; room: string }>
  const unheard = new Error("boom")
  const unlistened: Program<{ state: Row; viewModel: number; message: "Seen"; key: Feed }> = {
    ...row,
    subscriptions: () => [{ _tag: "Feed", room: "a" }],
    listen: () => {
      throw unheard
    }
  }
  const diedOfListen = (exit: Exit.Exit<unknown, unknown>) => {
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    return defect instanceof ProgramDefect
      ? { where: defect.where, key: defect.key, cause: defect.cause === unheard }
      : undefined
  }

  eachTool(
    dies("in the subscription, with its key, of what listen throws"),
    {
      "the run": drive(unlistened, () => Effect.never),
      rehearse: "runs no subscription"
    },
    diedOfListen,
    { where: "subscription", key: { _tag: "Feed", room: "a" }, cause: true }
  )

  const leaving: Program<{ state: Row; viewModel: number; message: "Seen"; key: "ticks" }> = {
    ...row,
    listen: () => Channel.fromEffect(Effect.interrupt).pipe(Channel.mapDone((): "Seen" => "Seen"))
  }

  eachTool(
    dies("in a subscription, on a subscription interrupting itself"),
    {
      "the run": drive(leaving, () => Effect.never),
      rehearse: "runs no subscription"
    },
    diedIn,
    "subscription"
  )

  // Each function of the program that a tool calls fails it in the site the run dies in, with what the run says of
  // it: `update` with the message it was given, by its tags.
  const said = (exit: Exit.Exit<unknown, unknown>) => {
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    return defect instanceof ProgramDefect ? [defect.where, defect.on] : defect
  }
  class Boom extends Error {}
  type Seeded = Program<{ state: Row; viewModel: number; message: "Go"; flags: number }>
  const seeded: Seeded = {
    init: (seen) => ({ state: { seen } }),
    update: () => (state) => ({ state: { seen: state.seen + 1 } }),
    subscriptions: () => [],
    makeViewModel: ({ seen }) => seen
  }
  const throwing = (): never => {
    throw new Boom()
  }
  const updating: Seeded = { ...seeded, update: () => throwing }
  const modeling: Seeded = { ...seeded, makeViewModel: throwing }
  const starting: Seeded = { ...seeded, init: throwing }
  const go = () => Opt.some<"Go">("Go")

  // The run dies of a command's defect, whoever waits for what the command does: in `rehearse`, a scenario that catches
  // what its `run` fails with.
  const exploding: Program<{ state: Row; viewModel: number; message: "Go"; command: "Explode" }> = {
    init: { state: { seen: 0 } },
    update: () => (state) => ({ state, commands: ["Explode"] }),
    runCommand: () => Effect.die(new Boom()),
    subscriptions: () => [],
    makeViewModel: ({ seen }) => seen
  }

  eachTool(
    dies("in a command, on a command that dies"),
    {
      "the run": drive(
        exploding,
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(go)
          return yield* driver.waitFor(() => Opt.none())
        })
      ),
      rehearse: rehearse(
        exploding,
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.send(go)
          // Caught: what the call fails with does not reach the scenario.
          yield* Effect.exit(rehearsal.run(() => true))
        })
      )
    },
    diedIn,
    "command"
  )

  eachTool(
    dies("in update, with its message, on an update that throws"),
    {
      "the run": drive(
        updating,
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(go)
          return yield* driver.waitFor(() => Opt.none())
        }),
        { flags: 0 }
      ),
      rehearse: rehearse(updating, (rehearsal) => rehearsal.send(go), { flags: 0 })
    },
    said,
    ["update", "Go"]
  )

  eachTool(
    dies("in init, on an init that throws on its flags"),
    {
      "the run": drive(starting, () => Effect.never, { flags: 0 }),
      rehearse: rehearse(starting, () => Effect.void, { flags: 0 })
    },
    said,
    ["init", undefined]
  )

  const ticking: Program<{ state: Row; viewModel: number; message: "Go"; flags: number; key: "ticks" }> = {
    ...seeded,
    subscriptions: () => ["ticks" as const],
    listen: () => Channel.fromEffectDone(Effect.sync(throwing))
  }
  const keyed = (exit: Exit.Exit<unknown, unknown>) => {
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    return defect instanceof ProgramDefect ? [defect.where, defect.key] : defect
  }

  eachTool(
    dies("in a subscription, with its key, on a subscription that throws"),
    {
      "the run": drive(ticking, () => Effect.never, { flags: 0 }),
      rehearse: "runs no subscription"
    },
    keyed,
    ["subscription", "ticks"]
  )

  // A key equal to another by its `id` alone: the defect holds the one the program listed, not one equal to it.
  class Key implements Equal.Equal {
    readonly id: number
    readonly label: string
    constructor(id: number, label: string) {
      this.id = id
      this.label = label
    }
    [Equal.symbol](that: Equal.Equal): boolean {
      return that instanceof Key && that.id === this.id
    }
    [Hash.symbol](): number {
      return Hash.number(this.id)
    }
  }
  const listed = new Key(1, "program")
  const listing: Program<{ state: Row; viewModel: number; message: "Seen"; key: Key }> = {
    ...row,
    subscriptions: () => [listed],
    listen: () => Channel.fromEffectDone(Effect.sync(throwing))
  }
  // Whether the defect holds the very key the program listed.
  const holdsListed = (exit: Exit.Exit<unknown, unknown>) => {
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    return defect instanceof ProgramDefect && defect.key === listed
  }

  eachTool(
    dies("in a subscription, with the key its program listed, as it is"),
    {
      "the run": drive(listing, () => Effect.never),
      rehearse: "runs no subscription"
    },
    holdsListed,
    true
  )

  test(
    "drive fails, as rehearse does, in init, on an init that throws, though its scenario returns at once",
    async () => {
      const exit = await Effect.runPromiseExit(drive(starting, () => Effect.void, { flags: 0 }))
      expect(said(exit)).toEqual(["init", undefined])
    }
  )

  // A command whose release dies, given the exit the command ended with: each tool fails with the defects the run dies
  // with, told apart by their identity, never by `Equal`.
  type Witness = Program<
    { state: Row; viewModel: number; message: "Go"; command: "Save"; commandServices: Scope.Scope }
  >
  const witnessing = (
    body: Effect.Effect<never, never, Scope.Scope>,
    release: (exit: Exit.Exit<unknown, unknown>) => Effect.Effect<void>
  ): Witness => ({
    init: { state: { seen: 0 } },
    update: () => (state) => ({ state, commands: ["Save"] }),
    runCommand: () => Effect.addFinalizer(release).pipe(Effect.andThen(body)),
    subscriptions: () => [],
    makeViewModel: ({ seen }) => seen
  })
  // The plays of the program, `Go` sent once.
  const witnessed = (program: Witness) => ({
    "the run": drive(program, (driver) => Effect.andThen(driver.send(go), driver.waitFor(() => Opt.none()))),
    rehearse: rehearse(program, (rehearsal) => Effect.andThen(rehearsal.send(go), rehearsal.runAll))
  })

  // A release that fails with the cause it is given dies of the defect of its command, which is already in it: one
  // defect, in each tool.
  const failingWith = (exit: Exit.Exit<unknown, unknown>) =>
    Exit.isFailure(exit) ? Effect.failCause(exit.cause as Cause.Cause<never>) : Effect.void

  eachTool(
    dies("of one defect on a release that fails with the cause of its command"),
    witnessed(witnessing(Effect.die(new Boom()), failingWith)),
    reasonsOf,
    ["command"]
  )

  // A `runCommand` that throws before it returns its effect: the run suspends it, so the defect is the command's.
  const raising: Program<{ state: Row; viewModel: number; message: "Go"; command: "Explode" }> = {
    ...exploding,
    runCommand: throwing
  }

  eachTool(
    dies("in a command, on a runCommand that throws before it returns its effect"),
    {
      "the run": drive(
        raising,
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(go)
          return yield* driver.waitFor(() => Opt.none())
        })
      ),
      rehearse: rehearse(
        raising,
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.send(go)
          yield* rehearsal.run(() => true)
        })
      )
    },
    diedIn,
    "command"
  )

  // The subscriptions of the state the program starts from are read before any message.
  const deaf: Program<{ state: Row; viewModel: number; message: "Seen"; key: "ticks" }> = {
    ...row,
    subscriptions: throwing
  }

  eachTool(
    dies("in subscriptions, on the subscriptions of the state it starts from"),
    {
      "the run": drive(deaf, () => Effect.never),
      rehearse: rehearse(deaf, () => Effect.void)
    },
    diedIn,
    "subscriptions"
  )

  // `drive` reads the view model of the first state as the run starts, before the scenario sends anything. `rehearse`
  // makes the view model as a renderer does ("a defect of makeViewModel").
  test("drive fails in render on a makeViewModel that throws on the first state", async () => {
    const exit = await Effect.runPromiseExit(drive(modeling, (driver) => driver.send(go), { flags: 0 }))
    expect(said(exit)).toEqual(["render", undefined])
  })
})

// The run's cause holds its defects first, then the rest of what it ended with, and so does `rehearse`'s, before what
// the scenario ended with ("a defect the scenario catches fails it all the same, first, and once"): `drive`, which
// fails "as the run dies", keeps the same order. Here `update` dies on `Boom`, the run releases a subscription until
// the scenario has failed, and the scenario fails once that release has begun.
describe("a defect of the program, then a failure of the scenario", () => {
  // `rehearse` keeps the order by the test of `rehearse.test.ts` quoted above.
  type Still = Readonly<{ still: true }>
  const booming = (
    releasing: Deferred.Deferred<void>,
    failed: Deferred.Deferred<void>
  ): Program<{ state: Still; viewModel: Still; message: "Boom"; key: "k" }> => ({
    init: { state: { still: true } },
    update: () => () => {
      throw new Error("update")
    },
    subscriptions: () => ["k" as const],
    listen: () =>
      Channel.unwrap(
        // Bounded, so that a scenario that never fails still lets the run end.
        Effect.acquireRelease(
          Effect.void,
          () =>
            Effect.andThen(
              Deferred.succeed(releasing, undefined),
              Effect.timeoutOption(Deferred.await(failed), "1 second")
            )
        ).pipe(Effect.as(Channel.never))
      ),
    makeViewModel: (state) => state
  })

  const said = (exit: Exit.Exit<unknown, unknown>) =>
    Exit.isFailure(exit)
      ? exit.cause.reasons.map((reason) =>
        Cause.isDieReason(reason)
          ? reason.defect instanceof ProgramDefect ? reason.defect.where : reason.defect
          : reason._tag
      )
      : []

  const inOrder = "drive fails, as rehearse does, with the defect first, then with what the scenario ended with"
  test(inOrder, async () => {
    const releasing = Deferred.makeUnsafe<void>()
    const failed = Deferred.makeUnsafe<void>()
    const exit = await Effect.runPromiseExit(
      drive(booming(releasing, failed), (driver) =>
        driver.send(() => Opt.some("Boom")).pipe(
          Effect.andThen(Deferred.await(releasing)),
          Effect.andThen(Effect.die("after")),
          Effect.ensuring(Deferred.succeed(failed, undefined))
        ))
    )
    expect(said(exit)).toEqual(["update", "after"])
  })
})

// `update` throws, and the engine reads the message's tag again to say what the defect was on: a tag that throws there
// is thrown outside every function of the program, once the defect of `update` is recorded, and the run dies of both.
// Each tool fails with both, wherever the message comes from, and though the scenario catches the call that sent it.
describe("a message whose tag throws as the defect of update is said", () => {
  type Phase = Readonly<{ listening: boolean }>
  type Tagged = Readonly<{ _tag: string }>
  // Its tag is read once by `update`, and throws when it is read again.
  const twice = (): Tagged => {
    let reads = 0
    return {
      get _tag() {
        if (reads++ > 0) throw new Error("tag threw")
        return "Other"
      }
    }
  }
  const saying: Program<{ state: Phase; viewModel: Phase; message: Tagged; command: "Fetch"; key: "k" }> = {
    init: { state: { listening: false } },
    update: (message) => (state) => {
      switch (message._tag) {
        case "Fetch":
          return { state, commands: ["Fetch"] }
        case "Listen":
          return { state: { listening: true } }
        default:
          throw new Error("update threw")
      }
    },
    runCommand: () => Effect.succeedSome(twice()),
    subscriptions: ({ listening }) => listening ? ["k" as const] : [],
    listen: () => Channel.succeed(twice()).pipe(Channel.concatWith(() => Channel.never)),
    makeViewModel: (state) => state
  }
  const sending = (tagged: () => Tagged) => () => Opt.some(tagged())
  const sites = (exit: Exit.Exit<unknown, unknown>) =>
    Exit.isFailure(exit)
      ? exit.cause.reasons.map((reason) =>
        Cause.isDieReason(reason)
          ? reason.defect instanceof ProgramDefect
            ? `${reason.defect.where}: ${String(reason.defect.cause)}`
            : `raw: ${String(reason.defect)}`
          : reason._tag
      )
      : []
  const both = ["update: Error: update threw", "raw: Error: tag threw"]
  // The run waits until it dies, and the scenario of `rehearse` catches the call that meets the message.
  const waiting = (sent: Tagged) =>
    drive(saying, (driver) => Effect.andThen(driver.send(() => Opt.some(sent)), driver.waitFor(() => Opt.none())))

  eachTool(
    dies("of both, the defect of update first, on a message the test sends"),
    {
      "the run": Effect.suspend(() => waiting(twice())),
      rehearse: rehearse(saying, (rehearsal) => Effect.exit(rehearsal.send(sending(twice))))
    },
    sites,
    both
  )

  eachTool(
    dies("of both, the defect of update first, on a command's answer"),
    {
      "the run": waiting({ _tag: "Fetch" }),
      rehearse: rehearse(
        saying,
        (rehearsal) =>
          Effect.andThen(rehearsal.send(sending(() => ({ _tag: "Fetch" }))), Effect.exit(rehearsal.run(() => true)))
      )
    },
    sites,
    both
  )

  eachTool(
    dies("of both, the defect of update first, on a subscription's message"),
    {
      "the run": waiting({ _tag: "Listen" }),
      rehearse: rehearse(
        saying,
        (rehearsal) =>
          Effect.andThen(
            rehearsal.send(sending(() => ({ _tag: "Listen" }))),
            Effect.exit(rehearsal.hear((key) => key === "k", twice()))
          )
      )
    },
    sites,
    both
  )
})

// Found by the sixth premise review of November 2026. The run dies of a `makeViewModel` that throws as a renderer reads
// it, `drive` as it reads the view model of each state, and `rehearse` as it makes the view model of the state: no
// scenario meets the defect.
describe("a defect of makeViewModel", () => {
  type Count = Readonly<{ count: number }>
  const modeling: Program<{ state: Count; viewModel: number; message: "Go" }> = {
    init: { state: { count: 0 } },
    update: () => ({ count }) => ({ state: { count: count + 1 } }),
    subscriptions: () => [],
    makeViewModel: () => {
      throw new Error("boom")
    }
  }
  const diedIn = (exit: Exit.Exit<unknown, unknown>) => {
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    return defect instanceof ProgramDefect ? defect.where : undefined
  }

  test("rehearse fails in render, as the run dies", async () => {
    const exit = await Effect.runPromiseExit(rehearse(modeling, (rehearsal) => Effect.exit(rehearsal.viewModel)))
    expect(diedIn(exit)).toBe("render")
  })

  test("drive fails in render, as rehearse does", async () => {
    const exit = await Effect.runPromiseExit(drive(modeling, (driver) => Effect.exit(driver.waitFor(Opt.some))))
    expect(diedIn(exit)).toBe("render")
  })

  // The view model of the state the program starts from is made; that of the next one throws.
  const later: Program<{ state: Count; viewModel: number; message: "Go" }> = {
    ...modeling,
    makeViewModel: ({ count }) => {
      if (count > 0) throw new Error("boom")
      return count
    }
  }

  test("the run dies in render on a makeViewModel that throws on a later state", async () => {
    const exit = await Effect.runPromiseExit(
      drive(later, (driver) => Effect.andThen(driver.send(() => Opt.some("Go")), Effect.never))
    )
    expect(diedIn(exit)).toBe("render")
  })

  test("rehearse fails, as the run dies, in render, on a makeViewModel that throws on a later state", async () => {
    const exit = await Effect.runPromiseExit(rehearse(later, (rehearsal) => rehearsal.send(() => Opt.some("Go"))))
    expect(diedIn(exit)).toBe("render")
  })

  // `Go` starts `Note` and takes `ticks` away, on a state whose view model throws: a listener reads the view model, as
  // a renderer does, on the stack of the step, and the run takes what a listener throws for a defect without raising it
  // into the step, so the step goes on whole, until the end of the run stops its fiber of effects, which may come
  // before its commands start.
  const noting: Program<{ state: Count; viewModel: number; message: "Go" | "Tick"; command: "Note"; key: "ticks" }> = {
    init: { state: { count: 0 } },
    update: (message) => ({ count }) =>
      message === "Go" ? { state: { count: count + 1 }, commands: ["Note"] } : { state: { count } },
    runCommand: () => Effect.succeedNone,
    subscriptions: ({ count }) => count === 0 ? ["ticks" as const] : [],
    listen: () => Channel.succeed<"Go" | "Tick">("Tick").pipe(Channel.concatWith(() => Channel.never)),
    makeViewModel: ({ count }) => {
      if (count > 0) throw new Error("boom")
      return count
    }
  }

  test("in the run, the message whose view model dies is applied whole, with its commands", async () => {
    const left: Array<unknown> = []
    const ticked = Deferred.makeUnsafe<void>()
    // Its command never ends: whether it starts or not, it has no answer in the last state.
    const { app, run } = start({ ...noting, runCommand: () => Effect.never }, {
      onApplied: ({ message }) => {
        if (message === "Tick") Deferred.doneUnsafe(ticked, Exit.void)
      },
      onDied: (step) => void left.push(step)
    })
    app.subscribe(() => void app.viewModel())
    // `Go` once the subscription runs, so that `Go` takes its key away.
    const exit = await Effect.runPromiseExit(Effect.raceFirst(
      run,
      Deferred.await(ticked).pipe(Effect.andThen(Effect.sync(() => app.dispatch("Go"))), Effect.andThen(Effect.never))
    ))
    expect(reasons(exit)).toEqual(["render"])
    expect(left).toEqual([{ state: { count: 1 }, commands: ["Note"] }])
  })

  // The call that sent it fails with the defect, and so does what is asked after it, and the rehearsal. Whether its
  // commands are pending is unspecified, as the run may end before it starts them.
  test("rehearse applies the message whose view model dies, as the run does, and its call and what is asked after fail with the defect", async () => {
    const seen: Array<unknown> = []
    const exit = await Effect.runPromiseExit(rehearse(
      noting,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.hear((key) => key === "ticks", "Tick")
        const sent = yield* Effect.exit(rehearsal.send(() => Opt.some("Go")))
        const after = yield* Effect.exit(rehearsal.viewModel)
        seen.push(yield* rehearsal.state, reasons(sent), reasons(after))
      })
    ))
    expect(reasons(exit)).toEqual(["render"])
    expect(seen).toEqual([{ count: 1 }, ["render"], ["render"]])
  })

  const reasons = (exit: Exit.Exit<unknown, unknown>) =>
    Exit.isFailure(exit)
      ? exit.cause.reasons.map((reason) =>
        Cause.isDieReason(reason)
          ? reason.defect instanceof ProgramDefect ? reason.defect.where : reason.defect
          : reason._tag
      )
      : []

  // Found by the review of the testing tools of November 2026. The run makes the handle though the subscriptions of the
  // first state die, and a renderer that reads its view model, as `drive` does, meets the view model's defect too, and
  // so does `rehearse`, which makes the view model "as a renderer told of every state that reads each one", whatever
  // the first keys did. On a later state neither reads it, since the run tells no listener of a state whose keys died.
  const bothFirst: Program<{ state: Count; viewModel: number; message: "Go" }> = {
    ...modeling,
    subscriptions: () => {
      throw new Error("keys")
    }
  }

  // `drive` reads the first view model, as a renderer that draws does: the second defect is the reader's.
  test("the run dies in subscriptions, then in render, on a first state whose view model is a defect too, read", async () => {
    const exit = await Effect.runPromiseExit(drive(bothFirst, () => Effect.never))
    expect(reasons(exit)).toEqual(["subscriptions", "render"])
  })

  test("the run dies in subscriptions alone, on a first state whose view model is a defect too, when none reads it", async () => {
    const exit = await Effect.runPromiseExit(start(bothFirst).run)
    expect(reasons(exit)).toEqual(["subscriptions"])
  })

  test(
    "rehearse fails in subscriptions, then in render, as the run dies, on a first state whose view model is a defect too",
    async () => {
      const exit = await Effect.runPromiseExit(rehearse(bothFirst, () => Effect.never))
      expect(reasons(exit)).toEqual(["subscriptions", "render"])
    }
  )

  test("drive ends on the defect, though the scenario catches it, and would go on", async () => {
    let caught: Exit.Exit<unknown, unknown> = Exit.void
    const exit = await Effect.runPromiseExit(
      drive(
        noting,
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(() => Opt.some("Go"))
          caught = yield* Effect.exit(driver.viewModel)
          return yield* Effect.never
        })
      )
    )
    expect([reasons(caught), reasons(exit)]).toEqual([["render"], ["render"]])
  })

  // The first state's subscriptions die, and its view model does not.
  const keyless: Program<{ state: Count; viewModel: number; message: "Go" }> = {
    ...modeling,
    subscriptions: () => {
      throw new Error("keys")
    },
    makeViewModel: ({ count }) => count
  }

  test("drive fails, as rehearse does, on a first state that dies, alone: the scenario that would catch it never begins", async () => {
    const failing = <R>(caught: Effect.Effect<unknown, never, R>) => Effect.andThen(caught, Effect.fail("oops"))
    const rehearsed = (program: typeof modeling) =>
      Effect.runPromiseExit(rehearse(program, (rehearsal) => failing(Effect.exit(rehearsal.viewModel))))
    const driven = (program: typeof modeling) =>
      Effect.runPromiseExit(drive(program, (driver) => failing(Effect.exit(driver.waitFor(Opt.some)))))
    expect(reasons(await rehearsed(modeling))).toEqual(["render"])
    expect(reasons(await driven(modeling))).toEqual(["render"])
    expect(reasons(await rehearsed(keyless))).toEqual(["subscriptions"])
    expect(reasons(await driven(keyless))).toEqual(["subscriptions"])
  })

  // The run finds the death as it begins to wait, before the job that would begin the scenario, unless its fiber yields
  // in between: Effect's own scheduler is made to yield each fiber at each operation, as in the sweep below.
  test("the scenario of drive never begins on a first state that died, though each fiber yields at each operation", async () => {
    const driven = async (program: typeof modeling) => {
      let begun = 0
      const scenario = Effect.sync(() => {
        begun += 1
      })
      const exit = await Effect.runPromiseExit(
        drive(program, () => scenario).pipe(Effect.provideService(Scheduler.MaxOpsBeforeYield, 1))
      )
      return { begun, reasons: reasons(exit) }
    }
    expect(await driven(modeling)).toEqual({ begun: 0, reasons: ["render"] })
    expect(await driven(keyless)).toEqual({ begun: 0, reasons: ["subscriptions"] })
  })
})

// The end of a tool, as the end of the run: once `drive` has ended, what a fiber of the test's that the scenario did
// not join sends reaches nothing of the program.
describe("a fiber of the test's that sends once the tool has ended", () => {
  // The scenario of `rehearse` plays its program, so a call of another fiber is unspecified, and no fiber of the test's
  // sends to it.
  type Count = Readonly<{ count: number }>
  const counting = (applied: Array<"Go">): Program<{ state: Count; viewModel: Count; message: "Go" }> => ({
    init: { state: { count: 0 } },
    update: (message) => ({ count }) => {
      applied.push(message)
      return { state: { count: count + 1 } }
    },
    subscriptions: () => [],
    makeViewModel: (state) => state
  })
  // The fiber is forked in the test's own fiber, which outlives the tool: it sends once `ended` opens.
  const late = Effect.fnUntraced(function*<A>(tool: (ended: Deferred.Deferred<void>) => Effect.Effect<A, unknown>) {
    const ended = yield* Deferred.make<void>()
    const exit = yield* Effect.exit(tool(ended))
    yield* Deferred.succeed(ended, undefined)
    // A window of absence, once `ended` has opened: a correct tool applies nothing of what the fiber sends.
    yield* Effect.sleep("20 millis")
    return exit
  })

  test("in drive, through the run's dispatch, it reaches no update", async () => {
    const applied: Array<"Go"> = []
    const exit = await Effect.runPromise(late((ended) =>
      drive(
        counting(applied),
        Effect.fnUntraced(function*(driver) {
          yield* Effect.forkDetach(Effect.andThen(Deferred.await(ended), Effect.sync(() => driver.dispatch("Go"))))
        })
      )
    ))
    expect(Exit.isSuccess(exit)).toBe(true)
    expect(applied).toEqual([])
  })
})

// The run forks a command with `FiberSet.run`, which runs it at once, as its JSDoc says: its effect has begun once
// `runCommand` has been called, whatever interrupts the run then, since the end stops the fiber of effects first. A
// `run` of `rehearse` forks the fiber of its command at once too, where nothing interrupts it, and stops it only in its
// wait for it (`runFirst` in `rehearse.ts`). Whoever runs the tool here interrupts it on the stack of
// `runCommand`, where a test that completes `called` resumes it, or once it has returned.
describe("a command whose runCommand is called as whoever runs the tool interrupts it", () => {
  type Waiting = Program<{ state: { seen: number }; viewModel: number; message: "Go"; command: "Wait" }>
  const begins = Effect.fnUntraced(function*(play: (program: Waiting) => Effect.Effect<unknown, unknown>) {
    const called = yield* Deferred.make<void>()
    let begun = false
    const waiting: Waiting = {
      init: { state: { seen: 0 } },
      update: () => (state) => ({ state, commands: ["Wait"] }),
      runCommand: () => {
        Deferred.doneUnsafe(called, Effect.void)
        return Effect.uninterruptible(Effect.sync(() => {
          begun = true
        })).pipe(Effect.andThen(Effect.never))
      },
      subscriptions: () => [],
      makeViewModel: ({ seen }) => seen
    }
    const fiber = yield* Effect.forkChild(play(waiting))
    yield* Deferred.await(called)
    yield* Fiber.interrupt(fiber)
    return begun
  })

  eachTool(
    (tool) => `begins its effect in ${tool}`,
    {
      "the run": begins((program) =>
        drive(program, (driver) => driver.send(() => Opt.some("Go")).pipe(Effect.andThen(Effect.never)))
      ),
      rehearse: begins((program) =>
        rehearse(
          program,
          (rehearsal) => rehearsal.send(() => Opt.some("Go")).pipe(Effect.andThen(rehearsal.run(() => true)))
        )
      )
    },
    valueOf,
    true
  )
})

// The fates of a command, each given to the run and to `rehearse`, which end with the same reasons. A command has in a
// tool what it has in the run: a fiber of its own, which ends with it, and which only its `run` stops (`runFirst` in
// `rehearse.ts`). Found by the review of the premises of 2 December 2026: a command of `rehearse` ran in the fiber of
// the scenario, which received what the program made of the command's fiber. So the tool ended with an interruption
// beside the defect, and the scenario could not go on after it; an interrupter of a command that had ended interrupted
// the scenario, or killed the next command with a false defect, where the run does nothing. `Go` starts `First`,
// `Again` starts `Second`, and `Done` is counted.
describe("the fates of a command, in the run and in each tool", () => {
  type Fated = Program<{
    state: Readonly<{ seen: number }>
    viewModel: number
    message: "Go" | "Again" | "Done"
    command: "First" | "Second"
    commandServices: Scope.Scope
  }>
  const fated = (runCommand: Fated["runCommand"]): Fated => ({
    init: { state: { seen: 0 } },
    update: (message) => ({ seen }) =>
      message === "Go"
        ? { state: { seen }, commands: ["First"] }
        : message === "Again"
        ? { state: { seen }, commands: ["Second"] }
        : { state: { seen: seen + 1 } },
    runCommand,
    subscriptions: () => [],
    makeViewModel: ({ seen }) => seen
  })
  const done = Opt.some<"Done">("Done")
  // What one play needs, made anew for each: the program's `runCommand`; for a command that shows no answer, a witness
  // that it ran, which each play awaits, so that the run does not end before it; and, for a scenario that goes on once
  // the commands of `Go` have answered, what it does before it sends `Done`.
  type Play = Readonly<{ runCommand: Fated["runCommand"]; ran?: Effect.Effect<void>; between?: Effect.Effect<void> }>
  // A fiber of the program, detached by the command it is given, that interrupts it once `fire` opens, and then
  // opens `fired`.
  const strayFrom = Effect.fnUntraced(function*(fire: Deferred.Deferred<void>, fired: Deferred.Deferred<void>) {
    const self = yield* Effect.fiber
    yield* Effect.forkDetach(
      Deferred.await(fire).pipe(
        Effect.andThen(Fiber.interrupt(self)),
        Effect.andThen(Deferred.succeed(fired, undefined))
      )
    )
  })
  // Each fate: what one play needs, how many `Done` each play has applied as it ends where the program lives, the
  // reasons that each play ends with.
  type Fate = Readonly<{ play: () => Play; seen?: number; reasons: ReadonlyArray<unknown> }>
  const fates: ReadonlyArray<readonly [string, Fate]> = [
    ["answers", { play: () => ({ runCommand: () => Effect.succeed(done) }), seen: 1, reasons: [] }],
    [
      "answers nothing",
      {
        play: () => {
          const ran = Deferred.makeUnsafe<void>()
          return { runCommand: () => Effect.as(Deferred.succeed(ran, undefined), Opt.none()), ran: Deferred.await(ran) }
        },
        seen: 0,
        reasons: []
      }
    ],
    ["dies", { play: () => ({ runCommand: () => Effect.die(new Error("boom")) }), reasons: ["command"] }],
    [
      "dies as it releases",
      {
        play: () => ({
          runCommand: () => Effect.addFinalizer(() => Effect.die(new Error("boom"))).pipe(Effect.as(done))
        }),
        reasons: ["command"]
      }
    ],
    ["interrupts itself", { play: () => ({ runCommand: () => Effect.interrupt }), reasons: ["command"] }],
    [
      "another fiber of the program interrupts while it runs",
      {
        play: () => ({
          runCommand: () =>
            Effect.gen(function*() {
              const self = yield* Effect.fiber
              yield* Effect.forkDetach(Fiber.interrupt(self))
              return yield* Effect.never
            })
        }),
        reasons: ["command"]
      }
    ],
    // The interrupter runs at once in the release of the command's scope, where nothing interrupts the fiber: the
    // interruption lands once the scope has closed, which only the root of the fiber takes for a defect.
    [
      "another fiber of the program interrupts as it releases",
      {
        play: () => ({
          runCommand: () =>
            Effect.gen(function*() {
              const self = yield* Effect.fiber
              yield* Effect.addFinalizer(() =>
                Effect.asVoid(Effect.forkDetach(Fiber.interrupt(self), { startImmediately: true }))
              )
              return done
            })
        }),
        reasons: ["command"]
      }
    ],
    // `First` leaves an interrupter of its own fiber, which `Second` lets go once `First` has ended, and waits for.
    [
      "has ended, as a fiber of the program interrupts it while the next one runs",
      {
        play: () => {
          const fire = Deferred.makeUnsafe<void>()
          const fired = Deferred.makeUnsafe<void>()
          return {
            runCommand: (command) =>
              command === "First"
                ? Effect.as(strayFrom(fire, fired), Opt.some<"Again">("Again"))
                : Deferred.succeed(fire, undefined).pipe(Effect.andThen(Deferred.await(fired)), Effect.as(done))
          }
        },
        seen: 1,
        reasons: []
      }
    ],
    // The scenario lets the interrupter go between two of its calls, and waits for it: no command runs then.
    [
      "has ended, as a fiber of the program interrupts it between two calls of the scenario",
      {
        play: () => {
          const fire = Deferred.makeUnsafe<void>()
          const fired = Deferred.makeUnsafe<void>()
          return {
            runCommand: () => Effect.as(strayFrom(fire, fired), done),
            between: Deferred.succeed(fire, undefined).pipe(Effect.andThen(Deferred.await(fired)))
          }
        },
        seen: 2,
        reasons: []
      }
    ]
  ]
  // What a play ended with: its reasons, and how many `Done` it applied where it succeeded.
  const endedAt = (exit: Exit.Exit<unknown, unknown>) => ({
    reasons: reasonsOf(exit),
    seen: Exit.isSuccess(exit) ? exit.value : undefined
  })
  // How many `Done` a view model or a state shows, where it shows `count`.
  const showing = (count: number) => (now: number) => now === count ? Opt.some(now) : Opt.none()
  for (const [fate, { play, seen, reasons }] of fates) {
    eachTool(
      (tool) => `${tool}, on a command that ${fate}, ends with ${reasons.length === 0 ? "no defect" : "one, its own"}`,
      {
        // The run sends `Go`, then waits until it has applied all, or dies.
        "the run": Effect.suspend(() => {
          const { runCommand, ran, between } = play()
          return drive(
            fated(runCommand),
            Effect.fnUntraced(function*(driver) {
              yield* driver.send(() => Opt.some("Go"))
              if (ran !== undefined) yield* ran
              if (seen === undefined) return yield* driver.waitFor(() => Opt.none())
              if (between === undefined) return yield* driver.waitFor(showing(seen))
              yield* driver.waitFor(showing(seen - 1))
              yield* between
              yield* driver.send(() => done)
              return yield* driver.waitFor(showing(seen))
            })
          )
        }),
        rehearse: Effect.suspend(() => {
          const { runCommand, ran, between } = play()
          return rehearse(
            fated(runCommand),
            Effect.fnUntraced(function*(rehearsal) {
              yield* rehearsal.send(() => Opt.some("Go"))
              yield* rehearsal.runAll
              if (ran !== undefined) yield* ran
              if (between !== undefined) {
                yield* between
                yield* rehearsal.send(() => done)
              }
              return (yield* rehearsal.state).seen
            })
          )
        })
      },
      endedAt,
      { reasons, seen }
    )
  }
})

// A fiber of the program that interrupts a command's or a subscription's fiber is no interruption by the run nor by
// whoever runs it ("Guarantees", "Nothing ends in silence": only the run, and whoever runs it, interrupt them), so the
// run and each tool die in its site, which the root of the fiber says (`rootedIn` in `shell.ts`): the interruption
// carries no mark of the run's.
describe("a command or a subscription that a fiber of the program interrupts", () => {
  type Row = Readonly<{ seen: number }>
  const diedIn = (exit: Exit.Exit<unknown, unknown>) => {
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    return defect instanceof ProgramDefect ? defect.where : undefined
  }

  // Found by the review of the testing tools of November 2026. The interrupter runs at once in the release of the
  // command's scope, where nothing interrupts the fiber: the interruption lands once the scope has closed, which only the
  // root of the fiber takes for a defect (`commandFiber`). The review of 26 November 2026 found that `rehearse` applied
  // the answer before the interruption landed, where the run applies none.
  const releasing: Program<{
    state: Row
    viewModel: number
    message: "Go" | "Done"
    command: "Quit"
    commandServices: Scope.Scope
  }> = {
    init: { state: { seen: 0 } },
    update: (message) => ({ seen }) =>
      message === "Go" ? { state: { seen }, commands: ["Quit"] } : { state: { seen: seen + 1 } },
    runCommand: Effect.fnUntraced(function*() {
      const self = yield* Effect.fiber
      yield* Effect.addFinalizer(() =>
        Effect.asVoid(Effect.forkDetach(Fiber.interrupt(self), { startImmediately: true }))
      )
      return Opt.some<"Go" | "Done">("Done")
    }),
    subscriptions: () => [],
    makeViewModel: ({ seen }) => seen
  }

  test("the run dies with a defect of a command a fiber of the program interrupts as it releases", async () => {
    const exit = await Effect.runPromiseExit(
      drive(releasing, (driver) =>
        driver.send(() => Opt.some("Go")).pipe(
          Effect.andThen(driver.waitFor((seen) => seen === 1 ? Opt.some(seen) : Opt.none()))
        ))
    )
    expect(diedIn(exit)).toBe("command")
  })

  // An answer applied is counted by `update`.
  test(
    "rehearse fails with a defect, as the run dies, of a command a fiber of the program interrupts as it releases, and applies no answer, as the run applies none",
    async () => {
      let answers = 0
      const counting: typeof releasing = {
        ...releasing,
        update: (message) => {
          if (message === "Done") answers += 1
          return releasing.update(message)
        }
      }
      const exit = await Effect.runPromiseExit(
        rehearse(
          counting,
          (rehearsal) => rehearsal.send(() => Opt.some("Go")).pipe(Effect.andThen(rehearsal.run(() => true)))
        )
      )
      expect({ where: diedIn(exit), answers }).toEqual({ where: "command", answers: 0 })
    }
  )

  test("in the run, the answer of a command a fiber of the program interrupts as it releases reaches no update", async () => {
    const { app, run } = start(releasing)
    app.dispatch("Go")
    const exit = await Effect.runPromiseExit(run)
    expect({ where: diedIn(exit), seen: app.viewModel() }).toEqual({ where: "command", seen: 0 })
  })

  // Found by the review of the premises of the testing tools of 2 December 2026, as the scenario then received the
  // interruption of the command's fiber ("the fates of a command, in the run and in each tool"). A scenario of
  // `rehearse` goes on after a defect ("Rehearsal").
  test(
    "rehearse: a scenario that catches the failure of a run whose command a fiber of the program interrupts goes on, as after any defect",
    async () => {
      let after: Opt.Option<number> = Opt.none()
      const exit = await Effect.runPromiseExit(rehearse(
        releasing,
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.send(() => Opt.some("Go"))
          yield* Effect.exit(rehearsal.run(() => true))
          after = Opt.some((yield* rehearsal.state).seen)
        })
      ))
      expect({ where: diedIn(exit), after }).toEqual({ where: "command", after: Opt.some(0) })
    }
  )

  // The same of a subscription, whose release interrupts its fiber once it has given its last message: the
  // interruption lands once the scope has closed, before the message is sent, which only the root takes for a defect.
  // `rehearse` runs no subscription.
  const ending: Program<
    { state: Row; viewModel: number; message: "Done"; subscriptionServices: Scope.Scope; key: "once" }
  > = {
    init: { state: { seen: 0 } },
    update: () => ({ seen }) => ({ state: { seen: seen + 1 } }),
    subscriptions: () => ["once" as const],
    listen: () =>
      Channel.fromEffectDone(Effect.gen(function*() {
        const self = yield* Effect.fiber
        yield* Effect.addFinalizer(() =>
          Effect.asVoid(Effect.forkDetach(Fiber.interrupt(self), { startImmediately: true }))
        )
        return "Done" as const
      })),
    makeViewModel: ({ seen }) => seen
  }

  test("the run dies with a defect of a subscription a fiber of the program interrupts as it releases", async () => {
    const exit = await Effect.runPromiseExit(
      drive(ending, (driver) => driver.waitFor((seen) => seen === 1 ? Opt.some(seen) : Opt.none()))
    )
    expect(diedIn(exit)).toBe("subscription")
  })
})

// A message is applied in the call that sends it, and the effects of its step follow in the fiber of effects, in the
// order of the states. The release of `a` holds them, telling `releasing` and waiting for `gate`. `Stop` stops `a`;
// `Swap` stops `a` and adds `b`, whose subscription sends `Tick` as it starts; `Go` counts and starts `Note`; `DropB`
// takes `b` away.
describe("a message applied while a release holds the effects of the step before", () => {
  // `rehearse` runs no subscription, so no release holds a step of its own.
  type Held = Readonly<{ a: boolean; b: boolean; count: number }>
  type HeldMessage = "Stop" | "Swap" | "Go" | "DropB" | "Tick"
  type Signals = Readonly<{
    releasing: Deferred.Deferred<void>
    gate: Deferred.Deferred<void>
    noted: Deferred.Deferred<void>
    released: Deferred.Deferred<void>
    log: Array<string>
  }>
  const signals = Effect.gen(function*(): Effect.fn.Return<Signals> {
    return {
      releasing: yield* Deferred.make<void>(),
      gate: yield* Deferred.make<void>(),
      noted: yield* Deferred.make<void>(),
      released: yield* Deferred.make<void>(),
      log: []
    }
  })
  const holding = (
    { releasing, gate, noted, released, log }: Signals
  ): Program<{ state: Held; viewModel: Held; message: HeldMessage; command: "Note"; key: "a" | "b" }> => ({
    init: { state: { a: true, b: false, count: 0 } },
    update: (message) => (state) => {
      switch (message) {
        case "Stop":
          return { state: { ...state, a: false } }
        case "Swap":
          return { state: { ...state, a: false, b: true } }
        case "Go":
          return { state: { ...state, count: state.count + 1 }, commands: ["Note"] }
        case "DropB":
          return { state: { ...state, b: false } }
        case "Tick":
          return { state: { ...state, count: state.count + 1 } }
      }
    },
    runCommand: () =>
      Effect.sync(() => log.push("Note started")).pipe(
        Effect.andThen(Deferred.succeed(noted, undefined)),
        Effect.as(Opt.none())
      ),
    subscriptions: ({ a, b }) => [...(a ? ["a" as const] : []), ...(b ? ["b" as const] : [])],
    listen: (key) => {
      switch (key) {
        case "a":
          return Channel.never.pipe(
            Channel.ensuring(Effect.andThen(Deferred.succeed(releasing, undefined), Deferred.await(gate)))
          )
        case "b":
          return Channel.unwrap(Effect.sync(() => {
            log.push("b started")
            return Channel.succeed<HeldMessage>("Tick").pipe(
              Channel.concatWith(() => Channel.never),
              Channel.ensuring(Deferred.succeed(released, undefined))
            )
          }))
      }
    },
    makeViewModel: (state) => state
  })

  test("in the run, it is applied at once, and its commands start once the release has ended", async () => {
    const seen = await Effect.runPromise(Effect.gen(function*() {
      const given = yield* signals
      return yield* drive(
        holding(given),
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(() => Opt.some<HeldMessage>("Stop"))
          yield* Deferred.await(given.releasing)
          yield* driver.send(() => Opt.some<HeldMessage>("Go"))
          // A window of absence, where a wrong run would start the command: here the release has only begun.
          yield* Effect.sleep("20 millis")
          const meanwhile = { count: (yield* driver.viewModel).count, started: [...given.log] }
          yield* Deferred.succeed(given.gate, undefined)
          yield* Deferred.await(given.noted)
          return { meanwhile, after: [...given.log] }
        })
      )
    }))
    expect(seen).toEqual({ meanwhile: { count: 1, started: [] }, after: ["Note started"] })
  })

  test("rehearse, given the same messages, ends in the same state, with the same command", async () => {
    const given = await Effect.runPromise(signals)
    const rehearsed = await Effect.runPromise(rehearse(
      holding(given),
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some<HeldMessage>("Stop"))
        yield* rehearsal.send(() => Opt.some<HeldMessage>("Go"))
        const pending = yield* rehearsal.pending
        yield* rehearsal.runAll
        return { state: yield* rehearsal.state, pending }
      })
    ))
    expect(rehearsed).toEqual({ state: { a: false, b: false, count: 1 }, pending: ["Note"] })
  })

  test("in the run, a subscription whose key appears meanwhile sends only once the release has ended", async () => {
    const counts = await Effect.runPromise(Effect.gen(function*() {
      const given = yield* signals
      return yield* drive(
        holding(given),
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(() => Opt.some<HeldMessage>("Swap"))
          yield* Deferred.await(given.releasing)
          // A window of absence, as above.
          yield* Effect.sleep("20 millis")
          const meanwhile = [(yield* driver.viewModel).count, [...given.log]]
          yield* Deferred.succeed(given.gate, undefined)
          return [...meanwhile, yield* driver.waitFor(({ count }) => count === 1 ? Opt.some(count) : Opt.none())]
        })
      )
    }))
    expect(counts).toEqual([0, [], 1])
  })

  test("in the run, a message of a start whose key went away before it started reaches no update", async () => {
    const seen = await Effect.runPromise(Effect.gen(function*() {
      const given = yield* signals
      return yield* drive(
        holding(given),
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(() => Opt.some<HeldMessage>("Swap"))
          yield* Deferred.await(given.releasing)
          yield* driver.send(() => Opt.some<HeldMessage>("DropB"))
          yield* Deferred.succeed(given.gate, undefined)
          // The job of `Swap` starts `b`, which sends at once, and that of `DropB` stops it.
          yield* Deferred.await(given.released)
          return { count: (yield* driver.viewModel).count, log: [...given.log] }
        })
      )
    }))
    expect(seen).toEqual({ count: 0, log: ["b started"] })
  })
})

/**
 * Runs `effect`, and says how it ended: `"success"`, the site of the `ProgramDefect` it died of, what else it failed
 * with, or `"hung"` once it has run for three seconds. A tool that never ends does so in an uninterruptible region,
 * which no timeout of Effect's can end: only a failing test reaches the bound, which a correct run, done in a few
 * milliseconds, never comes near, and which lies under the timeout of a test.
 */
const endedWithin = async (effect: Effect.Effect<unknown, unknown>) => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const hung = new Promise<"hung">((resolve) => {
    timer = setTimeout(() => resolve("hung"), 3_000)
  })
  const ended = await Promise.race([Effect.runPromiseExit(effect), hung])
  clearTimeout(timer)
  if (ended === "hung") return ended
  if (Exit.isSuccess(ended)) return "success"
  const failure = Cause.squash(ended.cause)
  return failure instanceof ProgramDefect ? failure.where : String(failure)
}

// The end of the run stops every fiber it still runs, commands and subscriptions, all at once: a release may wait for
// what another gives, either way.
describe("an end where the release of a fiber waits for the release of another", () => {
  // `rehearse` runs no subscription.
  type Ticks = Readonly<{ ticks: number }>
  type Holding = Program<{
    state: Ticks
    viewModel: Ticks
    message: "Go" | "Tick"
    command: "Hold"
    commandServices: Scope.Scope
    key: "k"
  }>
  type Waiting = "command" | "subscription"
  type Gates = Readonly<{
    started: Deferred.Deferred<void>
    command: Deferred.Deferred<void>
    subscription: Deferred.Deferred<void>
  }>
  const gates = Effect.all({
    started: Deferred.make<void>(),
    command: Deferred.make<void>(),
    subscription: Deferred.make<void>()
  })
  // A release gives its own gate, once it has awaited the other's where it is the one that waits.
  const releasing = (waits: boolean, other: Deferred.Deferred<void>, own: Deferred.Deferred<void>) =>
    Effect.andThen(waits ? Deferred.await(other) : Effect.void, Deferred.succeed(own, undefined))
  // `Hold` never answers, and the subscription under `k` sends one `Tick`, then waits.
  const holding = (waiting: Waiting, { command, started, subscription }: Gates): Holding => ({
    init: { state: { ticks: 0 } },
    update: (message) => (state) =>
      message === "Go" ? { state, commands: ["Hold"] } : { state: { ticks: state.ticks + 1 } },
    runCommand: () =>
      Effect.addFinalizer(() => releasing(waiting === "command", subscription, command)).pipe(
        Effect.andThen(Deferred.succeed(started, undefined)),
        Effect.andThen(Effect.never)
      ),
    subscriptions: () => ["k" as const],
    listen: () =>
      Channel.succeed<"Go" | "Tick">("Tick").pipe(
        Channel.concatWith(() => Channel.never),
        Channel.ensuring(releasing(waiting === "subscription", command, subscription))
      ),
    makeViewModel: (state) => state
  })

  // The scenario ends once the command and the subscription both run.
  const driven = (waiting: Waiting) =>
    endedWithin(Effect.flatMap(gates, (given) =>
      drive(
        holding(waiting, given),
        Effect.fnUntraced(function*(driver) {
          yield* driver.waitFor(({ ticks }) => ticks === 1 ? Opt.some(ticks) : Opt.none())
          yield* driver.send(() => Opt.some("Go"))
          yield* Deferred.await(given.started)
        })
      )))

  test("the run ends, as it stops the command and the subscription together, whose release waits for the command's", async () => {
    expect(await driven("subscription")).toBe("success")
  })

  test("the run ends, as it stops the command and the subscription together, where the command's release waits for the subscription's", async () => {
    expect(await driven("command")).toBe("success")
  })
})

// Found by the bug hunt of 28 November 2026, in `rehearse`, which waited for the jobs before its end, and ran
// subscriptions then. The form above, where `Close` takes `k` away while the fiber its release waits for still runs:
// the job of `Close` waits for the release of `k`, which waits for another release, which only the end gives. The
// run's end stops its fiber of effects in that job, then everything at once, and `drive` ends as the run ends. Each row
// is a fiber that the release waits for, crossed with what brings the end, once the release has begun: the
// generator of the cell that the bug was in, the scenario of a testing tool during the end (`docs/invariants.md`, "Who
// may act, and when").
describe("an end that comes while the job that stops a key waits for a release that only the end gives", () => {
  // `rehearse` runs no subscription.
  type Door = Readonly<{ open: boolean; broken: boolean; ticks: number }>
  type Knock = "Go" | "Tick" | "Close" | "Break"
  type Gates = Readonly<{
    started: Deferred.Deferred<void>
    releasing: Deferred.Deferred<void>
    released: Deferred.Deferred<void>
  }>
  const gates = Effect.all({
    started: Deferred.make<void>(),
    releasing: Deferred.make<void>(),
    released: Deferred.make<void>()
  })
  // What the release of `k` waits for: the release of `Hold`, a command under way, or that of `other`, a subscription
  // whose key stays.
  type Held = "a command under way" | "a subscription whose key stays"
  // What brings the end: the view model of the broken door throws, the scenario returns, or it fails.
  type Ending = "a view model dies" | "the scenario returns" | "the scenario fails"
  const door = ({ released, releasing, started }: Gates, held: Held): Program<{
    state: Door
    viewModel: Door
    message: Knock
    command: "Hold"
    commandServices: Scope.Scope
    key: "k" | "other"
  }> => ({
    init: { state: { open: true, broken: false, ticks: 0 } },
    update: (message) => (state) =>
      message === "Go"
        ? { state, commands: ["Hold"] }
        : message === "Close"
        ? { state: { ...state, open: false } }
        : message === "Break"
        ? { state: { ...state, broken: true } }
        : { state: { ...state, ticks: state.ticks + 1 } },
    runCommand: () =>
      Effect.addFinalizer(() => Deferred.succeed(released, undefined)).pipe(
        Effect.andThen(Deferred.succeed(started, undefined)),
        Effect.andThen(Effect.never)
      ),
    subscriptions: ({ open }) => [
      ...(open ? ["k" as const] : []),
      ...(held === "a subscription whose key stays" ? ["other" as const] : [])
    ],
    listen: (key) =>
      Channel.succeed<Knock>("Tick").pipe(
        Channel.concatWith(() => Channel.never),
        Channel.ensuring(
          key === "k"
            ? Effect.andThen(Deferred.succeed(releasing, undefined), Deferred.await(released))
            : Deferred.succeed(released, undefined)
        )
      ),
    makeViewModel: (state) => {
      if (state.broken) throw new Error("A view model of a broken door")
      return state
    }
  })
  // Both fibers run, then `Close`, and the end comes once the release of `k` has begun, which holds the job. Where the
  // view model dies, the scenario waits for the end.
  const driven = (held: Held, ending: Ending) =>
    endedWithin(Effect.flatMap(gates, (given) =>
      drive(
        door(given, held),
        Effect.fnUntraced(function*(driver) {
          if (held === "a command under way") {
            yield* driver.send(() => Opt.some<Knock>("Go"))
            yield* Deferred.await(given.started)
          }
          const subscriptions = held === "a command under way" ? 1 : 2
          yield* driver.waitFor(({ ticks }) => ticks === subscriptions ? Opt.some(ticks) : Opt.none())
          yield* driver.send(() => Opt.some<Knock>("Close"))
          yield* Deferred.await(given.releasing)
          if (ending === "a view model dies") {
            yield* driver.send(() => Opt.some<Knock>("Break"))
            return yield* Effect.never
          }
          if (ending === "the scenario fails") return yield* Effect.fail("the scenario failed")
        })
      )))
  // What the run ends with, stopped by whoever runs it: what the scenario ended with.
  const ends = (ending: Ending) =>
    ending === "a view model dies" ? "render" : ending === "the scenario fails" ? "the scenario failed" : "success"

  for (const held of ["a command under way", "a subscription whose key stays"] as const) {
    for (const ending of ["a view model dies", "the scenario returns", "the scenario fails"] as const) {
      const where = `where the release of the key waits for that of ${held}, and ${ending}`
      test(`the run ends, ${where}`, async () => {
        expect(await driven(held, ending)).toBe(ends(ending))
      })
    }
  }
})

// Found as suspects by the review of the premises of the testing tools of 26 November 2026, in `rehearse`, which ran
// subscriptions then. `Swap` stops `a`, whose release waits for `gate`, and starts `b` and `c`, with `Cmd`; `b` sends
// `Heard` as it starts, which drops `c` and starts `Reply`. The job of `Swap`, which the release holds, starts `Cmd`
// before the job of `Heard` starts `Reply`.
describe("a message heard while the job of its own start is under way", () => {
  // `rehearse` runs no subscription.
  type Job = Readonly<{ a: boolean; b: boolean; c: boolean; applied: ReadonlyArray<"Swap" | "Heard"> }>
  type JobMessage = "Swap" | "Heard"
  type Signals = Readonly<{
    releasing: Deferred.Deferred<void>
    gate: Deferred.Deferred<void>
    replied: Deferred.Deferred<void>
    log: Array<string>
  }>
  const signals = Effect.gen(function*(): Effect.fn.Return<Signals> {
    return {
      releasing: yield* Deferred.make<void>(),
      gate: yield* Deferred.make<void>(),
      replied: yield* Deferred.make<void>(),
      log: []
    }
  })
  const jobbing = (
    { releasing, gate, replied, log }: Signals
  ): Program<{ state: Job; viewModel: Job; message: JobMessage; command: "Cmd" | "Reply"; key: "a" | "b" | "c" }> => ({
    init: { state: { a: true, b: false, c: false, applied: [] } },
    update: (message) => (state) =>
      message === "Swap"
        ? { state: { a: false, b: true, c: true, applied: [...state.applied, message] }, commands: ["Cmd"] }
        : { state: { ...state, c: false, applied: [...state.applied, message] }, commands: ["Reply"] },
    runCommand: (command) => {
      switch (command) {
        case "Cmd":
          return Effect.sync(() => log.push("Cmd")).pipe(Effect.as(Opt.none()))
        case "Reply":
          return Effect.sync(() => log.push("Reply")).pipe(
            Effect.andThen(Deferred.succeed(replied, undefined)),
            Effect.as(Opt.none())
          )
      }
    },
    subscriptions: ({ a, b, c }) => [
      ...(a ? ["a" as const] : []),
      ...(b ? ["b" as const] : []),
      ...(c ? ["c" as const] : [])
    ],
    listen: (key) => {
      switch (key) {
        case "a":
          return Channel.never.pipe(
            Channel.ensuring(Effect.andThen(Deferred.succeed(releasing, undefined), Deferred.await(gate)))
          )
        case "b":
          return Channel.succeed<JobMessage>("Heard").pipe(Channel.concatWith(() => Channel.never))
        case "c":
          return Channel.never
      }
    },
    makeViewModel: (state) => state
  })
  const after: Job = { a: false, b: true, c: false, applied: ["Swap", "Heard"] }

  test("in the run, the commands of the job start before those of the message its start sends", async () => {
    const seen = await Effect.runPromise(Effect.gen(function*() {
      const given = yield* signals
      return yield* drive(
        jobbing(given),
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(() => Opt.some<JobMessage>("Swap"))
          yield* Deferred.await(given.releasing)
          const meanwhile = [...given.log]
          yield* Deferred.succeed(given.gate, undefined)
          yield* Deferred.await(given.replied)
          const viewModel = yield* driver.waitFor((viewModel) =>
            viewModel.applied.length === 2 ? Opt.some(viewModel) : Opt.none()
          )
          return { meanwhile, started: [...given.log], viewModel }
        })
      )
    }))
    expect(seen).toEqual({ meanwhile: [], started: ["Cmd", "Reply"], viewModel: after })
  })
})

// The cells of the table of the actors that no search reaches (`docs/invariants.md`, "Who may act, and when"), each
// checked by the property of a step: an entry made there does what the same entry does right after the outermost call.

// A `stop` of the guide's "Running" called twice interrupts the run twice: the second comes while the end waits for a
// release that the test holds.
describe("whoever runs the program, during the end of the run", () => {
  type Held = Program<{ state: number; viewModel: number; message: "Go"; key: "held" }>
  const holding = (
    started: Deferred.Deferred<void>,
    releasing: Deferred.Deferred<void>,
    free: Deferred.Deferred<void>
  ) =>
    Effect.acquireUseRelease(
      Deferred.done(started, Exit.void),
      () => Effect.never,
      () =>
        Deferred.done(releasing, Exit.void).pipe(
          Effect.andThen(Deferred.await(free)),
          Effect.andThen(Effect.die("released"))
        )
    )
  test("a second interruption of the run as it ends ends with the first, once the run has ended", async () => {
    const [started, releasing, free] = [
      Deferred.makeUnsafe<void>(),
      Deferred.makeUnsafe<void>(),
      Deferred.makeUnsafe<void>()
    ]
    const held: Held = {
      init: { state: 0 },
      update: () => (count) => ({ state: count + 1 }),
      subscriptions: () => ["held"],
      listen: () => Channel.fromEffectDone(holding(started, releasing, free)),
      makeViewModel: (count) => count
    }
    const { app, run } = start(held)
    const fiber = Effect.runFork(run)
    const log: Array<string> = []
    const stop = (name: string) =>
      Effect.runPromise(
        Fiber.interrupt(fiber).pipe(
          Effect.andThen(Fiber.await(fiber)),
          Effect.tap(() => Effect.sync(() => log.push(name)))
        )
      )
    await Effect.runPromise(Deferred.await(started))
    const first = stop("first")
    await Effect.runPromise(Deferred.await(releasing))
    const second = stop("second")
    app.dispatch("Go")
    log.push("freed")
    Deferred.doneUnsafe(free, Exit.void)
    const [once, again] = await Promise.all([first, second])
    const defects = Exit.isFailure(once)
      ? once.cause.reasons.filter(Cause.isDieReason).map(({ defect }) =>
        defect instanceof ProgramDefect ? `${defect.where}: ${String(defect.cause)}` : String(defect)
      )
      : []
    expect({ same: again === once, defects, log: [...log].sort(), first: log[0], count: app.viewModel() }).toEqual({
      same: true,
      defects: ["subscription: released"],
      log: ["first", "freed", "second"],
      first: "freed",
      count: 0
    })
  })
})

// A command that a service of the test's holds, as "Testing tools" holds one, freed by a wait of the scenario that
// the call that applied a poke wakes as it returns (`owe`), or by the scenario once the dispatch of the poke has
// returned: its answer is applied in an outermost call of its own either way, and wakes the waits of its state.
describe("the program's effects, in a wake of the finally, under drive", () => {
  class Disk extends Context.Service<Disk, { readonly store: Effect.Effect<void> }>()("Disk") {}
  type Saving = Readonly<{ saving: boolean; saved: number; pokes: number }>
  const saving: Program<
    { state: Saving; viewModel: Saving; message: "Save" | "Saved" | "Poke"; command: "Store"; commandServices: Disk }
  > = {
    init: { state: { saving: false, saved: 0, pokes: 0 } },
    update: (message) => (state) => {
      switch (message) {
        case "Save":
          return { state: { ...state, saving: true }, commands: ["Store"] }
        case "Saved":
          return { state: { ...state, saving: false, saved: state.saved + 1 } }
        case "Poke":
          return { state: { ...state, pokes: state.pokes + 1 } }
      }
    },
    runCommand: () =>
      Effect.service(Disk).pipe(Effect.flatMap(({ store }) => store), Effect.as(Opt.some<"Saved">("Saved"))),
    subscriptions: () => [],
    makeViewModel: (state) => state
  }
  const played = (woken: boolean) => {
    const [started, free] = [Deferred.makeUnsafe<void>(), Deferred.makeUnsafe<void>()]
    return drive(
      saving,
      Effect.fnUntraced(function*(driver) {
        yield* driver.send(() => Opt.some<"Save">("Save"))
        yield* Deferred.await(started)
        // Waits on the state of the poke: woken as the call that applied it returns, it frees the command there.
        const freeing = yield* Effect.forkChild(
          driver.waitFor(({ pokes }) => pokes === 1 ? Opt.some(pokes) : Opt.none()).pipe(
            Effect.andThen(Effect.sync(() => woken && Deferred.doneUnsafe(free, Exit.void)))
          ),
          { startImmediately: true }
        )
        const saved = yield* Effect.forkChild(
          driver.waitFor((viewModel) => viewModel.saved === 1 ? Opt.some(viewModel) : Opt.none()),
          { startImmediately: true }
        )
        yield* Effect.sync(() => driver.dispatch("Poke"))
        if (!woken) Deferred.doneUnsafe(free, Exit.void)
        yield* Fiber.join(freeing)
        return { saved: yield* Fiber.join(saved), now: yield* driver.viewModel }
      })
    ).pipe(
      Effect.provideService(Disk, {
        store: Deferred.done(started, Exit.void).pipe(Effect.andThen(Deferred.await(free)))
      })
    )
  }
  test("a command freed by a wait that a step wakes answers as one freed right after the call returns", async () => {
    const [inWake, after] = [await Effect.runPromise(played(true)), await Effect.runPromise(played(false))]
    expect(inWake).toEqual(after)
    expect(after.saved).toEqual({ saving: false, saved: 1, pokes: 1 })
  })
})

// Whoever runs the program may interrupt it at any yield of the scheduler: the run, and each tool, holds its start and
// its end in a region nothing interrupts, and an interruption before it or inside what it restores must leave nothing
// behind. Effect's own scheduler is made to yield each fiber at each operation (`Scheduler.MaxOpsBeforeYield`), and
// runs a batch of tasks only when the test runs it: interrupted once `batches` have run, the fiber of whoever runs it
// has done at most as many operations, one in each batch where it was not waiting. The fibers left are counted as that
// fiber ends, as whoever awaits the interruption would see them; what is held, once every task has run, since only a
// fiber counted then could still release it.
describe("the run and each tool, interrupted by whoever runs it at any yield of the scheduler", () => {
  type Held = Program<{ state: number; viewModel: number; message: "Break"; command: "Hold"; key: "held" }>
  // What the program holds as it runs: a command and a subscription, each until it is interrupted. `reached` says
  // that the setup is over: the scenario has begun, or, where there is none, the command has started.
  type Seen = { held: number; reached: boolean; applied: number }
  const holding = (seen: Seen, reached: boolean) =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        seen.held += 1
        if (reached) seen.reached = true
      }),
      () => Effect.never,
      () =>
        Effect.sync(() => {
          seen.held -= 1
        })
    )
  const held = (seen: Seen, scenario: boolean): Held => ({
    init: { state: 0, commands: ["Hold"] },
    update: () => () => {
      seen.applied += 1
      throw new Error("a rule of the program broken")
    },
    runCommand: () => holding(seen, !scenario),
    subscriptions: () => ["held"],
    listen: () => Channel.fromEffectDone(holding(seen, false)),
    makeViewModel: (state) => state
  })
  const scenario = (seen: Seen) =>
    Effect.sync(() => {
      seen.reached = true
    }).pipe(Effect.andThen(Effect.never))
  // Each row gives what whoever runs it runs, and, for the run, what its handle says once it has ended.
  type Row = (seen: Seen) => Readonly<{ effect: Effect.Effect<unknown, unknown>; after?: () => string }>
  // Runs `effect` until `batches` of tasks have run, or none is left, interrupts it, and runs it to its end. It
  // gives how many batches ran before the interruption, and how many fibers were left as the fiber ended: those left
  // once every task has run, where the interruption came before the effect began.
  const interruptedAfter = (effect: Effect.Effect<unknown, unknown>, batches: number) => {
    let live = 0
    const metrics: Metric.FiberRuntimeMetricsService = {
      recordFiberStart: () => {
        live += 1
      },
      recordFiberEnd: () => {
        live -= 1
      }
    }
    let left: number | undefined
    const tasks: Array<() => void> = []
    const scheduler = new Scheduler.MixedScheduler("async", (task) => (tasks.push(task), () => undefined))
    const fiber = Effect.runFork(
      effect.pipe(
        Effect.onExit(() =>
          Effect.sync(() => {
            left = live
          })
        ),
        Effect.provideService(Metric.FiberRuntimeMetrics, metrics),
        Effect.provideService(Scheduler.MaxOpsBeforeYield, 1)
      ),
      { scheduler }
    )
    let ran = 0
    while (ran < batches && tasks.length > 0) {
      tasks.shift()?.()
      ran += 1
    }
    fiber.interruptUnsafe()
    while (tasks.length > 0) tasks.shift()?.()
    return { ran, exit: fiber.pollUnsafe(), left: left ?? live }
  }
  const outcome = (row: Row, batches: number) => {
    const seen: Seen = { held: 0, reached: false, applied: 0 }
    const { after, effect } = row(seen)
    const { exit, left, ran } = interruptedAfter(effect, batches)
    const held = seen.held
    const ended = exit === undefined
      ? "never ended"
      : Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)
      ? left === 0 && held === 0 ? (after?.() ?? "stopped") : `${left} fibers left, ${held} held`
      : Exit.isSuccess(exit)
      ? "succeeded"
      : `died of ${Cause.prettyErrors(exit.cause).map(({ message }) => message).join(", ")}`
    return { ran, reached: seen.reached, ended }
  }
  // Every batch of the setup, then once it is over: the last interruption meets what runs as the setup is done.
  const sweep = (row: Row) => {
    const quiet = outcome(row, Number.POSITIVE_INFINITY)
    const outcomes = Array.from({ length: quiet.ran }, (_, index) => outcome(row, index + 1).ended)
    return { reached: quiet.reached, outcomes: [...outcomes, quiet.ended] }
  }
  const rows: ReadonlyArray<readonly [string, Row]> = [
    [
      "run",
      (seen) => {
        const { app, run } = start(held(seen, false))
        return {
          effect: run,
          // Once interrupted, a handle whose later run is refused had begun, and applies no message; one that
          // applies it never began. The later run reads only the invariant of `begun` in `startWith`, set inside the
          // region alone: what it does where the run never began is unspecified.
          after: () => {
            app.dispatch("Break")
            const { exit } = interruptedAfter(run, Number.POSITIVE_INFINITY)
            const defects = exit !== undefined && Exit.isFailure(exit)
              ? Cause.prettyErrors(exit.cause).map(({ message }) => message)
              : []
            const runOnce = defects.some((message) => message.includes("run once"))
            return seen.applied === 0 && runOnce
              ? "stopped"
              : seen.applied === 1 && !runOnce
              ? "never begun"
              : `applied ${seen.applied}, then ${defects.join(", ")}`
          }
        }
      }
    ],
    ["drive", (seen) => ({ effect: drive(held(seen, true), () => scenario(seen)) })],
    // The command runs inside the scenario's call, and holds what it acquired there.
    ["rehearse", (seen) => ({ effect: rehearse(held(seen, false), (rehearsal) => rehearsal.runAll) })]
  ]
  for (const [name, row] of rows) {
    test(
      `${name}: never begun, or stopped, with no fiber left and nothing held, wherever the interruption reaches it`,
      () => {
        const { reached, outcomes } = sweep(row)
        expect(outcomes.filter((ended) => ended !== "stopped" && ended !== "never begun")).toEqual([])
        expect({ reached, sweeps: outcomes.length > 1 }).toEqual({ reached: true, sweeps: true })
      },
      Number.POSITIVE_INFINITY
    )
  }
})
