import { describe, expect, test } from "bun:test"
import * as Channel from "effect/Channel"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import type * as Schema from "effect/Schema"
import * as fc from "fast-check"
import { child, childById, childWhen, program } from "../compose.ts"
import { defect } from "../defect.ts"
import type { AnyProgram, MessageOf } from "../program.ts"
import { start } from "../run.ts"
import { reject } from "../update.ts"
import { sessionCodec } from "./codec.ts"
import {
  type Act,
  buggyNote,
  buggyOffice,
  buggyPolled,
  buggyWatches,
  feedActs,
  feedAnswers,
  feedSchemas,
  feedWith,
  limits,
  note,
  noteActs,
  noteSchemas,
  office,
  officeActs,
  officeFlags,
  officeSchemas,
  polled,
  polledActs,
  polledSchemas,
  recordRun,
  throughJson,
  watches,
  watchesActs,
  watchesSchemas,
  watchWith
} from "./programs.test_helper.ts"
import { record } from "./record.ts"
import { replay } from "./replay.ts"
import type { Session } from "./session.ts"
import { shrink } from "./shrink.ts"

const said = (thrown: Opt.Option<unknown>) => (Opt.getOrThrow(thrown) as Error).message

/** The messages of the part that shrinking gives, which plays as it is written and dies of `died`. */
const shrunk = <P extends AnyProgram>(program: P, session: Session<NoInfer<P>>, died: string) => {
  const small = Opt.getOrThrow(shrink(program, session))
  const played = replay(program, small)
  expect([played.alike, said(played.died)]).toEqual([true, died])
  return small.steps.map(({ message }) => message)
}

/** The session of a run that is sent each message in one call, and that ends as it dies. */
const sent = async <P extends AnyProgram>(given: P, messages: ReadonlyArray<unknown>): Promise<Session<P>> =>
  (await recordRun(given, messages.map((send) => ({ send })))).session

const clicked = <const Message>(message: Message) =>
  ({ message, origin: { _tag: "Dispatch" }, outcome: "Applied" }) as const

/** The session without a step, which the later answers no longer count. */
const without = (session: Session<AnyProgram>, left: number) => ({
  ...session,
  steps: session.steps.filter((_, index) => index !== left).map((step) => {
    const { origin } = step
    if (origin._tag !== "Command" || origin.step <= left) return step
    return { ...step, origin: { ...origin, step: origin.step === left + 1 ? Infinity : origin.step - 1 } }
  })
})

