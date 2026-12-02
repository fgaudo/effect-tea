/** The scheduler the engine's tests run under (`scheduled.test_scheduler.ts`): its rules, and what its strategies reach. */
import { expect, test } from "bun:test"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { TestClock } from "effect/testing"
import {
  deviated,
  everySchedule,
  idle,
  inOrder,
  prioritized,
  prioritizedSchedules,
  replayed,
  type Run,
  scheduled,
  type Strategy,
  unpreempted
} from "./scheduled.test_scheduler.ts"

const value = <A, E>(run: Run<A, E>) => run.exit !== undefined && Exit.isSuccess(run.exit) ? run.exit.value : undefined

/** Two fibers that each write their letter four times, a step apart. */
const twoWriters = Effect.gen(function*() {
  const log: Array<string> = []
  const write = (letter: string) => Effect.replicateEffect(Effect.sync(() => log.push(letter)), 4, { discard: true })
  const a = yield* Effect.forkChild(write("a"))
  const b = yield* Effect.forkChild(write("b"))
  yield* Fiber.join(a)
  yield* Fiber.join(b)
  return log.join("")
})

/** Two fibers that each read a count in one step and write it one more in the next: an update one of them can lose. */
const twoIncrements = Effect.gen(function*() {
  let count = 0
  const increment = Effect.flatMap(Effect.sync(() => count), (read) =>
    Effect.sync(() => {
      count = read + 1
    }))
  const a = yield* Effect.forkChild(increment)
  const b = yield* Effect.forkChild(increment)
  yield* Fiber.join(a)
  yield* Fiber.join(b)
  return count
})

const counted = (expected: number) => (exit: Exit.Exit<number>) => {
  expect(Exit.isSuccess(exit) ? exit.value : undefined).toBe(expected)
}

test("a run in order runs each fiber to its wait before the next, the oldest first", () => {
  expect(value(scheduled(twoWriters, inOrder))).toBe("aaaabbbb")
  expect(value(scheduled(twoIncrements, inOrder))).toBe(2)
})

test("a run given the schedule another recorded takes the same decisions, and ends the same", () => {
  for (let seed = 0; seed < 50; seed++) {
    const run = scheduled(twoWriters, prioritized(seed, 3, 20))
    const again = replayed(twoWriters, run.schedule)
    expect(again.schedule).toEqual(run.schedule)
    expect(again.steps).toBe(run.steps)
    expect(value(again)).toBe(value(run))
  }
  // A schedule the run does not follow to its end is refused, and so is a pick of no task.
  const { schedule } = scheduled(twoWriters, inOrder)
  expect(() => replayed(twoWriters, { ...schedule, picks: [...schedule.picks, 0] })).toThrow(/asked/)
  expect(() => scheduled(twoWriters, { ...inOrder, pick: (ready) => ready })).toThrow(/picked task/)
})

test("a strategy is asked of a pick with more than one task ready, and of a preemption each time a fiber asks", () => {
  // Effect asks whether a fiber yields at its steps, whether or not a task is ready: a run of one fiber asks too.
  const asked: Array<string> = []
  const run = scheduled(twoWriters, {
    pick: (ready) => {
      asked.push(`pick of ${ready}`)
      return 0
    },
    preempt: (_fiber, ready) => {
      asked.push(`preempt with ${ready}`)
      return false
    }
  })
  expect(value(run)).toBe("aaaabbbb")
  expect(asked.filter((question) => question.startsWith("pick")).length).toBeGreaterThan(0)
  expect(asked).not.toContain("pick of 1")
  expect(asked).toContain("preempt with 0")
  const alone = scheduled(Effect.succeed(1), inOrder).schedule
  expect(alone.picks).toEqual([])
  expect(alone.preemptions.length).toBeGreaterThan(0)
})

