import { describe, expect, expectTypeOf, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Channel from "effect/Channel"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Hash from "effect/Hash"
import * as Logger from "effect/Logger"
import * as Opt from "effect/Option"
import * as Predicate from "effect/Predicate"
import type * as Scope from "effect/Scope"
import type * as Tracer from "effect/Tracer"
import { prioritizedSchedules } from "../../test/scheduled.test_scheduler.ts"
import { child, childById, program } from "../compose.ts"
import { ProgramDefect } from "../defect.ts"
import type { MessageOf, Program } from "../program.ts"
import type { Subscription } from "../subscription.ts"
import { reject, type Update } from "../update.ts"
import { type Rehearsal, rehearse } from "./rehearse.ts"

describe("rehearse", () => {
  class Storage extends Context.Service<Storage, { readonly store: (text: string) => Effect.Effect<void> }>()(
    "Storage"
  ) {}

  // A note of one line, stored by `Store`, after which `Announce` tells the world and the parent hears `Stored`.
  // It listens to pings only while it is not saving.
  type Note = Readonly<{ text: string; isSaving: boolean; saved: Opt.Option<string>; pings: number }>
  type Edit =
    | Readonly<{ _tag: "Typed"; text: string }>
    | Readonly<{ _tag: "Save" }>
    | Readonly<{ _tag: "Saved"; text: string }>
    | Readonly<{ _tag: "Pinged" }>
  type NoteCommand = Readonly<{ _tag: "Store"; text: string }> | Readonly<{ _tag: "Announce" }>

  const editNote: Update<Note, Edit, NoteCommand, "Stored"> = (message) => (note) => {
    switch (message._tag) {
      case "Typed":
        return message.text.includes("\n") ? reject : { state: { ...note, text: message.text } }
      case "Save":
        return note.isSaving || note.text === ""
          ? reject
          : { state: { ...note, isSaving: true }, commands: [{ _tag: "Store", text: note.text }] }
      case "Saved":
        return note.isSaving
          ? {
            state: { ...note, isSaving: false, saved: Opt.some(message.text) },
            commands: [{ _tag: "Announce" }],
            events: ["Stored"]
          }
          : reject
      case "Pinged":
        return { state: { ...note, pings: note.pings + 1 } }
    }
  }

  type NoteModel =
    | Readonly<{ _tag: "Saving"; note: Note }>
    | Readonly<{ _tag: "Empty"; note: Note; changeText: (text: string) => Edit }>
    | Readonly<{ _tag: "Drafted"; note: Note; changeText: (text: string) => Edit; save: Edit }>

  const announced: Array<string> = []

  const editor: Program<
    {
      state: Note
      model: NoteModel
      message: Edit
      command: NoteCommand
      commandServices: Storage
      event: "Stored"
      key: "ping"
    }
  > = {
    init: { state: { text: "", isSaving: false, saved: Opt.none(), pings: 0 } },
    update: editNote,
    runCommand: (command) =>
      command._tag === "Store"
        ? Effect.flatMap(Effect.service(Storage), (storage) => storage.store(command.text)).pipe(
          Effect.as(Opt.some<Edit>({ _tag: "Saved", text: command.text }))
        )
        : Effect.sync(() => {
          announced.push("announced")
          return Opt.none()
        }),
    subscriptions: (note) => note.isSaving ? [] : ["ping" as const],
    listen: () => Channel.never,
    makeModel: (note): NoteModel => {
      if (note.isSaving) return { _tag: "Saving", note }
      const changeText = (text: string): Edit => ({ _tag: "Typed", text })
      return note.text === ""
        ? { _tag: "Empty", note, changeText }
        : { _tag: "Drafted", note, changeText, save: { _tag: "Save" } }
    }
  }

  const typing = (text: string) => (model: NoteModel) =>
    model._tag === "Saving" ? Opt.none() : Opt.some(model.changeText(text))

  const saving = (model: NoteModel) => model._tag === "Drafted" ? Opt.some(model.save) : Opt.none()

  const isStore = (command: NoteCommand) => command._tag === "Store"

  const stored: Array<string> = []

  const withStorage = <A, E>(effect: Effect.Effect<A, E, Storage>) =>
    effect.pipe(Effect.provideService(Storage, { store: (text) => Effect.sync(() => stored.push(text)) }))

  const failureOf = async (effect: Effect.Effect<unknown, never, Storage>) => {
    const exit = await Effect.runPromiseExit(withStorage(effect))
    return Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
  }

  test("a command waits until the test runs it, while the editor goes on", async () => {
    stored.length = 0
    const result = await Effect.runPromise(withStorage(rehearse(
      editor,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(typing("milk"))
        yield* rehearsal.send(saving)
        const whileSaving = yield* rehearsal.model
        expect(whileSaving._tag).toBe("Saving")
        expect(yield* rehearsal.pending).toEqual([{ _tag: "Store", text: "milk" }])
        expect(stored).toEqual([])
        const ran = yield* rehearsal.run(isStore)
        yield* rehearsal.runAll
        return { ran, state: yield* rehearsal.state, events: yield* rehearsal.events }
      })
    )))
    expect(stored).toEqual(["milk"])
    expect(result).toEqual({
      ran: { _tag: "Store", text: "milk" },
      state: { text: "milk", isSaving: false, saved: Opt.some("milk"), pings: 0 },
      events: ["Stored"]
    })
  })

  test("a editor with flags starts from the flags the test gives it, or from the step of another init", async () => {
    const seeded: Program<
      {
        state: Note
        model: NoteModel
        message: Edit
        command: NoteCommand
        commandServices: Storage
        event: "Stored"
        flags: string
        key: "ping"
      }
    > = { ...editor, init: (text) => ({ state: { text, isSaving: false, saved: Opt.none(), pings: 0 } }) }
    const text = await Effect.runPromise(withStorage(rehearse(
      seeded,
      (rehearsal) => Effect.map(rehearsal.state, (note) => note.text),
      { flags: "eggs" }
    )))
    expect(text).toBe("eggs")
    const from = { state: { text: "milk", isSaving: false, saved: Opt.none(), pings: 0 } }
    // As the run starts elsewhere: a editor whose init is that step, and which then has no flags.
    const fromStep = await Effect.runPromise(withStorage(rehearse(
      { ...seeded, init: from },
      (rehearsal) => Effect.map(rehearsal.state, (note) => note.text)
    )))
    expect(fromStep).toBe("milk")
    // @ts-expect-error: it has nothing to start from.
    expect(() => rehearse(seeded, () => Effect.void)).toBeDefined()
    // @ts-expect-error: nor from options without flags.
    expect(() => rehearse(seeded, () => Effect.void, {})).toBeDefined()
    // @ts-expect-error: and an editor without flags starts without them.
    expect(() => rehearse({ ...seeded, init: from }, () => Effect.void, { flags: "eggs" })).toBeDefined()
    // @ts-expect-error: and takes no options at all.
    expect(() => rehearse({ ...seeded, init: from }, () => Effect.void, {})).toBeDefined()
    // @ts-expect-error: it starts from its init, given its flags.
    expect(() => rehearse(seeded, () => Effect.void, { flags: "eggs", from })).toBeDefined()
  })

  class Pings extends Context.Service<Pings, { readonly pings: Subscription<Edit, never> }>()("Pings") {}

  // The note, whose pings come from a service of the subscriptions.
  const pinged: Program<
    {
      state: Note
      model: NoteModel
      message: Edit
      command: NoteCommand
      commandServices: Storage
      subscriptionServices: Pings
      event: "Stored"
      key: "ping"
    }
  > = {
    ...editor,
    listen: () => Channel.unwrap(Effect.map(Effect.service(Pings), (pings) => pings.pings))
  }

  test("asks for the services of what its scenario runs: those of the commands for run, never those of the subscriptions", () => {
    // Unlike two `extends`, it tells `any` and `unknown` from the services named.
    type Exactly<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
    const reading = rehearse(pinged, (rehearsal) => rehearsal.state)
    const none: Exactly<Effect.Services<typeof reading>, never> = true
    expect(none).toBe(true)
    const one = rehearse(pinged, (rehearsal) => rehearsal.run(isStore))
    const command: Exactly<Effect.Services<typeof one>, Storage> = true
    expect(command).toBe(true)
    const running = rehearse(pinged, (rehearsal) => rehearsal.runAll)
    const commands: Exactly<Effect.Services<typeof running>, Storage> = true
    expect(commands).toBe(true)
    const hearing = rehearse(pinged, (rehearsal) => rehearsal.hear((key) => key === "ping", { _tag: "Pinged" }))
    const subscriptions: Exactly<Effect.Services<typeof hearing>, never> = true
    expect(subscriptions).toBe(true)
  })

  test("runs a command with the services provided around run", async () => {
    const kept: Array<string> = []
    const storage = Storage.of({ store: (text) => Effect.sync(() => void kept.push(text)) })
    // Nothing is provided around `rehearse`: each call gets only what the test gives it, and the subscriptions' services
    // are never asked for.
    const note = await Effect.runPromise(rehearse(
      pinged,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.hear((key) => key === "ping", { _tag: "Pinged" })
        yield* rehearsal.send(typing("milk"))
        yield* rehearsal.send(saving)
        yield* rehearsal.runAll.pipe(Effect.provideService(Storage, storage))
        return yield* rehearsal.state
      })
    ))
    expect(note.pings).toBe(1)
    expect(note.saved).toEqual(Opt.some("milk"))
    expect(kept).toEqual(["milk"])
  })

  test("what it runs logs nothing into the span of whoever runs it, which stays the parent of their spans", async () => {
    const times = 200
    const parents: Array<string> = []
    // Logs outside a span of its own, where the span is the one the rehearsal gives it, then opens one.
    const logs = (into: Array<string>, name: string) =>
      Effect.logInfo(name).pipe(
        Effect.andThen(
          Effect.orDie(Effect.currentSpan).pipe(
            Effect.map((span) => void into.push(span.parent._tag === "Some" ? span.parent.value.spanId : "")),
            Effect.withSpan(name)
          )
        )
      )
    const logging: Program<{ state: Readonly<{ count: number }>; model: number; message: "Next"; command: "Go" }> = {
      init: { state: { count: 0 }, commands: ["Go"] },
      update: () => (state) => ({
        state: { count: state.count + 1 },
        commands: state.count + 1 < times ? ["Go"] : []
      }),
      runCommand: () => logs(parents, "Go").pipe(Effect.andThen(Effect.succeedSome<"Next">("Next"))),
      subscriptions: () => [],
      makeModel: ({ count }) => count
    }
    const caller = await Effect.runPromise(
      rehearse(
        logging,
        Effect.fnUntraced(function*(rehearsal) {
          for (let i = 0; i < times; i++) {
            yield* rehearsal.run(() => true)
          }
          return yield* Effect.orDie(Effect.currentSpan)
        })
      ).pipe(
        Effect.withSpan("caller"),
        Effect.provide(Logger.layer([Logger.tracerLogger]))
      )
    )
    expect((caller as Tracer.NativeSpan).events).toEqual([])
    expect(parents).toEqual(Array.from({ length: times }, () => caller.spanId))
  })

  test("calls no output of the program, which has no parent", async () => {
    type Count = Readonly<{ count: number }>
    let outputs = 0
    const counting: Program<{ state: Count; model: number; message: "Increment"; output: number }> = {
      init: { state: { count: 0 } },
      update: () => ({ count }) => ({ state: { count: count + 1 } }),
      subscriptions: () => [],
      makeModel: ({ count }) => count,
      output: ({ count }) => {
        outputs++
        return count
      }
    }
    const model = await Effect.runPromise(rehearse(
      counting,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Increment"))
        yield* rehearsal.state
        return yield* rehearsal.model
      })
    ))
    expect({ model, outputs }).toEqual({ model: 1, outputs: 0 })
  })

  test("a scenario made with Effect.fnUntraced, of a program without commands, keeps its errors and services", () => {
    type Count = Readonly<{ count: number }>
    const counting: Program<{ state: Count; model: number; message: "Increment" }> = {
      init: { state: { count: 0 } },
      update: () => ({ count }) => ({ state: { count: count + 1 } }),
      subscriptions: () => [],
      makeModel: ({ count }) => count
    }
    const rehearsed = rehearse(
      counting,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Increment"))
        return rehearsal
      })
    )
    expectTypeOf(rehearsed).toEqualTypeOf<
      Effect.Effect<Rehearsal<Count, number, "Increment", never, never, never>, never, never>
    >()
  })

  test("a program with commands and no events leaves Event never, and one with events and no commands Command", () => {
    type Count = Readonly<{ count: number }>
    const logging: Program<{ state: Count; model: number; message: "Increment"; command: "Log" }> = {
      init: { state: { count: 0 } },
      update: () => ({ count }) => ({ state: { count: count + 1 }, commands: ["Log"] }),
      runCommand: () => Effect.succeedNone,
      subscriptions: () => [],
      makeModel: ({ count }) => count
    }
    expectTypeOf(rehearse(logging, (rehearsal) => Effect.succeed(rehearsal))).toEqualTypeOf<
      Effect.Effect<Rehearsal<Count, number, "Increment", "Log", never, never>, never, never>
    >()
    const raising: Program<{ state: Count; model: number; message: "Increment"; event: "Counted" }> = {
      init: { state: { count: 0 } },
      update: () => ({ count }) => ({ state: { count: count + 1 }, events: ["Counted"] }),
      subscriptions: () => [],
      makeModel: ({ count }) => count
    }
    expectTypeOf(rehearse(raising, (rehearsal) => Effect.succeed(rehearsal))).toEqualTypeOf<
      Effect.Effect<Rehearsal<Count, number, "Increment", never, "Counted", never>, never, never>
    >()
  })

  test("runAll runs the commands that the commands it runs start", async () => {
    announced.length = 0
    const pending = await Effect.runPromise(withStorage(rehearse(
      {
        ...editor,
        init: {
          state: { ...editor.init.state, text: "tea", isSaving: true },
          commands: [{ _tag: "Store", text: "tea" }]
        }
      },
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.runAll
        return yield* rehearsal.pending
      })
    )))
    expect(pending).toEqual([])
    expect(announced).toEqual(["announced"])
  })

  // `Go` starts `A`, `B` and `C`, each answering `Done`, which applies once.
  type Done = Readonly<{ done: boolean }>
  const three: Program<
    { state: Done; model: Done; message: "Go" | "Done"; command: "A" | "B" | "C"; event: "Went" | "Finished" }
  > = {
    init: { state: { done: false } },
    update: (message) => ({ done }) =>
      message === "Go"
        ? { state: { done }, commands: ["A", "B", "C"], events: ["Went"] }
        : done
        ? reject
        : { state: { done: true }, events: ["Finished"] },
    runCommand: () => Effect.succeedSome<"Go" | "Done">("Done"),
    subscriptions: () => [],
    makeModel: (state) => state
  }

  test("pending lists the commands oldest first, and run runs the oldest pending command its select matches", async () => {
    const seen = await Effect.runPromise(rehearse(
      three,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Go"))
        const before = yield* rehearsal.pending
        const ran = yield* rehearsal.run((command) => command !== "A")
        const after = yield* rehearsal.pending
        yield* rehearsal.runAll
        return { before, ran, after }
      })
    ))
    expect(seen).toEqual({ before: ["A", "B", "C"], ran: "B", after: ["A", "C"] })
  })

  test("runAll lists in ignored the answers update rejects, and events lists the events in order", async () => {
    const seen = await Effect.runPromise(rehearse(
      three,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Go"))
        yield* rehearsal.runAll
        return { ignored: yield* rehearsal.ignored, events: yield* rehearsal.events }
      })
    ))
    expect(seen).toEqual({ ignored: ["Done", "Done"], events: ["Went", "Finished"] })
  })

  test("a command's answer that no longer applies is ignored, and listed", async () => {
    const ignored = await Effect.runPromise(withStorage(rehearse(
      { ...editor, init: { state: editor.init.state, commands: [{ _tag: "Store", text: "old" }] } },
      Effect.fnUntraced(function*(rehearsal) {
        // Answered while nothing is saving.
        yield* rehearsal.run(isStore)
        return yield* rehearsal.ignored
      })
    )))
    expect(ignored).toEqual([{ _tag: "Saved", text: "old" }])
  })

  // `Saved` applies only while the note is saving: heard while it is not, it no longer applies.
  test("a subscription's message that no longer applies is ignored, and listed", async () => {
    const late: Edit = { _tag: "Saved", text: "late" }
    const played = await Effect.runPromise(withStorage(rehearse(
      editor,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.hear((key) => key === "ping", late)
        return { state: yield* rehearsal.state, ignored: yield* rehearsal.ignored }
      })
    )))
    expect(played).toEqual({ state: editor.init.state, ignored: [late] })
  })

  test("ignored lists the messages of commands and subscriptions that update rejects, in order", async () => {
    const late: Edit = { _tag: "Saved", text: "late" }
    const ignored = await Effect.runPromise(withStorage(rehearse(
      { ...editor, init: { state: editor.init.state, commands: [{ _tag: "Store", text: "old" }] } },
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.hear((key) => key === "ping", late)
        yield* rehearsal.run(isStore)
        return yield* rehearsal.ignored
      })
    )))
    expect(ignored).toEqual([late, { _tag: "Saved", text: "old" }])
  })

  test("a subscription's message is heard while its key is in the state, and fails the test otherwise", async () => {
    const pings = await Effect.runPromise(withStorage(rehearse(
      editor,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.hear((key) => key === "ping", { _tag: "Pinged" })
        return (yield* rehearsal.state).pings
      })
    )))
    expect(pings).toBe(1)
    const failure = await failureOf(rehearse(
      editor,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(typing("milk"))
        yield* rehearsal.send(saving)
        yield* rehearsal.hear((key) => key === "ping", { _tag: "Pinged" })
      })
    ))
    expect(String(failure)).toContain("No key of the current state matches what the test selects: its keys are none")
  })

  test("hear fails the test when select matches more than one key, naming each", async () => {
    // Keys may hold any value a `HashSet` compares, JSON or not.
    const twice = { ...editor, subscriptions: () => ["ping", ["Row", 1n]], listen: () => Channel.never }
    const failure = String(
      await failureOf(rehearse(twice, (rehearsal) => rehearsal.hear(() => true, { _tag: "Pinged" })))
    )
    expect(failure).toContain("More than one key of the current state matches what the test selects: ")
    expect(failure).toContain("ping")
    expect(failure).toContain("[\"Row\",\"1n\"]")
  })

  test("hear takes any message of the program, typed as the whole message, a child's too", async () => {
    type Typed = Readonly<{ _tag: "Typed"; value: string }>
    type Field = Readonly<{ text: string; pings: number }>
    const Field = program<{ state: Field; message: "Pinged" | Typed; key: "ping" }>()
    const field = Field.make({
      init: { state: { text: "", pings: 0 } },
      update: (message) => (state) => ({
        state: message === "Pinged" ? { ...state, pings: state.pings + 1 } : { ...state, text: message.value }
      }),
      subscriptions: () => ["ping" as const],
      listen: () => Channel.never,
      makeModel: (state) => state
    })
    type Form = Readonly<{ name: string; pings: number }>
    const Form = program<{ state: Form; message: "Pinged" | Typed; key: "ping" }>()
    const form = Form.withChildren({ Field: child(field) }).make({
      init: { state: { name: "", pings: 0 } },
      update: (message) => (state) => ({
        state: message === "Pinged" ? { ...state, pings: state.pings + 1 } : { ...state, name: message.value }
      }),
      subscriptions: () => ["ping" as const],
      listen: () => Channel.never,
      makeModel: (state) => state
    })
    const typed = { _tag: "Typed", value: "Ada" } as const
    const heard: ReadonlyArray<MessageOf<typeof form>> = [
      "Pinged",
      { _tag: "Field", message: "Pinged" },
      typed,
      { _tag: "Field", message: typed }
    ]
    const state = await Effect.runPromise(rehearse(
      form,
      Effect.fnUntraced(function*(rehearsal) {
        for (const message of heard) {
          yield* rehearsal.hear(
            // The child's subscription is lifted under its instance, the first the parent started.
            (key) =>
              Equal.equals(
                key,
                typeof message === "object" && message._tag === "Field"
                  ? { _tag: "Field", instance: 1, key: "ping" }
                  : "ping"
              ),
            message
          )
        }
        return yield* rehearsal.state
      })
    ))
    expect(state.own).toEqual({ name: "Ada", pings: 1 })
    expect(Opt.map(state.children.Field, (kept) => kept.state)).toEqual(Opt.some({ text: "Ada", pings: 1 }))
  })

  test("hear takes the key of a child by id, and model is makeModel of the state, a parent's", async () => {
    type Ticks = Readonly<{ ticks: number }>
    const Row = program<{ state: Ticks; message: "Ticked"; key: "ticks" }>()
    const row = Row.make({
      init: { state: { ticks: 0 } },
      update: () => ({ ticks }) => ({ state: { ticks: ticks + 1 } }),
      subscriptions: () => ["ticks" as const],
      listen: () => Channel.never,
      makeModel: ({ ticks }) => ticks
    })
    type Ids = Readonly<{ ids: ReadonlyArray<number> }>
    const List = program<{ state: Ids; message: "Added" }>()
    const list = List.withChildren({ Row: childById(row, { ids: (state) => state.ids }) }).make({
      init: { state: { ids: [7] } },
      update: () => ({ ids }) => ({ state: { ids: [...ids, 8] } }),
      makeModel: (state, children) => state.ids.map((id) => ({ id, ticks: children.Row(id) }))
    })
    // Row 7 starts with the list, its first instance, and row 8 once `Added` lists it, the second: each message of a
    // child's subscription names its instance.
    const eight = (key: unknown) => Equal.equals(key, { _tag: "Row", id: 8, instance: 2, key: "ticks" })
    const ticked: MessageOf<typeof list> = { _tag: "Row", id: 8, instance: 2, message: "Ticked" }
    const { model, state } = await Effect.runPromise(rehearse(
      list,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some<MessageOf<typeof list>>("Added"))
        yield* rehearsal.hear(
          (key) => Equal.equals(key, { _tag: "Row", id: 7, instance: 1, key: "ticks" }),
          { _tag: "Row", id: 7, instance: 1, message: "Ticked" }
        )
        yield* rehearsal.hear(eight, ticked)
        yield* rehearsal.hear(eight, ticked)
        return { model: yield* rehearsal.model, state: yield* rehearsal.state }
      })
    ))
    expect(model).toEqual([{ id: 7, ticks: 1 }, { id: 8, ticks: 2 }])
    expect(model).toEqual(list.makeModel(state))
  })

  test("run and hear select a child alone by its _tag, with no count of its starts", async () => {
    type Clock = Readonly<{ ticks: number; loaded: boolean }>
    const Clock = program<{ state: Clock; message: "Ticked" | "Loaded"; command: "Load"; key: "ticks" }>()
    const clock = Clock.make({
      init: { state: { ticks: 0, loaded: false }, commands: ["Load"] },
      update: (message) => (state) => ({
        state: message === "Ticked" ? { ...state, ticks: state.ticks + 1 } : { ...state, loaded: true }
      }),
      runCommand: () => Effect.succeedSome<"Ticked" | "Loaded">("Loaded"),
      subscriptions: () => ["ticks" as const],
      listen: () => Channel.never,
      makeModel: (state) => state
    })
    type Rounds = Readonly<{ round: number }>
    const App = program<{ state: Rounds; message: "Restarted" }>()
    // Each round starts the clock again, as another instance: `hear` plays the second, then the third.
    const app = App.withChildren({ Clock: child(clock, { key: (state) => state.round }) }).make({
      init: { state: { round: 1 } },
      update: () => ({ round }) => ({ state: { round: round + 1 } }),
      makeModel: (state) => state
    })
    const isClock = (value: unknown) => Predicate.isTagged(value, "Clock")
    const restarted = () => Opt.some<MessageOf<typeof app>>("Restarted")
    const { ran, ticked, state } = await Effect.runPromise(rehearse(
      app,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.run(isClock)
        yield* rehearsal.send(restarted)
        const second = yield* rehearsal.run(isClock)
        yield* rehearsal.hear(isClock, { _tag: "Clock", message: "Ticked" })
        const ticked = (yield* rehearsal.state).children.Clock
        yield* rehearsal.send(restarted)
        const third = yield* rehearsal.run(isClock)
        yield* rehearsal.hear(isClock, { _tag: "Clock", message: "Ticked" })
        return { ran: [second, third], ticked, state: yield* rehearsal.state }
      })
    ))
    expect(ran).toEqual([
      { _tag: "Clock", instance: 2, command: "Load" },
      { _tag: "Clock", instance: 3, command: "Load" }
    ])
    expect(Opt.map(ticked, ({ instance, state }) => ({ instance, state })))
      .toEqual(Opt.some({ instance: 2, state: { ticks: 1, loaded: true } }))
    expect(Opt.map(state.children.Clock, ({ instance, state }) => ({ instance, state })))
      .toEqual(Opt.some({ instance: 3, state: { ticks: 1, loaded: true } }))
  })

  test("hear fails the test when select matches none of the keys listed, naming them", async () => {
    const failure = await failureOf(
      rehearse(editor, (rehearsal) => rehearsal.hear((key) => key === "other", { _tag: "Pinged" }))
    )
    expect(String(failure)).toContain("No key of the current state matches what the test selects: its keys are ping")
  })

  test("hear fails the test with what select throws, as it is", async () => {
    const boom = new Error("boom")
    const failure = await failureOf(rehearse(editor, (rehearsal) =>
      rehearsal.hear(() => {
        throw boom
      }, { _tag: "Pinged" })))
    expect(failure).toBe(boom)
  })

  test("hear gives select each key as the listing that started its subscription gave it, a later equal one aside", async () => {
    // Equal by its name alone: each state lists a new object, which names the count of the state that listed it.
    class Named implements Equal.Equal {
      readonly name: string
      readonly listedAt: number
      constructor(name: string, listedAt: number) {
        this.name = name
        this.listedAt = listedAt
      }
      [Equal.symbol](that: Equal.Equal): boolean {
        return that instanceof Named && that.name === this.name
      }
      [Hash.symbol](): number {
        return Hash.string(this.name)
      }
    }
    type Count = Readonly<{ count: number; pings: number }>
    const counter: Program<{ state: Count; model: Count; message: "Bumped" | "Pinged"; key: Named }> = {
      init: { state: { count: 0, pings: 0 } },
      update: (message) => (state) => ({
        state: message === "Bumped" ? { ...state, count: state.count + 1 } : { ...state, pings: state.pings + 1 }
      }),
      subscriptions: (state) => [new Named("ping", state.count)],
      listen: () => Channel.never,
      makeModel: (state) => state
    }
    const listedAt = (count: number) => (key: unknown) => key instanceof Named && key.listedAt === count
    const { pings, later } = await Effect.runPromise(rehearse(
      counter,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some<"Bumped" | "Pinged">("Bumped"))
        yield* rehearsal.hear(listedAt(0), "Pinged")
        const later = yield* Effect.exit(rehearsal.hear(listedAt(1), "Pinged"))
        return { pings: (yield* rehearsal.state).pings, later }
      })
    ))
    expect(pings).toBe(1)
    expect(Exit.isFailure(later) && String(Cause.squash(later.cause)))
      .toContain("No key of the current state matches what the test selects")
  })

  test("called inside an uninterruptible region, hears, runs a command and ends, its fiber of effects stopped", async () => {
    const state = await Effect.runPromise(withStorage(Effect.uninterruptible(rehearse(
      editor,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.hear((key) => key === "ping", { _tag: "Pinged" })
        yield* rehearsal.send(typing("milk"))
        yield* rehearsal.send(saving)
        yield* rehearsal.run(isStore)
        yield* rehearsal.runAll
        return yield* rehearsal.state
      })
    ))))
    expect(state).toEqual({ text: "milk", isSaving: false, saved: Opt.some("milk"), pings: 1 })
  })

  // A subscription that dies as soon as it runs: a rehearsal that ran it would fail with the defect. Saving takes its
  // key away, and the answer brings it back.
  test("runs no subscription: hear plays its key, as the key goes away and comes back, and nothing it would do happens", async () => {
    const dying: typeof editor = { ...editor, listen: () => Channel.die(new Error("A subscription the rehearsal ran")) }
    const state = await Effect.runPromise(withStorage(rehearse(
      dying,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.hear((key) => key === "ping", { _tag: "Pinged" })
        yield* rehearsal.send(typing("milk"))
        yield* rehearsal.send(saving)
        yield* rehearsal.runAll
        yield* rehearsal.hear((key) => key === "ping", { _tag: "Pinged" })
        return yield* rehearsal.state
      })
    )))
    expect(state).toEqual({ text: "milk", isSaving: false, saved: Opt.some("milk"), pings: 2 })
  })

  // A child's subscription is run through its parent's `listen`, under the child's key: a rehearsal that ran it would
  // call the child's `listen`.
  test("runs no subscription of a child: hear plays its key, and its listen is never called", async () => {
    const called: Array<string> = []
    type Field = Readonly<{ pings: number }>
    const Field = program<{ state: Field; message: "Pinged"; key: "ping" }>()
    const field = Field.make({
      init: { state: { pings: 0 } },
      update: () => ({ pings }) => ({ state: { pings: pings + 1 } }),
      subscriptions: () => ["ping" as const],
      listen: () => {
        called.push("listen")
        return Channel.die(new Error("A subscription of a child the rehearsal ran"))
      },
      makeModel: (state) => state
    })
    const Form = program<{ state: object }>()
    const form = Form.withChildren({ Field: child(field) }).make({ init: { state: {} }, makeModel: () => null })
    const state = await Effect.runPromise(rehearse(
      form,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.hear((key) => Equal.equals(key, { _tag: "Field", instance: 1, key: "ping" }), {
          _tag: "Field",
          message: "Pinged"
        })
        return yield* rehearsal.state
      })
    ))
    expect(Opt.map(state.children.Field, (kept) => kept.state)).toEqual(Opt.some({ pings: 1 }))
    expect(called).toEqual([])
  })

  describe("fails the test", () => {
    test("when the model does not show what the test sends", async () => {
      expect(String(await failureOf(rehearse(editor, (rehearsal) => rehearsal.send(saving)))))
        .toContain("does not show")
    })

    test("when update rejects what the model of the same state shows: a control that does nothing", async () => {
      expect(String(await failureOf(rehearse(editor, (rehearsal) => rehearsal.send(typing("a\nb"))))))
        .toContain("a control that does nothing")
      // A tap on a model drawn before is a message applied to a later state: `send` is not the way to test it.
      const failure = await failureOf(rehearse(
        editor,
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.send(typing("milk"))
          const written = yield* rehearsal.model
          yield* rehearsal.send(saving)
          yield* rehearsal.send(() => saving(written))
        })
      ))
      expect(String(failure)).toContain("test it with applyAll")
    })

    test("when no pending command matches", async () => {
      expect(String(await failureOf(rehearse(editor, (rehearsal) => rehearsal.run(isStore)))))
        .toContain("No pending command matches (pending: none)")
    })

    test("when a command is still pending at the end, since its answer would still arrive", async () => {
      const failure = await failureOf(rehearse(
        editor,
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.send(typing("milk"))
          yield* rehearsal.send(saving)
        })
      ))
      expect(String(failure)).toContain("Commands still pending when the scenario ended: Store")
    })

    // Commands cannot be cancelled: in the run, a command once started still answers.
    test("when a run interrupted while its command runs leaves the command unanswered", async () => {
      const started = Deferred.makeUnsafe<void>()
      const failure = await failureOf(rehearse(
        { ...editor, runCommand: () => Effect.andThen(Deferred.succeed(started, undefined), Effect.never) },
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.send(typing("milk"))
          yield* rehearsal.send(saving)
          const running = yield* Effect.forkChild(rehearsal.run(isStore))
          yield* Deferred.await(started)
          yield* Fiber.interrupt(running)
        })
      ))
      expect(String(failure)).toContain("Commands whose run was interrupted before they answered: Store")
    })

    test("when a command is still under way at the end, since its answer would still arrive", async () => {
      const started = Deferred.makeUnsafe<void>()
      const failure = await failureOf(rehearse(
        { ...editor, runCommand: () => Effect.andThen(Deferred.succeed(started, undefined), Effect.never) },
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.send(typing("milk"))
          yield* rehearsal.send(saving)
          yield* Effect.forkChild(rehearsal.run(isStore))
          yield* Deferred.await(started)
        })
      ))
      expect(String(failure)).toContain("Commands still under way when the scenario ended: Store")
    })
  })
})

