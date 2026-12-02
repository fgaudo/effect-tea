// The contract of the testing tools: one program and its inputs given alike to each tool and to the run.
import { describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Channel from "effect/Channel"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Hash from "effect/Hash"
import * as Metric from "effect/Metric"
import * as Opt from "effect/Option"
import * as Scheduler from "effect/Scheduler"
import type * as Scope from "effect/Scope"
import { ProgramDefect } from "../defect.ts"
import type { Applied, Ignored } from "../engine.ts"
import type { Program } from "../program.ts"
import { start } from "../run.ts"
import { reject, type Update } from "../update.ts"
import { applyAll } from "./apply-all.ts"
import { drive, type Driver } from "./drive.ts"
import { type Rehearsal, rehearse } from "./rehearse.ts"
import { simulate } from "./simulate.ts"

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

type DraftModel = Readonly<{
  draft: Draft
  type: (text: string) => Opt.Option<Edit>
  save: Opt.Option<Edit>
  cancel: Opt.Option<Edit>
}>

const empty: Draft = { text: "", isSaving: false, saved: [], ticks: 0 }

const draftProgram = (
  answer: Effect.Effect<void>,
  ticking: boolean
): Program<{ state: Draft; model: DraftModel; message: Edit; command: Store; key: "ticks" }> => ({
  init: { state: empty },
  update: edit,
  runCommand: ({ text }) => Effect.as(answer, Opt.some<Edit>({ _tag: "Stored", text })),
  subscriptions: (draft) => ticking && draft.isSaving ? ["ticks" as const] : [],
  listen: () => Channel.succeed<Edit>({ _tag: "Tick" }).pipe(Channel.concatWith(() => Channel.never)),
  makeModel: (draft) => ({
    draft,
    type: (text) => draft.isSaving ? Opt.none() : Opt.some({ _tag: "Typed", text }),
    save: draft.isSaving || draft.text === "" ? Opt.none() : Opt.some({ _tag: "Save" }),
    cancel: draft.isSaving ? Opt.some({ _tag: "Cancel" }) : Opt.none()
  })
})

const idle = ({ draft }: DraftModel) => draft.isSaving ? Opt.none() : Opt.some(draft)

/** Runs `scenario` with `drive`, and returns what `onApplied` and `onIgnored` heard. */
const recorded = Effect.fnUntraced(function*<A>(
  program: ReturnType<typeof draftProgram>,
  scenario: Parameters<typeof drive<Draft, DraftModel, Edit, Store, never, A>>[1],
  // Told the count of the messages ignored so far, each time one is.
  told: (ignored: number) => undefined = () => undefined
) {
  const applied: Array<Applied<Draft, Edit, Store>> = []
  const ignored: Array<Ignored<Draft, Edit>> = []
  const result = yield* drive(program, scenario, {
    onApplied: (heard) => void applied.push(heard),
    onIgnored: (heard) => told(ignored.push(heard))
  })
  return { result, applied, ignored }
})

// The three that play a program: the run, through `drive`, `rehearse` and `simulate`. A scenario written for one of
// them is given to the others where they can play it, so that a scenario found in one tool reaches the others.
type Tool = "the run" | "rehearse" | "simulate"

/**
 * One test for each of the run, `rehearse` and `simulate`, playing the same scenario, with one expectation of what each
 * play ended with. A tool that cannot play the scenario is given, in place of its play, why.
 */
const eachTool = <A>(
  name: (tool: Tool) => string,
  plays: { readonly [tool in Tool]: Effect.Effect<unknown, unknown> | string },
  ended: (exit: Exit.Exit<unknown, unknown>) => A,
  expected: A
) => {
  for (const tool of ["the run", "rehearse", "simulate"] as const) {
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

describe("the testing tools and the run, on the same program and inputs", () => {
  test("a session the run records with onApplied plays again with applyAll, step by step", async () => {
    const { applied } = await Effect.runPromise(
      recorded(
        draftProgram(Effect.void, true),
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(({ type }) => type("a"))
          yield* driver.send(({ save }) => save)
          yield* driver.waitFor(({ draft }) => draft.saved.length === 1 ? Opt.some(draft) : Opt.none())
        })
      )
    )
    const replayed = applied.map((_, index) =>
      applyAll(edit, applied.slice(0, index + 1).map(({ message }) => message), empty)
    )
    expect(replayed.map(({ state }) => state)).toEqual(applied.map(({ after }) => after))
    expect(replayed.at(-1)?.commands).toEqual(applied.flatMap(({ commands }) => commands))
  })

  test("simulate ends where the run ends, when every command answers at once and nothing ticks", async () => {
    const program = draftProgram(Effect.void, false)
    // Each message, with what shows that the run has applied it, its command's answer included.
    const steps: ReadonlyArray<readonly [Edit, (draft: Draft) => boolean]> = [
      [{ _tag: "Typed", text: "a" }, (draft) => draft.text === "a"],
      [{ _tag: "Save" }, (draft) => draft.saved.length === 1 && !draft.isSaving],
      [{ _tag: "Typed", text: "b" }, (draft) => draft.text === "b"],
      [{ _tag: "Save" }, (draft) => draft.saved.length === 2 && !draft.isSaving]
    ]
    const simulation = await Effect.runPromise(simulate(program, steps.map(([message]) => message), program.init))
    const { result, applied } = await Effect.runPromise(recorded(
      program,
      Effect.fnUntraced(function*(driver) {
        let last = empty
        for (const [message, done] of steps) {
          yield* driver.send(() => Opt.some(message))
          last = yield* driver.waitFor(({ draft }) => done(draft) ? Opt.some(draft) : Opt.none())
        }
        return last
      })
    ))
    expect(result).toEqual(simulation.state)
    expect(applied.map(({ message }) => message)).toEqual([...simulation.applied])
    expect(applied.flatMap(({ commands }) => commands)).toEqual([...simulation.commands])
    expect(simulation.ignored).toEqual([])
  })

  test("rehearse and the run end in the same state and ignore the same messages, a late answer and a tick included", async () => {
    const program = draftProgram(Effect.void, true)
    const rehearsed = await Effect.runPromise(rehearse(
      program,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(({ type }) => type("a"))
        yield* rehearsal.send(({ save }) => save)
        yield* rehearsal.hearNext((key) => key === "ticks")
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
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(({ type }) => type("a"))
          yield* driver.send(({ save }) => save)
          yield* driver.waitFor(({ draft }) => draft.ticks === 1 ? Opt.some(draft) : Opt.none())
          yield* driver.send(({ cancel }) => cancel)
          const cancelled = yield* driver.waitFor(idle)
          yield* Deferred.succeed(answer, undefined)
          // The late answer is ignored, so no model shows it: `onIgnored` tells. Bounded, so that a run that ignores
          // fewer than `rehearse` still ends.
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

describe("the order of the answers of commands started together", () => {
  // `Go` starts `A` and `B`; `A`'s answer starts `C`. Every command answers at once, and `update` writes down the
  // order in which the answers arrive.
  type Order = Readonly<{ heard: ReadonlyArray<string> }>
  type Answer = Readonly<{ _tag: "Go" }> | Readonly<{ _tag: "Answered"; by: string }>
  const ordered: Program<{ state: Order; model: Order; message: Answer; command: string }> = {
    init: { state: { heard: [] } },
    update: (message) => ({ heard }) =>
      message._tag === "Go"
        ? { state: { heard }, commands: ["A", "B"] }
        : { state: { heard: [...heard, message.by] }, commands: message.by === "A" ? ["C"] : [] },
    runCommand: (command) => Effect.succeedSome<Answer>({ _tag: "Answered", by: command }),
    subscriptions: () => [],
    makeModel: (order) => order
  }

  // `rehearse` runs the oldest pending command first, and `simulate` the oldest started.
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
      ),
      simulate: Effect.map(simulate(ordered, [{ _tag: "Go" }], ordered.init), ({ state }) => state.heard)
    },
    valueOf,
    ["A", "B", "C"]
  )
})

describe("a subscription that sends A, then ends with B", () => {
  // `simulate` runs no subscription.
  // Listens under `k` while `listening`; `Stop` and `Listen` make the key go away and come back.
  type Log = Readonly<{ heard: ReadonlyArray<string>; listening: boolean }>
  type Said = "A" | "B" | "Stop" | "Listen"
  const said: Program<{ state: Log; model: Log; message: Said; key: "k" }> = {
    init: { state: { heard: [], listening: true } },
    update: (message) => (log) =>
      message === "Stop" || message === "Listen"
        ? { state: { ...log, listening: message === "Listen" } }
        : { state: { ...log, heard: [...log.heard, message] } },
    subscriptions: ({ listening }) => listening ? ["k" as const] : [],
    listen: () => Channel.succeed<Said>("A").pipe(Channel.concatWith(() => Channel.end<Said>("B"))),
    makeModel: (log) => log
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

  test("rehearse's hearNext hears it as the run does, and nothing more until its key comes back", async () => {
    const { heard, failures } = await Effect.runPromise(rehearse(
      said,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.hearNext((key) => key === "k")
        yield* rehearsal.hearNext((key) => key === "k")
        const failures = yield* Effect.forEach(
          [rehearsal.hearNext((key) => key === "k"), rehearsal.hear((key) => key === "k", "A")],
          (after) =>
            Effect.map(Effect.exit(after), (exit) => Exit.isFailure(exit) ? String(Cause.squash(exit.cause)) : "")
        )
        yield* rehearsal.send(() => Opt.some("Stop"))
        yield* rehearsal.send(() => Opt.some("Listen"))
        yield* rehearsal.hearNext((key) => key === "k")
        yield* rehearsal.hearNext((key) => key === "k")
        return { heard: (yield* rehearsal.state).heard, failures }
      })
    ))
    expect(heard).toEqual(["A", "B", "A", "B"])
    expect(failures).toEqual([
      expect.stringContaining("The subscription under k has ended"),
      expect.stringContaining("The subscription under k has ended")
    ])
  })
})

describe("how a stopped subscription ends", () => {
  // `simulate` runs no subscription.
  // Listening under `ticks` until the first `Tick`, which makes the key go away; the subscription tells `ended` how
  // it ended, as a release that reads its exit sees it.
  type Listening = Readonly<{ listening: boolean }>
  type Listener = Program<{ state: Listening; model: Listening; message: "Tick"; key: "ticks" }>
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
    makeModel: (listening) => listening
  })

  test("in the run, the subscription whose key went away is interrupted", async () => {
    const end = await Effect.runPromise(Effect.gen(function*() {
      const ended = yield* Deferred.make<string>()
      return yield* drive(listener(ended), () => Deferred.await(ended))
    }))
    expect(end).toBe("interrupted")
  })

  test("rehearse interrupts the subscription hearNext started once its key goes away, as the run does", async () => {
    const end = await Effect.runPromise(Effect.gen(function*() {
      const ended = yield* Deferred.make<string>()
      return yield* rehearse(
        listener(ended),
        (rehearsal) => Effect.andThen(rehearsal.hearNext((key) => key === "ticks"), Deferred.await(ended))
      )
    }))
    expect(end).toBe("interrupted")
  })

  test("rehearse fails, as the run dies, on a defect of what a subscription releases when the scenario ends", async () => {
    const dying: Listener = {
      ...listener(Deferred.makeUnsafe<string>()),
      subscriptions: () => ["ticks" as const],
      listen: () =>
        Channel.succeed<"Tick">("Tick").pipe(
          Channel.concatWith(() => Channel.never),
          Channel.onExit(() => Effect.die("release"))
        )
    }
    const exit = await Effect.runPromiseExit(
      rehearse(dying, (rehearsal) => rehearsal.hearNext((key) => key === "ticks"))
    )
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    expect(defect instanceof ProgramDefect && defect.where === "subscription" && defect.cause).toBe("release")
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
    const exit = await Effect.runPromiseExit(drive(dying, (driver) => driver.model))
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    expect(defect instanceof ProgramDefect && defect.where === "subscription" && defect.cause).toBe("release")
  })

  // `Stop` makes the key go away; the subscription ticks once, then waits, and dies as it releases what it holds.
  type Stopping = Program<{ state: Listening; model: Listening; message: "Tick" | "Stop"; key: "ticks" }>
  const stopping: Stopping = {
    init: { state: { listening: true } },
    update: (message) => (state) => message === "Stop" ? { state: { listening: false } } : { state },
    subscriptions: ({ listening }) => listening ? ["ticks" as const] : [],
    listen: () =>
      Channel.succeed<"Tick" | "Stop">("Tick").pipe(
        Channel.concatWith(() => Channel.never),
        Channel.onExit(() => Effect.die("release"))
      ),
    makeModel: (listening) => listening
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
    { state: Listening; model: Listening; message: "Tick" | "Stop"; command: "Note"; key: "ticks" }
  > = {
    ...stopping,
    update: (message) => (state) =>
      message === "Stop" ? { state: { listening: false }, commands: ["Note"] } : { state },
    runCommand: () => Effect.succeedNone
  }

  test("in the run, the message whose release dies is applied whole, with its commands", async () => {
    const applied: Array<unknown> = []
    const exit = await Effect.runPromiseExit(drive(
      noting,
      (driver) => Effect.andThen(driver.send(() => Opt.some("Stop")), Effect.never),
      {
        onApplied: ({ message, after, commands }) => {
          if (message === "Stop") applied.push({ after, commands })
        }
      }
    ))
    expect(reasonsOf(exit)).toEqual(["release"])
    expect(applied).toEqual([{ after: { listening: false }, commands: ["Note"] }])
  })

  // Whether the call that sent it returns, and whether its commands are pending, is unspecified, as the run may end
  // before it starts them; what is asked after it fails with the defect, and so does the rehearsal.
  test("rehearse applies the message whose release dies, as the run does, and what is asked after fails with the defect", async () => {
    const seen: Array<unknown> = []
    const exit = await Effect.runPromiseExit(rehearse(
      noting,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.hearNext((key) => key === "ticks")
        yield* Effect.exit(rehearsal.send(() => Opt.some("Stop")))
        const after = yield* Effect.exit(rehearsal.send(() => Opt.some("Tick")))
        seen.push(yield* rehearsal.state, reasonsOf(after))
      })
    ))
    expect(reasonsOf(exit)).toEqual(["release"])
    expect(seen).toEqual([{ listening: false }, ["release"]])
  })

  // A `hearNext` waiting when the key goes away fails with what its subscription ended with, the interruption by the
  // rehearsal included; the scenario that joins it fails with that, and still the rehearsal's cause holds the defect
  // alone, as the run's does. The call waits on the start once its job is done, which `Tick`, sent after it, waits for;
  // one whose job comes after `Stop` finds the key gone, and is told once `Stop`'s job has released it, all the same.
  test("rehearse fails with the defect alone, as the run dies, though a hearNext waited", async () => {
    const exits = await Effect.runPromise(Effect.forEach([true, false], (waits) =>
      Effect.exit(rehearse(
        stopping,
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.hearNext((key) => key === "ticks")
          // Started on this stack, the call has offered its job before `Tick` and `Stop` are sent.
          const waiting = yield* Effect.forkChild(rehearsal.hearNext((key) => key === "ticks"), {
            startImmediately: true
          })
          if (waits) yield* rehearsal.send(() => Opt.some("Tick"))
          yield* Effect.exit(rehearsal.send(() => Opt.some("Stop")))
          return yield* Fiber.join(waiting)
        })
      ))))
    expect(exits.map(reasonsOf)).toEqual([["release"], ["release"]])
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
          const shown = yield* driver.waitFor((model) => model.listening ? Opt.none() : Opt.some(model))
          yield* Deferred.succeed(seen, undefined)
          return shown
        })
      )
    }))
    expect(shown).toEqual({ listening: false })
  })

  test("rehearse writes the state that stops a subscription before its release, as the run makes it current", async () => {
    const shown = await Effect.runPromise(Effect.gen(function*() {
      const releasing = yield* Deferred.make<void>()
      const seen = yield* Deferred.make<void>()
      return yield* rehearse(
        awaiting(releasing, seen),
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.hearNext((key) => key === "ticks")
          const stopped = yield* Effect.forkChild(rehearsal.send(() => Opt.some("Stop")), { startImmediately: true })
          yield* Deferred.await(releasing)
          const shown = [yield* rehearsal.state, yield* rehearsal.model]
          yield* Deferred.succeed(seen, undefined)
          yield* Fiber.join(stopped)
          return shown
        })
      )
    }))
    expect(shown).toEqual([{ listening: false }, { listening: false }])
  })
})

