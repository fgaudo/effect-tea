// The timer, the stopwatch and the clock of `pages` where a wait does not last what it asks. A wait of a page ends when
// the browser chooses, however short it is: Chromium wakes a hidden tab at most once a second, and once a minute after a
// while. And the system clock may be set while the page waits.
import { applyAll, drive } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import { list, type Message } from "./list/list.ts"
import type * as Stopwatch from "./list/stopwatch.ts"
import { app, type ViewModel } from "./pages/app.ts"
import { Bell, Phase, timer, update } from "./timer/timer.ts"

const anHour = 3_600_000

/**
 * A clock that stands still, whatever waits on it, until `wake` says that the browser wakes the page: it then ends the
 * waits that are due, and no other.
 */
const lateClock = () => {
  let wall = 10 * anHour
  let monotonic = 0
  let waiting: ReadonlyArray<Readonly<{ due: number; fire: () => void }>> = []
  const wallNanos = () => BigInt(wall) * 1_000_000n
  const monotonicNanos = () => BigInt(monotonic) * 1_000_000n
  const clock: Clock.Clock = {
    currentTimeMillisUnsafe: () => wall,
    currentTimeMillis: Effect.sync(() => wall),
    currentTimeNanosUnsafe: wallNanos,
    currentTimeNanos: Effect.sync(wallNanos),
    monotonicTimeNanosUnsafe: monotonicNanos,
    monotonicTimeNanos: Effect.sync(monotonicNanos),
    sleep: (duration) =>
      Effect.callback<void>((resume) => {
        waiting = [...waiting, { due: monotonic + Duration.toMillis(duration), fire: () => resume(Effect.void) }]
      })
  }
  return {
    provide: Effect.provideService(Clock.Clock, clock),
    /** Once the page waits for its next wake. */
    asleep: Effect.gen(function*() {
      while (waiting.length === 0) yield* Effect.yieldNow
    }),
    /** The browser wakes the page, `millis` after the last wake, the system clock set by `set` meanwhile. */
    wake: (millis: number, set = 0) =>
      Effect.sync(() => {
        monotonic += millis
        wall += millis + set
        const woken = waiting.filter(({ due }) => due <= monotonic)
        waiting = waiting.filter(({ due }) => due > monotonic)
        for (const { fire } of woken) fire()
      })
  }
}

type Wake = readonly [millis: number, set?: number]

/** What a timer shows after the wakes given, from the phase given: one that is set is started first. */
const timerAfter = (phase: Phase, wakes: ReadonlyArray<Wake>, minutes = 1): Promise<string> => {
  const { asleep, provide, wake } = lateClock()
  return Effect.runPromise(
    drive(
      { ...timer, init: { state: { minutes, phase } } },
      Effect.fnUntraced(function*(driver) {
        if (phase._tag === "Setting") {
          yield* driver.send((viewModel) => viewModel._tag === "Setting" ? Opt.some(viewModel.start) : Opt.none())
        }
        yield* asleep
        for (const [millis, set] of wakes) {
          yield* wake(millis, set)
          // The page is done with this wake once the timer has ended, or waits for the next one.
          yield* Effect.raceFirst(
            driver.waitFor((viewModel) => viewModel._tag === "Finished" ? Opt.some(undefined) : Opt.none()),
            asleep
          )
        }
        const shown = yield* driver.viewModel
        return shown._tag === "Running" ? `${shown.secondsLeft} seconds left` : shown._tag
      })
    ).pipe(Effect.provideService(Bell, Bell.of({ ring: Effect.void })), provide)
  )
}

const to = (id: number, message: Stopwatch.Message): Message => ({ _tag: "Stopwatch", id, message })