describe("a random run that dies is shrunk to a part that plays as it is written and dies of the same defect", () => {
  // The parts of a run that is held whole, and of one past its limit, with what a cut one awaits of before.
  const seen = { whole: 0, cut: 0, awaited: 0 }
  const wholeOrCut = fc.oneof(fc.constant(10_000), limits)
  const shrinks = async <P extends AnyProgram, Message>(
    { bug, codec, mended }: Readonly<{ bug: P; mended: P; codec: Schema.Codec<Session<P>, Schema.Json> }>,
    acts: ReadonlyArray<Act<Message>>,
    options: Readonly<{ limit: number; flags?: unknown }>
  ) => {
    const session = throughJson(codec, (await recordRun(bug, acts, options)).session)
    const { died } = replay(bug, session)
    if (Opt.isNone(died)) {
      expect(shrink(bug, session)).toEqual(Opt.none())
      return
    }
    const small = throughJson(codec, Opt.getOrThrow(shrink(bug, session)))
    const played = replay(bug, small)
    expect([played.alike, said(played.died)]).toEqual([true, said(died)])
    expect(small.steps.at(-1)?.outcome).toBe("Died")
    expect(small.steps.length).toBeLessThanOrEqual(session.steps.length)
    expect({ ...small, steps: [] }).toEqual({ ...session, steps: [] } as never)
    // No step can go alone, where an answer that loses its command is given no equal one: `shrink` may leave a step that
    // could go if it were. A replay takes the answer to a save for that of any other, so what was typed is not asked.
    for (const [index, { message }] of small.steps.entries()) {
      if ((message as { _tag?: unknown })._tag === "Typed") continue
      const { died: other } = replay(bug, without(small as never, index) as never)
      expect(Opt.isSome(other) && said(other) === said(died)).toBe(false)
    }
    if (session._tag === "FromState") {
      seen.cut++
      if (session.steps.some(({ origin }) => origin._tag === "Command" && origin.step === 0)) seen.awaited++
      return
    }
    seen.whole++
    // Where the session begins at a state, the cause may be of before it.
    for (const one of [session, small]) expect(replay(mended, one).died).toEqual(Opt.none())
  }
  const all = (property: Parameters<typeof fc.assert>[0], awaits: boolean) => async () => {
    Object.assign(seen, { whole: 0, cut: 0, awaited: 0 })
    await fc.assert(property, { numRuns: 200 })
    expect(Math.min(seen.whole, seen.cut)).toBeGreaterThan(10)
    if (awaits) expect(seen.awaited).toBeGreaterThan(5)
  }

  test(
    "a program with commands, some of them under way as the session is cut",
    all(
      fc.property(noteActs, wholeOrCut, fc.string({ maxLength: 4 }), (acts, limit, flags) =>
        shrinks(
          { bug: buggyNote, mended: note, codec: sessionCodec(note, noteSchemas) },
          acts,
          { limit, flags }
        )),
      true
    ),
    Infinity
  )

  test(
    "a parent of children by id, and their subscriptions",
    all(
      fc.property(watchesActs, wholeOrCut, (acts, limit) =>
        shrinks(
          { bug: buggyWatches, mended: watches, codec: sessionCodec(watches, watchesSchemas) },
          acts,
          { limit }
        )),
      false
    ),
    Infinity
  )

  test(
    "a parent that reads a value, which it hands down two levels",
    all(
      fc.property(officeActs, wholeOrCut, (acts, limit) =>
        shrinks(
          { bug: buggyOffice, mended: office, codec: sessionCodec(office, officeSchemas) },
          acts,
          { limit, flags: officeFlags }
        )),
      false
    ),
    Infinity
  )

  test(
    "equal commands that wait at once, whose answers differ",
    all(
      fc.property(feedActs, feedAnswers, wholeOrCut, (acts, answers, limit) => {
        const bug = feedWith(true, answers)
        return shrinks({ bug, mended: feedWith(false, answers), codec: sessionCodec(bug, feedSchemas) }, acts, {
          limit
        })
      }),
      true
    ),
    Infinity
  )

  test(
    "messages that are strings, which a button, a subscription and a command all send",
    all(
      fc.property(polledActs, wholeOrCut, (acts, limit) =>
        shrinks(
          { bug: buggyPolled, mended: polled, codec: sessionCodec(polled, polledSchemas) },
          acts,
          { limit }
        )),
      true
    ),
    Infinity
  )
})