test("a strategy is told the fiber that asks, counted from the root", () => {
  const asking = new Set<number>()
  const run = scheduled(twoWriters, {
    pick: () => 0,
    preempt: (fiber) => {
      asking.add(fiber)
      return false
    }
  })
  expect(value(run)).toBe("aaaabbbb")
  expect([...asking].sort((a, b) => a - b)).toEqual([0, 1, 2])
})

test("a run counts the tasks it leaves ready, which a fiber the root did not wait for leaves", () => {
  expect(scheduled(twoWriters, inOrder).left).toBe(0)
  const detached = Effect.andThen(Effect.forkDetach(Effect.forever(Effect.yieldNow)), Effect.yieldNow)
  const run = scheduled(detached, inOrder)
  expect(run.exit !== undefined && Exit.isSuccess(run.exit)).toBe(true)
  expect(run.left).toBe(1)
})

test("a dispatcher of the scheduler refuses a flush inside a run, even one the effect catches", () => {
  const flushes = Effect.withFiber((fiber) => Effect.sync(() => fiber.currentDispatcher.flush()))
  expect(() => scheduled(Effect.catchDefect(flushes, () => Effect.void), inOrder)).toThrow(/never flushed/)
})

test("a strategy that throws stops its run, which throws it, even where the effect catches it", () => {
  // Effect asks the scheduler within the fiber's loop, and takes what it throws for a defect of that fiber.
  let thrown = false
  const throwsOnce: Strategy = {
    pick: () => 0,
    preempt: () => {
      if (thrown) return false
      thrown = true
      throw new Error("a strategy failed")
    }
  }
  expect(() => scheduled(Effect.catchDefect(twoWriters, () => Effect.succeed("caught")), throwsOnce))
    .toThrow(/a strategy failed/)
  expect(thrown).toBe(true)
})

test("a fiber that never waits stops its run, rather than running it forever", () => {
  // It runs within one task, which a count of tasks never stops. Effect's own scheduler would preempt it.
  const spins = Effect.forever(Effect.void, { disableYield: true })
  const run = scheduled(spins, inOrder)
  expect({ exit: run.exit, spun: run.spun }).toEqual({ exit: undefined, spun: true })
  expect(scheduled(twoWriters, inOrder).spun).toBe(false)
  const forked = Effect.flatMap(Effect.forkChild(spins), Fiber.join)
  expect(() => everySchedule(forked, { bound: 0 }, () => {})).toThrow(/never waited/)
})

test("every schedule within two deviations is every one, each run once", () => {
  // An independent count: each decision of the run in order can deviate, each of the run that deviated once after
  // its deviation, and the run in order is one.
  const decisions = (deviation?: readonly [number, number]) => {
    const asked: Array<number> = []
    scheduled(twoIncrements, {
      pick: (ready) => {
        asked.push(ready)
        return deviation !== undefined && deviation[0] === asked.length - 1 ? deviation[1] : 0
      },
      preempt: () => {
        asked.push(2)
        return deviation !== undefined && deviation[0] === asked.length - 1
      }
    })
    return asked
  }
  const ways = (asked: ReadonlyArray<number>, after: number) =>
    asked.slice(after + 1).reduce((sum, options) => sum + options - 1, 0)
  let count = 1
  decisions().forEach((options, decision) => {
    for (let choice = 1; choice < options; choice++) count += 1 + ways(decisions([decision, choice]), decision)
  })
  expect(count).toBeGreaterThan(10)
  expect(everySchedule(twoIncrements, { bound: 2 }, () => {})).toBe(count)
  expect(everySchedule(twoIncrements, { bound: 1 }, () => {})).toBe(1 + ways(decisions(), -1))
})

test("a run that does not end fails its exploration", () => {
  expect(() => everySchedule(Effect.never, { bound: 0 }, () => {})).toThrow(/did not end/)
})

