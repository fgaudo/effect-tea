// The recipes of the guide's "Recipes", each checked on what the page says of it. Those drawn with React are in
// `view.test.tsx`.
import { forwardTo, InvariantDefect, reject, start, type Update } from "@fgaudo/effect-tea"
import { replay } from "@fgaudo/effect-tea/recorder"
import { applyAll, dispatchViolations, drive, rehearse } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Channel from "effect/Channel"
import * as Clock from "effect/Clock"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import * as TestClock from "effect/testing/TestClock"
import * as fc from "fast-check"
import { again as seatless, type Client, seatsOf } from "./booking.tsx"
import { copying } from "./notice.ts"
import { type Cursor, type Filter, Orders, orders, Rest } from "./orders.ts"
import { type Outcome, payment, State as Payment, Till } from "./payment.ts"
import { panel, Store } from "./recorded.tsx"
import { reservation, Seat, Seats } from "./reservation.ts"
import { Disk, type Name, Note, note, notes, recorder, startNotes } from "./restart.ts"
import { Catalogue, Results, search } from "./search.ts"
import { Save, star, Stars } from "./star.ts"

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
    expect(search.makeViewModel(answered).results).toEqual(Results.Found({ names: ["Green tea"] }))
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
            yield* driver.send((viewModel) => Opt.some({ ...viewModel.typed, value }))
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

  test("a second notice has another key", () => {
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
  const clicked = (starred: boolean) => ({ _tag: "StarClicked", starred }) as const

  test("is shown at once, and taken back where the save fails", () => {
    const { commands, state } = applyAll(star.update, [clicked(true)], star.init.state)
    expect(star.makeViewModel(state).starred).toBe(true)
    expect(commands).toEqual([{ _tag: "Save", starred: true }])
    const { state: failed } = applyAll(star.update, [{ _tag: "SaveFailed" }], state)
    expect(star.makeViewModel(failed)).toMatchObject({ starred: false, failed: true })
  })

  const saves = (...starred: ReadonlyArray<boolean>) => starred.map((starred) => ({ _tag: "Save", starred }) as const)

  test("a click made during a save is saved as that save ends", () => {
    const { commands, state } = applyAll(
      star.update,
      [clicked(true), clicked(false), { _tag: "Saved" }],
      star.init.state
    )
    expect(commands).toEqual(saves(true, false))
    expect(star.makeViewModel(state)).toMatchObject({ starred: false, failed: false })
    // The server has confirmed the first by then: the star goes back to it.
    const { state: failed } = applyAll(star.update, [{ _tag: "SaveFailed" }], state)
    expect(star.makeViewModel(failed)).toMatchObject({ starred: true, failed: true })
  })

  test("a save that fails once the user wants the other value is followed by another, and nothing is said", () => {
    const { commands, state } = applyAll(
      star.update,
      [clicked(true), clicked(false), { _tag: "SaveFailed" }],
      star.init.state
    )
    expect(commands).toEqual(saves(true, false))
    expect(star.makeViewModel(state)).toMatchObject({ starred: false, failed: false })
  })

  test("two saves that fail, one after the other, leave the star as the server confirmed it", () => {
    const failed = { _tag: "SaveFailed" } as const
    const { state } = applyAll(star.update, [clicked(true), clicked(false), failed, failed], star.init.state)
    expect(star.makeViewModel(state)).toMatchObject({ starred: false, failed: true })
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
              if (act === "Click") yield* rehearsal.send((viewModel) => Opt.some(viewModel.click))
              else if (pending === 1) yield* rehearsal.run(() => true)
            }
            how = "Works"
            yield* rehearsal.runAll
            const viewModel = yield* rehearsal.viewModel
            if (!viewModel.failed) return expect(viewModel.starred).toBe(server)
            expect(viewModel.starred).toBe(confirmed)
            // The user tries again, and the two agree whatever the server held.
            yield* rehearsal.send((viewModel) => Opt.some(viewModel.click))
            yield* rehearsal.runAll
            expect(yield* rehearsal.viewModel).toMatchObject({ starred: server, failed: false })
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
    const viewModel = await Effect.runPromise(
      drive(
        orders,
        Effect.fnUntraced(function*(driver) {
          yield* driver.send((viewModel) => viewModel.more)
          return yield* driver.waitFor((viewModel) => viewModel.rest === "End" ? Opt.some(viewModel) : Opt.none())
        })
      ).pipe(Effect.provideService(Orders, service))
    )
    expect(viewModel.orders).toEqual(["Open 1", "Open 2", "Open 3"])
    expect(viewModel.more).toEqual(Opt.none())
  })

  test("a page of the filter before is not shown under the one picked since", async () => {
    const viewModel = await Effect.runPromise(Effect.gen(function*() {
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
          yield* driver.send((viewModel) => Opt.some(viewModel.other))
          yield* Deferred.await(stopped)
          return yield* driver.waitFor((viewModel) => viewModel.rest === "More" ? Opt.some(viewModel) : Opt.none())
        })
      ).pipe(Effect.provideService(Orders, service))
    }))
    expect(viewModel.orders).toEqual(["Closed 1", "Closed 2"])
  })

  test("the rows of the filter before are gone as another is picked", () => {
    const loaded = { _tag: "Loaded", page: pageOf("Open", Opt.none()) } as const
    const { state } = applyAll(orders.update, [loaded, { _tag: "FilterPicked", filter: "Closed" }], orders.init.state)
    expect(orders.makeViewModel(state)).toMatchObject({ orders: [], rest: "Loading" })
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
    expect(orders.makeViewModel(failed).rest).toBe("Failed")
    const { state } = applyAll(orders.update, [{ _tag: "MoreClicked" }], failed)
    expect(orders.subscriptions(state)).toEqual([{ filter: "Open", from: Opt.some("2") }])
  })
})

