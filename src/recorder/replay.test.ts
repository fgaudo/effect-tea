// A session played on another program than the one recorded, as the mended one is, and what a replay calls.
import { describe, expect, test } from "bun:test"
import * as Channel from "effect/Channel"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import { child, childById, program } from "../compose.ts"
import { defect } from "../defect.ts"
import { start } from "../run.ts"
import { stateOf } from "../testing/state-of.ts"
import { reject } from "../update.ts"
import { recordRun } from "./programs.test_helper.ts"
import { record } from "./record.ts"
import { replay } from "./replay.ts"
import type { Session } from "./session.ts"
import { shrink } from "./shrink.ts"

const said = (thrown: Opt.Option<unknown>) => (Opt.getOrThrow(thrown) as Error).message

const clicked = <const Message>(message: Message) =>
  ({ message, origin: { _tag: "Dispatch" }, outcome: "Applied" }) as const

const counter = program<{ state: number; message: "Up" }>().make({
  init: { state: 0 },
  update: () => (count) => ({ state: count + 1 }),
  makeViewModel: (count) => count
})

describe("an origin is found again by its tags", () => {
  type Command = Readonly<{ _tag: "Log" | "Save" }>
  type Key = Readonly<{ _tag: "Clock" | "Push" }>
  type State = Readonly<{ saves: number; open: boolean }>
  // `logs` lists a command before the save, and `saves` says how often a click saves; `clock` is a key before the push.
  const saver = ({ clock = true, logs = false, saves = 1 }: { clock?: boolean; logs?: boolean; saves?: number }) =>
    program<{ state: State; message: "SaveClicked" | "Saved" | "Pushed" | "Closed"; command: Command; key: Key }>()
      .make({
        init: { state: { saves: 0, open: true } },
        update: (message) => (state) => {
          switch (message) {
            case "SaveClicked":
              return {
                state,
                commands: [
                  ...(logs ? [{ _tag: "Log" } as const] : []),
                  ...Array.from({ length: saves }, () => ({ _tag: "Save" }) as const)
                ]
              }
            case "Saved":
              return { state: { ...state, saves: state.saves + 1 } }
            case "Closed":
              return { state: { ...state, open: false } }
            case "Pushed":
              return state.open ? { state } : defect("pushed while closed")
          }
        },
        runCommand: ({ _tag }) => _tag === "Log" ? Effect.succeedNone : Effect.succeedSome("Saved" as const),
        subscriptions: () => clock ? [{ _tag: "Clock" }, { _tag: "Push" }] : [{ _tag: "Push" }],
        listen: ({ _tag }) =>
          _tag === "Clock" ? Channel.never : Channel.end("Pushed" as const).pipe(Channel.mapDone((message) => message)),
        makeViewModel: ({ saves }) => saves
      })
  const answer = {
    message: "Saved",
    origin: { _tag: "Command", step: 1, at: 0, tags: "Save" },
    outcome: "Applied"
  } as const
  const pushed = { message: "Pushed", origin: { _tag: "Subscription", at: 1, tags: "Push" }, outcome: "Died" } as const
  const session: Session<ReturnType<typeof saver>> = {
    _tag: "FromStart",
    steps: [clicked("SaveClicked"), answer, clicked("Closed"), pushed]
  }

  test("where the program lists them at their places", () => {
    const played = replay(saver({}), session)
    expect([played.alike, said(played.died)]).toEqual([true, "pushed while closed"])
    expect(played.pending).toEqual([])
  })

  test("where it lists another command before, or no longer another key", () => {
    const logging = replay(saver({ logs: true }), session)
    expect(logging.alike).toBe(true)
    expect(logging.pending).toEqual([{ _tag: "Log" }])
    expect(said(replay(saver({ clock: false }), session).died)).toBe("pushed while closed")
  })

  test("nobody sends the answer to a command that no step decided, nor a second answer to one", () => {
    const { alike, died, outcomes } = replay(saver({ saves: 0 }), {
      _tag: "FromStart",
      steps: [clicked("SaveClicked"), answer]
    })
    expect([outcomes, alike, died]).toEqual([["Applied", "Impossible"], false, Opt.none()])
    const twice = { _tag: "FromStart", steps: [clicked("SaveClicked"), answer, answer] } as const
    expect(replay(saver({}), twice).outcomes).toEqual(["Applied", "Applied", "Impossible"])
    expect(replay(saver({ saves: 2 }), twice).outcomes).toEqual(["Applied", "Applied", "Applied"])
  })

  test("two commands of the same tags in one step are told apart by their places", async () => {
    type Load = Readonly<{ _tag: "Load"; what: "slow" | "fast" }>
    const loads = program<{ state: number; message: "Loaded"; command: Load }>().make({
      init: { state: 0, commands: [{ _tag: "Load", what: "slow" }, { _tag: "Load", what: "fast" }] },
      update: () => (state) => ({ state: state + 1 }),
      runCommand: ({ what }) => what === "slow" ? Effect.never : Effect.succeedSome("Loaded" as const),
      makeViewModel: (state) => state
    })
    const { session } = await recordRun(loads, [])
    expect(session.steps.map(({ origin }) => origin)).toEqual([{ _tag: "Command", step: 0, at: 1, tags: "Load" }])
    expect(replay(loads, session).pending).toEqual([{ _tag: "Load", what: "slow" }])
  })

  test("the steps after an impossible one, or an ignored one, keep their numbers", () => {
    const clicks = program<{ state: number; message: "Refused" | "SaveClicked" | "Saved"; command: Command }>().make({
      init: { state: 0 },
      update: (message) => (saves) =>
        message === "Refused"
          ? reject
          : message === "SaveClicked"
          ? { state: saves, commands: [{ _tag: "Save" }] }
          : { state: saves + 1 },
      runCommand: () => Effect.succeedNone,
      makeViewModel: (saves) => saves
    })
    const played = replay(clicks, {
      _tag: "FromStart",
      steps: [
        clicked("Refused"),
        answer,
        clicked("SaveClicked"),
        { ...answer, origin: { ...answer.origin, step: 3 } }
      ]
    })
    expect(played.outcomes).toEqual(["Ignored", "Impossible", "Applied", "Applied"])
    expect(played.state).toEqual(Opt.some(1))
  })

  test("a session that begins at a state awaits there the answers of before it", () => {
    const before = { ...answer, origin: { ...answer.origin, step: 0 } }
    const played = replay(saver({}), { _tag: "FromState", state: { saves: 3, open: true }, steps: [before, before] })
    expect([played.outcomes, played.state]).toEqual([["Applied", "Applied"], Opt.some({ saves: 5, open: true })])
    // One that begins at the start awaits none but those of the first step.
    expect(replay(saver({}), { _tag: "FromStart", steps: [before] }).outcomes).toEqual(["Impossible"])
  })
})