// The run applies each message whole, in one thunk, whoever sent it, and its effects in one fiber: so does `rehearse`,
// however the fibers of the test's, and whoever runs it, interleave and interrupt.
describe("rehearse, under fibers of the test's and of whoever runs it", () => {
  type Gated = Readonly<{ listening: boolean; count: number }>
  const defectsOf = (exit: Exit.Exit<unknown>) =>
    Exit.isFailure(exit) ? exit.cause.reasons.flatMap((reason) => Cause.isDieReason(reason) ? [reason.defect] : []) : []

  // `Go` starts `Answer`, a command that runs `command`.
  type Still = Readonly<{ still: true }>
  const answering = (
    command: Effect.Effect<Opt.Option<"Go">, never, Scope.Scope>
  ): Program<{ state: Still; model: Still; message: "Go"; command: "Answer"; commandServices: Scope.Scope }> => ({
    init: { state: { still: true } },
    update: () => (state) => ({ state, commands: ["Answer"] }),
    runCommand: () => command,
    subscriptions: () => [],
    makeModel: (state) => state
  })

  // `Go` counts, raises `Went` and starts `Note`, which answers nothing. A `send` forked on the scenario's stack has
  // applied its message and waits for its job, which the fiber of effects does in a task of its own, as the fork
  // returns.
  type Tally = Readonly<{ count: number }>
  const tallied: Program<{ state: Tally; model: Tally; message: "Go"; command: "Note"; event: "Went"; key: "k" }> = {
    init: { state: { count: 0 } },
    update: () => ({ count }) => ({ state: { count: count + 1 }, commands: ["Note"], events: ["Went"] }),
    runCommand: () => Effect.succeedNone,
    subscriptions: () => ["k" as const],
    listen: () => Channel.never,
    makeModel: (state) => state
  }

  test("a message shows in state, model and events at once, and one sent meanwhile is selected on the state it makes", async () => {
    const seen = await Effect.runPromise(rehearse(
      tallied,
      Effect.fnUntraced(function*(rehearsal) {
        const first = yield* Effect.forkChild(rehearsal.send(() => Opt.some<"Go">("Go")), { startImmediately: true })
        const meanwhile = {
          state: yield* rehearsal.state,
          model: yield* rehearsal.model,
          events: yield* rehearsal.events
        }
        const selected: Array<number> = []
        yield* rehearsal.send(({ count }) => {
          selected.push(count)
          return Opt.some<"Go">("Go")
        })
        yield* Fiber.join(first)
        yield* rehearsal.runAll
        return { meanwhile, selected, state: yield* rehearsal.state }
      })
    ))
    expect(seen).toEqual({
      meanwhile: { state: { count: 1 }, model: { count: 1 }, events: ["Went"] },
      selected: [1],
      state: { count: 2 }
    })
  })

  test("a message applies whole, its commands included, though the fiber that sent it is interrupted meanwhile", async () => {
    const seen = await Effect.runPromise(rehearse(
      tallied,
      Effect.fnUntraced(function*(rehearsal) {
        const sent = yield* Effect.forkChild(rehearsal.send(() => Opt.some<"Go">("Go")), { startImmediately: true })
        yield* Fiber.interrupt(sent)
        const state = yield* rehearsal.state
        const heard = yield* Effect.forkChild(rehearsal.hear((key) => key === "k", "Go"), { startImmediately: true })
        yield* Fiber.interrupt(heard)
        const afterHeard = yield* rehearsal.state
        // Their jobs come before that of a later message, which this call waits for.
        yield* rehearsal.send(() => Opt.some<"Go">("Go"))
        const pending = yield* rehearsal.pending
        yield* rehearsal.runAll
        return { state, afterHeard, pending, events: yield* rehearsal.events }
      })
    ))
    expect(seen).toEqual({
      state: { count: 1 },
      afterHeard: { count: 2 },
      pending: ["Note", "Note", "Note"],
      events: ["Went", "Went", "Went"]
    })
  })

  // A defect of the program fails the rehearsal as it ends the run, whichever fiber of the test's it reached: had it
  // reached only the fiber that ran the command, one the scenario does not join would lose it, and the rehearsal would
  // succeed where the run dies.
  test("a defect of a command fails it, in a fiber of the test's that nobody joins", async () => {
    const exit = await Effect.runPromiseExit(rehearse(
      answering(Effect.die("command")),
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Go"))
        // Awaited, never joined: what the call ends with does not reach the scenario.
        yield* Fiber.await(yield* Effect.forkChild(rehearsal.run(() => true)))
      })
    ))
    expect(defectsOf(exit).map((defect) => defect instanceof ProgramDefect && [defect.where, defect.cause])).toEqual([
      ["command", "command"]
    ])
  })

  // Counts each message; `Boom` makes `update` throw, and `Go` starts `Dies`, a command that dies.
  type Counted = "Tick" | "Boom" | "Go"
  const counting: Program<{ state: Gated; model: Gated; message: Counted; command: "Dies"; key: "k" }> = {
    init: { state: { listening: true, count: 0 } },
    update: (message) => (state) => {
      if (message === "Boom") throw new Error("boom")
      return message === "Go" ? { state, commands: ["Dies"] } : { state: { ...state, count: state.count + 1 } }
    },
    runCommand: () => Effect.die("late"),
    subscriptions: () => ["k" as const],
    listen: () => Channel.never,
    makeModel: (state) => state
  }

  // Nothing happens in a run that died: what the test asks the program for after a defect fails with it, though the
  // defect reached none of those calls, and what it reads of the state stays readable. No call applies anything: a
  // `hear` under a key nothing listens under fails with the defect, never with the key it did not look up.
  test("after a defect of the program, what the test asks for fails with it, and the state is still read", async () => {
    let after: Opt.Option<
      Readonly<{ sent: Exit.Exit<void>; heard: Exit.Exit<void>; model: Exit.Exit<Gated>; count: number }>
    > = Opt.none()
    const exit = await Effect.runPromiseExit(rehearse(
      counting,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Go"))
        yield* Effect.exit(rehearsal.run(() => true))
        after = Opt.some({
          sent: yield* Effect.exit(rehearsal.send(() => Opt.some("Tick"))),
          heard: yield* Effect.exit(rehearsal.hear((key) => key === "nobody", "Tick")),
          model: yield* Effect.exit(rehearsal.model),
          count: (yield* rehearsal.state).count
        })
      })
    ))
    const [died] = defectsOf(exit)
    expect(died).toBeInstanceOf(ProgramDefect)
    expect(
      Opt.map(after, ({ sent, heard, model, count }) => [defectsOf(sent), defectsOf(heard), defectsOf(model), count])
    ).toEqual(Opt.some([[died], [died], [died], 0]))
  })

  // Every call that asks the program for something fails with the defect, none of them already waiting; what the test
  // reads of the state keeps what the steps before the defect made: a command owed, an event, an answer ignored.
  test("after a defect, send, run, runAll, hear and model fail with it, and state, pending, events and ignored stay readable", async () => {
    type Entry = "Go" | "Late" | "Boom"
    const entered: Program<
      { state: Gated; model: Gated; message: Entry; command: "Answer"; event: "Went"; key: "k" }
    > = {
      init: { state: { listening: true, count: 0 } },
      update: (message) => (state) => {
        if (message === "Boom") throw new Error("boom")
        return message === "Go"
          ? { state: { ...state, count: state.count + 1 }, commands: ["Answer"], events: ["Went"] }
          : reject
      },
      runCommand: () => Effect.succeedNone,
      subscriptions: () => ["k" as const],
      listen: () => Channel.never,
      makeModel: (state) => state
    }
    let after: Opt.Option<
      Readonly<{
        calls: ReadonlyArray<Exit.Exit<unknown>>
        read: Readonly<{
          state: Gated
          pending: ReadonlyArray<"Answer">
          events: ReadonlyArray<"Went">
          ignored: ReadonlyArray<Entry>
        }>
      }>
    > = Opt.none()
    const exit = await Effect.runPromiseExit(rehearse(
      entered,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Go"))
        yield* rehearsal.hear((key) => key === "k", "Late")
        yield* Effect.exit(rehearsal.send(() => Opt.some("Boom")))
        after = Opt.some({
          calls: [
            yield* Effect.exit(rehearsal.send(() => Opt.some("Go"))),
            yield* Effect.exit(rehearsal.run(() => true)),
            yield* Effect.exit(rehearsal.runAll),
            yield* Effect.exit(rehearsal.hear((key) => key === "k", "Go")),
            yield* Effect.exit(rehearsal.model)
          ],
          read: {
            state: yield* rehearsal.state,
            pending: yield* rehearsal.pending,
            events: yield* rehearsal.events,
            ignored: yield* rehearsal.ignored
          }
        })
      })
    ))
    const [died] = defectsOf(exit)
    expect(died instanceof ProgramDefect && died.where).toBe("update")
    expect(Opt.map(after, ({ calls, read }) => ({ calls: calls.map(defectsOf), read }))).toEqual(Opt.some({
      calls: Array.from({ length: 5 }, () => [died]),
      read: { state: { listening: true, count: 1 }, pending: ["Answer"], events: ["Went"], ignored: ["Late"] }
    }))
  })

  // A test that asserts a defect wraps `rehearse`, never the call: caught by the scenario, it fails the rehearsal at
  // the end all the same, first in its cause, before what the scenario ended with.
  test("a defect the scenario catches fails it all the same, first, and once", async () => {
    const caught = await Effect.runPromiseExit(
      rehearse(
        counting,
        (rehearsal) => Effect.exit(rehearsal.send(() => Opt.some("Boom"))).pipe(Effect.andThen(Effect.die("after")))
      )
    )
    const kept = await Effect.runPromiseExit(
      rehearse(counting, (rehearsal) => rehearsal.send(() => Opt.some("Boom")))
    )
    const [died, ...rest] = defectsOf(caught)
    expect(died instanceof ProgramDefect && died.where).toBe("update")
    expect(rest).toEqual(["after"])
    expect(defectsOf(kept)).toHaveLength(1)
  })

  // An interruption by the scenario is no defect, but what the interrupted command releases may die: that defect is
  // the rehearsal's, and the rehearsal that died of it checks nothing more.
  test("a defect of what a command the scenario interrupts releases fails it, alone", async () => {
    const acquired = Deferred.makeUnsafe<void>()
    const exit = await Effect.runPromiseExit(rehearse(
      answering(
        Effect.acquireRelease(Effect.void, () => Effect.die("release")).pipe(
          Effect.andThen(Deferred.succeed(acquired, undefined)),
          Effect.andThen(Effect.never)
        )
      ),
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Go"))
        const running = yield* Effect.forkChild(rehearsal.run(() => true))
        yield* Deferred.await(acquired)
        yield* Fiber.interrupt(running)
      })
    ))
    const defects = defectsOf(exit)
    expect(defects.map((defect) => defect instanceof ProgramDefect && [defect.where, defect.cause])).toEqual([
      ["command", "release"]
    ])
  })
})