describe("the instances of the children have the numbers of the part", () => {
  // Rows whose ids come from outside, as from a server, and a page alone that starts again by its key.
  type Own = Readonly<{ ids: ReadonlyArray<string>; page: Opt.Option<string> }>
  type Message = Readonly<{ _tag: "Added" | "Opened"; id: string }> | Readonly<{ _tag: "Closed" }>
  const stopwatch = watchWith(true)
  const board = program<{ state: Own; message: Message }>().withChildren({
    Row: childById(stopwatch, { ids: (state: Own) => state.ids }),
    Page: childWhen(stopwatch, { there: (state: Own) => Opt.isSome(state.page), key: (state: Own) => state.page })
  }).make({
    init: { state: { ids: [], page: Opt.none() } },
    update: (message) => (state) => {
      switch (message._tag) {
        case "Added":
          return { state: { ...state, ids: [...state.ids, message.id] } }
        case "Opened":
          return { state: { ...state, page: Opt.some(message.id) } }
        case "Closed":
          return { state: { ...state, page: Opt.none() } }
      }
    },
    onEvent: {
      Row: (id) => (state) => ({ state: { ...state, ids: state.ids.filter((other) => other !== id) } }),
      Page: () => (state) => ({ state: { ...state, page: Opt.none() } })
    },
    makeViewModel: (state) => state
  })
  const second = ["half a second", "half a second"] as const
  const send = (send: MessageOf<typeof board>): Act<MessageOf<typeof board>> => ({ send })
  const died = "a tick of a stopwatch that is stopped"

  test("rows, each by its id, whose view names their instances or not", async () => {
    const row = (id: string, _tag: "Toggled" | "RemoveClicked", instance?: number) =>
      send({ _tag: "Row", id, ...(instance === undefined ? {} : { instance }), message: { _tag } })
    const added = (id: string) => send({ _tag: "Added", id })
    const { session } = await recordRun(board, [
      added("a"),
      added("b"),
      added("c"),
      row("a", "Toggled"),
      ...second,
      row("a", "RemoveClicked"),
      added("d"),
      row("b", "Toggled"),
      ...second,
      added("e"),
      row("e", "Toggled", 5),
      ...second,
      row("e", "Toggled"),
      ...second
    ])
    const tick = { _tag: "Row", id: "e", instance: 1, message: { _tag: "Ticked" } }
    const toggle = { _tag: "Row", id: "e", message: { _tag: "Toggled" } }
    expect(shrunk(board, session, died)).toEqual(
      [{ _tag: "Added", id: "e" }, { ...toggle, instance: 1 }, tick, toggle, tick] as never
    )
  })

  test("a page that starts again, whose view names its instance or not", async () => {
    for (const names of [false, true]) {
      const toggle = (instance: number) =>
        send({ _tag: "Page", ...(names ? { instance } : {}), message: { _tag: "Toggled" } })
      const opened = (id: string) => send({ _tag: "Opened", id })
      const { session } = await recordRun(board, [
        opened("1"),
        toggle(1),
        ...second,
        send({ _tag: "Closed" }),
        opened("2"),
        opened("3"),
        toggle(3),
        ...second,
        send({ _tag: "Closed" }),
        opened("4"),
        toggle(4),
        ...second,
        toggle(4),
        ...second
      ])
      const clicked = { _tag: "Page", ...(names ? { instance: 1 } : {}), message: { _tag: "Toggled" } }
      const tick = { _tag: "Page", instance: 1, message: { _tag: "Ticked" } }
      const [first, ...others] = shrunk(board, session, died)
      expect(first?._tag).toBe("Opened")
      expect(others).toEqual([clicked, tick, clicked, tick] as never)
    }
  })

  test("a page of a child, whose view names its instance at that level alone", async () => {
    const site = program<{ state: object }>().withChildren({ Board: child(board) }).make({
      init: { state: {} },
      makeViewModel: (_, children) => children.Board()
    })
    const inBoard = (message: MessageOf<typeof board>) => ({ send: { _tag: "Board" as const, message } })
    const toggle = inBoard({ _tag: "Page", instance: 2, message: { _tag: "Toggled" } })
    const opened = (id: string) => inBoard({ _tag: "Opened", id })
    const { session } = await recordRun(site, [opened("1"), opened("2"), toggle, ...second, toggle, ...second])
    const messages = shrunk(site, session, died)
    const clicked = inBoard({ _tag: "Page", instance: 1, message: { _tag: "Toggled" } }).send
    expect([messages.length, messages[1], messages[3]]).toEqual([5, clicked, clicked])
  })

  test("a page of a program that reads, which another value started again", async () => {
    const told = (who: number, canEdit: boolean) => ({
      tell: { _tag: "InputChanged" as const, input: { who, canEdit } }
    })
    const front = (instance: number, message: object) => ({
      _tag: "Floor" as const,
      message: { _tag: "Front", instance, message }
    })
    const { session } = await recordRun(buggyOffice, [
      told(2, true),
      told(1, true),
      { send: front(6, { _tag: "OpenClicked" }) },
      ...second,
      told(1, false),
      ...second
    ], { flags: officeFlags })
    const tick = { ...front(1, { _tag: "Ticked" }), instance: 1 }
    expect(shrunk(buggyOffice, session, "a second of a desk that nobody may edit")).toEqual(
      [front(1, { _tag: "OpenClicked" }), tick, told(1, false).tell, tick] as never
    )
  })

  test("a click on an instance that had gone, which the run ignored, is not in the part", async () => {
    const doc = program<{ state: boolean; message: "Deleted" | "Renamed" }>().make({
      init: { state: false },
      update: (message) => (deleted) =>
        deleted ? reject : message === "Deleted" ? { state: true } : defect("renamed is broken"),
      makeViewModel: (deleted) => deleted
    })
    type Own = Readonly<{ page: number }>
    const docs = program<{ state: Own; message: Readonly<{ _tag: "Opened"; page: number }> }>().withChildren({
      Doc: child(doc, { key: (state: Own) => state.page })
    }).make({
      init: { state: { page: 1 } },
      update: ({ page }) => () => ({ state: { page } }),
      makeViewModel: (_, children) => children.Doc()
    })
    const session = await sent(docs, [
      { _tag: "Opened", page: 2 },
      { _tag: "Doc", instance: 1, message: "Deleted" },
      { _tag: "Doc", instance: 2, message: "Renamed" }
    ])
    expect(session.steps.map(({ outcome }) => outcome)).toEqual(["Applied", "Ignored", "Died"])
    expect(shrunk(docs, session, "renamed is broken")).toEqual([{ _tag: "Doc", instance: 1, message: "Renamed" }])
  })

  test("two instances that wait for the same command: an answer goes to its own", async () => {
    let calls = 0
    const page = program<{ state: boolean; message: "Asked" | "Loaded"; command: Readonly<{ _tag: "Load" }> }>().make({
      init: { state: false, commands: [{ _tag: "Load" }] },
      update: (message) => (asked) =>
        message === "Asked" ? { state: true } : asked ? defect("loaded once asked") : { state: asked },
      // The first one never answers.
      runCommand: () =>
        Effect.suspend(() => ++calls === 1 ? Effect.never : Effect.as(Effect.sleep(500), Opt.some("Loaded" as const))),
      makeViewModel: (asked) => asked
    })
    type Own = Readonly<{ page: number }>
    const shell = program<{ state: Own; message: Readonly<{ _tag: "Opened"; page: number }> }>().withChildren({
      Page: child(page, { key: (state: Own) => state.page })
    }).make({
      init: { state: { page: 1 } },
      update: (message) => () => ({ state: { page: message.page } }),
      makeViewModel: (_, children) => children.Page()
    })
    const acts: ReadonlyArray<Act<MessageOf<typeof shell>>> = [
      { send: { _tag: "Opened", page: 2 } },
      { send: { _tag: "Page", message: "Asked" } },
      "half a second"
    ]
    const { session } = await recordRun(shell, acts)
    expect(session.steps.length).toBe(3)
    expect(shrunk(shell, session, "loaded once asked")).toEqual([
      { _tag: "Page", message: "Asked" },
      { _tag: "Page", instance: 1, message: "Loaded" }
    ])
  })
})

