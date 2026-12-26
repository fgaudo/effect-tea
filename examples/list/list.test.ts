import { InvariantDefect, reject } from "@fgaudo/effect-tea"
import { applyAll, dispatchViolations, drive, stateOf } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as Opt from "effect/Option"
import * as TestClock from "effect/testing/TestClock"
import * as fc from "fast-check"
import { inPage } from "../page.test_dom.ts"
import { list, type Message, type State, type ViewModel } from "./list.ts"
import * as Stopwatch from "./stopwatch.ts"
import { view } from "./view.tsx"

const added: Message = { _tag: "AddClicked" }
const stoppedAll: Message = { _tag: "StopAllClicked" }
const locked: Message = { _tag: "LockClicked" }
const unlocked: Message = { _tag: "UnlockClicked" }
const to = (id: number, message: Stopwatch.Message): Message => ({ _tag: "Stopwatch", id, message })

// Any valid state, made anew on each draw. The ids ascend, as each is added after the last, below the next one.
const state: fc.Arbitrary<State> = fc.record({
  lock: fc.boolean().map((locked) => locked ? Stopwatch.Lock.Locked() : Stopwatch.Lock.Unlocked()),
  drawn: fc.uniqueArray(
    fc.record({
      id: fc.integer({ min: 1, max: 20 }),
      seconds: fc.double({ min: 0, max: 1_000_000, noNaN: true }),
      watch: fc.boolean().map((running) => running ? Stopwatch.Watch.Running() : Stopwatch.Watch.Stopped())
    }),
    { selector: (entry) => entry.id, maxLength: 4 }
  )
})
  // The parent's own state lists the ids, and `stateOf` puts the stopwatch of each in the state given for it.
  .map(({ drawn, lock }) => {
    const entries = [...drawn].sort((one, other) => one.id - other.id)
    return stateOf(list, { nextId: 21, ids: entries.map((entry) => entry.id), lock }, {
      Stopwatch: entries.map(({ id, seconds, watch }) => [id, { seconds, watch }] as const)
    })
  })

/** The stopwatches that the library keeps, in the order the list holds their ids in. */
const stopwatches = (state: State) =>
  state.own.ids.map((id) => ({
    id,
    stopwatch: Opt.getOrThrow(Opt.map(HashMap.get(state.children.Stopwatch, id), (kept) => kept.state))
  }))

// What a stopwatch's view model holds, then the list's: its own messages, and each stopwatch's with its id, wrapped as
// the list receives them. In the order the view draws them, for the test of the view below.
const stopwatchMessages = ({ controls }: Stopwatch.ViewModel): ReadonlyArray<Stopwatch.Message> =>
  Opt.match(controls, {
    onNone: () => [],
    onSome: ({ remove, watch }) => [watch._tag === "Running" ? watch.stop : watch.start, remove]
  })

const messagesOf = (viewModel: ViewModel): ReadonlyArray<Message> => [
  viewModel.add,
  viewModel.lock._tag === "Locked" ? viewModel.lock.unlock : viewModel.lock.lock,
  ...Opt.toArray(viewModel.stopAll),
  ...viewModel.stopwatches.flatMap(({ id, viewModel }) =>
    stopwatchMessages(viewModel).map((message) => to(id, message))
  )
]

// What a user could ask of a stopwatch, a tag at a time: not the ticks, which only its clock sends. A halt is no
// message of the stopwatch: only the list sends it, through its `external`.
const stopwatchClicks: ReadonlyArray<Stopwatch.Message> = Object.values(
  {
    Started: [{ _tag: "Started" }],
    Stopped: [{ _tag: "Stopped" }],
    RemoveClicked: [{ _tag: "RemoveClicked" }],
    Ticked: []
  } satisfies { [Tag in Stopwatch.Message["_tag"]]: ReadonlyArray<Extract<Stopwatch.Message, { _tag: Tag }>> }
).flat()

// What a user can ask of the list in `state`, a tag at a time: adding, locking and unlocking, stopping all, and
// starting, stopping or removing each stopwatch. A new message of the list, or a new child, does not compile here
// until the test says what a user could ask with it.
const userMessages = (state: State): ReadonlyArray<Message> =>
  Object.values(
    {
      AddClicked: [{ _tag: "AddClicked" }],
      LockClicked: [{ _tag: "LockClicked" }],
      UnlockClicked: [{ _tag: "UnlockClicked" }],
      StopAllClicked: [{ _tag: "StopAllClicked" }],
      Stopwatch: state.own.ids.flatMap((id) => stopwatchClicks.map((message) => ({ _tag: "Stopwatch", id, message })))
    } satisfies { [Tag in Message["_tag"]]: ReadonlyArray<Extract<Message, { _tag: Tag }>> }
  ).flat()