test("under prioritized schedules a fiber yields at its change, and from then on to any task ready", () => {
  for (let seed = 0; seed < 50; seed++) {
    // With no change, no fiber yields.
    const none = prioritized(seed, 1, 100)
    expect([none.preempt(0, 1), none.preempt(1, 1), none.preempt(0, 0)]).toEqual([false, false, false])
    // At its change a fiber yields, with no task ready too; lowered, it yields to any task ready, and the others do not.
    const one = prioritized(seed, 2, 1)
    expect([one.preempt(0, 0), one.preempt(0, 1), one.preempt(0, 0), one.preempt(1, 1)]).toEqual([
      true,
      true,
      false,
      false
    ])
  }
})

test("every schedule within no deviation is the run in order alone", () => {
  expect(everySchedule(twoIncrements, { bound: 0 }, counted(2))).toBe(1)
})

test("every schedule within one deviation reaches the lost update, and names what replays it", () => {
  let named = ""
  try {
    everySchedule(twoIncrements, { bound: 1 }, counted(2))
  } catch (error) {
    named = error instanceof Error ? error.message : ""
  }
  const found = /^under deviated\((\[\[\d+,1\]\])\)/.exec(named)
  expect(found).not.toBeNull()
  // What it names replays the lost update alone.
  expect(value(deviated(twoIncrements, JSON.parse(found?.[1] ?? "[]")))).toBe(1)
  // And it is exhaustive there: each end is reached, and the two orders of the writers.
  const ends = new Set<number>()
  everySchedule(twoIncrements, { bound: 1 }, (exit) => {
    if (Exit.isSuccess(exit)) ends.add(exit.value)
  })
  expect([...ends].sort((a, b) => a - b)).toEqual([1, 2])
  const orders = new Set<string>()
  everySchedule(twoWriters, { bound: 1 }, (exit) => {
    if (Exit.isSuccess(exit)) orders.add(exit.value)
  })
  expect(orders).toContain("bbbbaaaa")
  expect([...orders].some((order) => /a+b+a/.test(order))).toBe(true)
})

test("every schedule within a bound stops past its runs, rather than running for hours", () => {
  expect(() => everySchedule(twoWriters, { bound: 3, runs: 10 }, () => {})).toThrow(/more than 10 schedules/)
})

test("prioritized schedules reach the lost update at depth 2, and name the seed that replays it", () => {
  expect(() => prioritizedSchedules(twoIncrements, { runs: 50, depth: 2 }, counted(2)))
    .toThrow(/^under prioritized\(\d+, 2, \d+\)/)
  // At depth 1 no fiber is lowered, and none is preempted.
  prioritizedSchedules(twoIncrements, { runs: 50, depth: 1 }, counted(2))
})