describe("an answer in a part", () => {
  test("is of the instance that is there, where the step of its own command goes", () => {
    // The page starts again with each number, and loads as it starts and at each retry: the second dies of the answer.
    const page = program<
      { state: number; message: "Retried" | "Loaded"; command: Readonly<{ _tag: "Load" }>; flags: number }
    >().make({
      init: (number) => ({ state: number, commands: [{ _tag: "Load" }] }),
      update: (message) => (number) =>
        message === "Retried"
          ? { state: number, commands: [{ _tag: "Load" }] }
          : number === 2
          ? defect("loaded is broken")
          : { state: number },
      runCommand: () => Effect.succeedNone,
      makeViewModel: (number) => number
    })
    type Own = Readonly<{ page: number }>
    const shell = program<{ state: Own; message: Readonly<{ _tag: "Opened"; page: number }> }>().withChildren({
      Page: child(page, { flags: (state: Own) => state.page, key: (state) => state.page })
    }).make({
      init: { state: { page: 1 } },
      update: (message) => () => ({ state: { page: message.page } }),
      makeViewModel: (_, children) => children.Page()
    })
    const opened = clicked({ _tag: "Opened", page: 2 })
    const answer = (step: number) => ({
      message: { _tag: "Page", instance: 2, message: "Loaded" },
      origin: { _tag: "Command", step, at: 0, tags: "Page › Load" },
      outcome: "Died"
    } as const)
    const steps = [opened, clicked({ _tag: "Page", message: "Retried" }), answer(2)] as const
    expect(Opt.getOrThrow(shrink(shell, { _tag: "FromStart", steps })).steps).toEqual([opened, answer(1)])
  })

  // A click loads once the door is open, and a refresh always does. It dies of the last of `most` loads.
  const loader = (most: number) =>
    program<{
      state: Readonly<{ open: boolean; loads: number }>
      message: "Opened" | "Clicked" | "Refreshed" | "Loaded"
      command: "Load"
    }>().make({
      init: { state: { open: false, loads: 0 } },
      update: (message) => (state) => {
        switch (message) {
          case "Opened":
            return { state: { ...state, open: true } }
          case "Clicked":
            return state.open ? { state, commands: ["Load"] } : reject
          case "Refreshed":
            return { state, commands: ["Load"] }
          case "Loaded":
            return state.loads + 1 === most ? defect("loaded") : { state: { ...state, loads: state.loads + 1 } }
        }
      },
      runCommand: () => Effect.succeedNone,
      makeViewModel: (state) => state
    })
  const loaded = (step: number) =>
    ({ message: "Loaded", origin: { _tag: "Command", step, at: 0, tags: "Load" }, outcome: "Applied" }) as const

  test("is of an equal command, where its own step goes", () => {
    const steps = [clicked("Opened"), clicked("Clicked"), clicked("Refreshed"), loaded(2)] as const
    expect(shrunk(loader(1), { _tag: "FromStart", steps }, "loaded")).toEqual(["Refreshed", "Loaded"])
  })

  test("names the step of the part that decided its command, where a step before it did nothing", () => {
    const ignored = { ...clicked("Clicked"), outcome: "Ignored" } as const
    const small = shrink(loader(1), { _tag: "FromStart", steps: [ignored, clicked("Refreshed"), loaded(2)] })
    expect(Opt.getOrThrow(small).steps).toEqual([clicked("Refreshed"), { ...loaded(1), outcome: "Died" }])
  })

  test("is of the very command that it was of, where its step stays, and not of an equal one", () => {
    const refreshed = clicked("Refreshed")
    const { steps } = Opt.getOrThrow(
      shrink(loader(2), { _tag: "FromStart", steps: [clicked("Opened"), refreshed, refreshed, loaded(2), loaded(3)] })
    )
    expect(steps).toEqual([refreshed, refreshed, loaded(1), { ...loaded(2), outcome: "Died" }])
  })

  test("is the only one of its command", () => {
    const steps = [clicked("Refreshed"), clicked("Refreshed"), clicked("Opened"), loaded(1), loaded(2)] as const
    expect(shrunk(loader(2), { _tag: "FromStart", steps }, "loaded")).toEqual([
      "Refreshed",
      "Refreshed",
      "Loaded",
      "Loaded"
    ])
  })

  test("is never of a command of other data", async () => {
    const save = { send: { _tag: "SaveClicked" as const } }
    const acts = [{ send: { _tag: "Typed" as const, text: "ab" } }, save, save, save, "half a second", "half a second"]
    const { session } = await recordRun(buggyNote, acts as ReadonlyArray<Act<typeof save.send>>, { flags: "long text" })
    expect(shrunk(buggyNote, session, "three saves under way").map(({ _tag }) => _tag)).toEqual(
      ["Typed", "SaveClicked", "SaveClicked", "SaveClicked", "Saved"]
    )
  })
})

