import { describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Channel from "effect/Channel"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { absurd, identity } from "effect/Function"
import * as Opt from "effect/Option"
import * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import { gate } from "../test/gate.test_helper.ts"
import { collectGarbage, heapKept, heapTest } from "../test/gc.test_helper.ts"
import type { Execution } from "./command.ts"
import * as Core from "./core.ts"
import { ProgramDefect } from "./defect.ts"
import * as Engine from "./engine.ts"
import type { Hears } from "./recording.ts"
import { type Deaths, makeDeaths } from "./shell.ts"
import type { Subscription } from "./subscription.ts"
import { reject } from "./update.ts"

/**
 * What an engine given the register of `body` ends with, read as the run and the tools read it (`Core.endedWith`): the
 * defects of the register first, then what the scope ended with.
 */
const ended = <A>(body: (deaths: Deaths) => Effect.Effect<A, never, Scope.Scope>) =>
  Effect.suspend(() => {
    const deaths = makeDeaths(() => true)
    return Effect.map(Effect.exit(Effect.scoped(body(deaths))), (exit) => Core.endedWith(deaths.all(), exit))
  })

/** Runs `body` with a register of its own, and fails as the run fails, with the defects it holds once it has ended. */
const run = <A>(body: (deaths: Deaths) => Effect.Effect<A, never, Scope.Scope>) =>
  Effect.runPromise(Effect.flatten(ended(body)))

/** What a run died of, each defect by its site and what it holds: `ProgramDefect`s, in order. */
const sites = (exit: Exit.Exit<unknown, unknown>) =>
  Exit.isFailure(exit)
    ? exit.cause.reasons.filter(Cause.isDieReason).map(({ defect }) =>
      defect instanceof ProgramDefect ? `${defect.where}: ${String(defect.cause)}` : `raw: ${String(defect)}`
    )
    : []

/** Whether `f` throws, called as a plain callback calls it. */
const throws = (f: () => void) => {
  try {
    f()
    return false
  } catch {
    return true
  }
}

/** The lines a test writes, and a wait for each, so that a test awaits what it is about, and never sleeps for it. */
const journal = () => {
  const lines: Array<string> = []
  const waiting = new Map<string, Deferred.Deferred<void>>()
  return {
    lines,
    push: (line: string) => {
      lines.push(line)
      const waiter = waiting.get(line)
      if (waiter !== undefined) Deferred.doneUnsafe(waiter, Exit.void)
    },
    reached: (line: string) =>
      Effect.suspend(() => {
        if (lines.includes(line)) return Effect.void
        const waiter = waiting.get(line) ?? Deferred.makeUnsafe<void>()
        waiting.set(line, waiter)
        return Deferred.await(waiter)
      })
  }
}

// A counter that accepts `Increment`, `Decrement` only above zero, `Same` as the very same state, and never
// `Forbidden`.
type Message = "Increment" | "Decrement" | "Same" | "Forbidden"

const counter = (count: number) => (message: Message) =>
  message === "Increment"
    ? { state: { count: count + 1 } }
    : message === "Decrement" && count > 0
    ? { state: { count: count - 1 } }
    : reject

describe("a dispatch applies its message at once", () => {
  const make = (deaths: Deaths, heard: Array<string>) =>
    Engine.make<{ count: number }, Message, never, never, never>({
      deaths,
      init: Core.init({ state: { count: 0 } }),
      runCommand: absurd,
      update: (message) => (state) => message === "Same" ? { state } : counter(state.count)(message),
      subscriptions: () => [],
      listen: absurd,
      onApplied: ({ message, after }) => void heard.push(`applied ${message} ${after.count}`),
      onIgnored: ({ message }) => void heard.push(`ignored ${message}`)
    })

  test("when it returns, update and onApplied have heard it, and the current state is the one it made", async () => {
    const outcome = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const heard: Array<string> = []
      const engine = yield* make(deaths, heard)
      engine.dispatch("Increment")
      const first = { heard: [...heard], current: engine.current() }
      engine.dispatch("Increment")
      return { first, heard, current: engine.current() }
    }))
    expect(outcome.first).toEqual({ heard: ["applied Increment 1"], current: { count: 1 } })
    expect(outcome.heard).toEqual(["applied Increment 1", "applied Increment 2"])
    expect(outcome.current).toEqual({ count: 2 })
  })

  test("a rejected message leaves the very same state, onIgnored hears it at once, and no listener is told", async () => {
    const outcome = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const heard: Array<string> = []
      const engine = yield* make(deaths, heard)
      const before = engine.current()
      let told = 0
      engine.subscribe(() => void (told += 1))
      engine.dispatch("Forbidden")
      const atOnce = [...heard]
      engine.dispatch("Decrement")
      return { atOnce, heard, same: engine.current() === before, told }
    }))
    expect(outcome).toEqual({
      atOnce: ["ignored Forbidden"],
      heard: ["ignored Forbidden", "ignored Decrement"],
      same: true,
      told: 0
    })
  })

  test("a listener is told of each new state, once it is current, never of the very same one, until it stops", async () => {
    const told = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* make(deaths, [])
      const told: Array<number> = []
      const stop = engine.subscribe(() => void told.push(engine.current().count))
      engine.dispatch("Increment")
      engine.dispatch("Same")
      engine.dispatch("Increment")
      stop()
      engine.dispatch("Increment")
      return told
    }))
    expect(told).toEqual([1, 2])
  })

  test("a listener stopped during a notice is not told of it, and one added during a notice is told from the next", async () => {
    const told = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* make(deaths, [])
      const told: Array<string> = []
      let added = false
      const stopSecond = { stop: () => {} }
      engine.subscribe(() => {
        const { count } = engine.current()
        told.push(`first ${count}`)
        if (count === 1) stopSecond.stop()
        // Once only, so that a notice that tells it at once fails the test rather than loops.
        if (!added) {
          added = true
          engine.subscribe(() => void told.push(`added ${engine.current().count}`))
        }
      })
      stopSecond.stop = engine.subscribe(() => void told.push(`second ${engine.current().count}`))
      engine.dispatch("Increment")
      engine.dispatch("Increment")
      return told
    }))
    expect(told).toEqual(["first 1", "first 2", "added 2"])
  })

  test("a message a listener sends is applied after every listener has been told of the step, before the dispatch returns", async () => {
    const outcome = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const heard: Array<string> = []
      const engine = yield* make(deaths, heard)
      const told: Array<string> = []
      engine.subscribe(() => {
        const { count } = engine.current()
        told.push(`first ${count}`)
        if (count === 1) {
          engine.dispatch("Increment")
          told.push(`first sent, now ${engine.current().count}`)
        }
      })
      engine.subscribe(() => void told.push(`second ${engine.current().count}`))
      engine.dispatch("Increment")
      return { told, heard, current: engine.current().count }
    }))
    expect(outcome.told).toEqual(["first 1", "first sent, now 1", "second 1", "first 2", "second 2"])
    expect(outcome.heard).toEqual(["applied Increment 1", "applied Increment 2"])
    expect(outcome.current).toBe(2)
  })

  // Code that a function of the program wakes: here plain code that `onApplied` calls, as a bus of a devtools would.
  test("a message that code woken by onApplied sends is applied after the step, its listeners told, before the dispatch returns", async () => {
    const outcome = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const heard: Array<string> = []
      const woken = new Set<() => void>()
      const engine = yield* Engine.make<{ count: number }, Message, never, never, never>({
        deaths,
        init: Core.init({ state: { count: 0 } }),
        runCommand: absurd,
        update: (message) => (state) => counter(state.count)(message),
        subscriptions: () => [],
        listen: absurd,
        onApplied: ({ after }) => {
          heard.push(`applied ${after.count}`)
          for (const wake of woken) wake()
          return undefined
        }
      })
      woken.add(() => {
        woken.clear()
        engine.dispatch("Increment")
        heard.push(`woken sent, now ${engine.current().count}`)
      })
      engine.subscribe(() => void heard.push(`told ${engine.current().count}`))
      engine.dispatch("Increment")
      return { heard, current: engine.current().count }
    }))
    expect(outcome).toEqual({
      heard: ["applied 1", "woken sent, now 0", "told 1", "applied 2", "told 2"],
      current: 2
    })
  })

  test("a subscription's message is applied before what the subscription does next, and a command's answer is applied too", async () => {
    const outcome = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const told: Array<string> = []
      const answered = yield* Deferred.make<void>()
      const ticked = yield* Deferred.make<void>()
      const engine = yield* Engine.make<
        Readonly<{ listening: boolean; heard: ReadonlyArray<string> }>,
        "Listen" | "Work" | "Done" | "Tick",
        Execution<"Done", never>,
        never,
        string
      >({
        deaths,
        init: Core.init({ state: { listening: false, heard: [] } }),
        runCommand: identity,
        update: (message) => (state) =>
          message === "Listen"
            ? { state: { ...state, listening: true } }
            : message === "Work"
            ? { state, commands: [Effect.succeedSome("Done" as const)] }
            : { state: { ...state, heard: [...state.heard, message] } },
        subscriptions: ({ listening }) => listening ? ["ticks"] : [],
        listen: () =>
          Channel.succeed("Tick" as const).pipe(
            Channel.concatWith(() => Channel.fromEffectDrain(Deferred.succeed(ticked, undefined))),
            Channel.concatWith(() => Channel.never)
          ),
        onApplied: ({ message }) => void told.push(`applied ${message}`)
      })
      // Told once the state is current: a waiter that `onApplied` resumed could run before the new state is.
      engine.subscribe(() => {
        if (engine.current().heard.includes("Done")) Deferred.doneUnsafe(answered, Exit.void)
      })
      engine.dispatch("Listen")
      // What the subscription asks for next comes once its message was applied, in the same call.
      yield* Deferred.await(ticked)
      const afterTick = [...engine.current().heard]
      engine.dispatch("Work")
      yield* Deferred.await(answered)
      return { afterTick, heard: engine.current().heard, told }
    }))
    expect(outcome.afterTick).toEqual(["Tick"])
    expect(outcome.heard).toEqual(["Tick", "Done"])
    expect(outcome.told).toEqual(["applied Listen", "applied Tick", "applied Work", "applied Done"])
  })
})

