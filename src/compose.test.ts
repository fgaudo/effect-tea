import { describe, expect, expectTypeOf, test } from "bun:test"
import * as Arr from "effect/Array"
import * as Channel from "effect/Channel"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { pipe } from "effect/Function"
import * as Hash from "effect/Hash"
import * as HashMap from "effect/HashMap"
import * as Opt from "effect/Option"
import { collectGarbage, heapKept, heapTest } from "../test/gc.test_helper.ts"
import type { Execution } from "./command.ts"
import {
  Child,
  child,
  ChildById,
  childById,
  childWhen,
  type Instance,
  type Kept,
  type OutputsOf,
  program,
  type TellOf
} from "./compose.ts"
import { CompositionDefect, compositionDefect, defect, InvariantDefect } from "./defect.ts"
import { type Dispatch, forwardTo } from "./dispatch.ts"
import type { Ignored } from "./engine.ts"
import {
  type AnyProgram,
  type CommandOf,
  type CommandServicesOf,
  type EventOf,
  type ExternalOf,
  type FlagsOf,
  type InputOf,
  type KeyOf,
  type MessageOf,
  type OutputOf,
  type Program,
  startOf,
  type StateOf,
  type SubscriptionServicesOf,
  type ViewModelOf
} from "./program.ts"
import { start, type Started } from "./run.ts"
import { standalone } from "./standalone.ts"
import type { Subscription, Subscriptions } from "./subscription.ts"
import { applyAll } from "./testing/apply-all.ts"
import { drive } from "./testing/drive.ts"
import { rehearse } from "./testing/rehearse.ts"
import { stateOf } from "./testing/state-of.ts"
import { andThen, type Folded, reject, type Rejected, type Step, type Transition, type Update } from "./update.ts"

/** The step of a message that must apply: a rejection fails the test. */
const accepted = <T>(result: T | Rejected): T => {
  if (result === reject) throw new Error("the message was rejected")
  return result as T
}

/** What `act` throws: the test fails when it throws nothing. */
const thrown = (act: () => unknown): unknown => {
  try {
    act()
  } catch (error) {
    return error
  }
  throw new Error("nothing was thrown")
}

/** The state of a child alone that must be there. */
const stateAt = <S>(kept: Opt.Option<Instance<S>>): S => Opt.getOrThrow(kept).state

/** A key as text, to sort the keys of a set: a child's key is an object. */
const keyText = (key: unknown): string => JSON.stringify(key)

// A counter that cannot go below zero, that saves on request, and that accepts typed numbers only.
type CounterMessage = Data.TaggedEnum<{
  Increment: object
  Decrement: object
  Typed: { text: string }
  SaveClicked: object
  Saved: object
}>
const CounterMessage = Data.taggedEnum<CounterMessage>()
type CounterCommand = Data.TaggedEnum<{ Save: { count: number } }>
const CounterCommand = Data.taggedEnum<CounterCommand>()
type CounterEvent = Data.TaggedEnum<{ SavedAt: { count: number } }>

type Counter = Readonly<{ count: number; text: string; saving: boolean }>

type CounterViewModel = Readonly<{
  count: number
  increment: CounterMessage
  decrement: Opt.Option<CounterMessage>
  type: (text: string) => CounterMessage
  save: Opt.Option<CounterMessage>
}>

// A parent may clear it, in any state: no view of its own sends that.
type External = Readonly<{ _tag: "Cleared" }>
const cleared: External = { _tag: "Cleared" }

const counter: Program<{
  state: Counter
  viewModel: CounterViewModel
  message: CounterMessage
  command: CounterCommand
  event: CounterEvent
  external: External
}> = {
  init: { state: { count: 0, text: "", saving: false } },
  update: (message) => (state) => {
    switch (message._tag) {
      case "Increment":
        return { state: { ...state, count: state.count + 1 } }
      case "Decrement":
        return state.count > 0 ? { state: { ...state, count: state.count - 1 } } : reject
      // Breaks the rule "a value is never a reason to reject", on purpose.
      case "Typed":
        return /^\d*$/.test(message.text) ? { state: { ...state, text: message.text } } : reject
      case "SaveClicked":
        return state.saving ? reject : { state: { ...state, saving: true }, commands: [CounterCommand.Save(state)] }
      case "Saved":
        return state.saving
          ? { state: { ...state, saving: false }, events: [{ _tag: "SavedAt", count: state.count }] }
          : reject
    }
  },
  external: () => (state) => ({ state: { ...state, count: 0 } }),
  runCommand: () => Effect.succeedSome(CounterMessage.Saved()),
  subscriptions: () => [],
  makeViewModel: (state) => ({
    count: state.count,
    increment: CounterMessage.Increment(),
    decrement: state.count > 0 ? Opt.some(CounterMessage.Decrement()) : Opt.none(),
    type: (text) => CounterMessage.Typed({ text }),
    save: state.saving ? Opt.none() : Opt.some(CounterMessage.SaveClicked())
  })
}

// A ticker that only listens.
type Tick = Readonly<{ _tag: "Tick" }>
const ticks: Subscription<Tick, never> = Channel.fromEffect(Effect.succeed<Tick>({ _tag: "Tick" })).pipe(
  Channel.concatWith(() => Channel.never)
)

type Ticks = Readonly<{ ticks: number }>

const noTicks: Ticks = { ticks: 0 }

const ticker: Program<{ state: Ticks; viewModel: number; message: Tick; key: "ticks" }> = {
  init: { state: noTicks },
  update: () => ({ ticks }) => ({ state: { ticks: ticks + 1 } }),
  subscriptions: () => ["ticks" as const],
  listen: () => ticks,
  makeViewModel: ({ ticks }) => ticks
}

// The parent's own state: whether the right counter is there, and how many saves it heard of.
type ParentState = Readonly<{ right: boolean; saves: number }>
type Reset = Readonly<{ _tag: "Reset" }>

const Parent = program<{ state: ParentState; message: Reset }>()

const app = Parent.withChildren({
  Left: child(counter),
  Right: childWhen(counter, { there: (state) => state.right }),
  // Listens only while the right counter is there.
  Ticker: child(ticker, { listening: (state) => state.right })
}).make({
  init: { state: { right: false, saves: 0 } },
  // A parent tells a child what to do in its step.
  update: () => (state) => ({ state, tell: [{ _tag: "Left", message: cleared }] }),
  onEvent: {
    Left: () => (state) => ({ state: { ...state, saves: state.saves + 1 } }),
    Right: () => (state) => ({ state: { ...state, saves: state.saves + 1 } })
  },
  makeViewModel: (_, children) => ({
    left: children.Left(),
    maybeRight: children.Right(),
    reset: { _tag: "Reset" } as Reset
  })
})

type AppState = StateOf<typeof app>

type ViewModel = ViewModelOf<typeof app>

type AppMessage = MessageOf<typeof app>

const withRight = stateOf(app, { right: true, saves: 0 })

/** What a renderer draws of a state: its view model, and the dispatch the view gets. */
type Drawn = Readonly<{ viewModel: ViewModel; dispatch: Dispatch<AppMessage> }>

/**
 * Starts `app` from `state`, draws the first state and each new one as a renderer does, and hands what it draws to
 * `act`; runs the program until `act` says it is done, and returns what was drawn.
 */
const script = (act: (drawn: Drawn, index: number) => boolean, state: AppState = app.init.state) => {
  const seen: Array<Drawn> = []
  const { app: started, run } = start({ ...app, init: { ...app.init, state } })
  const done = Deferred.makeUnsafe<void>()
  let finished = false
  const draw = () => {
    // Done, it sends nothing more: under an engine that tells it again, sending would loop in one call, past any
    // timeout.
    if (finished) return
    const drawn = { viewModel: started.viewModel(), dispatch: started.dispatch }
    seen.push(drawn)
    if (act(drawn, seen.length - 1)) {
      finished = true
      Deferred.doneUnsafe(done, Exit.void)
    }
  }
  started.subscribe(draw)
  draw()
  return Effect.raceFirst(run, Deferred.await(done)).pipe(
    Effect.timeout("2 seconds"),
    Effect.as(seen),
    Effect.runPromiseExit
  )
}

const left = (drawn: Drawn) => forwardTo(drawn.dispatch, "Left")

/** A dispatch that keeps what it is sent, for `forwardTo` to wrap. */
const recording = <Message>() => {
  const sent: Array<Message> = []
  const dispatch: Dispatch<Message> = (message) => void sent.push(message)
  return { sent, dispatch }
}

// A list of counters, by id; one row is removed when it reports a save. The ticker never listens.
type ListState = Readonly<{ ids: ReadonlyArray<number> }>

const List = program<{ state: ListState }>()

const list = List.withChildren({
  Rows: childById(counter, { ids: (state) => state.ids }),
  Ticker: child(ticker, { listening: () => false })
}).make({
  init: { state: { ids: [] } },
  onEvent: { Rows: (id) => (state) => ({ state: { ids: state.ids.filter((other) => other !== id) } }) },
  makeViewModel: (state, children) => state.ids.map((id) => ({ id, viewModel: children.Rows(id) }))
})

type List = StateOf<typeof list>

// The rows start from the counter's first state: all of them share that object.
const rows = (...ids: ReadonlyArray<number>): List => stateOf(list, { ids })

const countsOf = (state: List) =>
  state.own.ids.map((id) => Opt.getOrThrow(HashMap.get(state.children.Rows, id)).state.count)

// Lists of counters, by id: a parent whose children by id are parents with children by id.
const Nested = program<{ state: Readonly<{ ids: ReadonlyArray<string> }> }>()

const lists = Nested.withChildren({ Lists: childById(list, { ids: (state) => state.ids }) }).make({
  init: { state: { ids: [] } },
  makeViewModel: (state, children) => state.ids.map((id) => ({ id, rows: children.Lists(id) }))
})

describe("what a child's view sends", () => {
  test("one dispatch for the whole run, and the same dispatch for a child each time it is drawn", async () => {
    const exit = await script((drawn, index) => {
      if (index === 3) return true
      left(drawn)(drawn.viewModel.left.increment)
      return false
    })
    const seen = Exit.isSuccess(exit) ? exit.value : []
    expect(seen.map((drawn) => drawn.viewModel.left.count)).toEqual([0, 1, 2, 3])
    expect(new Set(seen.map((drawn) => drawn.dispatch)).size).toBe(1)
    expect(new Set(seen.map(left)).size).toBe(1)
  })

  test("a child's dispatch wraps its messages as its parent receives them, at every level, with no instance", () => {
    const { sent, dispatch } = recording<MessageOf<typeof lists>>()
    const row = forwardTo(forwardTo(dispatch, "Lists", "A"), "Rows", 1)
    row(CounterMessage.Increment())
    forwardTo(forwardTo(dispatch, "Lists", "B"), "Rows", 1)(CounterMessage.Increment())
    expect(sent).toEqual(["A", "B"].map((id) => ({
      _tag: "Lists",
      id,
      message: { _tag: "Rows", id: 1, message: CounterMessage.Increment() }
    })))
    expect(forwardTo(forwardTo(dispatch, "Lists", "A"), "Rows", 1)).toBe(row)
    expect(forwardTo(forwardTo(dispatch, "Lists", "A"), "Rows", 2)).not.toBe(row)
    // @ts-expect-error: a name that is no child's gives nothing to send with.
    expect(() => forwardTo(dispatch, "Rows")(CounterMessage.Increment())).toBeDefined()
  })

  test("a double tap acts once: the second message is rejected, and ignored", async () => {
    const at = stateOf(app, app.init.state.own, { Left: { ...counter.init.state, count: 1 } })
    const exit = await script((drawn, index) => {
      if (index > 0) return true
      const decrement = Opt.getOrThrow(drawn.viewModel.left.decrement)
      left(drawn)(decrement)
      left(drawn)(decrement)
      return false
    }, at)
    expect(Exit.isSuccess(exit) && exit.value.map((drawn) => drawn.viewModel.left.count)).toEqual([1, 0])
  })

  test("a message update rejects is ignored, and the run goes on", async () => {
    const exit = await script((drawn, index) => {
      if (index > 0) return true
      left(drawn)(drawn.viewModel.left.type("not a number"))
      left(drawn)(drawn.viewModel.left.increment)
      return false
    })
    expect(Exit.isSuccess(exit) && exit.value.map((drawn) => drawn.viewModel.left)).toEqual([
      expect.objectContaining({ count: 0 }),
      expect.objectContaining({ count: 1 })
    ])
  })
})