// A click on Refresh loads the feed, and a second click loads it again: two commands that hold the same. The first load
// ends well and the second fails, and the feed dies of a failure with no other load under way.
test("a click goes though the answer to its command stays, where that command equals the one of a later answer", async () => {
  const feed = feedWith(true, [{ after: 100, fails: false }, { after: 200, fails: true }])
  const refresh = { send: { _tag: "RefreshClicked" as const } }
  const { session } = await recordRun(feed, [refresh, refresh, "half a second"])
  expect(session.steps.map(({ message }) => message._tag)).toEqual([
    "RefreshClicked",
    "RefreshClicked",
    "Loaded",
    "Failed"
  ])
  // Without the first click alone, the replay dies of the same defect: nobody sends the first answer, which does nothing.
  const rest = replay(feed, without(session as never, 0) as never)
  expect([rest.outcomes, said(rest.died)]).toEqual([["Applied", "Impossible", "Died"], "the last load failed"])
  expect(shrunk(feed, session, "the last load failed")).toEqual([{ _tag: "RefreshClicked" }, { _tag: "Failed" }])
})

test("the message of a subscription of a part is never of a key of other data", () => {
  type Key = Readonly<{ _tag: "Tick"; every: number }>
  const clock = program<{ state: number; message: "Faster" | "Ticked"; key: Key }>().make({
    init: { state: 2 },
    update: (message) => (every) => message === "Faster" ? { state: every - 1 } : defect("ticked is broken"),
    subscriptions: (every) => [{ _tag: "Tick", every }],
    listen: () => Channel.never,
    makeViewModel: (every) => every
  })
  const ticked = { message: "Ticked", origin: { _tag: "Subscription", at: 0, tags: "Tick" }, outcome: "Died" } as const
  const session: Session<typeof clock> = { _tag: "FromStart", steps: [clicked("Faster"), ticked] }
  expect(shrunk(clock, session, "ticked is broken")).toEqual(["Faster", "Ticked"])
})