describe("a rejected message", () => {
  const make = (
    deaths: Deaths,
    commands: ReadonlyArray<Execution<Message, never>> = [],
    onIgnored: (ignored: Engine.Ignored<{ count: number }, Message>) => undefined = () => undefined
  ) =>
    Engine.make<{ count: number }, Message, Execution<Message, never>, never, never>({
      deaths,
      init: Core.init({ state: { count: 0 }, commands }),
      runCommand: identity,
      update: (message) => (state) => message === "Same" ? { state } : counter(state.count)(message),
      subscriptions: () => [],
      listen: absurd,
      onIgnored
    })

  // `run` fails with what the engine died of: one that succeeds is one that did not die.
  test("a message update rejects is ignored, and the program goes on", async () => {
    const current = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* make(deaths)
      engine.dispatch("Forbidden")
      engine.dispatch("Increment")
      return engine.current()
    }))
    expect(current).toEqual({ count: 1 })
  })

  test("a message that no longer applies is ignored", async () => {
    const current = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* make(deaths)
      engine.dispatch("Increment")
      engine.dispatch("Decrement")
      // A double tap: it applied at 1, and is rejected at 0.
      engine.dispatch("Decrement")
      engine.dispatch("Increment")
      return engine.current()
    }))
    expect(current).toEqual({ count: 1 })
  })

  test("a message rejected after coming from a command is ignored", async () => {
    const outcome = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const ignored = yield* Deferred.make<string>()
      const engine = yield* make(deaths, [Effect.succeedSome<Message>("Forbidden")], ({ message, origin }) => {
        Deferred.doneUnsafe(ignored, Effect.succeed(`${message} from ${origin._tag}`))
        return undefined
      })
      engine.dispatch("Increment")
      return { ignored: yield* Deferred.await(ignored), current: engine.current() }
    }))
    expect(outcome).toEqual({ ignored: "Forbidden from Command", current: { count: 1 } })
  })
})

describe("subscriptions follow their keys, in the order of the states", () => {
  // The state lists the names to listen to. Each start notes itself, and its release is held by a gate of the test's,
  // where the test gives one.
  type Listening = Readonly<{ names: ReadonlyArray<string>; command?: string }>

  const listening = (deaths: Deaths, log: ReturnType<typeof journal>, releases: Map<string, Effect.Effect<void>>) => {
    let starts = 0
    return Engine.make<Listening, Listening, string, never, string>({
      deaths,
      init: Core.init({ state: { names: [] } }),
      runCommand: (command) => Effect.as(Effect.sync(() => log.push(`run ${command}`)), Opt.none()),
      update: (next) => () => ({ state: next, commands: next.command === undefined ? [] : [next.command] }),
      subscriptions: ({ names }) => Array.from(names),
      listen: (name) =>
        Channel.unwrap(Effect.suspend(() => {
          const start = `${name}#${(starts += 1)}`
          log.push(`start ${start}`)
          return Effect.as(
            Effect.addFinalizer(() =>
              (releases.get(name) ?? Effect.void).pipe(
                Effect.andThen(Effect.sync(() => log.push(`released ${start}`)))
              )
            ),
            Channel.never
          )
        }))
    })
  }

  test("the stops of a state are awaited before any subscription or command of that state or a later one starts, and a key that comes back finds its old one released", async () => {
    const lines = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log = journal()
      const opened = yield* Deferred.make<void>()
      const releasing = yield* Deferred.make<void>()
      const releases = new Map([[
        "a",
        Deferred.succeed(releasing, undefined).pipe(Effect.andThen(Deferred.await(opened)))
      ]])
      const engine = yield* listening(deaths, log, releases)
      engine.dispatch({ names: ["a"] })
      engine.dispatch({ names: ["b"], command: "one" })
      engine.dispatch({ names: ["a"], command: "two" })
      yield* Deferred.await(releasing)
      // A window of absence, where a wrong engine would start what waits for the release: read on the stack of the
      // release itself, the log would hold nothing yet, whatever the engine.
      yield* Effect.sleep("20 millis")
      log.push("opened")
      yield* Deferred.succeed(opened, undefined)
      // The last command is the witness that every job before it is done.
      yield* log.reached("run two")
      return [...log.lines]
    }))
    expect(lines).toEqual([
      "start a#1",
      "opened",
      "released a#1",
      "start b#2",
      "run one",
      "released b#2",
      "start a#3",
      "run two"
    ])
  })

  test("the next message does not wait for a release, which the effects of the next state do", async () => {
    const outcome = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log = journal()
      const opened = yield* Deferred.make<void>()
      const releasing = yield* Deferred.make<void>()
      const releases = new Map([[
        "a",
        Deferred.succeed(releasing, undefined).pipe(Effect.andThen(Deferred.await(opened)))
      ]])
      const engine = yield* listening(deaths, log, releases)
      engine.dispatch({ names: ["a"] })
      engine.dispatch({ names: [] })
      yield* Deferred.await(releasing)
      engine.dispatch({ names: ["c"] })
      const applied = engine.current().names
      // A window of absence, as above.
      yield* Effect.sleep("20 millis")
      const startedBeforeRelease = log.lines.includes("start c#2")
      yield* Deferred.succeed(opened, undefined)
      yield* log.reached("start c#2")
      return { applied, startedBeforeRelease, lines: [...log.lines] }
    }))
    expect(outcome.applied).toEqual(["c"])
    expect(outcome.startedBeforeRelease).toBe(false)
    expect(outcome.lines).toEqual(["start a#1", "released a#1", "start c#2"])
  })

  // Each release waits for the other to begin: stopped one after the other, the first would wait for ever.
  test("keys that go away together are stopped together, not one after the other", async () => {
    const lines = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log = journal()
      const both = yield* Deferred.make<void>()
      let releasing = 0
      const release = Effect.suspend(() => {
        releasing += 1
        if (releasing === 2) Deferred.doneUnsafe(both, Exit.void)
        return Deferred.await(both)
      })
      const engine = yield* listening(deaths, log, new Map([["a", release], ["b", release]]))
      engine.dispatch({ names: ["a", "b"] })
      engine.dispatch({ names: [] })
      engine.dispatch({ names: ["c"] })
      yield* log.reached("start c#3")
      return [...log.lines]
    }))
    expect(lines.slice(-1)).toEqual(["start c#3"])
    expect(lines.filter((line) => line.startsWith("released")).sort()).toEqual(["released a#1", "released b#2"])
  })

  // The keys are new tuples in every state: only their values say whether they changed. A command of each `Bump`,
  // started once its job has stopped and started what it had to, is the witness that the job is done.
  test("a key equal by value keeps its subscription running, untouched", async () => {
    type Bumping = Readonly<{ names: ReadonlyArray<string>; bumps: number }>
    const log = journal()
    const whileRunning = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* Engine.make<
        Bumping,
        "Listen" | "Bump",
        Execution<never, never>,
        never,
        readonly [string, number]
      >({
        deaths,
        init: Core.init({ state: { names: [], bumps: 0 } }),
        runCommand: identity,
        update: (message) => (state) =>
          message === "Listen"
            ? { state: { ...state, names: ["a"] } }
            : {
              state: { ...state, bumps: state.bumps + 1 },
              commands: [Effect.as(Effect.sync(() => log.push(`bumped ${state.bumps + 1}`)), Opt.none())]
            },
        subscriptions: ({ names }) => Array.from(names.map((name) => [name, 1] as const)),
        listen: ([name]) =>
          Channel.unwrap(
            Effect.acquireRelease(
              Effect.sync(() => log.push(`start ${name}`)),
              () => Effect.sync(() => log.push(`stop ${name}`))
            ).pipe(Effect.as(Channel.never))
          )
      })
      engine.dispatch("Listen")
      yield* log.reached("start a")
      engine.dispatch("Bump")
      engine.dispatch("Bump")
      yield* log.reached("bumped 2")
      return log.lines.filter((line) => !line.startsWith("bumped"))
    }))
    expect(whileRunning).toEqual(["start a"])
    // Stopped only when the engine itself stops, at the end of the test.
    expect(log.lines.filter((line) => !line.startsWith("bumped"))).toEqual(["start a", "stop a"])
  })
})

describe("the very same state", () => {
  // `Same` keeps the very same state; `Ping` keeps it too, but runs a command that sends `Increment`.
  type Signal = "Same" | "Ping" | "Increment"

  const make = (deaths: Deaths, asked: Array<number> = []) =>
    Engine.make<{ count: number }, Signal, "Bump", never, never>({
      deaths,
      init: Core.init({ state: { count: 0 } }),
      runCommand: () => Effect.succeedSome<Signal>("Increment"),
      update: (signal) => (state) =>
        signal === "Increment"
          ? { state: { count: state.count + 1 } }
          : signal === "Same"
          ? { state }
          : { state, commands: ["Bump"] },
      subscriptions: ({ count }) => {
        asked.push(count)
        return []
      },
      listen: absurd
    })

  test("a message that keeps the same state leaves it current, and its keys are not asked again", async () => {
    const outcome = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const asked: Array<number> = []
      const engine = yield* make(deaths, asked)
      const before = engine.current()
      engine.dispatch("Same")
      const same = engine.current() === before
      engine.dispatch("Increment")
      return { same, asked, current: engine.current() }
    }))
    expect(outcome).toEqual({ same: true, asked: [0, 1], current: { count: 1 } })
  })

  test("its commands still run", async () => {
    const current = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* make(deaths)
      const answered = yield* Deferred.make<void>()
      engine.subscribe(() => {
        if (engine.current().count === 1) Deferred.doneUnsafe(answered, Exit.void)
      })
      engine.dispatch("Ping")
      yield* Deferred.await(answered)
      return engine.current()
    }))
    expect(current).toEqual({ count: 1 })
  })
})