describe("rehearse, while a fiber of the test's waits for what only the end of the program gives", () => {
  // `Go` starts `Dies`, a command that dies once `Waits` has started, and `Waits`, one that never answers; every other
  // message counts.
  type Counter = Readonly<{ count: number }>
  type Waited = "Tick" | "Go"
  const waiting = (): Program<{ state: Counter; model: Counter; message: Waited; command: "Dies" | "Waits" }> => {
    const waited = Deferred.makeUnsafe<void>()
    return {
      init: { state: { count: 0 } },
      update: (message) => ({ count }) =>
        message === "Go" ? { state: { count }, commands: ["Dies", "Waits"] } : { state: { count: count + 1 } },
      runCommand: (command) =>
        command === "Dies"
          ? Effect.andThen(Deferred.await(waited), Effect.die("boom"))
          : Effect.andThen(Deferred.succeed(waited, undefined), Effect.never),
      subscriptions: () => [],
      makeModel: (state) => state
    }
  }

  // What the rehearsal ended with, or `hung` when it had not ended after a second.
  const outcomeOf = <A, E>(rehearsal: Effect.Effect<A, E>) =>
    Effect.runPromise(
      Effect.map(Effect.timeoutOption(Effect.exit(rehearsal), "1 second"), Opt.getOrElse(() => "hung" as const))
    )

  const whereDied = (outcome: Exit.Exit<unknown, unknown> | "hung") =>
    outcome === "hung"
      ? "hung"
      : Exit.isFailure(outcome)
      ? outcome.cause.reasons.flatMap((reason) =>
        Cause.isDieReason(reason) && reason.defect instanceof ProgramDefect ? [reason.defect.where] : []
      )
      : []

  // The run dies as soon as one of its fibers dies, and interrupts what still waits: a call of the test's that waits
  // for a message nothing will send ends with the defect, or the rehearsal never ends where the run has died.
  test("a run waiting for its command fails as soon as another fiber of the test's dies", async () => {
    const outcome = await outcomeOf(rehearse(
      waiting(),
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Go"))
        yield* Effect.forkChild(rehearsal.run((command) => command === "Dies"))
        yield* rehearsal.run((command) => command === "Waits")
      })
    ))
    expect(whereDied(outcome)).toEqual(["command"])
  })

  // A defect stops the program at once, as it ends the run, while the scenario goes on: the command under way is
  // released then, not once the scenario has returned, so a scenario that waits for that release ends.
  test("a defect of the program releases a command under way at once, while the scenario goes on", async () => {
    type Still = Readonly<{ still: true }>
    const started = Deferred.makeUnsafe<void>()
    const released = Deferred.makeUnsafe<void>()
    // `Go` starts `Hold`, a command that never answers and releases what it holds once stopped; `Boom` makes `update`
    // throw.
    const holding: Program<
      { state: Still; model: Still; message: "Go" | "Boom"; command: "Hold"; commandServices: Scope.Scope }
    > = {
      init: { state: { still: true } },
      update: (message) => (state) => {
        if (message === "Boom") throw new Error("boom")
        return { state, commands: ["Hold"] }
      },
      runCommand: () =>
        Effect.acquireRelease(Effect.void, () => Deferred.succeed(released, undefined)).pipe(
          Effect.andThen(Deferred.succeed(started, undefined)),
          Effect.andThen(Effect.never)
        ),
      subscriptions: () => [],
      makeModel: (state) => state
    }
    const outcome = await outcomeOf(rehearse(
      holding,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Go"))
        yield* Effect.forkChild(rehearsal.run(() => true))
        yield* Deferred.await(started)
        yield* Effect.exit(rehearsal.send(() => Opt.some("Boom")))
        yield* Deferred.await(released)
      })
    ))
    expect(whereDied(outcome)).toEqual(["update"])
  })
})