describe("what the run dies of, and the tools fail on", () => {
  // A program that listens under `ticks`, and counts what it hears.
  type Row = Readonly<{ seen: number }>
  const row: Program<{ state: Row; model: number; message: "Seen"; key: "ticks" }> = {
    init: { state: { seen: 0 } },
    update: () => ({ seen }) => ({ state: { seen: seen + 1 } }),
    subscriptions: () => ["ticks" as const],
    listen: () => Channel.never,
    makeModel: ({ seen }) => seen
  }
  // A program whose subscriptions throw once a message is applied: the run reconciles the keys of the state after with
  // those of the state before, in the thunk of the step.
  const renewing: Program<{ state: Row; model: number; message: "Seen"; key: "ticks" }> = {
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
      rehearse: rehearse(renewing, (rehearsal) => rehearsal.send(() => Opt.some("Seen"))),
      simulate: simulate(renewing, ["Seen"], renewing.init)
    },
    diesInSubscriptions,
    true
  )

  // A command or a subscription that interrupts itself is a defect of the run (`diesIn`), and of the tools, which
  // would otherwise interrupt the test's own fiber, with no defect that says where.
  const diedIn = (exit: Exit.Exit<unknown, unknown>) => {
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    return defect instanceof ProgramDefect ? defect.where : undefined
  }

  const quitting: Program<{ state: Row; model: number; message: "Go"; command: "Quit" }> = {
    init: { state: { seen: 0 } },
    update: () => (state) => ({ state, commands: ["Quit"] }),
    runCommand: () => Effect.interrupt,
    subscriptions: () => [],
    makeModel: ({ seen }) => seen
  }

  eachTool(
    dies("in a command, on a command interrupting itself"),
    {
      "the run": drive(
        quitting,
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(() => Opt.some("Go"))
          // The run dies before any model could end the wait.
          return yield* driver.waitFor(() => Opt.none())
        })
      ),
      rehearse: rehearse(
        quitting,
        (rehearsal) => rehearsal.send(() => Opt.some("Go")).pipe(Effect.andThen(rehearsal.runAll))
      ),
      simulate: simulate(quitting, ["Go"], quitting.init)
    },
    diedIn,
    "command"
  )

  // `listen` is called in the subscription's fiber, as `runCommand` is in the command's: what it throws dies there,
  // with the key it was given.
  type Feed = Readonly<{ _tag: "Feed"; room: string }>
  const unheard = new Error("boom")
  const unlistened: Program<{ state: Row; model: number; message: "Seen"; key: Feed }> = {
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
      rehearse: rehearse(
        unlistened,
        (rehearsal) => rehearsal.hearNext((key) => Equal.equals(key, { _tag: "Feed", room: "a" }))
      ),
      simulate: "runs no subscription"
    },
    diedOfListen,
    { where: "subscription", key: { _tag: "Feed", room: "a" }, cause: true }
  )

  const leaving: Program<{ state: Row; model: number; message: "Seen"; key: "ticks" }> = {
    ...row,
    listen: () => Channel.fromEffect(Effect.interrupt).pipe(Channel.mapDone((): "Seen" => "Seen"))
  }

  eachTool(
    dies("in a subscription, on a subscription interrupting itself"),
    {
      "the run": drive(leaving, () => Effect.never),
      rehearse: rehearse(leaving, (rehearsal) => rehearsal.hearNext((key) => key === "ticks")),
      simulate: "runs no subscription"
    },
    diedIn,
    "subscription"
  )

  // One that interrupts itself just as it is interrupted, with both interruptions in its cause, is still a defect
  // (`diesIn`). The gate is the fiber's own: uninterruptible, it waits until the interruption has reached it, then
  // joins a fiber it interrupted.
  const untilInterrupted: Effect.Effect<void> = Effect.suspend(() =>
    Effect.exit(Effect.interruptible(Effect.void)).pipe(
      Effect.flatMap((exit) =>
        Exit.isFailure(exit) ? Effect.void : Effect.yieldNow.pipe(Effect.andThen(untilInterrupted))
      )
    )
  )

  const interruptsItselfOnceInterrupted = Effect.fnUntraced(function*(started: Deferred.Deferred<void>) {
    yield* Deferred.succeed(started, undefined)
    yield* untilInterrupted
    const interrupted = yield* Effect.forkChild(Effect.never)
    yield* Fiber.interrupt(interrupted)
    return yield* Fiber.join(interrupted)
  }, Effect.uninterruptible)

  const lingering = (started: Deferred.Deferred<void>) =>
    ({
      ...quitting,
      runCommand: () => interruptsItselfOnceInterrupted(started)
    }) satisfies typeof quitting

  // Fails with what the play ended with, interrupted once the command has started.
  const interruptedOnce = Effect.fnUntraced(function*(
    running: (started: Deferred.Deferred<void>) => Effect.Effect<unknown, unknown>
  ) {
    const started = yield* Deferred.make<void>()
    const fiber = yield* Effect.forkChild(running(started))
    yield* Deferred.await(started)
    yield* Fiber.interrupt(fiber)
    return yield* Fiber.join(fiber)
  })

  eachTool(
    dies("in a command, on a command interrupting itself as whoever runs it interrupts it"),
    {
      "the run": interruptedOnce((started) =>
        drive(lingering(started), (driver) => driver.send(() => Opt.some("Go")).pipe(Effect.andThen(Effect.never)))
      ),
      rehearse: interruptedOnce((started) =>
        rehearse(
          lingering(started),
          (rehearsal) => rehearsal.send(() => Opt.some("Go")).pipe(Effect.andThen(rehearsal.run(() => true)))
        )
      ),
      simulate: interruptedOnce((started) => simulate(lingering(started), ["Go"], quitting.init))
    },
    diedIn,
    "command"
  )

  const stopping = (
    started: Deferred.Deferred<void>
  ): Program<{ state: Row; model: number; message: "Seen"; key: "ticks" }> => ({
    ...row,
    subscriptions: ({ seen }) => seen === 0 ? ["ticks" as const] : [],
    listen: () => Channel.fromEffectDone(interruptsItselfOnceInterrupted(started))
  })

  eachTool(
    dies("in a subscription, on a subscription interrupting itself as it is stopped"),
    {
      "the run": Effect.flatMap(Deferred.make<void>(), (started) =>
        drive(
          stopping(started),
          Effect.fnUntraced(function*(driver) {
            yield* Deferred.await(started)
            yield* driver.send(() => Opt.some("Seen"))
            return yield* driver.waitFor(() => Opt.none())
          })
        )),
      rehearse: Effect.flatMap(Deferred.make<void>(), (started) =>
        rehearse(
          stopping(started),
          Effect.fnUntraced(function*(rehearsal) {
            yield* Effect.forkChild(rehearsal.hearNext((key) => key === "ticks"))
            yield* Deferred.await(started)
            yield* rehearsal.send(() => Opt.some("Seen"))
          })
        )),
      simulate: "runs no subscription"
    },
    diedIn,
    "subscription"
  )

  // Whoever stops a command as its caller's fiber, which may have interrupted a fiber before, makes a command that
  // joins it, as it is stopped, interrupt itself with the very fiber id of what it received: the run stops it with a
  // mark of its own, which tells the two apart.
  const joinsOnceInterrupted = (started: Deferred.Deferred<void>, stale: Fiber.Fiber<never>) =>
    ({
      ...quitting,
      runCommand: () =>
        Effect.uninterruptible(Effect.gen(function*() {
          yield* Deferred.succeed(started, undefined)
          yield* untilInterrupted
          return yield* Fiber.join(stale)
        }))
    }) satisfies typeof quitting

  // The end of a tool stops a command still under way, as the end of the run does, not as the fiber that ends it.
  const underWayAtTheEnd = Effect.fnUntraced(function*<A, E>(
    tool: (stale: Fiber.Fiber<never>, started: Deferred.Deferred<void>) => Effect.Effect<A, E>
  ) {
    const stale = yield* Effect.forkDetach(Effect.never)
    yield* Fiber.interrupt(stale)
    return yield* tool(stale, yield* Deferred.make<void>())
  })

  eachTool(
    dies("in a command, on a command joining, as the end stops it, a fiber its caller interrupted"),
    {
      "the run": underWayAtTheEnd((stale, started) =>
        drive(
          joinsOnceInterrupted(started, stale),
          (driver) => Effect.andThen(driver.send(() => Opt.some("Go")), Deferred.await(started))
        )
      ),
      rehearse: underWayAtTheEnd((stale, started) =>
        rehearse(
          joinsOnceInterrupted(started, stale),
          Effect.fnUntraced(function*(rehearsal) {
            yield* rehearsal.send(() => Opt.some("Go"))
            yield* Effect.forkDetach(rehearsal.run(() => true))
            yield* Deferred.await(started)
          })
        )
      ),
      simulate: "waits for each command's answer, so that none is under way at its end"
    },
    diedIn,
    "command"
  )

  // Likewise a subscription still running at the end, which the close of the tool's scope would interrupt as the fiber
  // that ends it.
  const listensOnceInterrupted = (
    started: Deferred.Deferred<void>,
    stale: Fiber.Fiber<never>
  ): Program<{ state: Row; model: number; message: "Seen"; key: "ticks" }> => ({
    ...row,
    listen: () =>
      Channel.fromEffectDone(Effect.uninterruptible(Effect.gen(function*() {
        yield* Deferred.succeed(started, undefined)
        yield* untilInterrupted
        return yield* Fiber.join(stale)
      })))
  })

  eachTool(
    dies("in a subscription, on a subscription joining, as the end stops it, a fiber its caller interrupted"),
    {
      "the run": underWayAtTheEnd((stale, started) =>
        drive(listensOnceInterrupted(started, stale), () => Deferred.await(started))
      ),
      rehearse: underWayAtTheEnd((stale, started) =>
        rehearse(
          listensOnceInterrupted(started, stale),
          Effect.fnUntraced(function*(rehearsal) {
            yield* Effect.forkDetach(rehearsal.hearNext((key) => key === "ticks"))
            yield* Deferred.await(started)
          })
        )
      ),
      simulate: "runs no subscription"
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
  type Seeded = Program<{ state: Row; model: number; message: "Go"; flags: number }>
  const seeded: Seeded = {
    init: (seen) => ({ state: { seen } }),
    update: () => (state) => ({ state: { seen: state.seen + 1 } }),
    subscriptions: () => [],
    makeModel: ({ seen }) => seen
  }
  const throwing = (): never => {
    throw new Boom()
  }
  const updating: Seeded = { ...seeded, update: () => throwing }
  const modeling: Seeded = { ...seeded, makeModel: throwing }
  const starting: Seeded = { ...seeded, init: throwing }
  const go = () => Opt.some<"Go">("Go")

  // The run dies of a command's defect, whoever waits for what the command does: in `rehearse`, a fiber of the test's
  // that nobody joins runs it.
  const exploding: Program<{ state: Row; model: number; message: "Go"; command: "Explode" }> = {
    init: { state: { seen: 0 } },
    update: () => (state) => ({ state, commands: ["Explode"] }),
    runCommand: () => Effect.die(new Boom()),
    subscriptions: () => [],
    makeModel: ({ seen }) => seen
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
          // Awaited, never joined: what the call ends with does not reach the scenario.
          yield* Fiber.await(yield* Effect.forkChild(rehearsal.run(() => true)))
        })
      ),
      simulate: simulate(exploding, ["Go"], exploding.init)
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
      rehearse: rehearse(updating, (rehearsal) => rehearsal.send(go), { flags: 0 }),
      simulate: simulate(updating, ["Go"], { state: { seen: 0 } })
    },
    said,
    ["update", "Go"]
  )

  eachTool(
    dies("in init, on an init that throws on its flags"),
    {
      "the run": drive(starting, () => Effect.never, { flags: 0 }),
      rehearse: rehearse(starting, () => Effect.void, { flags: 0 }),
      simulate: "calls no init: it starts from the step it is given"
    },
    said,
    ["init", undefined]
  )

  const ticking: Program<{ state: Row; model: number; message: "Go"; flags: number; key: "ticks" }> = {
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
      rehearse: rehearse(ticking, (rehearsal) => rehearsal.hearNext((key) => key === "ticks"), { flags: 0 }),
      simulate: "runs no subscription"
    },
    keyed,
    ["subscription", "ticks"]
  )

  // A key equal to another by its `id` alone: the test may find the program's key with another one, equal to it.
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
  const listing: Program<{ state: Row; model: number; message: "Seen"; key: Key }> = {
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
      // The test selects the key by another, equal to it.
      rehearse: rehearse(listing, (rehearsal) => rehearsal.hearNext((key) => Equal.equals(key, new Key(1, "test")))),
      simulate: "runs no subscription"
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
  type Witness = Program<{ state: Row; model: number; message: "Go"; command: "Save"; commandServices: Scope.Scope }>
  const wheres = (exit: Exit.Exit<unknown, unknown>): ReadonlyArray<unknown> =>
    Exit.isFailure(exit)
      ? exit.cause.reasons.map((reason) =>
        Cause.isDieReason(reason) && reason.defect instanceof ProgramDefect ? reason.defect.where : reason._tag
      )
      : []
  const witnessing = (
    body: Effect.Effect<never, never, Scope.Scope>,
    release: (exit: Exit.Exit<unknown, unknown>) => Effect.Effect<void>
  ): Witness => ({
    init: { state: { seen: 0 } },
    update: () => (state) => ({ state, commands: ["Save"] }),
    runCommand: () => Effect.addFinalizer(release).pipe(Effect.andThen(body)),
    subscriptions: () => [],
    makeModel: ({ seen }) => seen
  })
  // The plays of the program, `Go` sent once.
  const witnessed = (program: Witness) => ({
    "the run": drive(program, (driver) => Effect.andThen(driver.send(go), driver.waitFor(() => Opt.none()))),
    rehearse: rehearse(program, (rehearsal) => Effect.andThen(rehearsal.send(go), rehearsal.runAll)),
    simulate: simulate(program, ["Go"], program.init)
  })

  // Two releases that die of defects equal by `Equal` die of two all the same, beside the command's own. Made by one
  // function, so that no engine tells them apart by where they were made.
  class Closing extends Data.TaggedError("Closing")<object> {}
  const closing = () => new Closing()
  const twoReleasesDie = Effect.addFinalizer(() => Effect.die(closing())).pipe(Effect.andThen(Effect.die(new Boom())))

  eachTool(
    dies("of each of two equal defects of what a command that dies releases"),
    witnessed(witnessing(twoReleasesDie, () => Effect.die(closing()))),
    wheres,
    ["command", "command", "command"]
  )

  // A release that fails with the cause it is given dies of the defect of its command, which is already in it: one
  // defect, in each tool.
  const failingWith = (exit: Exit.Exit<unknown, unknown>) =>
    Exit.isFailure(exit) ? Effect.failCause(exit.cause as Cause.Cause<never>) : Effect.void

  eachTool(
    dies("of one defect on a release that fails with the cause of its command"),
    witnessed(witnessing(Effect.die(new Boom()), failingWith)),
    wheres,
    ["command"]
  )

  // A `runCommand` that throws before it returns its effect: the run suspends it, so the defect is the command's.
  const raising: Program<{ state: Row; model: number; message: "Go"; command: "Explode" }> = {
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
      ),
      simulate: simulate(raising, ["Go"], raising.init)
    },
    diedIn,
    "command"
  )

  // The subscriptions of the state the program starts from are read before any message.
  const deaf: Program<{ state: Row; model: number; message: "Seen"; key: "ticks" }> = {
    ...row,
    subscriptions: throwing
  }

  eachTool(
    dies("in subscriptions, on the subscriptions of the state it starts from"),
    {
      "the run": drive(deaf, () => Effect.never),
      rehearse: rehearse(deaf, () => Effect.void),
      simulate: simulate(deaf, [], deaf.init)
    },
    diedIn,
    "subscriptions"
  )

  // `drive` reads the model of the first state as the run starts, before `send` could select on it. `rehearse` makes
  // the model as a renderer does ("a defect of makeModel"), and `simulate` makes none.
  test("drive fails in render on a makeModel that throws, when it sends", async () => {
    const exit = await Effect.runPromiseExit(drive(modeling, (driver) => driver.send(go), { flags: 0 }))
    expect(said(exit)).toEqual(["render", undefined])
  })
})