describe("a payment that starts once it is saved", () => {
  /** Plays the program until nothing is left to answer, and gives its last view model and the calls of the till. */
  const played = async ({ isSaved = false, outcome = "Paid", ...till }: {
    isSaved?: boolean
    outcome?: Outcome
    save?: Effect.Effect<void, "NotSaved">
    pay?: Effect.Effect<Outcome, "AnswerLost">
  }) => {
    const calls: Array<string> = []
    const called = <A, E>(name: string, answer: Effect.Effect<A, E>) => (order: string) =>
      Effect.suspend(() => {
        calls.push(`${name} ${order}`)
        return answer
      })
    const service = Till.of({
      save: called("save", till.save ?? Effect.void),
      pay: called("pay", till.pay ?? Effect.succeed(outcome)),
      outcome: called("ask", Effect.succeed(outcome))
    })
    const viewModel = await Effect.runPromise(
      rehearse(
        payment,
        Effect.fnUntraced(function*(rehearsal) {
          if (!isSaved) {
            yield* rehearsal.send((viewModel) => viewModel._tag === "Ready" ? Opt.some(viewModel.pay) : Opt.none())
          }
          yield* rehearsal.runAll
          return yield* rehearsal.viewModel
        }),
        { flags: { order: "7", isSaved } }
      ).pipe(Effect.provideService(Till, service))
    )
    return { viewModel, calls }
  }
  const paid = { _tag: "Paid", order: "7" }
  const failed = { _tag: "Ready", order: "7", failed: true }

  test("a save that fails starts no payment, and the user is told", async () => {
    expect(await played({ save: Effect.fail("NotSaved") })).toMatchObject({ viewModel: failed, calls: ["save 7"] })
  })

  test("the payment follows the save, and may be refused", async () => {
    const calls = ["save 7", "pay 7"]
    expect(await played({})).toMatchObject({ viewModel: paid, calls })
    expect(await played({ outcome: "Refused" })).toMatchObject({ viewModel: failed, calls })
  })

  test("a payment whose answer is lost is asked about, and not taken for refused", async () => {
    const calls = ["save 7", "pay 7", "ask 7"]
    expect(await played({ pay: Effect.fail("AnswerLost") })).toMatchObject({ viewModel: paid, calls })
  })

  test("started again from a saved order, it asks what became of it, and does not pay again", async () => {
    expect(await played({ isSaved: true })).toMatchObject({ viewModel: paid, calls: ["ask 7"] })
    expect(await played({ isSaved: true, outcome: "Refused" })).toMatchObject({ viewModel: failed, calls: ["ask 7"] })
  })
})

