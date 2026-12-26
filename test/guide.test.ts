// What the guide says of a block of its code, checked on the module that holds it: each test names the page. No test
// of `bun run test` runs the `main.tsx` of an example.
import { describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Channel from "effect/Channel"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Logger from "effect/Logger"
import * as Opt from "effect/Option"
import * as Queue from "effect/Queue"
import * as Stream from "effect/Stream"
import { logCrash } from "../examples/crash.ts"
import {
  child,
  childById,
  type CommandOf,
  program,
  reject,
  start,
  type StateOf,
  type Step,
  type Subscription
} from "../src/index.ts"

// "Running": the run forked through the `logCrash` of the examples, and `stop`.
describe("a run that reports its own crash, stopped by plain code", () => {
  type Message = Readonly<{ _tag: "Broken" }>

  // A program that listens to a source for as long as it runs, whose `update` meets a bug at each message.
  const listening = (acquired: Deferred.Deferred<void>, release: Effect.Effect<void>) =>
    program<{ state: number; viewModel: number; message: Message; key: "source" }>().make({
      init: { state: 0 },
      update: () => () => {
        throw new Error("a bug of update")
      },
      subscriptions: () => ["source"],
      listen: (): Subscription<Message> =>
        Channel.unwrap(
          Effect.as(Effect.acquireRelease(Deferred.succeed(acquired, undefined), () => release), Channel.never)
        ),
      makeViewModel: (state) => state
    })

  /** The page's `fiber` and its `stop`, with the cause of each log in `logged`. */
  const forked = (run: Effect.Effect<never>) => {
    const logged: Array<Cause.Cause<unknown>> = []
    const logger = Logger.make(({ cause }) => void logged.push(cause))
    const fiber = Effect.runFork(Effect.provide(logCrash(run), Logger.layer([logger])))
    return { logged, fiber, stop: () => Effect.runPromise(Fiber.interrupt(fiber)) }
  }

  test("a run that is stopped, and meets no defect, reports nothing", async () => {
    const acquired = Deferred.makeUnsafe<void>()
    const { run } = start(listening(acquired, Effect.void))
    const { fiber, logged, stop } = forked(run)
    await Effect.runPromise(Deferred.await(acquired))
    await stop()
    const exit = await Effect.runPromise(Fiber.await(fiber))
    if (exit._tag !== "Failure") throw new Error("the run was not stopped")
    expect(Cause.hasInterruptsOnly(exit.cause)).toBe(true)
    expect(logged).toHaveLength(0)
  })

  test("a defect of a release, met as the run is stopped, is reported", async () => {
    const acquired = Deferred.makeUnsafe<void>()
    const { run } = start(listening(acquired, Effect.die(new Error("a bug of the release"))))
    const { fiber, logged, stop } = forked(run)
    await Effect.runPromise(Deferred.await(acquired))
    await stop()
    // The run did die of it: its cause holds the defect.
    const exit = await Effect.runPromise(Fiber.await(fiber))
    if (exit._tag !== "Failure" || !Cause.hasDies(exit.cause)) throw new Error("the release did not die")
    expect(logged.map((cause) => cause.reasons.filter(Cause.isDieReason))).toEqual([
      exit.cause.reasons.filter(Cause.isDieReason)
    ])
  })

  test("a defect that ended the run is reported, though the run is stopped while it releases", async () => {
    const acquired = Deferred.makeUnsafe<void>()
    const releasing = Deferred.makeUnsafe<void>()
    const released = Deferred.makeUnsafe<void>()
    const { app, run } = start(
      listening(acquired, Effect.andThen(Deferred.succeed(releasing, undefined), Deferred.await(released)))
    )
    const { fiber, logged, stop } = forked(run)
    await Effect.runPromise(Deferred.await(acquired))
    app.dispatch({ _tag: "Broken" })
    // The run has died, and waits for the release.
    await Effect.runPromise(Deferred.await(releasing))
    const stopped = stop()
    Effect.runSync(Deferred.succeed(released, undefined))
    await stopped
    const exit = await Effect.runPromise(Fiber.await(fiber))
    if (exit._tag !== "Failure" || !Cause.hasDies(exit.cause)) throw new Error("the program did not die")
    expect(logged.map((cause) => cause.reasons.filter(Cause.isDieReason))).toEqual([
      exit.cause.reasons.filter(Cause.isDieReason)
    ])
  })
})

// "Subscriptions", "Advice": the connection as a service, a subscription that listens to it, and a command that tells it
// the filter. The service waits for nothing as it takes one, and the server sends only what the filter in force lets by,
// with that filter.
describe("a feed whose filter is a command", () => {
  type Item = Readonly<{ name: string }>
  type Sent = Readonly<{ filter: string; item: Item }>

  class Feed extends Context.Service<Feed, {
    readonly items: Channel.Channel<Sent, never, never>
    readonly filter: (filter: string) => Effect.Effect<void>
  }>()("Feed") {}

  type Message = Data.TaggedEnum<{ FilterPicked: { filter: string }; Received: Sent }>
  const Message = Data.taggedEnum<Message>()

  type State = Readonly<{ filter: string; items: ReadonlyArray<Item> }>

  // The items shown are those of the filter picked, so another filter starts from none.
  const listing = program<{
    state: State
    viewModel: State
    message: Message
    command: Readonly<{ filter: string }>
    key: "feed"
    external: "Reconnected"
  }>().make({
    init: { state: { filter: "tea", items: [] } },
    update: (message) => (state) =>
      message._tag === "FilterPicked"
        ? { state: { filter: message.filter, items: [] }, commands: [{ filter: message.filter }] }
        : message.filter === state.filter
        ? { state: { ...state, items: [...state.items, message.item] } }
        : reject,
    // A connection is told no filter as it opens: a parent says when it has opened another.
    external: () => (state) => ({ state, commands: [{ filter: state.filter }] }),
    subscriptions: () => ["feed"],
    listen: () =>
      Channel.unwrap(
        Effect.map(Effect.service(Feed), (feed) =>
          Channel.map(feed.items, ({ filter, item }) => Message.Received({ filter, item })))
      ),
    runCommand: (command) =>
      Effect.flatMap(Effect.service(Feed), (feed) => feed.filter(command.filter)).pipe(Effect.as(Opt.none())),
    makeViewModel: (state) => state
  })

  test("an item sent under the filter before is not shown under the one picked since", async () => {
    let inForce = "tea"
    let push: ((sent: Sent) => void) | undefined
    const listened = Deferred.makeUnsafe<void>()
    const picked = Deferred.makeUnsafe<void>()
    const server = (filter: string) => {
      if (filter === inForce) push?.({ filter, item: { name: `some ${filter}` } })
    }
    const feed = Feed.of({
      items: Stream.callback<Sent>((queue) =>
        Effect.sync(() => {
          push = (sent) => void Queue.offerUnsafe(queue, sent)
          Deferred.doneUnsafe(listened, Effect.void)
        })
      ).pipe(Stream.toChannel, Channel.flattenArray, Channel.concatWith(() => Channel.never)),
      filter: (filter) =>
        Effect.sync(() => {
          inForce = filter
          Deferred.doneUnsafe(picked, Effect.void)
        })
    })
    const { app, run } = start(listing)
    const fiber = Effect.runFork(Effect.provideService(run, Feed, feed))
    await Effect.runPromise(Deferred.await(listened))
    // An item comes, and the user picks another filter before the run hears it.
    server("tea")
    app.dispatch(Message.FilterPicked({ filter: "coffee" }))
    await Effect.runPromise(Deferred.await(picked))
    const received = new Promise<void>((resolve) =>
      app.subscribe(() => {
        if (app.viewModel().items.some(({ name }) => name === "some coffee")) resolve()
      })
    )
    server("coffee")
    await received
    const { items } = app.viewModel()
    await Effect.runPromise(Fiber.interrupt(fiber))
    expect(items).toEqual([{ name: "some coffee" }])
  })

  // "Running", "Rules": the step of `onDied` says what held in the run that died. The connection is a layer around the
  // run, so the next run opens another, and the command that told the last one its filter had an answer.
  describe("started again after a crash", () => {
    /** A connection that opens on tea, and sends an item of the filter in force, again and again. */
    const connection = () => {
      let inForce = "tea"
      return Feed.of({
        items: Channel.forever(
          Channel.fromEffect(Effect.sync(() => ({ filter: inForce, item: { name: `some ${inForce}` } }))).pipe(
            Channel.concatWith(() => Channel.fromEffectDrain(Effect.sleep("1 millis")))
          )
        ),
        filter: (filter) => Effect.sync(() => void (inForce = filter))
      })
    }

    /** Plays the first run until an item of coffee comes, and dies. Then gives how many come in the second. */
    const itemsOf = async <Own>(
      run: (first: Own | undefined) => Readonly<{
        run: Effect.Effect<never, unknown, Feed>
        items: () => ReadonlyArray<Item>
        subscribe: (listener: () => void) => () => void
        pick: () => void
        die: () => void
        left: () => Own | undefined
      }>
    ) => {
      const first = run(undefined)
      const dying = Effect.runFork(Effect.provideService(first.run, Feed, connection()))
      const comes = (one: typeof first, past: number) =>
        new Promise<boolean>((resolve) => {
          one.subscribe(() => one.items().length > past && resolve(true))
          // Reached by a test that fails alone.
          setTimeout(() => resolve(false), 1000)
        })
      const received = comes(first, 0)
      first.pick()
      expect(await received).toBe(true)
      first.die()
      await Effect.runPromise(Fiber.await(dying))
      const left = first.left()
      if (left === undefined) throw new Error("onDied heard nothing")
      const second = run(left)
      const had = second.items()
      expect(had).toContainEqual({ name: "some coffee" })
      const goesOn = comes(second, had.length)
      const fiber = Effect.runFork(Effect.provideService(second.run, Feed, connection()))
      const isReceived = await goesOn
      await Effect.runPromise(Fiber.interrupt(fiber))
      return isReceived
    }

    test("the step tells the new connection the filter that the state holds", async () => {
      type First = Step<StateOf<typeof listing>, CommandOf<typeof listing>>
      expect(
        await itemsOf<First>((step) => {
          let left: First | undefined
          const again = ({ commands = [], state }: First): First => ({
            state,
            commands: [...commands, { filter: state.filter }]
          })
          const { app, run } = start({ ...listing, init: step === undefined ? listing.init : again(step) }, {
            onDied: (step) => {
              left = step
            }
          })
          return {
            run,
            items: () => app.viewModel().items,
            subscribe: app.subscribe,
            pick: () => app.dispatch(Message.FilterPicked({ filter: "coffee" })),
            die: () => app.die(new Error("a bug of the view")),
            left: () => left
          }
        })
      ).toBe(true)
    })

    test("a parent is told once it has started, and tells the child whose state says it", async () => {
      const page = program<{ state: "Page"; external: "Reconnected" }>().withChildren({ Feed: child(listing) }).make({
        init: { state: "Page" },
        external: () => (state) => ({ state, tell: [{ _tag: "Feed", message: "Reconnected" }] }),
        makeViewModel: (_, children) => children.Feed()
      })
      type First = Step<StateOf<typeof page>, CommandOf<typeof page>>
      expect(
        await itemsOf<First>((step) => {
          let left: First | undefined
          const { app, run, tell } = start({ ...page, init: step ?? page.init }, {
            onDied: (step) => {
              left = step
            }
          })
          if (step !== undefined) tell("Reconnected")
          return {
            run,
            items: () => app.viewModel().items,
            subscribe: app.subscribe,
            pick: () => app.dispatch({ _tag: "Feed", message: Message.FilterPicked({ filter: "coffee" }) }),
            die: () => app.die(new Error("a bug of the view")),
            left: () => left
          }
        })
      ).toBe(true)
    })
  })
})

// "Running", "Rules": the page's `Saved` and `init`, of a state that went to disk while a save was under way.
describe("a program started again from what it saved", () => {
  type Saved = Readonly<{ name: string; isSaving: boolean }>

  type Command = Data.TaggedEnum<{ Save: { name: string } }>
  const Command = Data.taggedEnum<Command>()

  const init = (saved: Saved) => ({
    state: saved,
    // The answer to the last run's command never comes here, so the save is asked again
    commands: saved.isSaving ? [Command.Save({ name: saved.name })] : []
  })

  /** The page's `draft`, with a parent that keeps drafts by id, and the names that the runs were asked to save. */
  const programs = () => {
    const asked: Array<string> = []
    const draft = program<{
      flags: Saved
      state: Saved
      message: "SaveEnded"
      command: Command
      output: Saved
    }>().make({
      init,
      update: () => (state) => state.isSaving ? { state: { ...state, isSaving: false } } : reject,
      runCommand: ({ name }) => Effect.sync(() => (asked.push(name), Opt.some("SaveEnded" as const))),
      makeViewModel: (state) => state,
      output: (state) => state
    })
    const drafts = program<{ flags: ReadonlyArray<Saved>; state: ReadonlyArray<Saved> }>().withChildren({
      Draft: childById(draft, { flags: (state) => state.map((saved, id) => [id, saved] as const) })
    }).make({
      init: (saved) => ({ state: saved }),
      makeViewModel: (state, children) => state.map((_, id) => children.Draft.output(id))
    })
    return { asked, draft, drafts }
  }

  /** What JSON gives back of a value. */
  const stored = <A>(value: A): A => JSON.parse(JSON.stringify(value))

  test("the save under way is asked again, and answered", async () => {
    const { asked, draft } = programs()
    // The first run is left before it runs its command.
    const left = start(draft, { flags: { name: "Ada", isSaving: true } })
    const { app, run } = start(draft, { flags: stored(left.app.viewModel()) })
    const answered = new Promise<void>((resolve) => app.subscribe(resolve))
    const fiber = Effect.runFork(run)
    await answered
    await Effect.runPromise(Fiber.interrupt(fiber))
    expect(asked).toEqual(["Ada"])
    expect(app.viewModel()).toEqual({ name: "Ada", isSaving: false })
  })

  test("a parent gives each child its part, and the child asks again", () => {
    const { drafts } = programs()
    const { state } = drafts.init([{ name: "Ada", isSaving: true }, { name: "Alan", isSaving: true }])
    const step = drafts.update({ _tag: "Draft", id: 0, message: "SaveEnded" })(state)
    if (step === reject) throw new Error("the end of the save was rejected")
    const saved = stored(drafts.makeViewModel(step.state))
    const again = drafts.init(saved)
    expect(drafts.makeViewModel(again.state)).toEqual([{ name: "Ada", isSaving: false }, {
      name: "Alan",
      isSaving: true
    }])
    expect(again.commands).toEqual([
      { _tag: "Draft", id: 1, instance: 2, command: Command.Save({ name: "Alan" }) }
    ])
  })

  test("the whole state of a parent does not come back from JSON", () => {
    const { drafts } = programs()
    const { state } = drafts.init([{ name: "Ada", isSaving: false }])
    expect(() => drafts.makeViewModel(stored(state))).toThrow()
  })
})
