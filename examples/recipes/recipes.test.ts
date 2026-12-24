// The recipes of the guide's "Recipes", each checked on what the page says of it. Those drawn with React are in
// `view.test.tsx`.
import { reject, type Update } from "@fgaudo/effect-tea"
import { applyAll, dispatchViolations, drive, rehearse } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Channel from "effect/Channel"
import * as Clock from "effect/Clock"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import * as TestClock from "effect/testing/TestClock"
import * as fc from "fast-check"
import { copying } from "./notice.ts"
import { type Cursor, type Filter, Orders, orders, Rest } from "./orders.ts"
import { reservation, Seat, Seats } from "./reservation.ts"
import { Disk, startNotes } from "./restart.ts"
import { Catalogue, Results, search } from "./search.ts"
import { star, Stars } from "./star.ts"

/** What a subscription sends, its last message too, and how long it took, in milliseconds. */
const heard = <Message, R>(subscription: Channel.Channel<Message, never, Message, unknown, unknown, unknown, R>) =>
  Effect.gen(function*() {
    const started = yield* Clock.currentTimeMillis
    const listening = yield* Effect.forkChild(
      Channel.runCollect(subscription.pipe(Channel.concatWith(Channel.succeed)))
    )
    // Time moves on until the subscription has ended.
    const moving = yield* Effect.forkChild(
      Effect.forever(TestClock.adjust("100 millis").pipe(Effect.andThen(Effect.yieldNow)))
    )
    const sent = yield* Fiber.join(listening)
    const ended = yield* Clock.currentTimeMillis
    yield* Fiber.interrupt(moving)
    return { sent, millis: ended - started }
  })

describe("a search that waits for the last key", () => {
  const typed = (value: string) => ({ _tag: "TextTyped", value }) as const

  test("each text has a key of its own, and a blank one, or one answered, has none", () => {
    const { state: first } = applyAll(search.update, [typed("te")], search.init.state)
    const { state: second } = applyAll(search.update, [typed("tea")], first)
    expect([first, second].map(search.subscriptions)).toEqual([[{ text: "te" }], [{ text: "tea" }]])
    const found = { _tag: "SearchEnded", results: Results.Found({ names: ["Green tea"] }) } as const
    const { state: answered } = applyAll(search.update, [found], second)
    expect(search.subscriptions(answered)).toEqual([])
    expect(search.makeModel(answered).results).toEqual(Results.Found({ names: ["Green tea"] }))
    expect(search.subscriptions(applyAll(search.update, [typed(" ")], answered).state)).toEqual([])
  })

  test("asks once the wait is over, and its answer, or its failure, is its last message", async () => {
    const asked: Array<string> = []
    const catalogue = Catalogue.of({
      find: (text) =>
        Effect.suspend(() => {
          asked.push(text)
          return text === "tea" ? Effect.succeed(["Green tea"]) : Effect.fail("Unreachable" as const)
        })
    })
    const [found, failed] = await Effect.runPromise(
      Effect.all([heard(search.listen({ text: "tea" })), heard(search.listen({ text: "?" }))]).pipe(
        Effect.provideService(Catalogue, catalogue),
        Effect.provide(TestClock.layer())
      )
    )
    expect(found.sent).toEqual([{ _tag: "SearchEnded", results: Results.Found({ names: ["Green tea"] }) }])
    expect(found.millis).toBeGreaterThanOrEqual(300)
    expect(failed.sent).toEqual([{ _tag: "SearchEnded", results: Results.Failed() }])
    expect(asked).toEqual(["tea", "?"])
  })

  test("as it runs, keys typed one after the other ask once, for the last text", async () => {
    const asked: Array<string> = []
    const catalogue = Catalogue.of({ find: (text) => Effect.sync(() => (asked.push(text), [text])) })
    const shown = await Effect.runPromise(
      drive(
        search,
        Effect.fnUntraced(function*(driver) {
          for (const value of ["t", "te", "tea"]) {
            yield* driver.send((model) => Opt.some({ ...model.typed, value }))
            // Less than the wait: the subscription of this text has started, and is stopped by the next.
            yield* TestClock.adjust("100 millis")
          }
          return yield* Effect.raceFirst(
            driver.waitFor(({ results }) => results._tag === "Found" ? Opt.some(results.names) : Opt.none()),
            Effect.forever(TestClock.adjust("100 millis").pipe(Effect.andThen(Effect.yieldNow)))
          )
        })
      ).pipe(Effect.provideService(Catalogue, catalogue), Effect.provide(TestClock.layer()))
    )
    expect({ asked, shown }).toEqual({ asked: ["tea"], shown: ["tea"] })
  })
})