describe("rehearse, as the release of what died lets another fiber die", () => {
  // Dies of `first`, then releases, which lets `second` die; uninterruptible, so that the end of the rehearsal, which
  // `first` starts, lets it.
  const diesThenReleases = (released: Deferred.Deferred<void>) =>
    Effect.addFinalizer(() => Deferred.succeed(released, undefined)).pipe(
      Effect.andThen(Effect.yieldNow),
      Effect.andThen(Effect.die("first"))
    )
  const diesOnceReleased = (released: Deferred.Deferred<void>) =>
    Effect.uninterruptible(Deferred.await(released).pipe(Effect.andThen(Effect.die("second"))))

  type Still = Readonly<{ still: true }>
  // `First` dies of `first`; `Second`, of `second`.
  const ordered = (
    released: Deferred.Deferred<void>
  ): Program<
    { state: Still; model: Still; message: "Heard"; command: "First" | "Second"; commandServices: Scope.Scope }
  > => ({
    init: { state: { still: true }, commands: ["First", "Second"] },
    update: () => (state) => ({ state }),
    runCommand: (command) => command === "First" ? diesThenReleases(released) : diesOnceReleased(released),
    subscriptions: () => [],
    makeModel: (state) => state
  })

  const defectsOf = (exit: Exit.Exit<unknown, unknown>) =>
    Exit.isFailure(exit)
      ? exit.cause.reasons.flatMap((reason) =>
        Cause.isDieReason(reason) && reason.defect instanceof ProgramDefect ? [reason.defect.cause] : []
      )
      : []

  test("a command that dies before another, which its release lets die, fails it first", async () => {
    const exit = await Effect.runPromiseExit(Effect.gen(function*() {
      const released = yield* Deferred.make<void>()
      return yield* rehearse(
        ordered(released),
        Effect.fnUntraced(function*(rehearsal) {
          // Started on this stack, the run has started its command once the fork returns.
          yield* Effect.forkChild(rehearsal.run((command) => command === "Second"), { startImmediately: true })
          yield* rehearsal.run((command) => command === "First")
        })
      )
    }))
    expect(defectsOf(exit)).toEqual(["first", "second"])
  })

  // `run` loses its race with the death of its own command, and interrupts it while it still releases what it holds:
  // the race waits for that release, which then dies too.
  const diesThenDiesInItsRelease = Effect.addFinalizer(() =>
    Effect.sleep("20 millis").pipe(Effect.andThen(Effect.die("release")))
  ).pipe(Effect.andThen(Effect.die("first")))

  test("a run whose command dies, then dies again as it slowly releases, fails with both", async () => {
    const exit = await Effect.runPromiseExit(rehearse(
      {
        init: { state: { still: true }, commands: ["First"] },
        update: () => (state: Still) => ({ state }),
        runCommand: () => diesThenDiesInItsRelease,
        subscriptions: () => [],
        makeModel: (state: Still) => state
      },
      (rehearsal) => rehearsal.run(() => true)
    ))
    expect(defectsOf(exit)).toEqual(["first", "release"])
  })

  // The scenario catches the defect `run` fails with and hands it to the program, whose other command, interrupted
  // as the rehearsal dies, dies with that very defect as it releases: its own, a second one, though the same object
  // is already among the defects.
  test("a release that dies with a defect already recorded elsewhere fails it with a second one", async () => {
    let caught: unknown
    const exit = await Effect.runPromiseExit(Effect.gen(function*() {
      const handed = yield* Deferred.make<void>()
      const holding = yield* Deferred.make<void>()
      const program: Program<{
        state: Still
        model: Still
        message: "Done"
        command: "Held" | "Dies"
        commandServices: Scope.Scope
      }> = {
        init: { state: { still: true }, commands: ["Held", "Dies"] },
        update: () => (state) => ({ state }),
        runCommand: (command) =>
          command === "Held"
            ? Effect.addFinalizer(() =>
              Deferred.await(handed).pipe(Effect.andThen(Effect.suspend(() => Effect.die(caught))))
            ).pipe(Effect.andThen(Deferred.succeed(holding, undefined)), Effect.andThen(Effect.never))
            : Effect.die("first"),
        subscriptions: () => [],
        makeModel: (state) => state
      }
      return yield* rehearse(
        program,
        Effect.fnUntraced(function*(rehearsal) {
          yield* Effect.forkChild(rehearsal.run((command) => command === "Held"))
          yield* Deferred.await(holding)
          const failed = yield* Effect.exit(rehearsal.run((command) => command === "Dies"))
          caught = Exit.isFailure(failed)
            ? failed.cause.reasons.find(Cause.isDieReason)?.defect
            : undefined
          yield* Deferred.succeed(handed, undefined)
        })
      )
    }))
    expect(caught).toBeInstanceOf(ProgramDefect)
    expect(defectsOf(exit)).toEqual(["first", caught])
  })
})