describe("a program started again after a crash", () => {
  const send = (app: ReturnType<typeof startNotes>["app"], name: Name) => forwardTo(app.dispatch, "Note", name)
  const saving = (name: Name, text: string) => ({ name, note: { _tag: "Saving", text } })
  const open = (name: Name, text: string) => ({ name, note: { _tag: "Open", text } })

  test("goes on from its last state, and asks again for the save that a note was in, and for no other", async () => {
    const asked: Array<string> = []
    const first = startNotes(notes.init)
    const told = Promise.withResolvers<void>()
    first.app.subscribe(() => {
      if (first.app.viewModel().every(({ note }) => note._tag === "Open" && note.text !== "")) told.resolve()
    })
    // The disk has a bug, which ends the first run as it saves the note of the work.
    const write = (text: string) => {
      asked.push(text)
      return text === "Report" ? Effect.die(new Error("a bug of the disk")) : Effect.void
    }
    const crashed = Effect.runPromiseExit(Effect.provideService(first.run, Disk, Disk.of({ write })))
    send(first.app, "home")({ _tag: "TextTyped", value: "Milk" })
    send(first.app, "home")({ _tag: "SaveClicked" })
    send(first.app, "work")({ _tag: "TextTyped", value: "Report" })
    // The first is saved, and waits for nothing.
    await told.promise
    expect(first.again()).toEqual(Opt.none())
    send(first.app, "work")({ _tag: "SaveClicked" })
    const exit = await crashed
    const cause = Exit.isFailure(exit) ? exit.cause : Cause.empty
    expect(Cause.hasDies(cause)).toBe(true)
    expect(asked).toEqual(["Milk", "Report"])
    const again = Opt.getOrThrow(first.again())
    const save = { _tag: "Note", id: "work", command: { _tag: "Save", text: "Report" } }
    expect(again.commands).toMatchObject([save])
    // A replay runs no command, so it dies of nothing: the command that the run died in is among those with no answer.
    const played = () => replay(notes, Opt.getOrThrow(recorder.session(cause)))
    const died = { alike: true, died: Opt.none(), pending: [save] }
    expect(played()).toMatchObject(died)

    const written: Array<string> = []
    const { app, run } = startNotes(again)
    expect(app.viewModel()).toMatchObject([open("home", "Milk"), saving("work", "Report")])
    const saved = new Promise<void>((resolve) => app.subscribe(resolve))
    const fiber = Effect.runFork(
      Effect.provideService(run, Disk, Disk.of({ write: (text) => Effect.sync(() => void written.push(text)) }))
    )
    await saved
    await Effect.runPromise(Fiber.interrupt(fiber))
    expect(written).toEqual(["Report"])
    expect(app.viewModel()).toMatchObject([open("home", "Milk"), open("work", "Report")])
    // The session of the second run begins at the state that it was started from, and that of the crash is still there.
    const second = Opt.getOrThrow(recorder.latest())
    if (second._tag !== "FromState") throw new Error("the second session begins at no state")
    expect(Equal.equals(second.state, again.state)).toBe(true)
    expect(replay(notes, second)).toMatchObject({ alike: true, died: Opt.none() })
    expect(played()).toMatchObject(died)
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
    const viewModel = await Effect.runPromise(
      rehearse(
        reservation,
        Effect.fnUntraced(function*(rehearsal) {
          const reserve = rehearsal.send((viewModel) =>
            viewModel._tag === "None" ? Opt.some(viewModel.reserve) : Opt.none()
          )
          yield* reserve
          yield* rehearsal.hear(() => true, { _tag: "WaitEnded" })
          expect(yield* rehearsal.viewModel).toMatchObject({ _tag: "None", failed: true })
          yield* reserve
          // The first answer comes while the second is awaited, and is not taken for it.
          yield* rehearsal.run((command) => command._tag === "Reserve" && command.attempt === 1)
          expect((yield* rehearsal.viewModel)._tag).toBe("Reserving")
          yield* rehearsal.runAll
          return yield* rehearsal.viewModel
        })
      ).pipe(Effect.provideService(Seats, seats))
    )
    expect(viewModel).toMatchObject({ _tag: "Reserved", id: "seat 2" })
    expect(givenUp).toEqual(["seat 1"])
  })

  test("only a seat that is awaited has a wait, and one given up is no failure", () => {
    const reserving = [{ _tag: "ReserveClicked" }] as const
    const reserved = [...reserving, { _tag: "Reserved", attempt: 1, id: "1A" }] as const
    const states = [[], reserving, reserved, [...reserved, { _tag: "GiveUpClicked", id: "1A" } as const]].map(
      (messages) => applyAll(reservation.update, messages, reservation.init.state).state
    )
    expect(states.map(reservation.subscriptions)).toEqual([[], [{ attempt: 1 }], [], []])
    expect(states.at(-1)?.seat).toEqual(Seat.None({ failed: false }))
  })

  test("a seat is given up by a command, and once", () => {
    const giveUp = { _tag: "GiveUpClicked", id: "1A" } as const
    const { commands, state } = applyAll(reservation.update, [giveUp], {
      attempts: 1,
      seat: Seat.Reserved({ id: "1A" })
    })
    expect(commands).toEqual([{ _tag: "GiveUp", id: "1A" }])
    expect(reservation.update(giveUp)(state)).toBe(reject)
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
    const viewModel = await Effect.runPromise(
      rehearse(
        reservation,
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.send((viewModel) => viewModel._tag === "None" ? Opt.some(viewModel.reserve) : Opt.none())
          yield* rehearsal.runAll
          return yield* rehearsal.viewModel
        })
      ).pipe(Effect.provideService(Seats, seats))
    )
    expect(viewModel).toMatchObject({ _tag: "None", failed: true })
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

describe("a part that holds a seat, started again after a crash", () => {
  /** Reserves the seat 1A, does `last`, and dies: the calls of the client so far, and the step to start again from. */
  const crashed = async (
    last: (app: ReturnType<typeof starting>["app"], givenUp: Promise<void>) => Promise<void> | void
  ) => {
    const calls: Array<string> = []
    const givenUp = Promise.withResolvers<void>()
    const client: Client = {
      reserve: async () => (calls.push("reserve"), "1A"),
      // Its answer never comes: the command is under way as the run dies.
      giveUp: (id) => {
        calls.push(`give up ${id}`)
        givenUp.resolve()
        return new Promise(() => {})
      }
    }
    const { app, left, run } = starting(reservation.init)
    const fiber = Effect.runFork(Effect.provide(run, seatsOf(client)))
    const reserved = new Promise<void>((resolve) =>
      app.subscribe(() => app.viewModel()._tag === "Reserved" && resolve())
    )
    app.dispatch({ _tag: "ReserveClicked" })
    await reserved
    await last(app, givenUp.promise)
    app.die(new Error("a bug of the view"))
    await Effect.runPromise(Fiber.await(fiber))
    return { calls, step: seatless(Opt.getOrThrow(left())) }
  }
  const starting = (init: Parameters<typeof seatless>[0]) => {
    let last = Opt.none<typeof init>()
    const { app, run } = start({ ...reservation, init }, {
      onDied: (step) => {
        last = Opt.some(step)
      }
    })
    return { app, run, left: () => last }
  }

  // Given up once: by then the seat may be another customer's.
  test.each([
    ["as it holds one", () => {}],
    ["once a command has asked to give it up", (app, givenUp) => {
      app.dispatch({ _tag: "GiveUpClicked", id: "1A" })
      return givenUp
    }]
  ] as ReadonlyArray<[string, Parameters<typeof crashed>[0]]>)(
    "%s, it holds none, and gives up nothing more",
    async (_, last) => {
      const { calls, step } = await crashed(last)
      expect(calls).toEqual(["reserve", "give up 1A"])
      expect(reservation.makeViewModel(step.state)).toMatchObject({ _tag: "None", failed: false })
      expect(step.commands).toEqual([])
    }
  )

  test("asks again for the one that it was waiting for", () => {
    const { commands, state } = applyAll(reservation.update, [{ _tag: "ReserveClicked" }], reservation.init.state)
    expect(seatless({ state, commands })).toEqual({ state, commands })
  })
})

describe("the panel of a customer, which is recorded", () => {
  test("saves one name at a time, so the store holds the last one shown as saved", async () => {
    const stored: Array<string> = []
    const store = Store.of({ save: (name) => Effect.sync(() => void stored.push(name)) })
    await Effect.runPromise(
      rehearse(
        panel,
        Effect.fnUntraced(function*(rehearsal) {
          for (const value of ["Adam", "Adam Smith"]) {
            yield* rehearsal.send((viewModel) =>
              viewModel._tag === "Open" ? Opt.some({ ...viewModel.typed, value }) : Opt.none()
            )
            yield* rehearsal.send((viewModel) => viewModel._tag === "Open" ? Opt.some(viewModel.save) : Opt.none())
            expect(yield* rehearsal.viewModel).toEqual({ _tag: "Saving", name: value })
            expect(yield* rehearsal.pending).toHaveLength(1)
            yield* rehearsal.runAll
            expect(yield* rehearsal.viewModel).toMatchObject({ _tag: "Open", name: value })
            expect(stored.at(-1)).toBe(value)
          }
        }),
        { flags: { id: "1", name: "Ada" } }
      ).pipe(Effect.provideService(Store, store))
    )
  })

  test("takes no text and no other save while one is under way", () => {
    const saving = { name: "Ada", isSaving: true }
    expect(panel.update({ _tag: "SaveClicked" })(saving)).toBe(reject)
    for (const value of ["Adam", ""]) expect(panel.update({ _tag: "NameTyped", value })(saving)).toBe(reject)
  })
})

describe("each program, in any of its states", () => {
  const maybe = <A>(value: fc.Arbitrary<A>): fc.Arbitrary<Opt.Option<A>> =>
    fc.oneof(fc.constant(Opt.none()), value.map(Opt.some))
  const text = fc.constantFrom("", " ", "tea")

  /**
   * Checks a program in each state that `states` draws, made anew each time: equal states have equal view models, and
   * the view model holds what `update` accepts of what the user may do, all of it, each acting once when it is sent
   * twice. `held` reads the messages of a view model.
   */
  const holds = <State, ViewModel, Message, Command, Event>(
    program: Readonly<{ update: Update<State, Message, Command, Event>; makeViewModel: (state: State) => ViewModel }>,
    states: fc.Arbitrary<State>,
    held: (viewModel: ViewModel) => ReadonlyArray<Message>,
    candidates: ReadonlyArray<Message>,
    repeatable: (message: Message) => boolean = () => false
  ) =>
    fc.assert(fc.property(fc.clone(states, 2), ([one, other]) => {
      expect(one).not.toBe(other)
      expect(Equal.equals(program.makeViewModel(one), program.makeViewModel(other))).toBe(true)
      expect(
        dispatchViolations(program.update, {
          state: one,
          held: held(program.makeViewModel(one)),
          candidates,
          repeatable
        })
      ).toEqual([])
    }))

  test("the search", async () => {
    const results = fc.constantFrom(Results.Found({ names: ["tea"] }), Results.Failed(), Results.Searching())
    const states = fc.oneof(
      fc.constantFrom("", " ").map((text) => ({ text, results: Results.None() })),
      results.map((results) => ({ text: "tea", results }))
    )
    // As the view fills the message with what the user types: a text, or none, other than the one shown.
    for (const value of ["typed", "", "  "]) {
      await holds(
        search,
        states.filter(({ text }) => text !== value),
        (viewModel) => [{ ...viewModel.typed, value }],
        [{ _tag: "TextTyped", value }]
      )
    }
  })

  test("the notice", async () => {
    const states = fc.record({ copies: fc.nat(3), isShown: fc.boolean() }).map(({ copies, isShown }) => ({
      copies,
      notice: isShown && copies > 0 ? Opt.some({ id: copies, text: "Copied" }) : Opt.none()
    }))
    const close = (id: number) => ({ _tag: "CloseClicked", id }) as const
    await holds(
      copying,
      states,
      ({ copy, notice }) => [copy, ...Opt.toArray(notice).map(({ close }) => close)],
      [{ _tag: "CopyClicked" }, close(1), close(2), close(3)],
      ({ _tag }) => _tag === "CopyClicked"
    )
  })

  test("the star", async () => {
    const saving = fc.record({
      wanted: fc.boolean(),
      kept: fc.boolean(),
      save: fc.boolean().map((starred) => Save.Saving({ starred }))
    })
    const over = fc.record({ kept: fc.boolean(), save: fc.constantFrom(Save.Done(), Save.Failed()) })
    const states = fc.oneof(saving, over.map(({ kept, save }) => ({ wanted: kept, kept, save })))
    await holds(star, states, ({ click }) => [click], [
      { _tag: "StarClicked", starred: true },
      { _tag: "StarClicked", starred: false }
    ])
  })

  test("the pages of a list", async () => {
    const from = maybe(fc.constantFrom("2", "3"))
    const rest = fc.oneof(
      from.map((from) => Rest.Loading({ from })),
      from.map((from) => Rest.More({ from })),
      from.map((from) => Rest.Failed({ from })),
      fc.constant(Rest.End())
    )
    const filter = fc.constantFrom<Filter>("Open", "Closed")
    await holds(
      orders,
      fc.record({ filter, orders: fc.array(text), rest }),
      ({ more, other }) => [...Opt.toArray(more), other],
      [
        { _tag: "MoreClicked" },
        { _tag: "FilterPicked", filter: "Open" },
        { _tag: "FilterPicked", filter: "Closed" }
      ]
    )
  })

  test("the notes", async () => {
    const states = fc.oneof(text.map((text) => Note.Open({ text })), text.map((text) => Note.Saving({ text })))
    for (const value of ["typed", "", "  "]) {
      await holds(
        note,
        states.filter((state) => state.text !== value),
        (viewModel) => viewModel._tag === "Open" ? [{ ...viewModel.typed, value }, viewModel.save] : [],
        [{ _tag: "TextTyped", value }, { _tag: "SaveClicked" }]
      )
    }
  })

  test("the payment", async () => {
    const order = "7"
    const states = fc.oneof(
      fc.boolean().map((failed) => Payment.Ready({ order, failed })),
      fc.constantFrom("Saving", "Paying", "Paid").map((tag) => Payment[tag]({ order }))
    )
    await holds(payment, states, (viewModel) => viewModel._tag === "Ready" ? [viewModel.pay] : [], [{
      _tag: "PayClicked"
    }])
  })

  test("the reservation", async () => {
    const id = fc.constantFrom("1A", "2B")
    const seat = fc.oneof(
      fc.boolean().map((failed) => Seat.None({ failed })),
      fc.constant(Seat.Reserving({ attempt: 1 })),
      id.map((id) => Seat.Reserved({ id }))
    )
    await holds(
      reservation,
      seat.map((seat) => ({ attempts: 1, seat })),
      (viewModel) =>
        viewModel._tag === "None" ? [viewModel.reserve] : viewModel._tag === "Reserved" ? [viewModel.giveUp] : [],
      [{ _tag: "ReserveClicked" }, { _tag: "GiveUpClicked", id: "1A" }, { _tag: "GiveUpClicked", id: "2B" }]
    )
  })

  test("an answer that nothing waits for is a bug", () => {
    const page = { orders: [], next: Opt.none() }
    const ready = Payment.Ready({ order: "7", failed: false })
    const bugs = [
      () => search.update({ _tag: "SearchEnded", results: Results.Failed() })(search.init.state),
      () => copying.update({ _tag: "NoticeEnded" })(copying.init.state),
      () => star.update({ _tag: "Saved" })(star.init.state),
      () => star.update({ _tag: "SaveFailed" })(star.init.state),
      () => orders.update({ _tag: "Loaded", page })({ ...orders.init.state, rest: Rest.End() }),
      () => orders.update({ _tag: "LoadFailed" })({ ...orders.init.state, rest: Rest.End() }),
      () => note.update({ _tag: "Saved" })(note.init.state),
      () => payment.update({ _tag: "Saved" })(ready),
      () => payment.update({ _tag: "SaveFailed" })(ready),
      () => payment.update({ _tag: "Answered", outcome: "Paid" })(ready),
      () => reservation.update({ _tag: "WaitEnded" })(reservation.init.state),
      () => panel.update({ _tag: "Saved" })({ name: "Ada", isSaving: false })
    ]
    for (const bug of bugs) expect(bug).toThrow(InvariantDefect)
  })
})