// The run's cause holds its defects first, then the rest of what it ended with, and so does `rehearse`'s, before what
// the scenario ended with ("a defect the scenario catches fails it all the same, first, and once"): `drive`, which
// fails "as the run dies", keeps the same order. Here `update` dies on `Boom`, the run releases a subscription until
// the scenario has failed, and the scenario fails once that release has begun.
describe("a defect of the program, then a failure of the scenario", () => {
  // `rehearse` keeps the order by the test of `rehearse.test.ts` quoted above, and `simulate` runs no scenario.
  type Still = Readonly<{ still: true }>
  const booming = (
    releasing: Deferred.Deferred<void>,
    failed: Deferred.Deferred<void>
  ): Program<{ state: Still; model: Still; message: "Boom"; key: "k" }> => ({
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
    makeModel: (state) => state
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
  const saying: Program<{ state: Phase; model: Phase; message: Tagged; command: "Fetch"; key: "k" }> = {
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
    makeModel: (state) => state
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
      rehearse: rehearse(saying, (rehearsal) => Effect.exit(rehearsal.send(sending(twice)))),
      simulate: Effect.suspend(() => simulate(saying, [twice()], saying.init))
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
      ),
      simulate: simulate(saying, [{ _tag: "Fetch" }], saying.init)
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
            Effect.exit(rehearsal.hearNext((key) => key === "k"))
          )
      ),
      simulate: "runs no subscription"
    },
    sites,
    both
  )
})