describe("rehearse after the first defect", () => {
  // The order no yield of the scheduler needs: a command that the test's `select` runs dies at once, its fiber started
  // as it is forked, before `update`. The end that the death begins is marked at once, the run already waiting for a
  // death, and the thunk that applies the message checks the end and the register both.
  test("send calls no update once a command run in its select has died", async () => {
    type Count = Readonly<{ n: number }>
    let late = 0
    let died = false
    const program: Program<{ state: Count; model: Count; message: "Go"; command: "Die" }> = {
      init: { state: { n: 0 }, commands: ["Die"] },
      update: () => ({ n }) => {
        if (died) late += 1
        return { state: { n: n + 1 } }
      },
      runCommand: () => Effect.die("boom"),
      subscriptions: () => [],
      makeModel: (state) => state
    }
    const exit = await Effect.runPromiseExit(rehearse(program, (rehearsal) =>
      rehearsal.send(() => {
        died = Exit.isFailure(Effect.runSync(Effect.exit(rehearsal.run(() => true))))
        return Opt.some("Go")
      })))
    expect(died).toBe(true)
    expect(late).toBe(0)
    expect(Exit.isFailure(exit)).toBe(true)
  })

  // `run` checks the register and the end, takes its command and calls `runCommand` in one thunk, with no check in
  // front of it: a run that follows the death reaches the checks with no schedule, and leaves its command pending.
  test("run calls no runCommand once a command has died", async () => {
    type Count = Readonly<{ n: number }>
    let died = false
    let late = 0
    let left: ReadonlyArray<"Die" | "Start"> = []
    const program: Program<{ state: Count; model: Count; message: "Go"; command: "Die" | "Start" }> = {
      init: { state: { n: 0 }, commands: ["Die", "Start"] },
      update: () => (state) => ({ state }),
      runCommand: (command) => {
        if (died) late += 1
        return command === "Die" ? Effect.die("boom") : Effect.succeedNone
      },
      subscriptions: () => [],
      makeModel: (state) => state
    }
    const exit = await Effect.runPromiseExit(rehearse(
      program,
      Effect.fnUntraced(function*(rehearsal) {
        died = Exit.isFailure(yield* Effect.exit(rehearsal.run((command) => command === "Die")))
        yield* Effect.exit(rehearsal.run((command) => command === "Start"))
        left = yield* rehearsal.pending
      })
    ))
    expect(died).toBe(true)
    expect(late).toBe(0)
    expect(left).toEqual(["Start"])
    expect(Exit.isFailure(exit)).toBe(true)
  })

  // `Bad` makes a state whose subscriptions are a defect, and owes `Note`.
  test("a state whose subscriptions are a defect owes no command", async () => {
    type Marked = Readonly<{ bad: boolean }>
    const program: Program<{ state: Marked; model: Marked; message: "Bad"; command: "Note"; key: "a" }> = {
      init: { state: { bad: false } },
      update: () => () => ({ state: { bad: true }, commands: ["Note"] }),
      runCommand: () => Effect.succeedNone,
      subscriptions: ({ bad }) => {
        if (bad) throw new Error("bad")
        return ["a" as const]
      },
      listen: () => Channel.never,
      makeModel: (state) => state
    }
    let pending: ReadonlyArray<"Note"> = ["Note"]
    const exit = await Effect.runPromiseExit(rehearse(
      program,
      Effect.fnUntraced(function*(rehearsal) {
        yield* Effect.exit(rehearsal.send(() => Opt.some<"Bad">("Bad")))
        pending = yield* rehearsal.pending
      })
    ))
    expect(Exit.isFailure(exit)).toBe(true)
    expect(pending).toEqual([])
  })
})

// A release that interrupts itself after its command died is a second defect, as in the run ("a release that
// interrupts itself", `run.test.ts`): never a bare interruption in the cause.
const quitting = "rehearse fails on a release that interrupts itself after its command died, with two defects"

