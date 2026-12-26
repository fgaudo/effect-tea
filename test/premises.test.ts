/**
 * The premises of `docs/premises.md`, one test each, named after its entry: what `effect` (the lockfile's) or the
 * JavaScript engine does, checked on the smallest program that shows it, with nothing of the library. Those of the
 * bridges on their renderers lie in the bridges' tests, where the DOM is.
 */
import { describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Channel from "effect/Channel"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as FiberMap from "effect/FiberMap"
import * as FiberSet from "effect/FiberSet"
import * as Hash from "effect/Hash"
import * as HashMap from "effect/HashMap"
import * as Pull from "effect/Pull"
import * as Queue from "effect/Queue"
import * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import { collectGarbage } from "./gc.test_helper.ts"

const reasonsOf = <A, E>(exit: Exit.Exit<A, E>): ReadonlyArray<Cause.Reason<E>> =>
  Exit.isFailure(exit) ? exit.cause.reasons : []

/** The reasons of an exit, as tags with their defect or the fiber that interrupted. */
const described = <A, E>(exit: Exit.Exit<A, E>) =>
  reasonsOf(exit).map((reason) =>
    reason._tag === "Die"
      ? ["Die", reason.defect]
      : reason._tag === "Interrupt"
      ? ["Interrupt", reason.fiberId]
      : ["Fail", reason.error]
  )

/**
 * Forks the fiber `body` makes of the effect that says it runs, and waits until it does: `body` puts that effect where
 * the fiber has entered what the test is about.
 */
const started = Effect.fnUntraced(function*<A, E>(body: (running: Effect.Effect<void>) => Effect.Effect<A, E>) {
  const running = yield* Deferred.make<void>()
  const fiber = yield* Effect.forkChild(body(Deferred.succeed(running, undefined).pipe(Effect.asVoid)))
  yield* Deferred.await(running)
  return fiber
})

// Completed first by plain code, as `drive` completes its waits, then by a fiber.
test("a fiber that waits on a Deferred runs on the stack of whoever completes it, until it waits again", async () => {
  const steps = await Effect.runPromise(Effect.gen(function*() {
    const steps: Array<string> = []
    const first = yield* Deferred.make<void>()
    const second = yield* Deferred.make<void>()
    const fiber = yield* Effect.forkChild(
      Deferred.await(first).pipe(
        Effect.andThen(Effect.sync(() => steps.push("resumed"))),
        Effect.andThen(Deferred.await(second)),
        Effect.andThen(Effect.sync(() => steps.push("resumed again")))
      ),
      { startImmediately: true }
    )
    steps.push("completing")
    Deferred.doneUnsafe(first, Exit.void)
    steps.push("completed")
    yield* Deferred.succeed(second, undefined)
    steps.push("completed again")
    yield* Fiber.join(fiber)
    return steps
  }))
  expect(steps).toEqual(["completing", "resumed", "completed", "resumed again", "completed again"])
})

describe("code that a fiber runs on the stack of the fiber that forks it sees the forked fiber as its own", () => {
  type Seen = Readonly<{
    fibers: ReadonlyArray<Fiber.Fiber<unknown, unknown> | undefined>
    kept: ReadonlyArray<Fiber.Fiber<unknown, unknown>>
    forked: Fiber.Fiber<void>
    forker: Fiber.Fiber<unknown, unknown>
  }>

  /**
   * Forks, with `fork`, an effect that says which fiber it sees in each of its first steps, on the stack of the fiber
   * that forks it, waits, and says it again once it resumes on a stack of its own: the fibers it saw, beside the forked
   * fiber, the one that forked it, and those that `held` reads of the container while the forked one waits.
   */
  const seen = <C>(
    make: Effect.Effect<C, never, Scope.Scope>,
    fork: (container: C, self: Effect.Effect<void>) => Effect.Effect<Fiber.Fiber<void>>,
    held: (container: C) => Effect.Effect<ReadonlyArray<Fiber.Fiber<unknown, unknown>>> = () => Effect.succeed([])
  ): Promise<Seen> =>
    Effect.runPromise(Effect.scoped(Effect.gen(function*() {
      const container = yield* make
      const forker = yield* Effect.fiber
      const gate = yield* Deferred.make<void>()
      const fibers: Array<Fiber.Fiber<unknown, unknown> | undefined> = []
      const looking = Effect.withFiber((fiber) => {
        fibers.push(fiber, Fiber.getCurrent())
        return Effect.void
      }).pipe(
        Effect.andThen(Effect.fiber),
        Effect.map((fiber) => void fibers.push(fiber)),
        Effect.andThen(Deferred.await(gate)),
        Effect.andThen(Effect.withFiber((fiber) => {
          fibers.push(fiber, Fiber.getCurrent())
          return Effect.void
        }))
      )
      const forked = yield* fork(container, looking)
      const kept = yield* held(container)
      yield* Deferred.succeed(gate, undefined)
      yield* Fiber.join(forked)
      return { fibers, kept, forked, forker }
    })))

  // By identity: the very `Fiber` that the fork returned, never one that only has its id.
  const ownOnly = ({ fibers, kept, forked, forker }: Seen, keeps: number) => {
    expect(fibers.map((fiber) => fiber === forked)).toEqual([true, true, true, true, true])
    expect(fibers.some((fiber) => fiber === forker)).toBe(false)
    expect(kept.map((fiber) => fiber === forked)).toEqual(Array.from({ length: keeps }, () => true))
  }

  test("Effect.forkChild with startImmediately", async () => {
    ownOnly(await seen(Effect.void, (_, self) => Effect.forkChild(self, { startImmediately: true })), 0)
  })

  test("FiberSet.run", async () => {
    ownOnly(
      await seen(FiberSet.make<void>(), (set, self) => FiberSet.run(set, self), (set) => Effect.succeed([...set])),
      1
    )
  })

  test("FiberMap.run", async () => {
    ownOnly(
      await seen(
        FiberMap.make<string, void>(),
        (map, self) => FiberMap.run(map, "k", self),
        (map) =>
          Effect.map(
            FiberMap.get(map, "k"),
            (fiber) => [...(fiber._tag === "Some" ? [fiber.value] : []), ...Array.from(map, ([, kept]) => kept)]
          )
      ),
      2
    )
  })
})

describe("what the cleanup of Effect.onExit fails with comes after the cause of the effect", () => {
  test("of an effect that dies", async () => {
    const exit = await Effect.runPromiseExit(Effect.die("effect").pipe(Effect.onExit(() => Effect.die("cleanup"))))
    expect(described(exit)).toEqual([["Die", "effect"], ["Die", "cleanup"]])
  })

  test("of an effect that is interrupted", async () => {
    const [id, exit] = await Effect.runPromise(Effect.gen(function*() {
      const fiber = yield* started((running) =>
        Effect.andThen(running, Effect.never).pipe(Effect.onExit(() => Effect.die("cleanup")))
      )
      yield* Fiber.interrupt(fiber)
      return [yield* Effect.fiberId, yield* Fiber.await(fiber)] as const
    }))
    expect(described(exit)).toEqual([["Interrupt", id], ["Die", "cleanup"]])
  })
})

// `interruptUnsafe` gives the interruption with no wait, so that it is received before the gate opens:
// `Fiber.interrupt` is it followed by an await.
describe("a fiber interrupted where it is uninterruptible keeps each interruption it received, and its defect", () => {
  // Interrupted as `first`, then as `second`, before the gate lets it end as `ending` says.
  const interruptedTwice = (ending: Effect.Effect<void>) =>
    Effect.runPromise(Effect.gen(function*() {
      const gate = yield* Deferred.make<void>()
      const fiber = yield* started((running) =>
        Effect.uninterruptible(running.pipe(Effect.andThen(Deferred.await(gate)), Effect.andThen(ending)))
      )
      const first = yield* Effect.fiberId
      fiber.interruptUnsafe(first)
      fiber.interruptUnsafe(first + 1)
      yield* Deferred.succeed(gate, undefined)
      return [first, yield* Fiber.await(fiber)] as const
    }))

  test("as it leaves the region", async () => {
    const [first, exit] = await interruptedTwice(Effect.interruptible(Effect.never))
    expect(described(exit)).toEqual(expect.arrayContaining([["Interrupt", first], ["Interrupt", first + 1]]))
  })

  test("as it dies", async () => {
    const [first, exit] = await interruptedTwice(Effect.die("own"))
    expect(described(exit)).toEqual(
      expect.arrayContaining([["Die", "own"], ["Interrupt", first], ["Interrupt", first + 1]])
    )
  })
})

describe("Effect.interruptible, entered by an interrupted fiber where it is uninterruptible, fails each time with those it received", () => {
  test("twice, with the one it received", async () => {
    const [by, first, again] = await Effect.runPromise(Effect.gen(function*() {
      const gate = yield* Deferred.make<void>()
      const answers = yield* Deferred.make<readonly [Exit.Exit<void>, Exit.Exit<void>]>()
      const entering = Effect.exit(Effect.interruptible(Effect.void))
      const fiber = yield* started((running) =>
        Effect.uninterruptible(Effect.gen(function*() {
          yield* running
          yield* Deferred.await(gate)
          const first = yield* entering
          yield* Deferred.succeed(answers, [first, yield* entering])
        }))
      )
      const by = yield* Effect.fiberId
      fiber.interruptUnsafe(by)
      yield* Deferred.succeed(gate, undefined)
      return [by, ...(yield* Deferred.await(answers))] as const
    }))
    expect(described(first)).toEqual([["Interrupt", by]])
    expect(described(again)).toEqual([["Interrupt", by]])
  })

  test("then with both, once it has received a second", async () => {
    const [by, both] = await Effect.runPromise(Effect.gen(function*() {
      const gates = [yield* Deferred.make<void>(), yield* Deferred.make<void>()] as const
      const entered = yield* Deferred.make<void>()
      const answer = yield* Deferred.make<Exit.Exit<void>>()
      const entering = Effect.exit(Effect.interruptible(Effect.void))
      const fiber = yield* started((running) =>
        Effect.uninterruptible(Effect.gen(function*() {
          yield* running
          yield* Deferred.await(gates[0])
          yield* entering
          yield* Deferred.succeed(entered, undefined)
          yield* Deferred.await(gates[1])
          yield* Deferred.succeed(answer, yield* entering)
        }))
      )
      const by = yield* Effect.fiberId
      fiber.interruptUnsafe(by)
      yield* Deferred.succeed(gates[0], undefined)
      yield* Deferred.await(entered)
      fiber.interruptUnsafe(by + 1)
      yield* Deferred.succeed(gates[1], undefined)
      return [by, yield* Deferred.await(answer)] as const
    }))
    expect(described(both)).toEqual(expect.arrayContaining([["Interrupt", by], ["Interrupt", by + 1]]))
  })
})

describe("one channel runs afresh each time it is run, one run after another or several at once", () => {
  // Of the forms the guide and the examples give `listen` as one value for every start. The stream is one for every run
  // too, as one that a service holds.
  const numbers = Stream.fromIterable([1, 2, 3])
  const channels = {
    "Channel.fromIterator, then Channel.concatWith": Channel.fromIterator(() => [1, 2][Symbol.iterator]()).pipe(
      Channel.concatWith(() => Channel.succeed(3))
    ),
    "Channel.forever over Channel.fromIterator": Channel.forever(Channel.fromIterator(() => [1, 2][Symbol.iterator]())),
    "Channel.unwrap of Stream.toChannel, Channel.flattenArray, Channel.map and Channel.mapDone": Channel.unwrap(
      Effect.sync(() =>
        Stream.toChannel(numbers).pipe(
          Channel.flattenArray,
          Channel.map((n) => n * 10),
          Channel.mapDone(() => 0)
        )
      )
    )
  }
  const expected = {
    "Channel.fromIterator, then Channel.concatWith": ["1", "2", "3", "end"],
    "Channel.forever over Channel.fromIterator": ["1", "2", "1", "2"],
    "Channel.unwrap of Stream.toChannel, Channel.flattenArray, Channel.map and Channel.mapDone": [
      "10",
      "20",
      "30",
      "end 0"
    ]
  }
  // Four pulls of a run, each a value, or the end, once the channel has ended.
  const pulled = (pull: Effect.Effect<number, Cause.Done<unknown>>) =>
    pull.pipe(
      Effect.map(String),
      Pull.catchDone((end) => Effect.succeed(end === undefined ? "end" : `end ${JSON.stringify(end)}`))
    )
  const runs = (channel: Channel.Channel<number, never, unknown>, together: boolean) =>
    Effect.runPromise(Effect.scoped(Effect.gen(function*() {
      const first = yield* Channel.toPull(channel)
      const firstPulls: Array<string> = []
      const secondPulls: Array<string> = []
      if (!together) {
        for (let n = 0; n < 4; n++) firstPulls.push(yield* pulled(first))
      }
      const second = yield* Channel.toPull(channel)
      for (let n = 0; n < 4; n++) {
        if (together) firstPulls.push(yield* pulled(first))
        secondPulls.push(yield* pulled(second))
      }
      return [firstPulls, secondPulls]
    })))

  test.each(Object.keys(channels) as Array<keyof typeof channels>)("%s, one run after another", async (form) => {
    expect(await runs(channels[form], false)).toEqual([expected[form], expected[form]])
  })

  test.each(Object.keys(channels) as Array<keyof typeof channels>)("%s, two runs at once", async (form) => {
    expect(await runs(channels[form], true)).toEqual([expected[form], expected[form]])
  })
})

describe("a collection reclaims what nobody holds, and a FinalizationRegistry then calls back for each target it reclaimed", () => {
  // Made by a function of its own, whose frame is gone when collecting: JavaScriptCore scans the stack conservatively,
  // and may take a stale slot there for a live reference, so a few targets are allowed to stay.
  const registered = (registry: FinalizationRegistry<number>, count: number) =>
    Array.from({ length: count }, (_, held) => {
      const target = {}
      registry.register(target, held)
      return new WeakRef(target)
    })

  test("of a hundred targets nobody holds, a few collections reclaim nearly all, and each reclaimed is called back", async () => {
    const called = new Set<number>()
    const registry = new FinalizationRegistry<number>((held) => {
      called.add(held)
    })
    const refs = registered(registry, 100)
    const left = () => refs.filter((ref) => ref.deref() !== undefined).length
    // A WeakRef keeps its target until the current job ends, and the callbacks run in a job of their own.
    for (let collection = 0; collection < 10 && (left() > 10 || called.size < 100 - left()); collection++) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      collectGarbage()
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    expect(left()).toBeLessThanOrEqual(10)
    expect(called.size).toBe(100 - left())
    // Held to the end, as `forwardTo` holds its own for as long as its module lives: a registry nobody holds calls back
    // for nothing.
    registry.unregister({})
  })

  // As `keptByEntry` keeps, by the instance of a child, what is made of it, which may hold that very object.
  test("of a thousand keys of a WeakMap that nobody else holds, a few collections leave a few at most, though each value holds its key", async () => {
    const kept = new WeakMap<object, object>()
    const refs = Array.from({ length: 1_000 }, () => {
      const key = {}
      const value = { key }
      kept.set(key, value)
      return [new WeakRef<object>(key), new WeakRef<object>(value)] as const
    })
    expect(await leftAfterCollections(refs.map(([key]) => key))).toBeLessThanOrEqual(10)
    expect(await leftAfterCollections(refs.map(([, value]) => value))).toBeLessThanOrEqual(10)
    // Held to the end: a map nobody holds keeps nothing, whatever it does.
    expect(kept.has({})).toBe(false)
  })
})

/** The targets of `refs` that a few collections leave, each after the current job has ended. */
const leftAfterCollections = async (refs: ReadonlyArray<WeakRef<object>>) => {
  const left = () => refs.filter((ref) => ref.deref() !== undefined).length
  // A WeakRef keeps its target until the current job ends, and JavaScriptCore scans the stack conservatively, so a
  // few targets are allowed to stay.
  for (let collection = 0; collection < 10 && left() > 10; collection++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    collectGarbage()
  }
  return left()
}

describe("a Queue keeps nothing of a value taken from it", () => {
  // Offered one at a time and in batches, as the engine offers its jobs, and taken as they come, at times with more
  // left behind them in the queue. Made by a function of its own, whose frame is gone when collecting.
  const offeredAndTaken = (queue: Queue.Queue<object>, count: number) =>
    Array.from({ length: count }, (_, index) => {
      const batch = index % 3 === 0 ? [{}] : [{}, {}, {}]
      if (batch.length === 1) Queue.offerUnsafe(queue, batch[0] ?? {})
      else Queue.offerAllUnsafe(queue, batch)
      if (index % 2 === 1) { while (Queue.takeUnsafe(queue) !== undefined); }
      return batch.map((value) => new WeakRef(value))
    }).flat()

  test("of a thousand values taken, a few collections leave a few at most, while the queue lives", async () => {
    const queue = Effect.runSync(Queue.unbounded<object>())
    const refs = offeredAndTaken(queue, 500)
    while (Queue.takeUnsafe(queue) !== undefined);
    expect(refs.length).toBeGreaterThanOrEqual(1_000)
    expect(await leftAfterCollections(refs)).toBeLessThanOrEqual(10)
    // Held to the end: a queue nobody holds keeps nothing, whatever it does.
    expect(Queue.sizeUnsafe(queue)).toBe(0)
  })

  // Offered in batches of five, then one at a time, then one more, and all but that one taken. No array holds more than
  // five of the values: a stale slot of the stack that held one of them all would keep them all.
  const offered = (queue: Queue.Queue<object>, count: number) => {
    const values = Array.from({ length: count }, () => ({}))
    if (count === 1) Queue.offerUnsafe(queue, values[0] ?? {})
    else Queue.offerAllUnsafe(queue, values)
    return values.map((value) => new WeakRef<object>(value))
  }
  const takenBeforeTheLast = (queue: Queue.Queue<object>) => {
    const refs = Array.from({ length: 600 }, (_, index) => offered(queue, index < 100 ? 5 : 1)).flat()
    Queue.offerUnsafe(queue, {})
    while (Queue.sizeUnsafe(queue) > 1) Queue.takeUnsafe(queue)
    return refs
  }

  test("of a thousand values taken, a few collections leave a few at most, while the queue holds the one after them", async () => {
    const queue = Effect.runSync(Queue.unbounded<object>())
    const refs = takenBeforeTheLast(queue)
    expect(refs).toHaveLength(1_000)
    expect(await leftAfterCollections(refs)).toBeLessThanOrEqual(10)
    expect(Queue.sizeUnsafe(queue)).toBe(1)
  })
})

describe("Effect keeps nothing of a fiber that has ended, nor of what its scope released", () => {
  // Each fiber makes a scope of its own, acquires into it, closes it with its exit, and ends with a value, as a command
  // or a subscription of the engine does, in a set, or in a map under a key of its own, that removes it once it ends.
  // Made by a function of its own, whose frame is gone when collecting.
  const ran = Effect.fnUntraced(function*(
    run: (index: number, effect: Effect.Effect<object>) => Effect.Effect<Fiber.Fiber<object>>,
    count: number
  ) {
    const refs: Array<WeakRef<object>> = []
    const hold = <A extends object>(target: A): A => {
      refs.push(new WeakRef(target))
      return target
    }
    for (let index = 0; index < count; index++) {
      const fiber = yield* run(
        index,
        Effect.flatMap(Scope.make(), (scope) =>
          Effect.acquireRelease(
            Effect.sync(() => hold({})),
            (acquired) => Effect.sync(() => void acquired)
          ).pipe(
            Scope.provide(scope),
            Effect.exit,
            Effect.flatMap((exit) => Effect.andThen(Scope.close(scope, exit), exit)),
            Effect.map(() => hold({}))
          ))
      )
      hold(fiber)
      yield* Fiber.await(fiber)
    }
    return refs
  })

  test("of a thousand fibers of a FiberSet ended, a few collections leave a few at most, with what they acquired and ended with", async () => {
    const scope = Scope.makeUnsafe()
    const set = Effect.runSync(Scope.provide(FiberSet.make<object>(), scope))
    const refs = await Effect.runPromise(ran((_, effect) => FiberSet.run(set, effect), 1_000))
    expect(refs).toHaveLength(3_000)
    expect(await leftAfterCollections(refs)).toBeLessThanOrEqual(10)
    // Held to the end, open: a set nobody holds keeps nothing, whatever it does.
    expect(Effect.runSync(FiberSet.size(set))).toBe(0)
    await Effect.runPromise(Scope.close(scope, Exit.void))
  })

  test("of a thousand fibers of a FiberMap ended, a few collections leave a few at most, with what they acquired and ended with", async () => {
    const scope = Scope.makeUnsafe()
    const map = Effect.runSync(Scope.provide(FiberMap.make<number, object>(), scope))
    const refs = await Effect.runPromise(ran((index, effect) => FiberMap.run(map, index, effect), 1_000))
    expect(refs).toHaveLength(3_000)
    expect(await leftAfterCollections(refs)).toBeLessThanOrEqual(10)
    expect(Effect.runSync(FiberMap.size(map))).toBe(0)
    await Effect.runPromise(Scope.close(scope, Exit.void))
  })
})

describe("Effect keeps nothing of a child that has ended, in the fiber that forked it and goes on", () => {
  // As a scenario of `rehearse` runs its commands, one after another.
  const ran = Effect.fnUntraced(function*(count: number) {
    const refs: Array<WeakRef<object>> = []
    for (let index = 0; index < count; index++) {
      const fiber = yield* Effect.forkChild(Effect.andThen(Effect.yieldNow, Effect.sync(() => ({ index }))), {
        startImmediately: true
      })
      refs.push(new WeakRef(fiber))
      yield* Fiber.await(fiber)
    }
    return refs
  })

  test("of a thousand children ended, a few collections leave a few at most", async () => {
    const left = await Effect.runPromise(
      Effect.flatMap(
        ran(1_000),
        (refs) => Effect.promise(async () => ({ made: refs.length, left: await leftAfterCollections(refs) }))
      )
    )
    expect(left.made).toBe(1_000)
    expect(left.left).toBeLessThanOrEqual(10)
  })
})

test("a HashMap that fromIterable makes of entries of another, in its order, iterates them in that order", () => {
  // Of one hash, all of them: where the hashes differ, they alone may give the order.
  class Id {
    readonly id: number
    constructor(id: number) {
      this.id = id
    }
    [Equal.symbol](that: Equal.Equal): boolean {
      return that instanceof Id && that.id === this.id
    }
    [Hash.symbol](): number {
      return 1
    }
  }
  const orderOf = (map: HashMap.HashMap<Id, number>) => Array.from(map, ([{ id }]) => id)
  for (const ids of [[1, 2, 3], [3, 1, 2], [2, 3, 1]]) {
    const map = HashMap.fromIterable(ids.map((id) => [new Id(id), id] as const))
    const order = orderOf(map)
    expect(orderOf(HashMap.fromIterable(map))).toEqual(order)
    expect(orderOf(HashMap.fromIterable(Array.from(map).filter(([, id]) => id !== 1))))
      .toEqual(order.filter((id) => id !== 1))
  }
})

describe("Scope.close dies with the defect of a finalizer that dies", () => {
  const closing = new Error("closing")

  const closed = (exit: Exit.Exit<unknown, unknown>, fill: (scope: Scope.Scope) => Effect.Effect<void>) =>
    Effect.runPromiseExit(Effect.gen(function*() {
      const scope = yield* Scope.make()
      yield* fill(scope)
      return yield* Scope.close(scope, exit)
    }))

  const dies = (scope: Scope.Scope) => Scope.addFinalizer(scope, Effect.die(closing))

  test("closed with a success", async () => {
    expect(described(await closed(Exit.void, dies))).toContainEqual(["Die", closing])
  })

  test("closed with a defect", async () => {
    expect(described(await closed(Exit.die("own"), dies))).toContainEqual(["Die", closing])
  })

  test("of a scope forked from it", async () => {
    const exit = await closed(Exit.void, (scope) => Effect.flatMap(Scope.fork(scope), dies))
    expect(described(exit)).toContainEqual(["Die", closing])
  })
})