/** The seconds that a stopwatch just started shows after the wakes given. */
const stopwatchAfter = (wakes: ReadonlyArray<Wake>): Promise<number | undefined> => {
  const { asleep, provide, wake } = lateClock()
  return Effect.runPromise(
    drive(
      list,
      Effect.fnUntraced(function*(driver) {
        yield* driver.send((viewModel) => Opt.some(viewModel.add))
        yield* driver.send(({ stopwatches: [first] }) =>
          first === undefined
            ? Opt.none()
            : Opt.flatMap(
              first.viewModel.controls,
              ({ watch }) => watch._tag === "Stopped" ? Opt.some(to(first.id, watch.start)) : Opt.none()
            )
        )
        yield* asleep
        for (const [millis, set] of wakes) {
          yield* wake(millis, set)
          // The page is done with this wake once it waits for the next one.
          yield* asleep
        }
        return (yield* driver.viewModel).stopwatches[0]?.viewModel.seconds
      })
    ).pipe(provide)
  )
}

describe("a timer of one minute", () => {
  test("is done once a minute has gone by, in a hidden tab that is woken once", async () => {
    expect(await timerAfter(Phase.Setting(), [[60_000]])).toBe("Finished")
  })

  test("goes on as it was where the system clock is set back by an hour", async () => {
    expect(await timerAfter(Phase.Setting(), [[10_000], [1000, -anHour]])).toBe("49 seconds left")
  })

  test("goes on as it was where the system clock is set forward by an hour", async () => {
    expect(await timerAfter(Phase.Setting(), [[10_000], [1000, anHour]])).toBe("49 seconds left")
  })

  test("goes on from the seconds left of a saved state", async () => {
    expect(await timerAfter(Phase.Running({ secondsLeft: 30 }), [[1000]])).toBe("29 seconds left")
  })

  test("loses no part of a second of its waits, and shows whole seconds", async () => {
    expect(await timerAfter(Phase.Setting(), Array.from({ length: 20 }, () => [1449]))).toBe("31 seconds left")
  })

  test("goes on while the second left is not over by half", async () => {
    expect(await timerAfter(Phase.Setting(), [[59_400]])).toBe("1 seconds left")
  })

  // Firefox ends a wait up to a millisecond early: what is left after the sixtieth tick is not one more second.
  test("is done at its sixtieth tick, though each came a millisecond early", () => {
    const ticks = Array.from({ length: 60 }, () => ({ _tag: "Ticked", seconds: 0.999 }) as const)
    const { state } = applyAll(update, ticks, { minutes: 1, phase: Phase.Running({ secondsLeft: 60 }) })
    expect(state.phase).toEqual(Phase.Finished())
  })
})

test("a timer of one hour counts a wait of ten minutes whole", async () => {
  expect(await timerAfter(Phase.Setting(), [[600_000]], 60)).toBe("3000 seconds left")
})

describe("a running stopwatch", () => {
  test("shows the minute that has gone by, in a hidden tab that is woken once", async () => {
    expect(await stopwatchAfter([[60_000]])).toBe(60)
  })

  test("loses no part of a second of its waits, and shows whole seconds", async () => {
    expect(await stopwatchAfter(Array.from({ length: 20 }, () => [1449]))).toBe(29)
  })

  test("counts a wait of ten minutes whole", async () => {
    expect(await stopwatchAfter([[600_000]])).toBe(600)
  })

  test("goes on as it was where the system clock is set back by an hour", async () => {
    expect(await stopwatchAfter([[10_000], [1000, -anHour]])).toBe(11)
  })
})

test("the clock of a page shows the time as it starts, then at each wake, late or with the system clock set", async () => {
  const { asleep, provide, wake } = lateClock()
  const timeOf = ({ page }: ViewModel) => page._tag === "Clock" ? page.viewModel.time : undefined
  const shown = await Effect.runPromise(
    drive(
      app,
      Effect.fnUntraced(function*(driver) {
        yield* asleep
        const times = [timeOf(yield* driver.viewModel)]
        for (const [millis, set] of [[1000], [60_000], [1000, -anHour]] satisfies ReadonlyArray<Wake>) {
          yield* wake(millis, set)
          yield* asleep
          times.push(timeOf(yield* driver.viewModel))
        }
        return times
      })
    ).pipe(provide)
  )
  expect(shown).toEqual([
    "1970-01-01T10:00:00.000Z",
    "1970-01-01T10:00:01.000Z",
    "1970-01-01T10:01:01.000Z",
    "1970-01-01T09:01:02.000Z"
  ])
})
