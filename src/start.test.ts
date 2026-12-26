// The boundary of a program started: what `start` gives, by plain code, and what its `run` does.
import { describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Channel from "effect/Channel"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import type * as Scheduler from "effect/Scheduler"
import type * as Scope from "effect/Scope"
import { child, childById, childWhen, program } from "./compose.ts"
import { defect, InvariantDefect, ProgramDefect } from "./defect.ts"
import type { RunOptions } from "./engine.ts"
import type { Program } from "./program.ts"
import { type App, start } from "./run.ts"
import { reject, type Step } from "./update.ts"

// A loader: `init` starts the command `Load`, which answers `Loaded` once `answer` is done, and listens to `held`,
// which logs what it acquires and releases. `More` starts another `Load`. `started` is called as each of them starts.
type Loads = Readonly<{ loaded: number; asked: number }>

type LoadMessage = "Loaded" | "More"

const loader = (log: Array<string>, answer: Deferred.Deferred<void>, started: () => void = () => undefined) => {
  const program: Program<{ state: Loads; viewModel: Loads; message: LoadMessage; command: "Load"; key: "held" }> = {
    init: { state: { loaded: 0, asked: 1 }, commands: ["Load"] },
    update: (message) => (state) =>
      message === "Loaded"
        ? { state: { ...state, loaded: state.loaded + 1 } }
        : { state: { ...state, asked: state.asked + 1 }, commands: ["Load"] },
    runCommand: () =>
      Effect.suspend(() => {
        log.push("command started")
        started()
        return Deferred.await(answer).pipe(
          Effect.as(Opt.some<LoadMessage>("Loaded")),
          Effect.onInterrupt(() => Effect.sync(() => log.push("command interrupted")))
        )
      }),
    subscriptions: () => ["held" as const],
    listen: () =>
      Channel.unwrap(
        Effect.acquireRelease(
          Effect.sync(() => {
            log.push("subscription started")
            started()
          }),
          () => Effect.sync(() => log.push("subscription released"))
        ).pipe(Effect.as(Channel.never))
      ),
    makeViewModel: (state) => state
  }
  return program
}

/**
 * Done on the `count`th call of `one`: the effects of a state start in the fiber of effects, the first state's too,
 * when the scheduler runs it, so a test awaits them.
 */
const starts = (count: number) => {
  const done = Deferred.makeUnsafe<void>()
  let left = count
  return {
    one: () => {
      left -= 1
      if (left === 0) Deferred.doneUnsafe(done, Exit.void)
    },
    all: () => Effect.runPromise(Deferred.await(done))
  }
}

/** What a run died of, each defect by its site and what it holds, in order. */
const wheres = (exit: Exit.Exit<unknown, unknown>) =>
  Exit.isFailure(exit)
    ? exit.cause.reasons.filter(Cause.isDieReason).map(({ defect }) =>
      defect instanceof ProgramDefect ? `${defect.where}: ${String(defect.cause)}` : `raw: ${String(defect)}`
    )
    : []

const ended = <A, E>(fiber: Fiber.Fiber<A, E>) => Effect.runPromise(Fiber.await(fiber))

const interrupted = <A, E>(fiber: Fiber.Fiber<A, E>) =>
  Effect.runPromise(Effect.andThen(Fiber.interrupt(fiber), Fiber.await(fiber)))

// A window of absence: long enough for what a wrong `start` would have started to be in the log.
const aWhile = () => Effect.runPromise(Effect.sleep("20 millis"))

describe("a program started", () => {
  test("is made by plain code: its first view model is read at once, and nothing of init starts", async () => {
    const log: Array<string> = []
    const { app } = start(loader(log, Deferred.makeUnsafe<void>()))
    expect(app.viewModel()).toEqual({ loaded: 0, asked: 1 })
    await aWhile()
    expect(log).toEqual([])
  })

  test("applies a message sent before run starts, and its effects wait for run, in the order of the states", async () => {
    const log: Array<string> = []
    const answer = Deferred.makeUnsafe<void>()
    const begun = starts(3)
    const { app, run } = start(loader(log, answer, begun.one), {
      onApplied: ({ message }) => void log.push(`applied ${message}`)
    })
    const told: Array<number> = []
    app.subscribe(() => told.push(app.viewModel().asked))
    app.dispatch("More")
    expect(app.viewModel().asked).toBe(2)
    expect(told).toEqual([2])
    await aWhile()
    expect(log).toEqual(["applied More"])
    const fiber = Effect.runFork(run)
    await begun.all()
    // The first state's job, then the message's.
    expect(log).toEqual(["applied More", "subscription started", "command started", "command started"])
    Deferred.doneUnsafe(answer, Exit.void)
    await Effect.runPromise(Effect.yieldNow)
    expect(app.viewModel().loaded).toBe(2)
    await interrupted(fiber)
  })

  test("interrupted, its run stops the program: what it started is released, and a dispatch after applies nothing", async () => {
    const log: Array<string> = []
    const begun = starts(2)
    const { app, run } = start(loader(log, Deferred.makeUnsafe<void>(), begun.one))
    const fiber = Effect.runFork(run)
    await begun.all()
    const exit = await interrupted(fiber)
    expect(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)).toBe(true)
    expect(log).toEqual(["subscription started", "command started", "command interrupted", "subscription released"])
    const before = app.viewModel()
    app.dispatch("More")
    expect(app.viewModel()).toBe(before)
  })

  // A key that a message sent before the run took away is stopped by the fiber of effects, in the job of that message,
  // which waits for its release before it starts the command of that message: the end stops that fiber first, and
  // awaits the release. The release takes three turns: the run is interrupted before each, after them, and once the
  // command has started.
  test("interrupted while a key that a message sent before it took away is released, its run ends with all released", async () => {
    const outcome = async (turns: number | "started") => {
      const log: Array<string> = []
      const releasing = Deferred.makeUnsafe<void>()
      const started = Deferred.makeUnsafe<void>()
      const dropping: Program<{ state: boolean; viewModel: boolean; message: "Drop"; command: "Hold"; key: "held" }> = {
        init: { state: true },
        update: () => () => ({ state: false, commands: ["Hold"] }),
        runCommand: () =>
          Effect.acquireUseRelease(
            Effect.sync(() => {
              log.push("command started")
              Deferred.doneUnsafe(started, Exit.void)
            }),
            () => Effect.never,
            () => Effect.sync(() => log.push("command released"))
          ),
        subscriptions: (listens) => listens ? ["held" as const] : [],
        listen: () =>
          Channel.unwrap(
            Effect.acquireRelease(
              Effect.sync(() => log.push("subscription started")),
              () =>
                Deferred.succeed(releasing, undefined).pipe(
                  Effect.andThen(Effect.yieldNow),
                  Effect.andThen(Effect.yieldNow),
                  Effect.andThen(Effect.yieldNow),
                  Effect.andThen(Effect.sync(() => log.push("subscription released")))
                )
            ).pipe(Effect.as(Channel.never))
          ),
        makeViewModel: (state) => state
      }
      const { app, run } = start(dropping)
      app.dispatch("Drop")
      const fiber = Effect.runFork(run)
      await Effect.runPromise(Deferred.await(releasing))
      if (turns === "started") await Effect.runPromise(Deferred.await(started))
      else for (let turn = 0; turn < turns; turn++) await Effect.runPromise(Effect.yieldNow)
      const exit = await interrupted(fiber)
      return { interrupted: Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause), log }
    }
    const early = { interrupted: true, log: ["subscription started", "subscription released"] }
    const late = { interrupted: true, log: [...early.log, "command started", "command released"] }
    expect(await outcome(0)).toEqual(early)
    for (const turns of [1, 2, 3, 4, 5]) expect([early, late]).toContainEqual(await outcome(turns))
    expect(await outcome("started")).toEqual(late)
  })

  test("is run once: a second run dies, and the first goes on", async () => {
    const log: Array<string> = []
    const begun = starts(3)
    const { app, run } = start(loader(log, Deferred.makeUnsafe<void>(), begun.one))
    const first = Effect.runFork(run)
    const second = await Effect.runPromiseExit(run)
    expect(wheres(second)).toEqual([
      "raw: Error: A program that was started is run once: start it again to run it again"
    ])
    app.dispatch("More")
    expect(app.viewModel().asked).toBe(2)
    await begun.all()
    expect(log).toEqual(["subscription started", "command started", "command started"])
    await interrupted(first)
    const third = await Effect.runPromiseExit(run)
    expect(wheres(third)).toHaveLength(1)
  })

  // An alarm of what the guide leaves unspecified: the effects of a step start once the call that sent its message has
  // returned. It rests on the queue of the jobs resuming the fiber of effects in a task of the scheduler, and is the
  // killer of no mutation.
  test("a dispatch returns before the commands of its step start, while the fiber of effects waits", async () => {
    const log: Array<string> = []
    const { app, run } = start(loader(log, Deferred.makeUnsafe<void>()))
    const fiber = Effect.runFork(run)
    await Effect.runPromise(Effect.yieldNow)
    expect(log).toEqual(["subscription started", "command started"])
    app.dispatch("More")
    log.push("dispatch returned")
    await Effect.runPromise(Effect.yieldNow)
    expect(log).toEqual(["subscription started", "command started", "dispatch returned", "command started"])
    await interrupted(fiber)
  })

  // What is promised of a subscription that a message brings, as of its commands: it starts after the step, its state
  // current. When, against the return of the call that sent the message, is the alarm above.
  test("starts a subscription that a message brings after the step, once its state is current", async () => {
    type Listening = Readonly<{ listening: boolean }>
    const log: Array<string> = []
    const started = Deferred.makeUnsafe<void>()
    let read = (): Listening => ({ listening: false })
    const listening: Program<{ state: Listening; viewModel: Listening; message: "Listen"; key: "k" }> = {
      init: { state: { listening: false } },
      update: () => () => ({ state: { listening: true } }),
      subscriptions: (state) => state.listening ? ["k" as const] : [],
      listen: () =>
        Channel.unwrap(Effect.sync(() => {
          log.push(`started, listening: ${read().listening}`)
          Deferred.doneUnsafe(started, Exit.void)
          return Channel.never
        })),
      makeViewModel: (state) => state
    }
    const { app, run } = start(listening, { onApplied: () => void log.push("applied") })
    read = app.viewModel
    app.subscribe(() => log.push("told"))
    const fiber = Effect.runFork(run)
    app.dispatch("Listen")
    await Effect.runPromise(Effect.raceFirst(Effect.asVoid(Fiber.await(fiber)), Deferred.await(started)))
    expect(log).toEqual(["applied", "told", "started, listening: true"])
    await interrupted(fiber)
  })

  test("dies of a command's defect, in command, and applies nothing after", async () => {
    type Boom = Program<{ state: Readonly<{ n: number }>; viewModel: number; message: "Up"; command: "Boom" }>
    const boom: Boom = {
      init: { state: { n: 0 }, commands: ["Boom"] },
      update: () => (state) => ({ state: { n: state.n + 1 } }),
      runCommand: () => Effect.die("boom"),
      subscriptions: () => [],
      makeViewModel: ({ n }) => n
    }
    const { app, run } = start(boom)
    app.dispatch("Up")
    expect(app.viewModel()).toBe(1)
    const exit = await ended(Effect.runFork(run))
    expect(wheres(exit)).toEqual(["command: boom"])
    app.dispatch("Up")
    expect(app.viewModel()).toBe(1)
  })

  test("never run, reports no defect: nothing is thrown to the sender, nothing is applied after it, and run dies of it once it runs", async () => {
    type Fragile = Program<{ state: Readonly<{ n: number }>; viewModel: number; message: "Up" | "Break" }>
    const fragile: Fragile = {
      init: { state: { n: 0 } },
      update: (message) => (state) => {
        if (message === "Break") throw new Error("broke")
        return { state: { n: state.n + 1 } }
      },
      subscriptions: () => [],
      makeViewModel: ({ n }) => n
    }
    const { app, run } = start(fragile)
    let told = 0
    app.subscribe(() => void told++)
    app.dispatch("Up")
    expect(() => app.dispatch("Break")).not.toThrow()
    app.dispatch("Up")
    expect([app.viewModel(), told]).toEqual([1, 1])
    const exit = await Effect.runPromiseExit(run)
    expect(wheres(exit)).toEqual(["update: Error: broke"])
  })

  test("whose run is interrupted before it begins, is as one never run: it applies messages, starts nothing, and reports no defect", async () => {
    type Noting = Program<
      { state: Readonly<{ n: number }>; viewModel: number; message: "Up" | "Break"; command: "Note" }
    >
    const log: Array<string> = []
    const noting: Noting = {
      init: { state: { n: 0 }, commands: ["Note"] },
      update: (message) => (state) => {
        if (message === "Break") throw new Error("broke")
        return { state: { n: state.n + 1 }, commands: ["Note"] }
      },
      runCommand: () => Effect.as(Effect.sync(() => log.push("command started")), Opt.none()),
      subscriptions: () => [],
      makeViewModel: ({ n }) => n
    }
    const { app, run } = start(noting)
    // Forked to start in a later task, and interrupted in this one: none of `run` has run.
    const interruptedBefore = await Effect.runPromise(
      Effect.forkChild(run).pipe(Effect.flatMap((fiber) => Effect.andThen(Fiber.interrupt(fiber), Fiber.await(fiber))))
    )
    // Before `Break`, whose death would end a run wrongly begun before its command starts.
    await aWhile()
    app.dispatch("Up")
    await aWhile()
    expect(() => app.dispatch("Break")).not.toThrow()
    app.dispatch("Up")
    expect({
      interrupted: Exit.isFailure(interruptedBefore) && Cause.hasInterruptsOnly(interruptedBefore.cause),
      viewModel: app.viewModel(),
      log
    }).toEqual({ interrupted: true, viewModel: 1, log: [] })
  })
})