describe("subscriptions that end", () => {
  // While `listening`, a subscription sends `a`, then ends with `end`; `Bumped` changes the state, not the keys, and
  // its command, started once its job has started what it had to, is the witness that the job is done.
  type Heard = Readonly<{ listening: boolean; heard: ReadonlyArray<string>; bumps: number }>
  type Signal =
    | Readonly<{ _tag: "Listened"; listening: boolean }>
    | Readonly<{ _tag: "Heard"; value: string }>
    | Readonly<{ _tag: "Bumped"; done?: Deferred.Deferred<void> }>

  const heard = (value: string): Signal => ({ _tag: "Heard", value })

  const make = (deaths: Deaths, starts: Array<number>) =>
    Engine.make<Heard, Signal, Execution<never, never>, never, string>({
      deaths,
      init: Core.init({ state: { listening: false, heard: [], bumps: 0 } }),
      runCommand: identity,
      update: (signal) => (state) =>
        signal._tag === "Listened"
          ? { state: { ...state, listening: signal.listening } }
          : signal._tag === "Heard"
          ? { state: { ...state, heard: [...state.heard, signal.value] } }
          : {
            state: { ...state, bumps: state.bumps + 1 },
            commands: signal.done === undefined ? [] : [Effect.as(Deferred.succeed(signal.done, undefined), Opt.none())]
          },
      subscriptions: ({ listening }) => listening ? ["feed"] : [],
      listen: () =>
        Channel.suspend(() => {
          starts.push(starts.length + 1)
          return Channel.mapDone(Channel.succeed(heard("a")), () => heard("end"))
        })
    })

  /** Waits for a state that `done` accepts: the current one, or the first new one. */
  const until = (engine: Engine.Engine<Heard, Signal, never, string>, done: (state: Heard) => boolean) =>
    Effect.suspend(() => {
      if (done(engine.current())) return Effect.void
      const reached = Deferred.makeUnsafe<void>()
      const stop = engine.subscribe(() => {
        if (done(engine.current())) Deferred.doneUnsafe(reached, Exit.void)
      })
      return Deferred.await(reached).pipe(Effect.ensuring(Effect.sync(stop)))
    })

  test("a subscription that ends sends its last message to update", async () => {
    const state = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* make(deaths, [])
      engine.dispatch({ _tag: "Listened", listening: true })
      yield* until(engine, (state) => state.heard.length === 2)
      return engine.current()
    }))
    expect(state.heard).toEqual(["a", "end"])
  })

  test("it does not start again while its key stays", async () => {
    const starts: Array<number> = []
    await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* make(deaths, starts)
      const done = yield* Deferred.make<void>()
      engine.dispatch({ _tag: "Listened", listening: true })
      yield* until(engine, (state) => state.heard.length === 2)
      engine.dispatch({ _tag: "Bumped" })
      engine.dispatch({ _tag: "Bumped" })
      engine.dispatch({ _tag: "Bumped", done })
      yield* Deferred.await(done)
    }))
    expect(starts).toEqual([1])
  })

  test("it starts again when its key goes away and comes back", async () => {
    const starts: Array<number> = []
    const state = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* make(deaths, starts)
      engine.dispatch({ _tag: "Listened", listening: true })
      yield* until(engine, (state) => state.heard.length === 2)
      engine.dispatch({ _tag: "Listened", listening: false })
      engine.dispatch({ _tag: "Listened", listening: true })
      yield* until(engine, (state) => state.heard.length === 4)
      return engine.current()
    }))
    expect(starts).toEqual([1, 2])
    expect(state.heard).toEqual(["a", "end", "a", "end"])
  })
})

describe("the fiber of effects", () => {
  type Gated = Readonly<{ gated: boolean; works: number }>

  // The gate's key goes with `Open`: its release holds the fiber of effects in the job of `Open`, until the test
  // opens it. Each `Work` starts a command of its own, which notes itself.
  const gated = (deaths: Deaths, log: ReturnType<typeof journal>, release: Effect.Effect<void>) =>
    Engine.make<Gated, "Open" | "Work", number, never, string>({
      deaths,
      init: Core.init({ state: { gated: true, works: 0 } }),
      runCommand: (n) => Effect.as(Effect.sync(() => log.push(`command ${n}`)), Opt.none()),
      update: (message) => (state) =>
        message === "Open"
          ? { state: { ...state, gated: false } }
          : { state: { ...state, works: state.works + 1 }, commands: [state.works + 1] },
      subscriptions: ({ gated }) => gated ? ["gate"] : [],
      listen: () => gate<"Open" | "Work">(release)
    })

  // The jobs applied while a release holds the fiber of effects wait behind it, and are done in the order of their
  // states. Nothing a correct run does could be awaited in place of the sleep: what would tell that a later job has
  // not started while the release holds is what does not happen.
  test("takes the jobs one at a time, in the order of the states: none starts while the job before is held", async () => {
    const lines = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log = journal()
      const opened = yield* Deferred.make<void>()
      const engine = yield* gated(
        deaths,
        log,
        Effect.sync(() => log.push("releasing")).pipe(
          Effect.andThen(Deferred.await(opened)),
          Effect.andThen(Effect.sync(() => log.push("released")))
        )
      )
      engine.dispatch("Open")
      yield* log.reached("releasing")
      engine.dispatch("Work")
      engine.dispatch("Work")
      // A window of absence, once the release has begun and both jobs are queued.
      yield* Effect.sleep("20 millis")
      yield* Deferred.succeed(opened, undefined)
      yield* log.reached("command 2")
      return [...log.lines]
    }))
    expect(lines).toEqual(["releasing", "released", "command 1", "command 2"])
  })

  test("queues the jobs of every state, however many wait: a thousand applied while a release holds it, then done in order", async () => {
    const many = 1000
    const outcome = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log = journal()
      const opened = yield* Deferred.make<void>()
      const engine = yield* gated(
        deaths,
        log,
        Effect.sync(() => log.push("releasing")).pipe(Effect.andThen(Deferred.await(opened)))
      )
      engine.dispatch("Open")
      yield* log.reached("releasing")
      for (let n = 0; n < many; n++) engine.dispatch("Work")
      const applied = engine.current().works
      yield* Deferred.succeed(opened, undefined)
      yield* log.reached(`command ${many}`)
      return { applied, lines: [...log.lines] }
    }))
    expect(outcome).toEqual({
      applied: many,
      lines: ["releasing", ...Array.from({ length: many }, (_, n) => `command ${n + 1}`)]
    })
  })
})

describe("drop by start, against the keys of the current state", () => {
  type Watch = Readonly<{ gated: boolean; ticking: boolean; ticks: number }>
  type WatchMessage = "Hold" | "Tick" | "Stop" | "Start"

  // `gate` holds the fiber of effects in the job that stops it; `ticks` sends a tick as soon as it starts.
  const watching = (
    deaths: Deaths,
    held: Subscription<WatchMessage>,
    starts: Array<number>,
    ticked: Deferred.Deferred<void>
  ) =>
    Engine.make<Watch, WatchMessage, never, never, "gate" | "ticks">({
      deaths,
      init: Core.init({ state: { gated: true, ticking: false, ticks: 0 } }),
      runCommand: absurd,
      update: (message) => (state) =>
        message === "Tick"
          ? { state: { ...state, ticks: state.ticks + 1 } }
          : message === "Hold"
          ? { state: { ...state, gated: false } }
          : { state: { ...state, ticking: message === "Start" } },
      subscriptions: (state) =>
        Array.from([
          ...(state.gated ? ["gate" as const] : []),
          ...(state.ticking ? ["ticks" as const] : [])
        ]),
      listen: (key) =>
        key === "gate" ? held : Channel.suspend(() => {
          starts.push(starts.length + 1)
          return Channel.succeed<WatchMessage>("Tick").pipe(
            Channel.concatWith(() =>
              Channel.fromEffectDrain(
                Effect.sync(() => {
                  if (starts.length === 2) Deferred.doneUnsafe(ticked, Exit.void)
                })
              )
            ),
            Channel.concatWith(() => Channel.never)
          )
        })
    })

  test("a start whose key went away before the fiber of effects started it sends nothing that reaches update", async () => {
    const outcome = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const opened = yield* Deferred.make<void>()
      const holding = yield* Deferred.make<void>()
      const ticked = yield* Deferred.make<void>()
      const starts: Array<number> = []
      const engine = yield* watching(
        deaths,
        gate(Deferred.succeed(holding, undefined).pipe(Effect.andThen(Deferred.await(opened)))),
        starts,
        ticked
      )
      engine.dispatch("Hold")
      yield* Deferred.await(holding)
      // Both applied while the fiber of effects is held: the start of `ticks` is queued, and gone, before it runs.
      engine.dispatch("Start")
      engine.dispatch("Stop")
      yield* Deferred.succeed(opened, undefined)
      // The second start has sent its tick: the witness that the first one has run, and sent its own.
      engine.dispatch("Start")
      yield* Deferred.await(ticked)
      return { starts, ticks: engine.current().ticks }
    }))
    expect(outcome).toEqual({ starts: [1, 2], ticks: 1 })
  })
})