describe("an origin in a child is found by the children that the parent declares", () => {
  test("a row's message is never taken for another row's", () => {
    type Row = Readonly<{ running: boolean }>
    const row = (halts: boolean) =>
      program<{ state: Row; message: "Toggled" | "Ticked"; key: "ticks" }>().make({
        init: { state: { running: true } },
        update: (message) => (state) =>
          message === "Toggled"
            ? { state: { running: !state.running } }
            : state.running
            ? { state }
            : defect("a tick of a row that is stopped"),
        subscriptions: ({ running }) => running || !halts ? ["ticks"] : [],
        listen: () => Channel.never,
        makeViewModel: (state) => state
      })
    type Rows = Readonly<{ ids: ReadonlyArray<number> }>
    const rows = (halts: boolean) =>
      program<{ state: Rows }>().withChildren({ Row: childById(row(halts), { ids: (state: Rows) => state.ids }) }).make(
        {
          init: { state: { ids: [1, 2] } },
          makeViewModel: () => 0
        }
      )
    const tick = (id: number, at: number) => ({
      message: { _tag: "Row", id, instance: id, message: "Ticked" },
      origin: { _tag: "Subscription", at, tags: "Row › ticks" }
    } as const)
    const session: Session<ReturnType<typeof rows>> = {
      _tag: "FromStart",
      steps: [
        { ...tick(1, 0), outcome: "Applied" },
        clicked({ _tag: "Row", id: 1, message: "Toggled" }),
        { ...tick(1, 0), outcome: "Died" }
      ]
    }
    expect(replay(rows(false), session).alike).toBe(true)
    const mended = replay(rows(true), session)
    expect([mended.outcomes, mended.died]).toEqual([["Applied", "Applied", "Impossible"], Opt.none()])

    // Nor where the rows are children of a child, whose id is an object that JSON made anew.
    type Books = Readonly<{ ids: ReadonlyArray<Readonly<{ book: number }>> }>
    const books = (halts: boolean) =>
      program<{ state: Books }>().withChildren({
        Book: childById(rows(halts), { ids: (state: Books) => state.ids })
      }).make({ init: { state: { ids: [{ book: 7 }] } }, makeViewModel: () => 0 })
    const steps = session.steps.map(({ message, origin, outcome }) => ({
      message: { _tag: "Book", id: { book: 7 }, message } as const,
      origin: origin._tag === "Subscription" ? { ...origin, tags: `Book › ${origin.tags}` } : origin,
      outcome
    }))
    expect(replay(books(false), { _tag: "FromStart", steps }).alike).toBe(true)
    expect(replay(books(true), { _tag: "FromStart", steps }).outcomes).toEqual(["Applied", "Applied", "Impossible"])
  })

  test("a program that numbers its children otherwise is given the messages of its own instances, at each level", async () => {
    const page = program<{ state: number; message: "Loaded"; command: Readonly<{ _tag: "Load" }> }>().make({
      init: { state: 0, commands: [{ _tag: "Load" }] },
      update: () => () => defect("loaded is broken"),
      runCommand: () => Effect.succeedSome("Loaded" as const),
      makeViewModel: (state) => state
    })
    const site = (headed: boolean) => {
      const { make } = program<{ state: object }>().withChildren({ Counter: child(counter), Page: child(page) })
      const alone = program<{ state: object }>().withChildren({ Page: child(page) })
      return (headed
        ? make({ init: { state: {} }, makeViewModel: (_, children) => children.Page() })
        : alone.make({ init: { state: {} }, makeViewModel: (_, children) => children.Page() })) as ReturnType<
          typeof alone.make<number>
        >
    }
    const app = (headed: boolean) => {
      const { make } = program<{ state: object }>().withChildren({ Site: child(site(headed)) })
      return make({ init: { state: {} }, makeViewModel: (_, children) => children.Site() })
    }
    const recorder = record(app(false))
    await Effect.runPromiseExit(start(recorder.program).run)
    const session = Opt.getOrThrow(recorder.latest())
    expect(session.steps).toEqual([{
      message: { _tag: "Site", instance: 1, message: { _tag: "Page", instance: 1, message: "Loaded" } },
      origin: { _tag: "Command", step: 0, at: 0, tags: "Site › Page › Load" },
      outcome: "Died"
    }])
    expect(said(replay(app(false), session).died)).toBe("loaded is broken")
    expect(said(replay(app(true), session).died)).toBe("loaded is broken")
  })

  test("two instances that wait for the same command: an answer goes to its own", async () => {
    let calls = 0
    const page = program<{ state: boolean; message: "Asked" | "Loaded"; command: Readonly<{ _tag: "Load" }> }>().make({
      init: { state: false, commands: [{ _tag: "Load" }] },
      update: (message) => (asked) => ({ state: message === "Asked" || asked }),
      // The first one never answers.
      runCommand: () => Effect.suspend(() => ++calls === 1 ? Effect.never : Effect.succeedSome("Loaded" as const)),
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
    const { session } = await recordRun(shell, [
      { send: { _tag: "Opened" as const, page: 2 } },
      { send: { _tag: "Page" as const, message: "Asked" as const } }
    ])
    expect(session.steps[1]?.origin).toEqual({ _tag: "Command", step: 1, at: 0, tags: "Page › Load" })
    const played = replay(shell, session)
    expect(played.alike).toBe(true)
    expect(played.pending).toEqual([{ _tag: "Page", instance: 1, command: { _tag: "Load" } }])
  })
})

test("the commands with no answer are in the order in which the steps decided them, and none is run", () => {
  const ran: Array<string> = []
  type Command = Readonly<{ _tag: "Save"; count: number }>
  const saver = program<{ state: number; message: "Clicked" | "Broke"; command: Command; key: "clock" }>().make({
    init: { state: 0, commands: [{ _tag: "Save", count: 0 }] },
    update: (message) => (count) =>
      message === "Broke"
        ? defect("broken")
        : { state: count + 1, commands: [{ _tag: "Save", count: count + 1 }, { _tag: "Save", count: -count - 1 }] },
    runCommand: ({ count }) => {
      ran.push(`save ${count}`)
      return Effect.succeedNone
    },
    subscriptions: () => ["clock"],
    listen: (key) => {
      ran.push(key)
      return Channel.never
    },
    makeViewModel: (count) => count
  })
  const broke = { message: "Broke", origin: { _tag: "Dispatch" }, outcome: "Died" } as const
  const steps = [clicked("Clicked"), clicked("Clicked")]
  const { pending } = replay(saver, { _tag: "FromStart", steps })
  expect(pending.map(({ count }) => count)).toEqual([0, 1, -1, 2, -2])
  expect(Opt.isSome(shrink(saver, { _tag: "FromStart", steps: [...steps, broke] }))).toBe(true)
  expect(ran).toEqual([])
})

describe("what a program dies of in a replay", () => {
  test("its init", () => {
    const flagged = program<{ state: number; message: "Up"; flags: number }>().make({
      init: (flags) => flags === 0 ? defect("no flags") : { state: flags },
      update: () => (count) => ({ state: count + 1 }),
      makeViewModel: (count) => count
    })
    expect(replay(flagged, { _tag: "FromStart", flags: 2, steps: [clicked("Up")] }).state).toEqual(Opt.some(3))
    const { alike, died, state } = replay(flagged, { _tag: "FromStart", flags: 0, steps: [clicked("Up")] })
    expect([alike, said(died), state]).toEqual([false, "no flags", Opt.none()])
  })

  test("subscriptions, of the first state or of one in the middle, which ends it as it ends a run", () => {
    const doors = (broken?: string) =>
      program<{ state: string; message: "Opened" | "Closed"; key: string }>().make({
        init: { state: "Closed" },
        update: (message) => () => ({ state: message }),
        subscriptions: (state) => state === broken ? defect(`no key of ${state}`) : [],
        listen: () => Channel.never,
        makeViewModel: (state) => state
      })
    const session: Session<ReturnType<typeof doors>> = {
      _tag: "FromStart",
      steps: [clicked("Opened"), clicked("Closed")]
    }
    expect(replay(doors(), session)).toEqual({
      state: Opt.some("Closed"),
      outcomes: ["Applied", "Applied"],
      alike: true,
      died: Opt.none(),
      pending: []
    })
    const middle = replay(doors("Opened"), session)
    expect([middle.outcomes, middle.alike, said(middle.died)]).toEqual([["Applied"], false, "no key of Opened"])
    expect(said(replay(doors("Closed"), session).died)).toBe("no key of Closed")
  })

  test("the declaration of a child, which cannot read the state that a session begins at", () => {
    const page = program<{ state: string; flags: string }>().make({
      init: (name) => ({ state: name }),
      makeViewModel: (name) => name
    })
    const app = program<{ state: string }>().withChildren({
      Page: child(page, { flags: () => "Ada", key: (name: string) => name === "xxx" ? defect("no such name") : name })
    }).make({ init: { state: "Ada" }, makeViewModel: (name) => name })
    const hidden = { ...app.init.state, own: "xxx" }
    const { alike, died, state } = replay(app, { _tag: "FromState", state: hidden, steps: [] })
    expect([alike, said(died), state]).toEqual([true, "no such name", Opt.some(hidden)])
  })

  test("what a child reads is asked once for all the children of a declaration, and only where one is there", () => {
    let asked = 0
    const row = program<{ state: null; input: number }>().make({ init: { state: null }, makeViewModel: () => null })
    const rows = program<{ state: ReadonlyArray<number> }>().withChildren({
      Row: childById(row, {
        ids: (ids) => ids,
        input: (ids) => {
          asked++
          return ids[0] ?? defect("the rows read only while one is there")
        }
      })
    }).make({ init: { state: [] }, makeViewModel: () => null })
    const askedFrom = (ids: ReadonlyArray<number>) => {
      const state = stateOf(rows, ids)
      asked = 0
      const { alike, died } = replay(rows, { _tag: "FromState", state, steps: [] })
      expect([alike, died]).toEqual([true, Opt.none()])
      return asked
    }
    expect(askedFrom([])).toBe(0)
    expect(askedFrom([1, 2, 3])).toBe(askedFrom([1]))
  })

  test("the view model of the last state alone, which `alike` does not say", () => {
    const named = program<{ state: string; message: Readonly<{ _tag: "Typed"; text: string }> }>().make({
      init: { state: "" },
      update: ({ text }) => () => ({ state: text }),
      makeViewModel: (text) => text.includes("%") ? defect("bad text") : text
    })
    const typed = (text: string) => clicked({ _tag: "Typed", text } as const)
    const passing = replay(named, { _tag: "FromStart", steps: [typed("50%"), typed("50")] })
    expect([passing.alike, passing.died]).toEqual([true, Opt.none()])
    const last = replay(named, { _tag: "FromStart", steps: [typed("50"), typed("50%")] })
    expect([last.alike, said(last.died), last.state]).toEqual([true, "bad text", Opt.some("50%")])
  })
})