describe("a program whose start throws", () => {
  type Flagged = Program<{ state: Readonly<{ n: number }>; viewModel: number; message: "Up"; flags: number }>

  const flagged: Flagged = {
    init: (flags) => {
      if (flags < 0) throw new Error("negative")
      return { state: { n: flags } }
    },
    update: () => (state) => ({ state: { n: state.n + 1 } }),
    subscriptions: ({ n }) => {
      if (n === 13) throw new Error("unlucky")
      return []
    },
    makeViewModel: ({ n }) => n
  }

  test("in init: the handle is made, viewModel() throws the defect in init, nothing is applied, and run dies of it", async () => {
    const { app, run } = start(flagged, { flags: -1 })
    let thrown: unknown
    try {
      app.viewModel()
    } catch (defect) {
      thrown = defect
    }
    expect(thrown).toBeInstanceOf(ProgramDefect)
    expect((thrown as ProgramDefect).where).toBe("init")
    expect((thrown as ProgramDefect).message).toBe("A defect in init")
    let told = 0
    app.subscribe(() => void told++)
    app.dispatch("Up")
    expect(told).toBe(0)
    const exit = await Effect.runPromiseExit(run)
    expect(wheres(exit)).toEqual(["init: Error: negative"])
    expect(
      Exit.isFailure(exit) && exit.cause.reasons[0] !== undefined && Cause.isDieReason(exit.cause.reasons[0])
        ? exit.cause.reasons[0].defect
        : undefined
    ).toBe(thrown)
  })

  test("in subscriptions, on the first state: the view model is read, nothing is applied, and run dies of it", async () => {
    const { app, run } = start(flagged, { flags: 13 })
    expect(app.viewModel()).toBe(13)
    app.dispatch("Up")
    expect(app.viewModel()).toBe(13)
    const exit = await Effect.runPromiseExit(run)
    expect(wheres(exit)).toEqual(["subscriptions: Error: unlucky"])
  })

  type Leaf = Readonly<{ on: boolean }>

  const leaf: Program<{ state: Leaf; viewModel: null; message: "Flip" }> = {
    init: { state: { on: false } },
    update: () => (state) => ({ state: { on: !state.on } }),
    subscriptions: () => [],
    makeViewModel: () => null
  }

  const seeded = program<{ state: Leaf; flags: boolean }>().make({
    init: (on) => on ? defect("no child starts") : { state: { on } },
    makeViewModel: () => null
  })

  const Unflagged = program<{ state: Readonly<{ on: boolean }> }>()

  // A parent without flags is started as `make` makes it: the children that its first state lists are started then,
  // so what a function of their options, or their own `init`, throws, `make` throws as it is (the doc comment of
  // `init`, in `compose.ts`).
  test.each<[string, () => unknown]>([
    [
      "options",
      () =>
        Unflagged.withChildren({ Leaf: childWhen(leaf, { there: () => defect("no child starts") }) }).make({
          init: { state: { on: true } },
          makeViewModel: () => null
        })
    ],
    [
      "own init, from its flags",
      () =>
        Unflagged.withChildren({ Leaf: childWhen(seeded, { flags: () => Opt.some(true), key: () => undefined }) }).make(
          {
            init: { state: { on: true } },
            makeViewModel: () => null
          }
        )
    ]
  ])("in a child's %s, in a parent with no flags: make throws the defect as it is", (_, made) => {
    let thrown: unknown
    try {
      made()
    } catch (caught) {
      thrown = caught
    }
    expect(thrown).toBeInstanceOf(InvariantDefect)
    expect(thrown instanceof InvariantDefect ? thrown.reason : thrown).toBe("no child starts")
  })

  test("in the init of a parent with a child and flags: the handle is made, viewModel() throws the defect, and run dies of it", async () => {
    const Parent = program<{ state: Readonly<{ flags: number }>; flags: number }>()
    const made = Parent.withChildren({ Leaf: child(leaf) }).make({
      init: (flags) => flags < 0 ? defect("no parent starts") : { state: { flags } },
      makeViewModel: () => null
    })
    const { app, run } = start(made, { flags: -1 })
    let thrown: unknown
    try {
      app.viewModel()
    } catch (caught) {
      thrown = caught
    }
    expect(thrown).toBeInstanceOf(ProgramDefect)
    expect((thrown as ProgramDefect).where).toBe("init")
    const cause = thrown instanceof ProgramDefect ? thrown.cause : undefined
    expect(cause instanceof InvariantDefect ? cause.reason : cause).toBe("no parent starts")
    const exit = await Effect.runPromiseExit(run)
    const died = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
    expect(died).toBe(thrown)
  })
})