test(quitting, async () => {
  type Still = Readonly<{ still: boolean }>
  const exit = await Effect.runPromiseExit(rehearse(
    {
      init: { state: { still: true }, commands: ["Boom"] },
      update: () => (state: Still) => ({ state }),
      runCommand: () => Effect.addFinalizer(() => Effect.interrupt).pipe(Effect.andThen(Effect.die("boom"))),
      subscriptions: () => [],
      makeModel: (state: Still) => state
    },
    (rehearsal) => rehearsal.run(() => true)
  ))
  const said = Exit.isFailure(exit)
    ? exit.cause.reasons.map((reason) =>
      Cause.isDieReason(reason) && reason.defect instanceof ProgramDefect
        ? reason.defect.cause instanceof Error ? reason.defect.cause.message : reason.defect.cause
        : reason._tag
    )
    : []
  expect(said).toEqual(["boom", "It was interrupted by the program, which only the run may do"])
})

// Found by the sixth premise review of November 2026: the end of the rehearsal stops its fiber of effects, but not the
// calls of `run` in fibers of the test's that the scenario does not join, which go on while it ends and after it. The
// ledger is read only once the end has waited for every release.
describe("rehearse, as a fiber of the test's runs a command while it ends", () => {
  type Count = Readonly<{ count: number }>
  type Counted = "Go" | "Tick" | "Answered"

  // The rehearsal has ended, failing on its pending command, when a fiber the scenario did not join asks to run it:
  // nothing is left to apply its answer. The call is recorded, not the effect, which a scope already closed would not
  // run.
  test("a run made once the rehearsal has ended calls no runCommand", async () => {
    const ran: Array<"Answer"> = []
    await Effect.runPromise(Effect.gen(function*() {
      const ended = yield* Deferred.make<void>()
      let late: Fiber.Fiber<unknown, unknown> | undefined
      const program: Program<{ state: Count; model: Count; message: Counted; command: "Answer" }> = {
        init: { state: { count: 0 }, commands: ["Answer"] },
        update: () => ({ count }) => ({ state: { count: count + 1 } }),
        runCommand: (command) => {
          ran.push(command)
          return Effect.succeedSome<Counted>("Answered")
        },
        subscriptions: () => [],
        makeModel: (state) => state
      }
      yield* Effect.exit(rehearse(
        program,
        Effect.fnUntraced(function*(rehearsal) {
          late = yield* Effect.forkChild(Effect.andThen(Deferred.await(ended), rehearsal.run(() => true)))
        })
      ))
      yield* Deferred.succeed(ended, undefined)
      if (late !== undefined) yield* Fiber.await(late)
    }))
    expect(ran).toEqual([])
  })
})

// Found by the sixth premise review of November 2026. `run` takes what its command gives inside `restore`, in a child
// fiber of `Effect.raceFirst` (`orDead`), and once gave it to the loop only once the call resumed: an interruption that
// reached the call in between found nothing to hold it. Each runs under prioritized schedules, and a failure names its
// seed.
// What holds them now are regions that hold no code of the program, so these are alarms of the search, and no
// mutation names them ("one thunk" in `docs/invariants.md`).
describe("rehearse, as a call is interrupted between what it took and its job", () => {
  type Answering = Readonly<{ answered: boolean }>
  type Answered = "Answered" | "Noop"
  // The command answers once `gate` opens; a fiber opens it and interrupts the `run`, wherever the schedule lets it.
  // `Noop` returns once the job of whatever the `run` gave is done, so that the state read is the one it left.
  const interrupted = Effect.gen(function*() {
    const gate = yield* Deferred.make<void>()
    const seen: Array<"called" | "started" | "answered"> = []
    const program: Program<{ state: Answering; model: Answering; message: Answered; command: "Answer" }> = {
      init: { state: { answered: false }, commands: ["Answer"] },
      update: (message) => (state) => message === "Noop" ? { state } : { state: { answered: true } },
      runCommand: () => {
        seen.push("called")
        return Effect.sync(() => seen.push("started")).pipe(
          Effect.andThen(Deferred.await(gate)),
          Effect.andThen(Effect.sync(() => seen.push("answered"))),
          Effect.as(Opt.some<Answered>("Answered"))
        )
      },
      subscriptions: () => [],
      makeModel: (state) => state
    }
    let answered = false
    const exit = yield* Effect.exit(rehearse(
      program,
      Effect.fnUntraced(function*(rehearsal) {
        const running = yield* Effect.forkChild(rehearsal.run(() => true))
        const interrupting = yield* Effect.forkChild(
          Effect.andThen(Deferred.succeed(gate, undefined), Fiber.interrupt(running))
        )
        yield* Fiber.await(running)
        yield* Fiber.await(interrupting)
        yield* rehearsal.send(() => Opt.some("Noop"))
        answered = (yield* rehearsal.state).answered
        return answered
      })
    ))
    const cancelled = Exit.isFailure(exit) && Cause.pretty(exit.cause).includes("interrupted before they answered")
    return { seen, unanswered: Exit.isSuccess(exit) && !exit.value, answeredAndCancelled: answered && cancelled }
  })

  const runs = { runs: 1000, depth: 3, first: 1 } as const

  // The command has answered when the interruption reaches the call: its answer is given to nobody, and it is
  // neither under way nor cancelled.
  test("a run interrupted once its command has answered applies the answer, or fails the rehearsal", () => {
    prioritizedSchedules(interrupted, runs, (exit) => {
      if (Exit.isFailure(exit)) throw new Error(Cause.pretty(exit.cause))
      expect(exit.value.unanswered && exit.value.seen.includes("answered")).toBe(false)
    })
  }, Infinity)

  // `runCommand` has been called, and its effect has not begun when the interruption reaches the call: the release of
  // the call cancels the command before it stops the fiber that would run it, so the command is never left
  // unanswered and uncancelled.
  test("a run interrupted before the effect of its command begins fails the rehearsal", () => {
    prioritizedSchedules(interrupted, runs, (exit) => {
      if (Exit.isFailure(exit)) throw new Error(Cause.pretty(exit.cause))
      expect(exit.value.unanswered && !exit.value.seen.includes("started")).toBe(false)
    })
  }, Infinity)

  // The interruption reaches the call as the command answers: the answer is applied, or the command is cancelled,
  // never both.
  test("a run interrupted as its command answers applies the answer or reports it cancelled, never both", () => {
    prioritizedSchedules(interrupted, runs, (exit) => {
      if (Exit.isFailure(exit)) throw new Error(Cause.pretty(exit.cause))
      expect(exit.value.answeredAndCancelled).toBe(false)
    })
  }, Infinity)
})

// `Stage.play` reads the commands under way in the thunk that marks the end (`end` of the engine, given the read): a
// fiber that ran between the two could answer a command, refused as the end is marked, and settle it before the read,
// neither applied nor reported. A `run` forked and not joined, as the tutorial warns against, leaves its command under
// way as the scenario returns: the rehearsal fails on it, or on the command its answer started. The command's fiber is
// ready as the scenario returns (`Effect.yieldNow` after its gate), and a preemption of the scenario's fiber lets it
// run, as Effect's budget of operations does.
describe("rehearse, as its end is marked while a command left under way answers", () => {
  type Answering = Readonly<{ answered: boolean }>
  const left = Effect.gen(function*() {
    const gate = yield* Deferred.make<void>()
    const started = yield* Deferred.make<void>()
    const program: Program<{ state: Answering; model: Answering; message: "Answered"; command: "Answer" | "Next" }> = {
      init: { state: { answered: false }, commands: ["Answer"] },
      update: () => () => ({ state: { answered: true }, commands: ["Next"] }),
      runCommand: (command) =>
        command === "Answer"
          ? Deferred.succeed(started, undefined).pipe(
            Effect.andThen(Deferred.await(gate)),
            Effect.andThen(Effect.yieldNow),
            Effect.as(Opt.some<"Answered">("Answered"))
          )
          : Effect.succeedNone,
      subscriptions: () => [],
      makeModel: (state) => state
    }
    return yield* Effect.exit(rehearse(
      program,
      Effect.fnUntraced(function*(rehearsal) {
        yield* Effect.forkChild(rehearsal.run((command) => command === "Answer"))
        yield* Deferred.await(started)
        yield* Deferred.succeed(gate, undefined)
      })
    ))
  })

  test("a command under way as the scenario returns fails the rehearsal, and its answer is no defect", () => {
    prioritizedSchedules(left, { runs: 1000, depth: 3, first: 1 }, (exit) => {
      if (Exit.isFailure(exit)) throw new Error(Cause.pretty(exit.cause))
      const rehearsed = exit.value
      expect(Exit.isFailure(rehearsed)).toBe(true)
      expect(
        Exit.isFailure(rehearsed)
          && rehearsed.cause.reasons.some((reason) =>
            Cause.isDieReason(reason) && reason.defect instanceof ProgramDefect
          )
      ).toBe(false)
    })
  }, Infinity)
})

// Found by the premise review of the testing tools of 2 December 2026. A `run` waits for its command's fiber. Where
// the command answers once the end is marked, before the end stops that fiber, the stage refuses the answer
// (`submit`), and the fiber ends with nothing to do: `answered` reads a fiber that succeeded as one whose answer was
// applied, and the call returns the command, its answer applied by nobody. The rehearsal fails all the same, on the
// command under way as the end was marked, or with the defect: what is wrong is the call, which "Rehearsal" says is
// interrupted where it still waits as the rehearsal ends, and fails with the defect where it waits for its command as
// the program dies. Effect's own scheduler reaches neither, so these are alarms of the search.
describe("rehearse, as a run's command answers once the end is marked", () => {
  type Answering = Readonly<{ answered: boolean }>
  type Answer = "Answered" | "Boom"
  // `Answer` answers a turn after `gate` opens; `Boom` makes `update` throw.
  const answering = (
    gate: Deferred.Deferred<void>,
    started: Deferred.Deferred<void>
  ): Program<{ state: Answering; model: Answering; message: Answer; command: "Answer" }> => ({
    init: { state: { answered: false }, commands: ["Answer"] },
    update: (message) => () => {
      if (message === "Boom") throw new Error("boom")
      return { state: { answered: true } }
    },
    runCommand: () =>
      Deferred.succeed(started, undefined).pipe(
        Effect.andThen(Deferred.await(gate)),
        Effect.andThen(Effect.yieldNow),
        Effect.as(Opt.some<Answer>("Answered"))
      ),
    subscriptions: () => [],
    makeModel: (state) => state
  })
  // What the `run` ended with, and whether its answer was applied, once the rehearsal has ended.
  const played = (
    scenario: (
      rehearsal: Rehearsal<Answering, Answering, Answer, "Answer">,
      opened: Effect.Effect<void>
    ) => Effect.Effect<Fiber.Fiber<"Answer">>
  ) =>
    Effect.gen(function*() {
      const gate = yield* Deferred.make<void>()
      const started = yield* Deferred.make<void>()
      let call: Fiber.Fiber<"Answer"> | undefined
      let kept: Rehearsal<Answering, Answering, Answer, "Answer"> | undefined
      yield* Effect.exit(rehearse(
        answering(gate, started),
        Effect.fnUntraced(function*(rehearsal) {
          kept = rehearsal
          call = yield* scenario(rehearsal, Effect.andThen(Deferred.await(started), Deferred.succeed(gate, undefined)))
        })
      ))
      const exit = yield* Fiber.await(call!)
      return { returned: Exit.isSuccess(exit), applied: (yield* kept!.state).answered }
    })

  // Seed 2 of depth 3 reaches it (`prioritized(2, 3, 329)`).
  test.failing("a detached run that returns as the scenario ends had its command's answer applied", () => {
    const detached = played((rehearsal, opened) =>
      Effect.gen(function*() {
        const call = yield* Effect.forkDetach(rehearsal.run(() => true))
        yield* opened
        return call
      })
    )
    prioritizedSchedules(detached, { runs: 20, depth: 3, first: 1 }, (exit) => {
      if (Exit.isFailure(exit)) throw new Error(Cause.pretty(exit.cause))
      expect(!exit.value.returned || exit.value.applied).toBe(true)
    })
  }, Infinity)

  // Seed 42 of depth 3 reaches it (`prioritized(42, 3, 315)`).
  test.failing("a run that returns as another fiber's defect ends the program had its command's answer applied", () => {
    const dying = played((rehearsal, opened) =>
      Effect.gen(function*() {
        const call = yield* Effect.forkChild(rehearsal.run(() => true))
        yield* opened
        yield* Effect.exit(rehearsal.send(() => Opt.some<Answer>("Boom")))
        yield* Fiber.await(call)
        return call
      })
    )
    prioritizedSchedules(dying, { runs: 60, depth: 3, first: 40 }, (exit) => {
      if (Exit.isFailure(exit)) throw new Error(Cause.pretty(exit.cause))
      expect(!exit.value.returned || exit.value.applied).toBe(true)
    })
  }, Infinity)
})