// Found by the sixth premise review of November 2026. The run dies of a `makeModel` that throws as a renderer reads
// it, `drive` as it reads the model of each state, and `rehearse` as it makes the model of the state: no scenario
// meets the defect.
describe("a defect of makeModel", () => {
  // `simulate` makes no model.
  type Count = Readonly<{ count: number }>
  const modeling: Program<{ state: Count; model: number; message: "Go" }> = {
    init: { state: { count: 0 } },
    update: () => ({ count }) => ({ state: { count: count + 1 } }),
    subscriptions: () => [],
    makeModel: () => {
      throw new Error("boom")
    }
  }
  const diedIn = (exit: Exit.Exit<unknown, unknown>) => {
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    return defect instanceof ProgramDefect ? defect.where : undefined
  }

  test("rehearse fails in render, as the run dies", async () => {
    const exit = await Effect.runPromiseExit(rehearse(modeling, (rehearsal) => Effect.exit(rehearsal.model)))
    expect(diedIn(exit)).toBe("render")
  })

  test("drive fails in render, as rehearse does", async () => {
    const exit = await Effect.runPromiseExit(drive(modeling, (driver) => Effect.exit(driver.waitFor(Opt.some))))
    expect(diedIn(exit)).toBe("render")
  })

  // The model of the state the program starts from is made; that of the next one throws.
  const later: Program<{ state: Count; model: number; message: "Go" }> = {
    ...modeling,
    makeModel: ({ count }) => {
      if (count > 0) throw new Error("boom")
      return count
    }
  }

  test("the run dies in render on a makeModel that throws on a later state", async () => {
    const exit = await Effect.runPromiseExit(
      drive(later, (driver) => Effect.andThen(driver.send(() => Opt.some("Go")), Effect.never))
    )
    expect(diedIn(exit)).toBe("render")
  })

  test("rehearse fails, as the run dies, in render, on a makeModel that throws on a later state", async () => {
    const exit = await Effect.runPromiseExit(rehearse(later, (rehearsal) => rehearsal.send(() => Opt.some("Go"))))
    expect(diedIn(exit)).toBe("render")
  })

  // `Go` starts `Note` and takes `ticks` away, on a state whose model throws: `drive` reads the model in its listener,
  // on the stack of the step, and the run takes what a listener throws for a defect without raising it into the step,
  // so the step goes on whole, until the end of the run stops its fiber of effects, which may come before its commands
  // start.
  const noting: Program<{ state: Count; model: number; message: "Go" | "Tick"; command: "Note"; key: "ticks" }> = {
    init: { state: { count: 0 } },
    update: (message) => ({ count }) =>
      message === "Go" ? { state: { count: count + 1 }, commands: ["Note"] } : { state: { count } },
    runCommand: () => Effect.succeedNone,
    subscriptions: ({ count }) => count === 0 ? ["ticks" as const] : [],
    listen: () => Channel.succeed<"Go" | "Tick">("Tick").pipe(Channel.concatWith(() => Channel.never)),
    makeModel: ({ count }) => {
      if (count > 0) throw new Error("boom")
      return count
    }
  }

  test("in the run, the message whose model dies is applied whole, with its commands", async () => {
    const applied: Array<unknown> = []
    const exit = await Effect.runPromiseExit(drive(
      noting,
      (driver) => Effect.andThen(driver.send(() => Opt.some("Go")), Effect.never),
      {
        onApplied: ({ message, after, commands }) => {
          if (message === "Go") applied.push({ after, commands })
        }
      }
    ))
    expect(reasons(exit)).toEqual(["render"])
    expect(applied).toEqual([{ after: { count: 1 }, commands: ["Note"] }])
  })

  // Whether the call that sent it returns, and whether its commands are pending, is unspecified, as the run may end
  // before it starts them; what is asked after it fails with the defect, and so does the rehearsal.
  test("rehearse applies the message whose model dies, as the run does, and what is asked after fails with the defect", async () => {
    const seen: Array<unknown> = []
    const exit = await Effect.runPromiseExit(rehearse(
      noting,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.hearNext((key) => key === "ticks")
        yield* Effect.exit(rehearsal.send(() => Opt.some("Go")))
        const after = yield* Effect.exit(rehearsal.model)
        seen.push(yield* rehearsal.state, reasons(after))
      })
    ))
    expect(reasons(exit)).toEqual(["render"])
    expect(seen).toEqual([{ count: 1 }, ["render"]])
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
  // first state die, and a renderer that reads its model, as `drive` does, meets the model's defect too, and so does
  // `rehearse`, which makes the model "as a renderer told of every state that reads each one", whatever the first keys
  // did. On a later state neither reads it, since the run tells no listener of a state whose keys died.
  const bothFirst: Program<{ state: Count; model: number; message: "Go" }> = {
    ...modeling,
    subscriptions: () => {
      throw new Error("keys")
    }
  }

  // `drive` reads the first model, as a renderer that draws does: the second defect is the reader's.
  test("the run dies in subscriptions, then in render, on a first state whose model is a defect too, read", async () => {
    const exit = await Effect.runPromiseExit(drive(bothFirst, () => Effect.never))
    expect(reasons(exit)).toEqual(["subscriptions", "render"])
  })

  test("the run dies in subscriptions alone, on a first state whose model is a defect too, when none reads it", async () => {
    const exit = await Effect.runPromiseExit(start(bothFirst).run)
    expect(reasons(exit)).toEqual(["subscriptions"])
  })

  test(
    "rehearse fails in subscriptions, then in render, as the run dies, on a first state whose model is a defect too",
    async () => {
      const exit = await Effect.runPromiseExit(rehearse(bothFirst, () => Effect.never))
      expect(reasons(exit)).toEqual(["subscriptions", "render"])
    }
  )

  // As the run's death interrupts the scenario, so does this one.
  test("drive ends on the defect, though the scenario would go on", async () => {
    const exit = await Effect.runPromiseExit(
      drive(modeling, (driver) => Effect.andThen(Effect.exit(driver.waitFor(Opt.some)), Effect.never))
    )
    expect(reasons(exit)).toEqual(["render"])
  })

  test("drive fails, as rehearse does, in render alone: the scenario that would catch it never meets it", async () => {
    const failing = <R>(caught: Effect.Effect<unknown, never, R>) => Effect.andThen(caught, Effect.fail("oops"))
    const rehearsed = await Effect.runPromiseExit(
      rehearse(modeling, (rehearsal) => failing(Effect.exit(rehearsal.model)))
    )
    const driven = await Effect.runPromiseExit(
      drive(modeling, (driver) => failing(Effect.exit(driver.waitFor(Opt.some))))
    )
    expect(reasons(rehearsed)).toEqual(["render"])
    expect(reasons(driven)).toEqual(["render"])
  })
})