describe("a notice that goes by itself", () => {
  const copied = { _tag: "CopyClicked" } as const

  test("a second notice has another key, so its time starts anew", () => {
    const { state: first } = applyAll(copying.update, [copied], copying.init.state)
    const { state: second } = applyAll(copying.update, [copied], first)
    expect([first, second].map(copying.subscriptions)).toEqual([[{ notice: 1 }], [{ notice: 2 }]])
  })

  test("a click that closes a notice does not close the one shown since", () => {
    const { state } = applyAll(copying.update, [copied, copied], copying.init.state)
    expect(copying.update({ _tag: "CloseClicked", id: 1 })(state)).toBe(reject)
  })

  test("goes as its time ends, or as the user closes it, and has no key then", async () => {
    const { millis, sent } = await Effect.runPromise(
      heard(copying.listen({ notice: 1 })).pipe(Effect.provide(TestClock.layer()))
    )
    expect(millis).toBeGreaterThanOrEqual(3000)
    for (const message of [...sent, { _tag: "CloseClicked", id: 1 } as const]) {
      const { state } = applyAll(copying.update, [copied, message], copying.init.state)
      expect(state.notice).toEqual(Opt.none())
      expect(copying.subscriptions(state)).toEqual([])
    }
  })
})

describe("a change shown before its answer", () => {
  const clicked = { _tag: "StarClicked" } as const

  test("is shown at once, and taken back where the save fails", () => {
    const { commands, state } = applyAll(star.update, [clicked], star.init.state)
    expect(star.makeModel(state).starred).toBe(true)
    expect(commands).toEqual([{ _tag: "Save", starred: true }])
    const { state: failed } = applyAll(star.update, [{ _tag: "SaveFailed" }], state)
    expect(star.makeModel(failed)).toMatchObject({ starred: false, failed: true })
  })

  test("a save that fails once the user wants the other value is followed by another, and nothing is said", () => {
    const { commands, state } = applyAll(star.update, [clicked, clicked, { _tag: "SaveFailed" }], star.init.state)
    expect(commands).toEqual([{ _tag: "Save", starred: true }, { _tag: "Save", starred: false }])
    expect(star.makeModel(state)).toMatchObject({ starred: false, failed: false })
  })

  test("two saves that fail, one after the other, leave the star as the server confirmed it", () => {
    const failed = { _tag: "SaveFailed" } as const
    const { state } = applyAll(star.update, [clicked, clicked, failed, failed], star.init.state)
    expect(star.makeModel(state)).toMatchObject({ starred: false, failed: true })
  })

  // A save that is lost reaches the server, and its answer does not come back.
  test("whatever the clicks and answers, the star is the one the server holds, or a save is said to fail", async () => {
    const act = fc.constantFrom("Click", "Works", "Fails", "Lost")
    await fc.assert(fc.property(fc.array(act), async (acts) => {
      let server = false
      let confirmed = false
      let how = "Works"
      const stars = Stars.of({
        set: (starred) =>
          Effect.suspend(() => {
            if (how !== "Fails") server = starred
            if (how === "Works") confirmed = starred
            return how === "Works" ? Effect.void : Effect.fail("Unreachable" as const)
          })
      })
      await Effect.runPromise(
        rehearse(
          star,
          Effect.fnUntraced(function*(rehearsal) {
            for (const act of acts) {
              const pending = (yield* rehearsal.pending).length
              expect(pending).toBeLessThanOrEqual(1)
              how = act
              if (act === "Click") yield* rehearsal.send((model) => Opt.some(model.click))
              else if (pending === 1) yield* rehearsal.run(() => true)
            }
            how = "Works"
            yield* rehearsal.runAll
            const model = yield* rehearsal.model
            if (!model.failed) return expect(model.starred).toBe(server)
            expect(model.starred).toBe(confirmed)
            // The user tries again, and the two agree whatever the server held.
            yield* rehearsal.send((model) => Opt.some(model.click))
            yield* rehearsal.runAll
            expect(yield* rehearsal.model).toMatchObject({ starred: server, failed: false })
          })
        ).pipe(Effect.provideService(Stars, stars))
      )
    }))
  })
})