// What whoever starts a program is to it: its parent, which it raises its events for, and which tells it.
type Tally = Readonly<{ count: number; canCount: boolean }>
type Counted = "Go" | "Stay" | "Refuse" | "Saved"
type Role = Readonly<{ _tag: "Role"; canCount: boolean }>

const tally = (log: Array<string> = []) =>
  program<{ state: Tally; message: Counted; command: "Save"; external: Role; event: string }>().make({
    init: { state: { count: 0, canCount: true } },
    update: (message) => (state) => {
      switch (message) {
        case "Go":
          return { state: { ...state, count: state.count + 1 }, events: ["first", "second"], commands: ["Save"] }
        case "Stay":
          return { state, events: ["stayed"] }
        case "Refuse":
          return reject
        case "Saved":
          return { state, events: ["saved"] }
      }
    },
    external: ({ canCount }) => (state) => ({
      state: { ...state, canCount },
      events: [`told ${canCount}`],
      commands: ["Save"]
    }),
    runCommand: () => Effect.sync(() => (log.push("command"), Opt.none())),
    makeViewModel: (state) => state
  })

describe("whoever starts a program, its parent", () => {
  test("hears each event in the call that raised it, in order, once its state is current and the listeners are told", () => {
    const log: Array<string> = []
    const { app } = start(tally(), {
      onEvent: (event) => {
        log.push(`${event} at ${app.viewModel().count}`)
      },
      onApplied: ({ message }) => void log.push(`applied ${JSON.stringify(message)}`)
    })
    app.subscribe(() => log.push("told"))
    app.dispatch("Go")
    expect(log).toEqual(["applied \"Go\"", "told", "first at 1", "second at 1"])
  })

  test("hears an event of a step that leaves the very same state, and none of a message rejected", () => {
    const heard: Array<string> = []
    const { app } = start(tally(), { onEvent: (event) => void heard.push(event) })
    app.dispatch("Stay")
    app.dispatch("Refuse")
    expect(heard).toEqual(["stayed"])
  })

  test("tells it a message that external answers, before tell returns, and that onApplied hears of Parent, before the listeners", async () => {
    const log: Array<string> = []
    const heard: Array<unknown> = []
    const { app, run, tell } = start(tally(log), {
      onEvent: (event) => void log.push(`${event}, at ${app.viewModel().canCount}`),
      onApplied: (applied) => {
        log.push("applied")
        heard.push(applied)
      }
    })
    app.subscribe(() => log.push("listener"))
    tell({ _tag: "Role", canCount: false })
    expect(app.viewModel()).toEqual({ count: 0, canCount: false })
    expect(heard).toEqual([{
      message: { _tag: "Role", canCount: false },
      origin: { _tag: "Parent" },
      before: { count: 0, canCount: true },
      after: { count: 0, canCount: false },
      commands: ["Save"]
    }])
    // Its command waits for the run, as that of a dispatch does.
    const step = ["applied", "listener", "told false, at false"]
    expect(log).toEqual(step)
    const fiber = Effect.runFork(run)
    await Effect.runPromise(Effect.repeat(Effect.yieldNow, { until: () => log.length > step.length }))
    expect(log).toEqual([...step, "command"])
    await interrupted(fiber)
  })

  test("tells and sends as it hears an event: each is applied once the step is done, in the order sent", () => {
    const log: Array<string> = []
    const { app, tell } = start(tally(), {
      onEvent: (event) => {
        log.push(event)
        if (event !== "first") return
        tell({ _tag: "Role", canCount: false })
        app.dispatch("Stay")
        log.push(`still ${app.viewModel().canCount}`)
      }
    })
    app.dispatch("Go")
    expect(log).toEqual(["first", "still true", "second", "told false", "stayed"])
  })

  test("throwing as it hears an event, ends the run, in onEvent: the step's other events are heard, and nothing after", async () => {
    const heard: Array<string> = []
    const { app, run, tell } = start(tally(), {
      onEvent: (event) => {
        heard.push(event)
        if (event === "first") throw new Error("the application's")
      }
    })
    app.dispatch("Go")
    app.dispatch("Go")
    tell({ _tag: "Role", canCount: false })
    expect(heard).toEqual(["first", "second"])
    // The state of the step was current before its events were heard.
    expect(app.viewModel()).toEqual({ count: 1, canCount: true })
    expect(wheres(await ended(Effect.runFork(run)))).toEqual(["onEvent: Error: the application's"])
  })

  test("hears no event of a step that onApplied throws in", async () => {
    const heard: Array<string> = []
    const { app, run } = start(tally(), {
      onEvent: (event) => void heard.push(event),
      onApplied: () => {
        throw new Error("the devtools")
      }
    })
    app.dispatch("Go")
    expect(heard).toEqual([])
    expect(wheres(await ended(Effect.runFork(run)))).toEqual(["onApplied: Error: the devtools"])
  })

  test("gives an async function, whose promise is its own: one that fails ends no run", async () => {
    const saves: Array<Promise<void>> = []
    const { app, run } = start(tally(), {
      onEvent: (event) => {
        const save = Promise.reject(new Error(event))
        saves.push(save)
        // Handled here, as an application handles it: the engine keeps no promise.
        save.catch(() => undefined)
        return save
      }
    })
    const fiber = Effect.runFork(run)
    app.dispatch("Stay")
    await Promise.allSettled(saves)
    app.dispatch("Go")
    expect(app.viewModel().count).toBe(1)
    const exit = await interrupted(fiber)
    expect(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)).toBe(true)
  })

  test("gives an async function, whose promise it does not wait for", () => {
    const heard: Array<string> = []
    const { app, tell } = start(tally(), {
      onEvent: (event) => {
        heard.push(event)
        return new Promise<void>(() => {})
      }
    })
    app.dispatch("Go")
    tell({ _tag: "Role", canCount: false })
    expect(heard).toEqual(["first", "second", "told false"])
    expect(app.viewModel()).toEqual({ count: 1, canCount: false })
  })

  test("hears a message ignored before the next is applied, in the order sent", () => {
    const log: Array<string> = []
    const { app } = start(tally(), {
      onEvent: () => undefined,
      onApplied: ({ message }) => void log.push(`applied ${JSON.stringify(message)}`),
      onIgnored: ({ message }) => void log.push(`ignored ${JSON.stringify(message)}`)
    })
    const stop = app.subscribe(() => {
      stop()
      app.dispatch("Refuse")
      app.dispatch("Stay")
    })
    app.dispatch("Go")
    expect(log).toEqual(["applied \"Go\"", "ignored \"Refuse\"", "applied \"Stay\""])
  })

  test("tells nobody a program whose init threw", async () => {
    let calls = 0
    const failing = program<{ state: number; external: number; flags: number }>().make({
      init: () => {
        throw new Error("no start")
      },
      external: (state) => () => (calls++, { state }),
      makeViewModel: (state) => state
    })
    const { run, tell } = start(failing, { flags: 1 })
    tell(2)
    expect(calls).toBe(0)
    expect(wheres(await ended(Effect.runFork(run)))).toEqual(["init: Error: no start"])
  })

  test("is asked for what hears the events, and given a tell, exactly where the program has them", () => {
    const plain = program<{ state: number; message: "Go" }>().make({
      init: { state: 0 },
      update: () => (state) => ({ state }),
      makeViewModel: (state) => state
    })
    const close = (event: string): void => void event
    const later = async (event: string) => {
      await Promise.resolve(event)
    }
    expect([start(tally(), { onEvent: close }), start(tally(), { onEvent: later })]).toHaveLength(2)
    const mistakes = [
      // @ts-expect-error: its events would go unheard.
      () => start(tally()),
      // @ts-expect-error: nor with other options.
      () => start(tally(), { onApplied: () => undefined }),
      // @ts-expect-error: an effect, which nothing would run.
      () => start(tally(), { onEvent: (event) => Effect.log(event) }),
      // @ts-expect-error: it has no events.
      () => start(plain, { onEvent: close }),
      // @ts-expect-error: it has no external messages.
      () => start(plain).tell("Go"),
      // @ts-expect-error: a message of its own is dispatched, not told.
      () => start(tally(), { onEvent: close }).tell("Go"),
      // @ts-expect-error: and an external one is told, not dispatched.
      () => start(tally(), { onEvent: close }).app.dispatch({ _tag: "Role", canCount: true })
    ]
    expect(mistakes).toHaveLength(7)
  })
})