describe("commands and scopes", () => {
  test("a command's scope closes once it has ended, and before its answer is applied", async () => {
    const log = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log: Array<string> = []
      const answered = yield* Deferred.make<void>()
      const engine = yield* Engine.make<{ done: boolean }, "Run" | "Done", "Work", Scope.Scope, never>({
        deaths,
        init: Core.init({ state: { done: false } }),
        runCommand: () =>
          Effect.acquireRelease(Effect.sync(() => log.push("acquire")), () => Effect.sync(() => log.push("release")))
            .pipe(
              Effect.andThen(Effect.yieldNow),
              Effect.andThen(Effect.sync(() => log.push("work"))),
              Effect.as(Opt.some("Done" as const))
            ),
        update: (message) => () =>
          message === "Run" ? { state: { done: false }, commands: ["Work"] } : { state: { done: true } },
        subscriptions: () => [],
        listen: absurd,
        onApplied: ({ message }) => {
          log.push(`applied ${message}`)
          if (message === "Done") Deferred.doneUnsafe(answered, Exit.void)
          return undefined
        }
      })
      engine.dispatch("Run")
      yield* Deferred.await(answered)
      return log
    }))
    expect(log).toEqual(["applied Run", "acquire", "work", "release", "applied Done"])
  })

  // `Run` and `Fork` start a command that answers `Done`, `Hold` one that never ends; `Listen` starts the
  // subscription a test gives, `Stop` stops it. The journal says what happens, in order.
  type Signal = "Run" | "Fork" | "Hold" | "Listen" | "Stop" | "Done"

  type Track = Readonly<{
    note: (line: string) => Effect.Effect<void>
    resource: (name: string) => Effect.Effect<void, never, Scope.Scope>
  }>

  const tracked = Effect.fnUntraced(function*(
    deaths: Deaths,
    subscription: (track: Track) => Subscription<Signal, Scope.Scope> = () => Channel.never
  ) {
    const log = journal()
    const note = (line: string) => Effect.sync(() => log.push(line))
    const resource = (name: string) => Effect.acquireRelease(note(`acquire ${name}`), () => note(`release ${name}`))
    const held = yield* Deferred.make<void>()
    const runCommand = (command: Signal): Execution<Signal, Scope.Scope> => {
      switch (command) {
        case "Run":
          return resource("command").pipe(Effect.as(Opt.some<Signal>("Done")))
        case "Fork":
          return Effect.gen(function*() {
            const started = yield* Deferred.make<void>()
            yield* Effect.forkScoped(
              Deferred.succeed(started, undefined).pipe(
                Effect.andThen(Effect.never),
                Effect.onInterrupt(() => note("forked fiber interrupted"))
              )
            )
            yield* Deferred.await(started)
            return Opt.some<Signal>("Done")
          })
        default:
          return resource("held command").pipe(
            Effect.andThen(Deferred.succeed(held, undefined)),
            Effect.andThen(Effect.never),
            Effect.onInterrupt(() => note("held command interrupted"))
          )
      }
    }
    const engine = yield* Engine.make<boolean, Signal, Signal, Scope.Scope, string>({
      deaths,
      init: Core.init({ state: false }),
      update: (signal) => (listening) =>
        signal === "Listen"
          ? { state: true }
          : signal === "Stop"
          ? { state: false }
          : signal === "Done"
          ? { state: listening }
          : { state: listening, commands: [signal] },
      runCommand,
      subscriptions: (listening) => listening ? ["subscription"] : [],
      listen: () => subscription({ note, resource }),
      onApplied: ({ message }) => {
        log.push(`applied ${message}`)
        return undefined
      }
    })
    return { log, send: engine.dispatch, held }
  })

  test("a fiber that a command forks in its scope is interrupted when the command ends", async () => {
    const lines = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const { log, send } = yield* tracked(deaths)
      send("Fork")
      yield* log.reached("applied Done")
      return [...log.lines]
    }))
    expect(lines).toEqual(["applied Fork", "forked fiber interrupted", "applied Done"])
  })

  const fromEffect = ({ resource }: Track): Subscription<Signal, Scope.Scope> =>
    Channel.fromEffectDrain(resource("subscription")).pipe(Channel.concatWith(() => Channel.never))

  const fromStream = ({ resource }: Track): Subscription<Signal, Scope.Scope> =>
    Stream.fromEffect(resource("subscription")).pipe(
      Stream.drain,
      Stream.concat(Stream.never),
      Stream.toChannel,
      Channel.map((): Signal => "Done"),
      Channel.concatWith(() => Channel.never)
    )

  for (const [name, subscription] of [["Channel.fromEffect", fromEffect], ["Stream.fromEffect", fromStream]] as const) {
    test(`what a subscription acquires (${name}) is released when its key goes away`, async () => {
      const lines = await run(Effect.fnUntraced(function*(deaths: Deaths) {
        const { log, send } = yield* tracked(deaths, subscription)
        send("Listen")
        yield* log.reached("acquire subscription")
        send("Stop")
        yield* log.reached("release subscription")
        return [...log.lines]
      }))
      expect(lines).toEqual(["applied Listen", "acquire subscription", "applied Stop", "release subscription"])
    })
  }

  test("what a subscription acquires is released when it ends, though its key stays", async () => {
    const ending = ({ resource }: Track): Subscription<Signal, Scope.Scope> =>
      Channel.fromEffectDone(resource("subscription").pipe(Effect.as<Signal>("Done")))
    const lines = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const { log, send } = yield* tracked(deaths, ending)
      send("Listen")
      yield* log.reached("applied Done")
      yield* log.reached("release subscription")
      return [...log.lines]
    }))
    expect([...lines].sort()).toEqual([
      "acquire subscription",
      "applied Done",
      "applied Listen",
      "release subscription"
    ])
    expect(lines.indexOf("acquire subscription")).toBeLessThan(lines.indexOf("release subscription"))
  })

  // Holds what it acquires in an effect that never ends, and notes its interruption.
  const holding = ({ note, resource }: Track): Subscription<Signal, Scope.Scope> =>
    Channel.fromEffectDrain(
      resource("subscription").pipe(
        Effect.andThen(Effect.never),
        Effect.onInterrupt(() => note("subscription interrupted"))
      )
    ).pipe(
      Channel.concatWith(() => Channel.never)
    )

  test("a subscription whose key goes away is interrupted, then releases what it holds", async () => {
    const lines = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const { log, send } = yield* tracked(deaths, holding)
      send("Listen")
      yield* log.reached("acquire subscription")
      send("Stop")
      yield* log.reached("release subscription")
      return [...log.lines]
    }))
    expect(lines).toEqual([
      "applied Listen",
      "acquire subscription",
      "applied Stop",
      "subscription interrupted",
      "release subscription"
    ])
  })

  test("when the run ends, what still runs is interrupted before its resources are released", async () => {
    const lines = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log = yield* Effect.scoped(Effect.gen(function*() {
        const { log, send, held } = yield* tracked(deaths, holding)
        send("Hold")
        send("Listen")
        yield* Deferred.await(held)
        yield* log.reached("acquire subscription")
        return log
      }))
      return [...log.lines]
    }))
    expect(lines.indexOf("held command interrupted")).toBeGreaterThan(lines.indexOf("acquire held command"))
    expect(lines.indexOf("release held command")).toBeGreaterThan(lines.indexOf("held command interrupted"))
    expect(lines.indexOf("subscription interrupted")).toBeGreaterThan(lines.indexOf("acquire subscription"))
    expect(lines.indexOf("release subscription")).toBeGreaterThan(lines.indexOf("subscription interrupted"))
  })
})