// The command dies, then interrupts itself as it releases, while the end that its death began stops its fiber: the
// cause of that fiber holds both defects and the stop. The `run` that waited for it is raced with the death, and
// whichever the schedule lets reach it first, it fails with the defects alone, and so does the rehearsal: never with
// a bare interruption. An alarm of the search, as those above: under Effect's own scheduler the death reaches the
// call first.
// A `run` waits for its command's fiber, whose release the end that a death begins waits for: here it waits for `gate`,
// which the scenario opens only once that `run` has ended. The call fails with the defect as the other command dies,
// not once the release is done, which would never come.
describe("rehearse, as another fiber dies while a run waits for a command whose release waits for the test", () => {
  type Still = Readonly<{ still: true }>
  const holding = (
    gate: Deferred.Deferred<void>,
    started: Deferred.Deferred<void>
  ): Program<
    { state: Still; model: Still; message: "Done"; command: "Hold" | "Dies"; commandServices: Scope.Scope }
  > => ({
    init: { state: { still: true }, commands: ["Hold", "Dies"] },
    update: () => (state) => ({ state }),
    runCommand: (command) =>
      command === "Hold"
        ? Effect.addFinalizer(() => Deferred.await(gate)).pipe(
          Effect.andThen(Deferred.succeed(started, undefined)),
          Effect.andThen(Effect.never)
        )
        : Effect.die("dies"),
    subscriptions: () => [],
    makeModel: (state) => state
  })

  test("the run fails with the defect as soon as it comes, before the release it would wait for", async () => {
    let held: Exit.Exit<unknown> | undefined
    const outcome = await Effect.runPromise(Effect.gen(function*() {
      const gate = yield* Deferred.make<void>()
      const started = yield* Deferred.make<void>()
      return yield* Effect.exit(rehearse(
        holding(gate, started),
        Effect.fnUntraced(function*(rehearsal) {
          const holding = yield* Effect.forkChild(Effect.exit(rehearsal.run((command) => command === "Hold")))
          yield* Deferred.await(started)
          yield* Effect.exit(rehearsal.run((command) => command === "Dies"))
          held = yield* Fiber.join(holding)
          yield* Deferred.succeed(gate, undefined)
        })
      )).pipe(Effect.timeoutOption("1 second"))
    }))
    const where = (exit: Exit.Exit<unknown> | undefined) => {
      const failure = exit !== undefined && Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
      return failure instanceof ProgramDefect ? failure.where : "no defect"
    }
    expect({ ended: Opt.isSome(outcome), held: where(held) }).toEqual({ ended: true, held: "command" })
  })
})

describe("rehearse, as a defect ends the engine while a run waits for its command", () => {
  type Still = Readonly<{ still: boolean }>
  const quitting = Effect.gen(function*() {
    const program: Program<
      { state: Still; model: Still; message: "Tick"; command: "Boom"; commandServices: Scope.Scope }
    > = {
      init: { state: { still: true }, commands: ["Boom"] },
      update: () => (state) => ({ state }),
      runCommand: () => Effect.addFinalizer(() => Effect.interrupt).pipe(Effect.andThen(Effect.die("boom"))),
      subscriptions: () => [],
      makeModel: (state) => state
    }
    const exit = yield* Effect.exit(rehearse(program, (rehearsal) => rehearsal.run(() => true)))
    return Exit.isFailure(exit) ? exit.cause.reasons.map((reason) => reason._tag) : []
  })

  test(
    "the run, and the rehearsal, fail with the defects alone, whichever of the death and the fiber's end reaches the call first",
    () => {
      prioritizedSchedules(quitting, { runs: 1000, depth: 3 }, (exit) => {
        expect(Exit.isSuccess(exit) && exit.value.every((tag) => tag === "Die")).toBe(true)
      })
    },
    Infinity
  )
})

// Found by the sixth premise review of November 2026, of the form of a command that answers while the rehearsal
// ends: the request was in the queue of the fiber of effects when the scenario returned, and the end interrupted it. A
// scenario that returned stops the fiber of effects at once, as whoever runs a program stops its run, and the commands
// of a message applied before fail the rehearsal though no job has started them.
describe("rehearse, as a fiber of the test's has sent a message when the scenario returns", () => {
  type Count = Readonly<{ count: number }>

  // The commands of the steps applied are known in their thunks, whether or not the fiber of effects reached them.
  test("a message sent as the scenario returns is applied, and the command it starts fails the rehearsal", async () => {
    let applied = 0
    const program: Program<{ state: Count; model: Count; message: "Go"; command: "Fetch" }> = {
      init: { state: { count: 0 } },
      update: () => ({ count }) => {
        applied += 1
        return { state: { count: count + 1 }, commands: ["Fetch"] }
      },
      runCommand: () => Effect.succeedNone,
      subscriptions: () => [],
      makeModel: (state) => state
    }
    const exit = await Effect.runPromiseExit(rehearse(
      program,
      (rehearsal) => Effect.forkChild(rehearsal.send(() => Opt.some("Go")), { startImmediately: true })
    ))
    expect(applied).toBe(1)
    expect(Exit.isFailure(exit) && String(Cause.squash(exit.cause))).toContain("Commands still pending")
  })

  // The commands of the first step are told as the engine is made, and counted with those of the messages.
  test("a command of a message sent as the scenario returns fails the rehearsal, though the first step had commands that ran", async () => {
    const program: Program<{ state: Count; model: Count; message: "Go"; command: "First" | "Fetch" }> = {
      init: { state: { count: 0 }, commands: ["First"] },
      update: () => ({ count }) => ({ state: { count: count + 1 }, commands: ["Fetch"] }),
      runCommand: () => Effect.succeedNone,
      subscriptions: () => [],
      makeModel: (state) => state
    }
    const exit = await Effect.runPromiseExit(rehearse(
      program,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.runAll
        yield* Effect.forkChild(rehearsal.send(() => Opt.some("Go")), { startImmediately: true })
      })
    ))
    expect(Exit.isFailure(exit) && String(Cause.squash(exit.cause))).toContain("Commands still pending")
  })

  test("the message is applied, or fails the rehearsal", async () => {
    let applied = 0
    const program: Program<{ state: Count; model: Count; message: "Tick" }> = {
      init: { state: { count: 0 } },
      update: () => ({ count }) => {
        applied += 1
        return { state: { count: count + 1 } }
      },
      subscriptions: () => [],
      makeModel: (state) => state
    }
    const exit = await Effect.runPromiseExit(rehearse(
      program,
      (rehearsal) => Effect.forkChild(rehearsal.send(() => Opt.some("Tick")), { startImmediately: true })
    ))
    expect(Exit.isFailure(exit) || applied === 1).toBe(true)
  })
})

// Found by the sixth premise review of November 2026, of the form of `drive` and a scenario that throws: the throw
// skips the end of the rehearsal, which leaves its fiber of effects running and the scope of what its calls start open.
describe("rehearse and a scenario that throws before it returns its effect", () => {
  type Count = Readonly<{ count: number }>

  // The scenario throws once it has forked a `run`, which takes the command, and a `send`, which waits for its job: the
  // end that the throw meets cuts both, and releases what the command holds.
  test("what a run it started holds is released, and its calls end", async () => {
    const log: Array<"acquire" | "release"> = []
    const program: Program<
      { state: Count; model: Count; message: "Tick"; command: "Hold"; commandServices: Scope.Scope }
    > = {
      init: { state: { count: 0 }, commands: ["Hold"] },
      update: () => ({ count }) => ({ state: { count: count + 1 } }),
      runCommand: () =>
        Effect.acquireRelease(Effect.sync(() => log.push("acquire")), () => Effect.sync(() => log.push("release")))
          .pipe(Effect.andThen(Effect.never)),
      subscriptions: () => [],
      makeModel: (state) => state
    }
    const calls: Array<Fiber.Fiber<unknown>> = []
    const exit = await Effect.runPromiseExit(rehearse(program, (rehearsal) => {
      calls.push(Effect.runFork(rehearsal.run(() => true)))
      calls.push(Effect.runFork(rehearsal.send(() => Opt.some<"Tick">("Tick"))))
      throw new Error("boom")
    }))
    // Bounded, so that a call left waiting still lets the test end.
    const ended = await Effect.runPromise(
      Effect.forEach(calls, (call) => Effect.timeoutOption(Fiber.await(call), "1 second"))
    )
    expect(Exit.isFailure(exit) && String(Cause.squash(exit.cause))).toContain("boom")
    expect(ended.map(Opt.isSome)).toEqual([true, true])
    expect(log.filter((each) => each === "acquire").length).toBe(log.filter((each) => each === "release").length)
  })
})

// How many interruptions the fiber has received, asked where it is uninterruptible.
const received = Effect.map(
  Effect.exit(Effect.interruptible(Effect.void)),
  (exit) => Exit.isFailure(exit) ? exit.cause.reasons.filter(Cause.isInterruptReason).length : 0
)
// The gate is the fiber's own: it waits until it has received `count` interruptions. One that gives up dies, so that
// the test fails rather than go on in an order a count of yields made.
const untilReceived = (count: number, tries = 10_000): Effect.Effect<void> =>
  Effect.flatMap(received, (seen) =>
    seen >= count
      ? Effect.void
      : tries === 0
      ? Effect.die(new Error(`The gate gave up before the fiber received ${count} interruptions`))
      : Effect.andThen(Effect.yieldNow, untilReceived(count, tries - 1)))