// Rows that a click puts the other way round, each of which listens to its calls, and to its chat too once that is
// open: two keys of the same tags. It dies of the first call, which the chat has no part in. Effect's `Hash` of "0h" is
// that of "vn", so a map lists the two in the order in which they were put in it.
test("a message of a key is of that very key where the session begins at a state whose children changed their order", async () => {
  type Key = Readonly<{ _tag: "Listen"; to: "calls" | "chat" }>
  const row = program<{ state: { readonly chat: boolean }; message: "ChatOpened" | "Rang"; key: Key }>().make({
    init: { state: { chat: false } },
    update: (message) => () => message === "Rang" ? defect("a call") : { state: { chat: true } },
    subscriptions: (
      { chat }
    ) => [...(chat ? [{ _tag: "Listen", to: "chat" } as const] : []), { _tag: "Listen", to: "calls" }],
    listen: ({ to }) =>
      to === "chat"
        ? Channel.never
        : Channel.fromEffect(Effect.as(Effect.sleep(500), "Rang" as const)).pipe(
          Channel.concatWith(() => Channel.never)
        ),
    makeViewModel: (state) => state
  })
  const partOf = async (ids: ReadonlyArray<string>) => {
    const rows = program<{ state: ReadonlyArray<string>; message: Readonly<{ _tag: "Reversed" }> }>()
      .withChildren({ Row: childById(row, { ids: (ids: ReadonlyArray<string>) => ids }) })
      .make({
        init: { state: ids },
        update: () => (ids) => ({ state: [...ids].reverse() }),
        makeViewModel: (ids, children) => ids.map((id) => children.Row(id))
      })
    const { session } = await recordRun(rows, [
      { send: { _tag: "Reversed" as const } },
      { send: { _tag: "Row" as const, id: ids[0] as string, message: "ChatOpened" as const } },
      "half a second"
    ], { limit: 2 })
    expect([session._tag, session.steps.map(({ message }) => message)]).toEqual([
      "FromState",
      [{ _tag: "Row", id: ids[0], message: "ChatOpened" }, { _tag: "Row", id: ids[0], instance: 1, message: "Rang" }]
    ] as never)
    return shrunk(rows, session, "a call").map((message) => "message" in message ? message.message : message._tag)
  }
  expect(await partOf(["a", "b"])).toEqual(["Rang"])
  expect(await partOf(["vn", "0h"])).toEqual(["Rang"])
})