describe("defects in the thunk", () => {
  type Sent = "Boom" | "Fine" | "Work" | "Listen"

  const exploding = (
    where: "update" | "onApplied" | "onIgnored" | "subscriptions",
    calls: Array<string>,
    deaths: Deaths
  ) =>
    Engine.make<{ n: number; listening: boolean }, Sent, Execution<Sent, never>, never, string>({
      deaths,
      init: Core.init({ state: { n: 0, listening: false } }),
      runCommand: identity,
      update: (message) => (state) => {
        calls.push(`update ${message}`)
        if (message === "Boom" && where === "update") throw "update threw"
        if (message === "Boom" && where === "onIgnored") return reject
        if (message === "Work") return { state, commands: [Effect.succeedSome<Sent>("Boom")] }
        if (message === "Listen") return { state: { ...state, listening: true } }
        return { state: { ...state, n: state.n + 1 } }
      },
      subscriptions: ({ listening, n }) => {
        if (where === "subscriptions" && n > 0) throw "subscriptions threw"
        return listening ? ["boom"] : []
      },
      listen: () => Channel.succeed<Sent>("Boom").pipe(Channel.concatWith(() => Channel.never)),
      onApplied: ({ message }) => {
        if (message === "Boom" && where === "onApplied") throw "onApplied threw"
        return undefined
      },
      onIgnored: () => {
        if (where === "onIgnored") throw "onIgnored threw"
        return undefined
      }
    })

  // The step stops at the defect: a state that `onApplied` did not hear, or whose keys `subscriptions` died of, is never
  // current, and no listener is told of it.
  for (const where of ["update", "onApplied", "onIgnored", "subscriptions"] as const) {
    test(`a defect of ${where} in a dispatch is recorded in ${where}, never thrown to the caller, leaves the state as it was, and no update follows`, async () => {
      const outcome = await Effect.runPromise(Effect.gen(function*() {
        const calls: Array<string> = []
        const exit = yield* ended(Effect.fnUntraced(function*(deaths: Deaths) {
          const engine = yield* exploding(where, calls, deaths)
          engine.subscribe(() => void calls.push("told"))
          const thrown = throws(() => engine.dispatch("Boom"))
          engine.dispatch("Fine")
          calls.push(`thrown ${thrown}`, `n ${engine.current().n}`)
          yield* engine.died
        }))
        return { calls, sites: sites(exit) }
      }))
      expect(outcome.calls).toEqual(["update Boom", "thrown false", "n 0"])
      expect(outcome.sites).toEqual([`${where}: ${where} threw`])
    })
  }

  test("a defect of update in a command's answer is in update, with the message, never in the command", async () => {
    const exit = await Effect.runPromise(ended(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* exploding("update", [], deaths)
      engine.dispatch("Work")
      yield* engine.died
    })))
    expect(sites(exit)).toEqual(["update: update threw"])
    const [reason] = Exit.isFailure(exit) ? exit.cause.reasons : []
    expect(
      reason !== undefined && Cause.isDieReason(reason) && reason.defect instanceof ProgramDefect
        ? reason.defect.on
        : undefined
    ).toBe("Boom")
  })

  test("a defect of update in a subscription's message is in update, never in the subscription", async () => {
    const exit = await Effect.runPromise(ended(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* exploding("update", [], deaths)
      engine.dispatch("Listen")
      yield* engine.died
    })))
    expect(sites(exit)).toEqual(["update: update threw"])
  })

  test("a listener that throws on a command's answer dies in render, and the command ends as it should", async () => {
    const exit = await Effect.runPromise(ended(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* Engine.make<{ n: number }, "Work" | "Done", Execution<"Done", never>, never, never>({
        deaths,
        init: Core.init({ state: { n: 0 } }),
        runCommand: identity,
        update: (message) => (state) =>
          message === "Work"
            ? { state, commands: [Effect.succeedSome("Done" as const)] }
            : { state: { n: state.n + 1 } },
        subscriptions: () => [],
        listen: absurd
      })
      engine.subscribe(() => {
        throw "listener threw"
      })
      engine.dispatch("Work")
      yield* engine.died
    })))
    expect(sites(exit)).toEqual(["render: listener threw"])
  })

  test("defects are recorded in the order they happened, and a listener that throws leaves the others told", async () => {
    const exit = await Effect.runPromise(ended(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* Engine.make<{ n: number }, "Up", never, never, never>({
        deaths,
        init: Core.init({ state: { n: 0 } }),
        runCommand: absurd,
        update: () => (state) => ({ state: { n: state.n + 1 } }),
        subscriptions: () => [],
        listen: absurd
      })
      engine.subscribe(() => {
        throw "first listener"
      })
      engine.subscribe(() => {
        throw "second listener"
      })
      engine.dispatch("Up")
      engine.dispatch("Up")
      yield* engine.died
    })))
    expect(sites(exit)).toEqual(["render: first listener", "render: second listener"])
  })

  // A fiber that waits on `died` is woken on the stack of whoever completes it: inside the step, were it completed as
  // the defect is recorded.
  test("died wakes no fiber inside a step: a defect a listener throws completes it once every listener is told", async () => {
    const log = await Effect.runPromise(Effect.gen(function*() {
      const log: Array<string> = []
      yield* ended(Effect.fnUntraced(function*(deaths: Deaths) {
        const engine = yield* Engine.make<{ n: number }, "Up", never, never, never>({
          deaths,
          init: Core.init({ state: { n: 0 } }),
          runCommand: absurd,
          update: () => (state) => ({ state: { n: state.n + 1 } }),
          subscriptions: () => [],
          listen: absurd
        })
        engine.subscribe(() => {
          throw "first listener"
        })
        engine.subscribe(() => void log.push("second listener told"))
        const woken = yield* Effect.forkChild(Effect.andThen(engine.died, Effect.sync(() => log.push("woken"))), {
          startImmediately: true
        })
        engine.dispatch("Up")
        yield* Fiber.join(woken)
      }))
      return log
    }))
    expect(log).toEqual(["second listener told", "woken"])
  })

  // What the subscription asks for after `Late` comes once the call that sent `Late` has returned.
  test("from the first defect on, no update is called, on a subscription's message either", async () => {
    const calls = await Effect.runPromise(Effect.gen(function*() {
      const calls: Array<string> = []
      yield* Effect.exit(Effect.scoped(Effect.gen(function*() {
        const go = yield* Deferred.make<void>()
        const asked = yield* Deferred.make<void>()
        const engine = yield* Engine.make<{ listening: boolean }, "Listen" | "Boom" | "Late", never, never, string>({
          deaths: makeDeaths(() => true),
          init: Core.init({ state: { listening: false } }),
          runCommand: absurd,
          update: (message) => (state) => {
            calls.push(message)
            if (message === "Boom") throw "boom"
            return message === "Listen" ? { state: { listening: true } } : { state }
          },
          subscriptions: ({ listening }) => listening ? ["late"] : [],
          listen: () =>
            Channel.fromEffect(Effect.as(Deferred.await(go), "Late" as const)).pipe(
              Channel.concatWith(() => Channel.fromEffectDrain(Deferred.succeed(asked, undefined))),
              Channel.concatWith(() => Channel.never)
            )
        })
        engine.dispatch("Listen")
        engine.dispatch("Boom")
        yield* Deferred.succeed(go, undefined)
        yield* Deferred.await(asked)
      })))
      return calls
    }))
    expect(calls).toEqual(["Listen", "Boom"])
  })

  test("a step applied before the first defect goes on whole: its commands still start", async () => {
    const started = await Effect.runPromise(ended(Effect.fnUntraced(function*(deaths: Deaths) {
      const opened = yield* Deferred.make<void>()
      const holding = yield* Deferred.make<void>()
      const ran = yield* Deferred.make<void>()
      const engine = yield* Engine.make<
        Readonly<{ gated: boolean }>,
        "Open" | "Work" | "Boom",
        Execution<never, never>,
        never,
        string
      >({
        deaths,
        init: Core.init({ state: { gated: true } }),
        runCommand: identity,
        update: (message) => (state) => {
          if (message === "Boom") throw "boom"
          return message === "Open"
            ? { state: { gated: false } }
            : { state, commands: [Effect.as(Deferred.succeed(ran, undefined), Opt.none())] }
        },
        subscriptions: ({ gated }) => gated ? ["gate"] : [],
        listen: () =>
          gate<"Open" | "Work" | "Boom">(
            Deferred.succeed(holding, undefined).pipe(Effect.andThen(Deferred.await(opened)))
          )
      })
      engine.dispatch("Open")
      yield* Deferred.await(holding)
      engine.dispatch("Work")
      engine.dispatch("Boom")
      yield* engine.died
      yield* Deferred.succeed(opened, undefined)
      yield* Deferred.await(ran)
    })))
    expect(Exit.isFailure(started)).toBe(true)
    expect(sites(started)).toEqual(["update: boom"])
  })
})

describe("after the first defect", () => {
  // A subscription that a fiber of the program interrupts dies then, as one that interrupts itself does: its death is
  // recorded before its scope releases what it holds, so a message sent during that release is not applied.
  test("no update is called on a message sent as a subscription the program interrupted releases", async () => {
    const calls = { n: 0 }
    await Effect.runPromiseExit(
      Effect.gen(function*() {
        const releasing = yield* Deferred.make<void>()
        const go = yield* Deferred.make<void>()
        const interrupted = Channel.unwrap(Effect.gen(function*() {
          const self = yield* Effect.fiber
          yield* Effect.addFinalizer(() =>
            Deferred.succeed(releasing, undefined).pipe(Effect.andThen(Deferred.await(go)))
          )
          yield* Effect.forkDetach(Fiber.interrupt(self))
          return Channel.never
        }))
        const engine = yield* Engine.make<{ n: number }, "Hit", never, never, string>({
          deaths: makeDeaths(() => true),
          init: Core.init({ state: { n: 0 } }),
          runCommand: absurd,
          update: (message) => (state) => {
            if (message === "Hit") calls.n += 1
            return { state: { n: state.n + 1 } }
          },
          subscriptions: () => ["interrupted"],
          listen: () => interrupted
        })
        yield* Deferred.await(releasing)
        engine.dispatch("Hit")
        yield* Deferred.succeed(go, undefined)
        yield* engine.died
      }).pipe(Effect.scoped)
    )
    expect(calls.n).toBe(0)
  })
})

describe("the sites of the fibers of effects", () => {
  test("a defect of subscriptions on the first state dies in subscriptions, as the engine is made", async () => {
    const exit = await Effect.runPromise(ended((deaths) =>
      Engine.make<{ n: number }, "Up", never, never, never>({
        deaths,
        init: Core.init({ state: { n: 0 } }),
        runCommand: absurd,
        update: () => (state) => ({ state }),
        subscriptions: () => {
          throw "subscriptions threw"
        },
        listen: absurd
      })
    ))
    expect(sites(exit)).toEqual(["subscriptions: subscriptions threw"])
  })

  test("a defect of a command dies in the command, and one of a subscription in the subscription, with its key", async () => {
    const exit = await Effect.runPromise(ended(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* Engine.make<{ n: number }, "Work", "Boom", never, never>({
        deaths,
        init: Core.init({ state: { n: 0 } }),
        runCommand: () => Effect.die("command threw"),
        update: () => (state) => ({ state, commands: ["Boom"] }),
        subscriptions: () => [],
        listen: absurd
      })
      engine.dispatch("Work")
      yield* engine.died
    })))
    expect(sites(exit)).toEqual(["command: command threw"])
    const subscribed = await Effect.runPromise(ended(Effect.fnUntraced(function*(deaths: Deaths) {
      const engine = yield* Engine.make<{ on: boolean }, "On", never, never, string>({
        deaths,
        init: Core.init({ state: { on: false } }),
        runCommand: absurd,
        update: () => () => ({ state: { on: true } }),
        subscriptions: ({ on }) => on ? ["k"] : [],
        listen: () => Channel.fromEffectDone(Effect.die("subscription threw"))
      })
      engine.dispatch("On")
      yield* engine.died
    })))
    expect(sites(subscribed)).toEqual(["subscription: subscription threw"])
    const [reason] = Exit.isFailure(subscribed) ? subscribed.cause.reasons : []
    expect(
      reason !== undefined && Cause.isDieReason(reason) && reason.defect instanceof ProgramDefect
        ? reason.defect.key
        : undefined
    ).toBe("k")
  })
})