// The handle records what `makeViewModel` throws where the view model is read, and throws it to the reader, which may
// let it out into the step. For a listener, see `run.test.ts`, "a listener that reads a view model that throws, and
// throws it, is one defect, in render".
describe("a view model that throws, read as whoever starts the program hears a step", () => {
  const breaking = program<{ state: number; message: "Go" | "Refused"; event: "Counted" }>().make({
    init: { state: 0 },
    update: (message) => (count) => message === "Refused" ? reject : { state: count + 1, events: ["Counted"] },
    makeViewModel: (count) => {
      if (count === 1) throw new Error("the view model")
      return count
    }
  })

  test("in onEvent, is one defect, in render", async () => {
    const { app, run } = start(breaking, { onEvent: () => void app.viewModel() })
    app.dispatch("Go")
    expect(wheres(await ended(Effect.runFork(run)))).toEqual(["render: Error: the view model"])
  })

  test("in onApplied, is one defect, in render", async () => {
    const { app, run } = start(breaking, { onEvent: () => undefined, onApplied: () => void app.viewModel() })
    app.dispatch("Go")
    app.dispatch("Go")
    expect(wheres(await ended(Effect.runFork(run)))).toEqual(["render: Error: the view model"])
  })

  test("in onIgnored, is one defect, in render", async () => {
    const { app, run } = start(breaking, { onEvent: () => undefined, onIgnored: () => void app.viewModel() })
    app.dispatch("Go")
    app.dispatch("Refused")
    expect(wheres(await ended(Effect.runFork(run)))).toEqual(["render: Error: the view model"])
  })
})