// The end of a tool, as the end of the run: once `drive` or `rehearse` has ended, what a fiber of the test's that the
// scenario did not join sends reaches nothing of the program.
describe("a fiber of the test's that sends once the tool has ended", () => {
  // `simulate` runs no scenario, so no fiber of the test's sends to it.
  type Count = Readonly<{ count: number }>
  const counting = (applied: Array<"Go">): Program<{ state: Count; model: Count; message: "Go" }> => ({
    init: { state: { count: 0 } },
    update: (message) => ({ count }) => {
      applied.push(message)
      return { state: { count: count + 1 } }
    },
    subscriptions: () => [],
    makeModel: (state) => state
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

  test("in rehearse, it reaches no update, and its call is interrupted", async () => {
    const applied: Array<"Go"> = []
    let sent: Fiber.Fiber<void> | undefined
    const exit = await Effect.runPromise(
      late((ended) =>
        rehearse(
          counting(applied),
          Effect.fnUntraced(function*(rehearsal) {
            sent = yield* Effect.forkDetach(Effect.andThen(Deferred.await(ended), rehearsal.send(() => Opt.some("Go"))))
          })
        )
      )
    )
    // Once the call has ended, nothing it sent can still reach `update`.
    const call = sent === undefined ? undefined : await Effect.runPromise(Fiber.await(sent))
    expect(Exit.isSuccess(exit)).toBe(true)
    expect(applied).toEqual([])
    expect(call !== undefined && Exit.hasInterrupts(call)).toBe(true)
  })
})

// The run forks a command with `FiberSet.run`, which runs it at once, as its JSDoc says: its effect has begun once
// `runCommand` has been called, whatever interrupts the run then. A fork that only schedules it, as `simulate`'s did
// until the review of the testing tools of November 2026, leaves it never begun when an interruption comes first.
describe("a command whose runCommand is called as whoever runs the tool interrupts it", () => {
  const begins = Effect.fnUntraced(function*(tool: Tool) {
    const called = yield* Deferred.make<void>()
    let begun = false
    const waiting: Program<{ state: { seen: number }; model: number; message: "Go"; command: "Wait" }> = {
      init: { state: { seen: 0 } },
      update: () => (state) => ({ state, commands: ["Wait"] }),
      runCommand: () => {
        Deferred.doneUnsafe(called, Effect.void)
        return Effect.uninterruptible(Effect.sync(() => {
          begun = true
        })).pipe(Effect.andThen(Effect.never))
      },
      subscriptions: () => [],
      makeModel: ({ seen }) => seen
    }
    const fiber = yield* Effect.forkChild(
      tool === "simulate"
        ? simulate(waiting, ["Go"], waiting.init)
        : tool === "rehearse"
        ? rehearse(
          waiting,
          (rehearsal) => rehearsal.send(() => Opt.some("Go")).pipe(Effect.andThen(rehearsal.run(() => true)))
        )
        : drive(waiting, (driver) => driver.send(() => Opt.some("Go")).pipe(Effect.andThen(Effect.never)))
    )
    yield* Deferred.await(called)
    yield* Fiber.interrupt(fiber)
    return begun
  })

  eachTool(
    (tool) => `begins its effect in ${tool}`,
    { "the run": begins("the run"), rehearse: begins("rehearse"), simulate: begins("simulate") },
    valueOf,
    true
  )
})

// A fiber of the program that interrupts a command's or a subscription's fiber is no interruption by the run nor by
// whoever runs it ("Guarantees", "Nothing ends in silence": only the run, and whoever runs it, interrupt them), so the
// run and each tool die in its site, which the root of the fiber says (`Shell.rootedIn`): the interruption carries no
// mark of the run's. The interrupter is detached, and tells `interrupted` once the fiber it interrupts has ended, so
// that a defect would have been recorded by then.
describe("a command or a subscription that a fiber of the program interrupts", () => {
  type Row = Readonly<{ seen: number }>
  const interruptingItself = Effect.fnUntraced(function*(interrupted: Deferred.Deferred<void>) {
    const self = yield* Effect.fiber
    yield* Effect.forkDetach(Fiber.interrupt(self).pipe(Effect.andThen(Deferred.succeed(interrupted, undefined))))
    return yield* Effect.never
  })
  const commanding = (
    interrupted: Deferred.Deferred<void>
  ): Program<{ state: Row; model: number; message: "Go"; command: "Quit" }> => ({
    init: { state: { seen: 0 } },
    update: () => (state) => ({ state, commands: ["Quit"] }),
    runCommand: () => interruptingItself(interrupted),
    subscriptions: () => [],
    makeModel: ({ seen }) => seen
  })
  const diedIn = (exit: Exit.Exit<unknown, unknown>) => {
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    return defect instanceof ProgramDefect ? defect.where : undefined
  }
  const interruptedBy = <A, E>(tool: (interrupted: Deferred.Deferred<void>) => Effect.Effect<A, E>) =>
    Effect.flatMap(Deferred.make<void>(), tool)

  eachTool(
    dies("in a command, on a command a fiber of the program interrupts"),
    {
      "the run": interruptedBy((interrupted) =>
        drive(
          commanding(interrupted),
          (driver) => driver.send(() => Opt.some("Go")).pipe(Effect.andThen(Deferred.await(interrupted)))
        )
      ),
      rehearse: interruptedBy((interrupted) =>
        rehearse(
          commanding(interrupted),
          (rehearsal) => rehearsal.send(() => Opt.some("Go")).pipe(Effect.andThen(rehearsal.run(() => true)))
        )
      ),
      simulate: interruptedBy((interrupted) => simulate(commanding(interrupted), ["Go"], { state: { seen: 0 } }))
    },
    diedIn,
    "command"
  )

  // Found by the review of the testing tools of November 2026. The interrupter runs at once in the release of the
  // command's scope, where nothing interrupts the fiber: the interruption lands once the scope has closed, which only the
  // root of the fiber takes for a defect. The run records it; `rehearse` gave it only to the `run` that awaits the
  // fiber, so a scenario that caught that failure, or a `run` nobody joined, lost it. The review of 26 November 2026
  // found that `rehearse` applied the answer before the interruption landed, where the run applies none.
  const releasing: Program<{
    state: Row
    model: number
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
    makeModel: ({ seen }) => seen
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

  test(
    "rehearse fails with a defect, as the run dies, of a command a fiber of the program interrupts as it releases, though the scenario catches it, and applies no answer, as the run applies none",
    async () => {
      let seen: number | undefined
      const exit = await Effect.runPromiseExit(
        rehearse(releasing, (rehearsal) =>
          rehearsal.send(() => Opt.some("Go")).pipe(
            Effect.andThen(Effect.exit(rehearsal.run(() => true))),
            Effect.andThen(rehearsal.state),
            Effect.map((state) => {
              seen = state.seen
            })
          ))
      )
      expect({ where: diedIn(exit), seen }).toEqual({ where: "command", seen: 0 })
    }
  )

  // `simulate` runs the command's fiber as `rehearse` does (`answering`): an answer applied would die in `update`.
  test(
    "simulate fails with a defect, as the run dies, of a command a fiber of the program interrupts as it releases, and applies no answer",
    async () => {
      const throwing: typeof releasing = {
        ...releasing,
        update: (message) => {
          if (message === "Done") throw new Error("The answer is applied")
          return releasing.update(message)
        }
      }
      const exit = await Effect.runPromiseExit(simulate(throwing, ["Go"], { state: { seen: 0 } }))
      expect(diedIn(exit)).toBe("command")
    }
  )

  test("in the run, the answer of a command a fiber of the program interrupts as it releases reaches no update", async () => {
    const { app, run } = start(releasing)
    app.dispatch("Go")
    const exit = await Effect.runPromiseExit(run)
    expect({ where: diedIn(exit), seen: app.model() }).toEqual({ where: "command", seen: 0 })
  })

  // The same of a subscription, whose release interrupts its fiber once it has given its last message: the
  // interruption lands once the scope has closed, before the message is sent, which only the root takes for a defect.
  // `simulate` runs no subscription.
  const ending: Program<
    { state: Row; model: number; message: "Done"; subscriptionServices: Scope.Scope; key: "once" }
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
    makeModel: ({ seen }) => seen
  }

  test("the run dies with a defect of a subscription a fiber of the program interrupts as it releases", async () => {
    const exit = await Effect.runPromiseExit(
      drive(ending, (driver) => driver.waitFor((seen) => seen === 1 ? Opt.some(seen) : Opt.none()))
    )
    expect(diedIn(exit)).toBe("subscription")
  })

  test(
    "rehearse fails with a defect, as the run dies, of a subscription a fiber of the program interrupts as it releases, though the scenario catches it",
    async () => {
      const exit = await Effect.runPromiseExit(
        rehearse(ending, (rehearsal) => Effect.exit(rehearsal.hearNext((key) => key === "once")))
      )
      expect(diedIn(exit)).toBe("subscription")
    }
  )
})

// A message is applied in the call that sends it, and the effects of its step follow in the fiber of effects, in the
// order of the states, in the run and in `rehearse` alike. The release of `a` holds them, telling `releasing` and
// waiting for `gate`. `Stop` stops `a`; `Swap` stops `a` and adds `b`, whose subscription sends `Tick` as it starts;
// `Go` counts and starts `Note`; `DropB` takes `b` away.
describe("a message applied while a release holds the effects of the step before", () => {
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
  ): Program<{ state: Held; model: Held; message: HeldMessage; command: "Note"; key: "a" | "b" }> => ({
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
    makeModel: (state) => state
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
          const meanwhile = { count: (yield* driver.model).count, started: [...given.log] }
          yield* Deferred.succeed(given.gate, undefined)
          yield* Deferred.await(given.noted)
          return { meanwhile, after: [...given.log] }
        })
      )
    }))
    expect(seen).toEqual({ meanwhile: { count: 1, started: [] }, after: ["Note started"] })
  })

  test("rehearse applies it at once, as the run does, and owes its commands once the release has ended", async () => {
    const seen = await Effect.runPromise(Effect.gen(function*() {
      const given = yield* signals
      return yield* rehearse(
        holding(given),
        Effect.fnUntraced(function*(rehearsal) {
          yield* Effect.forkChild(rehearsal.hearNext((key) => key === "a"), { startImmediately: true })
          const stopping = yield* Effect.forkChild(rehearsal.send(() => Opt.some<HeldMessage>("Stop")))
          yield* Deferred.await(given.releasing)
          // Started on this stack, the send has applied its message once the fork returns.
          const going = yield* Effect.forkChild(rehearsal.send(() => Opt.some<HeldMessage>("Go")), {
            startImmediately: true
          })
          const meanwhile = { count: (yield* rehearsal.model).count, pending: yield* rehearsal.pending }
          yield* Deferred.succeed(given.gate, undefined)
          yield* Fiber.join(stopping)
          yield* Fiber.join(going)
          const after = yield* rehearsal.pending
          yield* rehearsal.runAll
          return { meanwhile, after, state: yield* rehearsal.state }
        })
      )
    }))
    expect(seen).toEqual({
      meanwhile: { count: 1, pending: [] },
      after: ["Note"],
      state: { a: false, b: false, count: 1 }
    })
  })

  test("simulate, given the same messages, ends in the same state", async () => {
    const given = await Effect.runPromise(signals)
    const program = holding(given)
    const simulation = await Effect.runPromise(simulate(program, ["Stop", "Go"], program.init))
    expect([simulation.state, simulation.commands]).toEqual([{ a: false, b: false, count: 1 }, ["Note"]])
  })

  // `simulate` runs no subscription, here and below.
  test("in the run, a subscription whose key appears meanwhile sends only once the release has ended", async () => {
    const counts = await Effect.runPromise(Effect.gen(function*() {
      const given = yield* signals
      return yield* drive(
        holding(given),
        Effect.fnUntraced(function*(driver) {
          yield* driver.send(() => Opt.some<HeldMessage>("Swap"))
          yield* Deferred.await(given.releasing)
          const meanwhile = [(yield* driver.model).count, [...given.log]]
          yield* Deferred.succeed(given.gate, undefined)
          return [...meanwhile, yield* driver.waitFor(({ count }) => count === 1 ? Opt.some(count) : Opt.none())]
        })
      )
    }))
    expect(counts).toEqual([0, [], 1])
  })

  test("rehearse hears a key that appears meanwhile only once the release has ended, by hear and by hearNext", async () => {
    const heard = await Effect.runPromise(
      Effect.forEach(
        ["hear", "hearNext"] as const,
        Effect.fnUntraced(function*(how) {
          const given = yield* signals
          return yield* rehearse(
            holding(given),
            Effect.fnUntraced(function*(rehearsal) {
              yield* Effect.forkChild(rehearsal.hearNext((key) => key === "a"), { startImmediately: true })
              const swapping = yield* Effect.forkChild(rehearsal.send(() => Opt.some<HeldMessage>("Swap")))
              yield* Deferred.await(given.releasing)
              const hearing = yield* Effect.forkChild(
                how === "hear"
                  ? rehearsal.hear((key) => key === "b", "Tick")
                  : rehearsal.hearNext((key) => key === "b"),
                { startImmediately: true }
              )
              const meanwhile = (yield* rehearsal.state).count
              yield* Deferred.succeed(given.gate, undefined)
              yield* Fiber.join(swapping)
              yield* Fiber.join(hearing)
              return [meanwhile, (yield* rehearsal.state).count]
            })
          )
        })
      )
    )
    expect(heard).toEqual([[0, 1], [0, 1]])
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
          return { count: (yield* driver.model).count, log: [...given.log] }
        })
      )
    }))
    expect(seen).toEqual({ count: 0, log: ["b started"] })
  })

  test("rehearse lets no message of such a start reach update, by hear and by hearNext: the call fails", async () => {
    const seen = await Effect.runPromise(
      Effect.forEach(
        ["hear", "hearNext"] as const,
        Effect.fnUntraced(function*(how) {
          const given = yield* signals
          return yield* rehearse(
            holding(given),
            Effect.fnUntraced(function*(rehearsal) {
              yield* Effect.forkChild(rehearsal.hearNext((key) => key === "a"), { startImmediately: true })
              const swapping = yield* Effect.forkChild(rehearsal.send(() => Opt.some<HeldMessage>("Swap")))
              yield* Deferred.await(given.releasing)
              const hearing = yield* Effect.forkChild(
                how === "hear"
                  ? rehearsal.hear((key) => key === "b", "Tick")
                  : rehearsal.hearNext((key) => key === "b"),
                { startImmediately: true }
              )
              const dropping = yield* Effect.forkChild(rehearsal.send(() => Opt.some<HeldMessage>("DropB")), {
                startImmediately: true
              })
              yield* Deferred.succeed(given.gate, undefined)
              yield* Fiber.join(swapping)
              yield* Fiber.join(dropping)
              const call = yield* Fiber.await(hearing)
              return { failed: Exit.isFailure(call), count: (yield* rehearsal.state).count }
            })
          )
        })
      )
    )
    expect(seen).toEqual([{ failed: true, count: 0 }, { failed: true, count: 0 }])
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
  // `simulate` runs no subscription, and no command is under way at its end.
  type Ticks = Readonly<{ ticks: number }>
  type Holding = Program<{
    state: Ticks
    model: Ticks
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
    makeModel: (state) => state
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

  const rehearsed = (waiting: Waiting) =>
    endedWithin(Effect.flatMap(gates, (given) =>
      rehearse(
        holding(waiting, given),
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.hearNext((key) => key === "k")
          yield* rehearsal.send(() => Opt.some("Go"))
          yield* Effect.forkDetach(rehearsal.run(() => true))
          yield* Deferred.await(given.started)
        })
      )))

  test("the run ends, as it stops the command and the subscription together, whose release waits for the command's", async () => {
    expect(await driven("subscription")).toBe("success")
  })

  test("rehearse ends too, as the run does, failing on the command still under way, where the subscription's release waits for the command's", async () => {
    expect(await rehearsed("subscription")).toContain("Commands still under way when the scenario ended: Hold")
  })

  test("the run ends, as it stops the command and the subscription together, where the command's release waits for the subscription's", async () => {
    expect(await driven("command")).toBe("success")
  })

  test("rehearse ends too, as the run does, failing on the command still under way, whose release waits for the subscription's", async () => {
    expect(await rehearsed("command")).toContain("Commands still under way when the scenario ended: Hold")
  })
})