describe("compose", () => {
  test("in a run, a child's commands run and their messages reach it", async () => {
    const exit = await script((drawn, index) => {
      if (index > 0) return drawn.viewModel.left.count === 0 && Opt.isSome(drawn.viewModel.left.save)
      left(drawn)(Opt.getOrThrow(drawn.viewModel.left.save))
      return false
    })
    expect(Exit.isSuccess(exit)).toBe(true)
  })

  test("a parent's own message tells a child an external message", () => {
    const at = stateOf(app, app.init.state.own, { Left: { ...counter.init.state, count: 2 } })
    expect(stateAt(accepted(app.update({ _tag: "Reset" })(at)).state.children.Left).count).toBe(0)
  })

  // The very same state draws no new frame: a parent rebuilt around an unchanged child would draw one.
  test("a child's message that keeps its state keeps the parent's, its commands and events still going", () => {
    type Pinger = Readonly<{ pings: number }>
    const pinger: Program<{ state: Pinger; viewModel: number; message: "Ping"; command: "Pong"; event: "Pinged" }> = {
      init: { state: { pings: 0 } },
      update: () => (state) => ({ state, commands: ["Pong"], events: ["Pinged"] }),
      runCommand: () => Effect.succeedNone,
      subscriptions: () => [],
      makeViewModel: (state) => state.pings
    }
    type Pinged = Readonly<{ heard: number }>
    const Pings = program<{ state: Pinged }>()
    const pingers = (onPinged: (state: Pinged) => Pinged) =>
      Pings.withChildren({ Pinger: child(pinger) }).make({
        init: { state: { heard: 0 } },
        onEvent: { Pinger: () => (state) => ({ state: onPinged(state) }) },
        makeViewModel: (_, children) => children.Pinger()
      })
    const before = pingers((state) => state).init.state
    const kept = accepted(pingers((state) => state).update({ _tag: "Pinger", message: "Ping" })(before))
    const heard = accepted(
      pingers((state) => ({ heard: state.heard + 1 })).update({ _tag: "Pinger", message: "Ping" })(before)
    )
    expect(kept.state).toBe(before)
    expect(kept.commands).toEqual([{ _tag: "Pinger", instance: 1, command: "Pong" }])
    expect(heard.state.own.heard).toBe(1)
  })

  test("a handler that answers { state } to the event of a child's step keeps the child's new state, and adds nothing", () => {
    const Quiet = program<{ state: Readonly<{ heard: number }> }>()
    const quiet = Quiet.withChildren({ Left: child(counter) }).make({
      init: { state: { heard: 0 } },
      onEvent: { Left: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
    const saving = stateOf(quiet, { heard: 0 }, { Left: { ...counter.init.state, count: 2, saving: true } })
    const result = accepted(quiet.update({ _tag: "Left", message: CounterMessage.Saved() })(saving))
    expect(stateAt(result.state.children.Left)).toEqual({ ...counter.init.state, count: 2, saving: false })
    expect(result.state.own).toBe(saving.own)
    expect([result.commands, result.events]).toEqual([[], []])
  })

  test("a message its child rejects is rejected by the parent", () => {
    expect(app.update({ _tag: "Left", message: CounterMessage.Decrement() })(app.init.state)).toBe(reject)
  })

  test("a message for a child that is not there is rejected, from its view or as the answer of a command", () => {
    expect(app.update({ _tag: "Right", message: CounterMessage.Increment() })(app.init.state)).toBe(reject)
    const answer = Effect.runSync(
      app.runCommand({ _tag: "Right", instance: 2, command: CounterCommand.Save({ count: 0 }) })
    )
    expect(answer).toEqual(Opt.some({ _tag: "Right", instance: 2, message: CounterMessage.Saved() }))
    expect(app.update(Opt.getOrThrow(answer))(app.init.state)).toBe(reject)
    // An external message is none of the child's messages, which a view sends: only a step tells it.
    expectTypeOf<Extract<AppMessage, Readonly<{ message: External }>>>().toBeNever()
  })

  test("an own message or command whose tag a plain object inherits is the parent's own, not a child's", () => {
    type Own = Readonly<{ _tag: "toString" }>
    type OwnCommand = Readonly<{ _tag: "constructor" }>
    const Inherited = program<{ state: Ticks; command: OwnCommand; message: Own }>()
    const tested = Inherited.withChildren({ Ticker: child(ticker) }).make({
      init: { state: noTicks },
      update: () => (state) => ({ state: { ticks: state.ticks + 1 }, commands: [{ _tag: "constructor" }] }),
      runCommand: () => Effect.succeedSome({ _tag: "toString" } as Own),
      makeViewModel: (_, children) => children.Ticker()
    })
    expect(accepted(tested.update({ _tag: "toString" })(tested.init.state)).state.own.ticks).toBe(1)
    expect(Effect.runSync(tested.runCommand({ _tag: "constructor" }))).toEqual(Opt.some({ _tag: "toString" }))
  })

  test("a child that the children object inherits is no child: it is not kept, and has no view model and no subscriptions", () => {
    const Inherited = program<{ state: Ticks }>()
    const Ticker = child(ticker)
    const children: { Ticker: typeof Ticker } = Object.assign(Object.create({ Ghost: Ticker }), { Ticker })
    let viewModels: ReadonlyArray<string> = []
    const tested = Inherited.withChildren(children).make({
      init: { state: noTicks },
      makeViewModel: (_, handed) => {
        viewModels = Object.keys(handed)
        return handed.Ticker()
      }
    })
    tested.makeViewModel(tested.init.state)
    expect(Object.keys(tested.init.state.children)).toEqual(["Ticker"])
    expect(tested.init.state.starts).toBe(1)
    expect(viewModels).toEqual(["Ticker"])
    expect(tested.subscriptions(tested.init.state)).toEqual([{ _tag: "Ticker", instance: 1, key: "ticks" }])
  })

  test("a program made without subscriptions listens to nothing, in any state", () => {
    const silent = program<{ state: Ticks; message: Tick }>().make({
      init: { state: noTicks },
      update: () => ({ ticks }) => ({ state: { ticks: ticks + 1 } }),
      makeViewModel: ({ ticks }) => ticks
    })
    expect((silent.subscriptions(noTicks)).length === 0).toBe(true)
    expect((silent.subscriptions({ ticks: 3 })).length === 0).toBe(true)
  })

  test("a child listens under its name and its instance, and only where listening holds", () => {
    expect((app.subscriptions(app.init.state)).length).toBe(0)
    // Left is the first start, Right the second, Ticker the third: in the order of the children's names.
    expect(app.subscriptions(withRight)).toEqual([{ _tag: "Ticker", instance: 3, key: "ticks" }])
  })

  test("a child without listening listens whenever it is there", () => {
    const Maybe = program<{ state: Readonly<{ ticking: boolean }> }>()
    const maybe = Maybe.withChildren({ Ticker: childWhen(ticker, { there: (state) => state.ticking }) }).make({
      init: { state: { ticking: false } },
      makeViewModel: () => null
    })
    expect((maybe.subscriptions(maybe.init.state)).length === 0).toBe(true)
    expect(maybe.subscriptions(stateOf(maybe, { ticking: true }))).toEqual([{
      _tag: "Ticker",
      instance: 1,
      key: "ticks"
    }])
  })

  test("a child that may not be there listens where it is there and listening holds, and keeps its state where it does not listen", () => {
    type Own = Readonly<{ ticking: boolean; listening: boolean }>
    const Maybe = program<{ state: Own; message: "Muted" | "Unmuted" }>()
    const maybe = Maybe.withChildren({
      Ticker: childWhen(ticker, { there: (state) => state.ticking, listening: (state) => state.listening })
    }).make({
      init: { state: { ticking: true, listening: true } },
      update: (message) => (state) => ({ state: { ...state, listening: message === "Unmuted" } }),
      makeViewModel: () => null
    })
    const listed = [{ _tag: "Ticker", instance: 1, key: "ticks" }] as const
    expect(maybe.subscriptions(maybe.init.state)).toEqual(listed)
    expect(maybe.subscriptions(stateOf(maybe, { ticking: false, listening: true }))).toEqual([])
    const { state: ticked } = applyAll(maybe.update, [{ _tag: "Ticker", message: { _tag: "Tick" } }], maybe.init.state)
    const { state: muted } = applyAll(maybe.update, ["Muted"], ticked)
    expect(maybe.subscriptions(muted)).toEqual([])
    expect(Opt.map(muted.children.Ticker, ({ instance, state }) => ({ instance, state })))
      .toEqual(Opt.some({ instance: 1, state: { ticks: 1 } }))
    const { state: unmuted } = applyAll(maybe.update, ["Unmuted"], muted)
    expect(maybe.subscriptions(unmuted)).toEqual(listed)
    expect(stateAt(unmuted.children.Ticker)).toEqual({ ticks: 1 })
  })

  test("a child's view model is kept while its state is the same object", () => {
    const first = app.makeViewModel(withRight)
    expect(app.makeViewModel({ ...withRight, own: { ...withRight.own, saves: 1 } }).left).toBe(first.left)
    const bumped = accepted(app.update({ _tag: "Left", message: CounterMessage.Increment() })(withRight)).state
    expect(app.makeViewModel(bumped).left).not.toBe(first.left)
    expect(app.makeViewModel(bumped).maybeRight).toEqual(first.maybeRight)
  })

  test("children give their view models: a value for a child always there, an Option for one sometimes there", () => {
    expect(app.makeViewModel(app.init.state).maybeRight).toEqual(Opt.none())
    expect(Opt.map(app.makeViewModel(withRight).maybeRight, (viewModel) => viewModel.count)).toEqual(Opt.some(0))
    expectTypeOf<ViewModel["left"]>().toEqualTypeOf<CounterViewModel>()
    expectTypeOf<ViewModel["maybeRight"]>().toEqualTypeOf<Opt.Option<CounterViewModel>>()
  })

  // Both start in the very same state object, the counter's `init`, as two instances.
  test("a child's view model is the same object while its instance keeps its state, through a step of another child too, and a child started again makes its own", () => {
    type Shown = Readonly<{ right: boolean }>
    type Toggle = Readonly<{ _tag: "Toggle" }>
    const Shown = program<{ state: Shown; message: Toggle }>()
    const toggling = Shown.withChildren({
      Left: child(counter),
      Right: childWhen(counter, { there: (state) => state.right })
    }).make({
      init: { state: { right: true } },
      update: () => (state) => ({ state: { right: !state.right } }),
      onEvent: { Left: () => (state) => ({ state }), Right: () => (state) => ({ state }) },
      makeViewModel: (_, children) => ({ left: children.Left(), right: children.Right() })
    })
    const toggle: Toggle = { _tag: "Toggle" }
    const first = toggling.makeViewModel(toggling.init.state)
    const right = Opt.getOrThrow(first.right)
    expect(right).not.toBe(first.left)
    const bumped =
      accepted(toggling.update({ _tag: "Left", message: CounterMessage.Increment() })(toggling.init.state)).state
    expect(Opt.getOrThrow(toggling.makeViewModel(bumped).right)).toBe(right)
    expect(toggling.makeViewModel(bumped).left).not.toBe(first.left)
    const again = accepted(toggling.update(toggle)(accepted(toggling.update(toggle)(bumped)).state)).state
    expect(stateAt(again.children.Right)).toBe(stateAt(toggling.init.state.children.Right))
    const restarted = Opt.getOrThrow(toggling.makeViewModel(again).right)
    expect(restarted).not.toBe(right)
    expect(restarted.count).toBe(right.count)
  })

  // The ticker starts in the very same state object, its `init`, at each start.
  test("a child started again on the very same state makes its own keys, under its new instance", () => {
    type Shown = Readonly<{ shown: boolean }>
    const Shown = program<{ state: Shown; message: "Toggled" }>()
    const toggling = Shown.withChildren({ Ticker: childWhen(ticker, { there: (state) => state.shown }) }).make({
      init: { state: { shown: true } },
      update: () => (state) => ({ state: { shown: !state.shown } }),
      makeViewModel: () => null
    })
    const first = toggling.subscriptions(toggling.init.state)
    const again = applyAll(toggling.update, ["Toggled", "Toggled"], toggling.init.state).state
    expect(stateAt(again.children.Ticker)).toBe(stateAt(toggling.init.state.children.Ticker))
    expect(first).toEqual([{ _tag: "Ticker", instance: 1, key: "ticks" }])
    expect(toggling.subscriptions(again)).toEqual([{ _tag: "Ticker", instance: 2, key: "ticks" }])
  })
})

describe("children by id", () => {
  test("a message reaches the child with its id, and only that one", () => {
    const result = accepted(list.update({ _tag: "Rows", id: 2, message: CounterMessage.Increment() })(rows(1, 2)))
    expect(countsOf(result.state)).toEqual([0, 1])
  })

  test("a child's view model is kept while its state is the same object, when another child changes", () => {
    const state = rows(1, 2)
    const bumped = accepted(list.update({ _tag: "Rows", id: 1, message: CounterMessage.Increment() })(state)).state
    expect(list.makeViewModel(bumped)[1]?.viewModel).toBe(list.makeViewModel(state)[1]?.viewModel)
    expect(list.makeViewModel(bumped)[0]?.viewModel).not.toBe(list.makeViewModel(state)[0]?.viewModel)
  })

  test("a child's makeViewModel is called once for each state of the child, however many times its view model is read", () => {
    const Row = program<{ state: number; message: "Bumped" }>()
    let calls = 0
    const row = Row.make({
      init: { state: 0 },
      update: () => (count) => ({ state: count + 1 }),
      makeViewModel: (count) => {
        calls += 1
        return { count }
      }
    })
    const table = program<{ state: { readonly ids: ReadonlyArray<number> } }>()
      .withChildren({ Row: childById(row, { ids: (state) => state.ids }) }).make({
        init: { state: { ids: [1, 2] } },
        makeViewModel: (state, children) => state.ids.map((id) => [children.Row(id), children.Row(id)])
      })
    table.makeViewModel(table.init.state)
    table.makeViewModel(table.init.state)
    expect(calls).toBe(2)
    table.makeViewModel(accepted(table.update({ _tag: "Row", id: 2, message: "Bumped" })(table.init.state)).state)
    expect(calls).toBe(3)
  })

  test("a child's view model is let go once nothing holds the child's state", async () => {
    const make = () =>
      Array.from({ length: 1_000 }, (_, id) => {
        const viewModel = list.makeViewModel(
          stateOf(list, { ids: [id] }, { Rows: [[id, { ...counter.init.state }]] })
        )[0]
          ?.viewModel
        return new WeakRef(viewModel ?? {})
      })
    const released = make()
    const left = () => released.filter((viewModel) => viewModel.deref() !== undefined).length
    // A WeakRef keeps its target until the current job ends: a macrotask, unlike a microtask, ends it. A collection
    // can still find a few view models in register or stack slots left by JIT-compiled code, which JSC scans
    // conservatively, for many jobs: of a thousand view models, a cache that kept them would keep all.
    for (let collection = 0; collection < 10 && left() > 10; collection++) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      collectGarbage()
    }
    expect(left()).toBeLessThanOrEqual(10)
  })

  heapTest(
    import.meta.url,
    "the view models of ids shown once each, under one shared state, do not pile up",
    async () => {
      const before = await heapKept()
      for (let id = 0; id < 50_000; id++) list.makeViewModel(rows(id))
      expect(await heapKept() - before).toBeLessThan(5_000_000)
    },
    20_000
  )

  // Lists A and B, each with counter 1 in the counter's initial state. The first state and each new one are drawn, as a
  // renderer does; each of the first `draws` draws increments A's counter, or B's on draw `bumpingB`. Returns the
  // view models drawn, once the run has been interrupted.
  const nested = (draws: number, bumpingB?: number) =>
    Effect.suspend(() => {
      const seen: Array<ReturnType<typeof lists.makeViewModel>> = []
      const state = stateOf(lists, { ids: ["A", "B"] }, { Lists: [["A", rows(1)], ["B", rows(1)]] })
      const { app, run } = start({ ...lists, init: { state } })
      const done = Deferred.makeUnsafe<void>()
      const draw = () => {
        const viewModel = app.viewModel()
        seen.push(viewModel)
        const index = seen.length - 1
        // Past `draws` too, as `script` stops: under an engine that tells it again, sending would loop in one call.
        if (index >= draws) {
          Deferred.doneUnsafe(done, Exit.void)
          return
        }
        const id = index === bumpingB ? "B" : "A"
        const counter = viewModel.find((list) => list.id === id)?.rows[0]?.viewModel
        if (counter !== undefined) forwardTo(forwardTo(app.dispatch, "Lists", id), "Rows", 1)(counter.increment)
      }
      app.subscribe(draw)
      draw()
      return Effect.raceFirst(run, Deferred.await(done)).pipe(Effect.as(seen))
    })

  test("in a run, a nested child that did not change keeps its view model from one state to the next", async () => {
    const [first, second, third] = await Effect.runPromise(nested(2))
    expect(second?.[1]?.rows[0]?.viewModel).toBe(first?.[1]?.rows[0]?.viewModel)
    expect(third?.[1]?.rows[0]?.viewModel).toBe(first?.[1]?.rows[0]?.viewModel)
    expect(second?.[0]?.rows[0]?.viewModel).not.toBe(first?.[0]?.rows[0]?.viewModel)
    expect(third?.[0]?.rows[0]?.viewModel.count).toBe(2)
  })

  test("a message from a view model kept from an earlier state is applied", async () => {
    const seen = await Effect.runPromise(nested(2, 1))
    expect(seen[1]?.[1]?.rows[0]?.viewModel).toBe(seen[0]?.[1]?.rows[0]?.viewModel)
    expect(seen.map((viewModel) => viewModel[1]?.rows[0]?.viewModel.count)).toEqual([0, 0, 1])
  })

  test("two runs of one program at once each count on their own", async () => {
    const runs = await Effect.runPromise(Effect.all([nested(3), nested(3)], { concurrency: "unbounded" }))
    expect(runs.map((seen) => seen.map((viewModel) => viewModel[0]?.rows[0]?.viewModel.count))).toEqual([
      [0, 1, 2, 3],
      [0, 1, 2, 3]
    ])
  })

  test("a child's commands come back to it, and its events reach the parent with its id", async () => {
    const saving = accepted(list.update({ _tag: "Rows", id: 2, message: CounterMessage.SaveClicked() })(rows(1, 2)))
    expect(saving.commands).toEqual([
      { _tag: "Rows", id: 2, instance: 2, command: CounterCommand.Save(counter.init.state) }
    ])
    const command = Opt.getOrThrow(Arr.head(saving.commands ?? []))
    const saved = await Effect.runPromise(list.runCommand(command))
    expect(saved).toEqual(Opt.some({ _tag: "Rows", id: 2, instance: 2, message: CounterMessage.Saved() }))
    const done = accepted(list.update(Opt.getOrThrow(saved))(saving.state)).state
    expect(done.own.ids).toEqual([1])
    expect(Arr.fromIterable(HashMap.keys(done.children.Rows))).toEqual([1])
  })

  test("the late message of a removed child is rejected", () => {
    expect(list.update({ _tag: "Rows", id: 3, message: CounterMessage.Increment() })(rows(1, 2))).toBe(reject)
  })

  test("each child listens under its name, its id and its instance, alone ones under their name and instance", () => {
    const Tickers = program<{ state: Readonly<{ ids: ReadonlyArray<number> }> }>()
    const tickerList = Tickers.withChildren({
      Clock: child(ticker),
      Tickers: childById(ticker, { ids: (state) => state.ids })
    }).make({ init: { state: { ids: [7, 8] } }, makeViewModel: () => null })
    expect(tickerList.subscriptions(tickerList.init.state).map(keyText).sort()).toEqual([
      keyText({ _tag: "Clock", instance: 1, key: "ticks" }),
      keyText({ _tag: "Tickers", id: 7, instance: 2, key: "ticks" }),
      keyText({ _tag: "Tickers", id: 8, instance: 3, key: "ticks" })
    ])
  })

  test("a row that listening does not list runs no subscription, and still takes its messages", () => {
    type Listening = Readonly<{ ids: ReadonlyArray<number>; listening: ReadonlyArray<number> }>
    const Tickers = program<{ state: Listening }>()
    const some = Tickers.withChildren({
      Tickers: childById(ticker, { ids: (state) => state.ids, listening: (state) => state.listening })
    }).make({ init: { state: { ids: [7, 8], listening: [7] } }, makeViewModel: () => null })
    expect(some.subscriptions(some.init.state)).toEqual([{ _tag: "Tickers", id: 7, instance: 1, key: "ticks" }])
    expect(some.update({ _tag: "Tickers", id: 8, message: { _tag: "Tick" } })(some.init.state)).not.toBe(reject)
  })

  test("an id that listening lists and that is not there listens to nothing, and one listed twice gives one key", () => {
    type Listening = Readonly<{ ids: ReadonlyArray<number>; listening: ReadonlyArray<number> }>
    const Tickers = program<{ state: Listening }>()
    const some = Tickers.withChildren({
      Tickers: childById(ticker, { ids: (state) => state.ids, listening: (state) => state.listening })
    }).make({ init: { state: { ids: [7, 8], listening: [9, 8, 8] } }, makeViewModel: () => null })
    // The run counts a key listed twice once (`core.test.ts`).
    expect(new Set(some.subscriptions(some.init.state).map(keyText))).toEqual(
      new Set([keyText({ _tag: "Tickers", id: 8, instance: 2, key: "ticks" })])
    )
  })

  test("the view model of a child at an id that is not there is a defect that names it and its id", () => {
    const asking = List.withChildren({ Rows: childById(counter, { ids: (state) => state.ids }) }).make({
      init: { state: { ids: [] } },
      onEvent: { Rows: () => (state) => ({ state }) },
      makeViewModel: (_, children) => children.Rows(3)
    })
    const error = thrown(() => asking.makeViewModel(stateOf(asking, { ids: [1, 2] })))
    expect(error).toBeInstanceOf(CompositionDefect)
    expect(error).toMatchObject({
      _tag: "CompositionDefect",
      message: "The view model of \"Rows\", which is not in this state",
      child: "Rows",
      id: 3
    })
  })

  // Rows of tickers; `calls` counts the calls of the ticker's `subscriptions`.
  const countedTickers = () => {
    const counted = { calls: 0 }
    const Tickers = program<{ state: Readonly<{ ids: ReadonlyArray<number> }> }>()
    const tickers = Tickers.withChildren({
      Tickers: childById({
        ...ticker,
        subscriptions: () => {
          counted.calls++
          return ["ticks" as const]
        }
      }, { ids: (state) => state.ids })
    }).make({ init: { state: { ids: [] } }, makeViewModel: () => null })
    return { counted, tickers }
  }

  test("a child's keys are kept while its instance is the same object, and made again for a new state", () => {
    const { counted, tickers } = countedTickers()
    const state = stateOf(tickers, { ids: [1, 2] })
    const first = tickers.subscriptions(state)
    const kept = tickers.subscriptions({ ...state })
    expect(counted.calls).toBe(2)
    // Only keys are listed: the lifted key is the object kept with the instance.
    const lifted = (all: typeof first, id: number) => Opt.getOrThrow(Arr.findFirst(all, (key) => key.id === id))
    expect(lifted(kept, 1)).toBe(lifted(first, 1))
    const ticked = accepted(tickers.update({ _tag: "Tickers", id: 2, message: { _tag: "Tick" } })(state)).state
    const changed = tickers.subscriptions(ticked)
    expect(counted.calls).toBe(3)
    expect(lifted(changed, 1)).toBe(lifted(first, 1))
    expect(lifted(changed, 2)).not.toBe(lifted(first, 2))
    expect(changed.length).toBe(2)
  })

  test("children that share one state object each listen with their own id and instance", () => {
    const { tickers } = countedTickers()
    const all = tickers.subscriptions(stateOf(tickers, { ids: [1, 2] }))
    const first = (id: number) =>
      Effect.runSync(Channel.runHead(tickers.listen(Opt.getOrThrow(Arr.findFirst(all, (key) => key.id === id)))))
    expect([first(1), first(2)]).toEqual([
      Opt.some({ _tag: "Tickers", id: 1, instance: 1, message: { _tag: "Tick" } }),
      Opt.some({ _tag: "Tickers", id: 2, instance: 2, message: { _tag: "Tick" } })
    ])
  })
})

// A row: it loads as it starts, from its label, listens, answers its parent, and asks to be left.
type RowState = Readonly<{ label: string; count: number }>
type RowMessage = Readonly<{ _tag: "Bumped" }> | Readonly<{ _tag: "Loaded"; value: number }>
type RowCommand = Readonly<{ _tag: "Load"; label: string }>
type RowEvent = Readonly<{ _tag: "Left" }>
// Dismissed, a row loads a last time, then asks to be left.
type RowExternal = Readonly<{ _tag: "Nudged" }> | Readonly<{ _tag: "Dismissed" }>

const bumps: Subscription<RowMessage, never> = Channel.fromEffect(Effect.succeed<RowMessage>({ _tag: "Bumped" })).pipe(
  Channel.concatWith(() => Channel.never)
)

const labelled = program<{
  state: RowState
  message: RowMessage
  command: RowCommand
  event: RowEvent
  external: RowExternal
  flags: string
  key: "bumps"
}>().make({
  init: (label) => ({ state: { label, count: 0 }, commands: [{ _tag: "Load", label }] }),
  update: (message) => (state) =>
    message._tag === "Bumped"
      ? { state: { ...state, count: state.count + 1 } }
      : { state: { ...state, count: message.value } },
  external: (message) => (state) =>
    message._tag === "Nudged"
      ? { state: { ...state, count: state.count + 10 } }
      : { state, commands: [{ _tag: "Load", label: state.label }], events: [{ _tag: "Left" }] },
  runCommand: () => Effect.succeedSome<RowMessage>({ _tag: "Loaded", value: 7 }),
  subscriptions: () => ["bumps" as const],
  listen: () => bumps,
  makeViewModel: (state) => state
})

// The same row, without flags: it starts with one label.
const loader: Program<{
  state: RowState
  viewModel: RowState
  message: RowMessage
  command: RowCommand
  event: RowEvent
  external: RowExternal
  key: "bumps"
}> = { ...labelled, init: { state: { label: "one", count: 0 }, commands: [{ _tag: "Load", label: "one" }] } }

// Rows by id, each started from its label. What the parent does when a row asks to be left is in its own state.
type Listed = Readonly<{ id: number; label: string }>
type Rows = Readonly<{ rows: ReadonlyArray<Listed>; onLeft: "heard" | "dropAll"; quiet: boolean }>
type RowsMessage =
  | Readonly<{ _tag: "Added"; id: number; label: string }>
  | Readonly<{ _tag: "Removed"; id: number }>
  | Readonly<{ _tag: "Relabeled"; id: number; label: string }>
  | Readonly<{ _tag: "Replaced"; rows: ReadonlyArray<Listed> }>
  | Readonly<{ _tag: "DismissedAll"; onLeft: Rows["onLeft"] }>
  | Readonly<{ _tag: "ToldMissing" }>
  | Readonly<{ _tag: "AddedAndNudged"; id: number; label: string }>
  | Readonly<{ _tag: "Kept" }>
  | Readonly<{ _tag: "Quieted" }>
type RowsCommand = Readonly<{ _tag: "Heard"; id: number }>

const Rows = program<{ state: Rows; message: RowsMessage; command: RowsCommand }>()

// What it tells is written as a literal, with no `as const`: the children's external messages type it.
const rowList = Rows.withChildren({
  Row: childById(labelled, {
    flags: (state) => state.rows.map(({ id, label }) => [id, label] as const),
    listening: (state) => state.quiet ? [] : state.rows.map(({ id }) => id)
  })
}).make({
  init: { state: { rows: [], onLeft: "heard", quiet: false } },
  update: (message) => (state) => {
    switch (message._tag) {
      case "Added":
        return { state: { ...state, rows: [...state.rows, { id: message.id, label: message.label }] } }
      case "Removed":
        return { state: { ...state, rows: state.rows.filter((listed) => listed.id !== message.id) } }
      case "Relabeled":
        return {
          state: {
            ...state,
            rows: state.rows.map((listed) => listed.id === message.id ? { ...listed, label: message.label } : listed)
          }
        }
      case "Replaced":
        return { state: { ...state, rows: message.rows } }
      case "DismissedAll":
        return {
          state: { ...state, onLeft: message.onLeft },
          tell: state.rows.map(({ id }) => ({ _tag: "Row", id, message: { _tag: "Dismissed" } }))
        }
      case "ToldMissing":
        return { state, tell: [{ _tag: "Row", id: 99, message: { _tag: "Nudged" } }] }
      // The step lists a row and tells it at once: it is started before it is told.
      case "AddedAndNudged":
        return {
          state: { ...state, rows: [...state.rows, { id: message.id, label: message.label }] },
          tell: [{ _tag: "Row", id: message.id, message: { _tag: "Nudged" } }]
        }
      case "Kept":
        return { state }
      case "Quieted":
        return { state: { ...state, quiet: true } }
    }
  },
  onEvent: {
    Row: (id) => (state) => {
      switch (state.onLeft) {
        case "heard":
          return { state, commands: [{ _tag: "Heard", id }] }
        case "dropAll":
          return { state: { ...state, rows: [] } }
      }
    }
  },
  runCommand: () => Effect.succeedNone,
  makeViewModel: (state, children) => state.rows.map(({ id }) => children.Row(id))
})

type RowsState = StateOf<typeof rowList>
type RowsAll = MessageOf<typeof rowList>

const added = (id: number, label = "a"): RowsAll => ({ _tag: "Added", id, label })
const after = (...messages: ReadonlyArray<RowsAll>) => applyAll(rowList.update, messages, rowList.init.state)
const instanceAt = (state: RowsState, id: number) =>
  Opt.map(HashMap.get(state.children.Row, id), (kept) => kept.instance)
const countAt = (state: RowsState, id: number) =>
  Opt.map(HashMap.get(state.children.Row, id), (kept) => kept.state.count)
const loaded: RowMessage = { _tag: "Loaded", value: 7 }

// A row alone, there while open, and started again by another generation: its key is a struct made anew each time.
type Single = Readonly<{ open: boolean; generation: number; notes: number }>
type SingleMessage =
  | Readonly<{ _tag: "Opened" }>
  | Readonly<{ _tag: "Closed" }>
  | Readonly<{ _tag: "Renewed" }>
  | Readonly<{ _tag: "Noted" }>

const Single = program<{ state: Single; message: SingleMessage }>()

const single = Single.withChildren({
  One: childWhen(loader, { there: (state) => state.open, key: (state) => ({ generation: state.generation }) })
}).make({
  init: { state: { open: false, generation: 0, notes: 0 } },
  update: (message) => (state) => {
    switch (message._tag) {
      case "Opened":
        return state.open ? reject : { state: { ...state, open: true } }
      case "Closed":
        return state.open ? { state: { ...state, open: false } } : reject
      case "Renewed":
        return { state: { ...state, generation: state.generation + 1 } }
      case "Noted":
        return { state: { ...state, notes: state.notes + 1 } }
    }
  },
  onEvent: { One: () => (state) => ({ state }) },
  makeViewModel: (_, children) => children.One()
})

const singleAfter = (...tags: ReadonlyArray<SingleMessage["_tag"]>) =>
  applyAll(single.update, tags.map((_tag) => ({ _tag })), single.init.state)
const instanceOf = (state: StateOf<typeof single>) => Opt.map(state.children.One, (kept) => kept.instance)

describe("the instance of a child", () => {
  test("a child's commands carry the number of its start, and so do their answers", () => {
    const { state, commands } = after(added(1, "a"), added(2, "b"))
    expect(state.starts).toBe(2)
    expect(commands).toEqual([
      { _tag: "Row", id: 1, instance: 1, command: { _tag: "Load", label: "a" } },
      { _tag: "Row", id: 2, instance: 2, command: { _tag: "Load", label: "b" } }
    ])
    expect(Effect.runSync(rowList.runCommand(Opt.getOrThrow(Arr.get(commands, 1)))))
      .toEqual(Opt.some({ _tag: "Row", id: 2, instance: 2, message: loaded }))
  })

  test("an answer for a child alone closed and opened again is rejected, and one for the instance there applies", () => {
    const { state } = singleAfter("Opened", "Closed", "Opened")
    expect(instanceOf(state)).toEqual(Opt.some(2))
    expect(single.update({ _tag: "One", instance: 1, message: loaded })(state)).toBe(reject)
    const answered = accepted(single.update({ _tag: "One", instance: 2, message: loaded })(state)).state
    expect(stateAt(answered.children.One).count).toBe(7)
  })

  test("an answer for a child alone started again in one step by a new key is rejected", () => {
    const { state } = singleAfter("Opened", "Renewed")
    expect(instanceOf(state)).toEqual(Opt.some(2))
    expect(single.update({ _tag: "One", instance: 1, message: loaded })(state)).toBe(reject)
  })

  test("an answer for a child by id removed and listed again at its id is rejected", () => {
    const { state } = after(added(1), { _tag: "Removed", id: 1 }, added(1))
    expect(instanceAt(state, 1)).toEqual(Opt.some(2))
    expect(rowList.update({ _tag: "Row", id: 1, instance: 1, message: loaded })(state)).toBe(reject)
    const answered = accepted(rowList.update({ _tag: "Row", id: 1, instance: 2, message: loaded })(state)).state
    expect(countAt(answered, 1)).toEqual(Opt.some(7))
  })

  test("a message that names no instance reaches the instance there", () => {
    const { state } = singleAfter("Opened", "Closed", "Opened")
    const bumped = accepted(single.update({ _tag: "One", message: { _tag: "Bumped" } })(state)).state
    expect(stateAt(bumped.children.One).count).toBe(1)
    const row = after(added(1), { _tag: "Removed", id: 1 }, added(1), {
      _tag: "Row",
      id: 1,
      message: { _tag: "Bumped" }
    })
    expect(countAt(row.state, 1)).toEqual(Opt.some(1))
  })

  // A parent whose view model holds the number of each child's instance, for its view: a child that is always there,
  // one that is there while open, and rows by id.
  type Shown = Readonly<{ open: boolean; ids: ReadonlyArray<number> }>
  type ShownMessage = Readonly<{ _tag: "Toggled" }> | Readonly<{ _tag: "Listed"; ids: ReadonlyArray<number> }>
  const Shown = program<{ state: Shown; message: ShownMessage }>()
  const shown = Shown.withChildren({
    Always: child(loader),
    Maybe: childWhen(loader, { there: (state) => state.open }),
    Each: childById(loader, { ids: (state) => state.ids })
  }).make({
    init: { state: { open: true, ids: [7] } },
    update: (message) => (state) =>
      message._tag === "Toggled"
        ? { state: { ...state, open: !state.open } }
        : { state: { ...state, ids: message.ids } },
    onEvent: {
      Always: () => (state) => ({ state }),
      Maybe: () => (state) => ({ state }),
      Each: () => (state) => ({ state })
    },
    makeViewModel: (state, children) => ({
      always: children.Always.instance(),
      maybe: children.Maybe.instance(),
      each: state.ids.map((id) => ({ id, instance: children.Each.instance(id) }))
    })
  })
  type ShownAll = MessageOf<typeof shown>
  const toggled: ShownAll = { _tag: "Toggled" }
  const listed = (...ids: ReadonlyArray<number>): ShownAll => ({ _tag: "Listed", ids })
  const shownAfter = (...messages: ReadonlyArray<ShownAll>) => applyAll(shown.update, messages, shown.init.state).state
  const bump: RowMessage = { _tag: "Bumped" }

  test("makeViewModel reads the number of an instance as a view model: a value, an Option for a child that may not be there, by id", () => {
    expectTypeOf<ViewModelOf<typeof shown>>().toEqualTypeOf<{
      always: number
      maybe: Opt.Option<number>
      each: Array<{ id: number; instance: number }>
    }>()
    expect(shown.makeViewModel(shown.init.state)).toEqual({
      always: 1,
      maybe: Opt.some(2),
      each: [{ id: 7, instance: 3 }]
    })
    expect(shown.makeViewModel(shownAfter(toggled)).maybe).toEqual(Opt.none())
    // Each start is another instance, with the next number: of the child alone, then of the row at the id of before.
    expect(shown.makeViewModel(shownAfter(toggled, toggled, listed(), listed(7, 8)))).toEqual({
      always: 1,
      maybe: Opt.some(4),
      each: [{ id: 7, instance: 5 }, { id: 8, instance: 6 }]
    })
  })

  test("a message of a view that names its instance is rejected once the child has started again", () => {
    const sent: Array<ShownAll> = []
    const dispatch: Dispatch<ShownAll> = (message) => void sent.push(message)
    // The dispatches that a view makes as it draws the first state.
    const drawn = shown.makeViewModel(shown.init.state)
    const always = forwardTo(dispatch, { _tag: "Always", instance: drawn.always })
    const maybe = forwardTo(dispatch, { _tag: "Maybe", instance: Opt.getOrThrow(drawn.maybe) })
    const each = forwardTo(dispatch, { _tag: "Each", id: 7, instance: Opt.getOrThrow(Arr.head(drawn.each)).instance })
    always(bump)
    maybe(bump)
    each(bump)
    expect(sent).toEqual([
      { _tag: "Always", instance: 1, message: bump },
      { _tag: "Maybe", instance: 2, message: bump },
      { _tag: "Each", id: 7, instance: 3, message: bump }
    ])
    const [toAlways, toMaybe, toEach] = sent as [ShownAll, ShownAll, ShownAll]
    // While the instance it was drawn for is there, each applies, whatever else the state did.
    const later = shownAfter(listed(7, 8))
    expect(shown.update(toAlways)(later)).not.toBe(reject)
    expect(shown.update(toMaybe)(later)).not.toBe(reject)
    expect(shown.update(toEach)(later)).not.toBe(reject)
    // Closed and opened again, and removed and listed again at its id: the child there is another instance.
    const again = shownAfter(toggled, toggled, listed(), listed(7))
    expect(shown.update(toAlways)(again)).not.toBe(reject)
    expect(shown.update(toMaybe)(again)).toBe(reject)
    expect(shown.update(toEach)(again)).toBe(reject)
    // The same messages with no instance reach the instances there, and so do those of a view drawn for them.
    expect(shown.update({ _tag: "Maybe", message: bump })(again)).not.toBe(reject)
    expect(shown.update({ _tag: "Each", id: 7, message: bump })(again)).not.toBe(reject)
    const redrawn = shown.makeViewModel(again)
    sent.length = 0
    forwardTo(dispatch, { _tag: "Maybe", instance: Opt.getOrThrow(redrawn.maybe) })(bump)
    const bumped = accepted(shown.update(Opt.getOrThrow(Arr.head(sent)))(again)).state
    expect(stateAt(bumped.children.Maybe).count).toBe(1)
    // A child alone started again in one step by a new key: the view drawn before named the old instance.
    const opened = singleAfter("Opened").state
    const toOne: Array<MessageOf<typeof single>> = []
    const singleDispatch: Dispatch<MessageOf<typeof single>> = (message) => void toOne.push(message)
    forwardTo(singleDispatch, { _tag: "One", instance: Opt.getOrThrow(instanceOf(opened)) })(bump)
    const [toOld] = toOne as [MessageOf<typeof single>]
    expect(single.update(toOld)(opened)).not.toBe(reject)
    expect(single.update(toOld)(accepted(single.update({ _tag: "Renewed" })(opened)).state)).toBe(reject)
  })

  test("a message of a view is rejected at each level whose instance it names, and reaches the instance there at one it does not", () => {
    type Count = Readonly<{ count: number }>
    const leaf = program<{ state: Count; message: "Inc" }>().make({
      init: { state: { count: 0 } },
      update: () => (state) => ({ state: { count: state.count + 1 } }),
      makeViewModel: (state) => state.count
    })
    const middle = program<{ state: object }>().withChildren({ Leaf: child(leaf) }).make({
      init: { state: {} },
      makeViewModel: (_, children) => children.Leaf.instance()
    })
    const top = program<{ state: Readonly<{ generation: number }>; message: "Restart" }>().withChildren({
      Mid: child(middle, { key: (state) => state.generation })
    }).make({
      init: { state: { generation: 0 } },
      update: () => (state) => ({ state: { generation: state.generation + 1 } }),
      makeViewModel: (_, children) => ({ mid: children.Mid.instance(), leaf: children.Mid() })
    })
    const drawn = top.makeViewModel(top.init.state)
    const restarted = accepted(top.update("Restart")(top.init.state)).state
    // The new middle parent's leaf is its first start, as the old one's was.
    expect(top.makeViewModel(restarted).leaf).toBe(drawn.leaf)
    const sent: Array<MessageOf<typeof top>> = []
    const dispatch: Dispatch<MessageOf<typeof top>> = (message) => void sent.push(message)
    forwardTo(forwardTo(dispatch, "Mid"), { _tag: "Leaf", instance: drawn.leaf })("Inc")
    forwardTo(forwardTo(dispatch, { _tag: "Mid", instance: drawn.mid }), { _tag: "Leaf", instance: drawn.leaf })("Inc")
    const [leafOnly, both] = sent as [MessageOf<typeof top>, MessageOf<typeof top>]
    expect(top.update(leafOnly)(restarted)).not.toBe(reject)
    expect(top.update(both)(restarted)).toBe(reject)
  })

  test("in a run, a message of a view drawn for an instance that is gone is ignored", () => {
    const ignored: Array<ShownAll> = []
    const { app } = start(shown, { onIgnored: ({ message }) => void ignored.push(message) })
    const maybe = forwardTo(app.dispatch, { _tag: "Maybe", instance: Opt.getOrThrow(app.viewModel().maybe) })
    app.dispatch(toggled)
    app.dispatch(toggled)
    maybe(bump)
    expect(ignored).toEqual([{ _tag: "Maybe", instance: 2, message: bump }])
    expect(app.viewModel().maybe).toEqual(Opt.some(4))
  })

  test("the instance of a child at an id that is not there is a defect that names it and its id", () => {
    const Peek = program<{ state: object }>()
    const peek = Peek.withChildren({ Row: childById(loader, { ids: () => [1] }) }).make({
      init: { state: {} },
      onEvent: { Row: () => (state) => ({ state }) },
      makeViewModel: (_, children) => children.Row.instance(9)
    })
    const error = thrown(() => peek.makeViewModel(peek.init.state))
    expect(error).toBeInstanceOf(CompositionDefect)
    expect(error).toMatchObject({ child: "Row", id: 9, message: "The instance of \"Row\", which is not in this state" })
  })

  test("a subscription's message carries its instance, and is rejected once that instance is gone, by id and alone", () => {
    const first = after(added(1)).state
    const key = Opt.getOrThrow(Arr.head(rowList.subscriptions(first)))
    expect(key).toEqual({ _tag: "Row", id: 1, instance: 1, key: "bumps" })
    const lifted = rowList.listen(key)
    const message = Opt.getOrThrow(Effect.runSync(Channel.runHead(lifted)))
    expect(message).toEqual({ _tag: "Row", id: 1, instance: 1, message: { _tag: "Bumped" } })
    expect(rowList.update(message)(first)).not.toBe(reject)
    const again = applyAll(rowList.update, [{ _tag: "Removed", id: 1 }, added(1)], first).state
    expect(rowList.update(message)(again)).toBe(reject)
    const opened = singleAfter("Opened").state
    const alone = Opt.getOrThrow(Arr.head(single.subscriptions(opened)))
    expect(alone).toEqual({ _tag: "One", instance: 1, key: "bumps" })
    const heard = Opt.getOrThrow(Effect.runSync(Channel.runHead(single.listen(alone))))
    expect(heard).toEqual({ _tag: "One", instance: 1, message: { _tag: "Bumped" } })
    expect(single.update(heard)(opened)).not.toBe(reject)
    expect(single.update(heard)(singleAfter("Opened", "Closed", "Opened").state)).toBe(reject)
  })

  test("the message that a child's subscription ends with carries its name, its id and its instance, as the others do", () => {
    const download = program<{ state: boolean; message: "Finished"; key: "download" }>().make({
      init: { state: false },
      update: () => () => ({ state: true }),
      subscriptions: (finished) => finished ? [] : ["download"],
      listen: () => Channel.end("Finished" as const),
      makeViewModel: (finished) => finished
    })
    const page = program<{ state: Readonly<{ ids: ReadonlyArray<number> }> }>().withChildren({
      Main: child(download),
      Row: childById(download, { ids: (state) => state.ids })
    }).make({ init: { state: { ids: [7] } }, makeViewModel: () => null })
    const last = page.subscriptions(page.init.state).map((key) => Effect.runSync(Channel.runDrain(page.listen(key))))
    expect(last).toEqual([
      { _tag: "Main", instance: 1, message: "Finished" },
      { _tag: "Row", id: 7, instance: 2, message: "Finished" }
    ])
  })
})

describe("the children that the library keeps", () => {
  test("init starts each child its first state lists, with its first commands, by the order of the names as JavaScript gives the keys, then of the ids as listed", () => {
    const Started = program<{ state: Readonly<{ ids: ReadonlyArray<number> }>; command: "Boot" }>()
    const started = Started.withChildren({
      Second: childById(loader, { ids: (state) => state.ids }),
      "01": child(loader),
      First: child(loader),
      "4294967295": child(loader),
      "7": child(loader),
      "-1": child(loader),
      "2": child(loader)
    }).make({
      init: { state: { ids: [3, 1] }, commands: ["Boot"] },
      onEvent: {
        Second: () => (state) => ({ state }),
        "01": () => (state) => ({ state }),
        First: () => (state) => ({ state }),
        "4294967295": () => (state) => ({ state }),
        "7": () => (state) => ({ state }),
        "-1": () => (state) => ({ state }),
        "2": () => (state) => ({ state })
      },
      runCommand: () => Effect.succeedNone,
      makeViewModel: () => null
    })
    const load: RowCommand = { _tag: "Load", label: "one" }
    expect(started.init.commands).toEqual([
      "Boot",
      { _tag: "2", instance: 1, command: load },
      { _tag: "7", instance: 2, command: load },
      { _tag: "Second", id: 3, instance: 3, command: load },
      { _tag: "Second", id: 1, instance: 4, command: load },
      { _tag: "01", instance: 5, command: load },
      { _tag: "First", instance: 6, command: load },
      { _tag: "4294967295", instance: 7, command: load },
      { _tag: "-1", instance: 8, command: load }
    ])
    expect(started.init.state.starts).toBe(8)
  })

  test("a step that lists several children anew starts them by the order of the names, then of the ids as listed, each with the next number", () => {
    type Desk = Readonly<{ rows: ReadonlyArray<number>; open: boolean; cells: ReadonlyArray<number> }>
    const Desk = program<{ state: Desk; message: "Opened" }>()
    const desk = Desk.withChildren({
      Rows: childById(ticker, { ids: (state) => state.rows }),
      Alone: childWhen(ticker, { there: (state) => state.open }),
      Cells: childById(ticker, { ids: (state) => state.cells })
    }).make({
      init: { state: { rows: [], open: false, cells: [] } },
      update: () => () => ({ state: { rows: [5, 2], open: true, cells: [9] } }),
      makeViewModel: () => null
    })
    const { state } = applyAll(desk.update, ["Opened"], desk.init.state)
    expect({
      rows: state.own.rows.map((id) => Opt.map(HashMap.get(state.children.Rows, id), (row) => row.instance)),
      alone: Opt.map(state.children.Alone, (alone) => alone.instance),
      cells: Opt.map(HashMap.get(state.children.Cells, 9), (cell) => cell.instance),
      starts: state.starts
    }).toEqual({ rows: [Opt.some(1), Opt.some(2)], alone: Opt.some(3), cells: Opt.some(4), starts: 4 })
  })

  test("a child that a step lists anew is started, with its first commands lifted with its number", () => {
    const before = after(added(1, "a")).state
    const { state, commands } = applyAll(rowList.update, [added(2, "b")], before)
    expect(HashMap.get(state.children.Row, 2)).toEqual(
      Opt.some({ instance: 2, key: undefined, state: { label: "b", count: 0 } })
    )
    expect(commands).toEqual([{ _tag: "Row", id: 2, instance: 2, command: { _tag: "Load", label: "b" } }])
  })

  test("a child that the state no longer lists is dropped, and a message for it is rejected", () => {
    const { state } = after(added(1), { _tag: "Removed", id: 1 })
    expect(HashMap.size(state.children.Row)).toBe(0)
    expect(rowList.update({ _tag: "Row", id: 1, message: { _tag: "Bumped" } })(state)).toBe(reject)
    const closed = singleAfter("Opened", "Closed").state
    expect(Opt.isNone(closed.children.One)).toBe(true)
    expect(single.update({ _tag: "One", message: { _tag: "Bumped" } })(closed)).toBe(reject)
  })

  test("the state after a child is dropped lists none of its keys, by id and alone", () => {
    const listed = after(added(1), added(2)).state
    expect(rowList.subscriptions(listed)).toHaveLength(2)
    const { state } = applyAll(rowList.update, [{ _tag: "Removed", id: 1 }], listed)
    expect(rowList.subscriptions(state)).toEqual([{ _tag: "Row", id: 2, instance: 2, key: "bumps" }])
    const opened = singleAfter("Opened").state
    expect(single.subscriptions(opened)).toEqual([{ _tag: "One", instance: 1, key: "bumps" }])
    expect(single.subscriptions(accepted(single.update({ _tag: "Closed" })(opened)).state)).toEqual([])
  })

  test("other flags leave a child by id as it is, with its state, its commands and its instance", () => {
    const before = after(added(1, "a"), { _tag: "Row", id: 1, message: { _tag: "Bumped" } }).state
    const { state, commands } = applyAll(rowList.update, [{ _tag: "Relabeled", id: 1, label: "b" }], before)
    expect(state.own).not.toBe(before.own)
    expect(state.children).toBe(before.children)
    expect(commands).toEqual([])
    // Listed again in a later step, it starts from the flags of that step.
    const { state: again } = applyAll(rowList.update, [{ _tag: "Removed", id: 1 }, added(1, "c")], state)
    expect(HashMap.get(again.children.Row, 1)).toEqual(
      Opt.some({ instance: 2, key: undefined, state: { label: "c", count: 0 } })
    )
  })

  test("other flags leave a child alone as it is, and another key starts it again, from the flags of that step", () => {
    type Seeded = Readonly<{ seed: number; bumps: number }>
    const seeded = program<{ state: Seeded; message: "Bumped"; flags: Readonly<{ seed: number }> }>().make({
      init: (flags) => ({ state: { seed: flags.seed, bumps: 0 } }),
      update: () => (state) => ({ state: { ...state, bumps: state.bumps + 1 } }),
      makeViewModel: (state) => state.seed
    })
    type Seeds = Readonly<{ seed: number; turn: number }>
    const Seeds = program<{ state: Seeds; message: "Turned" | "Reseeded" }>()
    const seeds = Seeds.withChildren({
      Seeded: childWhen(seeded, { flags: (state) => Opt.some({ seed: state.seed }), key: ({ turn }) => ({ turn }) })
    }).make({
      init: { state: { seed: 1, turn: 0 } },
      update: (message) => (state) =>
        message === "Turned"
          ? { state: { ...state, turn: state.turn + 1 } }
          : { state: { ...state, seed: state.seed + 1 } },
      makeViewModel: () => null
    })
    const bumped = applyAll(seeds.update, [{ _tag: "Seeded", message: "Bumped" }], seeds.init.state).state
    const reseeded = applyAll(seeds.update, ["Reseeded"], bumped).state
    expect(reseeded.own.seed).toBe(2)
    expect(reseeded.children).toBe(bumped.children)
    const turned = applyAll(seeds.update, ["Turned"], reseeded).state
    expect(turned.children.Seeded).toEqual(Opt.some({ instance: 2, key: { turn: 1 }, state: { seed: 2, bumps: 0 } }))
  })

  test("another key starts a child alone again, and a key equal by Equal, a struct made anew, keeps it", () => {
    const opened = singleAfter("Opened").state
    const noted = accepted(single.update({ _tag: "Noted" })(opened))
    expect(instanceOf(noted.state)).toEqual(Opt.some(1))
    expect(noted.state.children).toBe(opened.children)
    const renewed = accepted(single.update({ _tag: "Renewed" })(opened))
    expect(instanceOf(renewed.state)).toEqual(Opt.some(2))
    expect(renewed.commands).toEqual([{ _tag: "One", instance: 2, command: { _tag: "Load", label: "one" } }])
  })

  describe("a key that gives a function made anew", () => {
    // "Copied" makes the own state anew, equal to the one before.
    const Restless = program<{ state: Ticks; message: "Copied" }>()
    const restless = Restless.withChildren({ Ticker: child(ticker, { key: () => () => undefined }) }).make({
      init: { state: noTicks },
      update: () => (state) => ({ state: { ...state } }),
      makeViewModel: () => null
    })
    const ticked = applyAll(restless.update, [{ _tag: "Ticker", message: { _tag: "Tick" } }], restless.init.state).state
    const tickerOf = (state: StateOf<typeof restless>) =>
      Opt.map(state.children.Ticker, ({ instance, state }) => ({ instance, state }))

    test("starts the child again at a step that makes the own state anew, from its init, with no error", () => {
      expect(tickerOf(ticked)).toEqual(Opt.some({ instance: 1, state: { ticks: 1 } }))
      const { state } = applyAll(restless.update, ["Copied"], ticked)
      expect(tickerOf(state)).toEqual(Opt.some({ instance: 2, state: noTicks }))
    })
  })

  test("a step that removes an id and lists it again keeps the child, whatever its flags", () => {
    const before = after(added(1, "a"), added(2, "b")).state
    const { state } = applyAll(rowList.update, [{
      _tag: "Replaced",
      rows: [{ id: 2, label: "other" }, { id: 1, label: "a" }]
    }], before)
    expect([instanceAt(state, 1), instanceAt(state, 2)]).toEqual([Opt.some(1), Opt.some(2)])
  })

  test("a step that lists another id in the place of one, with the same flags, drops the one and starts the other", () => {
    const before = after(added(1, "a"), added(2, "b")).state
    const { state } = applyAll(rowList.update, [{
      _tag: "Replaced",
      rows: [{ id: 1, label: "a" }, { id: 3, label: "b" }]
    }], before)
    expect([instanceAt(state, 1), instanceAt(state, 2), instanceAt(state, 3)]).toEqual([
      Opt.some(1),
      Opt.none(),
      Opt.some(3)
    ])
  })

  test("an id listed twice is a CompositionDefect, in update and in init", () => {
    const twice = compositionDefect({ message: "The children \"Row\" list the same id twice", child: "Row", id: 1 })
    expect(() => after(added(1), added(1))).toThrow(twice)
    const Twice = program<{ state: Readonly<{ ids: ReadonlyArray<number> }>; flags: number }>()
    const twiceAtStart = Twice.withChildren({ Row: childById(loader, { ids: (state) => state.ids }) }).make({
      init: (id) => ({ state: { ids: [id, id] } }),
      onEvent: { Row: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
    expect(() => twiceAtStart.init(1)).toThrow(twice)
    // A first step that is a value is taken as the parent is made.
    const Once = program<{ state: Readonly<{ ids: ReadonlyArray<number> }> }>()
    const makeTwice = () =>
      Once.withChildren({ Row: childById(loader, { ids: (state) => state.ids }) }).make({
        init: { state: { ids: [1, 1] } },
        onEvent: { Row: () => (state) => ({ state }) },
        makeViewModel: () => null
      })
    expect(makeTwice).toThrow(twice)
  })

  // It holds a part of the invariant "The children are those the parent's own state lists…" of docs/invariants.md:
  // children by id whose ids give the same listing are not reconciled, a cost bounded by `ids` being pure. The state
  // written by hand, which holds none of the children its own state lists and whose fate `Kept` leaves unspecified, is
  // only the probe that shows what is reconciled: a reconciliation would start the row.
  test("children by id whose ids give the very same object, or an array of the same ids made anew, are left as they are, and others are reconciled", () => {
    type Short = Readonly<{ ids: ReadonlyArray<number>; notes: number }>
    const Short = program<{ state: Short; message: "Noted" | "Relisted" | "Renumbered" }>()
    const short = Short.withChildren({ Row: childById(loader, { ids: (state) => state.ids }) }).make({
      init: { state: { ids: [1], notes: 0 } },
      update: (message) => (state) => {
        switch (message) {
          case "Noted":
            return { state: { ...state, notes: state.notes + 1 } }
          case "Relisted":
            return { state: { ...state, ids: [...state.ids] } }
          case "Renumbered":
            return { state: { ...state, ids: state.ids.map((id) => id + 1) } }
        }
      },
      onEvent: { Row: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
    const bare: StateOf<typeof short> = { ...short.init.state, children: { Row: HashMap.empty() } }
    const noted = accepted(short.update("Noted")(bare)).state
    expect(noted.own.notes).toBe(1)
    expect(noted.children).toBe(bare.children)
    const relisted = accepted(short.update("Relisted")(bare)).state
    expect(relisted.own.ids).not.toBe(bare.own.ids)
    expect(relisted.children).toBe(bare.children)
    const renumbered = accepted(short.update("Renumbered")(bare)).state
    expect(Arr.map([1, 2], (id) => Opt.map(HashMap.get(renumbered.children.Row, id), (kept) => kept.instance)))
      .toEqual([Opt.none(), Opt.some(2)])
  })

  test("children by id whose flags give an array made anew, of the same ids, are left as they are, whatever the flags", () => {
    const listed = after(added(1, "a")).state
    const bare: RowsState = { ...listed, children: { Row: HashMap.empty() } }
    const relabeled = accepted(rowList.update({ _tag: "Relabeled", id: 1, label: "b" })(bare)).state
    expect(relabeled.own.rows).toEqual([{ id: 1, label: "b" }])
    expect(relabeled.children).toBe(bare.children)
  })

  test("children by id whose ids are the very same set are left as they are", () => {
    type Loose = Readonly<{ ids: ReadonlySet<number>; notes: number }>
    const Loose = program<{ state: Loose; message: "Noted" }>()
    const loose = Loose.withChildren({ Row: childById(loader, { ids: (state) => state.ids }) }).make({
      init: { state: { ids: new Set([1]), notes: 0 } },
      update: () => (state) => ({ state: { ...state, notes: state.notes + 1 } }),
      onEvent: { Row: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
    const bare: StateOf<typeof loose> = { ...loose.init.state, children: { Row: HashMap.empty() } }
    const noted = accepted(loose.update("Noted")(bare)).state
    expect(noted.own.notes).toBe(1)
    expect(noted.children).toBe(bare.children)
  })

  test("children by id whose ids are a set made anew, of as many ids, are reconciled", () => {
    type Loose = Readonly<{ ids: ReadonlySet<number> }>
    const Loose = program<{ state: Loose; message: "Renumbered" }>()
    const loose = Loose.withChildren({ Row: childById(loader, { ids: (state) => state.ids }) }).make({
      init: { state: { ids: new Set([1]) } },
      update: () => (state) => ({ state: { ids: new Set(Arr.map([...state.ids], (id) => id + 1)) } }),
      onEvent: { Row: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
    const { state } = applyAll(loose.update, ["Renumbered"], loose.init.state)
    expect(Arr.map([1, 2], (id) => Opt.map(HashMap.get(state.children.Row, id), (kept) => kept.instance)))
      .toEqual([Opt.none(), Opt.some(2)])
  })
})

describe("what a parent tells its children", () => {
  test("a child that the step lists anew is started before it is told", () => {
    const { state, commands } = after({ _tag: "AddedAndNudged", id: 1, label: "a" })
    expect(instanceAt(state, 1)).toEqual(Opt.some(1))
    expect(countAt(state, 1)).toEqual(Opt.some(10))
    expect(commands).toEqual([{ _tag: "Row", id: 1, instance: 1, command: { _tag: "Load", label: "a" } }])
  })

  test("children are told in order, each to its end: the events of one are handled before the next is told", () => {
    const before = after(added(1, "a"), added(2, "b")).state
    const { commands } = applyAll(rowList.update, [{ _tag: "DismissedAll", onLeft: "heard" }], before)
    expect(commands).toEqual([
      { _tag: "Row", id: 1, instance: 1, command: { _tag: "Load", label: "a" } },
      { _tag: "Heard", id: 1 },
      { _tag: "Row", id: 2, instance: 2, command: { _tag: "Load", label: "b" } },
      { _tag: "Heard", id: 2 }
    ])
  })

  test("telling a child that is not there once the step is reconciled is a CompositionDefect naming it and the message", () => {
    const error = thrown(() => after(added(1), { _tag: "ToldMissing" }))
    expect(error).toBeInstanceOf(CompositionDefect)
    expect(error).toMatchObject({
      _tag: "CompositionDefect",
      message: "The external message Nudged to \"Row\", which is not in this state",
      child: "Row",
      id: 99,
      on: "Nudged"
    })
  })

  test("a child that an earlier answer of the same step dropped is told nothing, and it is no defect", () => {
    // The first row answers with an event, whose handler drops every row: the second is gone when its turn comes.
    const before = after(added(1, "a"), added(2, "b")).state
    const { state, commands } = applyAll(rowList.update, [{ _tag: "DismissedAll", onLeft: "dropAll" }], before)
    expect(HashMap.size(state.children.Row)).toBe(0)
    expect(commands).toEqual([{ _tag: "Row", id: 1, instance: 1, command: { _tag: "Load", label: "a" } }])
  })

  test("a child that an earlier answer of the same step started again is told nothing", () => {
    // The first child's event gives another key: both start again, and the second, another instance, is not told.
    type Turn = Readonly<{ turn: number }>
    const Pair = program<{ state: Turn; message: "DismissedBoth" }>()
    const declared = { flags: ({ turn }: Turn) => `${turn}`, key: ({ turn }: Turn) => turn }
    const pair = Pair.withChildren({ First: child(labelled, declared), Second: child(labelled, declared) }).make({
      init: { state: { turn: 0 } },
      update: () => (state) => ({
        state,
        tell: [{ _tag: "First", message: { _tag: "Dismissed" } }, { _tag: "Second", message: { _tag: "Dismissed" } }]
      }),
      onEvent: {
        First: () => ({ turn }) => ({ state: { turn: turn + 1 } }),
        Second: () => (state) => ({ state })
      },
      makeViewModel: () => null
    })
    const { state, commands } = applyAll(pair.update, ["DismissedBoth"], pair.init.state)
    expect([state.children.First, state.children.Second].map(Opt.map(({ instance }) => instance)))
      .toEqual([Opt.some(3), Opt.some(4)])
    expect(commands).toEqual([
      { _tag: "First", instance: 1, command: { _tag: "Load", label: "0" } },
      { _tag: "First", instance: 3, command: { _tag: "Load", label: "1" } },
      { _tag: "Second", instance: 4, command: { _tag: "Load", label: "1" } }
    ])
  })

  test("every child listens that listening lists", () => {
    const listening = after(added(1), added(2)).state
    expect(rowList.subscriptions(listening).map(keyText).sort()).toEqual([
      keyText({ _tag: "Row", id: 1, instance: 1, key: "bumps" }),
      keyText({ _tag: "Row", id: 2, instance: 2, key: "bumps" })
    ])
    expect(rowList.subscriptions(applyAll(rowList.update, [{ _tag: "Quieted" }], listening).state))
      .toEqual([])
  })
})

describe("what a parent reads of its children", () => {
  // A lamp that its button flips, telling its parent, and that its parent may flip: whether it is on is its output.
  type Lamp = Readonly<{ on: boolean }>
  type Flip = Readonly<{ _tag: "Flip" }>
  const flip: Flip = { _tag: "Flip" }
  const lamp = program<{ state: Lamp; message: "Pressed"; event: "Flipped"; external: Flip; output: boolean }>()
    .make({
      init: { state: { on: false } },
      update: () => (state) => ({ state: { on: !state.on }, events: ["Flipped"] }),
      external: () => (state) => ({ state: { on: !state.on } }),
      output: (state) => state.on,
      makeViewModel: (state) => (state.on ? "on" : "off")
    })
  // A room that writes down what it reads of its lamps, and counts those that are on.
  type Room = Readonly<{ seen: ReadonlyArray<unknown>; lamps: ReadonlyArray<number>; desk: boolean }>
  type Look = "Looked" | "FlipCeiling"
  const Room = program<{ state: Room; message: Look; external: Look; output: number }>()
  const room = Room.withChildren({
    Ceiling: child(lamp),
    Desk: childWhen(lamp, { there: (state) => state.desk }),
    Wall: childById(lamp, { ids: (state) => state.lamps })
  }).make({
    init: { state: { seen: [], lamps: [1, 2], desk: false } },
    update: (message, children) => (state) => {
      const seen = [
        children.Ceiling.output(),
        children.Desk.output(),
        ...state.lamps.map((id) => children.Wall.output(id))
      ]
      return message === "Looked"
        ? { state: { ...state, seen } }
        : { state: { ...state, seen }, tell: [{ _tag: "Ceiling", message: flip }] }
    },
    external: (message, children) => (state) =>
      message === "Looked"
        ? { state: { ...state, seen: [children.Ceiling.output()] } }
        : { state: { ...state, seen: [children.Ceiling.output()] }, tell: [{ _tag: "Ceiling", message: flip }] },
    onEvent: {
      Ceiling: (_, children) => (state) => ({ state: { ...state, seen: [children.Ceiling.output()] } }),
      Desk: () => (state) => ({ state }),
      Wall: (id, _, children) => (state) => ({ state: { ...state, seen: [id, children.Wall.output(id)] } })
    },
    output: (state, children) =>
      [children.Ceiling.output(), ...Opt.toArray(children.Desk.output()), ...state.lamps.map(children.Wall.output)]
        .filter((on) => on).length,
    makeViewModel: (state, children) => ({
      ceiling: { viewModel: children.Ceiling(), on: children.Ceiling.output() },
      desk: children.Desk.output(),
      wall: state.lamps.map((id) => children.Wall.output(id))
    })
  })
  const lit = stateOf(room, { seen: [], lamps: [1, 2], desk: true }, {
    Ceiling: { on: true },
    Wall: [[2, { on: true }]]
  })

  test("update reads the outputs of the children as they were before its step", () => {
    const { state } = accepted(room.update("FlipCeiling")(lit))
    expect(state.own.seen).toEqual([true, Opt.some(false), false, true])
    expect(stateAt(state.children.Ceiling)).toEqual({ on: false })
    expect(accepted(room.external("Looked")(lit)).state.own.seen).toEqual([true])
    const flipped = accepted(room.external("FlipCeiling")(lit)).state
    expect(flipped.own.seen).toEqual([true])
    expect(stateAt(flipped.children.Ceiling)).toEqual({ on: false })
  })

  test("a child that the step keeps, and tells before anything else changes it, is told in the state that it read", () => {
    // A lamp told what its parent read of it, whose external is a defect where its state says otherwise; and a bell
    // whose ring its parent answers by flipping the lamp.
    const checked = program<{ state: Lamp; message: "Pressed"; external: boolean | Flip; output: boolean }>().make({
      init: { state: { on: false } },
      update: () => (state) => ({ state: { on: !state.on } }),
      external: (told) => (state) => {
        if (typeof told !== "boolean") return { state: { on: !state.on } }
        if (state.on !== told) throw defect("told what its output ruled out")
        return { state }
      },
      output: (state) => state.on,
      makeViewModel: () => null
    })
    const bell = program<{ state: object; message: "Pressed"; event: "Rang"; external: "Ring" }>().make({
      init: { state: {} },
      update: () => (state) => ({ state }),
      external: () => (state) => ({ state, events: ["Rang"] }),
      makeViewModel: () => null
    })
    type Told = "Kept" | "KeptById" | "Restarted" | "AfterBell"
    const Desk = program<
      { state: Readonly<{ key: number; ids: ReadonlyArray<number> }>; message: Told; external: "Kept" }
    >()
    const desk = Desk.withChildren({
      Lamp: child(checked, { key: (state) => state.key }),
      Lamps: childById(checked, { ids: (state) => state.ids }),
      Bell: child(bell)
    }).make({
      init: { state: { key: 0, ids: [] } },
      update: (message, children) => (state) => {
        const read = { _tag: "Lamp", message: children.Lamp.output() } as const
        return message === "Kept"
          ? { state, tell: [read] }
          : message === "KeptById"
          ? { state, tell: [{ _tag: "Lamps", id: 1, message: children.Lamps.output(1) }] }
          : message === "Restarted"
          ? { state: { ...state, key: state.key + 1 }, tell: [read] }
          : { state, tell: [{ _tag: "Bell", message: "Ring" }, read] }
      },
      external: (_, children) => (state) => ({ state, tell: [{ _tag: "Lamp", message: children.Lamp.output() }] }),
      onEvent: { Bell: () => (state) => ({ state, tell: [{ _tag: "Lamp", message: flip }] }) },
      makeViewModel: () => null
    })
    const on = stateOf(desk, { key: 0, ids: [1] }, { Lamp: { on: true }, Lamps: [[1, { on: true }]] })
    expect(stateAt(accepted(desk.update("Kept")(on)).state.children.Lamp)).toEqual({ on: true })
    expect(stateAt(desk.external("Kept")(on).state.children.Lamp)).toEqual({ on: true })
    const byId = accepted(desk.update("KeptById")(on)).state.children.Lamps
    expect(Opt.map(HashMap.get(byId, 1), (row) => row.state)).toEqual(Opt.some({ on: true }))
    expect(thrown(() => desk.update("Restarted")(on))).toBeInstanceOf(InvariantDefect)
    expect(thrown(() => desk.update("AfterBell")(on))).toBeInstanceOf(InvariantDefect)
  })

  test("a handler of onEvent reads the outputs as the child's step left them", () => {
    const off = stateOf(room, { seen: [], lamps: [1, 2], desk: false })
    expect(accepted(room.update({ _tag: "Ceiling", message: "Pressed" })(off)).state.own.seen).toEqual([true])
    expect(accepted(room.update({ _tag: "Wall", id: 2, message: "Pressed" })(off)).state.own.seen).toEqual([2, true])
  })

  test("a handler of onEvent reads the outputs as the earlier handlers of the step, with what they told, left them", () => {
    // A switch whose press raises two events: the handler of the first flips the lamp, and that of the second reads it.
    const toggle = program<{ state: object; message: "Pressed"; event: "Told" | "Looked" }>().make({
      init: { state: {} },
      update: () => (state) => ({ state, events: ["Told", "Looked"] }),
      makeViewModel: () => null
    })
    const Hall = program<{ state: Readonly<{ seen: ReadonlyArray<boolean> }> }>()
    const hall = Hall.withChildren({ Lamp: child(lamp), Toggle: child(toggle) }).make({
      init: { state: { seen: [] } },
      onEvent: {
        Lamp: () => (state) => ({ state }),
        Toggle: (event, children) => (state) =>
          event === "Told"
            ? { state, tell: [{ _tag: "Lamp", message: flip }] }
            : { state: { seen: [...state.seen, children.Lamp.output()] } }
      },
      makeViewModel: () => null
    })
    const { state } = accepted(hall.update({ _tag: "Toggle", message: "Pressed" })(hall.init.state))
    expect(state.own.seen).toEqual([true])
  })

  test("an output is read as a view model is: a value, an Option for a child that may not be there, by id", () => {
    expect(room.makeViewModel(lit)).toEqual({
      ceiling: { viewModel: "on", on: true },
      desk: Opt.some(false),
      wall: [false, true]
    })
    expect(room.makeViewModel(room.init.state).desk).toEqual(Opt.none())
    expect(room.output(lit)).toBe(2)
    expect(room.output(room.init.state)).toBe(0)
  })

  test("a parent's output is read by its own parent", () => {
    const House = program<{ state: object }>()
    const house = House.withChildren({ Room: child(room) }).make({
      init: { state: {} },
      makeViewModel: (_, children) => children.Room.output()
    })
    expect(house.makeViewModel(stateOf(house, {}, { Room: lit }))).toBe(2)
  })

  test("subscriptions reads the outputs of the children of the state it is given", () => {
    // A hall that listens for the dark while its ceiling's lamp is off, and to each lamp of its wall that is on.
    type Key = "Dark" | Readonly<{ _tag: "Lit"; id: number }>
    const Hall = program<{ state: Readonly<{ lamps: ReadonlyArray<number> }>; key: Key }>()
    const hall = Hall.withChildren({
      Ceiling: child(lamp),
      Wall: childById(lamp, { ids: (state) => state.lamps })
    }).make({
      init: { state: { lamps: [1, 2] } },
      subscriptions: (state, children) => [
        ...(children.Ceiling.output() ? [] : ["Dark" as const]),
        ...state.lamps.filter((id) => children.Wall.output(id)).map((id) => ({ _tag: "Lit", id }) as const)
      ],
      listen: () => Channel.never,
      onEvent: { Ceiling: () => (state) => ({ state }), Wall: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
    expect(hall.subscriptions(hall.init.state)).toEqual(["Dark"])
    const lit = stateOf(hall, { lamps: [1, 2] }, { Ceiling: { on: true }, Wall: [[2, { on: true }]] })
    expect(hall.subscriptions(lit)).toEqual([{ _tag: "Lit", id: 2 }])
    // A child's step alone, which leaves the hall's own state the very same, changes what the hall lists.
    const pressed = accepted(hall.update({ _tag: "Wall", id: 1, message: "Pressed" })(lit)).state
    expect(pressed.own).toBe(lit.own)
    expect(hall.subscriptions(pressed)).toEqual([{ _tag: "Lit", id: 1 }, { _tag: "Lit", id: 2 }])
  })

  test("the output of a child at an id that is not there is a defect that names it and its id", () => {
    const Peek = program<{ state: object; message: "Peeked" }>()
    const peek = Peek.withChildren({ Wall: childById(lamp, { ids: () => [1] }) }).make({
      init: { state: {} },
      update: (_, children) => (state) => (children.Wall.output(9) ? { state } : reject),
      onEvent: { Wall: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
    const error = thrown(() => peek.update("Peeked")(peek.init.state))
    expect(error).toBeInstanceOf(CompositionDefect)
    expect(error).toMatchObject({ child: "Wall", id: 9, message: "The output of \"Wall\", which is not in this state" })
  })

  test("a parent reads only the outputs its children declare, and no view model, outside makeViewModel", () => {
    // Each function is given the own state alone, which has no `children`.
    type Own = Readonly<{ looks: number }>
    const Reading = program<{ state: Own; message: "Go"; external: "Went"; output: number; key: "Lit" }>()
    const reading = Reading.withChildren({ Lamp: child(lamp), Counter: child(counter) }).make({
      init: { state: { looks: 0 } },
      update: (_, children) => (state) => {
        expectTypeOf(children.Lamp.output).toEqualTypeOf<() => boolean>()
        expectTypeOf(state).toEqualTypeOf<Own>()
        // @ts-expect-error: the counter declares no output.
        void children.Counter
        // @ts-expect-error: a child's view model is for the view, and is read in `makeViewModel` alone.
        void children.Lamp()
        // @ts-expect-error: so is the number of its instance.
        void children.Lamp.instance
        return { state }
      },
      external: (_, children) => (state) => {
        expectTypeOf(state).toEqualTypeOf<Own>()
        // @ts-expect-error: nor in `external`.
        void children.Lamp()
        return { state }
      },
      onEvent: {
        Lamp: (_, children) => (state) => {
          expectTypeOf(state).toEqualTypeOf<Own>()
          // @ts-expect-error: nor in `onEvent`.
          void children.Lamp()
          return { state }
        },
        Counter: () => (state) => ({ state })
      },
      output: (state, children) => {
        expectTypeOf(state).toEqualTypeOf<Own>()
        // @ts-expect-error: nor in `output`.
        void children.Lamp()
        return state.looks
      },
      subscriptions: (state, children) => {
        expectTypeOf(state).toEqualTypeOf<Own>()
        expectTypeOf(children.Lamp.output).toEqualTypeOf<() => boolean>()
        // @ts-expect-error: nor in `subscriptions`.
        void children.Lamp()
        // @ts-expect-error: the counter declares no output.
        void children.Counter
        return children.Lamp.output() ? ["Lit"] : []
      },
      listen: () => Channel.never,
      makeViewModel: (_, children) => {
        // @ts-expect-error: the counter declares no output.
        void children.Counter.output
        expectTypeOf(children.Counter.instance).toEqualTypeOf<() => number>()
        return children.Lamp.output()
      }
    })
    expectTypeOf<ViewModelOf<typeof reading>>().toEqualTypeOf<boolean>()
  })

  test("a parent's functions written apart from make are typed by what its children output and are told", () => {
    type Hall = Readonly<{ ids: ReadonlyArray<number>; lit: number }>
    type Go = Readonly<{ _tag: "Go" }>
    const Hall = program<{ state: Hall; message: Go; external: Go; output: number; key: "Lit" }>()
    // Declared apart from `withChildren`, so that the handlers are typed by them.
    const lamps = {
      Main: child(lamp),
      Wall: childById(lamp, { ids: (state: Hall) => state.ids }),
      Ticker: child(ticker)
    }
    expectTypeOf<TellOf<typeof lamps>>().toEqualTypeOf<
      Readonly<{ _tag: "Main"; message: Flip }> | (Readonly<{ _tag: "Wall"; message: Flip }> & Readonly<{ id: number }>)
    >()
    expectTypeOf<OutputsOf<typeof lamps>>().toEqualTypeOf<{
      readonly Main: Readonly<{ output: () => boolean }>
      readonly Wall: Readonly<{ output: (id: number) => boolean }>
    }>()
    expectTypeOf<TellOf<{ Ticker: typeof lamps.Ticker }>>().toEqualTypeOf<never>()
    const lit = (state: Hall, children: OutputsOf<typeof lamps>): number =>
      state.ids.filter((id) => children.Wall.output(id)).length
    const update = (_: Go, children: OutputsOf<typeof lamps>) =>
    (state: Hall): Transition<
      Hall,
      never,
      never,
      TellOf<typeof lamps>
    > => ({ state: { ...state, lit: lit(state, children) }, tell: [{ _tag: "Main", message: flip }] })
    const external = () => (state: Hall): Step<Hall, never, never, TellOf<typeof lamps>> => ({
      state,
      tell: state.ids.map((id) => ({ _tag: "Wall", id, message: flip }))
    })
    const flipped = (_: number, __: "Flipped", children: OutputsOf<typeof lamps>) => (state: Hall) => ({
      state: { ...state, lit: lit(state, children) }
    })
    const output = (state: Hall, children: OutputsOf<typeof lamps>) => lit(state, children)
    const subscriptions = (state: Hall, children: OutputsOf<typeof lamps>): ReadonlyArray<"Lit"> =>
      lit(state, children) > 0 ? ["Lit"] : []
    const hall = Hall.withChildren(lamps).make({
      init: { state: { ids: [1, 2], lit: 0 } },
      update,
      external,
      onEvent: { Main: () => (state) => ({ state }), Wall: flipped },
      output,
      subscriptions,
      listen: () => Channel.never,
      // What `makeViewModel` is given has the outputs too.
      makeViewModel: (state, children) => lit(state, children)
    })
    const told = hall.external({ _tag: "Go" })(hall.init.state).state
    expect(hall.makeViewModel(told)).toBe(2)
    expect([hall.output(hall.init.state), hall.output(told)]).toEqual([0, 2])
    expect(hall.subscriptions(hall.init.state).includes("Lit")).toBe(false)
    expect(hall.subscriptions(told).includes("Lit")).toBe(true)
    const counted = hall.update({ _tag: "Go" })(told)
    expect(counted === reject ? undefined : counted.state.own.lit).toBe(2)
    const pressed = hall.update({ _tag: "Wall", id: 1, message: "Pressed" })(told)
    expect(pressed === reject ? undefined : pressed.state.own.lit).toBe(1)
    // @ts-expect-error: a lamp is told its external messages alone, not its own.
    const own: TellOf<typeof lamps> = { _tag: "Main", message: "Pressed" }
    // @ts-expect-error: children by id are told with an id.
    const unplaced: TellOf<typeof lamps> = { _tag: "Wall", message: flip }
    // @ts-expect-error: the ticker has no external messages.
    const quiet: TellOf<typeof lamps> = { _tag: "Ticker", message: flip }
    // @ts-expect-error: the ticker declares no output.
    const unread = (children: OutputsOf<typeof lamps>) => children.Ticker
    void [own, unplaced, quiet, unread]
  })

  test("a program has an output exactly when it names one, and one without children reads none", () => {
    expectTypeOf<OutputOf<typeof lamp>>().toEqualTypeOf<boolean>()
    expectTypeOf<OutputOf<typeof room>>().toEqualTypeOf<number>()
    expectTypeOf<OutputOf<typeof counter>>().toEqualTypeOf<never>()
    // @ts-expect-error: an output named is given.
    program<{ state: Lamp; output: boolean }>().make({ init: { state: { on: false } }, makeViewModel: () => null })
    program<{ state: Lamp }>().make({
      init: { state: { on: false } },
      // @ts-expect-error: an output not named is not given.
      output: (state) => state.on,
      makeViewModel: () => null
    })
    program<{ state: Lamp; message: "Pressed" }>().make({
      init: { state: { on: false } },
      // @ts-expect-error: a program without children has no outputs to read.
      update: (_, children) => (state) => ({ state: children === undefined ? state : state }),
      makeViewModel: () => null
    })
    program<{ state: Lamp; external: Flip; output: boolean }>().make({
      init: { state: { on: false } },
      // @ts-expect-error: nor in its `external`.
      external: (_, children) => (state) => ({ state: children === undefined ? state : state }),
      // @ts-expect-error: nor in its `output`.
      output: (state, children) => children === undefined && state.on,
      makeViewModel: () => null
    })
    program<{ state: Lamp; key: "Lit" }>().make({
      init: { state: { on: false } },
      // @ts-expect-error: nor in its `subscriptions`.
      subscriptions: (state, children) => (children === undefined && state.on ? ["Lit"] : []),
      listen: () => Channel.never,
      makeViewModel: () => null
    })
    program<{ state: Lamp }>().make({
      init: { state: { on: false } },
      // @ts-expect-error: nor in its `makeViewModel`, which has no children's view models either.
      makeViewModel: (state, children) => (children === undefined ? state.on : state.on)
    })
  })

  test("what the view model or the output of a child that may not be there throws, its parent's read throws as it is", () => {
    const failure = new Error("burnt out")
    const broken = program<{ state: Lamp; message: "Pressed"; output: boolean }>().make({
      init: { state: { on: false } },
      update: () => (state) => ({ state }),
      output: () => {
        throw failure
      },
      makeViewModel: () => {
        throw failure
      }
    })
    const Shelf = program<{ state: Readonly<{ lit: boolean }>; message: "Looked" }>()
    const shelf = Shelf.withChildren({ Bulb: childWhen(broken, { there: (state) => state.lit }) }).make({
      init: { state: { lit: true } },
      update: (_, children) => () => ({ state: { lit: Opt.isSome(children.Bulb.output()) } }),
      makeViewModel: (_, children) => children.Bulb()
    })
    expect(thrown(() => shelf.update("Looked")(shelf.init.state))).toBe(failure)
    expect(thrown(() => shelf.makeViewModel(shelf.init.state))).toBe(failure)
  })
})

// What the children of a parent that reads are, and what each piece reads, over random histories, is in
// `composition.test.ts`.
describe("what a child reads of its parent", () => {
  type Role = Readonly<{ name: "guest" | "editor" | "admin" }>
  const role = (name: Role["name"]): Role => ({ name })
  type Load = Readonly<{ _tag: "Load"; name: string }>
  // A row starts with a command, and keeps what it answers.
  const row = program<{
    state: Readonly<{ name: string; loaded: boolean }>
    message: "Loaded"
    command: Load
    input: Role
    flags: string
  }>().make({
    init: (name) => ({ state: { name, loaded: false }, commands: [{ _tag: "Load", name }] }),
    update: () => (state) => ({ state: { ...state, loaded: true } }),
    runCommand: () => Effect.succeedSome("Loaded" as const),
    makeViewModel: ({ loaded, name }, role) => ({ name, loaded, canEdit: role.name !== "guest" })
  })
  // Its rows are there for an editor, and an admin has one more. Its own state says nothing of the role.
  let listings = 0
  const board = program<{ state: Readonly<{ rows: ReadonlyArray<string> }>; input: Role }>().withChildren({
    Admin: childWhen(row, {
      flags: (_, role) => role.name === "admin" ? Opt.some("admin") : Opt.none(),
      key: () => null,
      input: (_, role) => role
    }),
    Row: childById(row, {
      flags: (state, role) => {
        listings++
        return role.name === "guest" ? [] : state.rows.map((row) => [row, row] as const)
      },
      input: (_, role) => role
    })
  }).make({
    init: () => ({ state: { rows: ["a"] } }),
    makeViewModel: (state, children, role) => ({
      admin: children.Admin(),
      rows: role.name === "guest" ? [] : state.rows.map((row) => children.Row(row))
    })
  })
  // A level between, which hands the role down and does nothing else.
  const frame = program<{ state: null; input: Role }>()
    .withChildren({ Board: child(board, { input: (_, role) => role }) })
    .make({ init: () => ({ state: null }), makeViewModel: (_, children) => children.Board() })
  type Own = Readonly<{ role: Role; opened: number }>
  const app = program<{ state: Own; message: Partial<Own> }>()
    .withChildren({ Frame: childWhen(frame, { there: ({ opened }) => opened > 0, input: (state) => state.role }) })
    .make({
      init: { state: { role: role("guest"), opened: 1 } },
      update: (change) => (state) => ({ state: { ...state, ...change } }),
      makeViewModel: (_, children) => children.Frame()
    })
  type State = StateOf<typeof app>
  const step = (change: Partial<Own>, state: State) => accepted(app.update(change)(state))
  const loadsOf = (commands: ReadonlyArray<CommandOf<typeof app>> | undefined) =>
    (commands ?? []).map(({ command: { command: { command: { name } } } }) => name)
  const namesOf = (state: State) =>
    Opt.map(app.makeViewModel(state), ({ admin, rows }) => [...Opt.toArray(admin), ...rows].map(({ name }) => name))

  test("another value starts and drops the children of a parent that takes no step, two levels down", () => {
    expect([namesOf(app.init.state), loadsOf(app.init.commands)]).toEqual([Opt.some([]), []])
    const editor = step({ role: role("editor") }, app.init.state)
    expect([namesOf(editor.state), loadsOf(editor.commands)]).toEqual([Opt.some(["a"]), ["a"]])
    const admin = step({ role: role("admin") }, editor.state)
    expect([namesOf(admin.state), loadsOf(admin.commands)]).toEqual([Opt.some(["admin", "a"]), ["admin"]])
    const guest = step({ role: role("guest") }, admin.state)
    expect([namesOf(guest.state), loadsOf(guest.commands)]).toEqual([Opt.some([]), []])
    // The answer to a row dropped so does not apply, though its parent took no step.
    const [load] = editor.commands ?? []
    if (load === undefined) throw new Error("no command")
    const { command: { command: { command: _, ...at }, instance: board }, instance: frame } = load
    const answer: MessageOf<typeof app> = {
      _tag: "Frame",
      instance: frame,
      message: { _tag: "Board", instance: board, message: { ...at, message: "Loaded" } }
    } as never
    expect(app.update(answer)(editor.state)).not.toBe(reject)
    expect(app.update(answer)(guest.state)).toBe(reject)
  })

  test("a step that starts the parent under another value than the last starts its children once", () => {
    const { state: closed } = step({ opened: 0 }, app.init.state)
    expect(loadsOf(step({ opened: 1, role: role("admin") }, closed).commands)).toEqual(["admin", "a"])
  })

  test("an equal value, made anew, settles nothing, and leaves the very same children and view model", () => {
    const { state } = step({ role: role("editor") }, app.init.state)
    const viewModel = app.makeViewModel(state)
    listings = 0
    const again = step({ role: role("editor") }, state)
    expect([again.commands, listings]).toEqual([[], 0])
    expect(again.state.children).toBe(state.children)
    expect(Opt.getOrThrow(app.makeViewModel(again.state))).toBe(Opt.getOrThrow(viewModel))
  })

  test("a child's view model is the very same object under another value that leaves it equal", () => {
    const { state: editor } = step({ role: role("editor") }, app.init.state)
    const { state: admin } = step({ role: role("admin") }, editor)
    const rowOf = (state: State) => Opt.getOrThrow(app.makeViewModel(state)).rows[0]
    expect(rowOf(editor)).toEqual({ name: "a", loaded: false, canEdit: true })
    expect(rowOf(admin)).toBe(rowOf(editor))
  })

  test("a child on the very same state has another view model under another value", () => {
    const leaf = program<{ state: null; input: string }>().make({
      init: { state: null },
      makeViewModel: (_, theme) => ({ theme })
    })
    const page = program<{ state: string; message: string }>()
      .withChildren({ Leaf: child(leaf, { input: (theme) => theme }) })
      .make({
        init: { state: "light" },
        update: (theme) => () => ({ state: theme }),
        makeViewModel: (_, children) => children.Leaf()
      })
    const { state: light } = page.init
    const { state: dark } = accepted(page.update("dark")(light))
    expect(dark.children.Leaf).toBe(light.children.Leaf)
    expect([page.makeViewModel(light), page.makeViewModel(dark)]).toEqual([{ theme: "light" }, { theme: "dark" }])
  })

  test("a value made anew at each call is asked for and compared once for all the children, once each was drawn", () => {
    let asked = 0
    let compared = 0
    class Counted {
      [Equal.symbol](that: Equal.Equal): boolean {
        compared++
        return that instanceof Counted
      }
      [Hash.symbol](): number {
        return 1
      }
    }
    const leaf = program<{ state: number; input: Counted; flags: number }>().make({
      init: (id) => ({ state: id }),
      makeViewModel: (id) => id
    })
    const list = program<{ state: ReadonlyArray<number>; message: number }>()
      .withChildren({
        Leaf: childById(leaf, {
          flags: (ids) => ids.map((id) => [id, id] as const),
          input: () => {
            asked++
            return new Counted()
          }
        })
      })
      .make({
        init: { state: [] },
        update: (id) => (ids) => ({ state: [...ids, id] }),
        makeViewModel: (ids, children) => ids.map((id) => children.Leaf(id))
      })
    // Each is first drawn under a value of its own.
    let state = list.init.state
    for (const id of [1, 2, 3, 4]) {
      state = accepted(list.update(id)(state)).state
      expect(list.makeViewModel(state)).toHaveLength(id)
    }
    asked = compared = 0
    expect(list.makeViewModel(state)).toEqual([1, 2, 3, 4])
    expect({ asked, compared }).toEqual({ asked: 1, compared: 1 })
  })

  test("the input of a declaration, and its key, are asked only of a state where a child of it is there, alone or by id", () => {
    type Pages = Readonly<{ page: Opt.Option<string>; tabs: ReadonlyArray<number>; theme: string }>
    const leaf = program<{ state: null; input: string }>().make({
      init: { state: null },
      makeViewModel: (_, value) => value
    })
    // A parent, which each other value settles.
    const page = program<{ state: null; input: string }>()
      .withChildren({ Leaf: child(leaf, { input: (_, value) => value }) })
      .make({ init: () => ({ state: null }), makeViewModel: (_, children) => children.Leaf() })
    const shown = program<{ state: Pages; message: Partial<Pages> }>().withChildren({
      Page: childWhen(page, {
        there: (state) => Opt.isSome(state.page),
        key: (state) => Opt.isSome(state.page) ? null : defect("the page has a key only while it is there"),
        input: (state) => Opt.getOrElse(state.page, () => defect("the page reads only while it is there"))
      }),
      Tab: childById(page, {
        ids: (state) => state.tabs,
        input: (state) => state.tabs.length === 0 ? defect("the tabs read only while one is there") : state.theme
      })
    }).make({
      init: { state: { page: Opt.none(), tabs: [], theme: "light" } },
      update: (change) => (state) => ({ state: { ...state, ...change } }),
      makeViewModel: ({ tabs }, { Page, Tab }) => ({ page: Page(), tabs: tabs.map((id) => Tab(id)) })
    })
    const changes: ReadonlyArray<Partial<Pages>> = [
      { theme: "dark" },
      { page: Opt.some("a") },
      { tabs: [1] },
      { page: Opt.some("b"), tabs: [1, 2], theme: "light" },
      { tabs: [3], theme: "dark" },
      { page: Opt.none(), tabs: [] },
      { page: Opt.some("b"), tabs: [1] }
    ]
    let state = shown.init.state
    const viewModels = changes.map((change) => {
      state = accepted(shown.update(change)(state)).state
      expect(shown.subscriptions(state)).toEqual([])
      return shown.makeViewModel(state)
    })
    expect(viewModels).toEqual([
      { page: Opt.none(), tabs: [] },
      { page: Opt.some("a"), tabs: [] },
      { page: Opt.some("a"), tabs: ["dark"] },
      { page: Opt.some("b"), tabs: ["light", "light"] },
      { page: Opt.some("b"), tabs: ["dark"] },
      { page: Opt.none(), tabs: [] },
      { page: Opt.some("b"), tabs: ["dark"] }
    ])
  })

  test("nor, where a value starts that child with no step of its parent's, of the value before", () => {
    const leaf = program<{ state: null; input: string }>().make({ init: { state: null }, makeViewModel: (_, it) => it })
    const page = program<{ state: null; input: string }>()
      .withChildren({ Leaf: child(leaf, { input: (_, it) => it }) })
      .make({ init: () => ({ state: null }), makeViewModel: (_, children) => children.Leaf() })
    const book = standalone(
      program<{ state: null; input: Opt.Option<string> }>().withChildren({
        Page: childWhen(page, {
          there: (_, open) => Opt.isSome(open),
          input: (_, open) => Opt.getOrElse(open, () => defect("the page reads only while it is there"))
        })
      }).make({ init: () => ({ state: null }), makeViewModel: (_, children) => children.Page() })
    )
    const { state } = book.init({ input: Opt.none() })
    const opened = book.external({ _tag: "InputChanged", input: Opt.some("a") })(state)
    expect(book.makeViewModel(opened.state)).toEqual(Opt.some("a"))
  })

  test("nor, where a step gives another value and lists one more parent that reads it, of the value before", () => {
    type User = Readonly<{ name: string }>
    const avatar = program<{ state: null; input: User }>().make({
      init: { state: null },
      makeViewModel: (_, { name }) => name
    })
    const profile = program<{ state: null; input: User }>()
      .withChildren({ Avatar: child(avatar, { input: (_, user) => user }) })
      .make({ init: () => ({ state: null }), makeViewModel: (_, children) => children.Avatar() })
    // Its profile is there while somebody is signed in, and reads who.
    const tab = program<{ state: null; input: Opt.Option<User> }>().withChildren({
      Profile: childWhen(profile, {
        there: (_, user) => Opt.isSome(user),
        input: (_, user) => Opt.getOrElse(user, () => defect("the profile reads only while it is there"))
      })
    }).make({ init: () => ({ state: null }), makeViewModel: (_, children) => children.Profile() })
    type Own = Readonly<{ user: Opt.Option<User>; tabs: ReadonlyArray<number> }>
    const browser = program<{ state: Own; message: Partial<Own> }>()
      .withChildren({ Tab: childById(tab, { ids: (state) => state.tabs, input: (state) => state.user }) })
      .make({
        init: { state: { user: Opt.none(), tabs: [1] } },
        update: (change) => (state) => ({ state: { ...state, ...change } }),
        makeViewModel: ({ tabs }, children) => tabs.map((id) => children.Tab(id))
      })
    const signedIn: Partial<Own> = { user: Opt.some({ name: "Ada" }), tabs: [1, 2] }
    // The second tab starts under the new value: what it gives its profile under the one before is a defect.
    const { state } = accepted(browser.update(signedIn)(browser.init.state))
    expect(browser.makeViewModel(state)).toEqual([Opt.some("Ada"), Opt.some("Ada")])
  })

  test("a parent that a step starts beside another of its declaration is asked for its children only under the value that it starts under", () => {
    type Courses = Readonly<Record<string, ReadonlyArray<string>>>
    const work = program<{ state: null }>().make({ init: { state: null }, makeViewModel: () => null })
    const page = program<{ state: string; input: Courses; flags: string }>().withChildren({
      Work: childById(work, {
        ids: (course, courses) => courses[course] ?? defect("a page is of a course that is there")
      })
    }).make({ init: (course) => ({ state: course }), makeViewModel: (course) => course })
    type Own = Readonly<{ courses: Courses; pages: ReadonlyArray<string> }>
    const school = program<{ state: Own; message: string }>().withChildren({
      Page: childById(page, {
        flags: ({ pages }) => pages.map((course) => [course, course] as const),
        input: ({ courses }) => courses
      })
    }).make({
      init: { state: { courses: { algebra: ["Ada"] }, pages: ["algebra"] } },
      // The course added, and its page opened, in one step.
      update: (course) => ({ courses, pages }) => ({
        state: { courses: { ...courses, [course]: [] }, pages: [...pages, course] }
      }),
      makeViewModel: ({ pages }, children) => pages.map((course) => children.Page(course))
    })
    const { state } = accepted(school.update("music")(school.init.state))
    expect(school.makeViewModel(state)).toEqual(["algebra", "music"])
  })

  test("an input is asked once for each own state, for all the children that a step starts, settles and tells", () => {
    const row = program<{ state: ReadonlyArray<number>; external: "Halted"; event: "Stopped"; input: number }>().make({
      init: { state: [] },
      external: (_, halts) => (heard) => ({ state: [...heard, halts], events: ["Stopped"] }),
      makeViewModel: (heard) => heard
    })
    // A parent, which another value settles.
    const panel = program<{ state: null; external: "Halted"; event: "Stopped"; input: number }>()
      .withChildren({ Row: child(row, { input: (_, halts) => halts }) })
      .make({
        init: () => ({ state: null }),
        external: (message) => (state) => ({ state, tell: [{ _tag: "Row", message }] }),
        onEvent: { Row: () => (state) => ({ state, events: ["Stopped"] }) },
        makeViewModel: (_, children) => children.Row()
      })
    let asked = 0
    type Own = Readonly<{ ids: ReadonlyArray<number>; halts: number }>
    const panels = program<{ state: Own; message: Partial<Own> | "HaltClicked" }>()
      .withChildren({
        Panel: childById(panel, {
          ids: ({ ids }) => ids,
          input: ({ halts }) => {
            asked++
            return halts
          }
        })
      })
      .make({
        init: { state: { ids: [], halts: 0 } },
        update: (message) => (state) =>
          message === "HaltClicked"
            ? { state, tell: state.ids.map((id) => ({ _tag: "Panel", id, message: "Halted" }) as const) }
            : { state: { ...state, ...message } },
        // Each answer makes another own state, before the next panel is told.
        onEvent: { Panel: () => (state) => ({ state: { ...state, halts: state.halts + 1 } }) },
        makeViewModel: ({ ids }, children) => ids.map((id) => children.Panel(id))
      })
    let state = panels.init.state
    const askedBy = (message: MessageOf<typeof panels>) => {
      asked = 0
      state = accepted(panels.update(message)(state)).state
      return asked
    }
    // Of the state that starts the first three; then of the one before too, whose three are settled under another value.
    expect(askedBy({ ids: [1, 2, 3] })).toBe(1)
    expect(askedBy({ ids: [1, 2, 3, 4], halts: 10 })).toBe(2)
    // Of the state that tells, and of each that an answer to it makes.
    expect(askedBy("HaltClicked")).toBe(5)
    expect(panels.makeViewModel(state)).toEqual([[10], [11], [12], [13]])
  })

  test("another value that lists the very same ids reconciles none of them", () => {
    let walked = 0
    class Walked extends Set<number> {
      override [Symbol.iterator]() {
        walked++
        return super[Symbol.iterator]()
      }
    }
    const list = standalone(
      program<{ state: ReadonlySet<number>; input: string }>().withChildren({
        Row: childById(plain, { ids: (ids) => ids })
      })
        .make({ init: () => ({ state: new Walked([1, 2]) }), makeViewModel: (_, __, it) => it })
    )
    const { state } = list.init({ input: "a" })
    walked = 0
    const changed = list.external({ _tag: "InputChanged", input: "b" })(state)
    expect([walked, list.makeViewModel(changed.state)]).toEqual([0, "b"])
  })

  test("a step that gives another value settles the child before it tells it something", () => {
    const row = program<{ state: string; external: string }>().make({
      init: { state: "" },
      external: (said) => () => ({ state: said }),
      makeViewModel: (said) => said
    })
    // It tells a row that is there only for whoever may edit it.
    const rows = program<{ state: null; external: string; input: boolean }>()
      .withChildren({ Row: childWhen(row, { there: (_, canEdit) => canEdit }) })
      .make({
        init: () => ({ state: null }),
        external: (message, _, canEdit) => (state) => ({ state, tell: canEdit ? [{ _tag: "Row", message }] : [] }),
        makeViewModel: (_, children) => children.Row()
      })
    const page = program<{ state: boolean; message: "Unlocked" }>()
      .withChildren({ Rows: child(rows, { input: (canEdit) => canEdit }) })
      .make({
        init: { state: false },
        update: () => () => ({ state: true, tell: [{ _tag: "Rows", message: "hello" }] }),
        makeViewModel: (_, children) => children.Rows()
      })
    expect(page.makeViewModel(accepted(page.update("Unlocked")(page.init.state)).state)).toEqual(Opt.some("hello"))
  })

  test("a parent that a declaration starts from a state kept under another value is settled as it starts", () => {
    const kept = stateOf(standalone(board), { input: role("guest"), state: { rows: ["x"] } }).state
    const parent = program<{ state: Role }>()
      .withChildren({ Board: child({ ...board, init: { state: kept } }, { input: (role) => role }) })
      .make({
        init: { state: role("admin") },
        makeViewModel: (_, children) => children.Board()
      })
    expect(parent.makeViewModel(parent.init.state).rows).toHaveLength(1)
    expect((parent.init.commands ?? []).map(({ command: { command } }) => command.name)).toEqual(["admin", "x"])
  })

  test("a function that starts a program is given its flags alone, whatever the program reads", () => {
    // A second parameter with a default is none that the types refuse.
    const first = (name: string, isDraft = false) => ({ state: { name, isDraft } })
    const draft = program<{ state: Readonly<{ name: string; isDraft: boolean }>; input: Role; flags: string }>()
      .make({ init: first, makeViewModel: (state) => state })
    const parent = program<{ state: null }>()
      .withChildren({ Draft: child(draft, { flags: () => "a", key: () => null, input: () => role("guest") }) })
      .make({ init: { state: null }, makeViewModel: (_, children) => children.Draft() })
    expect(parent.makeViewModel(parent.init.state)).toEqual({ name: "a", isDraft: false })
    // Nor is one of a parent.
    const folder = program<{ state: Readonly<{ name: string; isDraft: boolean }>; input: Role; flags: string }>()
      .withChildren({ Plain: child(plain) })
      .make({ init: first, makeViewModel: (state) => state })
    const drawer = program<{ state: null }>()
      .withChildren({ Folder: child(folder, { flags: () => "b", key: () => null, input: () => role("guest") }) })
      .make({ init: { state: null }, makeViewModel: (_, children) => children.Folder() })
    expect(drawer.makeViewModel(drawer.init.state)).toEqual({ name: "b", isDraft: false })
  })

  test("stateOf settles a parent given in a state kept under another value", () => {
    const given = stateOf(standalone(board), { input: role("guest"), state: { rows: ["x"] } }).state
    const placed = stateOf(app, { role: role("admin"), opened: 1 }, {
      Frame: stateOf(standalone(frame), { input: role("guest"), state: null }, { Board: given }).state
    })
    expect(namesOf(placed)).toEqual(Opt.some(["admin", "x"]))
    // The other way round: the value given drops one that the kept state has.
    const full = stateOf(standalone(board), { input: role("admin"), state: { rows: ["x"] } }).state
    const fewer = stateOf(app, { role: role("editor"), opened: 1 }, {
      Frame: stateOf(standalone(frame), { input: role("admin"), state: null }, { Board: full }).state
    })
    expect(namesOf(fewer)).toEqual(Opt.some(["x"]))
  })

  test("the types: a value is given exactly to a child that reads one, and an option reads what its parent reads", () => {
    expectTypeOf<InputOf<typeof row>>().toEqualTypeOf<Role>()
    expectTypeOf<InputOf<typeof board>>().toEqualTypeOf<Role>()
    expectTypeOf<InputOf<typeof app>>().toEqualTypeOf<never>()
    expectTypeOf<MessageOf<typeof row>>().toEqualTypeOf<"Loaded">()
    expectTypeOf<StateOf<typeof row>>().toEqualTypeOf<Readonly<{ name: string; loaded: boolean }>>()
    expectTypeOf<ViewModelOf<typeof row>>().toEqualTypeOf<{ name: string; loaded: boolean; canEdit: boolean }>()
    expectTypeOf<FlagsOf<typeof row>>().toEqualTypeOf<string>()
    expectTypeOf<FlagsOf<typeof board>>().toEqualTypeOf<never>()
    const full = program<
      { state: null; event: "Up"; external: "Reset"; output: number; key: "ticks"; message: Tick; input: Role }
    >().make({
      init: { state: null },
      update: (_, role) => (state) => role.name === "guest" ? reject : { state, events: ["Up"] },
      external: (_, role) => (state) => ({ state, events: role.name === "guest" ? [] : ["Up"] }),
      output: (_, role) => role.name.length,
      subscriptions: (_, role) => role.name === "guest" ? [] : ["ticks"],
      listen: () => Channel.never,
      makeViewModel: () => null
    })
    expectTypeOf<EventOf<typeof full>>().toEqualTypeOf<"Up">()
    expectTypeOf<ExternalOf<typeof full>>().toEqualTypeOf<"Reset">()
    expectTypeOf<OutputOf<typeof full>>().toEqualTypeOf<number>()
    expectTypeOf<KeyOf<typeof full>>().toEqualTypeOf<"ticks">()
    type Lists = Readonly<{ role: Role; ids: ReadonlyArray<number> }>
    const ids = (state: Lists) => state.ids
    // A value forgotten does not compile, in each of the three declarations, with flags and without.
    // @ts-expect-error: `input` is missing.
    expect(child(row, { flags: () => "x", key: () => null })).toBeDefined()
    // @ts-expect-error: `input` is missing.
    expect(child(frame)).toBeDefined()
    // @ts-expect-error: `input` is missing.
    expect(childWhen(frame, { there: () => true })).toBeDefined()
    // @ts-expect-error: `input` is missing.
    expect(childById(frame, { ids })).toBeDefined()
    // @ts-expect-error: another value than the one that the child reads.
    expect(child(frame, { input: () => ({ name: "owner" }) })).toBeDefined()
    // @ts-expect-error: a child that reads nothing is given nothing.
    expect(child(plain, { input: () => role("guest") })).toBeDefined()
    // @ts-expect-error: by id too.
    expect(childById(plain, { ids, input: () => role("guest") })).toBeDefined()
    // @ts-expect-error: and where it may not be there.
    expect(childWhen(plain, { there: () => true, input: () => role("guest") })).toBeDefined()
    // @ts-expect-error: a program that reads is not started alone.
    expect(() => start(frame)).toBeDefined()
    // @ts-expect-error: nor played by a tool.
    expect(() => rehearse(frame, () => Effect.void)).toBeDefined()
    // @ts-expect-error: nor driven.
    expect(() => drive(frame, () => Effect.void)).toBeDefined()
    const { withChildren } = program<{ state: Lists }>()
    // @ts-expect-error: an option of a parent that reads nothing is given no value.
    expect(withChildren({ Frame: child(frame, { input: (_: Lists, role: Role) => role }) })).toBeDefined()
    // @ts-expect-error: nor is one by id given the id: the child finds what is its own by the id that it holds.
    expect(withChildren({ ById: childById(frame, { ids, input: (state: Lists, _: number) => state.role }) }))
      .toBeDefined()
    const { withChildren: ofNumber } = program<{ state: Lists; input: number }>()
    // @ts-expect-error: an option that reads another value than the parent's.
    expect(ofNumber({ Frame: child(frame, { input: (_: Lists, role: Role) => role }) })).toBeDefined()
    const commanded = program<{ state: null; command: "Go"; input: Role }>()
    const runs = () =>
      commanded.make({
        init: { state: null },
        // @ts-expect-error: it is given the command alone.
        runCommand: (_: "Go", role: Role) => Effect.as(Effect.logDebug(role.name), Opt.none()),
        makeViewModel: () => null
      })
    const keyed = program<{ state: null; key: "ticks"; input: Role }>()
    const listens = () =>
      keyed.make({
        init: { state: null },
        subscriptions: () => [],
        // @ts-expect-error: it is given the key alone.
        listen: (_: "ticks", _role: Role) => Channel.never,
        makeViewModel: () => null
      })
    expect([runs, listens]).toHaveLength(2)
    // Taken: a literal, with no `as const`, and the parent's own state, typed by `withChildren` in each declaration.
    expect(withChildren({
      Always: child(frame, { input: () => ({ name: "admin" }) }),
      Keyed: child(frame, { key: (state) => state.ids, input: (state) => state.role }),
      When: childWhen(frame, { there: (state) => state.ids.length > 0, input: (state) => state.role }),
      Row: childById(row, {
        flags: (state) => state.ids.map((id) => [id, `${id}`] as const),
        input: (state) => state.role
      }),
      ById: childById(frame, { ids: (state) => state.ids, input: (state) => state.role })
    })).toBeDefined()
    // @ts-expect-error: the first step of a parent that reads waits for a value: it is a function, and has no state.
    expect(board.init.state).toBeUndefined()
    const reads = program<{ state: Lists; input: Role }>().withChildren({ Plain: child(plain) })
    expect(() =>
      // @ts-expect-error: a parent that reads gives its `init` as a function.
      reads.make({ init: { state: { role: role("guest"), ids: [] } }, makeViewModel: () => null })
    ).toBeDefined()
  })

  test("the types: an update, or subscriptions, typed apart that reads a value is refused where nobody gives it one", () => {
    type Lock = "locked" | "open"
    const reads: Update<number, "Up", never, never, Lock> = (_, lock) => (count) =>
      lock === "locked" ? reject : { state: count + 1 }
    const readsLess: Update<number, "Up", never, never, "open"> = () => (count) => ({ state: count + 1 })
    const readsMore: Update<number, "Up", never, never, Lock | "ajar"> = () => (count) => ({ state: count + 1 })
    const readsNothing: Update<number, "Up"> = () => (count) => ({ state: count + 1 })
    const listens: Subscriptions<number, "ticks", Lock> = (_, lock) => lock === "locked" ? [] : ["ticks"]
    const init = { state: 0 }
    const makeViewModel = (count: number) => count
    // @ts-expect-error: the program names no `input`.
    expect(program<{ state: number; message: "Up" }>().make({ init, update: reads, makeViewModel })).toBeDefined()
    // @ts-expect-error: nor to a view model that reads one.
    expect(program<{ state: number }>().make({ init, makeViewModel: (_: number, lock: Lock) => lock })).toBeDefined()
    // @ts-expect-error: its `input` has more values than the `update` reads.
    expect(program<{ state: number; message: "Up"; input: Lock }>().make({ init, update: readsLess, makeViewModel }))
      .toBeDefined()
    const { make } = program<{ state: number; key: "ticks" }>()
    // @ts-expect-error: the program names no `input`.
    expect(make({ init, subscriptions: listens, listen: () => Channel.never, makeViewModel })).toBeDefined()
    // Taken: what reads the value, more than it, or nothing.
    for (const update of [reads, readsMore, readsNothing]) {
      expect(program<{ state: number; message: "Up"; input: Lock }>().make({ init, update, makeViewModel }))
        .toBeDefined()
    }
  })
})

const plain = program<{ state: null }>().make({ init: { state: null }, makeViewModel: () => null })

describe("the very same objects", () => {
  test("a step that changes nothing leaves the very same state", () => {
    const before = after(added(1)).state
    expect(accepted(rowList.update({ _tag: "Kept" })(before)).state).toBe(before)
  })

  test("an external message that changes nothing leaves the very same state, of the parent told and of the one that told it", () => {
    const leaf = program<{ state: number; external: "Asked" }>().make({
      init: { state: 0 },
      external: () => (state) => ({ state }),
      makeViewModel: (state) => state
    })
    const middle = program<{ state: object; external: "Asked" }>().withChildren({ Leaf: child(leaf) }).make({
      init: { state: {} },
      external: (message) => (state) => ({ state, tell: [{ _tag: "Leaf", message }] }),
      makeViewModel: () => null
    })
    const top = program<{ state: object; message: "Asked" }>().withChildren({ Middle: child(middle) }).make({
      init: { state: {} },
      update: (message) => (state) => ({ state, tell: [{ _tag: "Middle", message }] }),
      makeViewModel: () => null
    })
    expect(middle.external("Asked")(middle.init.state).state).toBe(middle.init.state)
    expect(accepted(top.update("Asked")(top.init.state)).state).toBe(top.init.state)
  })

  test("a child's step leaves its parent's own state, and the other instances, the very same objects", () => {
    const before = after(added(1), added(2)).state
    const { state } = applyAll(rowList.update, [{ _tag: "Row", id: 2, message: { _tag: "Bumped" } }], before)
    expect(state.own).toBe(before.own)
    expect(Opt.getOrThrow(HashMap.get(state.children.Row, 1))).toBe(Opt.getOrThrow(HashMap.get(before.children.Row, 1)))
    expect(rowList.makeViewModel(state)[0]).toBe(rowList.makeViewModel(before)[0])
    expect(rowList.makeViewModel(state)[1]).not.toBe(rowList.makeViewModel(before)[1])
  })
})

describe("stateOf", () => {
  test("it makes the state that init makes from the same own state", () => {
    expect(stateOf(app, app.init.state.own)).toEqual(app.init.state)
    const Started = program<{ state: Readonly<{ ids: ReadonlyArray<number> }> }>()
    const started = Started.withChildren({
      Row: childById(labelled, { flags: (state) => state.ids.map((id) => [id, `${id}`] as const) })
    }).make({
      init: { state: { ids: [2, 1] } },
      onEvent: { Row: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
    expect(stateOf(started, started.init.state.own)).toEqual(started.init.state)
  })

  test("it puts each child in the state given, the others as they start, and numbers them from 1 as a start does", () => {
    const own: Rows = { rows: [{ id: 5, label: "e" }, { id: 6, label: "f" }], onLeft: "heard", quiet: false }
    const state = stateOf(rowList, own, { Row: [[6, { label: "f", count: 3 }]] })
    expect(rowList.makeViewModel(state)).toEqual([{ label: "e", count: 0 }, { label: "f", count: 3 }])
    expect([instanceAt(state, 5), instanceAt(state, 6)]).toEqual([Opt.some(1), Opt.some(2)])
  })

  // Started again, it would lose the state given, at the first step of the parent that lists another child.
  test("a child put in the state given is the one of its id, or of its key, which a step that gives it again keeps", () => {
    const own: Rows = { rows: [{ id: 6, label: "f" }], onLeft: "heard", quiet: false }
    const rows = stateOf(rowList, own, { Row: [[6, { label: "f", count: 3 }]] })
    const withAnother = accepted(rowList.update(added(7))(rows)).state
    expect([instanceAt(withAnother, 6), countAt(withAnother, 6)]).toEqual([Opt.some(1), Opt.some(3)])
    const opened = stateOf(single, { open: true, generation: 4, notes: 0 }, { One: { label: "one", count: 3 } })
    const noted = accepted(single.update({ _tag: "Noted" })(opened)).state
    expect([instanceOf(noted), stateAt(noted.children.One).count]).toEqual([Opt.some(1), 3])
  })

  test("it throws for a state of a child that the own state does not list, or under a name that is no child's, and for a program without children", () => {
    const own: Rows = { rows: [], onLeft: "heard", quiet: false }
    expect(() => stateOf(rowList, own, { Row: [[6, { label: "f", count: 3 }]] })).toThrow(
      "stateOf: a state for \"Row\", which the parent's state does not list"
    )
    // @ts-expect-error: a name that is no child's.
    expect(() => stateOf(rowList, own, { Rows: [] })).toThrow("stateOf: \"Rows\" is no child")
    expect(() => stateOf(single, { open: false, generation: 0, notes: 0 }, { One: loader.init.state })).toThrow(
      "stateOf: a state for \"One\", which the parent's state does not list"
    )
    // A program without children has no whole state: its state is its own.
    const alone = program<{ state: Ticks }>().make({ init: { state: noTicks }, makeViewModel: () => null })
    expect(() => stateOf(alone as never, noTicks)).toThrow("stateOf: a program without children")
  })

  test("it nests, for a parent of parents", () => {
    const state = stateOf(lists, { ids: ["A"] }, {
      Lists: [["A", stateOf(list, { ids: [1] }, { Rows: [[1, { ...counter.init.state, count: 4 }]] })]]
    })
    expect(lists.makeViewModel(state).map(({ rows }) => rows.map(({ viewModel }) => viewModel.count))).toEqual([[4]])
  })
})

describe("what a parent can do with a child", () => {
  // A page with a menu, which a back button closes, or, with nothing to close, asks its parent to leave.
  type Page = Readonly<{ menu: boolean }>
  type BackPressed = Readonly<{ _tag: "BackPressed" }>
  // Its view and its parent both send back: two entries, one function.
  const back = () => (state: Page) =>
    state.menu ? { state: { menu: false } } : { state, events: [{ _tag: "LeaveRequested" as const }] }
  const page: Program<{
    state: Page
    viewModel: null
    message: BackPressed
    event: Readonly<{ _tag: "LeaveRequested" }>
    external: BackPressed
  }> = {
    init: { state: { menu: true } },
    update: back,
    external: back,
    subscriptions: () => [],
    makeViewModel: () => null
  }
  type Pages = Readonly<{ page: boolean }>
  const Pages = program<{ state: Pages; message: BackPressed }>()
  const pages = Pages.withChildren({ Page: childWhen(page, { there: (state) => state.page }) }).make({
    init: { state: { page: true } },
    update: (message) => (state) => ({ state, tell: [{ _tag: "Page", message }] }),
    onEvent: { Page: () => () => ({ state: { page: false } }) },
    makeViewModel: () => null
  })
  const pressed = (state: StateOf<typeof pages>) => accepted(pages.update({ _tag: "BackPressed" })(state)).state

  test("a child answers its parent with its state or an event, handled in the same step", () => {
    const once = pressed(pages.init.state)
    expect(stateAt(once.children.Page)).toEqual({ menu: false })
    const twice = pressed(once)
    expect(twice.own).toEqual({ page: false })
    expect(Opt.isNone(twice.children.Page)).toBe(true)
  })

  test("a parent tells from onEvent too: one child's event clears another, in the same step", () => {
    const Both = program<{ state: object }>()
    const both = Both.withChildren({ Page: child(page), Left: child(counter) }).make({
      init: { state: {} },
      onEvent: {
        Page: () => (state) => ({ state, tell: [{ _tag: "Left", message: cleared }] }),
        Left: () => (state) => ({ state })
      },
      makeViewModel: () => null
    })
    const at = stateOf(both, {}, { Page: { menu: false }, Left: { ...counter.init.state, count: 3 } })
    const result = accepted(both.update({ _tag: "Page", message: { _tag: "BackPressed" } })(at))
    expect(stateAt(result.state.children.Left)).toEqual({ ...counter.init.state, count: 0 })
    expect([result.commands, result.events]).toEqual([[], []])
  })

  test("telling a child that is not there is a defect", () => {
    expect(() => pages.update({ _tag: "BackPressed" })(stateOf(pages, { page: false })))
      .toThrow("The external message BackPressed to \"Page\", which is not in this state")
  })

  test("a CompositionDefect names the child, its id for a child by id, and the tags of what it happened on", () => {
    const alone = thrown(() => pages.update({ _tag: "BackPressed" })(stateOf(pages, { page: false })))
    expect(alone).toBeInstanceOf(CompositionDefect)
    expect(alone).toMatchObject({ _tag: "CompositionDefect", child: "Page", on: "BackPressed" })
    expect(Object.hasOwn(alone as object, "id")).toBe(false)
    const Clearable = program<{ state: ListState; message: Reset }>()
    const telling = Clearable.withChildren({ Rows: childById(counter, { ids: (state) => state.ids }) }).make({
      init: { state: { ids: [] } },
      update: () => (state) => ({ state, tell: [{ _tag: "Rows", id: 7, message: cleared }] }),
      onEvent: { Rows: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
    expect(thrown(() => telling.update({ _tag: "Reset" })(telling.init.state)))
      .toMatchObject({ _tag: "CompositionDefect", child: "Rows", id: 7, on: "Cleared" })
    const raising = {
      init: { state: noTicks },
      update: (_: Tick) => (state: Ticks) => ({ state, events: [{ _tag: "Beeped" }] }),
      subscriptions: () => [],
      makeViewModel: ({ ticks }: Ticks) => ticks
    }
    const Unheard = program<{ state: Ticks }>()
    // @ts-expect-error: the types ask for an `onEvent` already; this one runs without.
    const unheard = Unheard.withChildren({ Beeper: child(raising) }).make({
      init: { state: noTicks },
      makeViewModel: () => null
    })
    expect(thrown(() => unheard.update({ _tag: "Beeper", message: { _tag: "Tick" } })(unheard.init.state)))
      .toMatchObject({ _tag: "CompositionDefect", child: "Beeper", on: "Beeped" })
  })

  test("a child's command that nothing interprets is a CompositionDefect naming the child", () => {
    // Cast: `Program<…>` asks for a `runCommand`, which this child lacks.
    const saving = {
      init: { state: noTicks, commands: [{ _tag: "Save" }] },
      update: () => (state: Ticks) => ({ state }),
      subscriptions: () => [],
      makeViewModel: ({ ticks }: Ticks) => ticks
    } as unknown as Program<{ state: Ticks; viewModel: number; message: Tick; command: Readonly<{ _tag: "Save" }> }>
    const One = program<{ state: Ticks }>()
    const one = One.withChildren({
      Saving: child(saving)
    }).make({ init: { state: noTicks }, makeViewModel: () => null })
    expect(one.init.commands).toEqual([{ _tag: "Saving", instance: 1, command: { _tag: "Save" } }])
    expect(thrown(() => one.runCommand(Opt.getOrThrow(Arr.head(one.init.commands ?? [])))))
      .toMatchObject({ _tag: "CompositionDefect", child: "Saving", on: "Save" })
    const when = One.withChildren({
      Saving: childWhen(saving, { there: () => true })
    }).make({ init: { state: noTicks }, makeViewModel: () => null })
    expect(thrown(() => when.runCommand(Opt.getOrThrow(Arr.head(when.init.commands ?? [])))))
      .toMatchObject({ _tag: "CompositionDefect", child: "Saving", on: "Save" })
    const List = program<{ state: ListState }>()
    const list = List.withChildren({
      Rows: childById(saving, { ids: (state) => state.ids })
    }).make({ init: { state: { ids: [0] } }, makeViewModel: () => null })
    expect(thrown(() => list.runCommand(Opt.getOrThrow(Arr.head(list.init.commands ?? [])))))
      .toMatchObject({ _tag: "CompositionDefect", child: "Rows", id: 0, on: "Save" })
  })

  test("a child's key that nothing listens to is a CompositionDefect naming the child", () => {
    const deaf = {
      init: { state: noTicks },
      update: (_: Tick) => (state: Ticks) => ({ state }),
      subscriptions: () => ["ticks" as const],
      makeViewModel: ({ ticks }: Ticks) => ticks
    }
    const One = program<{ state: Ticks }>()
    const one = One.withChildren({
      Ticker: child(deaf)
    }).make({ init: { state: noTicks }, makeViewModel: () => null })
    const keys = one.subscriptions(one.init.state)
    expect(keys).toEqual([{ _tag: "Ticker", instance: 1, key: "ticks" }])
    expect(thrown(() => one.listen(Opt.getOrThrow(Arr.head(keys))))).toMatchObject({
      _tag: "CompositionDefect",
      child: "Ticker"
    })
    const when = One.withChildren({
      Ticker: childWhen(deaf, { there: () => true })
    }).make({ init: { state: noTicks }, makeViewModel: () => null })
    const whenKeys = when.subscriptions(when.init.state)
    expect(whenKeys).toEqual([{ _tag: "Ticker", instance: 1, key: "ticks" }])
    expect(thrown(() => when.listen(Opt.getOrThrow(Arr.head(whenKeys))))).toMatchObject({
      _tag: "CompositionDefect",
      child: "Ticker"
    })
    const List = program<{ state: ListState }>()
    const list = List.withChildren({
      Rows: childById(deaf, { ids: (state) => state.ids })
    }).make({ init: { state: { ids: [0] } }, makeViewModel: () => null })
    const rows: ReadonlyArray<unknown> = list.subscriptions(list.init.state)
    expect(rows).toEqual([{ _tag: "Rows", id: 0, instance: 1, key: "ticks" }])
    expect(thrown(() => list.listen(Opt.getOrThrow(Arr.head(rows)) as never))).toMatchObject({
      _tag: "CompositionDefect",
      child: "Rows",
      id: 0
    })
  })

  // A child's key is listed under its name, as its command is: an own key that takes that name is refused.
  test("an own subscription key that takes the name of a child does not compile, never a silent replacement", () => {
    type Clash = Readonly<{ _tag: "Ticker"; instance: number; key: "ticks" }>
    const { withChildren } = program<{ state: Ticks; message: Tick; key: Clash }>()
    // @ts-expect-error: an own key takes the name of a child.
    const clashing = withChildren({ Ticker: child(ticker) }).make({
      init: { state: noTicks },
      update: () => (state) => ({ state }),
      subscriptions: () => Array.from<Clash>([{ _tag: "Ticker", instance: 1, key: "ticks" }]),
      listen: () => ticks,
      makeViewModel: () => null
    })
    // An own key of another name, or a plain string, is the parent's own.
    const own = program<{ state: Ticks; message: Tick; key: "ticks" | Readonly<{ _tag: "Clock" }> }>()
    const apart = own.withChildren({ Ticker: child(ticker) }).make({
      init: { state: noTicks },
      update: () => (state) => ({ state }),
      subscriptions: () => Array.from<"ticks" | Readonly<{ _tag: "Clock" }>>(["ticks", { _tag: "Clock" }]),
      listen: () => ticks,
      makeViewModel: () => null
    })
    expect(clashing).toBeDefined()
    expect(apart.subscriptions(apart.init.state).map(keyText).sort()).toEqual([
      keyText("ticks"),
      keyText({ _tag: "Clock" }),
      keyText({ _tag: "Ticker", instance: 1, key: "ticks" })
    ])
  })
})

describe("steps that add up", () => {
  test("andThen takes the second state, and keeps both steps' commands and events in order", () => {
    const step: Step<Ticks, "Save" | "Load", "Saved" | "Loaded"> = andThen(
      { state: { ticks: 1 }, commands: ["Save"], events: ["Saved"] },
      ({ ticks }) => ({ state: { ticks: ticks + 1 }, commands: ["Load"], events: ["Loaded"] })
    )
    expect(step).toEqual({ state: { ticks: 2 }, commands: ["Save", "Load"], events: ["Saved", "Loaded"] })
    expect(andThen({ state: noTicks }, (state) => ({ state }))).toEqual({ state: noTicks, commands: [], events: [] })
  })

  test("andThen with the step last, in a pipe, adds up as with the step first", () => {
    const next = ({ ticks }: Ticks): Step<Ticks, "Load"> => ({ state: { ticks: ticks * 10 }, commands: ["Load"] })
    const first: Step<Ticks, "Save"> = { state: { ticks: 1 }, commands: ["Save"] }
    expect(pipe(first, andThen(next), andThen(next))).toEqual(andThen(andThen(first, next), next))
  })

  test("in a pipe, a first step without commands or events has the types of the steps after it", () => {
    const load = ({ ticks }: Ticks): Step<Ticks, "Load", "Loaded"> => ({
      state: { ticks: ticks + 1 },
      commands: ["Load"],
      events: ["Loaded"]
    })
    const step: Step<Ticks, "Load", "Loaded"> = pipe({ state: noTicks }, andThen(load), andThen(load))
    expect(step.commands).toEqual(["Load", "Load"])
    const saved: Step<Ticks, "Save"> = { state: noTicks, commands: ["Save"] }
    // @ts-expect-error: the first step's commands are kept in the result's type.
    expect(pipe(saved, andThen(load)) satisfies Step<Ticks, "Load", "Loaded">).toEqual(andThen(saved, load))
  })

  test("steps that list no commands and no events add up to a step of a program that has none", () => {
    // Outside an `update`, no context names the commands or the events: a step that lists none has none.
    const bump = (state: Ticks) => andThen({ state }, ({ ticks }) => ({ state: { ticks: ticks + 1 } }))
    const last = (state: Ticks) => pipe({ state }, andThen(({ ticks }: Ticks) => ({ state: { ticks: ticks * 2 } })))
    const update: Update<Ticks, "Bump" | "Last"> = (message) => (state) =>
      message === "Bump" ? bump(state) : last(state)
    expect(update("Bump")(noTicks)).toEqual({ state: { ticks: 1 }, commands: [], events: [] })
    expect(update("Last")({ ticks: 2 })).toEqual({ state: { ticks: 4 }, commands: [], events: [] })
  })

  test("the type of what andThen gives has both lists", () => {
    const first: Step<Ticks, "Save"> = { state: noTicks, commands: ["Save"] }
    const next = (state: Ticks): Step<Ticks, never, "Saved"> => ({ state, events: ["Saved"] })
    expectTypeOf(andThen(first, next)).toEqualTypeOf<Folded<Ticks, "Save", "Saved">>()
    expectTypeOf(pipe(first, andThen(next))).toEqualTypeOf<Folded<Ticks, "Save", "Saved">>()
    expect(andThen(first, next).commands.length + andThen(first, next).events.length).toBe(2)
  })

  test("andThen folds what is told, in order, and has a tell only where a step has one", () => {
    type Told = Readonly<{ _tag: "Row"; id: number; message: External }>
    const one: Told = { _tag: "Row", id: 1, message: cleared }
    const two: Told = { _tag: "Row", id: 2, message: cleared }
    const first: Step<Ticks, never, never, Told> = { state: noTicks, tell: [one] }
    const next = (state: Ticks): Step<Ticks, never, never, Told> => ({ state, tell: [two] })
    expect(andThen(first, next)).toEqual({ state: noTicks, commands: [], events: [], tell: [one, two] })
    expect(pipe(first, andThen(next), andThen(next)).tell).toEqual([one, two, two])
    expect(andThen({ state: noTicks }, next).tell).toEqual([two])
    expect(andThen(first, (state) => ({ state })).tell).toEqual([one])
    expect(Object.hasOwn(andThen({ state: noTicks }, (state) => ({ state })), "tell")).toBe(false)
    expectTypeOf(andThen(first, next)).toEqualTypeOf<Folded<Ticks, never, never, Told>>()
    expectTypeOf(pipe(first, andThen(next))).toEqualTypeOf<Folded<Ticks, never, never, Told>>()
  })

  test("a parent that tells each of its children by id the same thing reaches every one", () => {
    const Clearing = program<{ state: ListState; message: Reset }>()
    const clearing = Clearing.withChildren({ Rows: childById(counter, { ids: (state) => state.ids }) }).make({
      init: { state: { ids: [] } },
      update: () => (state) => ({ state, tell: state.ids.map((id) => ({ _tag: "Rows", id, message: cleared })) }),
      onEvent: { Rows: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
    const counted = (count: number) => ({ ...counter.init.state, count })
    const at = stateOf(clearing, { ids: [1, 2] }, { Rows: [[1, counted(4)], [2, counted(7)]] })
    const result = accepted(clearing.update({ _tag: "Reset" })(at))
    expect(Arr.fromIterable(HashMap.values(result.state.children.Rows)).map((kept) => kept.state.count))
      .toEqual([0, 0])
    expect([result.commands, result.events]).toEqual([[], []])
  })

  // A page that, left, forgets what it held and says so; a home that has nothing to say about it, and no message of
  // its own; an app that counts its resets, and remembers how many it had counted when it heard a page was left.
  type Leave = Readonly<{ _tag: "Leave" }>
  type Left = Readonly<{ _tag: "Left" }>
  const leave = () => () => ({
    state: { left: true },
    commands: ["Forget" as const],
    events: [{ _tag: "Left" as const }]
  })
  const leaving: Program<{
    state: Readonly<{ left: boolean }>
    viewModel: null
    message: Leave
    command: "Forget"
    event: Left
    external: Leave
  }> = {
    init: { state: { left: false } },
    update: leave,
    external: leave,
    runCommand: () => Effect.succeedNone,
    subscriptions: () => [],
    makeViewModel: () => null
  }
  const Home = program<{ state: object; event: Left; external: Leave }>()
  const home = Home.withChildren({ Page: child(leaving) }).make({
    init: { state: {} },
    // A parent passes an external message on, from its own `external`.
    external: (message) => (state) => ({ state, tell: [{ _tag: "Page", message }] }),
    onEvent: { Page: (event) => (state) => ({ state, events: [event] }) },
    makeViewModel: () => null
  })
  type App = Readonly<{ heard: ReadonlyArray<number>; resets: number }>
  const App = program<{ state: App; message: Reset }>()
  const grand = App.withChildren({ Home: child(home) }).make({
    init: { state: { heard: [], resets: 0 } },
    update: () => (state) =>
      andThen(
        { state: { ...state, resets: state.resets + 1 } },
        (state) => ({ state, tell: [{ _tag: "Home", message: { _tag: "Leave" } }] })
      ),
    onEvent: { Home: () => (state) => ({ state: { ...state, heard: [...state.heard, state.resets] } }) },
    makeViewModel: () => null
  })
  const pageOf = (state: StateOf<typeof grand>) => stateAt(stateAt(state.children.Home).children.Page)

  test("an event its parent raises reaches the grandparent in the same step", () => {
    const result = accepted(
      grand.update({ _tag: "Home", message: { _tag: "Page", message: { _tag: "Leave" } } })(grand.init.state)
    )
    expect(result.state.own).toEqual({ heard: [0], resets: 0 })
    expect(pageOf(result.state)).toEqual({ left: true })
    expect(result.commands).toEqual([
      { _tag: "Home", instance: 1, command: { _tag: "Page", instance: 1, command: "Forget" } }
    ])
    expect(result.events).toEqual([])
  })

  test("a parent's events are heard in the order raised: a step's own, then those for the answers to what it tells", () => {
    type Step = "one" | "two"
    const page = program<{ state: null; event: Step; external: Leave }>().make({
      init: { state: null },
      external: () => (state) => ({ state, events: ["one", "two"] }),
      makeViewModel: () => null
    })
    const middle = program<{ state: null; event: Step | "own" | "last"; external: Leave }>()
      .withChildren({ Page: child(page) })
      .make({
        init: { state: null },
        external: (message) => (state) => ({ state, events: ["own", "last"], tell: [{ _tag: "Page", message }] }),
        onEvent: { Page: (event) => (state) => ({ state, events: [event] }) },
        makeViewModel: () => null
      })
    const top = program<{ state: ReadonlyArray<string>; message: Leave }>().withChildren({ Middle: child(middle) })
      .make({
        init: { state: [] },
        update: (message) => (state) => ({ state, tell: [{ _tag: "Middle", message }] }),
        onEvent: { Middle: (event) => (state) => ({ state: [...state, event] }) },
        makeViewModel: (state) => state
      })
    expect(accepted(top.update({ _tag: "Leave" })(top.init.state)).state.own).toEqual(["own", "last", "one", "two"])
  })

  test("the events raised for a child's own message are heard in the order raised, with those for the answers to what a handler tells", () => {
    type Said = "one" | "two" | "nudged"
    const page = program<{ state: null; message: Leave; event: Said; external: "Nudge" }>().make({
      init: { state: null },
      update: () => (state) => ({ state, events: ["one", "two"] }),
      external: () => (state) => ({ state, events: ["nudged"] }),
      makeViewModel: () => null
    })
    const middle = program<{ state: null; event: Said }>().withChildren({ Page: child(page) }).make({
      init: { state: null },
      onEvent: {
        Page: (event) => (state) => ({
          state,
          events: [event],
          tell: event === "one" ? [{ _tag: "Page", message: "Nudge" }] : []
        })
      },
      makeViewModel: () => null
    })
    const top = program<{ state: ReadonlyArray<string> }>().withChildren({ Middle: child(middle) }).make({
      init: { state: [] },
      onEvent: { Middle: (event) => (state) => ({ state: [...state, event] }) },
      makeViewModel: (state) => state
    })
    const left = { _tag: "Middle", message: { _tag: "Page", message: { _tag: "Leave" } } } as const
    expect(accepted(top.update(left)(top.init.state)).state.own).toEqual(["one", "nudged", "two"])
  })

  // The doc comment of `make` does not spell this case out: it follows from "each to its end" (`ownStep`).
  test("an event that a parent raises in answer to a handler of its own parent is heard before those that still wait", () => {
    type Halted = Readonly<{ _tag: "Halted" }>
    type Locked = Readonly<{ _tag: "Locked" }>
    const row = program<{ state: null; event: Halted; external: Halted }>().make({
      init: { state: null },
      external: (message) => (state) => ({ state, events: [message] }),
      makeViewModel: () => null
    })
    // The list numbers its events itself, in the order in which its steps raise them.
    type Counted = Readonly<{ ids: ReadonlyArray<number>; raised: number }>
    const list = program<{ state: Counted; event: number; external: Halted | Locked }>()
      .withChildren({ Row: childById(row, { ids: (state) => state.ids }) })
      .make({
        init: { state: { ids: [1, 2], raised: 0 } },
        external: (message) => (state) =>
          message._tag === "Halted"
            ? { state, tell: state.ids.map((id) => ({ _tag: "Row", id, message })) }
            : { state: { ...state, raised: state.raised + 1 }, events: [state.raised + 1] },
        onEvent: {
          Row: () => (state) => ({ state: { ...state, raised: state.raised + 1 }, events: [state.raised + 1] })
        },
        makeViewModel: () => null
      })
    const top = program<{ state: ReadonlyArray<number>; message: Halted }>().withChildren({ List: child(list) }).make({
      init: { state: [] },
      update: (message) => (state) => ({ state, tell: [{ _tag: "List", message }] }),
      onEvent: {
        List: (event) => (state) => ({
          state: [...state, event],
          tell: event === 1 ? [{ _tag: "List", message: { _tag: "Locked" } }] : []
        })
      },
      makeViewModel: (state) => state
    })
    // The list raised 1 and 2 as its rows stopped, then 3 as it heard the lock, which the handler of 1 told it.
    expect(accepted(top.update({ _tag: "Halted" })(top.init.state)).state.own).toEqual([1, 3, 2])
  })

  test("a parent's own step, then one that tells a child, keeps the parent's state and both steps' effects", () => {
    const result = accepted(grand.update({ _tag: "Reset" })(grand.init.state))
    // The child is told once the parent's state is the step's: the event is heard after the reset.
    expect(result.state.own).toEqual({ heard: [1], resets: 1 })
    expect(pageOf(result.state)).toEqual({ left: true })
    expect(result.commands).toEqual([
      { _tag: "Home", instance: 1, command: { _tag: "Page", instance: 1, command: "Forget" } }
    ])
  })
})

describe("flags", () => {
  // A counter that starts from the count it is given, and saves it at once.
  const seeded: Program<{
    state: Counter
    viewModel: CounterViewModel
    message: CounterMessage
    command: CounterCommand
    event: CounterEvent
    external: External
    flags: number
  }> = {
    ...counter,
    init: (count) => ({ state: { count, text: "", saving: true }, commands: [CounterCommand.Save({ count })] })
  }

  type Seeds = Readonly<{ seed: Opt.Option<number>; rows: ReadonlyArray<readonly [number, number]> }>
  type Seed = Readonly<{ _tag: "Seed"; count: number }>
  const Seeds = program<{ state: Seeds; message: Seed }>()
  const seeds = Seeds.withChildren({
    Seeded: childWhen(seeded, { flags: (state) => state.seed, key: (state) => state.seed }),
    Rows: childById(seeded, { flags: (state) => state.rows })
  }).make({
    init: { state: { seed: Opt.none(), rows: [] } },
    update: ({ count }) => () => ({ state: { seed: Opt.some(count), rows: [[7, count + 1]] } }),
    onEvent: { Seeded: () => (state) => ({ state }), Rows: () => (state) => ({ state }) },
    makeViewModel: () => null
  })

  test("a child with flags starts from the flags its parent's state gives it, its commands lifted", () => {
    const result = accepted(seeds.update({ _tag: "Seed", count: 3 })(seeds.init.state))
    expect(stateAt(result.state.children.Seeded)).toEqual({ count: 3, text: "", saving: true })
    expect(HashMap.get(result.state.children.Rows, 7)).toEqual(
      Opt.some({ instance: 2, key: undefined, state: { count: 4, text: "", saving: true } })
    )
    expect(result.commands).toEqual([
      { _tag: "Seeded", instance: 1, command: CounterCommand.Save({ count: 3 }) },
      { _tag: "Rows", id: 7, instance: 2, command: CounterCommand.Save({ count: 4 }) }
    ])
  })

  // A parent with flags: it starts its counter from twice its own.
  const Relay = program<{ state: Readonly<{ count: number }>; flags: number }>()
  const relay = Relay.withChildren({
    Inner: child(seeded, { flags: (state) => state.count * 2, key: (state) => state.count })
  })
    .make({
      init: (count) => ({ state: { count } }),
      onEvent: { Inner: () => (state) => ({ state }) },
      makeViewModel: () => null
    })

  test("a parent with flags makes its first step from them, and its children start from its state", () => {
    const flags: FlagsOf<typeof relay> = 2
    const { state, commands } = relay.init(flags)
    expect(state.own).toEqual({ count: 2 })
    expect(stateAt(state.children.Inner)).toEqual({ count: 4, text: "", saving: true })
    expect(commands).toEqual([{ _tag: "Inner", instance: 1, command: CounterCommand.Save({ count: 4 }) }])
  })

  test("a child with flags that is always there is read with no Option, other flags leave it as it is, and another key starts it again from them", () => {
    type Count = Readonly<{ count: number }>
    const counted = program<{ state: Count; flags: number; output: number }>().make({
      init: (count) => ({ state: { count } }),
      output: (state) => state.count,
      makeViewModel: (state) => state.count
    })
    const Doubled = program<{ state: Count; message: Readonly<{ _tag: "Set"; count: number }> }>()
    const doubled = Doubled.withChildren({
      Inner: child(counted, { flags: (state) => state.count * 2, key: (state) => state.count % 2 })
    })
      .make({
        init: { state: { count: 1 } },
        update: ({ count }) => () => ({ state: { count } }),
        makeViewModel: (_, children) => ({
          viewModel: children.Inner(),
          output: children.Inner.output(),
          instance: children.Inner.instance()
        })
      })
    expectTypeOf(doubled.makeViewModel).returns.toEqualTypeOf<{ viewModel: number; output: number; instance: number }>()
    expect(doubled.makeViewModel(doubled.init.state)).toEqual({ viewModel: 2, output: 2, instance: 1 })
    const same = accepted(doubled.update({ _tag: "Set", count: 1 })(doubled.init.state)).state
    expect(Opt.getOrThrow(same.children.Inner)).toEqual({ instance: 1, key: 1, state: { count: 2 } })
    const flagged = accepted(doubled.update({ _tag: "Set", count: 3 })(same)).state
    expect(Opt.getOrThrow(flagged.children.Inner)).toEqual({ instance: 1, key: 1, state: { count: 2 } })
    const other = accepted(doubled.update({ _tag: "Set", count: 4 })(flagged)).state
    expect(Opt.getOrThrow(other.children.Inner)).toEqual({ instance: 2, key: 0, state: { count: 8 } })
    expect(doubled.makeViewModel(other)).toEqual({ viewModel: 8, output: 8, instance: 2 })
  })

  test("a parent with flags is started from them by its own parent, alone and by id", () => {
    const Top = program<{ state: object }>()
    const top = Top.withChildren({
      Relay: child(relay, { flags: () => 1, key: () => undefined }),
      Rows: childById(relay, { flags: (): ReadonlyArray<readonly [number, number]> => [[9, 5]] })
    }).make({ init: { state: {} }, makeViewModel: () => null })
    expect(stateAt(top.init.state.children.Relay).own).toEqual({ count: 1 })
    expect(Opt.map(HashMap.get(top.init.state.children.Rows, 9), (kept) => kept.state.own)).toEqual(
      Opt.some({ count: 5 })
    )
    expect(top.init.commands).toEqual([
      {
        _tag: "Relay",
        instance: 1,
        command: { _tag: "Inner", instance: 1, command: CounterCommand.Save({ count: 2 }) }
      },
      {
        _tag: "Rows",
        id: 9,
        instance: 2,
        command: { _tag: "Inner", instance: 1, command: CounterCommand.Save({ count: 10 }) }
      }
    ])
  })

  test("a parent with flags returns the function of them, and one without its first step", () => {
    Relay.withChildren({ Inner: child(seeded, { flags: (state) => state.count, key: () => undefined }) }).make({
      // @ts-expect-error: its first step depends on its flags.
      init: { state: { count: 0 } },
      onEvent: { Inner: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
    const Pair = program<{ state: Ticks }>()
    Pair.withChildren({ Ticker: child(ticker) }).make({
      // @ts-expect-error: it has no flags to start from.
      init: (ticks: number) => ({ state: { ticks } }),
      makeViewModel: () => null
    })
  })

  test("a program without children starts from its first step, or from the function of its flags", () => {
    const { make } = program<{ state: Ticks }>()
    const still = make({ init: { state: { ticks: 1 } }, makeViewModel: (state) => state.ticks })
    expect(still.init).toEqual({ state: { ticks: 1 } })
    const counted = program<{ state: Counter; flags: number }>().make({
      init: (count) => ({ state: { ...counter.init.state, count } }),
      makeViewModel: () => null
    })
    expect(counted.init(3)).toEqual({ state: { ...counter.init.state, count: 3 } })
    program<{ state: Counter; flags: number }>().make({
      // @ts-expect-error: its first step depends on its flags.
      init: { state: counter.init.state },
      makeViewModel: () => null
    })
    // @ts-expect-error: it has no flags to start from.
    make({ init: (ticks: number) => ({ state: { ticks } }), makeViewModel: () => null })
    // @ts-expect-error: nor from nothing: a first step without flags is a value.
    make({ init: () => ({ state: { ticks: 1 } }), makeViewModel: () => null })
  })

  test("a child without flags is declared without them", () => {
    // @ts-expect-error: its first step is a value, started from nothing.
    expect(child(ticker, { flags: () => 1 })).toBeDefined()
    // @ts-expect-error: by id too.
    expect(childById(ticker, { flags: (): ReadonlyArray<readonly [number, number]> => [[1, 1]] })).toBeDefined()
    // @ts-expect-error: nor where it may not be there.
    expect(childWhen(ticker, { there: () => true, flags: () => 1 })).toBeDefined()
    const ids = (): ReadonlyArray<number> => [1]
    // @ts-expect-error: by id, beside its ids too.
    expect(childById(ticker, { ids, flags: (): ReadonlyArray<readonly [number, number]> => [[1, 1]] })).toBeDefined()
  })

  test("a child with flags is declared with them", () => {
    // @ts-expect-error: it would start without them.
    expect(child(seeded)).toBeDefined()
    // @ts-expect-error: nor where it may not be there, with a `there` in their place.
    expect(childWhen(seeded, { there: () => true, key: () => 1 })).toBeDefined()
    // @ts-expect-error: nor always there, with flags that are an `Option` of them: `childWhen` takes that.
    expect(child(seeded, { flags: () => Opt.some(1), key: () => 1 })).toBeDefined()
    // @ts-expect-error: nor where it may not be there, with flags that are no `Option` of them.
    expect(childWhen(seeded, { flags: () => 1, key: () => 1 })).toBeDefined()
    // @ts-expect-error: nor with options that give none.
    expect(child(seeded, { listening: () => true, key: () => 1 })).toBeDefined()
    // @ts-expect-error: by id neither.
    expect(childById(seeded, { ids: (): ReadonlyArray<number> => [1] })).toBeDefined()
    // @ts-expect-error: nor with options that list neither ids nor flags.
    expect(childById(seeded, { listening: () => [1] })).toBeDefined()
    const ids = (): ReadonlyArray<number> => [1]
    const flags = (_: Ticks): ReadonlyArray<readonly [number, number]> => [[1, 1]]
    // @ts-expect-error: nor with both.
    expect(childById(seeded, { ids, flags })).toBeDefined()
    // The id is the one that `ids` gives, and the one that `flags` gives, whatever `listening` lists.
    expectTypeOf(
      childById(ticker, { ids: (state: Ticks) => (state.ticks > 0 ? [1] : []), listening: () => [1] })
    )
      .toEqualTypeOf<ChildById<Ticks, number, typeof ticker>>()
    expectTypeOf(childById(seeded, { flags, listening: () => [1] }))
      .toEqualTypeOf<ChildById<Ticks, number, typeof seeded>>()
  })

  test("listening lists the ids that ids or flags give, written before them or after", () => {
    type Listed = Readonly<{ ticks: number; on: ReadonlyArray<number>; names: ReadonlyArray<string> }>
    const { withChildren } = program<{ state: Listed }>()
    expect(withChildren({
      Before: childById(ticker, { listening: (state) => state.on, ids: (state) => [state.ticks] }),
      After: childById(ticker, { ids: (state) => [state.ticks], listening: (state) => state.on }),
      SeedsBefore: childById(seeded, { listening: (state) => state.on, flags: (state) => [[state.ticks, 1] as const] }),
      SeedsAfter: childById(seeded, { flags: (state) => [[state.ticks, 1] as const], listening: (state) => state.on })
    }))
      .toBeDefined()
    expect(withChildren({
      // @ts-expect-error: ids of another type than those that are there.
      Before: childById(ticker, { listening: (state) => state.names, ids: (state) => [state.ticks] })
    }))
      .toBeDefined()
    expect(withChildren({
      // @ts-expect-error: after them too.
      After: childById(ticker, { ids: (state) => [state.ticks], listening: (state) => state.names })
    }))
      .toBeDefined()
    expect(withChildren({
      // @ts-expect-error: and beside flags.
      Seeds: childById(seeded, { listening: (state) => state.names, flags: (state) => [[state.ticks, 1] as const] })
    }))
      .toBeDefined()
    // Apart from `withChildren`, both orders give one type.
    expectTypeOf(childById(ticker, { listening: (state: Listed) => state.on, ids: (state) => [state.ticks] }))
      .toEqualTypeOf<ChildById<Listed, number, typeof ticker>>()
    expectTypeOf(childById(ticker, { ids: (state: Listed) => [state.ticks], listening: (state) => state.on }))
      .toEqualTypeOf<ChildById<Listed, number, typeof ticker>>()
    expectTypeOf(
      childById(seeded, { listening: (state: Listed) => state.on, flags: (state) => [[state.ticks, 1] as const] })
    )
      .toEqualTypeOf<ChildById<Listed, number, typeof seeded>>()
    const rows: ChildById<Listed, number, typeof ticker> = childById(ticker, {
      listening: (state) => state.on,
      ids: (state) => [state.ticks]
    })
    expect(rows).toBeDefined()
    // Literal ids are kept, and `listening` lists among them.
    expectTypeOf(childById(ticker, { listening: () => ["a"] as const, ids: (_: Listed) => ["a", "b"] as const }))
      .toEqualTypeOf<ChildById<Listed, "a" | "b", typeof ticker>>()
    // @ts-expect-error: an id that `ids` cannot give.
    expect(childById(ticker, { listening: () => ["c"] as const, ids: (_: Listed) => ["a", "b"] as const }))
      .toBeDefined()
  })

  test("a child alone with flags says who it is by its key, one by id by its id", () => {
    // @ts-expect-error: other flags would leave it as it is, and nothing would say so.
    expect(childWhen(seeded, { flags: () => Opt.some(1) })).toBeDefined()
    // @ts-expect-error: nor where it is always there.
    expect(child(seeded, { flags: () => 1 })).toBeDefined()
    const flags = (): ReadonlyArray<readonly [number, number]> => [[1, 1]]
    // @ts-expect-error: its id says it.
    expect(childById(seeded, { flags, key: (state: Ticks) => state.ticks })).toBeDefined()
    expect([
      childWhen(seeded, { flags: () => Opt.some(1), key: (state: Ticks) => state.ticks }),
      child(seeded, { flags: () => 1, key: (state: Ticks) => state.ticks }),
      childById(seeded, { flags })
    ]).toHaveLength(3)
  })

  test("a child is declared in one form, always there or not", () => {
    const optionsOf = (open: boolean) => (open ? { there: (state: Ticks) => state.ticks > 0 } : undefined)
    const seedOf = (open: boolean) => (open ? () => Opt.some(1) : undefined)
    // @ts-expect-error: a child always there takes no `there`…
    expect(child(ticker, { there: (state: Ticks) => state.ticks > 0 })).toBeDefined()
    // @ts-expect-error: …with flags too.
    expect(child(seeded, { flags: () => 1, key: () => 1, there: () => true })).toBeDefined()
    // @ts-expect-error: and a child that may not be there takes `flags` that are not missing…
    expect(childWhen(seeded, { flags: seedOf(true), key: () => 1 })).toBeDefined()
    // @ts-expect-error: …and no `there` in their place…
    expect(childWhen(seeded, { there: () => Opt.some(1), key: () => 1 })).toBeDefined()
    // @ts-expect-error: …nor beside them…
    expect(childWhen(seeded, { flags: () => Opt.some(1), key: () => 1, there: () => true })).toBeDefined()
    // @ts-expect-error: …and without flags, a `there` and no `flags`…
    expect(childWhen(ticker, { flags: () => Opt.some(1) })).toBeDefined()
    // @ts-expect-error: …in options that are not missing…
    expect(childWhen(ticker, optionsOf(true))).toBeDefined()
    // @ts-expect-error: …and that give it.
    expect(childWhen(ticker, { key: (state: Ticks) => state.ticks })).toBeDefined()
  })

  test("a piece of a type that the program does not name does not compile, alone or as a parent", () => {
    const { make, withChildren } = program<{ state: Ticks }>()
    const parent = withChildren({ Ticker: child(ticker) })
    const init = { state: noTicks }
    const makeViewModel = (state: Ticks) => state.ticks
    expect([make({ init, makeViewModel }), parent.make({ init, makeViewModel })]).toHaveLength(2)
    // @ts-expect-error: it names no messages.
    expect(make({ init, update: () => (state: Ticks) => ({ state }), makeViewModel })).toBeDefined()
    // @ts-expect-error: as a parent too.
    expect(parent.make({ init, update: () => (state: Ticks) => ({ state }), makeViewModel })).toBeDefined()
    // @ts-expect-error: no external messages.
    expect(make({ init, external: () => (state: Ticks) => ({ state }), makeViewModel })).toBeDefined()
    // @ts-expect-error: as a parent too.
    expect(parent.make({ init, external: () => (state: Ticks) => ({ state }), makeViewModel })).toBeDefined()
    // @ts-expect-error: no output.
    expect(make({ init, output: (state: Ticks) => state.ticks, makeViewModel })).toBeDefined()
    // @ts-expect-error: as a parent too.
    expect(parent.make({ init, output: (state: Ticks) => state.ticks, makeViewModel })).toBeDefined()
    // @ts-expect-error: no commands.
    expect(make({ init, runCommand: () => Effect.never, makeViewModel })).toBeDefined()
    // @ts-expect-error: as a parent too.
    expect(parent.make({ init, runCommand: () => Effect.never, makeViewModel })).toBeDefined()
    // @ts-expect-error: no keys.
    expect(make({ init, subscriptions: (): ReadonlyArray<never> => [], makeViewModel })).toBeDefined()
    // @ts-expect-error: as a parent too.
    expect(parent.make({ init, subscriptions: (): ReadonlyArray<never> => [], makeViewModel })).toBeDefined()
    // @ts-expect-error: nor what listens to them.
    expect(make({ init, listen: () => ticks, makeViewModel })).toBeDefined()
    // @ts-expect-error: as a parent too.
    expect(parent.make({ init, listen: () => ticks, makeViewModel })).toBeDefined()
  })

  test("what a parent's children bring names none of its own pieces", () => {
    const busy = program<{ state: Ticks; message: "Tick"; command: "Go"; external: "Stop"; output: number }>().make({
      init: { state: noTicks },
      update: () => (state) => ({ state }),
      external: () => (state) => ({ state }),
      output: (state) => state.ticks,
      runCommand: () => Effect.never,
      makeViewModel: (state) => state.ticks
    })
    const parent = program<{ state: Ticks }>().withChildren({ Busy: child(busy) })
    const init = { state: noTicks }
    const makeViewModel = (state: Ticks) => state.ticks
    expect(parent.make({ init, makeViewModel })).toBeDefined()
    // @ts-expect-error: the child's commands are no commands of the parent.
    expect(parent.make({ init, runCommand: () => Effect.never, makeViewModel })).toBeDefined()
    // @ts-expect-error: nor its external messages.
    expect(parent.make({ init, external: () => (state: Ticks) => ({ state }), makeViewModel })).toBeDefined()
    // @ts-expect-error: nor its output.
    expect(parent.make({ init, output: (state: Ticks) => state.ticks, makeViewModel })).toBeDefined()
  })

  test("the options of a child declared in the call of withChildren take the parent's state, without annotations", () => {
    type Shown = Readonly<{ open: boolean; generation: number; seed: Opt.Option<number>; ids: ReadonlyArray<number> }>
    // In each option, as `toEqualTypeOf` tells `any` from `Shown`, which reading a field does not.
    const children = program<{ state: Shown }>().withChildren({
      Always: child(ticker, {
        key: (state) => {
          expectTypeOf(state).toEqualTypeOf<Shown>()
          return state.generation
        }
      }),
      Seeded: child(seeded, {
        flags: (state) => {
          expectTypeOf(state).toEqualTypeOf<Shown>()
          return state.generation
        },
        key: (state) => {
          expectTypeOf(state).toEqualTypeOf<Shown>()
          return state.generation
        },
        listening: (state) => {
          expectTypeOf(state).toEqualTypeOf<Shown>()
          return state.open
        }
      }),
      When: childWhen(ticker, {
        there: (state) => {
          expectTypeOf(state).toEqualTypeOf<Shown>()
          return state.open
        }
      }),
      SeededWhen: childWhen(seeded, {
        flags: (state) => {
          expectTypeOf(state).toEqualTypeOf<Shown>()
          return state.seed
        },
        key: (state) => {
          expectTypeOf(state).toEqualTypeOf<Shown>()
          return state.seed
        }
      }),
      ById: childById(ticker, {
        ids: (state) => {
          expectTypeOf(state).toEqualTypeOf<Shown>()
          return state.ids
        },
        listening: (state) => {
          expectTypeOf(state).toEqualTypeOf<Shown>()
          return state.ids
        }
      }),
      SeededById: childById(seeded, {
        flags: (state) => {
          expectTypeOf(state).toEqualTypeOf<Shown>()
          return state.ids.map((id) => [id, state.generation] as const)
        },
        listening: (state) => {
          expectTypeOf(state).toEqualTypeOf<Shown>()
          return state.ids
        }
      })
    })
    expect(children).toBeDefined()
  })

  test("a child declared apart from withChildren annotates the parent's state", () => {
    type Shown = Readonly<{ open: boolean; ids: ReadonlyArray<number> }>
    type Other = Readonly<{ closed: boolean }>
    const Parent = program<{ state: Shown }>()
    // @ts-expect-error: apart from `withChildren`, the state is `unknown` without an annotation…
    expect(child(ticker, { listening: (state) => state.open })).toBeDefined()
    // @ts-expect-error: …for a child that may not be there…
    expect(childWhen(ticker, { there: (state) => state.open })).toBeDefined()
    // @ts-expect-error: …and for children by id.
    expect(childById(ticker, { ids: (state) => state.ids })).toBeDefined()
    const apart = {
      Always: child(ticker, { listening: (state: Shown) => state.open }),
      When: childWhen(ticker, { there: (state: Shown) => state.open }),
      ById: childById(ticker, { ids: (state: Shown) => state.ids }),
      // A child whose options read no state fits every parent.
      Plain: child(ticker)
    }
    expectTypeOf(apart.Always).toEqualTypeOf<Child<Shown, typeof ticker, "always">>()
    expectTypeOf(apart.When).toEqualTypeOf<Child<Shown, typeof ticker, "sometimes">>()
    expectTypeOf(apart.ById).toEqualTypeOf<ChildById<Shown, number, typeof ticker>>()
    expect(Parent.withChildren(apart)).toBeDefined()
    const Elsewhere = program<{ state: Other }>()
    // @ts-expect-error: a child declared for another state is refused…
    Elsewhere.withChildren({ Always: apart.Always })
    // @ts-expect-error: …that may not be there…
    Elsewhere.withChildren({ When: apart.When })
    // @ts-expect-error: …or by id.
    Elsewhere.withChildren({ ById: apart.ById })
    expect(Elsewhere.withChildren({ Plain: apart.Plain })).toBeDefined()
  })
})

// The probe of `docs/records/kept-children.md`: a form whose save waits, under a parent that closes it and opens it
// again, or starts it again by another key, while the save waits. The answer of the form before is rejected, and the
// form after, which saves nothing, never hears it: it would die of its own `defect`.
describe("a child started again while its command waits", () => {
  type Form = Readonly<{ saving: boolean }>
  type FormMessage = Readonly<{ _tag: "SaveClicked" }> | Readonly<{ _tag: "SaveSucceeded" }>
  // As `examples/form` has it: a save completes only while saving, and anywhere else it is a bug.
  const formOf = (save: Execution<FormMessage>) =>
    program<{ state: Form; message: FormMessage; command: "Save" }>().make({
      init: { state: { saving: false } },
      update: (message) => (state) =>
        message._tag === "SaveClicked"
          ? state.saving ? reject : { state: { saving: true }, commands: ["Save"] }
          : state.saving
          ? { state: { saving: false } }
          : defect("A save completed while nothing was saving"),
      runCommand: () => save,
      makeViewModel: (state) => state
    })
  type Shown = Readonly<{ open: boolean; generation: number }>
  type Toggle = Readonly<{ _tag: "Opened" }> | Readonly<{ _tag: "Closed" }> | Readonly<{ _tag: "Renewed" }>
  const pageOf = (form: ReturnType<typeof formOf>) => {
    const { withChildren } = program<{ state: Shown; message: Toggle }>()
    // There while open, under the generation as its key: another generation, another form, in one step.
    return withChildren({ Form: childWhen(form, { there: (state) => state.open, key: (state) => state.generation }) })
      .make({
        init: { state: { open: false, generation: 0 } },
        update: (message) => (state) => {
          switch (message._tag) {
            case "Opened":
              return state.open ? reject : { state: { ...state, open: true } }
            case "Closed":
              return state.open ? { state: { ...state, open: false } } : reject
            case "Renewed":
              return { state: { ...state, generation: state.generation + 1 } }
          }
        },
        makeViewModel: (_, children) => children.Form()
      })
  }

  const probe = Effect.fnUntraced(function*(between: ReadonlyArray<Toggle>) {
    const began = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    const heard = yield* Deferred.make<void>()
    const save = Effect.andThen(Deferred.succeed(began, undefined), Deferred.await(release)).pipe(
      Effect.as(Opt.some<FormMessage>({ _tag: "SaveSucceeded" }))
    )
    const page = pageOf(formOf(save))
    const ignored: Array<Ignored<StateOf<typeof page>, MessageOf<typeof page>>> = []
    const { app, run } = start(page, {
      onIgnored: (entry) => {
        ignored.push(entry)
        Deferred.doneUnsafe(heard, Exit.void)
        return undefined
      }
    })
    const fiber = yield* Effect.forkChild(run)
    app.dispatch({ _tag: "Opened" })
    app.dispatch({ _tag: "Form", message: { _tag: "SaveClicked" } })
    yield* Deferred.await(began)
    for (const message of between) app.dispatch(message)
    yield* Deferred.succeed(release, undefined)
    // The answer of the save is heard, rejected: had it reached the form there, the run would die, and the race would
    // end with it.
    const exit = yield* Effect.raceFirst(Effect.exit(Fiber.join(fiber)), Effect.as(Deferred.await(heard), "heard"))
    yield* Fiber.interrupt(fiber)
    return { exit, ignored, viewModel: app.viewModel() }
  })

  const late: MessageOf<ReturnType<typeof pageOf>> = { _tag: "Form", instance: 1, message: { _tag: "SaveSucceeded" } }

  test("closed, then opened again: the answer of the form before is rejected, and the run goes on", async () => {
    const { exit, ignored, viewModel } = await Effect.runPromise(probe([{ _tag: "Closed" }, { _tag: "Opened" }]))
    expect(exit).toBe("heard")
    expect(ignored.map(({ message, origin }) => ({ message, origin }))).toEqual([
      { message: late, origin: { _tag: "Command" } }
    ])
    expect(viewModel).toEqual(Opt.some({ saving: false }))
  })

  test("started again in one step, by its key: the answer of the form before is rejected", async () => {
    const { exit, ignored, viewModel } = await Effect.runPromise(probe([{ _tag: "Renewed" }]))
    expect(exit).toBe("heard")
    expect(ignored.map(({ message, origin }) => ({ message, origin }))).toEqual([
      { message: late, origin: { _tag: "Command" } }
    ])
    expect(viewModel).toEqual(Opt.some({ saving: false }))
  })
})

describe("a state that is any value", () => {
  // A program whose state is a number: each `Increment` adds one.
  type Increment = "Increment"
  const counting = program<{ state: number; message: Increment }>().make({
    init: { state: 0 },
    update: () => (count) => ({ state: count + 1 }),
    makeViewModel: (count) => count
  })

  /** Runs a program started, sends `messages`, and gives the first view model drawn that `done` holds of. */
  const drawnUntil = <ViewModel, Message>(
    { app, run }: Started<ViewModel, Message>,
    messages: ReadonlyArray<Message>,
    done: (viewModel: ViewModel) => boolean
  ): Promise<ViewModel> => {
    const found = Deferred.makeUnsafe<ViewModel>()
    const draw = () => {
      const viewModel = app.viewModel()
      if (done(viewModel)) Deferred.doneUnsafe(found, Exit.succeed(viewModel))
    }
    app.subscribe(draw)
    for (const message of messages) app.dispatch(message)
    return Effect.runPromise(Effect.raceFirst(run, Deferred.await(found)))
  }

  test("a program whose state is a number runs alone", async () => {
    expect(await drawnUntil(start(counting), ["Increment", "Increment"], (count) => count === 2)).toBe(2)
  })

  test("a program whose state is a number runs as a child", async () => {
    const Holder = program<{ state: Readonly<{ label: string }> }>()
    const holding = Holder.withChildren({ Count: child(counting) }).make({
      init: { state: { label: "count" } },
      makeViewModel: (state, children) => ({ label: state.label, count: children.Count() })
    })
    const message = { _tag: "Count", message: "Increment" } as const
    const viewModel = await drawnUntil(start(holding), [message, message], ({ count }) => count === 2)
    expect(viewModel).toEqual({ label: "count", count: 2 })
  })

  test("a program whose state is a number runs by id", async () => {
    const Holder = program<{ state: Readonly<{ ids: ReadonlyArray<number> }> }>()
    const holding = Holder.withChildren({ Counts: childById(counting, { ids: (state) => state.ids }) }).make({
      init: { state: { ids: [1, 2] } },
      makeViewModel: (state, children) => state.ids.map((id) => children.Counts(id))
    })
    const message = { _tag: "Counts", id: 2, message: "Increment" } as const
    const viewModel = await drawnUntil(start(holding), [message, message], (counts) => counts[1] === 2)
    expect(viewModel).toEqual([0, 2])
  })

  test("a program's state is any value, however it is written", () => {
    const written = {
      init: { state: 0 },
      update: () => (count: number) => ({ state: count + 1 }),
      subscriptions: () => [],
      makeViewModel: (count: number) => count
    }
    const typed: Program<{ state: number; viewModel: number; message: Tick }> = written
    const named = program<{ state: string }>().make({ init: { state: "" }, makeViewModel: (text) => text })
    expect(child(written)).toBeDefined()
    expect(childById(written, { ids: (): ReadonlyArray<number> => [] })).toBeDefined()
    expect(() => start(written)).toBeDefined()
    expect(rehearse(written, () => Effect.void)).toBeDefined()
    expect(drive(written, () => Effect.void)).toBeDefined()
    expect([typed, written, named]).toHaveLength(3)
  })

  test("a state without fields is a state as any other: as written, by make, and where a program is a child", () => {
    type Empty = Record<never, never>
    const empty = {
      init: { state: {} },
      update: () => (state: Empty) => ({ state }),
      subscriptions: () => [],
      makeViewModel: () => null
    }
    const typed: Program<{ state: Empty; viewModel: null; message: never }> = empty
    expect(() => start(empty)).toBeDefined()
    expect(rehearse(empty, () => Effect.void)).toBeDefined()
    expect(drive(empty, () => Effect.void)).toBeDefined()
    expect(program<{ state: Empty }>().make({ init: { state: {} }, makeViewModel: () => null })).toBeDefined()
    const Hollow = program<{ state: Empty }>()
    const hollowChildren = { Ticker: child(ticker) }
    expect(Hollow.withChildren(hollowChildren).make({ init: { state: {} }, makeViewModel: () => null })).toBeDefined()
    expect(child(empty)).toBeDefined()
    expect(childById(empty, { ids: (): ReadonlyArray<number> => [] })).toBeDefined()
    expect(typed).toBe(empty)
  })

  test("a state that is a type parameter compiles in make, whole or in a field of the state", () => {
    const whole = <S>(state: S) => program<{ state: S }>().make({ init: { state }, makeViewModel: () => null })
    const widened = <S extends object>(state: S) =>
      program<{ state: S & Readonly<{ open: boolean }> }>().make({
        init: { state: { ...state, open: false } },
        makeViewModel: () => null
      })
    const held = <A>(items: ReadonlyArray<A>) =>
      program<{ state: Readonly<{ items: ReadonlyArray<A> }> }>().make({
        init: { state: { items } },
        makeViewModel: () => null
      })
    expect(whole(1).init).toEqual({ state: 1 })
    expect(widened({ id: 1 }).init).toEqual({ state: { id: 1, open: false } })
    expect(held([1]).init).toEqual({ state: { items: [1] } })
  })
})

// Each `@ts-expect-error` is the test: if the types accepted the mistake, the typecheck would fail.
describe("what the types reject", () => {
  // A program written as a plain object, without `Program<…>`: no `external`, so nothing a parent may send.
  const plain = {
    init: { state: noTicks },
    update: (message: Tick) => ({ ticks }: Ticks) => message._tag === "Tick" ? { state: { ticks: ticks + 1 } } : reject,
    subscriptions: () => [],
    makeViewModel: ({ ticks }: Ticks) => ticks
  }

  test("a step tells a child only its external messages, by its name, with its id for a child by id", () => {
    type Page = Readonly<{ menu: boolean }>
    type BackPressed = Readonly<{ _tag: "BackPressed" }>
    const page = program<{ state: Page; external: BackPressed }>().make({
      init: { state: { menu: true } },
      external: () => () => ({ state: { menu: false } }),
      makeViewModel: () => null
    })
    const Telling = program<{ state: object; message: "Go" }>()
    const children = {
      Page: child(page),
      Row: childById(labelled, { flags: (): ReadonlyArray<readonly [number, string]> => [] })
    }
    Telling.withChildren(children).make({
      init: { state: {} },
      update: () => (state) => ({
        state,
        tell: [
          // @ts-expect-error: no child has this name.
          { _tag: "Nobody", message: { _tag: "BackPressed" } },
          // @ts-expect-error: `Nudged` is no external message of the page.
          { _tag: "Page", message: { _tag: "Nudged" } },
          // @ts-expect-error: a child by id is told with its id.
          { _tag: "Row", message: { _tag: "Nudged" } },
          // @ts-expect-error: the rows' ids are numbers.
          { _tag: "Row", id: "one", message: { _tag: "Nudged" } },
          // @ts-expect-error: `Bumped` is the row's own message, which its view sends, not its parent.
          { _tag: "Row", id: 1, message: { _tag: "Bumped" } }
        ]
      }),
      onEvent: { Row: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
    // Literals, with no `as const`: what each child takes types them.
    const telling = Telling.withChildren(children).make({
      init: { state: {} },
      update: () => (state) => ({
        state,
        tell: [{ _tag: "Page", message: { _tag: "BackPressed" } }, { _tag: "Row", id: 1, message: { _tag: "Nudged" } }]
      }),
      onEvent: { Row: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
    expectTypeOf<Parameters<typeof telling.update>[0]>().toEqualTypeOf<MessageOf<typeof telling>>()
    expect(() => telling.update("Go")(telling.init.state)).toThrow("which is not in this state")
  })

  test("a child is typed as what its declaration makes: always there or not, and with the ids it has", () => {
    type Own = Readonly<{ on: boolean; ids: ReadonlyArray<number> }>
    // @ts-expect-error: a child always there is not one that may not be, whose view model would be an `Option`.
    const widened: Child<Own, typeof ticker, "always" | "sometimes"> = child(ticker)
    // @ts-expect-error: nor is it one that may not be, alone.
    const sometimes: Child<Own, typeof ticker, "sometimes"> = child(ticker)
    const numbered = childById(ticker, { ids: (state: Own) => state.ids })
    // @ts-expect-error: nor are children by id typed with fewer ids than theirs, which their messages would carry.
    const narrowed: ChildById<Own, 1 | 2, typeof ticker> = numbered
    // @ts-expect-error: nor is a child that may not be there one always there, whose view model would be no `Option`.
    const assumed: Child<Own, typeof ticker, "always"> = childWhen(ticker, { there: (state: Own) => state.on })
    // @ts-expect-error: nor with more ids than theirs, which a parent's functions would read them with.
    const widenedIds: ChildById<Own, number | string, typeof ticker> = numbered
    expect([widened, sometimes, narrowed, assumed, widenedIds]).toHaveLength(5)
  })

  test("a child without external takes no external message from its parent", () => {
    const { withChildren } = program<{ state: Ticks; message: Reset }>()
    const tested = withChildren({ Plain: child(plain) }).make({
      init: { state: noTicks },
      update: () => (state) => ({
        state,
        // @ts-expect-error: `Tick` is the child's own business.
        tell: [{ _tag: "Plain", message: { _tag: "Tick" } }]
      }),
      makeViewModel: () => null
    })
    // Past the types, by a cast: a CompositionDefect that names the child.
    expect(() => tested.update({ _tag: "Reset" })(tested.init.state)).toThrow(
      "The external message Tick to \"Plain\", which has no external"
    )
  })

  test("a parent's own command answers with the parent's own messages, never with a child's", () => {
    const resettable: Program<{ state: Ticks; viewModel: number; message: Tick; external: Reset }> = {
      init: { state: noTicks },
      update: () => ({ ticks }) => ({ state: { ticks: ticks + 1 } }),
      external: () => () => ({ state: noTicks }),
      subscriptions: () => [],
      makeViewModel: ({ ticks }) => ticks
    }
    const { withChildren } = program<{ state: Ticks; command: "Load"; message: "Loaded" }>()
    const children = { Counter: child(resettable) }
    withChildren(children).make({
      init: { state: noTicks },
      update: () => (state) => ({ state, commands: ["Load"] }),
      // @ts-expect-error: `Tick` is the child's own business.
      runCommand: () => Effect.succeedSome({ _tag: "Counter" as const, message: { _tag: "Tick" as const } }),
      makeViewModel: () => null
    })
    withChildren(children).make({
      init: { state: noTicks },
      update: () => (state) => ({ state, commands: ["Load"] }),
      // @ts-expect-error: `Reset` is no message of the child: the parent tells it in a step.
      runCommand: () => Effect.succeedSome({ _tag: "Counter" as const, message: { _tag: "Reset" as const } }),
      makeViewModel: () => null
    })
    const tested = withChildren(children).make({
      init: { state: noTicks },
      update: () => (state) => ({ state, tell: [{ _tag: "Counter", message: { _tag: "Reset" } }] }),
      runCommand: () => Effect.succeedSome("Loaded" as const),
      makeViewModel: () => null
    })
    expect(Effect.runSync(tested.runCommand("Load"))).toEqual(Opt.some("Loaded"))
    const at = stateOf(tested, noTicks, { Counter: { ticks: 3 } })
    expect(stateAt(accepted(tested.update("Loaded")(at)).state.children.Counter)).toEqual(noTicks)
  })

  test("a parent's own subscription sends the parent's own messages, never a child's", () => {
    const resettable: Program<{ state: Ticks; viewModel: number; message: Tick; external: Reset }> = {
      init: { state: noTicks },
      update: () => ({ ticks }) => ({ state: { ticks: ticks + 1 } }),
      external: () => () => ({ state: noTicks }),
      subscriptions: () => [],
      makeViewModel: ({ ticks }) => ticks
    }
    const idle = <M>(): Subscription<M, never> => Channel.never
    const { withChildren } = program<{ state: Ticks; message: "Loaded"; key: "load" }>()
    const children = { Counter: child(resettable) }
    withChildren(children).make({
      init: { state: noTicks },
      update: () => (state) => ({ state }),
      subscriptions: () => ["load" as const],
      // @ts-expect-error: `Tick` is the child's own business.
      listen: () => idle<Readonly<{ _tag: "Counter"; message: Tick }>>(),
      makeViewModel: () => null
    })
    withChildren(children).make({
      init: { state: noTicks },
      update: () => (state) => ({ state }),
      subscriptions: () => ["load" as const],
      // @ts-expect-error: `Reset` is no message of the child: the parent tells it in a step.
      listen: () => idle<Readonly<{ _tag: "Counter"; message: Reset }>>(),
      makeViewModel: () => null
    })
    const tested = withChildren(children).make({
      init: { state: noTicks },
      update: () => (state) => ({ state, tell: [{ _tag: "Counter", message: { _tag: "Reset" } }] }),
      subscriptions: () => ["load" as const],
      listen: () => idle<"Loaded">(),
      makeViewModel: () => null
    })
    expect(tested.subscriptions(tested.init.state)).toEqual(["load"])
  })

  test("an own message cannot take the name of a child, which would receive it", () => {
    const { withChildren } = program<{ state: Ticks; message: Readonly<{ _tag: "Plain" }> }>()
    // @ts-expect-error: `Plain` is a child's name.
    withChildren({ Plain: child(plain) }).make({
      init: { state: noTicks },
      update: () => (state) => ({ state }),
      makeViewModel: () => null
    })
  })

  test("an own command cannot take the name of a child, whose interpreter would receive it", () => {
    const { withChildren } = program<{ state: Ticks; command: Readonly<{ _tag: "Plain" }> }>()
    // @ts-expect-error: `Plain` is a child's name.
    withChildren({ Plain: child(plain) }).make({
      init: { state: noTicks },
      runCommand: () => Effect.succeedNone,
      makeViewModel: () => null
    })
  })

  test("a program has an external exactly when it has external messages, and it never rejects", () => {
    const update = () => ({ ticks }: Ticks) => ({ state: { ticks: ticks + 1 } })
    // @ts-expect-error: its parent may send it a `Reset`, which nothing answers.
    program<{ state: Ticks; message: Tick; external: Reset }>().make({
      init: { state: noTicks },
      update,
      makeViewModel: () => 0
    })
    program<{ state: Ticks; message: Tick }>().make({
      init: { state: noTicks },
      update,
      // @ts-expect-error: a program that names no external messages has no `external`.
      external: () => (state) => ({ state }),
      makeViewModel: () => 0
    })
    program<{ state: Ticks; external: Reset }>().make({
      init: { state: noTicks },
      // @ts-expect-error: an external message applies in every state.
      external: () => () => reject,
      makeViewModel: () => 0
    })
  })

  test("a program may be typed with fewer external messages than it takes, never with more", () => {
    type Other = Readonly<{ _tag: "Other" }>
    const resetting = program<{ state: Ticks; message: Tick; external: Tick | Reset }>().make({
      init: { state: noTicks },
      update: (_: Tick) => ({ ticks }) => ({ state: { ticks: ticks + 1 } }),
      external: (message: Tick | Reset) => ({ ticks }) => ({
        state: { ticks: message._tag === "Tick" ? ticks + 1 : 0 }
      }),
      makeViewModel: ({ ticks }) => ticks
    })
    // @ts-expect-error: its parent could send it an `Other`, which its `external` does not take.
    const widened: Program<{ state: Ticks; viewModel: number; message: Tick; external: Tick | Reset | Other }> =
      resetting
    const narrowed: Program<{ state: Ticks; viewModel: number; message: Tick; external: Reset }> = resetting
    const none: Program<{ state: Ticks; viewModel: number; message: Tick }> = resetting
    expectTypeOf<ExternalOf<typeof narrowed>>().toEqualTypeOf<Reset>()
    expectTypeOf<ExternalOf<typeof none>>().toEqualTypeOf<never>()
    expectTypeOf<ExternalOf<typeof resetting>>().toEqualTypeOf<Tick | Reset>()
    expect([widened, narrowed, none]).toEqual([resetting, resetting, resetting])
  })

  test("a parent passes an external message on in its own external, and a grandparent reaches the child", () => {
    const resettable: Program<{ state: Ticks; viewModel: number; message: Tick; external: Reset }> = {
      init: { state: noTicks },
      update: () => ({ ticks }) => ({ state: { ticks: ticks + 1 } }),
      external: () => () => ({ state: noTicks }),
      subscriptions: () => [],
      makeViewModel: ({ ticks }) => ticks
    }
    const Middle = program<{ state: object; external: Reset }>()
    const middle = Middle.withChildren({ Counter: child(resettable) }).make({
      init: { state: {} },
      external: (reset) => (state) => ({ state, tell: [{ _tag: "Counter", message: reset }] }),
      makeViewModel: () => null
    })
    const Top = program<{ state: object; message: Reset }>()
    const top = Top.withChildren({ Middle: child(middle) }).make({
      init: { state: {} },
      update: (reset) => (state) => ({ state, tell: [{ _tag: "Middle", message: reset }] }),
      makeViewModel: () => null
    })
    const at = stateOf(top, {}, { Middle: stateOf(middle, {}, { Counter: { ticks: 2 } }) })
    expect(stateAt(stateAt(accepted(top.update({ _tag: "Reset" })(at)).state.children.Middle).children.Counter))
      .toEqual(noTicks)
    expectTypeOf<MessageOf<typeof middle>>().toEqualTypeOf<
      Readonly<{ _tag: "Counter"; message: Tick; instance?: number }>
    >()
  })

  test("a function over programs passes its type parameter on to them", () => {
    // `make` refuses the `subscriptions` of a program that declares no key: the pieces are taken without it.
    const counting = program<{ state: Ticks; viewModel: number; message: Tick }>().make({
      init: plain.init,
      update: plain.update,
      makeViewModel: plain.makeViewModel
    })
    const same = <T extends { state: object; viewModel: unknown; message: unknown }>(p: Program<T>) => p
    const maker = <T extends { state: object }>() => program<T>()
    expect(same(counting)).toBe(counting)
    expect(maker<{ state: Ticks }>().make({ init: { state: noTicks }, makeViewModel: () => null }).init).toEqual({
      state: noTicks
    })
  })

  // What a program's type does not name is read back as none, and what it names as `unknown` as anything.
  test("a child whose init is a function starts from flags, whatever their type", () => {
    const unknowing: Program<{ state: Ticks; viewModel: number; message: Tick; flags: unknown }> = {
      init: () => ({ state: noTicks }),
      update: () => (state) => ({ state }),
      subscriptions: () => [],
      makeViewModel: ({ ticks }) => ticks
    }
    // @ts-expect-error: its first state depends on its flags.
    expect(child(unknowing)).toBeDefined()
    expect(child(unknowing, { flags: () => Symbol(), key: () => undefined })).toBeDefined()
    const flags: FlagsOf<typeof unknowing> = Symbol()
    // @ts-expect-error: a program whose first step is a value has no flags.
    const none: FlagsOf<typeof plain> = null
    expect([flags, none]).toHaveLength(2)
  })

  test("a child whose events are of any type needs an onEvent", () => {
    const telling: Program<{ state: Ticks; viewModel: number; message: Tick; event: unknown }> = {
      init: { state: noTicks },
      update: () => (state) => ({ state, events: [state.ticks] }),
      subscriptions: () => [],
      makeViewModel: ({ ticks }) => ticks
    }
    const { withChildren } = program<{ state: Ticks }>()
    // @ts-expect-error: its events would go unhandled.
    withChildren({ Telling: child(telling) }).make({ init: { state: noTicks }, makeViewModel: () => null })
  })

  test("an onEvent has a handler for each child that has events, and does not compile without one", () => {
    const { withChildren } = program<{ state: Ticks }>()
    withChildren({ Left: child(counter), Right: child(counter) }).make({
      init: { state: noTicks },
      // @ts-expect-error: the events of `Right` would go unhandled.
      onEvent: { Left: () => (state) => ({ state }) },
      makeViewModel: () => null
    })
  })

  test("an onEvent does not compile where no child has events", () => {
    const { withChildren } = program<{ state: Ticks }>()
    withChildren({ Quiet: child(plain) }).make({
      init: { state: noTicks },
      // @ts-expect-error: `Quiet` raises no events, so the handler would never run.
      onEvent: { Quiet: () => (state: Ticks) => ({ state }) },
      makeViewModel: () => null
    })
  })

  test("a first step lists no tell and raises no events, with or without children", () => {
    const resettable: Program<{ state: Ticks; viewModel: number; message: Tick; external: Reset }> = {
      init: { state: noTicks },
      update: () => ({ ticks }) => ({ state: { ticks: ticks + 1 } }),
      external: () => () => ({ state: noTicks }),
      subscriptions: () => [],
      makeViewModel: ({ ticks }) => ticks
    }
    const { make, withChildren } = program<{ state: Ticks; event: "Up" }>()
    withChildren({ Counter: child(resettable) }).make({
      // @ts-expect-error: a child is given what it starts from by its flags, and reads the rest.
      init: { state: noTicks, tell: [{ _tag: "Counter", message: { _tag: "Reset" } }] },
      makeViewModel: () => null
    })
    withChildren({ Counter: child(resettable) }).make({
      // @ts-expect-error: a program starts in no step of a parent, which would take its events.
      init: { state: noTicks, events: ["Up"] },
      makeViewModel: () => null
    })
    // @ts-expect-error: without children too.
    make({ init: { state: noTicks, events: ["Up"] }, makeViewModel: () => null })
  })

  test("a program's events are those its steps list, and none where none lists them", () => {
    const sometimes = {
      init: { state: noTicks },
      update: (_: Tick) => (state: Ticks) =>
        state.ticks > 1 ?
          { state, events: ["Many" as const] }
          : state.ticks > 0 ?
          { state, events: ["One" as const] }
          : reject,
      makeViewModel: ({ ticks }: Ticks) => ticks
    }
    const read: ReadonlyArray<EventOf<typeof sometimes>> = ["One", "Many"]
    // @ts-expect-error: no step lists another event.
    const other: EventOf<typeof sometimes> = "None"
    // @ts-expect-error: nor does any step of a program that lists none.
    // oxlint-disable-next-line typescript/no-duplicate-type-constituents, typescript/no-redundant-type-constituents -- both are `never`, which is what this checks
    const none: EventOf<typeof plain> | CommandOf<typeof plain> = "None"
    const anything: [EventOf<Program<{ state: Ticks; viewModel: null; message: Tick; event: unknown }>>] = [Symbol()]
    expect([read, other, none, anything]).toHaveLength(4)
  })

  test("a program that names events and no messages has those events, for its parent too", () => {
    type Rang = Readonly<{ _tag: "Rang" }>
    const bell = program<{ state: Ticks; event: Rang }>().make({ init: { state: noTicks }, makeViewModel: () => null })
    const event: EventOf<typeof bell> = { _tag: "Rang" }
    const { withChildren } = program<{ state: Ticks }>()
    withChildren({ Bell: child(bell) }).make({
      init: { state: noTicks },
      onEvent: { Bell: (rang) => (state) => ({ state: { ticks: rang._tag.length + state.ticks } }) },
      makeViewModel: () => null
    })
    expect(event).toEqual({ _tag: "Rang" })
  })

  test("a program started elsewhere, its first step written in place, keeps its types, and so does its parent", () => {
    type Door = "Open" | "Closed"
    type Ring = Readonly<{ _tag: "Ring" }>
    const door = program<{ state: Door; message: "Toggled"; command: Ring }>().make({
      init: { state: "Closed" },
      update: () => (state) => ({ state: state === "Open" ? "Closed" : "Open" }),
      runCommand: () => Effect.succeedNone,
      makeViewModel: (state) => state
    })
    const later = { ...door, init: { state: "Open", commands: [{ _tag: "Ring" }] } }
    expectTypeOf<StateOf<typeof later>>().toEqualTypeOf<Door>()
    expectTypeOf<CommandOf<typeof later>>().toEqualTypeOf<Ring>()
    const parent = program<{ state: Ticks }>().withChildren({
      Front: child({ ...door, init: { state: "Open", commands: [{ _tag: "Ring" }] } }),
      Back: childWhen({ ...door, init: { state: "Open", commands: [{ _tag: "Ring" }] } }, { there: () => true }),
      Side: childById({ ...door, init: { state: "Open", commands: [{ _tag: "Ring" }] } }, { ids: () => [7] })
    }).make({ init: { state: noTicks }, makeViewModel: () => null })
    expectTypeOf<StateOf<typeof parent>["children"]>().toEqualTypeOf<
      Readonly<{
        Front: Opt.Option<Instance<Door>>
        Back: Opt.Option<Instance<Door>>
        Side: HashMap.HashMap<number, Instance<Door>>
      }>
    >()
    expectTypeOf<CommandOf<typeof parent>>().toEqualTypeOf<
      | Readonly<{ _tag: "Front"; instance: number; command: Ring }>
      | Readonly<{ _tag: "Back"; instance: number; command: Ring }>
      | (Readonly<{ _tag: "Side"; instance: number; command: Ring }> & Readonly<{ id: number }>)
    >()
    expect(parent.init.commands).toMatchObject([
      { _tag: "Front", command: { _tag: "Ring" } },
      { _tag: "Back", command: { _tag: "Ring" } },
      { _tag: "Side", id: 7, command: { _tag: "Ring" } }
    ])
  })

  test("a program raises only the events its own type includes, with or without children", () => {
    type Gone = Readonly<{ _tag: "Gone" }>
    program<{ state: Ticks }>().make({
      init: { state: noTicks },
      // @ts-expect-error: it names no event.
      update: (_: Tick) => (state) => ({ state, events: [{ _tag: "Gone" } as Gone] }),
      makeViewModel: ({ ticks }) => ticks
    })
    const leaving = program<{ state: Ticks; event: Gone; message: Tick }>().make({
      init: { state: noTicks },
      update: (_: Tick) => (state) => ({ state, events: [{ _tag: "Gone" } as Gone] }),
      makeViewModel: ({ ticks }) => ticks
    })
    expect(leaving.update({ _tag: "Tick" })(noTicks)).toEqual({ state: noTicks, events: [{ _tag: "Gone" }] })
    const gone = {
      init: { state: noTicks },
      update: (_: Tick) => (state: Ticks) => ({ state, events: [{ _tag: "Gone" } as Gone] }),
      subscriptions: () => [],
      makeViewModel: ({ ticks }: Ticks) => ticks
    }
    const Silent = program<{ state: Ticks; event: Readonly<{ _tag: "Other" }> }>()
    Silent.withChildren({ Gone: child(gone) }).make({
      init: { state: noTicks },
      // @ts-expect-error: `Gone` is no event of this parent's.
      onEvent: { Gone: (event) => (state) => ({ state, events: [event] }) },
      makeViewModel: () => null
    })
    const Raising = program<{ state: Ticks; event: Gone }>()
    const raising = Raising.withChildren({ Gone: child(gone) }).make({
      init: { state: noTicks },
      onEvent: { Gone: (event) => (state) => ({ state, events: [event] }) },
      makeViewModel: () => null
    })
    expect(raising.update({ _tag: "Gone", message: { _tag: "Tick" } })(raising.init.state)).toEqual({
      state: raising.init.state,
      commands: [],
      events: [{ _tag: "Gone" }]
    })
  })

  test("commands of its own need a runCommand", () => {
    const { make, withChildren } = program<{ state: Ticks; command: Readonly<{ _tag: "Beep" }> }>()
    // @ts-expect-error: `Beep` would go uninterpreted.
    withChildren({ Plain: child(plain) }).make({ init: { state: noTicks }, makeViewModel: () => null })
    // @ts-expect-error: without children too.
    make({ init: { state: noTicks, commands: [{ _tag: "Beep" }] }, makeViewModel: () => null })
    program<{ state: Ticks }>().make({
      init: { state: noTicks },
      // @ts-expect-error: a program that names no commands has none to run.
      runCommand: () => Effect.succeedNone,
      makeViewModel: () => null
    })
  })

  test("the commands of a parent need what its runCommand and those of its children need, and its subscriptions what its own and those of its children need, wherever they are returned", () => {
    class Clock extends Context.Service<Clock, { readonly now: Effect.Effect<number> }>()("Clock") {}
    class Disk extends Context.Service<Disk, { readonly now: Effect.Effect<number> }>()("Disk") {}
    class Gong extends Context.Service<Gong, { readonly now: Effect.Effect<number> }>()("Gong") {}
    class Feed extends Context.Service<Feed, { readonly ticks: Subscription<Tick, never> }>()("Feed") {}
    class Wire extends Context.Service<Wire, { readonly ticks: Subscription<Tick, never> }>()("Wire") {}
    class Tape extends Context.Service<Tape, { readonly ticks: Subscription<Tick, never> }>()("Tape") {}
    class Bell extends Context.Service<Bell, { readonly ticks: Subscription<Tick, never> }>()("Bell") {}
    // Unlike two `extends`, it tells `any` and `unknown` from the services named.
    type Exactly<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
    const tick = (): Opt.Option<Tick> => Opt.some({ _tag: "Tick" })
    const fromClock = Effect.map(Effect.service(Clock), tick)
    const fromDisk = Effect.map(Effect.service(Disk), tick)
    const fromFeed = Channel.unwrap(Effect.map(Effect.service(Feed), (feed) => feed.ticks))
    const fromWire = Channel.unwrap(Effect.map(Effect.service(Wire), (wire) => wire.ticks))
    const fromTape = Channel.unwrap(Effect.map(Effect.service(Tape), (tape) => tape.ticks))
    const ringing: Program<
      {
        state: Ticks
        viewModel: null
        message: Tick
        command: "Ring"
        commandServices: Gong
        subscriptionServices: Bell
        key: "bell"
      }
    > = {
      init: { state: noTicks },
      update: () => (state) => ({ state }),
      runCommand: () => Effect.map(Effect.service(Gong), tick),
      subscriptions: () => ["bell" as const],
      listen: () => Channel.unwrap(Effect.map(Effect.service(Bell), (bell) => bell.ticks)),
      makeViewModel: () => null
    }
    const { make } = program<{ state: Ticks; command: "Read" | "Load"; message: Tick }>()
    const Listening = program<
      { state: Ticks; command: "Read" | "Load"; message: Tick; key: "feed" | "wire" | "tape" }
    >()
    // One service for each place they are read from: the two branches of `runCommand`, the three branches of `listen`,
    // and a child's command and subscription.
    const app = Listening.withChildren({ Ringing: child(ringing) }).make({
      init: { state: noTicks },
      update: (_: Tick) => (state) => ({ state }),
      runCommand: (command) => command === "Read" ? fromClock : fromDisk,
      subscriptions: ({ ticks }) => ticks > 0 ? ["feed" as const, "wire" as const] : ["tape" as const],
      listen: (key) => {
        switch (key) {
          case "feed":
            return fromFeed
          case "wire":
            return fromWire
          case "tape":
            return fromTape
        }
      },
      makeViewModel: () => null
    })
    const commands: Exactly<CommandServicesOf<typeof app>, Clock | Disk | Gong> = true
    expect(commands).toBe(true)
    const subscriptions: Exactly<SubscriptionServicesOf<typeof app>, Feed | Wire | Tape | Bell> = true
    expect(subscriptions).toBe(true)
    // An empty set needs nothing, wherever it is returned from: services are read from `listen` alone.
    const quiet = program<{ state: Ticks; command: "Read" | "Load"; message: Tick; key: "feed" }>().make({
      init: { state: noTicks },
      update: (_: Tick) => (state) => ({ state }),
      runCommand: () => Effect.succeedNone,
      subscriptions: ({ ticks }) =>
        Opt.match(Opt.liftPredicate(ticks, (ticks) => ticks > 0), {
          onNone: () => [],
          onSome: (ticks) => ticks > 1 ? ["feed" as const] : []
        }),
      listen: () => fromFeed,
      makeViewModel: () => null
    })
    const quietCommands: Exactly<CommandServicesOf<typeof quiet>, never> = true
    expect(quietCommands).toBe(true)
    const one: Exactly<SubscriptionServicesOf<typeof quiet>, Feed> = true
    expect(one).toBe(true)
    // `make` takes no `subscriptions` from a program that declares no key: it listens to nothing.
    const silent = make({
      init: { state: noTicks },
      update: (_: Tick) => (state) => ({ state }),
      runCommand: () => Effect.succeedNone,
      makeViewModel: () => null
    })
    const none: Exactly<SubscriptionServicesOf<typeof silent>, never> = true
    expect(none).toBe(true)
    // A program written as an object, and its parent.
    const written = {
      init: { state: noTicks },
      update: (_: Tick) => (state: Ticks) => ({ state }),
      subscriptions: () => [],
      makeViewModel: () => null
    }
    const Holder = program<{ state: Ticks }>()
    const holder = Holder.withChildren({ Literal: child(written) }).make({
      init: { state: noTicks },
      makeViewModel: () => null
    })
    expectTypeOf<SubscriptionServicesOf<typeof written>>().toEqualTypeOf<never>()
    expectTypeOf<SubscriptionServicesOf<typeof holder>>().toEqualTypeOf<never>()
    // What a `runCommand` is annotated to need is the parent's too, whatever it returns.
    const annotated = make({
      init: { state: noTicks },
      update: (_: Tick) => (state) => ({ state }),
      runCommand: (): Execution<Tick, Clock | Disk> => fromClock,
      makeViewModel: () => null
    })
    const named: Exactly<CommandServicesOf<typeof annotated>, Clock | Disk> = true
    expect(named).toBe(true)
    const unheard: Exactly<SubscriptionServicesOf<typeof annotated>, never> = true
    expect(unheard).toBe(true)
  })

  test("services that a type does not say, any or unknown, are needed as unknown, by the program and by its parent", () => {
    type Exactly<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
    const loose: any = Effect.succeedNone
    const Leaf = program<{ state: Ticks; message: Tick; command: "Read" }>()
    const base = {
      init: { state: noTicks },
      update: (_: Tick) => (state: Ticks) => ({ state }),
      makeViewModel: () => null
    }
    const untyped = Leaf.make({ ...base, runCommand: () => loose })
    const unknowing = Leaf.make({ ...base, runCommand: () => Effect.succeedNone as Execution<Tick, unknown> })
    const unheard = program<{ state: Ticks; message: Tick; key: "loose" }>().make({
      ...base,
      subscriptions: () => ["loose" as const],
      listen: () => loose
    })
    // Services are read from `listen`, which a program has only with keys: without one, the services it names are
    // never read back.
    const declared: Program<{ state: Ticks; viewModel: null; message: Tick; subscriptionServices: unknown; key: "a" }> =
      {
        ...base,
        subscriptions: () => [],
        listen: () => Channel.never
      }
    const commands: Exactly<CommandServicesOf<typeof untyped>, unknown> = true
    const unknownCommands: Exactly<CommandServicesOf<typeof unknowing>, unknown> = true
    const subscriptions: Exactly<SubscriptionServicesOf<typeof unheard>, unknown> = true
    const declaredSubscriptions: Exactly<SubscriptionServicesOf<typeof declared>, unknown> = true
    const none: Exactly<SubscriptionServicesOf<typeof base>, never> = true
    const Parent = program<{ state: object }>()
    const parent = Parent.withChildren({ Left: child(untyped), Right: child(unheard) }).make({
      init: { state: {} },
      makeViewModel: () => null
    })
    const parentCommands: Exactly<CommandServicesOf<typeof parent>, unknown> = true
    const parentSubscriptions: Exactly<SubscriptionServicesOf<typeof parent>, unknown> = true
    expect([commands, unknownCommands, subscriptions, declaredSubscriptions, none, parentCommands, parentSubscriptions])
      .toEqual([true, true, true, true, true, true, true])
  })

  test("the services are never named in program, where they would be ignored: they are inferred", () => {
    // @ts-expect-error: those of the commands are inferred from `runCommand` and the children.
    program<{ state: Ticks; message: Tick; command: "Save"; commandServices: "Named" }>()
    // @ts-expect-error: those of the subscriptions from `listen` and the children.
    program<{ state: Ticks; message: Tick; key: "ticks"; subscriptionServices: "Named" }>()
  })

  test("one branch of a runCommand, or one subscription of a map, that answers with no message of the parent's", () => {
    class Clock extends Context.Service<Clock, { readonly now: Effect.Effect<number> }>()("Clock") {}
    type Tock = Readonly<{ _tag: "Tock" }>
    const fromClock = Effect.map(Effect.service(Clock), (): Opt.Option<Tick> => Opt.some({ _tag: "Tick" }))
    const tock: Execution<Tock, never> = Effect.succeedNone
    const { make } = program<{ state: Ticks; command: "Read" | "Load"; message: Tick }>()
    make({
      init: { state: noTicks },
      update: (_: Tick) => (state) => ({ state }),
      // @ts-expect-error: `Tock` is no message of this parent's.
      runCommand: (command) => command === "Read" ? fromClock : tock,
      makeViewModel: () => null
    })
    program<{ state: Ticks; command: "Read" | "Load"; message: Tick; key: "ticks" | "tocks" }>().make({
      init: { state: noTicks },
      update: (_: Tick) => (state) => ({ state }),
      runCommand: () => fromClock,
      subscriptions: () => ["ticks" as const, "tocks" as const],
      listen: (key) =>
        // @ts-expect-error: `Tock` is no message of this parent's.
        key === "ticks" ? Channel.never as Subscription<Tick, Clock> : Channel.never as Subscription<Tock, never>,
      makeViewModel: () => null
    })
  })

  test("a view model that is named is checked, one that is not is inferred, and own messages are those named", () => {
    type Exactly<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
    type Reset = "Reset"
    const Named = program<{ state: Ticks; viewModel: number; message: Tick | Reset }>()
    const named = Named.make({
      init: { state: noTicks },
      update: (message) => ({ ticks }) => ({ state: { ticks: message === "Reset" ? 0 : ticks + 1 } }),
      makeViewModel: ({ ticks }) => ticks
    })
    const viewModel: Exactly<ViewModelOf<typeof named>, number> = true
    const messages: Exactly<MessageOf<typeof named>, Tick | Reset> = true
    Named.make({
      init: { state: noTicks },
      // @ts-expect-error: it takes `Reset` too.
      update: (_: Tick) => (state) => ({ state }),
      makeViewModel: ({ ticks }) => ticks
    })
    Named.make({
      init: { state: noTicks },
      update: () => (state) => ({ state }),
      // @ts-expect-error: its view model is a number.
      makeViewModel: ({ ticks }) => String(ticks)
    })
    program<{ state: Ticks; viewModel: never }>().make({
      init: { state: noTicks },
      // @ts-expect-error: a view model named `never` is named all the same, and no view model is one.
      makeViewModel: ({ ticks }) => ticks
    })
    const inferred = program<{ state: Ticks; message: Reset }>().make({
      init: { state: noTicks },
      update: () => (state) => ({ state }),
      makeViewModel: ({ ticks }) => ticks
    })
    const inferredViewModel: Exactly<ViewModelOf<typeof inferred>, number> = true
    const namedMessages: Exactly<MessageOf<typeof inferred>, Reset> = true
    // A parent's own messages are its own: its child's are added.
    const Parent = program<{ state: object; message: Reset }>()
    const parent = Parent.withChildren({ Clock: child(ticker) }).make({
      init: { state: {} },
      update: () => (state) => ({ state }),
      makeViewModel: (_, children) => children.Clock()
    })
    const parentViewModel: Exactly<ViewModelOf<typeof parent>, number> = true
    const parentMessages: Exactly<
      MessageOf<typeof parent>,
      Reset | Readonly<{ _tag: "Clock"; message: Tick; instance?: number }>
    > = true
    expect([viewModel, messages, inferredViewModel, namedMessages, parentViewModel, parentMessages]).toEqual([
      true,
      true,
      true,
      true,
      true,
      true
    ])
  })

  test("make gives a Program of the types it has, and each is read back exactly", () => {
    const counting = program<{ state: Ticks; message: Tick; command: "Save"; key: "ticks" }>().make({
      init: { state: noTicks },
      update: () => (state) => ({ state, commands: ["Save"] }),
      runCommand: () => Effect.succeedNone,
      subscriptions: () => ["ticks" as const],
      listen: () => ticks,
      makeViewModel: ({ ticks }) => ticks
    })
    expectTypeOf(counting).toEqualTypeOf<
      Program<{ state: Ticks; viewModel: number; message: Tick; command: "Save"; key: "ticks" }>
    >()
    const flagged = program<{ state: Ticks; flags: number }>().make({
      init: (ticks) => ({ state: { ticks } }),
      makeViewModel: () => null
    })
    expectTypeOf(flagged).toEqualTypeOf<Program<{ state: Ticks; viewModel: null; message: never; flags: number }>>()
    const { withChildren } = program<{ state: ListState; key: "own" }>()
    const parent = withChildren({
      Clock: child(ticker),
      Tickers: childById(ticker, { ids: (state) => state.ids })
    }).make({
      init: { state: { ids: [] } },
      subscriptions: () => ["own" as const],
      listen: () => Channel.never,
      makeViewModel: () => null
    })
    type ParentState = Kept<
      ListState,
      { readonly Clock: Opt.Option<Instance<Ticks>>; readonly Tickers: HashMap.HashMap<number, Instance<Ticks>> }
    >
    type ParentMessage =
      | Readonly<{ _tag: "Clock"; message: Tick; instance?: number }>
      | (Readonly<{ _tag: "Tickers"; message: Tick; instance?: number }> & Readonly<{ id: number }>)
    type ParentKey =
      | "own"
      | Readonly<{ _tag: "Clock"; instance: number; key: "ticks" }>
      | (Readonly<{ _tag: "Tickers"; instance: number; key: "ticks" }> & Readonly<{ id: number }>)
    expectTypeOf(parent).toEqualTypeOf<
      Program<{ state: ParentState; viewModel: null; message: ParentMessage; key: ParentKey }>
    >()
    expectTypeOf<StateOf<typeof counting>>().toEqualTypeOf<Ticks>()
    expectTypeOf<StateOf<typeof flagged>>().toEqualTypeOf<Ticks>()
    expectTypeOf<StateOf<typeof parent>>().toEqualTypeOf<ParentState>()
    expectTypeOf<MessageOf<typeof parent>>().toEqualTypeOf<ParentMessage>()
    expectTypeOf<KeyOf<typeof counting>>().toEqualTypeOf<"ticks">()
    expectTypeOf<KeyOf<typeof flagged>>().toBeNever()
    expectTypeOf<KeyOf<typeof plain>>().toBeNever()
    expectTypeOf<KeyOf<typeof parent>>().toEqualTypeOf<ParentKey>()
  })

  test("reject returned through a generic function, from an update written apart, is refused unless it is typed", () => {
    const { make } = program<{ state: Ticks; message: Tick }>()
    const fewer = (state: Ticks) => Opt.liftPredicate(state.ticks, (ticks) => ticks > 0)
    const apart = (_: Tick) => (state: Ticks) =>
      Opt.match(fewer(state), { onNone: () => reject, onSome: (ticks) => ({ state: { ticks: ticks - 1 } }) })
    const typed: Update<Ticks, Tick> = () => (state) =>
      Opt.match(fewer(state), { onNone: () => reject, onSome: (ticks) => ({ state: { ticks: ticks - 1 } }) })
    // @ts-expect-error: its `reject` is widened to `symbol`, which is no step.
    make({ init: { state: noTicks }, update: apart, makeViewModel: () => null })
    const counting = make({ init: { state: noTicks }, update: typed, makeViewModel: () => null })
    expect(counting.update({ _tag: "Tick" })(noTicks)).toBe(reject)
  })

  test("an update is there exactly when the program names messages of its own", () => {
    type Exactly<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
    program<{ state: Ticks }>().make({
      init: { state: noTicks },
      // @ts-expect-error: it names no messages, so it has none to update on.
      update: (_: Tick) => (state) => ({ state }),
      makeViewModel: () => null
    })
    // @ts-expect-error: it names messages, and nothing updates on them.
    program<{ state: Ticks; message: Tick }>().make({ init: { state: noTicks }, makeViewModel: () => null })
    // An update given by name, and a command that answers with fewer messages than it takes.
    const update: Update<Ticks, Tick | Reset, "Beep"> = (message) => ({ ticks }) =>
      message._tag === "Tick" ? { state: { ticks: ticks + 1 }, commands: ["Beep"] } : { state: noTicks }
    const answered = program<{ state: Ticks; message: Tick | Reset; command: "Beep" }>().make({
      init: { state: noTicks },
      update,
      runCommand: () => Effect.succeedSome<Tick>({ _tag: "Tick" }),
      makeViewModel: ({ ticks }) => ticks
    })
    const byName: Exactly<MessageOf<typeof answered>, Tick | Reset> = true
    expect(byName).toBe(true)
  })

  test("a program needs its init and its makeViewModel, however it is written", () => {
    const { make, withChildren } = program<{ state: Ticks }>()
    // @ts-expect-error: it has nothing to start from.
    expect(make({ makeViewModel: () => null })).toBeDefined()
    // @ts-expect-error: it has nothing to draw.
    expect(make({ init: { state: noTicks } })).toBeDefined()
    // @ts-expect-error: nor has a parent.
    expect(() => withChildren({ Ticker: child(ticker) }).make({ init: { state: noTicks } })).toBeDefined()
  })

  test("children by id list their ids: ids is required", () => {
    // @ts-expect-error: without it, no child would be there.
    expect(childById(counter, { listening: () => [1] })).toBeDefined()
    expect(childById(counter, { ids: (state: ListState) => state.ids })).toBeDefined()
  })

  test("a handler of onEvent answers with a step, and its type has no reject", () => {
    const { withChildren } = program<{ state: Ticks }>()
    withChildren({ Left: child(counter) }).make({
      init: { state: noTicks },
      onEvent: {
        // @ts-expect-error: a handler that does not apply answers `{ state }`.
        Left: () => () => reject
      },
      makeViewModel: () => null
    })
    withChildren({ Rows: childById(counter, { ids: (): ReadonlyArray<number> => [] }) }).make({
      init: { state: noTicks },
      onEvent: {
        // @ts-expect-error: for children by id too.
        Rows: () => () => reject
      },
      makeViewModel: () => null
    })
  })

  test("a program has subscriptions and listen exactly when it names keys of its own", () => {
    const update = () => (state: Ticks) => ({ state })
    program<{ state: Ticks; message: Tick }>().make({
      init: { state: noTicks },
      update,
      // @ts-expect-error: it names no keys, so it listens to nothing.
      subscriptions: () => ["ticks"],
      makeViewModel: () => null
    })
    program<{ state: Ticks; message: Tick }>().make({
      init: { state: noTicks },
      update,
      // @ts-expect-error: nor makes a subscription.
      listen: (): Subscription<Tick> => Channel.end({ _tag: "Tick" }),
      makeViewModel: () => null
    })
    // @ts-expect-error: it names keys, and nothing lists them.
    program<{ state: Ticks; message: Tick; key: "ticks" }>().make({
      init: { state: noTicks },
      update,
      listen: (): Subscription<Tick> => Channel.end({ _tag: "Tick" }),
      makeViewModel: () => null
    })
    // @ts-expect-error: nor makes their subscriptions.
    program<{ state: Ticks; message: Tick; key: "ticks" }>().make({
      init: { state: noTicks },
      update,
      subscriptions: () => ["ticks"],
      makeViewModel: () => null
    })
  })

  test("a parent's make takes exactly the pieces its types name, and its external never rejects", () => {
    const children = { Plain: child(plain) }
    const own = { init: { state: noTicks }, makeViewModel: () => null }
    program<{ state: Ticks }>().withChildren(children).make({
      ...own,
      // @ts-expect-error: it names no messages, so it has none to update on.
      update: (_: Tick) => (state) => ({ state })
    })
    // @ts-expect-error: it names messages, and nothing updates on them.
    program<{ state: Ticks; message: Tick }>().withChildren(children).make(own)
    program<{ state: Ticks }>().withChildren(children).make({
      ...own,
      // @ts-expect-error: it names no external messages, so it has no `external`.
      external: () => (state) => ({ state })
    })
    // @ts-expect-error: its parent may send it a `Reset`, which nothing answers.
    program<{ state: Ticks; external: Reset }>().withChildren(children).make(own)
    program<{ state: Ticks; external: Reset }>().withChildren(children).make({
      ...own,
      // @ts-expect-error: an external message applies in every state.
      external: () => () => reject
    })
    // @ts-expect-error: an output named is given.
    program<{ state: Ticks; output: number }>().withChildren(children).make(own)
    program<{ state: Ticks }>().withChildren(children).make({
      ...own,
      // @ts-expect-error: an output not named is not given.
      output: (state) => state.ticks
    })
    program<{ state: Ticks }>().withChildren(children).make({
      ...own,
      // @ts-expect-error: it names no commands, so it has none to run.
      runCommand: () => Effect.succeedNone
    })
    program<{ state: Ticks }>().withChildren(children).make({
      ...own,
      // @ts-expect-error: it names no keys, so it listens to nothing of its own.
      subscriptions: () => ["ticks"]
    })
    program<{ state: Ticks }>().withChildren(children).make({
      ...own,
      // @ts-expect-error: nor makes a subscription.
      listen: (): Subscription<Tick> => Channel.end({ _tag: "Tick" })
    })
    // @ts-expect-error: it names keys, and nothing lists them.
    program<{ state: Ticks; key: "ticks" }>().withChildren(children).make({
      ...own,
      listen: (): Subscription<never> => Channel.never
    })
    // @ts-expect-error: nor makes their subscriptions.
    program<{ state: Ticks; key: "ticks" }>().withChildren(children).make({
      ...own,
      subscriptions: () => ["ticks" as const]
    })
  })

  test("a child whose program is a type parameter does not compile, in child, childWhen, childById or withChildren", () => {
    const { withChildren } = program<{ state: Ticks }>()
    const wrapping = <P extends AnyProgram>(inner: P) => {
      // @ts-expect-error: the compiler cannot decide that the program is one.
      const Inner = child(inner)
      // @ts-expect-error: nor for a child that may not be there.
      const Maybe = childWhen(inner, { there: () => true })
      // @ts-expect-error: nor for children by id.
      const Rows = childById(inner, { ids: (): ReadonlyArray<number> => [] })
      return [Inner, Maybe, Rows]
    }
    // Children declared apart, whose types compile: only `make` refuses them.
    const parentOf = <P extends AnyProgram>(
      Inner: Child<Ticks, P, "always">,
      Maybe: Child<Ticks, P, "sometimes">,
      Rows: ChildById<Ticks, number, P>
    ) => [
      // @ts-expect-error: nor what the children need, such as an `onEvent` for their events.
      withChildren({ Inner, Rows }).make({ init: { state: noTicks }, makeViewModel: () => null }),
      // @ts-expect-error: for a child that may not be there too.
      withChildren({ Maybe }).make({ init: { state: noTicks }, makeViewModel: () => null })
    ]
    expect([wrapping, parentOf]).toHaveLength(2)
  })
})

describe("a child's subscriptions in a run", () => {
  // Its lifted keys are new objects for each new state of the child: only their values, compared with `Equal`, keep
  // its subscription running. The command of the third bump, started once its job has stopped and started what it
  // had to, is the witness that the jobs are done.
  test("a child whose state changes, under the same key, keeps its subscription running", async () => {
    let starts = 0
    const noted = Deferred.makeUnsafe<void>()
    type Bumps = Readonly<{ bumps: number }>
    const bumping: Program<
      { state: Bumps; viewModel: number; message: "Bump"; command: "Noted"; key: Readonly<{ name: string }> }
    > = {
      init: { state: { bumps: 0 } },
      update: () => ({ bumps }) => ({ state: { bumps: bumps + 1 }, commands: bumps + 1 === 3 ? ["Noted"] : [] }),
      runCommand: () => Effect.as(Deferred.succeed(noted, undefined), Opt.none()),
      subscriptions: () => [{ name: "ticks" }],
      listen: () => Channel.fromEffectDone(Effect.sync(() => void (starts += 1)).pipe(Effect.andThen(Effect.never))),
      makeViewModel: ({ bumps }) => bumps
    }
    const { withChildren } = program<{ state: object }>()
    const holder = withChildren({ Bumping: child(bumping) }).make({
      init: { state: {} },
      makeViewModel: (_, children) => children.Bumping()
    })
    const { app, run } = start(holder)
    const fiber = Effect.runFork(run)
    app.dispatch({ _tag: "Bumping", message: "Bump" })
    app.dispatch({ _tag: "Bumping", message: "Bump" })
    app.dispatch({ _tag: "Bumping", message: "Bump" })
    await Effect.runPromise(Effect.raceFirst(Fiber.join(fiber), Deferred.await(noted)))
    await Effect.runPromise(Fiber.interrupt(fiber))
    expect({ bumps: app.viewModel(), starts }).toEqual({ bumps: 3, starts: 1 })
  })

  // Each message carries its id made anew, a new array or object, and so does `listening` at each state: only `Equal`
  // finds the child, and its key, again.
  // The messages are sent once both rows listen, so that a key not found again would start a row's subscription over.
  // The command of each row's second bump is the witness, as above: the second that runs was started once the last
  // job was done.
  test("a child by id keeps its subscription running from one state to the next, its id a tuple or a struct made anew, in ids and in listening", async () => {
    let starts = 0
    let noted = 0
    const listening = Deferred.makeUnsafe<void>()
    const done = Deferred.makeUnsafe<void>()
    type Bumps = Readonly<{ bumps: number }>
    const bumping: Program<{ state: Bumps; viewModel: number; message: "Bump"; command: "Noted"; key: "ticks" }> = {
      init: { state: { bumps: 0 } },
      update: () => ({ bumps }) => ({ state: { bumps: bumps + 1 }, commands: bumps + 1 === 2 ? ["Noted"] : [] }),
      runCommand: () =>
        Effect.suspend(() => ++noted === 2 ? Deferred.succeed(done, undefined) : Effect.void).pipe(
          Effect.as(Opt.none())
        ),
      subscriptions: () => ["ticks" as const],
      listen: () =>
        Channel.fromEffectDone(
          Effect.suspend(() => ++starts === 2 ? Deferred.succeed(listening, undefined) : Effect.void).pipe(
            Effect.andThen(Effect.never)
          )
        ),
      makeViewModel: ({ bumps }) => bumps
    }
    type Pair = readonly [string, number]
    type Shelf = Readonly<{ shelf: string }>
    type Store = Readonly<{ pairs: ReadonlyArray<Pair>; shelves: ReadonlyArray<Shelf> }>
    const { withChildren } = program<{ state: Store }>()
    const store = withChildren({
      Pairs: childById(bumping, {
        ids: (state) => state.pairs,
        listening: (state) => state.pairs.map(([name, rank]) => [name, rank] as const)
      }),
      Shelves: childById(bumping, {
        ids: (state) => state.shelves,
        listening: (state) => state.shelves.map(({ shelf }) => ({ shelf }))
      })
    }).make({
      init: { state: { pairs: [["milk", 1]], shelves: [{ shelf: "top" }] } },
      makeViewModel: (_, children) => [children.Pairs(["milk", 1]), children.Shelves({ shelf: "top" })]
    })
    const { app, run } = start(store)
    const fiber = Effect.runFork(run)
    await Effect.runPromise(Effect.raceFirst(Fiber.join(fiber), Deferred.await(listening)))
    for (let bump = 0; bump < 2; bump++) {
      app.dispatch({ _tag: "Pairs", id: ["milk", 1], message: "Bump" })
      app.dispatch({ _tag: "Shelves", id: { shelf: "top" }, message: "Bump" })
    }
    await Effect.runPromise(Effect.raceFirst(Fiber.join(fiber), Deferred.await(done)))
    await Effect.runPromise(Fiber.interrupt(fiber))
    expect({ bumps: app.viewModel(), starts }).toEqual({ bumps: [2, 2], starts: 2 })
  })
})

describe("a chain of events and tells in one step", () => {
  // Each row that is already done passes the turn on, and its parent gives it to the next row, in the same step.
  type Turns = Readonly<{ ids: ReadonlyArray<number>; passed: number }>
  const done = program<{ state: "Done"; external: "TurnGiven"; event: "TurnPassed" }>().make({
    init: { state: "Done" },
    external: () => (state) => ({ state, events: ["TurnPassed"] }),
    makeViewModel: (state) => state
  })
  const turns = program<{ state: Turns; message: "Started"; flags: number }>().withChildren({
    Row: childById(done, { ids: (state) => state.ids })
  }).make({
    init: (count) => ({ state: { ids: Arr.makeBy(count, (id) => id), passed: 0 } }),
    update: () => (state) => ({ state, tell: [{ _tag: "Row", id: 0, message: "TurnGiven" }] }),
    onEvent: {
      Row: (id) => (state) => ({
        state: { ...state, passed: state.passed + 1 },
        tell: id + 1 < state.ids.length ? [{ _tag: "Row", id: id + 1, message: "TurnGiven" }] : []
      })
    },
    makeViewModel: (state) => state.passed
  })

  test("a turn passed from row to row reaches the last one, in one step", () => {
    const { state } = startOf(turns.init, 100)
    expect(accepted(turns.update("Started")(state)).state.own.passed).toBe(100)
  })
})

// A list starts from its `init`, the very same state at each start, so the lists of a parent share the keys of their
// rows until a message reaches one: what the parent wraps such a key in is one list's alone.
describe("the keys that a parent wraps, of children that start from the very same state", () => {
  type Id = Readonly<{ page: string }>
  type Turned = Readonly<{ _tag: "Turned"; to: ReadonlyArray<Id> }>

  const row = program<{ state: number; message: "Ticked"; key: "ticks" }>().make({
    init: { state: 0 },
    update: () => (ticks) => ({ state: ticks + 1 }),
    subscriptions: () => ["ticks"],
    listen: () => Channel.never,
    makeViewModel: (ticks) => ticks
  })
  const table = program<{ state: ReadonlyArray<number> }>().withChildren({
    Row: childById(row, { ids: (state) => state })
  }).make({ init: { state: [1, 2] }, makeViewModel: () => null })
  const Pages = program<{ state: ReadonlyArray<Id>; message: Turned }>()
  const pagesOf = (listening: (state: ReadonlyArray<Id>) => ReadonlyArray<Id>) =>
    Pages.withChildren({ Page: childById(table, { ids: (state) => state, listening }) }).make({
      init: { state: [] },
      update: ({ to }) => () => ({ state: to }),
      makeViewModel: () => null
    })
  type Pages = ReturnType<typeof pagesOf>
  const turned = (pages: Pages, state: StateOf<Pages>, ...ids: ReadonlyArray<string>) =>
    accepted(pages.update({ _tag: "Turned", to: ids.map((page) => ({ page })) })(state)).state
  /** The page, its instance and the row of each key. */
  const keysOf = (pages: Pages, state: StateOf<Pages>) =>
    pages.subscriptions(state).map(({ id, instance, key }) => [id.page, instance, key.id])

  test("are each under the id of its own list, in two runs of one program that open another page first", () => {
    const pages = pagesOf((state) => state)
    const a = turned(pages, pages.init.state, "a")
    const b = turned(pages, pages.init.state, "b")
    expect(keysOf(pages, a)).toEqual([["a", 1, 1], ["a", 1, 2]])
    expect(keysOf(pages, b)).toEqual([["b", 1, 1], ["b", 1, 2]])
  })

  test("are each under the instance of its own list, as a page is closed and opened again", () => {
    const pages = pagesOf((state) => state)
    const first = turned(pages, pages.init.state, "a")
    expect(keysOf(pages, first)).toEqual([["a", 1, 1], ["a", 1, 2]])
    const again = turned(pages, turned(pages, first), "a")
    expect(keysOf(pages, again)).toEqual([["a", 2, 1], ["a", 2, 2]])
  })

  test("are each under the name of its own list, in two states where another of two children is there", () => {
    type Side = "left" | "right"
    const sides = program<{ state: Side; message: Side; flags: Side }>().withChildren({
      Left: childWhen(table, { there: (state) => state === "left" }),
      Right: childWhen(table, { there: (state) => state === "right" })
    }).make({ init: (state) => ({ state }), update: (state) => () => ({ state }), makeViewModel: () => null })
    const namesIn = (side: Side) =>
      sides.subscriptions(startOf(sides.init, side).state).map(({ _tag, instance }) => [_tag, instance])
    expect(namesIn("left")).toEqual([["Left", 1], ["Left", 1]])
    expect(namesIn("right")).toEqual([["Right", 1], ["Right", 1]])
  })

  test("are the very same for the rows that a message leaves as they were, where listening makes each id anew", () => {
    const pages = pagesOf((state) => state.map(({ page }) => ({ page })))
    let state = turned(pages, pages.init.state, "a")
    for (let round = 0; round < 3; round++) {
      const before = new Set<unknown>(pages.subscriptions(state))
      const ticked = { _tag: "Page", id: { page: "a" }, message: { _tag: "Row", id: 1, message: "Ticked" } } as const
      state = accepted(pages.update(ticked)(state)).state
      expect(pages.subscriptions(state).filter((key) => !before.has(key))).toHaveLength(1)
    }
  })

  test("keep no id of a page that has gone, though the program, and so the keys of a first state, go on", async () => {
    // A program each: a key keeps at most the last id that it was wrapped under.
    const programs = Arr.makeBy(1_000, () => pagesOf((state) => state))
    const opened = () =>
      programs.map((pages) => {
        const id: Id = { page: "a" }
        const { state } = accepted(pages.update({ _tag: "Turned", to: [id] })(pages.init.state))
        expect(pages.subscriptions(state)).toHaveLength(2)
        expect(pages.subscriptions(turned(pages, state))).toHaveLength(0)
        return new WeakRef(id)
      })
    const ids = opened()
    const left = () => ids.filter((id) => id.deref() !== undefined).length
    // As for the view models that are let go with their state, above.
    for (let collection = 0; collection < 10 && left() > 10; collection++) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      collectGarbage()
    }
    expect(left()).toBeLessThanOrEqual(10)
    expect(programs.every((pages) => pages.init.state.starts === 0)).toBe(true)
  })
})

// What a message costs a parent, counted and never timed: what is made again for the children that it leaves the very
// same.
describe("what a message makes a parent do again for the children that it leaves as they were", () => {
  type Ids = Readonly<{ ids: ReadonlyArray<number> }>

  const idsTo = (rows: number): Ids => ({ ids: Array.from({ length: rows }, (_, id) => id) })

  /** A list of stopwatches that all run, each with a key, alone and as the one child of a page. */
  const watches = (rows: number) => {
    const stopwatch = program<{ state: Readonly<{ seconds: number }>; message: "Ticked"; key: "ticks" }>().make({
      init: { state: { seconds: 0 } },
      update: () => (state) => ({ state: { seconds: state.seconds + 1 } }),
      subscriptions: () => ["ticks"],
      listen: () => Channel.never,
      makeViewModel: (state) => state.seconds
    })
    const list = program<{ state: Ids }>().withChildren({
      Stopwatch: childById(stopwatch, { ids: (state) => state.ids })
    }).make({ init: { state: idsTo(rows) }, makeViewModel: (state) => state.ids.length })
    const page = program<{ state: object }>().withChildren({ List: child(list) }).make({
      init: { state: {} },
      makeViewModel: (_, children) => children.List()
    })
    return { list, page }
  }

  /** How many keys a program makes anew as one message changes one of its children. */
  const madeAnew = <State, Message>(
    composed: Readonly<{
      init: Readonly<{ state: State }>
      update: (message: Message) => (state: State) => Readonly<{ state: State }> | typeof reject
      subscriptions: (state: State) => ReadonlyArray<unknown>
    }>,
    message: Message
  ): number => {
    const before = new Set(composed.subscriptions(composed.init.state))
    const step = composed.update(message)(composed.init.state)
    if (step === reject) throw new Error("the message was rejected")
    return composed.subscriptions(step.state).filter((key) => !before.has(key)).length
  }

  test("a message of one row makes anew the key of that row alone, in a list that is the program", () => {
    const ticked = { _tag: "Stopwatch", id: 1, message: "Ticked" } as const
    expect([10, 100].map((rows) => madeAnew(watches(rows).list, ticked))).toEqual([1, 1])
  })

  test("a message of one row makes anew the key of that row alone, in a list that is the child of a page", () => {
    const ticked = { _tag: "List", message: { _tag: "Stopwatch", id: 1, message: "Ticked" } } as const
    expect([10, 100].map((rows) => madeAnew(watches(rows).page, ticked))).toEqual([1, 1])
  })

  test("a message of one child asks again for no output of the rows of its sibling, which is the very same", () => {
    const readsOf = (rows: number): number => {
      let reads = 0
      const row = program<{ state: Readonly<{ running: boolean }>; output: boolean }>().make({
        init: { state: { running: false } },
        output: (state) => {
          reads += 1
          return state.running
        },
        makeViewModel: () => null
      })
      const list = program<{ state: Ids; output: boolean }>().withChildren({
        Row: childById(row, { ids: (state) => state.ids })
      }).make({
        init: { state: idsTo(rows) },
        output: (state, children) => state.ids.some((id) => children.Row.output(id)),
        makeViewModel: () => null
      })
      const clock = program<{ state: Readonly<{ now: number }>; message: "Ticked" }>().make({
        init: { state: { now: 0 } },
        update: () => (state) => ({ state: { now: state.now + 1 } }),
        makeViewModel: (state) => state.now
      })
      const app = program<{ state: object }>().withChildren({ List: child(list), Clock: child(clock) }).make({
        init: { state: {} },
        makeViewModel: (_, children) => ({ busy: children.List.output(), now: children.Clock() })
      })
      const { app: running } = start(app)
      running.viewModel()
      reads = 0
      running.dispatch({ _tag: "Clock", message: "Ticked" })
      expect(running.viewModel()).toEqual({ busy: false, now: 1 })
      return reads
    }
    expect([10, 100].map(readsOf)).toEqual([0, 0])
  })

  test("an output that each level of a tree reads twice is not asked of the leaf twice as often at each level", () => {
    let reads = 0
    type Said = Readonly<{ busy: boolean; count: number }>
    const leaf = program<{ state: Said; output: Said }>().make({
      init: { state: { busy: false, count: 0 } },
      output: (state) => {
        reads += 1
        return state
      },
      makeViewModel: () => null
    })
    const one = program<{ state: object; output: Said }>().withChildren({ Part: child(leaf) }).make({
      init: { state: {} },
      output: (_, { Part }) => ({ busy: Part.output().busy, count: Part.output().count }),
      makeViewModel: () => null
    })
    const two = program<{ state: object; output: Said }>().withChildren({ Part: child(one) }).make({
      init: { state: {} },
      output: (_, { Part }) => ({ busy: Part.output().busy, count: Part.output().count }),
      makeViewModel: () => null
    })
    const three = program<{ state: object; output: Said }>().withChildren({ Part: child(two) }).make({
      init: { state: {} },
      output: (_, { Part }) => ({ busy: Part.output().busy, count: Part.output().count }),
      makeViewModel: () => null
    })
    const readsFor = (read: () => Said): number => {
      reads = 0
      expect(read()).toEqual({ busy: false, count: 0 })
      return reads
    }
    const levels = [
      readsFor(() => one.output(one.init.state)),
      readsFor(() => two.output(two.init.state)),
      readsFor(() => three.output(three.init.state))
    ]
    expect(levels[2]).toBeLessThanOrEqual(levels[0] ?? 0)
  })
})