describe("the end of the engine", () => {
  test("once the end has stopped the engine, nothing sent is applied", async () => {
    const outcome = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const heard: Array<string> = []
      let dispatch: (message: "Up") => void = () => undefined
      yield* Effect.scoped(Effect.gen(function*() {
        const engine = yield* Engine.make<{ n: number }, "Up", never, never, never>({
          deaths,
          init: Core.init({ state: { n: 0 } }),
          runCommand: absurd,
          update: () => (state) => ({ state: { n: state.n + 1 } }),
          subscriptions: () => [],
          listen: absurd,
          onApplied: () => void heard.push("applied")
        })
        dispatch = engine.dispatch
        engine.dispatch("Up")
      }))
      dispatch("Up")
      return heard
    }))
    expect(outcome).toEqual(["applied"])
  })

  // As a renderer that nothing stops sends for as long as its page lasts.
  test("a message sent once the engine applies nothing is let go of", async () => {
    const deaths = makeDeaths(() => true)
    const store = Engine.store<{ n: number }, { readonly _tag: "Up" }, never, never>({
      deaths,
      init: Core.init({ state: { n: 0 } }),
      update: () => ({ n }) => ({ state: { n: n + 1 } }),
      subscriptions: () => []
    })
    deaths.record(Cause.die("a defect"))
    const sent: Array<WeakRef<object>> = []
    const send = () => {
      const message = { _tag: "Up" } as const
      sent.push(new WeakRef(message))
      store.dispatch(message)
    }
    for (let count = 0; count < 1_000; count++) send()
    const left = () => sent.filter((ref) => ref.deref() !== undefined).length
    // A collector that scans the stack conservatively may leave a few.
    for (let collection = 0; collection < 10 && left() > 10; collection++) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      collectGarbage()
    }
    expect(store.current()).toEqual({ n: 0 })
    expect(left()).toBeLessThanOrEqual(10)
  })

  // The fiber of effects waits, in the job of the first `Next`, for the release of the gate whose key it takes away,
  // before it starts that job's command; were the end to leave it running, it would start the commands of both jobs once
  // the release ends.
  test("the end stops the fiber of effects held by a release, which starts nothing after, nor any job it had not taken", async () => {
    const log = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log: Array<string> = []
      const holding = yield* Deferred.make<void>()
      const go = yield* Deferred.make<void>()
      const scope = yield* Scope.make()
      const engine = yield* Engine.make<Readonly<{ step: number }>, "Next", Execution<never, never>, never, string>({
        deaths,
        init: Core.init({ state: { step: 0 } }),
        runCommand: identity,
        update: () => (state) => ({
          state: { step: state.step + 1 },
          commands: [Effect.as(Effect.sync(() => log.push(`command of ${state.step + 1}`)), Opt.none())]
        }),
        subscriptions: ({ step }) => step === 0 ? ["gate"] : [],
        listen: () => gate<"Next">(Deferred.succeed(holding, undefined).pipe(Effect.andThen(Deferred.await(go))))
      }).pipe(Scope.provide(scope))
      engine.dispatch("Next")
      yield* Deferred.await(holding)
      engine.dispatch("Next")
      // Begun at once: a late machine would end the sleep below before a fork that waits for its turn.
      const closing = yield* Effect.forkChild(Scope.close(scope, Exit.void), { startImmediately: true })
      // A window of absence, once the end has begun: long enough for the fiber of effects to go on, were it still
      // running, and nothing happens meanwhile that could be awaited instead.
      yield* Effect.sleep("20 millis")
      yield* Deferred.succeed(go, undefined)
      yield* Fiber.join(closing)
      return log
    }))
    expect(log).toEqual([])
  })

  // The command's release waits for the subscription to be interrupted: interrupted one after the other, it would wait
  // in vain, until its patience runs out.
  test("the end of the engine interrupts its commands and its subscriptions at once", async () => {
    const log = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log: Array<string> = []
      const holding = yield* Deferred.make<void>()
      const listening = yield* Deferred.make<void>()
      const interrupted = yield* Deferred.make<void>()
      const scope = yield* Scope.make()
      yield* Engine.make<number, "Go", "Hold", Scope.Scope, string>({
        deaths,
        init: Core.init({ state: 0, commands: ["Hold"] }),
        update: () => (n) => ({ state: n + 1 }),
        runCommand: () =>
          Effect.acquireRelease(Effect.void, () =>
            Deferred.await(interrupted).pipe(
              Effect.timeoutOption("1 second"),
              Effect.flatMap((waited) =>
                Effect.sync(() =>
                  log.push(Opt.isSome(waited) ? "released once the subscription was interrupted" : "released alone")
                )
              )
            )).pipe(Effect.andThen(Deferred.succeed(holding, undefined)), Effect.andThen(Effect.never)),
        subscriptions: () => ["subscription"],
        listen: () =>
          Channel.fromEffectDrain(
            Deferred.succeed(listening, undefined).pipe(
              Effect.andThen(Effect.never),
              Effect.onInterrupt(() => Deferred.succeed(interrupted, undefined))
            )
          ).pipe(Channel.concatWith(() => Channel.never))
      }).pipe(Scope.provide(scope))
      yield* Deferred.await(holding)
      yield* Deferred.await(listening)
      yield* Scope.close(scope, Exit.void)
      return log
    }))
    expect(log).toEqual(["released once the subscription was interrupted"])
  })

  test("what a command dies of as the end of the engine interrupts it is what the engine ends with", async () => {
    const exit = await Effect.runPromise(ended(Effect.fnUntraced(function*(deaths: Deaths) {
      const holding = yield* Deferred.make<void>()
      yield* Engine.make<number, "Go", "Hold", never, never>({
        deaths,
        init: Core.init({ state: 0, commands: ["Hold"] }),
        update: () => (n) => ({ state: n + 1 }),
        runCommand: () =>
          Deferred.succeed(holding, undefined).pipe(
            Effect.andThen(Effect.never),
            Effect.onInterrupt(() => Effect.die("boom"))
          ),
        subscriptions: () => [],
        listen: absurd
      })
      yield* Deferred.await(holding)
    })))
    expect(sites(exit)).toEqual(["command: boom"])
  })

  // `FiberSet.run` starts the command's fiber at once, on the stack of the fiber of effects, so `runCommand` is called
  // before the fiber is in the set. Called, it begins the end of the engine, which interrupts the fiber of effects
  // there: had `FiberSet.run` a step between the fork and the add for that interruption to fall into, the end would not
  // find the command, and would leave it running.
  test("a command whose runCommand begins the end of the engine as it is called is interrupted by that end", async () => {
    const log = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log: Array<string> = []
      const scope = yield* Scope.make()
      const fork = Effect.runForkWith(yield* Effect.context<never>())
      // The end of the engine, begun where the test cannot fork it: joined, it has stopped what it found.
      const closing = yield* Deferred.make<Fiber.Fiber<void>>()
      const engine = yield* Engine.make<number, "Go", "Hold", never, never>({
        deaths,
        init: Core.init({ state: 0 }),
        update: () => (n) => ({ state: n + 1, commands: ["Hold"] }),
        runCommand: () => {
          Deferred.doneUnsafe(closing, Effect.succeed(fork(Scope.close(scope, Exit.void))))
          return Effect.never.pipe(Effect.onInterrupt(() => Effect.sync(() => log.push("command interrupted"))))
        },
        subscriptions: () => [],
        listen: absurd
      }).pipe(Scope.provide(scope))
      engine.dispatch("Go")
      yield* Fiber.join(yield* Deferred.await(closing))
      return log
    }))
    expect(log).toEqual(["command interrupted"])
  })

  // The same of `FiberMap.run`, which forks a subscription at once: its channel, made as it is first pulled, begins
  // the end before the fiber is in the map.
  test("a subscription that begins the end of the engine as it starts is interrupted by that end", async () => {
    const log = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log: Array<string> = []
      const scope = yield* Scope.make()
      const fork = Effect.runForkWith(yield* Effect.context<never>())
      // The end of the engine, begun where the test cannot fork it: joined, it has stopped what it found.
      const closing = yield* Deferred.make<Fiber.Fiber<void>>()
      const engine = yield* Engine.make<number, "Go", never, never, string>({
        deaths,
        init: Core.init({ state: 0 }),
        update: () => (n) => ({ state: n + 1 }),
        runCommand: absurd,
        subscriptions: (n) => n === 1 ? ["k"] : [],
        listen: () =>
          Channel.unwrap(Effect.sync(() => {
            Deferred.doneUnsafe(closing, Effect.succeed(fork(Scope.close(scope, Exit.void))))
            return Channel.fromEffectDrain(
              Effect.never.pipe(Effect.onInterrupt(() => Effect.sync(() => log.push("subscription interrupted"))))
            ).pipe(Channel.concatWith(() => Channel.never))
          }))
      }).pipe(Scope.provide(scope))
      engine.dispatch("Go")
      yield* Fiber.join(yield* Deferred.await(closing))
      return log
    }))
    expect(log).toEqual(["subscription interrupted"])
  })
})