describe("the end of a run", () => {
  // A listener throws in the step of a message that a second message follows, sent by another listener in that
  // step. The end waits on `died`, and Effect resumes what waits on a `Deferred` on the stack of whoever completes it:
  // completed where the defect is recorded, the end would stop the subscription inside the step.
  test("never begins inside a step: a defect a listener throws ends the run once every listener of the step is told", async () => {
    const log: Array<string> = []
    const begun = starts(2)
    const { app, run } = start(loader(log, Deferred.makeUnsafe<void>(), begun.one))
    const fiber = Effect.runFork(run)
    await begun.all()
    log.length = 0
    app.subscribe(() => {
      throw new Error("listener")
    })
    app.subscribe(() => void log.push("second listener told"))
    app.dispatch("More")
    log.push("dispatch returned")
    const exit = await ended(fiber)
    expect(wheres(exit)).toEqual(["render: Error: listener"])
    expect(log.indexOf("second listener told")).toBe(0)
    expect(log.indexOf("subscription released")).toBeGreaterThan(log.indexOf("second listener told"))
  })

  // Whoever runs the program stops it with `Fiber.interrupt` once a listener has seen what it waits for, as the test of
  // the example `bounce` does with a `Deferred` that `onApplied` completes. Effect resumes what waits on
  // a `Deferred` on the stack of whoever completes it, and runs an interruption on the stack of whoever makes it: the
  // run's end begins inside the step, and, every fiber of the run waiting, ends there, its register read before the
  // rest of the step. The message is sent by plain code, as a handler of a view sends it.
  const stoppedByAListener = (
    listeners: Readonly<{ before?: (app: App<Loads, LoadMessage>) => void; after?: () => void }>
  ) => {
    const { app, run } = start(loader([], Deferred.makeUnsafe<void>()))
    const fiber = Effect.runFork(run)
    const seen = Deferred.makeUnsafe<void>()
    Effect.runFork(Effect.andThen(Deferred.await(seen), Fiber.interrupt(fiber)))
    const { before, after } = listeners
    if (before !== undefined) app.subscribe(() => before(app))
    app.subscribe(() => Deferred.doneUnsafe(seen, Exit.void))
    if (after !== undefined) app.subscribe(after)
    app.dispatch("More")
    return { app, exit: ended(fiber) }
  }

  test("never begins inside a step that whoever runs stops it in: a later listener's defect is in its cause", async () => {
    const { exit } = stoppedByAListener({
      after: () => {
        throw new Error("listener")
      }
    })
    expect(wheres(await exit)).toEqual(["render: Error: listener"])
  })

  test("never begins inside a step that whoever runs stops it in: a message a listener sent in it is applied", async () => {
    // The listener told first sends one more `More` in the step of the first, before whoever runs is told.
    const { app, exit } = stoppedByAListener({
      before: (app) => {
        if (app.viewModel().asked === 2) app.dispatch("More")
      }
    })
    await exit
    expect(app.viewModel().asked).toBe(3)
  })

  // The end goes on where the call of the step returns, on its stack: it interrupts the command there, which sends as it
  // is stopped.
  test("applies nothing from its first moment on, begun in a step too: not what a command sends as the end stops it", async () => {
    const holding = starts(1)
    let send: () => void = () => undefined
    const { app, run } = start({
      ...loader([], Deferred.makeUnsafe<void>()),
      runCommand: () =>
        Effect.sync(holding.one).pipe(
          Effect.andThen(Effect.never),
          Effect.onInterrupt(() => Effect.sync(() => send()))
        )
    })
    const fiber = Effect.runFork(run)
    await holding.all()
    const sent: Array<number> = []
    send = () => {
      app.dispatch("More")
      sent.push(app.viewModel().asked)
    }
    const seen = Deferred.makeUnsafe<void>()
    Effect.runFork(Effect.andThen(Deferred.await(seen), Fiber.interrupt(fiber)))
    app.subscribe(() => Deferred.doneUnsafe(seen, Exit.void))
    app.dispatch("More")
    expect(wheres(await ended(fiber))).toEqual([])
    expect(sent).toEqual([2])
  })

  // The same, where `onApplied` completes what whoever runs waits for, as the guide's `onApplied` offers a step to a
  // queue: the end would begin before any listener of the step is told.
  test("never begins inside a step that whoever runs stops it in from onApplied: a listener's defect is in its cause", async () => {
    const seen = Deferred.makeUnsafe<void>()
    const { app, run } = start(loader([], Deferred.makeUnsafe<void>()), {
      onApplied: () => void Deferred.doneUnsafe(seen, Exit.void)
    })
    const fiber = Effect.runFork(run)
    Effect.runFork(Effect.andThen(Deferred.await(seen), Fiber.interrupt(fiber)))
    app.subscribe(() => {
      throw new Error("listener")
    })
    app.dispatch("More")
    expect(wheres(await ended(fiber))).toEqual(["render: Error: listener"])
  })

  // `update` throws, and the engine reads the message's tag to say what the defect was on: a tag that throws there is
  // thrown outside every site of the program, once the defect of `update` is recorded.
  test("what the thunk throws outside every site is recorded as it is, after the defect it was saying, never thrown to the sender, and ends the run", async () => {
    type Tagged = { readonly _tag: string }
    const program: Program<{ state: Readonly<{ n: number }>; viewModel: number; message: Tagged }> = {
      init: { state: { n: 0 } },
      update: (message) => (state) => {
        if (message._tag === "Up") return { state: { n: state.n + 1 } }
        throw new Error("update threw")
      },
      subscriptions: () => [],
      makeViewModel: ({ n }) => n
    }
    let reads = 0
    const twice: Tagged = {
      get _tag() {
        if (reads++ > 0) throw new Error("tag threw")
        return "Other"
      }
    }
    const { app, run } = start(program)
    const fiber = Effect.runFork(run)
    app.dispatch(twice)
    app.dispatch({ _tag: "Up" })
    expect(app.viewModel()).toBe(0)
    expect(wheres(await ended(fiber))).toEqual(["update: Error: update threw", "raw: Error: tag threw"])
  })
})