describe("the pages of a list", () => {
  const pageOf = (filter: Filter, from: Cursor) =>
    Opt.isNone(from)
      ? { orders: [`${filter} 1`, `${filter} 2`], next: Opt.some("2") }
      : { orders: [`${filter} 3`], next: Opt.none() }

  test("follow one another, to the last", async () => {
    const service = Orders.of({ page: (filter, from) => Effect.sync(() => pageOf(filter, from)) })
    const model = await Effect.runPromise(
      drive(
        orders,
        Effect.fnUntraced(function*(driver) {
          yield* driver.send((model) => model.more)
          return yield* driver.waitFor((model) => model.rest === "End" ? Opt.some(model) : Opt.none())
        })
      ).pipe(Effect.provideService(Orders, service))
    )
    expect(model.orders).toEqual(["Open 1", "Open 2", "Open 3"])
    expect(model.more).toEqual(Opt.none())
  })

  test("a page of the filter before is not shown under the one picked since", async () => {
    const model = await Effect.runPromise(Effect.gen(function*() {
      const asked = yield* Deferred.make<void>()
      const stopped = yield* Deferred.make<void>()
      const service = Orders.of({
        // The page of the open orders never comes: its request is stopped as the filter changes.
        page: (filter, from) =>
          filter === "Closed"
            ? Effect.succeed(pageOf(filter, from))
            : Deferred.succeed(asked, undefined).pipe(
              Effect.andThen(Effect.never),
              Effect.onInterrupt(() => Deferred.succeed(stopped, undefined))
            )
      })
      return yield* drive(
        orders,
        Effect.fnUntraced(function*(driver) {
          yield* Deferred.await(asked)
          yield* driver.send((model) => Opt.some(model.other))
          yield* Deferred.await(stopped)
          return yield* driver.waitFor((model) => model.rest === "More" ? Opt.some(model) : Opt.none())
        })
      ).pipe(Effect.provideService(Orders, service))
    }))
    expect(model.orders).toEqual(["Closed 1", "Closed 2"])
  })

  test("a request that fails is a failure, and not the end of the list", async () => {
    const service = Orders.of({ page: () => Effect.fail("Unreachable" as const) })
    const { sent } = await Effect.runPromise(
      heard(orders.listen({ filter: "Open", from: Opt.none() })).pipe(
        Effect.provideService(Orders, service),
        Effect.provide(TestClock.layer())
      )
    )
    expect(sent).toEqual([{ _tag: "LoadFailed" }])
  })

  test("a page that failed is asked for again from where it was", () => {
    const loaded = { _tag: "Loaded", page: pageOf("Open", Opt.none()) } as const
    const { state: failed } = applyAll(
      orders.update,
      [loaded, { _tag: "MoreClicked" }, { _tag: "LoadFailed" }],
      orders.init.state
    )
    expect(failed).toMatchObject({ orders: ["Open 1", "Open 2"], rest: Rest.Failed({ from: Opt.some("2") }) })
    const { state } = applyAll(orders.update, [{ _tag: "MoreClicked" }], failed)
    expect(orders.subscriptions(state)).toEqual([{ filter: "Open", from: Opt.some("2") }])
  })
})

describe("a program started again after a crash", () => {
  test("goes on from the last state, and asks again for the save that was under way", async () => {
    const written: Array<string> = []
    const first = startNotes({ state: { text: "", isSaving: false } })
    // The disk has a bug, which ends the first run while it saves.
    const crashed = Effect.runPromiseExit(
      Effect.provideService(first.run, Disk, Disk.of({ write: () => Effect.die(new Error("a bug of the disk")) }))
    )
    first.app.dispatch({ _tag: "TextTyped", value: "Milk" })
    first.app.dispatch({ _tag: "SaveClicked" })
    const exit = await crashed
    expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true)
    const { app, run } = startNotes(first.again())
    expect(app.model()).toEqual({ _tag: "Saving", text: "Milk" })
    const saved = new Promise<void>((resolve) => app.subscribe(resolve))
    const fiber = Effect.runFork(
      Effect.provideService(run, Disk, Disk.of({ write: (text) => Effect.sync(() => void written.push(text)) }))
    )
    await saved
    await Effect.runPromise(Fiber.interrupt(fiber))
    expect(written).toEqual(["Milk"])
    expect(app.model()).toMatchObject({ _tag: "Open", text: "Milk" })
  })

  test("asks for nothing where nothing was under way", () => {
    const { again, app } = startNotes({ state: { text: "", isSaving: false } })
    app.dispatch({ _tag: "TextTyped", value: "Milk" })
    expect(again()).toEqual({ state: { text: "Milk", isSaving: false }, commands: [] })
    // The step it was started from counts too, where no message came.
    expect(startNotes({ state: { text: "Tea", isSaving: true } }).again()).toEqual({
      state: { text: "Tea", isSaving: true },
      commands: [{ _tag: "Save", text: "Tea" }]
    })
  })
})