describe("what a part is asked", () => {
  test("to die of nothing else, at a state in the middle too", async () => {
    // Its subscriptions die at `B` where no `A` came before it.
    const ordered = program<{ state: ReadonlyArray<string>; message: "A" | "B" | "Boom"; key: string }>().make({
      init: { state: [] },
      update: (message) => (state) =>
        message === "Boom" ? state.includes("B") ? defect("boom") : reject : { state: [...state, message] },
      subscriptions: (state) => state.includes("B") && !state.includes("A") ? defect("B with no A") : [],
      listen: () => Channel.never,
      makeViewModel: (state) => state.length
    })
    expect(shrunk(ordered, await sent(ordered, ["A", "A", "B", "Boom"]), "boom")).toEqual(["A", "B", "Boom"])
  })

  test("to die of the same name and message, or of an equal value that is no error", () => {
    const thrown = (what: (name: string) => unknown) =>
      program<{ state: number; message: "Up" | "Broke" }>().make({
        init: { state: 0 },
        update: (message) => (count) => {
          if (message === "Up") return { state: count + 1 }
          throw what(count === 2 ? "two" : "other")
        },
        makeViewModel: (count) => count
      })
    const session = {
      _tag: "FromStart",
      steps: [clicked("Up"), clicked("Up"), { message: "Broke", origin: { _tag: "Dispatch" }, outcome: "Died" }]
    } as const
    for (
      const what of [
        (name: string) => new Error(name),
        (name: string) => Object.assign(new Error("broken"), { name }),
        (_tag: string) => ({ _tag })
      ]
    ) expect(Opt.getOrThrow(shrink(thrown(what), session)).steps.length).toBe(3)
  })

  test("to have no step that can go, though one goes only once a later one has", async () => {
    // A `Closed` needs an `Opened` before it, or the program dies of it.
    const door = program<{ state: number; message: "Opened" | "Closed" | "Broke" }>().make({
      init: { state: 0 },
      update: (message) => (open) =>
        message === "Opened"
          ? { state: open + 1 }
          : message === "Broke"
          ? defect("broken")
          : open === 0
          ? defect("closed twice")
          : { state: open - 1 },
      makeViewModel: (open) => open
    })
    const session = await sent(door, ["Opened", "Opened", "Closed", "Broke"])
    expect(shrunk(door, session, "broken")).toEqual(["Broke"])
  })

  test("to have no step that can go, though one goes only once an earlier one has", async () => {
    // It breaks of a lock with no key otherwise, so a key goes only once the lock before it has.
    const locked = program<
      { state: ReadonlyArray<string>; message: "Started" | "Locked" | "KeyFound" | "Broke" }
    >().make({
      init: { state: [] },
      update: (message) => (state) =>
        message !== "Broke"
          ? { state: [...state, message] }
          : !state.includes("Started")
          ? defect("not started")
          : state.includes("Locked") && !state.includes("KeyFound")
          ? defect("no key")
          : defect("broken"),
      makeViewModel: (state) => state.length
    })
    const session = await sent(locked, ["Started", "Locked", "KeyFound", "Broke"])
    expect(shrunk(locked, session, "broken")).toEqual(["Started", "Broke"])
  })
})

test("a long part whose commands all change value as a step goes is found in a time of its square, not of its cube", () => {
  let updates = 0
  let compared = 0
  // The number of a save is read as two values are compared.
  const saves = (n: number) => ({
    _tag: "Save" as const,
    get n() {
      compared++
      return n
    }
  })
  const most = 60
  const editor = program<
    {
      state: Readonly<{ clicks: number; saved: number }>
      message: "Clicked" | "Saved"
      command: ReturnType<typeof saves>
    }
  >().make({
    init: { state: { clicks: 0, saved: 0 } },
    update: (message) => (state) => {
      updates++
      return message === "Clicked"
        ? { state: { ...state, clicks: state.clicks + 1 }, commands: [saves(state.clicks)] }
        : state.saved + 1 === most
        ? defect("saved is broken")
        : { state: { ...state, saved: state.saved + 1 } }
    },
    runCommand: () => Effect.succeedNone,
    makeViewModel: (state) => state
  })
  const steps = Array.from({ length: most }, (_, click) =>
    [
      clicked("Clicked"),
      { message: "Saved", origin: { _tag: "Command", step: 2 * click + 1, at: 0, tags: "Save" }, outcome: "Applied" }
    ] as const).flat()
  expect(Opt.getOrThrow(shrink(editor, { _tag: "FromStart", steps })).steps.length).toBe(2 * most)
  expect(compared).toBeLessThan(updates * 3)
})

// An event of the feed goes only once those after it have gone, and a click is needed between each two.
test("a part whose steps go one after the other, from the last, is found in a time of its square, not of its cube", () => {
  type Message = Readonly<{ _tag: "Clicked" }> | Readonly<{ _tag: "Heard"; number: number }>
  const updatesFor = (most: number): number => {
    let updates = 0
    const feed = program<{ state: Readonly<{ heard: number; clicks: number }>; message: Message; key: "feed" }>().make({
      init: { state: { heard: 0, clicks: 0 } },
      update: (message) => (state) => {
        updates++
        if (message._tag === "Clicked") {
          return state.clicks + 1 === most
            ? defect("clicked is broken")
            : { state: { ...state, clicks: state.clicks + 1 } }
        }
        return message.number === state.heard + 1
          ? { state: { ...state, heard: message.number } }
          : defect("an event of the feed was lost")
      },
      subscriptions: () => ["feed"],
      listen: () => Channel.never,
      makeViewModel: (state) => state
    })
    const heard = { origin: { _tag: "Subscription", at: 0, tags: "feed" }, outcome: "Applied" } as const
    const steps = Array.from({ length: most }, (_, index) =>
      [
        { ...heard, message: { _tag: "Heard", number: index + 1 } },
        { ...clicked({ _tag: "Clicked" } as const), outcome: index + 1 === most ? "Died" : "Applied" }
      ] as const).flat()
    const messages = shrunk(feed, { _tag: "FromStart", steps }, "clicked is broken")
    expect(messages.map(({ _tag }) => _tag)).toEqual(Array.from({ length: most }, () => "Clicked" as const))
    return updates
  }
  // Twice the steps are four times the work, where a cube is eight.
  expect(updatesFor(80) / updatesFor(40)).toBeLessThan(5)
})