// Found by the bug hunt of 28 November 2026, in `rehearse`, which waited for the jobs before its end. The form above,
// where `Close` takes `k` away while the fiber its release waits for still runs: the job of `Close` waits for the
// release of `k`, which waits for another release, which only the end gives. The run's end stops its fiber of effects
// in that job, then everything at once, and a tool ends as the run ends. Each row is a fiber that the release waits
// for, crossed with what brings the end, where the engine is deterministic: the generator of the cell that the bug
// was in, the scenario of a testing tool during the end (`docs/invariants.md`, "Who may act, and when").
describe("an end that comes while the job that stops a key waits for a release that only the end gives", () => {
  // `simulate` runs no subscription.
  type Door = Readonly<{ open: boolean; ticks: number }>
  type Knock = "Go" | "Tick" | "Close"
  type Gates = Readonly<{ started: Deferred.Deferred<void>; released: Deferred.Deferred<void> }>
  const gates = Effect.all({ started: Deferred.make<void>(), released: Deferred.make<void>() })
  // What the release of `k` waits for: the release of `Hold`, a command under way, or that of `other`, a subscription
  // whose key stays.
  type Held = "a command under way" | "a subscription whose key stays"
  // What brings the end: the model of the closed door throws, the scenario returns, or it fails.
  type Ending = "a model dies" | "the scenario returns" | "the scenario fails"
  const door = ({ released, started }: Gates, held: Held, ending: Ending): Program<{
    state: Door
    model: Door
    message: Knock
    command: "Hold"
    commandServices: Scope.Scope
    key: "k" | "other"
  }> => ({
    init: { state: { open: true, ticks: 0 } },
    update: (message) => (state) =>
      message === "Go"
        ? { state, commands: ["Hold"] }
        : message === "Close"
        ? { state: { ...state, open: false } }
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
        Channel.ensuring(key === "k" ? Deferred.await(released) : Deferred.succeed(released, undefined))
      ),
    makeModel: (state) => {
      if (ending === "a model dies" && !state.open) throw new Error("A model of a closed door")
      return state
    }
  })
  // Both fibers run, then `Close`; where the model dies, the scenario waits for the end.
  const driven = (held: Held, ending: Ending) =>
    endedWithin(Effect.flatMap(gates, (given) =>
      drive(
        door(given, held, ending),
        Effect.fnUntraced(function*(driver) {
          if (held === "a command under way") {
            yield* driver.send(() => Opt.some<Knock>("Go"))
            yield* Deferred.await(given.started)
          }
          const subscriptions = held === "a command under way" ? 1 : 2
          yield* driver.waitFor(({ ticks }) => ticks === subscriptions ? Opt.some(ticks) : Opt.none())
          yield* driver.send(() => Opt.some<Knock>("Close"))
          if (ending === "a model dies") return yield* Effect.never
          if (ending === "the scenario fails") return yield* Effect.fail("the scenario failed")
        })
      )))
  // The same, where the send of `Close` is joined, or forked and left once the door is closed. A send joined waits
  // for its job, which only a death cuts.
  const rehearsed = (held: Held, ending: Ending, joined: boolean) =>
    endedWithin(Effect.flatMap(gates, (given) =>
      rehearse(
        door(given, held, ending),
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.hearNext((key) => key === "k")
          if (held === "a command under way") {
            yield* rehearsal.send(() => Opt.some<Knock>("Go"))
            yield* Effect.forkDetach(rehearsal.run(() => true))
            yield* Deferred.await(given.started)
          } else {
            yield* rehearsal.hearNext((key) => key === "other")
          }
          const closing = Effect.exit(rehearsal.send(() => Opt.some<Knock>("Close")))
          if (joined) {
            yield* closing
          } else {
            yield* Effect.forkChild(closing)
            while ((yield* rehearsal.state).open) yield* Effect.yieldNow
          }
          if (ending === "the scenario fails") return yield* Effect.fail("the scenario failed")
        })
      )))
  // What each ends with: the run stopped by whoever runs it ends with what the scenario ended with, and a rehearsal
  // whose scenario returned fails on a command left under way.
  const ends = (tool: "the run" | "rehearse", held: Held, ending: Ending) =>
    ending === "a model dies"
      ? "render"
      : ending === "the scenario fails"
      ? "the scenario failed"
      : tool === "rehearse" && held === "a command under way"
      ? "Error: Commands still under way when the scenario ended: Hold"
      : "success"

  for (const held of ["a command under way", "a subscription whose key stays"] as const) {
    for (const ending of ["a model dies", "the scenario returns", "the scenario fails"] as const) {
      const where = `where the release of the key waits for that of ${held}, and ${ending}`
      test(`the run ends, ${where}`, async () => {
        expect(await driven(held, ending)).toBe(ends("the run", held, ending))
      })
      test(`rehearse ends too, as the run does, ${where}, the send that stops the key left`, async () => {
        expect(await rehearsed(held, ending, false)).toBe(ends("rehearse", held, ending))
      })
    }
    test(`rehearse ends too, as the run does, where the release of the key waits for that of ${held}, and a model dies, the send that stops the key joined`, async () => {
      expect(await rehearsed(held, "a model dies", true)).toBe("render")
    })
  }
})