describe("what a testing tool, and drive, are given", () => {
  type Seen = Readonly<{ keys: ReadonlyArray<string>; works: number }>
  type Order =
    | Readonly<{ _tag: "Listen"; keys: ReadonlyArray<string>; command?: number }>
    | Readonly<{ _tag: "Work" }>
    | Readonly<{ _tag: "Same" }>
    | Readonly<{ _tag: "Refuse" }>
    | Readonly<{ _tag: "Heard"; from: string }>

  // `Listen` sets the keys, with a command when it names one; `Work` counts, with a command of its count; `Same` and
  // `Heard` keep the very same state, and `Refuse` is rejected.
  const update = (order: Order) => (state: Seen) =>
    order._tag === "Listen"
      ? { state: { ...state, keys: order.keys }, commands: order.command === undefined ? [] : [order.command] }
      : order._tag === "Work"
      ? { state: { ...state, works: state.works + 1 }, commands: [state.works + 1] }
      : order._tag === "Refuse"
      ? reject
      : { state }

  const keysOf = (active: Engine.Engine<Seen, Order, never, string>["active"]) =>
    Array.from(active().keys, ([key, generation]) => `${key}:${generation}`).sort().join(",")

  // A listener sends `Work` on the first notice it hears, during the step of the first `Listen`.
  test("send returns what its message came to, its state current unless a listener sent another, and nothing for one sent during a step", async () => {
    const told = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const told: Array<string> = []
      const engine = yield* Engine.make<Seen, Order, number, never, string>({
        deaths,
        init: Core.init({ state: { keys: ["a"], works: 0 } }),
        runCommand: () => Effect.succeedNone,
        update,
        subscriptions: ({ keys }) => keys,
        listen: () => Channel.never
      })
      const say = (sent: ReturnType<typeof engine.send>) =>
        told.push(
          Opt.match(sent, {
            onNone: () => "nothing",
            onSome: (arrived) =>
              arrived._tag === "Applied"
                ? `applied ${arrived.commands.join(",")}, current: ${arrived.next === engine.current()}, active ${
                  keysOf(engine.active)
                }`
                : arrived._tag
          })
        )
      let heard = false
      engine.subscribe(() => {
        if (heard) return
        heard = true
        say(engine.send({ _tag: "Work" }, Core.fromDispatch))
      })
      say(engine.send({ _tag: "Listen", keys: ["a", "b"], command: 7 }, Core.fromDispatch))
      say(engine.send({ _tag: "Same" }, Core.fromDispatch))
      say(engine.send({ _tag: "Refuse" }, Core.fromDispatch))
      say(engine.send({ _tag: "Listen", keys: ["b"] }, Core.fromDispatch))
      say(engine.send({ _tag: "Work" }, { _tag: "Subscription", key: "a", generation: 1 }))
      return told
    }))
    expect(told).toEqual([
      "nothing",
      "applied 7, current: false, active a:1,b:2",
      "applied , current: true, active a:1,b:2",
      "Ignored",
      "applied , current: true, active b:2",
      "Dropped"
    ])
  })

  // `onApplied` throws on `Work`, `onIgnored` on `Refuse`, and `subscriptions` on a state that has worked, which each
  // engine is sent first; or the engine has ended, with no defect, its scope closed.
  test("send returns nothing for a message whose step a defect stopped, and applies nothing once the engine has died or ended", async () => {
    const outcome = await Effect.runPromise(
      Effect.forEach(["onApplied", "onIgnored", "subscriptions", "end"] as const, (where) =>
        Effect.gen(function*() {
          const told: Array<string> = []
          let updates = 0
          const say = (sent: Opt.Option<Core.Arrived<Seen, number, unknown>>) =>
            void told.push(Opt.match(sent, { onNone: () => "nothing", onSome: ({ _tag }) => _tag }))
          let made: Engine.Engine<Seen, Order, never, string, number> | undefined
          const exit = yield* ended(Effect.fnUntraced(function*(deaths: Deaths) {
            const engine = yield* Engine.make<Seen, Order, number, never, string>({
              deaths,
              init: Core.init({ state: { keys: [], works: 0 } }),
              runCommand: () => Effect.succeedNone,
              update: (order) => (state) => {
                updates += 1
                return update(order)(state)
              },
              subscriptions: ({ keys, works }) => {
                if (where === "subscriptions" && works > 0) throw "subscriptions threw"
                return keys
              },
              listen: () => Channel.never,
              onApplied: ({ message }) => {
                if (message._tag === "Work" && where === "onApplied") throw "onApplied threw"
                return undefined
              },
              onIgnored: () => {
                throw "onIgnored threw"
              }
            })
            made = engine
            if (where === "end") return
            say(engine.send(where === "onIgnored" ? { _tag: "Refuse" } : { _tag: "Work" }, Core.fromDispatch))
            const before = updates
            say(engine.send({ _tag: "Same" }, Core.fromDispatch))
            told.push(`updates after: ${updates - before}`)
            yield* engine.died
          }))
          if (where === "end" && made !== undefined) {
            say(made.send({ _tag: "Same" }, Core.fromDispatch))
            told.push(`updates after: ${updates}`)
          }
          return { told, sites: sites(exit) }
        }))
    )
    expect(outcome).toEqual([
      { told: ["nothing", "nothing", "updates after: 0"], sites: ["onApplied: onApplied threw"] },
      { told: ["nothing", "nothing", "updates after: 0"], sites: ["onIgnored: onIgnored threw"] },
      { told: ["nothing", "nothing", "updates after: 0"], sites: ["subscriptions: subscriptions threw"] },
      { told: ["nothing", "updates after: 0"], sites: [] }
    ])
  })

  // `Work` starts a command that never answers, or one that dies where `dies` is given.
  const ran = (dies: boolean) =>
    Effect.gen(function*() {
      const log = journal()
      const deaths = makeDeaths(() => true)
      const engine = Engine.build<Seen, Order, number, never, string>({
        deaths,
        init: Core.init({ state: { keys: [], works: 0 }, commands: [0] }),
        runCommand: (n) =>
          n === 1 && dies
            ? Effect.die("the command died")
            : Effect.sync(() => log.push(`command ${n}`)).pipe(
              Effect.andThen(Effect.never),
              Effect.ensuring(Effect.sync(() => log.push(`command ${n} released`)))
            ),
        update,
        subscriptions: ({ keys }) => keys,
        listen: () => Channel.never
      })
      engine.after(() => log.push("began"))
      const running = yield* Effect.forkChild(Effect.uninterruptibleMask(engine.run))
      yield* log.reached("began")
      engine.dispatch({ _tag: "Work" })
      return { deaths, engine, log, running }
    })

  test("run starts the effects, whose first jobs a job that only tells follows, and ends the engine as whoever runs it interrupts it: the fiber of effects stopped, then every other fiber", async () => {
    const outcome = await Effect.runPromise(Effect.gen(function*() {
      const { deaths, engine, log, running } = yield* ran(false)
      yield* log.reached("command 1")
      yield* Fiber.interrupt(running)
      engine.dispatch({ _tag: "Work" })
      return { works: engine.current().works, dead: deaths.dead(), lines: log.lines }
    }))
    expect(outcome).toEqual({
      works: 1,
      dead: false,
      lines: ["command 0", "began", "command 1", "command 0 released", "command 1 released"]
    })
  })

  test("run ends the engine by itself at a death, at once, and gives what its effects ended with, the defect in the register", async () => {
    const outcome = await Effect.runPromise(Effect.gen(function*() {
      const { deaths, engine, log, running } = yield* ran(true)
      const exit = yield* Fiber.join(running)
      engine.dispatch({ _tag: "Work" })
      return {
        exit,
        works: engine.current().works,
        sites: sites(Core.endedWith(deaths.all(), exit)),
        lines: log.lines
      }
    }))
    expect(outcome).toEqual({
      exit: Exit.void,
      works: 1,
      sites: ["command: the command died"],
      lines: ["command 0", "began", "command 0 released"]
    })
  })

  // The gate's key goes with `Listen`: its release holds the fiber of effects, while the test asks for jobs that only
  // tell, outside a step, and by a listener in the step of the second `Work`.
  test("after calls done once every job before it is done, their commands started: outside a step, and in one after its job", async () => {
    const lines = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log = journal()
      const opened = yield* Deferred.make<void>()
      const engine = yield* Engine.make<Seen, Order, number, never, string>({
        deaths,
        init: Core.init({ state: { keys: ["gate"], works: 0 } }),
        runCommand: (n) => Effect.as(Effect.sync(() => log.push(`command ${n}`)), Opt.none()),
        update,
        subscriptions: ({ keys }) => keys,
        listen: () =>
          gate(
            Effect.sync(() => log.push("releasing")).pipe(
              Effect.andThen(Deferred.await(opened)),
              Effect.andThen(Effect.sync(() => log.push("released")))
            )
          )
      })
      engine.subscribe(() => {
        if (engine.current().works === 2) engine.after(() => log.push("done in the step"))
      })
      engine.dispatch({ _tag: "Listen", keys: [] })
      yield* log.reached("releasing")
      engine.dispatch({ _tag: "Work" })
      engine.after(() => log.push("done after 1"))
      engine.dispatch({ _tag: "Work" })
      engine.after(() => log.push("done last"))
      yield* Deferred.succeed(opened, undefined)
      yield* log.reached("done last")
      return [...log.lines]
    }))
    expect(lines).toEqual([
      "releasing",
      "released",
      "command 1",
      "done after 1",
      "command 2",
      "done in the step",
      "done last"
    ])
  })

  // A listener owes a thunk, then sends: the thunk is called once that message is applied and every listener told of
  // it, before the call returns. One owed outside a step is called at once.
  test("owe calls what it is given at once outside a step, and in one once its call has applied every message and told every listener", async () => {
    const lines = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log: Array<string> = []
      const engine = yield* Engine.make<Seen, Order, number, never, string>({
        deaths,
        init: Core.init({ state: { keys: [], works: 0 } }),
        update,
        runCommand: () => Effect.succeedNone,
        subscriptions: ({ keys }) => keys,
        listen: () => Channel.never
      })
      engine.subscribe(() => {
        const { works } = engine.current()
        log.push(`told ${works}`)
        if (works !== 1) return
        engine.owe(() => log.push(`owed at ${engine.current().works}`))
        engine.dispatch({ _tag: "Work" })
      })
      engine.owe(() => log.push("owed outside"))
      engine.dispatch({ _tag: "Work" })
      log.push("returned")
      return log
    }))
    expect(lines).toEqual(["owed outside", "told 1", "told 2", "owed at 2", "returned"])
  })

  // The first thunk applies a message, whose call is done, its listeners told, before the next thunk.
  test("a thunk owed that applies a message makes a call of its own: each thunk is called once, in the order owed", async () => {
    const lines = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const log: Array<string> = []
      const engine = yield* Engine.make<Seen, Order, number, never, string>({
        deaths,
        init: Core.init({ state: { keys: [], works: 0 } }),
        update,
        runCommand: () => Effect.succeedNone,
        subscriptions: ({ keys }) => keys,
        listen: () => Channel.never
      })
      engine.subscribe(() => {
        const { works } = engine.current()
        log.push(`told ${works}`)
        if (works !== 1) return
        engine.owe(() => {
          log.push("first")
          if (engine.current().works === 1) engine.dispatch({ _tag: "Work" })
          log.push("first done")
        })
        engine.owe(() => log.push("second"))
      })
      engine.dispatch({ _tag: "Work" })
      return log
    }))
    expect(lines).toEqual(["told 1", "first", "told 2", "first done", "second"])
  })

  test("send applies a message at once as its source sends it, and active gives the keys of the current state, each with its start", async () => {
    const outcome = await run(Effect.fnUntraced(function*(deaths: Deaths) {
      const heard: Array<string> = []
      const engine = yield* Engine.make<Seen, Order, number, never, string>({
        deaths,
        init: Core.init({ state: { keys: ["a"], works: 0 } }),
        runCommand: () => Effect.succeedNone,
        update,
        subscriptions: ({ keys }) => keys,
        listen: () => Channel.never,
        onApplied: ({ origin }) =>
          void heard.push(origin._tag === "Subscription" ? `${origin._tag} ${String(origin.key)}` : origin._tag)
      })
      const first = keysOf(engine.active)
      engine.dispatch({ _tag: "Listen", keys: ["b"] })
      engine.send({ _tag: "Work" }, { _tag: "Subscription", key: "a", generation: 1 })
      engine.send({ _tag: "Work" }, { _tag: "Subscription", key: "b", generation: 2 })
      engine.send({ _tag: "Work" }, { _tag: "Command", command: "asked" })
      return { first, later: keysOf(engine.active), heard, works: engine.current().works }
    }))
    expect(outcome).toEqual({ first: "a:1", later: "b:2", heard: ["Dispatch", "Subscription b", "Command"], works: 2 })
  })

  test("a store applies a message as an engine does, as its source sends it, and gives the keys of each state", () => {
    const deaths = makeDeaths(() => true)
    const heard: Array<string> = []
    const store = Engine.store<Seen, Order, number, string>({
      deaths,
      init: Core.init({ state: { keys: ["a"], works: 0 }, commands: [0] }),
      update,
      subscriptions: ({ keys }) => keys,
      onApplied: ({ origin }) => void heard.push(origin._tag)
    })
    const told: Array<number> = []
    store.subscribe(() => told.push(store.current().works))
    const first = keysOf(store.active)
    store.dispatch({ _tag: "Listen", keys: ["b"] })
    const dropped = store.send({ _tag: "Work" }, { _tag: "Subscription", key: "a", generation: 1 })
    const worked = store.send({ _tag: "Work" }, { _tag: "Command", command: "asked" })
    expect({ first, later: keysOf(store.active), heard, told, works: store.current().works, dead: deaths.dead() })
      .toEqual({ first: "a:1", later: "b:2", heard: ["Dispatch", "Command"], told: [0, 1], works: 1, dead: false })
    expect(Opt.map(dropped, ({ _tag }) => _tag)).toEqual(Opt.some("Dropped"))
    expect(Opt.map(worked, (arrived) => arrived._tag === "Applied" && arrived.commands)).toEqual(Opt.some([1]))
  })

  // Nothing does the jobs of a store, which a testing tool makes for a whole test: one kept for each step would grow
  // with the messages. Each step here stops a key, starts another and starts a command.
  heapTest(
    import.meta.url,
    "a store keeps nothing of the steps it has applied: a hundred thousand grow its objects by less than 1 MB",
    async () => {
      const store = Engine.store<Seen, Order, number, string>({
        deaths: makeDeaths(() => true),
        init: Core.init({ state: { keys: [], works: 0 } }),
        update: (order) => (state) =>
          order._tag === "Work"
            ? { state: { keys: [`key ${state.works + 1}`], works: state.works + 1 }, commands: [state.works + 1] }
            : update(order)(state),
        subscriptions: ({ keys }) => keys
      })
      const work = (steps: number) => {
        for (let step = 0; step < steps; step++) store.dispatch({ _tag: "Work" })
      }
      work(10_000)
      const before = await heapKept()
      work(100_000)
      // Measured on 2 December 2026: with a job kept for each step, the objects grew by 37 MB.
      expect(await heapKept() - before).toBeLessThan(1_000_000)
      expect(store.current().works).toBe(110_000)
    },
    20_000
  )
})