test("prioritized schedules run the seeds from the first given, and name each that fails", () => {
  // A seed of the first 50 that reaches the lost update fails again alone, as the first.
  let failed = -1
  try {
    prioritizedSchedules(twoIncrements, { runs: 50, depth: 2 }, counted(2))
  } catch (error) {
    failed = Number(/^under prioritized\((\d+),/.exec((error as Error).message)?.[1])
  }
  expect(failed).toBeGreaterThanOrEqual(0)
  const alone = new RegExp(`^under prioritized\\(${failed}, 2,`)
  expect(() => prioritizedSchedules(twoIncrements, { runs: 1, depth: 2, first: failed }, counted(2))).toThrow(alone)
})

test("prioritized schedules change the priority at as many steps as their depth asks", () => {
  // Over 2 steps, a depth of 3 changes the priority at both, whatever the seed. A fiber with no task ready yields at
  // a change alone.
  for (let seed = 0; seed < 50; seed++) {
    const strategy = prioritized(seed, 3, 2)
    expect([strategy.preempt(0, 0), strategy.preempt(1, 0)]).toEqual([true, true])
  }
})

test("fibers a Deferred resumes inline run in either order, the first made to yield as it resumes", () => {
  const body = Effect.gen(function*() {
    const log: Array<string> = []
    const deferred = yield* Deferred.make<void>()
    const waiter = (letter: string) => Effect.andThen(Deferred.await(deferred), Effect.sync(() => log.push(letter)))
    const a = yield* Effect.forkChild(waiter("a"))
    const b = yield* Effect.forkChild(waiter("b"))
    yield* Effect.yieldNow
    yield* Deferred.succeed(deferred, undefined)
    yield* Fiber.join(a)
    yield* Fiber.join(b)
    return log.join("")
  })
  const orders = new Set<string>()
  everySchedule(body, { bound: 1 }, (exit) => {
    if (Exit.isSuccess(exit)) orders.add(exit.value)
  })
  expect([...orders].sort()).toEqual(["ab", "ba"])
})

test("a fiber interrupted before it starts does not run, under every schedule", () => {
  // A fiber of one step either ran to its end before the interruption, or is interrupted without running.
  const body = Effect.gen(function*() {
    let ran = false
    const fiber = yield* Effect.forkChild(Effect.sync(() => {
      ran = true
    }))
    yield* Fiber.interrupt(fiber)
    const exit = yield* Fiber.await(fiber)
    return `${Exit.isSuccess(exit) ? "ended" : "interrupted"}, ${ran ? "ran" : "did not run"}`
  })
  const ends = new Set<string>()
  everySchedule(body, { bound: 2 }, (exit) => {
    if (Exit.isSuccess(exit)) ends.add(exit.value)
  })
  expect([...ends].sort()).toEqual(["ended, ran", "interrupted, did not run"])
})

test("a fiber that yielded and is interrupted runs its finalizer inline, or once picked if made to yield", () => {
  const body = Effect.gen(function*() {
    let started = false
    let finalized = false
    const fiber = yield* Effect.forkChild(Effect.onInterrupt(
      Effect.forever(Effect.andThen(Effect.sync(() => started = true), Effect.yieldNow)),
      () => Effect.sync(() => finalized = true)
    ))
    while (!started) yield* Effect.yieldNow
    const finalizedInline = yield* Effect.sync(() => {
      fiber.interruptUnsafe()
      return finalized
    })
    const exit = yield* Fiber.await(fiber)
    return { finalizedInline, interrupted: Exit.hasInterrupts(exit), finalized }
  })
  // Effect runs the fiber interrupted on the stack of the fiber that interrupts it.
  const ends = new Set<boolean>()
  everySchedule(body, { bound: 2 }, (exit) => {
    const end = Exit.isSuccess(exit) ? exit.value : undefined
    expect(end && { interrupted: end.interrupted, finalized: end.finalized }).toEqual({
      interrupted: true,
      finalized: true
    })
    if (end !== undefined) ends.add(end.finalizedInline)
  })
  expect(ends).toEqual(new Set([false, true]))
})

test("a fiber that spins on its own yield starves no other under prioritized schedules", () => {
  // The root waits for a sleeper to call its sleep by yielding, then moves the test clock. Lowered beneath the root,
  // the sleeper would never run again under strict priorities; the strategy turns fair, and it does.
  const spins = Effect.gen(function*() {
    const woke = yield* Deferred.make<void>()
    let sleeping = false
    yield* Effect.forkChild(Effect.andThen(
      Effect.sync(() => {
        sleeping = true
      }),
      Effect.andThen(Effect.sleep("10 millis"), Deferred.succeed(woke, undefined))
    ))
    while (!sleeping) yield* Effect.yieldNow
    while (!(yield* Deferred.isDone(woke))) yield* TestClock.adjust("10 millis")
    return "woke"
  }).pipe(Effect.provide(TestClock.layer()))
  prioritizedSchedules(spins, { runs: 200, depth: 3 }, (exit) => {
    expect(Exit.isSuccess(exit) ? exit.value : undefined).toBe("woke")
  })
})

test("a fiber a Deferred resumes runs before its resumer goes on, as under Effect, or after it if made to yield", () => {
  // Effect resumes the waiter on the stack of the fiber that completes the Deferred.
  const body = Effect.gen(function*() {
    const log: Array<string> = []
    const deferred = yield* Deferred.make<void>()
    const waits = Effect.andThen(Deferred.await(deferred), Effect.sync(() => log.push("waiter")))
    const waiter = yield* Effect.forkChild(waits)
    yield* Effect.yieldNow
    yield* Deferred.succeed(deferred, undefined)
    log.push("resumer")
    yield* Fiber.join(waiter)
    return log.join(" ")
  })
  expect(Effect.runSync(body)).toBe("waiter resumer")
  expect(value(scheduled(body, inOrder))).toBe("waiter resumer")
  const ends = new Set<string>()
  everySchedule(body, { bound: 1 }, (exit) => {
    if (Exit.isSuccess(exit)) ends.add(exit.value)
  })
  expect([...ends].sort()).toEqual(["resumer waiter", "waiter resumer"])
})

test("a fiber started inline gives its parent back as it yields, with no task ready", () => {
  // A child started inline runs on its parent's stack: made to yield at a step, it lets its parent go on, as a budget
  // of Effect's scheduler that the child reaches there does.
  const body = Effect.gen(function*() {
    const log: Array<string> = []
    const step = (name: string) => Effect.sync(() => log.push(name))
    const child = yield* Effect.forkChild(
      Effect.gen(function*() {
        yield* step("c1")
        yield* step("c2")
        yield* step("c3")
        yield* step("c4")
      }),
      { startImmediately: true }
    )
    log.push("p")
    yield* Fiber.join(child)
    return log.join(" ")
  })
  const interleaved = (ends: ReadonlySet<string>) => [...ends].some((end) => /^c1 .*p.* c4$/.test(end))
  const every = new Set<string>()
  everySchedule(body, { bound: 1 }, (exit) => {
    if (Exit.isSuccess(exit)) every.add(exit.value)
  })
  expect(every).toContain("c1 c2 c3 c4 p")
  expect(interleaved(every)).toBe(true)
  const prioritizedEnds = new Set<string>()
  prioritizedSchedules(body, { runs: 200, depth: 2 }, (exit) => {
    if (Exit.isSuccess(exit)) prioritizedEnds.add(exit.value)
  })
  expect(prioritizedEnds).toContain("c1 c2 c3 c4 p")
  expect(interleaved(prioritizedEnds)).toBe(true)
})

/** A fiber that takes three turns of the scheduler, yielding between them, while its parent runs `idle`. */
const idleWhileForked = Effect.gen(function*() {
  let turns = 0
  yield* Effect.forkChild(Effect.replicateEffect(Effect.andThen(Effect.yieldNow, Effect.sync(() => turns++)), 3))
  yield* idle
  return turns
})

test("idle returns once no other task is ready, whatever the order", () => {
  everySchedule(idleWhileForked, { bound: 2 }, counted(3))
  prioritizedSchedules(idleWhileForked, { runs: 200, depth: 3 }, counted(3))
})

test("idle dies outside a run of scheduled", () => {
  const exit = Effect.runSyncExit(idle)
  expect(Exit.isFailure(exit)).toBe(true)
})

/** Two writers, one of which asks no more to be made to yield before it writes. */
const oneUnpreempted = Effect.fnUntraced(function*(marked: boolean) {
  const log: Array<string> = []
  const write = (letter: string) => Effect.replicateEffect(Effect.sync(() => log.push(letter)), 4, { discard: true })
  const a = yield* Effect.forkChild(marked ? Effect.andThen(unpreempted, write("a")) : write("a"))
  const b = yield* Effect.forkChild(write("b"))
  yield* Fiber.join(a)
  yield* Fiber.join(b)
  return log.join("")
})

test("a fiber unpreempted is made to yield no more, and one not marked is", () => {
  const ends = (marked: boolean) => {
    const all = new Set<string>()
    everySchedule(oneUnpreempted(marked), { bound: 2 }, (exit) => {
      if (Exit.isSuccess(exit)) all.add(exit.value)
    })
    return [...all]
  }
  expect(ends(true).filter((log) => !log.includes("aaaa"))).toEqual([])
  expect(ends(false).filter((log) => !log.includes("aaaa"))).not.toEqual([])
})