describe("a command that takes too long, and whose late answer matters", () => {
  test("a seat that comes after its wait, or in the place of another, is given up", async () => {
    let next = 0
    const givenUp: Array<string> = []
    const seats = Seats.of({
      reserve: Effect.sync(() => `seat ${++next}`),
      giveUp: (id) => Effect.sync(() => void givenUp.push(id))
    })
    const model = await Effect.runPromise(
      rehearse(
        reservation,
        Effect.fnUntraced(function*(rehearsal) {
          const reserve = rehearsal.send((model) => model._tag === "None" ? Opt.some(model.reserve) : Opt.none())
          yield* reserve
          yield* rehearsal.hear(() => true, { _tag: "WaitEnded" })
          expect(yield* rehearsal.model).toMatchObject({ _tag: "None", failed: true })
          yield* reserve
          // The first answer comes while the second is awaited, and is not taken for it.
          yield* rehearsal.run((command) => command._tag === "Reserve" && command.attempt === 1)
          expect((yield* rehearsal.model)._tag).toBe("Reserving")
          yield* rehearsal.runAll
          return yield* rehearsal.model
        })
      ).pipe(Effect.provideService(Seats, seats))
    )
    expect(model).toMatchObject({ _tag: "Reserved", id: "seat 2" })
    expect(givenUp).toEqual(["seat 1"])
  })

  test("a wait lasts 15 seconds", async () => {
    const { millis, sent } = await Effect.runPromise(
      heard(reservation.listen({ attempt: 1 })).pipe(Effect.provide(TestClock.layer()))
    )
    expect(sent).toEqual([{ _tag: "WaitEnded" }])
    expect(millis).toBeGreaterThanOrEqual(15_000)
  })

  test("a request that fails ends the wait at once", async () => {
    const seats = Seats.of({ reserve: Effect.fail("Unreachable"), giveUp: () => Effect.void })
    const model = await Effect.runPromise(
      rehearse(
        reservation,
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.send((model) => model._tag === "None" ? Opt.some(model.reserve) : Opt.none())
          yield* rehearsal.runAll
          return yield* rehearsal.model
        })
      ).pipe(Effect.provideService(Seats, seats))
    )
    expect(model).toMatchObject({ _tag: "None", failed: true })
  })

  test("a failure that comes after its wait says nothing of the attempt that follows", () => {
    const { state } = applyAll(
      reservation.update,
      [{ _tag: "ReserveClicked" }, { _tag: "WaitEnded" }, { _tag: "ReserveClicked" }],
      reservation.init.state
    )
    expect(state.seat).toEqual(Seat.Reserving({ attempt: 2 }))
    expect(reservation.update({ _tag: "ReserveFailed", attempt: 1 })(state)).toBe(reject)
  })
})

describe("the models hold what update accepts, all of it, and each acts once when sent twice", () => {
  /** What is wrong in the state that `messages` make: `held` reads the messages of its model. */
  const wrong = <State, Model, Message, Command>(
    program: Readonly<
      { init: { state: State }; update: Update<State, Message, Command>; makeModel: (state: State) => Model }
    >,
    messages: ReadonlyArray<Message>,
    held: (model: Model) => ReadonlyArray<Message>,
    candidates: ReadonlyArray<Message>,
    repeatable: (message: Message) => boolean = () => false
  ) => {
    const { state } = applyAll(program.update, messages, program.init.state)
    return dispatchViolations(program.update, { state, held: held(program.makeModel(state)), candidates, repeatable })
  }

  test("the notice", () => {
    const clicks = [{ _tag: "CopyClicked" }, { _tag: "CloseClicked", id: 1 }] as const
    for (const messages of [[], [clicks[0]]]) {
      expect(wrong(
        copying,
        messages,
        ({ copy, notice }) => [copy, ...Opt.toArray(notice).map(({ close }) => close)],
        clicks,
        ({ _tag }) => _tag === "CopyClicked"
      )).toEqual([])
    }
  })

  test("the star", () => {
    // A second click takes the first back.
    expect(wrong(star, [], ({ click }) => [click], [{ _tag: "StarClicked" }], () => true)).toEqual([])
  })

  test("the pages of a list", () => {
    const candidates = [
      { _tag: "MoreClicked" },
      { _tag: "FilterPicked", filter: "Open" },
      { _tag: "FilterPicked", filter: "Closed" }
    ] as const
    const loaded = (next: Cursor) => ({ _tag: "Loaded", page: { orders: ["1"], next } }) as const
    for (
      const messages of [[], [loaded(Opt.some("2"))], [loaded(Opt.none())], [{ _tag: "LoadFailed" }]] as const
    ) {
      expect(wrong(orders, messages, ({ more, other }) => [...Opt.toArray(more), other], candidates)).toEqual([])
    }
  })

  test("the reservation", () => {
    const reserve = { _tag: "ReserveClicked" } as const
    for (const messages of [[], [reserve], [reserve, { _tag: "Reserved", attempt: 1, id: "1A" }]] as const) {
      expect(wrong(
        reservation,
        messages,
        (model) => model._tag === "None" ? [model.reserve] : model._tag === "Reserved" ? [model.giveUp] : [],
        [reserve, { _tag: "GiveUpClicked" }]
      )).toEqual([])
    }
  })
})