describe("whoever starts a program hears, once its run has died, the step to start it again from", () => {
  type Work = "answers" | "is silent" | "waits" | "dies"
  type Asked = Readonly<{ asked: number; done: ReadonlyArray<Work> }>
  type Asking =
    | Readonly<{ _tag: "Asked"; works: ReadonlyArray<Work> }>
    // Asked too, and the state stays the very same.
    | Readonly<{ _tag: "Whispered"; works: ReadonlyArray<Work> }>
    | Readonly<{ _tag: "Done"; work: Work }>

  const asks = (...works: ReadonlyArray<Work>): Asking => ({ _tag: "Asked", works })

  /**
   * A program that asks for works, and lists those that answered: `log` has each work begun, and what was released. The
   * work that dies does so once `dies` is done. It lists no key: one that a test lists holds what `log` says it
   * released.
   */
  const worker = (log: Array<string> = [], dies = Deferred.makeUnsafe<void>()) => {
    const program: Program<
      { state: Asked; viewModel: Asked; message: Asking; command: Work; commandServices: Scope.Scope; key: "held" }
    > = {
      init: { state: { asked: 0, done: [] } },
      update: (message) => (state) => {
        switch (message._tag) {
          case "Asked":
            return { state: { ...state, asked: state.asked + message.works.length }, commands: message.works }
          case "Whispered":
            return { state, commands: message.works }
          case "Done":
            return { state: { ...state, done: [...state.done, message.work] } }
        }
      },
      runCommand: (work) =>
        Effect.gen(function*() {
          log.push(work)
          yield* Effect.addFinalizer(() => Effect.sync(() => void log.push(`${work}: released`)))
          switch (work) {
            case "answers":
              return Opt.some<Asking>({ _tag: "Done", work })
            case "is silent":
              return Opt.none<Asking>()
            case "waits":
              return yield* Effect.never
            case "dies":
              yield* Deferred.await(dies)
              return yield* Effect.die(new Error("the work"))
          }
        }),
      subscriptions: () => [],
      listen: (key) =>
        Channel.unwrap(
          Effect.acquireRelease(
            Effect.sync(() => void log.push(key)),
            () => Effect.sync(() => void log.push(`${key}: released`))
          ).pipe(Effect.as(Channel.never))
        ),
      makeViewModel: (state) => state
    }
    return { program, dies: () => void Deferred.doneUnsafe(dies, Exit.void) }
  }

  type Heard = Step<Asked, Work>

  /** Starts a worker's program, with `options` beside what lists each step that `onDied` hears. */
  const listed = (
    program: ReturnType<typeof worker>["program"],
    options: RunOptions<Asked, Asking, Work> = {}
  ) => {
    const steps: Array<Heard> = []
    const { app, run } = start(program, { ...options, onDied: (step) => void steps.push(step) })
    return { app, steps, fiber: Effect.runFork(run) }
  }

  /** Waits until `app` shows that a work answered: those asked before it have begun, and one that is silent has ended. */
  const answered = (app: App<Asked, Asking>) =>
    new Promise<void>((resolve) => {
      const look = () => app.viewModel().done.length > 0 && resolve()
      app.subscribe(look)
      look()
    })

  test("with its last state and the commands that have no answer in it, in order: none that answered, or that ended with no message", async () => {
    const { dies, program } = worker()
    const { app, fiber, steps } = listed({ ...program, init: { state: { asked: 1, done: [] }, commands: ["waits"] } })
    app.dispatch(asks("is silent", "dies"))
    app.dispatch({ _tag: "Whispered", works: ["waits"] })
    app.dispatch(asks("answers"))
    await answered(app)
    expect(steps).toEqual([])
    dies()
    expect(wheres(await ended(fiber))).toEqual(["command: Error: the work"])
    expect(steps).toEqual([{ state: { asked: 4, done: ["answers"] }, commands: ["waits", "dies", "waits"] }])
    expect(steps[0]?.state).toBe(app.viewModel())
  })

  test("from which it goes on, and gives the commands of that step again if it dies again", async () => {
    const first = worker()
    first.dies()
    const { app, fiber, steps } = listed(first.program)
    app.dispatch(asks("waits", "dies"))
    await ended(fiber)
    const [step] = steps
    if (step === undefined) throw new Error("no step was heard")
    const log: Array<string> = []
    const second = worker(log)
    second.dies()
    const again = listed({ ...second.program, init: step })
    await ended(again.fiber)
    expect(log.filter((line) => !line.endsWith("released"))).toEqual(["waits", "dies"])
    expect(again.steps).toEqual([step])
  })

  test("once every command and every subscription has ended, and has released what it held, before whoever runs the program is told of the end", async () => {
    const log: Array<string> = []
    const { dies, program } = worker(log)
    const { app, run } = start({ ...program, subscriptions: () => ["held" as const] }, {
      onDied: ({ commands }) => void log.push(`heard: ${commands?.join(", ")}`)
    })
    const fiber = Effect.runFork(Effect.onExit(run, () => Effect.sync(() => void log.push("the run has ended"))))
    app.dispatch(asks("waits", "dies", "answers"))
    await answered(app)
    dies()
    await ended(fiber)
    expect(log.slice(-2)).toEqual(["heard: waits, dies", "the run has ended"])
    expect(log.filter((line) => line.endsWith("released")).sort()).toEqual(
      ["answers", "dies", "held", "waits"].map((what) => `${what}: released`)
    )
  })

  // Stopped before it answers, and answering in the step that the run dies in, which waits behind that step.
  test.each(["after the run has died", "in the step that it dies in"])(
    "with a command whose answer came too late, %s",
    async (when) => {
      const { program } = worker()
      const begun = Deferred.makeUnsafe<void>()
      const late = Deferred.makeUnsafe<void>()
      const { app, fiber, steps } = listed({
        ...program,
        init: { state: { asked: 1, done: [] }, commands: ["answers"] },
        runCommand: (work) =>
          Deferred.succeed(begun, undefined).pipe(
            Effect.andThen(Deferred.await(late)),
            Effect.as(Opt.some<Asking>({ _tag: "Done", work })),
            Effect.uninterruptible
          )
      })
      await Effect.runPromise(Deferred.await(begun))
      const dies = () => {
        app.die(new Error("a draw"))
        Deferred.doneUnsafe(late, Exit.void)
      }
      if (when === "after the run has died") dies()
      else {
        app.subscribe(dies)
        app.dispatch(asks("waits"))
      }
      expect(wheres(await ended(fiber))).toEqual(["render: Error: a draw"])
      expect(steps).toEqual([
        when === "after the run has died"
          ? { state: { asked: 1, done: [] }, commands: ["answers"] }
          : { state: { asked: 2, done: [] }, commands: ["answers", "waits"] }
      ])
    }
  )

  test("with the commands of a child that is no longer there, beside those of one that is", async () => {
    const row = program<{ state: string; flags: string; command: string }>().make({
      init: (id) => ({ state: id, commands: [`save ${id}`] }),
      runCommand: () => Effect.never,
      makeViewModel: (id) => id
    })
    const rows = program<{ state: ReadonlyArray<string>; message: "Drop" }>()
      .withChildren({
        Row: childById(row, { flags: (ids: ReadonlyArray<string>) => ids.map((id) => [id, id] as const) })
      })
      .make({
        init: { state: ["a", "b"] },
        update: () => () => ({ state: ["b"] }),
        makeViewModel: (ids) => ids
      })
    const steps: Array<ReadonlyArray<unknown> | undefined> = []
    const { app, run } = start(rows, { onDied: ({ commands }) => void steps.push(commands) })
    const fiber = Effect.runFork(run)
    app.dispatch("Drop")
    expect(app.viewModel()).toEqual(["b"])
    app.die(new Error("a draw"))
    await ended(fiber)
    expect(steps).toMatchObject([[
      { _tag: "Row", id: "a", command: "save a" },
      { _tag: "Row", id: "b", command: "save b" }
    ]])
  })

  // The answer is no more: a step that dies of it leaves the state that waits for it.
  test.each(
    [
      ["update dies of", {}, "update"],
      [
        "onApplied dies of",
        { onApplied: ({ message }) => message._tag === "Done" ? defect("heard") : undefined },
        "onApplied"
      ],
      ["subscriptions dies of the state of", {}, "subscriptions"]
    ] satisfies ReadonlyArray<[string, RunOptions<Asked, Asking, Work>, string]>
  )("with the command whose answer %s, and none of the step that it made", async (_, options, where) => {
    const { program } = worker()
    const { fiber, steps } = listed({
      ...program,
      init: { state: { asked: 1, done: [] }, commands: ["answers"] },
      update: () => (state) =>
        where === "update" ? defect("answered") : { state: { ...state, done: ["answers"] }, commands: ["waits"] },
      subscriptions: ({ done }) => where === "subscriptions" && done.length > 0 ? defect("listed") : []
    }, options)
    expect(wheres(await ended(fiber))).toHaveLength(1)
    expect(steps).toEqual([{ state: { asked: 1, done: [] }, commands: ["answers"] }])
  })

  test("without a command whose answer update rejected", async () => {
    const { dies, program } = worker()
    const ignored = Deferred.makeUnsafe<void>()
    const { app, fiber, steps } = listed({
      ...program,
      update: (message) => message._tag === "Done" ? () => reject : program.update(message)
    }, { onIgnored: () => void Deferred.doneUnsafe(ignored, Exit.void) })
    app.dispatch(asks("answers", "dies"))
    await Effect.runPromise(Deferred.await(ignored))
    dies()
    await ended(fiber)
    expect(steps).toEqual([{ state: { asked: 2, done: [] }, commands: ["dies"] }])
  })

  test("where its first subscriptions died too, with the commands of its first step, which never started", async () => {
    const log: Array<string> = []
    const { fiber, steps } = listed({
      ...worker(log).program,
      init: { state: { asked: 1, done: [] }, commands: ["waits"] },
      subscriptions: () => defect("first")
    })
    expect(wheres(await ended(fiber))).toHaveLength(1)
    expect(steps).toEqual([{ state: { asked: 1, done: [] }, commands: ["waits"] }])
    expect(log).toEqual([])
  })

  test("and nothing of a run interrupted that met no defect, where one that dies as it is stopped is heard", async () => {
    const quiet = listed(worker().program)
    quiet.app.dispatch(asks("waits", "answers"))
    await answered(quiet.app)
    expect(wheres(await interrupted(quiet.fiber))).toEqual([])
    expect(quiet.steps).toEqual([])
    const { program } = worker()
    const dying = listed({
      ...program,
      runCommand: (work) =>
        work === "waits"
          ? Effect.onInterrupt(Effect.never, () => Effect.die(new Error("stopped")))
          : program.runCommand(work)
    })
    dying.app.dispatch(asks("waits", "answers"))
    await answered(dying.app)
    expect(wheres(await interrupted(dying.fiber))).toEqual(["command: Error: stopped"])
    expect(dying.steps).toEqual([{ state: { asked: 2, done: ["answers"] }, commands: ["waits"] }])
  })

  test("and nothing where init threw, which leaves no state", async () => {
    const steps: Array<unknown> = []
    const nameless = program<{ state: string; flags: string }>().make({
      init: () => defect("no name"),
      makeViewModel: (name) => name
    })
    const { run } = start(nameless, { flags: "", onDied: (step) => void steps.push(step) })
    expect(wheres(await ended(Effect.runFork(run)))).toHaveLength(1)
    expect(steps).toEqual([])
  })

  test("and what onDied throws is a defect of the run beside the others, in onDied", async () => {
    const { dies, program } = worker()
    const { app, run } = start(program, {
      onDied: () => {
        app.dispatch(asks("waits"))
        throw new Error("hearing")
      }
    })
    const fiber = Effect.runFork(run)
    dies()
    app.dispatch(asks("dies"))
    expect(wheres(await ended(fiber))).toEqual(["command: Error: the work", "onDied: Error: hearing"])
    // What it sends is applied by nobody.
    expect(app.viewModel().asked).toBe(1)
  })

  // A renderer that draws in a microtask gives `die` what the draw threw, as the run is stopped. The scheduler has the
  // fibers of the run yield twice, at any two of the points where Effect asks, and the draw comes at the second.
  test("wherever the scheduler yields as a run is stopped: a run that dies of what a renderer gives then is heard", () => {
    const { program } = worker()
    const outcome = (one: number, other: number) => {
      const steps: Array<Heard> = []
      const { app, run } = start({ ...program, init: { state: { asked: 1, done: [] }, commands: ["waits"] } }, {
        onDied: (step) => void steps.push(step)
      })
      const tasks: Array<() => void> = []
      const turns = () => {
        for (let task = tasks.shift(); task !== undefined; task = tasks.shift()) task()
      }
      // Counted from the interruption on.
      let asks: number | undefined
      let isDrawn = false
      const scheduler: Scheduler.Scheduler = {
        executionMode: "async",
        shouldYield: () => {
          if (asks === undefined) return false
          asks += 1
          if (asks === other) {
            // Before what the yield puts off, as a microtask is.
            tasks.push(() => {
              isDrawn = true
              try {
                app.die(new Error("a draw"))
              } catch {
                // The run had ended: it is thrown back to the renderer, and is in no cause.
              }
            })
          }
          return asks === one || asks === other
        },
        makeDispatcher: () => ({ scheduleTask: (task) => void tasks.push(task), flush: () => undefined })
      }
      const fiber = Effect.runFork(run, { scheduler })
      turns()
      asks = 0
      fiber.interruptUnsafe()
      turns()
      const exit = fiber.pollUnsafe()
      if (exit === undefined) throw new Error("the run did not end")
      return { isDrawn, died: wheres(exit), heard: steps.length }
    }
    const missed: Array<string> = []
    for (let one = 1; one <= 200; one++) {
      for (let other = one + 1; other <= 200; other++) {
        const { died, heard, isDrawn } = outcome(one, other)
        if (!isDrawn) break
        if (died.length !== heard) missed.push(`yields ${one} and ${other}: died of ${died.join(", ")}, heard ${heard}`)
      }
    }
    expect(missed).toEqual([])
  })
})