test("a long session of which one step is needed is played a few times, and not once for each step", () => {
  let updates = 0
  const door = program<{ state: number; message: "Up" | "Broke" }>().make({
    init: { state: 0 },
    update: (message) => (count) => {
      updates++
      return message === "Broke" ? defect("broken") : { state: count + 1 }
    },
    makeViewModel: (count) => count
  })
  const steps = [
    ...Array.from({ length: 10_000 }, () => clicked("Up")),
    { ...clicked("Broke"), outcome: "Died" } as const
  ]
  expect(shrunk(door, { _tag: "FromStart", steps }, "broken")).toEqual(["Broke"])
  // Three times: whole, then by halves, each once where no answer has lost its command.
  expect(updates).toBeLessThan(3.5 * steps.length)
})

describe("a run that died elsewhere than in update", () => {
  test("in a view model that was read, and never in one that was not", () => {
    const door = program<{ state: string; message: "Opened" | "Closed" | "Broke" }>().make({
      init: { state: "Closed" },
      update: (message) => () => message === "Broke" ? defect("broken") : { state: message },
      makeViewModel: (state) => state === "Opened" ? defect("no view model of an open one") : state
    })
    const unread = [clicked("Opened"), clicked("Closed"), { ...clicked("Broke"), outcome: "Died" }] as const
    expect(shrunk(door, { _tag: "FromStart", steps: unread }, "broken")).toEqual(["Broke"])
    const read = [clicked("Closed"), clicked("Opened")]
    expect(shrunk(door, { _tag: "FromStart", steps: read }, "no view model of an open one")).toEqual(["Opened"])
  })

  test("in its init: the session as it is", () => {
    const flagged = program<{ state: number; message: "Clicked"; flags: string }>().make({
      init: (text) => ({ state: text === "" ? defect("no text") : text.length }),
      update: () => (state) => ({ state }),
      makeViewModel: (state) => state
    })
    const recorder = record(flagged)
    start(recorder.program, { flags: "" })
    const session = Opt.getOrThrow(recorder.latest())
    expect(shrink(flagged, session)).toEqual(Opt.some({ _tag: "FromStart", flags: "", steps: [] }))
  })

  test("where no replay meets it: none, as on the mended program", async () => {
    const sending = program<{ state: number; message: "Clicked"; command: "Send" }>().make({
      init: { state: 0 },
      update: () => (state) => ({ state: state + 1, commands: ["Send"] }),
      runCommand: () => Effect.die("no network"),
      makeViewModel: (state) => state
    })
    expect(shrink(sending, await sent(sending, ["Clicked"]))).toEqual(Opt.none())
    const save = { send: { _tag: "SaveClicked" as const } }
    const { session } = await recordRun(buggyNote, [save, save, save, "half a second"], { flags: "a" })
    expect(shrunk(buggyNote, session, "three saves under way").length).toBe(4)
    expect(shrink(note, session)).toEqual(Opt.none())
    // Nor is the tick of a row whose key the mended program no longer lists.
    const toggle = { send: { _tag: "Watch" as const, id: 1, message: { _tag: "Toggled" as const } } }
    const wait = ["half a second", "half a second"] as const
    const added = { send: { _tag: "AddClicked" as const } }
    const acts: ReadonlyArray<Act<MessageOf<typeof watches>>> = [added, toggle, ...wait, toggle, ...wait]
    const ticked = (await recordRun(buggyWatches, acts)).session
    expect(shrunk(buggyWatches, ticked, "a tick of a stopwatch that is stopped").length).toBe(5)
    expect(shrink(watches, ticked)).toEqual(Opt.none())
  })
})