// Found by the review of the premises for 0.12.0: a `hear` in a fiber the scenario did not join waited for its start
// to begin on a `Deferred` that the end did not know, and never ended. The end cut the waits of a call by enumeration,
// and nothing could say that one was missing; now each is a `Wait` of the stage, which the end cuts. The cell is the
// scenario of a testing tool during the end (`docs/invariants.md`, "Who may act, and when"): each call, made where
// what it waits for is held, in a fiber that the scenario joins or detaches, crossed with what brings the end. `Close`
// takes `k` away, and its job waits for the release of `k`, which waits for that of `other`, which only the end gives:
// a job held in a release, and the jobs after it, which the fiber of effects never takes. The oracle: `rehearse` ends,
// and no fiber is left once every task has run. And a detached call ends as the comment of `Rehearsal` says: with the
// defect where the program died, and interrupted otherwise.
describe("a call left waiting as the rehearsal ends, by call, fiber, end and place of its job", () => {
  type Door = Readonly<{ open: boolean; later: boolean; boom: boolean; ticks: number }>
  type Knock = "Tick" | "Close" | "Later" | "Boom" | "Work" | "Shut" | "Hang"
  type Labour = "Work" | "Shut" | "Hang"
  type Signals = Readonly<{
    holding: Deferred.Deferred<void>
    released: Deferred.Deferred<void>
    gate: Deferred.Deferred<void>
    hanging: Deferred.Deferred<void>
    ready: Deferred.Deferred<void>
  }>
  const signals = Effect.all({
    holding: Deferred.make<void>(),
    released: Deferred.make<void>(),
    gate: Deferred.make<void>(),
    hanging: Deferred.make<void>(),
    ready: Deferred.make<void>()
  })
  // A message named as a command starts it: `Work` answers `Tick`, `Shut` answers `Close`, and `Hang` never answers.
  // `late` comes as `k` goes, `later` with `Later`, and `gated` sends once `gate` opens. `Boom` makes a model that dies.
  const door = ({ gate, hanging, holding, released }: Signals): Program<{
    state: Door
    model: Door
    message: Knock
    command: Labour
    key: "k" | "late" | "later" | "other" | "gated"
  }> => ({
    init: { state: { open: true, later: false, boom: false, ticks: 0 } },
    update: (message) => (state) => {
      switch (message) {
        case "Tick":
          return { state: { ...state, ticks: state.ticks + 1 } }
        case "Close":
          return { state: { ...state, open: false } }
        case "Later":
          return { state: { ...state, later: true } }
        case "Boom":
          return { state: { ...state, boom: true } }
        default:
          return { state, commands: [message] }
      }
    },
    runCommand: (command) =>
      command === "Work"
        ? Effect.succeedSome<Knock>("Tick")
        : command === "Shut"
        ? Effect.succeedSome<Knock>("Close")
        : Effect.andThen(Deferred.succeed(hanging, undefined), Effect.never),
    subscriptions: ({ later, open }) => [
      open ? "k" as const : "late" as const,
      "other" as const,
      "gated" as const,
      ...(later ? ["later" as const] : [])
    ],
    listen: (key) => {
      switch (key) {
        case "k":
          return Channel.succeed<Knock>("Tick").pipe(
            Channel.concatWith(() => Channel.never),
            Channel.ensuring(Effect.andThen(Deferred.succeed(holding, undefined), Deferred.await(released)))
          )
        case "other":
          return Channel.succeed<Knock>("Tick").pipe(
            Channel.concatWith(() => Channel.never),
            Channel.ensuring(Deferred.succeed(released, undefined))
          )
        case "gated":
          return Channel.unwrap(Effect.as(Deferred.await(gate), Channel.succeed<Knock>("Tick"))).pipe(
            Channel.concatWith(() => Channel.never)
          )
        default:
          return Channel.never
      }
    },
    makeModel: (state) => {
      if (state.boom) throw new Error("A model that dies")
      return state
    }
  })
  type Door$ = Rehearsal<Door, Door, Knock, Labour>
  const until = (rehearsal: Door$, done: (state: Door) => boolean): Effect.Effect<void> =>
    Effect.flatMap(
      rehearsal.state,
      (state) => done(state) ? Effect.void : Effect.andThen(Effect.yieldNow, until(rehearsal, done))
    )
  // Where the call stands to the job that `Close` holds: it holds it itself, it is made once it is held, or it is
  // made before, its own job done (a `send` that returns says so), and the job held after it.
  type Order = "holds it" | "after it" | "before it"
  type Case = Readonly<{
    // What the scenario does first, after the subscriptions under `k` and `other` run.
    before?: (rehearsal: Door$) => Effect.Effect<void>
    order: Order
    call: (rehearsal: Door$) => Effect.Effect<unknown>
    // What the scenario waits for once the job is held and the call made, until the call waits.
    placed?: (rehearsal: Door$, given: Signals) => Effect.Effect<void>
  }>
  const sending = (message: Knock) => (rehearsal: Door$) => rehearsal.send(() => Opt.some(message))
  const cases: ReadonlyArray<readonly [string, Case]> = [
    ["a send whose own job a release holds", { order: "holds it", call: sending("Close") }],
    ["a send whose job waits behind one a release holds", { order: "after it", call: sending("Tick") }],
    ["a run whose command is under way", {
      before: sending("Hang"),
      order: "after it",
      call: (rehearsal) => rehearsal.run((command) => command === "Hang"),
      placed: (_, { hanging }) => Deferred.await(hanging)
    }],
    ["a run whose answer's job a release holds", {
      before: sending("Shut"),
      order: "holds it",
      call: (rehearsal) => rehearsal.run((command) => command === "Shut")
    }],
    ["a run whose answer's job waits behind one a release holds", {
      before: sending("Work"),
      order: "after it",
      call: (rehearsal) => rehearsal.run((command) => command === "Work")
    }],
    ["a runAll whose answer's job waits behind one a release holds", {
      before: sending("Work"),
      order: "after it",
      call: (rehearsal) => rehearsal.runAll
    }],
    ["a hear on a start that the job a release holds begins", {
      order: "after it",
      call: (rehearsal) => rehearsal.hear((key) => key === "late", "Tick")
    }],
    ["a hear on a start that a job behind one a release holds begins", {
      order: "after it",
      call: (rehearsal) =>
        Effect.andThen(
          Effect.forkChild(sending("Later")(rehearsal), { startImmediately: true }),
          rehearsal.hear((key) => key === "later", "Tick")
        )
    }],
    ["a hearNext whose job waits behind one a release holds", {
      order: "after it",
      call: (rehearsal) => rehearsal.hearNext((key) => key === "other")
    }],
    ["a hearNext waiting for its message", {
      order: "before it",
      call: (rehearsal) => rehearsal.hearNext((key) => key === "gated")
    }],
    ["a hearNext whose message's job waits behind one a release holds", {
      order: "before it",
      call: (rehearsal) => rehearsal.hearNext((key) => key === "gated"),
      placed: (rehearsal, { gate }) =>
        Effect.flatMap(
          rehearsal.state,
          ({ ticks }) =>
            Effect.andThen(Deferred.succeed(gate, undefined), until(rehearsal, (state) => state.ticks > ticks))
        )
    }]
  ]
  type Fibered = "joined" | "detached"
  type Ending = "the scenario returns" | "the scenario fails" | "the scenario is interrupted" | "a defect"
  // Each row runs where Effect's scheduler is stepped by hand: every task, until none is left. A rehearsal that never
  // ends, or a fiber that waits for ever, is then still running, with no clock to wait for.
  const row = ({ before, call, order, placed }: Case, fibered: Fibered, ending: Ending) => {
    let live = 0
    const metrics: Metric.FiberRuntimeMetricsService = {
      recordFiberStart: () => {
        live += 1
      },
      recordFiberEnd: () => {
        live -= 1
      }
    }
    let made: Fiber.Fiber<unknown, unknown> | undefined
    const tasks: Array<() => void> = []
    const scheduler = new Scheduler.MixedScheduler("async", (task) => (tasks.push(task), () => undefined))
    const ends = (rehearsal: Door$, given: Signals) => {
      switch (ending) {
        case "the scenario returns":
          return Effect.void
        case "the scenario fails":
          return Effect.fail("the scenario failed")
        case "the scenario is interrupted":
          return Deferred.succeed(given.ready, undefined)
        case "a defect":
          return Effect.asVoid(Effect.exit(sending("Boom")(rehearsal)))
      }
    }
    const scenario = (given: Signals) =>
      Effect.fnUntraced(function*(rehearsal: Door$) {
        yield* rehearsal.hearNext((key) => key === "k")
        yield* rehearsal.hearNext((key) => key === "other")
        if (before !== undefined) yield* before(rehearsal)
        const hold = Effect.andThen(
          Effect.forkChild(Effect.exit(sending("Close")(rehearsal))),
          Deferred.await(given.holding)
        )
        const fork = Effect.suspend(() => {
          const effect = call(rehearsal)
          return fibered === "joined"
            ? Effect.forkChild(effect, { startImmediately: true })
            : Effect.forkDetach(effect, { startImmediately: true })
        }).pipe(Effect.tap((fiber) => Effect.sync(() => void (made = fiber))))
        if (order === "after it") yield* hold
        const fiber = yield* fork
        if (order === "before it") {
          yield* sending("Tick")(rehearsal)
          yield* hold
        }
        if (order === "holds it") yield* Deferred.await(given.holding)
        if (placed !== undefined) yield* placed(rehearsal, given)
        if (fibered === "detached") {
          yield* ends(rehearsal, given)
          if (ending === "the scenario is interrupted") return yield* Effect.never
          return
        }
        yield* Effect.forkChild(ends(rehearsal, given))
        yield* Fiber.join(fiber)
      })
    const outer = Effect.gen(function*() {
      const given = yield* signals
      const rehearsing = yield* Effect.forkChild(rehearse(door(given), scenario(given)))
      if (ending === "the scenario is interrupted") {
        yield* Deferred.await(given.ready)
        yield* Fiber.interrupt(rehearsing)
      }
      yield* Fiber.await(rehearsing)
    })
    const root = Effect.runFork(outer.pipe(Effect.provideService(Metric.FiberRuntimeMetrics, metrics)), { scheduler })
    let ran = 0
    while (tasks.length > 0 && ran < 1_000_000) {
      tasks.shift()?.()
      ran += 1
    }
    const callExit = made?.pollUnsafe()
    const call$ = made === undefined
      ? "never made"
      : callExit === undefined
      ? "still running"
      : Exit.isSuccess(callExit)
      ? "returned"
      : Cause.hasInterruptsOnly(callExit.cause)
      ? "interrupted"
      : (() => {
        const failure = Cause.squash(callExit.cause)
        return failure instanceof ProgramDefect
          ? failure.where
          : String(failure)
      })()
    return { ended: root.pollUnsafe() !== undefined, left: live, call: call$ }
  }
  for (const [name, each] of cases) {
    for (const fibered of ["joined", "detached"] as const) {
      // A scenario that joins the call returns or fails only once the call has ended, which waits for the end.
      const endings: ReadonlyArray<Ending> = fibered === "joined"
        ? ["the scenario is interrupted", "a defect"]
        : ["the scenario returns", "the scenario fails", "the scenario is interrupted", "a defect"]
      for (const ending of endings) {
        test(`${name}, ${fibered}, as ${ending}: rehearse ends, and no fiber is left`, () => {
          const { call, ended, left } = row(each, fibered, ending)
          expect({ ended, left }).toEqual({ ended: true, left: 0 })
          if (fibered === "detached") {
            expect(call).toBe(ending === "a defect" ? "render" : "interrupted")
          }
        })
      }
    }
  }
})