describe("list", () => {
  describe("update", () => {
    test("each stopwatch keeps its own state", () => {
      const { state } = applyAll(
        list.update,
        [added, added, to(1, { _tag: "Started" }), to(1, { _tag: "Ticked", seconds: 1 })],
        list.init.state
      )
      expect(stopwatches(state)).toEqual([
        { id: 1, stopwatch: { seconds: 1, watch: Stopwatch.Watch.Running() } },
        { id: 2, stopwatch: { seconds: 0, watch: Stopwatch.Watch.Stopped() } }
      ])
    })

    test("a running stopwatch stops, and is no longer listened to; a stopped one rejects Stop", () => {
      const { state: running } = applyAll(list.update, [added, to(1, { _tag: "Started" })], list.init.state)
      const { commands, events, state } = applyAll(list.update, [to(1, { _tag: "Stopped" })], running)
      expect({ stopwatches: stopwatches(state), commands, events }).toEqual({
        stopwatches: [
          { id: 1, stopwatch: { seconds: 0, watch: Stopwatch.Watch.Stopped() } }
        ],
        commands: [],
        events: []
      })
      expect(list.subscriptions(state)).toEqual([])
      expect(list.update(to(1, { _tag: "Stopped" }))(state)).toBe(reject)
    })

    test("a stopwatch stopped and started again goes on from its seconds, and shows whole ones", () => {
      const { state } = applyAll(list.update, [
        added,
        to(1, { _tag: "Started" }),
        to(1, { _tag: "Ticked", seconds: 3.4 }),
        to(1, { _tag: "Stopped" }),
        to(1, { _tag: "Started" })
      ], list.init.state)
      expect(stopwatches(state).map((entry) => entry.stopwatch.seconds)).toEqual([3.4])
      expect(list.makeViewModel(state).stopwatches.map(({ viewModel }) => viewModel.seconds)).toEqual([3])
    })

    test("a stopwatch that asks to be removed is removed, and its late messages are rejected", () => {
      const { state } = applyAll(list.update, [added, added, to(1, { _tag: "RemoveClicked" })], list.init.state)
      expect(state.own.ids).toEqual([2])
      expect(HashMap.size(state.children.Stopwatch)).toBe(1)
      expect(list.update(to(1, { _tag: "Stopped" }))(state)).toBe(reject)
    })

    test("stopping all stops the running stopwatches and leaves the others as they were", () => {
      const { state } = applyAll(list.update, [
        added,
        added,
        added,
        to(1, { _tag: "Started" }),
        to(3, { _tag: "Started" }),
        stoppedAll
      ], list.init.state)
      expect(stopwatches(state).map((entry) => entry.stopwatch.watch)).toEqual([
        Stopwatch.Watch.Stopped(),
        Stopwatch.Watch.Stopped(),
        Stopwatch.Watch.Stopped()
      ])
      expect(list.subscriptions(state)).toEqual([])
    })

    // The list reads from each stopwatch's output whether it runs: "Stop all" is offered, and applies, only then.
    test("stopping all is rejected where no stopwatch runs, and offered exactly where one does", () => {
      const { state: stopped } = applyAll(list.update, [added, added], list.init.state)
      expect(list.update(stoppedAll)(stopped)).toBe(reject)
      expect(list.makeViewModel(stopped).stopAll).toEqual(Opt.none())
      const { state: running } = applyAll(list.update, [to(2, { _tag: "Started" })], stopped)
      expect(list.makeViewModel(running).stopAll).toEqual(Opt.some(stoppedAll))
    })

    // The lock is declared once, as the stopwatches' `input`, which each reads.
    test("locking locks every stopwatch, one added while locked too, and unlocking unlocks them", () => {
      const lockOf = (state: State) =>
        list.makeViewModel(state).stopwatches.map(({ viewModel }) =>
          Opt.isNone(viewModel.controls) ? "Locked" : "Unlocked"
        )
      const { state: before } = applyAll(list.update, [added, added, to(1, { _tag: "Started" })], list.init.state)
      const { state: locking } = applyAll(list.update, [locked], before)
      expect(lockOf(locking)).toEqual(["Locked", "Locked"])
      const { state: late } = applyAll(list.update, [added], locking)
      expect(lockOf(late)).toEqual(["Locked", "Locked", "Locked"])
      expect(list.makeViewModel(late).stopwatches.map(({ viewModel }) => viewModel.controls)).toEqual([
        Opt.none(),
        Opt.none(),
        Opt.none()
      ])
      expect(list.update(to(3, { _tag: "Started" }))(late)).toBe(reject)
      const { state: after } = applyAll(list.update, [unlocked], late)
      expect(lockOf(after)).toEqual(["Unlocked", "Unlocked", "Unlocked"])
      expect(stopwatches(after).map((entry) => entry.stopwatch.watch._tag)).toEqual(["Running", "Stopped", "Stopped"])
    })

    test("a locked stopwatch rejects what its view sends, and still ticks and halts", () => {
      const running = { seconds: 3, watch: Stopwatch.Watch.Running() }
      // `applyAll` folds an `update` of the message alone: a program that reads a value is given it here.
      const update = (message: Stopwatch.Message) => Stopwatch.update(message, Stopwatch.Lock.Locked())
      expect(update({ _tag: "Stopped" })(running)).toBe(reject)
      expect(update({ _tag: "RemoveClicked" })(running)).toBe(reject)
      expect(update({ _tag: "Started" })({ ...running, watch: Stopwatch.Watch.Stopped() })).toBe(reject)
      expect(applyAll(update, [{ _tag: "Ticked", seconds: 1 }], running).state.seconds).toBe(4)
      expect(applyAll(Stopwatch.external, [{ _tag: "Halted" }], running).state.watch).toEqual(
        Stopwatch.Watch.Stopped()
      )
    })

    test("a halt stops a running stopwatch, and leaves a stopped one as it was", () => {
      const halted: Stopwatch.External = { _tag: "Halted" }
      const running = { seconds: 3, watch: Stopwatch.Watch.Running() }
      const stopped = { seconds: 3, watch: Stopwatch.Watch.Stopped() }
      expect(applyAll(Stopwatch.external, [halted], running)).toEqual({
        state: stopped,
        commands: [],
        events: []
      })
      expect(applyAll(Stopwatch.external, [halted], stopped)).toEqual({
        state: stopped,
        commands: [],
        events: []
      })
    })

    // Stopping a stopwatch stops its subscription, and the run drops what it sent: a tick while stopped is a bug.
    test("dies on a tick of a stopwatch that is stopped", () => {
      const { state } = applyAll(list.update, [added], list.init.state)
      expect(() => list.update(to(1, { _tag: "Ticked", seconds: 1 }))(state)).toThrow(InvariantDefect)
    })

    test("only running stopwatches tick, each under its own key", () => {
      const { state } = applyAll(list.update, [added, added, to(2, { _tag: "Started" })], list.init.state)
      expect(list.subscriptions(state)).toEqual([{ _tag: "Stopwatch", id: 2, instance: 2, key: "ticks" }])
    })
  })

  test("the view model holds what update accepts, all of it, and each acts once when sent twice", async () => {
    await fc.assert(fc.property(state, (before) => {
      expect(dispatchViolations(list.update, {
        state: before,
        held: messagesOf(list.makeViewModel(before)),
        candidates: userMessages(before),
        repeatable: (message) => message._tag === "AddClicked"
      })).toEqual([])
    }))
  })

  // The view, drawn with React in a DOM: the test uses each control of the page once, each stopwatch's through its own
  // dispatch, and compares what they sent with what the reader returns.
  describe("the view", () => {
    const sentBy = inPage()

    test("sends what its view model holds", async () => {
      await fc.assert(fc.property(state, (before) => {
        const viewModel = list.makeViewModel(before)
        expect(sentBy(view, viewModel)).toEqual(messagesOf(viewModel))
      }))
    })
  })

  // Two equal states built apart, as `fc.clone` draws them, give two equal view models, which a function in a view
  // model would break, being made anew by each `makeViewModel`.
  test("the view model is data: equal states, built apart, have equal view models", async () => {
    await fc.assert(fc.property(fc.clone(state, 2), ([one, other]) => {
      expect(one).not.toBe(other)
      expect(Equal.equals(list.makeViewModel(one), list.makeViewModel(other))).toBe(true)
    }))
  })

  test("the list listens to the ticks of each stopwatch that runs, and of no other", async () => {
    await fc.assert(fc.property(state, (before) => {
      const running = stopwatches(before).flatMap(({ id, stopwatch }) => stopwatch.watch._tag === "Running" ? [id] : [])
      expect(list.subscriptions(before).map((key) => [key.id, key.key])).toEqual(running.map((id) => [id, "ticks"]))
    }))
  })

  // What lets the view draw only the stopwatch that changed: the others keep the very same view model.
  test("a message to one stopwatch leaves the view model of the others as it was", () => {
    const viewModel = list.makeViewModel
    const { state: before } = applyAll(list.update, [added, added], list.init.state)
    const { state: after } = applyAll(list.update, [to(2, { _tag: "Started" })], before)
    expect(viewModel(after).stopwatches[0]?.viewModel).toBe(viewModel(before).stopwatches[0]?.viewModel)
    expect(viewModel(after).stopwatches[1]?.viewModel).not.toBe(viewModel(before).stopwatches[1]?.viewModel)
  })

  // As it runs, with a `TestClock`: a user adds a stopwatch and starts it, and time moves on.
  test("a running stopwatch counts the seconds that pass", async () => {
    const seconds = await Effect.runPromise(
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
          // Time moves on until three seconds have been counted: the wait ends the loop.
          return yield* Effect.raceFirst(
            driver.waitFor(({ stopwatches: [first] }) =>
              Opt.filter(Opt.fromNullishOr(first?.viewModel.seconds), (seconds) => seconds >= 3)
            ),
            Effect.forever(TestClock.adjust("1 second").pipe(Effect.andThen(Effect.yieldNow)))
          )
        })
      ).pipe(Effect.provide(TestClock.layer()))
    )
    expect(seconds).toBeGreaterThanOrEqual(3)
  })
})
