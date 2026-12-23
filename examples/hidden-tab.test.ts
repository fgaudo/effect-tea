// The timer and the stopwatch in a hidden tab, which the browser wakes late: a wait of the page ends when the browser
// chooses, however short it is. Chromium wakes one at most once a second, and once a minute from some five
// minutes on.
import { drive } from "@fgaudo/effect-tea/testing"
import { expect, test } from "bun:test"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import { list, type Message } from "./list/list.ts"
import type * as Stopwatch from "./list/stopwatch.ts"
import { Bell, Phase, timer } from "./timer/timer.ts"

/** A clock that stands still, whatever waits on it, until `wake` says that the browser wakes the page. */
const lateClock = () => {
  let now = 0
  let waiting: ReadonlyArray<() => void> = []
  const nanos = () => BigInt(now) * 1_000_000n
  const clock: Clock.Clock = {
    currentTimeMillisUnsafe: () => now,
    currentTimeMillis: Effect.sync(() => now),
    currentTimeNanosUnsafe: nanos,
    currentTimeNanos: Effect.sync(nanos),
    monotonicTimeNanosUnsafe: nanos,
    monotonicTimeNanos: Effect.sync(nanos),
    sleep: () =>
      Effect.callback<void>((resume) => {
        waiting = [...waiting, () => resume(Effect.void)]
      })
  }
  return {
    provide: Effect.provideService(Clock.Clock, clock),
    /** Once the page waits for its next wake. */
    asleep: Effect.gen(function*() {
      while (waiting.length === 0) yield* Effect.yieldNow
    }),
    /** The browser wakes the page, `millis` after the last wake. */
    wake: (millis: number) =>
      Effect.sync(() => {
        now += millis
        const woken = waiting
        waiting = []
        for (const fire of woken) fire()
      })
  }
}

test.failing("a timer of one minute is done once a minute has gone by, in a hidden tab that is woken once", async () => {
  const { asleep, provide, wake } = lateClock()
  const shown = await Effect.runPromise(
    drive(
      { ...timer, init: { state: { minutes: 1, phase: Phase.Setting() } } },
      Effect.fnUntraced(function*(driver) {
        yield* driver.send((model) => model._tag === "Setting" ? Opt.some(model.start) : Opt.none())
        yield* asleep
        yield* wake(60_000)
        // The page is done with this wake once the timer has ended, or waits for the next one.
        yield* Effect.raceFirst(
          driver.waitFor((model) => model._tag === "Finished" ? Opt.some(undefined) : Opt.none()),
          asleep
        )
        return yield* driver.model
      })
    ).pipe(Effect.provideService(Bell, Bell.of({ ring: Effect.void })), provide)
  )
  expect(shown._tag === "Running" ? `${shown.secondsLeft} seconds left` : shown._tag).toBe("Finished")
})

const to = (id: number, message: Stopwatch.Message): Message => ({ _tag: "Stopwatch", id, message })

test.failing("a running stopwatch shows the minute that has gone by, in a hidden tab that is woken once", async () => {
  const { asleep, provide, wake } = lateClock()
  const seconds = await Effect.runPromise(
    drive(
      list,
      Effect.fnUntraced(function*(driver) {
        yield* driver.send((model) => Opt.some(model.add))
        yield* driver.send(({ stopwatches: [first] }) =>
          first === undefined
            ? Opt.none()
            : Opt.flatMap(
              first.model.controls,
              ({ watch }) => watch._tag === "Stopped" ? Opt.some(to(first.id, watch.start)) : Opt.none()
            )
        )
        yield* asleep
        yield* wake(60_000)
        // The page is done with this wake once it waits for the next one.
        yield* asleep
        return (yield* driver.model).stopwatches[0]?.model.seconds
      })
    ).pipe(provide)
  )
  expect(seconds).toBe(60)
})