describe("rehearse, as a run is interrupted while its command runs", () => {
  type Count = Readonly<{ count: number }>

  // The call stops the command's fiber and waits for it: what the command holds is released before the call returns,
  // not at the end of the rehearsal.
  test("the command is released before the interrupted call returns", async () => {
    const log: Array<"released" | "returned"> = []
    const started = Deferred.makeUnsafe<void>()
    const program: Program<{ state: Count; model: Count; message: "Go"; command: "Wait" }> = {
      init: { state: { count: 0 }, commands: ["Wait"] },
      update: () => (state) => ({ state }),
      runCommand: () =>
        Effect.andThen(Deferred.succeed(started, undefined), Effect.never).pipe(
          Effect.ensuring(Effect.sync(() => log.push("released")))
        ),
      subscriptions: () => [],
      makeModel: (state) => state
    }
    await Effect.runPromiseExit(rehearse(
      program,
      Effect.fnUntraced(function*(rehearsal) {
        const running = yield* Effect.forkChild(rehearsal.run(() => true))
        yield* Deferred.await(started)
        yield* Fiber.interrupt(running)
        log.push("returned")
      })
    ))
    expect(log).toEqual(["released", "returned"])
  })

  // The interruption reaches the command's fiber while its scope closes, and lands once it has closed, before the
  // answer is applied, as the run's end stops a command's fiber there.
  test("a run interrupted while its command releases what it held, once it has answered, applies no answer", async () => {
    const releasing = Deferred.makeUnsafe<void>()
    const program: Program<
      { state: Count; model: Count; message: "Done"; command: "Wait"; commandServices: Scope.Scope }
    > = {
      init: { state: { count: 0 }, commands: ["Wait"] },
      update: () => (state) => ({ state: { count: state.count + 1 } }),
      runCommand: () =>
        Effect.as(
          Effect.addFinalizer(() => Effect.andThen(Deferred.succeed(releasing, undefined), untilReceived(1))),
          Opt.some("Done" as const)
        ),
      subscriptions: () => [],
      makeModel: (state) => state
    }
    let count = -1
    const exit = await Effect.runPromiseExit(rehearse(
      program,
      Effect.fnUntraced(function*(rehearsal) {
        const running = yield* Effect.forkChild(rehearsal.run(() => true))
        yield* Deferred.await(releasing)
        yield* Fiber.interrupt(running)
        count = (yield* rehearsal.state).count
      })
    ))
    expect(count).toBe(0)
    expect(Exit.isFailure(exit) && Cause.pretty(exit.cause)).toContain(
      "Commands whose run was interrupted before they answered: Wait"
    )
  })
})

// The form of what the review of the testing tools found in `drive` (`drive.test.ts`, "drive's send, made by a wait
// that a step wakes"), looked for here: `rehearse` tells a call of `hear` that its message is done in the job of the
// message, so a call of the scenario that it wakes may go on inside that job, never inside the thunk that applied the
// message.
describe("rehearse's send, made by a hear that a job wakes", () => {
  type Heard = Readonly<{ heard: ReadonlyArray<string> }>
  const heard: Program<{ state: Heard; model: Heard; message: "Ping" | "Go"; key: "k" }> = {
    init: { state: { heard: [] } },
    update: (message) => (state) => ({ state: { heard: [...state.heard, message] } }),
    subscriptions: () => ["k" as const],
    listen: () => Channel.never,
    makeModel: (state) => state
  }

  test("returns once update has seen its message, as it promises", async () => {
    const after = await Effect.runPromise(rehearse(
      heard,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.hear((key) => key === "k", "Ping")
        yield* rehearsal.send(() => Opt.some<"Ping" | "Go">("Go"))
        return yield* rehearsal.state
      })
    ))
    expect(after).toEqual({ heard: ["Ping", "Go"] })
  })

  // The waiting fiber is forked at once, so that it waits before the scenario goes on.
  test("returns once update has seen its message, sent by a fiber of the scenario's", async () => {
    const after = await Effect.runPromise(rehearse(
      heard,
      Effect.fnUntraced(function*(rehearsal) {
        const waiting = yield* Effect.forkChild(
          rehearsal.hear((key) => key === "k", "Ping").pipe(
            Effect.andThen(rehearsal.send(() => Opt.some<"Ping" | "Go">("Go"))),
            Effect.andThen(rehearsal.state)
          ),
          { startImmediately: true }
        )
        return yield* Fiber.join(waiting)
      })
    ))
    expect(after).toEqual({ heard: ["Ping", "Go"] })
  })
})

// Found by the reviews of step 20: the fiber of effects told a call with an error that printed its key
// (`Inspectable.toStringUnknown`, which falls back to `String`), so a key whose `toString` throws ended that fiber, and
// every call that waited for a job waited for ever; and a tag that threw as a tool named its message took the place of
// the tool's error. A call makes its error in its own fiber, naming each value by one function: what a value throws as
// it is named is the error's cause, the tool's error first.
describe("rehearse, with a value that throws as it is named", () => {
  type Shown = Readonly<{ on: boolean }>
  class Unprintable implements Equal.Equal {
    [Equal.symbol](that: Equal.Equal): boolean {
      return that instanceof Unprintable
    }
    [Hash.symbol](): number {
      return 0
    }
    toJSON(): never {
      throw new Error("toJSON")
    }
    toString(): never {
      throw new Error("toString")
    }
  }
  const key = new Unprintable()
  const shown: Program<{ state: Shown; model: Shown; message: "Done"; key: Unprintable }> = {
    init: { state: { on: true } },
    update: () => (state) => ({ state }),
    subscriptions: () => [key],
    listen: () => Channel.never,
    makeModel: (state) => state
  }
  const unnamed = "<a value that threw as it was named: see the cause>"
  // What a call failed with: the text of the tool's error, and what was thrown as it named a value, its cause.
  const failedWith = (exit: Exit.Exit<unknown>) => {
    if (Exit.isSuccess(exit)) return "succeeded"
    const error = Cause.squash(exit.cause)
    if (!(error instanceof Error)) return String(error)
    const { cause } = error
    return [error.message, cause instanceof AggregateError ? cause.errors.map(String) : String(cause)]
  }
  // The scenario returns the exit of the call it checks: one that waits for ever is cut short.
  const bounded = (rehearsal: Effect.Effect<Exit.Exit<unknown>>) =>
    Effect.runPromise(Effect.map(
      Effect.timeoutOption(rehearsal, "1 second"),
      Opt.match({ onNone: () => "hung", onSome: failedWith })
    ))

  test("a hear that matches no key, of a key that throws as it is named, fails the test, and the rehearsal ends", async () => {
    const outcome = await bounded(rehearse(shown, (rehearsal) => Effect.exit(rehearsal.hear(() => false, "Done"))))
    expect(outcome).toEqual([
      `No key of the current state matches what the test selects: its keys are ${unnamed}`,
      "Error: toString"
    ])
  })

  type Unnamed = Readonly<{ _tag: string }>
  const tagless: Unnamed = {
    get _tag(): string {
      throw new Error("tag")
    }
  }

  test("a send that update rejects, of a message whose tag throws, fails with the tool's error", async () => {
    const refusing: Program<{ state: Shown; model: Shown; message: Unnamed }> = {
      init: { state: { on: true } },
      update: () => () => reject,
      subscriptions: () => [],
      makeModel: (state) => state
    }
    const exit = await Effect.runPromiseExit(rehearse(refusing, (rehearsal) => rehearsal.send(() => Opt.some(tagless))))
    expect(failedWith(exit)).toEqual([
      expect.stringContaining(`update rejected ${unnamed}, which the model of the same state shows`),
      "Error: tag"
    ])
  })

  test("a run that matches nothing, and the commands left, whose tags throw, fail with the tool's error", async () => {
    const owing: Program<{ state: Shown; model: Shown; message: "Owe"; command: Unnamed }> = {
      init: { state: { on: true } },
      update: () => (state) => ({ state, commands: [tagless, tagless] }),
      runCommand: () => Effect.succeedNone,
      subscriptions: () => [],
      makeModel: (state) => state
    }
    const ran: Array<ReturnType<typeof failedWith>> = []
    const exit = await Effect.runPromiseExit(rehearse(
      owing,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some<"Owe">("Owe"))
        ran.push(failedWith(yield* Effect.exit(rehearsal.run(() => false))))
      })
    ))
    expect(ran).toEqual([[`No pending command matches (pending: ${unnamed}, ${unnamed})`, [
      "Error: tag",
      "Error: tag"
    ]]])
    expect(failedWith(exit)).toEqual([
      `Commands still pending when the scenario ended: ${unnamed}, ${unnamed}`,
      ["Error: tag", "Error: tag"]
    ])
  })
})

describe("rehearse, as a call that has applied its message meets a defect", () => {
  type Count = Readonly<{ count: number }>
  const rendered = (exit: Exit.Exit<unknown, unknown>) => {
    const defect = Exit.isFailure(exit) ? exit.cause.reasons.find(Cause.isDieReason)?.defect : undefined
    return defect instanceof ProgramDefect && defect.where
  }
  // The model of the state that `Tick` makes throws: a defect recorded in the thunk that applies the message.
  const program: Program<{ state: Count; model: Count; message: "Tick"; key: "k" }> = {
    init: { state: { count: 0 } },
    update: () => (state) => ({ state: { count: state.count + 1 } }),
    subscriptions: () => ["k" as const],
    listen: () => Channel.never,
    makeModel: (state) => {
      if (state.count === 1) throw new Error("model")
      return state
    }
  }

  test("a rehearsal whose hear applies a message whose model throws fails with the defect", async () => {
    const exit = await Effect.runPromiseExit(rehearse(
      program,
      (rehearsal) => Effect.exit(rehearsal.hear((key) => key === "k", "Tick"))
    ))
    expect(rendered(exit)).toBe("render")
  })

  // `Fetch` answers `Done` once `answer` is done, and `Done` makes a state whose model throws, starts `Note` and takes
  // `ticks` away.
  const answered = (
    answer: Deferred.Deferred<void>
  ): Program<{ state: Count; model: Count; message: "Tick" | "Done"; command: "Fetch" | "Note"; key: "ticks" }> => ({
    init: { state: { count: 0 }, commands: ["Fetch"] },
    update: (message) => (state) =>
      message === "Done" ? { state: { count: state.count + 1 }, commands: ["Note"] } : { state },
    runCommand: (command) =>
      command === "Fetch" ? Effect.as(Deferred.await(answer), Opt.some("Done" as const)) : Effect.succeedNone,
    subscriptions: ({ count }) => count === 0 ? ["ticks" as const] : [],
    listen: () => Channel.succeed<"Tick" | "Done">("Tick").pipe(Channel.concatWith(() => Channel.never)),
    makeModel: (state) => {
      if (state.count === 1) throw new Error("model")
      return state
    }
  })

  test("a rehearsal whose run is answered by a message whose model throws fails with the defect", async () => {
    const exit = await Effect.runPromiseExit(Effect.gen(function*() {
      const answer = yield* Deferred.make<void>()
      return yield* rehearse(
        answered(answer),
        Effect.fnUntraced(function*(rehearsal) {
          yield* Deferred.succeed(answer, undefined)
          yield* Effect.exit(rehearsal.run((command) => command === "Fetch"))
        })
      )
    }))
    expect(rendered(exit)).toBe("render")
  })
})