describe("what a recorder hears", () => {
  type Asked = Readonly<{ _tag: "Asked" }>
  type Told = "Asked" | "Closed" | "Broken" | "Wrong"
  // Each message with its sender and what it came to, and what the options hear, in the order they hear it.
  const recording = () => {
    const lines: Array<string> = []
    const states: Array<Readonly<{ before: unknown; after: unknown }>> = []
    const origins: Array<Engine.Origin> = []
    const sources: Array<Core.Source<unknown>> = []
    const hears: Hears = ({ message, source, arrived, before }) => {
      lines.push(`${String(message)} from ${source._tag}: ${Opt.isSome(arrived) ? arrived.value._tag : "nothing"}`)
      sources.push(source)
      const step = Opt.getOrUndefined(arrived)
      states.push({ before, after: step?._tag === "Applied" ? step.next : before })
    }
    const store = Engine.store<number, Told, Asked, string>({
      deaths: makeDeaths(() => true),
      init: Core.init({ state: 0 }),
      update: (message) => (state) => {
        switch (message) {
          case "Asked":
            return { state: state + 1, commands: [{ _tag: "Asked" }] }
          case "Closed":
            return reject
          case "Wrong":
            return { state: -1 }
          case "Broken":
            throw new Error("broken")
        }
      },
      subscriptions: () => ["clock"],
      hears,
      onApplied: ({ after, message, origin }) => {
        lines.push(`onApplied ${message}`)
        origins.push(origin)
        if (after < 0) throw new Error("an option")
      },
      onIgnored: ({ message }) => void lines.push(`onIgnored ${message}`)
    })
    return { lines, states, origins, sources, store }
  }

  test("each message that the program is given, before the options hear it, with the states around its step", () => {
    const { lines, states, store } = recording()
    store.dispatch("Asked")
    store.dispatch("Closed")
    store.send("Asked", { _tag: "Subscription", key: "clock", generation: 1 })
    expect(lines).toEqual([
      "Asked from Dispatch: Applied",
      "onApplied Asked",
      "Closed from Dispatch: Ignored",
      "onIgnored Closed",
      "Asked from Subscription: Applied",
      "onApplied Asked"
    ])
    expect(states).toEqual([{ before: 0, after: 1 }, { before: 1, after: 1 }, { before: 1, after: 2 }])
  })

  test("the message that update dies on, and none after it", () => {
    const { lines, states, store } = recording()
    store.dispatch("Asked")
    store.dispatch("Broken")
    store.dispatch("Asked")
    expect(lines).toEqual(["Asked from Dispatch: Applied", "onApplied Asked", "Broken from Dispatch: nothing"])
    expect(states.at(-1)).toEqual({ before: 1, after: 1 })
  })

  test("the message whose step an option stops", () => {
    const { lines, states, store } = recording()
    store.dispatch("Wrong")
    expect(lines).toEqual(["Wrong from Dispatch: Applied", "onApplied Wrong"])
    expect(states).toEqual([{ before: 0, after: -1 }])
    expect(store.current()).toBe(0)
  })

  test("no message that is dropped, of a start that is gone", () => {
    const { lines, store } = recording()
    store.send("Asked", { _tag: "Subscription", key: "clock", generation: 7 })
    expect(lines).toEqual([])
  })

  test("the command of an answer, which its origin does not say to the options", () => {
    const { origins, sources, store } = recording()
    const command: Core.Decided<Asked> = { _tag: "Command", command: { _tag: "Asked" } }
    store.send("Asked", command)
    expect(sources[0]).toBe(command)
    expect(origins).toEqual([{ _tag: "Command" }])
  })
})