// Found as suspects by the review of the premises of the testing tools of 26 November 2026. `Swap` stops `a`, whose
// release waits for `gate`, and starts `b` and `c`, with `Cmd`; `b` sends `Heard` as it starts, which drops `c` and
// starts `Reply`. While the release holds the job of `Swap`, `hear` on `b` waits for the start of `b`, which that job
// begins: the call once went on as the start began, on the stack of the fiber of effects, in the middle of the job,
// before `c` started and before `Cmd` was owed, and now waits for a job that only tells, after that one. `Boom`, a
// command of `init` where a test gives it, dies once `boom` is done.
describe("a message heard while the job of its own start is under way", () => {
  // `simulate` runs no subscription.
  type Job = Readonly<{ a: boolean; b: boolean; c: boolean; applied: ReadonlyArray<"Swap" | "Heard"> }>
  type JobMessage = "Swap" | "Heard"
  type Signals = Readonly<{
    releasing: Deferred.Deferred<void>
    gate: Deferred.Deferred<void>
    replied: Deferred.Deferred<void>
    boom: Deferred.Deferred<void>
    log: Array<string>
  }>
  const signals = Effect.gen(function*(): Effect.fn.Return<Signals> {
    return {
      releasing: yield* Deferred.make<void>(),
      gate: yield* Deferred.make<void>(),
      replied: yield* Deferred.make<void>(),
      boom: yield* Deferred.make<void>(),
      log: []
    }
  })
  const jobbing = (
    { releasing, gate, replied, boom, log }: Signals
  ): Program<
    { state: Job; model: Job; message: JobMessage; command: "Cmd" | "Reply" | "Boom"; key: "a" | "b" | "c" }
  > => ({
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
        case "Boom":
          return Effect.andThen(Deferred.await(boom), Effect.die("boom"))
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
    makeModel: (state) => state
  })
  const after: Job = { a: false, b: true, c: false, applied: ["Swap", "Heard"] }
  const diedWhere = (exit: Exit.Exit<unknown, unknown>) => {
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    return defect instanceof ProgramDefect ? defect.where : undefined
  }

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
          const model = yield* driver.waitFor((model) => model.applied.length === 2 ? Opt.some(model) : Opt.none())
          return { meanwhile, started: [...given.log], model }
        })
      )
    }))
    expect(seen).toEqual({ meanwhile: [], started: ["Cmd", "Reply"], model: after })
  })

  test("rehearse owes the commands of the job before those of the message hear applies in it, as the run starts them", async () => {
    const seen = await Effect.runPromise(Effect.gen(function*() {
      const given = yield* signals
      return yield* rehearse(
        jobbing(given),
        Effect.fnUntraced(function*(rehearsal) {
          yield* Effect.forkChild(rehearsal.hearNext((key) => key === "a"), { startImmediately: true })
          const swapping = yield* Effect.forkChild(rehearsal.send(() => Opt.some<JobMessage>("Swap")))
          yield* Deferred.await(given.releasing)
          // Started on this stack, the call waits for the start of `b` once the fork returns.
          const hearing = yield* Effect.forkChild(rehearsal.hear((key) => key === "b", "Heard"), {
            startImmediately: true
          })
          const meanwhile = { pending: yield* rehearsal.pending, applied: (yield* rehearsal.state).applied }
          yield* Deferred.succeed(given.gate, undefined)
          yield* Fiber.join(swapping)
          yield* Fiber.join(hearing)
          const pending = yield* rehearsal.pending
          const state = yield* rehearsal.state
          const later = yield* Effect.exit(rehearsal.hear((key) => key === "c", "Heard"))
          yield* rehearsal.runAll
          return { meanwhile, pending, state, cGone: Exit.isFailure(later), started: [...given.log] }
        })
      )
    }))
    expect(seen).toEqual({
      meanwhile: { pending: [], applied: ["Swap"] },
      pending: ["Cmd", "Reply"],
      state: after,
      cGone: true,
      started: ["Cmd", "Reply"]
    })
  })

  // Found by the review of the premises of 26 November 2026: `hear` waited past the defect for the release that holds
  // the job, before anything of its own was applied. The bound is reached only by a rehearsal that
  // does so: a correct one ends the call in a few milliseconds.
  const waitingPastBoom = async (
    waiting: (rehearsal: Rehearsal<Job, Job, JobMessage, "Cmd" | "Reply" | "Boom">) => Effect.Effect<unknown>
  ) => {
    let outcome: Opt.Option<Exit.Exit<unknown>> = Opt.none()
    await Effect.runPromise(Effect.gen(function*() {
      const given = yield* signals
      const program = jobbing(given)
      const booming: typeof program = { ...program, init: { ...program.init, commands: ["Boom"] } }
      return yield* Effect.exit(rehearse(
        booming,
        Effect.fnUntraced(function*(rehearsal) {
          yield* Effect.forkChild(rehearsal.hearNext((key) => key === "a"), { startImmediately: true })
          yield* Effect.forkChild(rehearsal.run((command) => command === "Boom"), { startImmediately: true })
          yield* Effect.forkChild(rehearsal.send(() => Opt.some<JobMessage>("Swap")))
          yield* Deferred.await(given.releasing)
          const hearing = yield* Effect.forkChild(waiting(rehearsal), { startImmediately: true })
          yield* Deferred.succeed(given.boom, undefined)
          outcome = yield* Effect.timeoutOption(Fiber.await(hearing), "1 second")
          yield* Deferred.succeed(given.gate, undefined)
        })
      ))
    }))
    return Opt.map(outcome, diedWhere)
  }

  test(
    "hear waiting for the start of its key fails as soon as another fiber of the test's dies, as hearNext does",
    async () => {
      expect(await waitingPastBoom((rehearsal) => rehearsal.hear((key) => key === "b", "Heard"))).toEqual(
        Opt.some("command")
      )
    }
  )

  test("hearNext waiting for the job that opens its call fails as soon as another fiber of the test's dies", async () => {
    expect(await waitingPastBoom((rehearsal) => rehearsal.hearNext((key) => key === "b"))).toEqual(Opt.some("command"))
  })
})

// The cells of the table of the actors that no search reaches (`docs/invariants.md`, "Who may act, and when"), each
// checked by the property of a step: an entry made there does what the same entry does right after the outermost call.

// A `stop` of the guide's "Running" called twice interrupts the run twice: the second comes while the end waits for a
// release that the test holds.
describe("whoever runs the program, during the end of the run", () => {
  type Held = Program<{ state: number; model: number; message: "Go"; key: "held" }>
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
      makeModel: (count) => count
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
    expect({ same: again === once, defects, log: [...log].sort(), first: log[0], count: app.model() }).toEqual({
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
    { state: Saving; model: Saving; message: "Save" | "Saved" | "Poke"; command: "Store"; commandServices: Disk }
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
    makeModel: (state) => state
  }
  const played = (woken: boolean) => {
    const [started, free] = [Deferred.makeUnsafe<void>(), Deferred.makeUnsafe<void>()]
    const order: Array<string> = []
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
          driver.waitFor((model) => model.saved === 1 ? Opt.some(model) : Opt.none()),
          { startImmediately: true }
        )
        yield* Effect.sync(() => driver.dispatch("Poke"))
        if (!woken) Deferred.doneUnsafe(free, Exit.void)
        yield* Fiber.join(freeing)
        return { saved: yield* Fiber.join(saved), now: yield* driver.model, order }
      }),
      { onApplied: ({ message }) => void order.push(message) }
    ).pipe(
      Effect.provideService(Disk, {
        store: Deferred.done(started, Exit.void).pipe(Effect.andThen(Deferred.await(free)))
      })
    )
  }
  test("a command freed by a wait that a step wakes answers as one freed right after the call returns", async () => {
    const [inWake, after] = [await Effect.runPromise(played(true)), await Effect.runPromise(played(false))]
    expect(inWake).toEqual(after)
    expect(after.order).toEqual(["Save", "Poke", "Saved"])
  })
})

// A scenario of `drive` that an option of the test's wakes inside a step, as `examples/bounce/bounce.test.ts` awaits a
// `Deferred` that its `onApplied` completes, and one woken once the dispatch that made the step has returned: each call
// of the driver gives the same.
describe("the scenario of drive, in a callback of a step", () => {
  type Row = Readonly<{ count: number; went: boolean }>
  type Message = "Up" | "Go"
  const row: Program<{ state: Row; model: Row; message: Message }> = {
    init: { state: { count: 0, went: false } },
    update: (message) => (state) =>
      message === "Up" ? { state: { ...state, count: state.count + 1 } } : { state: { ...state, went: true } },
    subscriptions: () => [],
    makeModel: (state) => state
  }
  type Call = (driver: Driver<Row, Message>, selected: Array<Row>) => Effect.Effect<unknown>
  const calls: ReadonlyArray<readonly [string, Call]> = [
    [
      "send",
      (driver, selected) =>
        driver.send((model) => {
          selected.push(model)
          return Opt.some<Message>("Go")
        }).pipe(Effect.andThen(driver.model))
    ],
    ["waitFor", (driver) => driver.waitFor((model) => Opt.some(model))],
    ["model", (driver) => driver.model]
  ]
  const played = (call: Call, inStep: boolean) => {
    const heard = Deferred.makeUnsafe<void>()
    const selected: Array<Row> = []
    return drive(
      row,
      Effect.fnUntraced(function*(driver) {
        const waiting = yield* Effect.forkChild(Effect.andThen(Deferred.await(heard), call(driver, selected)), {
          startImmediately: true
        })
        yield* Effect.sync(() => driver.dispatch("Up"))
        if (!inStep) Deferred.doneUnsafe(heard, Exit.void)
        return { gave: yield* Fiber.join(waiting), selected }
      }),
      { onApplied: ({ message }) => void (inStep && message === "Up" && Deferred.doneUnsafe(heard, Exit.void)) }
    )
  }
  for (const [name, call] of calls) {
    test(`${name}, made during the step, does what it does right after the outermost call`, async () => {
      expect(await Effect.runPromise(played(call, true))).toEqual(await Effect.runPromise(played(call, false)))
    })
  }
})

// Whoever runs the program may interrupt it at any yield of the scheduler: the run, and each tool, holds its start and
// its end in a region nothing interrupts, and an interruption before it or inside what it restores must leave nothing
// behind. Effect's own scheduler is made to yield each fiber at each operation (`Scheduler.MaxOpsBeforeYield`), and
// runs a batch of tasks only when the test runs it: interrupted once `batches` have run, the fiber of whoever runs it
// has done at most as many operations, one in each batch where it was not waiting. The fibers left are counted as that
// fiber ends, as whoever awaits the interruption would see them; what is held, once every task has run, since only a
// fiber counted then could still release it.
describe("the run and each tool, interrupted by whoever runs it at any yield of the scheduler", () => {
  type Held = Program<{ state: number; model: number; message: "Break"; command: "Hold"; key: "held" }>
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
    makeModel: (state) => state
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
    ["rehearse", (seen) => ({ effect: rehearse(held(seen, true), () => scenario(seen)) })],
    [
      "simulate",
      (seen) => {
        const program = held(seen, false)
        return { effect: simulate(program, [], program.init) }
      }
    ]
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
