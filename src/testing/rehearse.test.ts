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
import * as Opt from "effect/Option"
import * as Predicate from "effect/Predicate"
import type * as Scope from "effect/Scope"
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

  type NoteViewModel =
    | Readonly<{ _tag: "Saving"; note: Note }>
    | Readonly<{ _tag: "Empty"; note: Note; changeText: (text: string) => Edit }>
    | Readonly<{ _tag: "Drafted"; note: Note; changeText: (text: string) => Edit; save: Edit }>

  const announced: Array<string> = []

  const editor: Program<
    {
      state: Note
      viewModel: NoteViewModel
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
    makeViewModel: (note): NoteViewModel => {
      if (note.isSaving) return { _tag: "Saving", note }
      const changeText = (text: string): Edit => ({ _tag: "Typed", text })
      return note.text === ""
        ? { _tag: "Empty", note, changeText }
        : { _tag: "Drafted", note, changeText, save: { _tag: "Save" } }
    }
  }

  const typing = (text: string) => (viewModel: NoteViewModel) =>
    viewModel._tag === "Saving" ? Opt.none() : Opt.some(viewModel.changeText(text))

  const saving = (viewModel: NoteViewModel) => viewModel._tag === "Drafted" ? Opt.some(viewModel.save) : Opt.none()

  const isStore = (command: NoteCommand) => command._tag === "Store"

  const stored: Array<string> = []

  const withStorage = <A, E>(effect: Effect.Effect<A, E, Storage>) =>
    effect.pipe(Effect.provideService(Storage, { store: (text) => Effect.sync(() => stored.push(text)) }))

  const failureOf = async (effect: Effect.Effect<unknown, never, Storage>) => {
    const exit = await Effect.runPromiseExit(withStorage(effect))
    return Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
  }

  test("a command waits until the test runs it, and the view model shows that it does", async () => {
    stored.length = 0
    const result = await Effect.runPromise(withStorage(rehearse(
      editor,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(typing("milk"))
        yield* rehearsal.send(saving)
        const whileSaving = yield* rehearsal.viewModel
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
        viewModel: NoteViewModel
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
      viewModel: NoteViewModel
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

  test("runs a command with the services provided around the call that runs it", async () => {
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

  // `A` answers `First` once what it acquired is released: before `update` applies the answer, and before `run`
  // returns.
  test("a command runs in a scope of its own, closed before its answer is applied and its run returns", async () => {
    const log: Array<string> = []
    const scoped: Program<
      { state: object; viewModel: object; message: "First"; command: "A"; commandServices: Scope.Scope }
    > = {
      init: { state: {}, commands: ["A"] },
      update: (message) => (state) => {
        log.push(`apply ${message}`)
        return { state }
      },
      runCommand: () =>
        Effect.acquireRelease(
          Effect.sync(() => log.push("acquire A")),
          () => Effect.sync(() => log.push("release A"))
        ).pipe(Effect.as(Opt.some<"First">("First"))),
      subscriptions: () => [],
      makeViewModel: (state) => state
    }
    await Effect.runPromise(rehearse(
      scoped,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.run(() => true)
        log.push("returned")
      })
    ))
    expect(log).toEqual(["acquire A", "release A", "apply First", "returned"])
  })

  test("calls no output of the program, which has no parent", async () => {
    type Count = Readonly<{ count: number }>
    let outputs = 0
    const counting: Program<{ state: Count; viewModel: number; message: "Increment"; output: number }> = {
      init: { state: { count: 0 } },
      update: () => ({ count }) => ({ state: { count: count + 1 } }),
      subscriptions: () => [],
      makeViewModel: ({ count }) => count,
      output: ({ count }) => {
        outputs++
        return count
      }
    }
    const viewModel = await Effect.runPromise(rehearse(
      counting,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Increment"))
        yield* rehearsal.state
        return yield* rehearsal.viewModel
      })
    ))
    expect({ viewModel, outputs }).toEqual({ viewModel: 1, outputs: 0 })
  })

  test("a scenario made with Effect.fnUntraced, of a program without commands, keeps its errors and services", () => {
    type Count = Readonly<{ count: number }>
    const counting: Program<{ state: Count; viewModel: number; message: "Increment" }> = {
      init: { state: { count: 0 } },
      update: () => ({ count }) => ({ state: { count: count + 1 } }),
      subscriptions: () => [],
      makeViewModel: ({ count }) => count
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
    const logging: Program<{ state: Count; viewModel: number; message: "Increment"; command: "Log" }> = {
      init: { state: { count: 0 } },
      update: () => ({ count }) => ({ state: { count: count + 1 }, commands: ["Log"] }),
      runCommand: () => Effect.succeedNone,
      subscriptions: () => [],
      makeViewModel: ({ count }) => count
    }
    expectTypeOf(rehearse(logging, (rehearsal) => Effect.succeed(rehearsal))).toEqualTypeOf<
      Effect.Effect<Rehearsal<Count, number, "Increment", "Log", never, never>, never, never>
    >()
    const raising: Program<{ state: Count; viewModel: number; message: "Increment"; event: "Counted" }> = {
      init: { state: { count: 0 } },
      update: () => ({ count }) => ({ state: { count: count + 1 }, events: ["Counted"] }),
      subscriptions: () => [],
      makeViewModel: ({ count }) => count
    }
    expectTypeOf(rehearse(raising, (rehearsal) => Effect.succeed(rehearsal))).toEqualTypeOf<
      Effect.Effect<Rehearsal<Count, number, "Increment", never, "Counted", never>, never, never>
    >()
  })

  test("takes a program started elsewhere with its one command, written in place, a string or an object", async () => {
    type Count = Readonly<{ count: number }>
    type Logging<Command> = Program<{ state: Count; viewModel: number; message: "Logged"; command: Command }>
    const pieces = {
      init: { state: { count: 0 } },
      update: () => ({ count }: Count) => ({ state: { count: count + 1 } }),
      runCommand: () => Effect.succeedSome<"Logged">("Logged"),
      subscriptions: () => [],
      makeViewModel: ({ count }: Count) => count
    }
    const named: Logging<"Log"> = pieces
    const tagged: Logging<Readonly<{ _tag: "Log"; text: string }>> = pieces
    const counts = await Effect.runPromise(Effect.all([
      rehearse(
        { ...named, init: { state: { count: 5 }, commands: ["Log"] } },
        (rehearsal) => Effect.andThen(rehearsal.runAll, rehearsal.viewModel)
      ),
      rehearse(
        { ...tagged, init: { state: { count: 7 }, commands: [{ _tag: "Log", text: "a" }] } },
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.run((command) => command.text === "a")
          return yield* rehearsal.viewModel
        })
      )
    ]))
    expect(counts).toEqual([6, 8])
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
    { state: Done; viewModel: Done; message: "Go" | "Done"; command: "A" | "B" | "C"; event: "Went" | "Finished" }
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
    makeViewModel: (state) => state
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

  test("what ignored gave does not change as a later message is ignored", async () => {
    const read = await Effect.runPromise(rehearse(
      three,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Go"))
        yield* rehearsal.run((command) => command === "A")
        yield* rehearsal.run((command) => command === "B")
        const before = yield* rehearsal.ignored
        yield* rehearsal.runAll
        return [before, yield* rehearsal.ignored]
      })
    ))
    expect(read).toEqual([["Done"], ["Done", "Done"]])
  })

  test("a message that the test sends and update rejects is not in ignored: its send fails the test", async () => {
    const seen = await Effect.runPromise(withStorage(rehearse(
      editor,
      Effect.fnUntraced(function*(rehearsal) {
        const sent = yield* Effect.exit(rehearsal.send(typing("a\nb")))
        return { failed: Exit.isFailure(sent), ignored: yield* rehearsal.ignored }
      })
    )))
    expect(seen).toEqual({ failed: true, ignored: [] })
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
      makeViewModel: (state) => state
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
      makeViewModel: (state) => state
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

  test("hear takes the key of a child by id, and viewModel is makeViewModel of the state, a parent's", async () => {
    type Ticks = Readonly<{ ticks: number }>
    const Row = program<{ state: Ticks; message: "Ticked"; key: "ticks" }>()
    const row = Row.make({
      init: { state: { ticks: 0 } },
      update: () => ({ ticks }) => ({ state: { ticks: ticks + 1 } }),
      subscriptions: () => ["ticks" as const],
      listen: () => Channel.never,
      makeViewModel: ({ ticks }) => ticks
    })
    type Ids = Readonly<{ ids: ReadonlyArray<number> }>
    const List = program<{ state: Ids; message: "Added" }>()
    const list = List.withChildren({ Row: childById(row, { ids: (state) => state.ids }) }).make({
      init: { state: { ids: [7] } },
      update: () => ({ ids }) => ({ state: { ids: [...ids, 8] } }),
      makeViewModel: (state, children) => state.ids.map((id) => ({ id, ticks: children.Row(id) }))
    })
    // Row 7 starts with the list, its first instance, and row 8 once `Added` lists it, the second: each message of a
    // child's subscription names its instance.
    const eight = (key: unknown) => Equal.equals(key, { _tag: "Row", id: 8, instance: 2, key: "ticks" })
    const ticked: MessageOf<typeof list> = { _tag: "Row", id: 8, instance: 2, message: "Ticked" }
    const { viewModel, state } = await Effect.runPromise(rehearse(
      list,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some<MessageOf<typeof list>>("Added"))
        yield* rehearsal.hear(
          (key) => Equal.equals(key, { _tag: "Row", id: 7, instance: 1, key: "ticks" }),
          { _tag: "Row", id: 7, instance: 1, message: "Ticked" }
        )
        yield* rehearsal.hear(eight, ticked)
        yield* rehearsal.hear(eight, ticked)
        return { viewModel: yield* rehearsal.viewModel, state: yield* rehearsal.state }
      })
    ))
    expect(viewModel).toEqual([{ id: 7, ticks: 1 }, { id: 8, ticks: 2 }])
    expect(viewModel).toEqual(list.makeViewModel(state))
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
      makeViewModel: (state) => state
    })
    type Rounds = Readonly<{ round: number }>
    const App = program<{ state: Rounds; message: "Restarted" }>()
    // Each round starts the clock again, as another instance: `hear` plays the second, then the third.
    const app = App.withChildren({ Clock: child(clock, { key: (state) => state.round }) }).make({
      init: { state: { round: 1 } },
      update: () => ({ round }) => ({ state: { round: round + 1 } }),
      makeViewModel: (state) => state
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
    const counter: Program<{ state: Count; viewModel: Count; message: "Bumped" | "Pinged"; key: Named }> = {
      init: { state: { count: 0, pings: 0 } },
      update: (message) => (state) => ({
        state: message === "Bumped" ? { ...state, count: state.count + 1 } : { ...state, pings: state.pings + 1 }
      }),
      subscriptions: (state) => [new Named("ping", state.count)],
      listen: () => Channel.never,
      makeViewModel: (state) => state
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

  test("called inside an uninterruptible region, hears, runs a command and ends", async () => {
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
      makeViewModel: (state) => state
    })
    const Form = program<{ state: object }>()
    const form = Form.withChildren({ Field: child(field) }).make({ init: { state: {} }, makeViewModel: () => null })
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
    test("when the view model does not show what the test sends", async () => {
      expect(String(await failureOf(rehearse(editor, (rehearsal) => rehearsal.send(saving)))))
        .toContain("does not show")
    })

    test("when update rejects what the view model of the same state shows: a control that does nothing", async () => {
      expect(String(await failureOf(rehearse(editor, (rehearsal) => rehearsal.send(typing("a\nb"))))))
        .toContain("a control that does nothing")
      // A tap on a view model drawn before is a message applied to a later state: `send` is not the way to test it.
      const failure = await failureOf(rehearse(
        editor,
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.send(typing("milk"))
          const written = yield* rehearsal.viewModel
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
  })
})

// Each call applies its message whole, in its thunk, and what it came to shows as the call returns. After a defect of
// the program, what the test asks of the program fails with it.
describe("rehearse, as a message applies, and after a defect", () => {
  type Gated = Readonly<{ listening: boolean; count: number }>
  const defectsOf = (exit: Exit.Exit<unknown>) =>
    Exit.isFailure(exit) ? exit.cause.reasons.flatMap((reason) => Cause.isDieReason(reason) ? [reason.defect] : []) : []

  // `Go` counts, raises `Went` and starts `Note`, which answers nothing.
  type Tally = Readonly<{ count: number }>
  const tallied: Program<{ state: Tally; viewModel: Tally; message: "Go"; command: "Note"; event: "Went"; key: "k" }> =
    {
      init: { state: { count: 0 } },
      update: () => ({ count }) => ({ state: { count: count + 1 }, commands: ["Note"], events: ["Went"] }),
      runCommand: () => Effect.succeedNone,
      subscriptions: () => ["k" as const],
      listen: () => Channel.never,
      makeViewModel: (state) => state
    }

  test("a message shows in state, viewModel, events and pending as its call returns, and the next is selected on the state it made", async () => {
    const seen = await Effect.runPromise(rehearse(
      tallied,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some<"Go">("Go"))
        const after = {
          state: yield* rehearsal.state,
          viewModel: yield* rehearsal.viewModel,
          events: yield* rehearsal.events,
          pending: yield* rehearsal.pending
        }
        const selected: Array<number> = []
        yield* rehearsal.send(({ count }) => {
          selected.push(count)
          return Opt.some<"Go">("Go")
        })
        yield* rehearsal.runAll
        return { after, selected, state: yield* rehearsal.state }
      })
    ))
    expect(seen).toEqual({
      after: { state: { count: 1 }, viewModel: { count: 1 }, events: ["Went"], pending: ["Note"] },
      selected: [1],
      state: { count: 2 }
    })
  })

  // `Go` raises `Go` and starts `Note`, which answers `Noted`; `Noted` raises `Noted` and starts `Log`.
  test("a subscription's message and a command's answer show in state, viewModel, events and pending as their call returns", async () => {
    type Heard = "Go" | "Noted"
    const answering: Program<
      { state: Tally; viewModel: Tally; message: Heard; command: "Note" | "Log"; event: Heard; key: "k" }
    > = {
      init: { state: { count: 0 } },
      update: (message) => ({ count }) => ({
        state: { count: count + 1 },
        commands: [message === "Go" ? "Note" : "Log"],
        events: [message]
      }),
      runCommand: (command) => Effect.succeed(command === "Note" ? Opt.some<Heard>("Noted") : Opt.none()),
      subscriptions: () => ["k" as const],
      listen: () => Channel.never,
      makeViewModel: (state) => state
    }
    const seen = await Effect.runPromise(rehearse(
      answering,
      Effect.fnUntraced(function*(rehearsal) {
        const shown = Effect.all({
          state: rehearsal.state,
          viewModel: rehearsal.viewModel,
          events: rehearsal.events,
          pending: rehearsal.pending
        })
        yield* rehearsal.hear((key) => key === "k", "Go")
        const heard = yield* shown
        yield* rehearsal.run((command) => command === "Note")
        const answered = yield* shown
        yield* rehearsal.runAll
        return { heard, answered }
      })
    ))
    expect(seen).toEqual({
      heard: { state: { count: 1 }, viewModel: { count: 1 }, events: ["Go"], pending: ["Note"] },
      answered: { state: { count: 2 }, viewModel: { count: 2 }, events: ["Go", "Noted"], pending: ["Log"] }
    })
  })

  // What the parent tells is answered by `external`, as in the run: `Reset` starts `Note` again and raises `Went`.
  const told = program<
    { state: Tally; message: "Go"; external: "Reset" | "Break"; command: "Note"; event: "Went" }
  >().make({
    init: { state: { count: 1 } },
    update: () => ({ count }) => ({ state: { count: count + 1 } }),
    external: (message) => () => {
      if (message === "Break") throw new Error("broken")
      return { state: { count: 0 }, commands: ["Note"], events: ["Went"] }
    },
    runCommand: () => Effect.succeedNone,
    makeViewModel: (state) => state
  })

  test("a tell shows in state, viewModel, events and pending as its call returns", async () => {
    const seen = await Effect.runPromise(rehearse(
      told,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Go"))
        yield* rehearsal.tell("Reset")
        const after = {
          state: yield* rehearsal.state,
          viewModel: yield* rehearsal.viewModel,
          events: yield* rehearsal.events,
          pending: yield* rehearsal.pending
        }
        yield* rehearsal.runAll
        return after
      })
    ))
    expect(seen).toEqual({ state: { count: 0 }, viewModel: { count: 0 }, events: ["Went"], pending: ["Note"] })
  })

  test("a tell whose external throws fails with the defect, in update, and so does a tell after it", async () => {
    const calls: Array<Exit.Exit<void>> = []
    const exit = await Effect.runPromiseExit(rehearse(
      told,
      Effect.fnUntraced(function*(rehearsal) {
        calls.push(yield* Effect.exit(rehearsal.tell("Break")))
        calls.push(yield* Effect.exit(rehearsal.tell("Reset")))
        calls.push(Exit.succeed(expect(yield* rehearsal.events).toEqual([])))
      })
    ))
    const [died] = defectsOf(exit)
    expect(died instanceof ProgramDefect && died.where).toBe("update")
    expect(calls.map(defectsOf)).toEqual([[died], [died], []])
  })

  test("a program is told its external messages alone, and one without them is told nothing", () => {
    // @ts-expect-error: a message of its own is sent, not told.
    expect(() => rehearse(told, (rehearsal) => rehearsal.tell("Go"))).toBeDefined()
    // @ts-expect-error: it has no external messages.
    expect(() => rehearse(tallied, (rehearsal) => rehearsal.tell("Go"))).toBeDefined()
  })

  // Counts each message; `Boom` makes `update` throw, and `Go` starts `Dies`, a command that dies.
  type Counted = "Tick" | "Boom" | "Go"
  const counting: Program<{ state: Gated; viewModel: Gated; message: Counted; command: "Dies"; key: "k" }> = {
    init: { state: { listening: true, count: 0 } },
    update: (message) => (state) => {
      if (message === "Boom") throw new Error("boom")
      return message === "Go" ? { state, commands: ["Dies"] } : { state: { ...state, count: state.count + 1 } }
    },
    runCommand: () => Effect.die("late"),
    subscriptions: () => ["k" as const],
    listen: () => Channel.never,
    makeViewModel: (state) => state
  }

  // The call whose step meets the defect fails with it, as the rehearsal does.
  test("a send and a hear whose update throws fail with the defect", async () => {
    const calls: Array<Exit.Exit<void>> = []
    const rehearsed = (call: (rehearsal: Rehearsal<Gated, Gated, Counted, "Dies">) => Effect.Effect<void>) =>
      Effect.runPromiseExit(rehearse(
        counting,
        Effect.fnUntraced(function*(rehearsal) {
          calls.push(yield* Effect.exit(call(rehearsal)))
        })
      ))
    const sent = await rehearsed((rehearsal) => rehearsal.send(() => Opt.some("Boom")))
    const heard = await rehearsed((rehearsal) => rehearsal.hear((key) => key === "k", "Boom"))
    expect(defectsOf(sent)).toHaveLength(1)
    expect(defectsOf(heard)).toHaveLength(1)
    expect(calls.map(defectsOf)).toEqual([defectsOf(sent), defectsOf(heard)])
  })

  // Nothing happens in a run that died: what the test asks the program for after a defect fails with it, though the
  // defect reached none of those calls, and what it reads of the state stays readable. No call applies anything: a
  // `hear` under a key nothing listens under fails with the defect, never with the key it did not look up.
  test("after a defect of the program, what the test asks for fails with it, and the state is still read", async () => {
    let after: Opt.Option<
      Readonly<{ sent: Exit.Exit<void>; heard: Exit.Exit<void>; viewModel: Exit.Exit<Gated>; count: number }>
    > = Opt.none()
    const exit = await Effect.runPromiseExit(rehearse(
      counting,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(() => Opt.some("Go"))
        yield* Effect.exit(rehearsal.run(() => true))
        after = Opt.some({
          sent: yield* Effect.exit(rehearsal.send(() => Opt.some("Tick"))),
          heard: yield* Effect.exit(rehearsal.hear((key) => key === "nobody", "Tick")),
          viewModel: yield* Effect.exit(rehearsal.viewModel),
          count: (yield* rehearsal.state).count
        })
      })
    ))
    const [died] = defectsOf(exit)
    expect(died).toBeInstanceOf(ProgramDefect)
    expect(
      Opt.map(
        after,
        ({ sent, heard, viewModel, count }) => [defectsOf(sent), defectsOf(heard), defectsOf(viewModel), count]
      )
    ).toEqual(Opt.some([[died], [died], [died], 0]))
  })

  // Every call that asks the program for something fails with the defect, none of them already waiting; what the test
  // reads of the state keeps what the steps before the defect made: a command owed, an event, an answer ignored.
  test("after a defect, send, run, runAll, hear and viewModel fail with it, and state, pending, events and ignored stay readable", async () => {
    type Entry = "Go" | "Late" | "Boom"
    const entered: Program<
      { state: Gated; viewModel: Gated; message: Entry; command: "Answer"; event: "Went"; key: "k" }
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
      makeViewModel: (state) => state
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
            yield* Effect.exit(rehearsal.viewModel)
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
})

// Whoever runs a rehearsal may interrupt it: the `run` that the scenario was making stops the fiber of its command with
// the run's mark, and the command takes that stop for none of the program's.
describe("rehearse, interrupted by whoever runs it", () => {
  type Still = Readonly<{ still: true }>
  const holding = (
    held: Effect.Effect<Opt.Option<"Go">, never, Scope.Scope>
  ): Program<{ state: Still; viewModel: Still; message: "Go"; command: "Hold"; commandServices: Scope.Scope }> => ({
    init: { state: { still: true }, commands: ["Hold"] },
    update: () => (state) => ({ state }),
    runCommand: () => held,
    subscriptions: () => [],
    makeViewModel: (state) => state
  })
  // Interrupts the rehearsal once its command holds what it acquired, and gives what the rehearsal ended with.
  const interrupted = Effect.fnUntraced(function*(release: Effect.Effect<void>) {
    const acquired = yield* Deferred.make<void>()
    const fiber = yield* Effect.forkChild(rehearse(
      holding(
        Effect.acquireRelease(Effect.void, () => release).pipe(
          Effect.andThen(Deferred.succeed(acquired, undefined)),
          Effect.andThen(Effect.never)
        )
      ),
      (rehearsal) => rehearsal.run(() => true)
    ))
    yield* Deferred.await(acquired)
    yield* Fiber.interrupt(fiber)
    return yield* Fiber.await(fiber)
  })

  test("while a command runs, it ends interrupted, with no defect, once the command has released what it held", async () => {
    let released = false
    const exit = await Effect.runPromise(interrupted(Effect.sync(() => {
      released = true
    })))
    expect(released).toBe(true)
    expect(Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)).toBe(true)
  })

  // As the run interrupted by whoever runs it ends with its defects first, then with that interruption.
  test("a defect of what the command it was running releases fails it, once, before the interruption", async () => {
    const exit = await Effect.runPromise(interrupted(Effect.die("release")))
    const reasons = Exit.isFailure(exit)
      ? exit.cause.reasons.map((reason) =>
        Cause.isDieReason(reason) && reason.defect instanceof ProgramDefect
          ? [reason.defect.where, reason.defect.cause]
          : reason._tag
      )
      : []
    expect(reasons).toEqual([["command", "release"], "Interrupt"])
  })
})

describe("rehearse, as what a command that died releases dies too", () => {
  type Still = Readonly<{ still: true }>
  const defectsOf = (exit: Exit.Exit<unknown, unknown>) =>
    Exit.isFailure(exit)
      ? exit.cause.reasons.flatMap((reason) =>
        Cause.isDieReason(reason) && reason.defect instanceof ProgramDefect ? [reason.defect.cause] : []
      )
      : []

  // The command dies, and what it then releases dies too, a while later: the call waits for the release, and fails
  // with both, in the order they died.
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
        makeViewModel: (state: Still) => state
      },
      (rehearsal) => rehearsal.run(() => true)
    ))
    expect(defectsOf(exit)).toEqual(["first", "release"])
  })
})

describe("rehearse after the first defect", () => {
  // `run` checks the register, takes its command and calls `runCommand` in one thunk, with no check in front of it: a
  // run that follows the death leaves its command pending.
  test("run calls no runCommand once a command has died", async () => {
    type Count = Readonly<{ n: number }>
    let died = false
    let late = 0
    let left: ReadonlyArray<"Die" | "Start"> = []
    const program: Program<{ state: Count; viewModel: Count; message: "Go"; command: "Die" | "Start" }> = {
      init: { state: { n: 0 }, commands: ["Die", "Start"] },
      update: () => (state) => ({ state }),
      runCommand: (command) => {
        if (died) late += 1
        return command === "Die" ? Effect.die("boom") : Effect.succeedNone
      },
      subscriptions: () => [],
      makeViewModel: (state) => state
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
    // The defect alone: a rehearsal that died checks nothing more of its commands, `Start` left pending.
    expect(
      Exit.isFailure(exit)
        ? exit.cause.reasons.map((reason) => Cause.isDieReason(reason) && reason.defect instanceof ProgramDefect)
        : []
    ).toEqual([true])
  })

  // `Bad` makes a state whose subscriptions are a defect, and owes `Note`.
  test("a state whose subscriptions are a defect owes no command", async () => {
    type Marked = Readonly<{ bad: boolean }>
    const program: Program<{ state: Marked; viewModel: Marked; message: "Bad"; command: "Note"; key: "a" }> = {
      init: { state: { bad: false } },
      update: () => () => ({ state: { bad: true }, commands: ["Note"] }),
      runCommand: () => Effect.succeedNone,
      subscriptions: ({ bad }) => {
        if (bad) throw new Error("bad")
        return ["a" as const]
      },
      listen: () => Channel.never,
      makeViewModel: (state) => state
    }
    let pending: ReadonlyArray<"Note"> = ["Note"]
    let sent: Exit.Exit<void> = Exit.void
    const exit = await Effect.runPromiseExit(rehearse(
      program,
      Effect.fnUntraced(function*(rehearsal) {
        sent = yield* Effect.exit(rehearsal.send(() => Opt.some<"Bad">("Bad")))
        pending = yield* rehearsal.pending
      })
    ))
    // The call that met the defect fails with it, as the rehearsal does.
    expect(Exit.isFailure(exit) && Exit.isFailure(sent) && Cause.squash(sent.cause) === Cause.squash(exit.cause))
      .toBe(true)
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
      makeViewModel: (state: Still) => state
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

// The throw is the scenario's failure, met before any call of it.
test("rehearse fails with what a scenario throws before it returns its effect", async () => {
  type Count = Readonly<{ count: number }>
  const program: Program<{ state: Count; viewModel: Count; message: "Tick" }> = {
    init: { state: { count: 0 } },
    update: () => ({ count }) => ({ state: { count: count + 1 } }),
    subscriptions: () => [],
    makeViewModel: (state) => state
  }
  const exit = await Effect.runPromiseExit(rehearse(program, () => {
    throw new Error("boom")
  }))
  expect(Exit.isFailure(exit) && String(Cause.squash(exit.cause))).toContain("boom")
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
  const shown: Program<{ state: Shown; viewModel: Shown; message: "Done"; key: Unprintable }> = {
    init: { state: { on: true } },
    update: () => (state) => ({ state }),
    subscriptions: () => [key],
    listen: () => Channel.never,
    makeViewModel: (state) => state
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
    const refusing: Program<{ state: Shown; viewModel: Shown; message: Unnamed }> = {
      init: { state: { on: true } },
      update: () => () => reject,
      subscriptions: () => [],
      makeViewModel: (state) => state
    }
    const exit = await Effect.runPromiseExit(rehearse(refusing, (rehearsal) => rehearsal.send(() => Opt.some(tagless))))
    expect(failedWith(exit)).toEqual([
      expect.stringContaining(`update rejected ${unnamed}, which the view model of the same state shows`),
      "Error: tag"
    ])
  })

  test("a run that matches nothing, and the commands left, whose tags throw, fail with the tool's error", async () => {
    const owing: Program<{ state: Shown; viewModel: Shown; message: "Owe"; command: Unnamed }> = {
      init: { state: { on: true } },
      update: () => (state) => ({ state, commands: [tagless, tagless] }),
      runCommand: () => Effect.succeedNone,
      subscriptions: () => [],
      makeViewModel: (state) => state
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
  // The view model of the state that `Tick` makes throws: a defect recorded in the thunk that applies the message.
  const program: Program<{ state: Count; viewModel: Count; message: "Tick"; key: "k" }> = {
    init: { state: { count: 0 } },
    update: () => (state) => ({ state: { count: state.count + 1 } }),
    subscriptions: () => ["k" as const],
    listen: () => Channel.never,
    makeViewModel: (state) => {
      if (state.count === 1) throw new Error("viewModel")
      return state
    }
  }

  test("a hear that applies a message whose view model throws fails with the defect, and so does the rehearsal", async () => {
    let call: Exit.Exit<void> = Exit.void
    const exit = await Effect.runPromiseExit(rehearse(
      program,
      Effect.fnUntraced(function*(rehearsal) {
        call = yield* Effect.exit(rehearsal.hear((key) => key === "k", "Tick"))
      })
    ))
    expect([rendered(call), rendered(exit)]).toEqual(["render", "render"])
  })

  // `Fetch` answers `Done` once `answer` is done, and `Done` makes a state whose view model throws, starts `Note` and
  // takes `ticks` away.
  const answered = (
    answer: Deferred.Deferred<void>
  ): Program<
    { state: Count; viewModel: Count; message: "Tick" | "Done"; command: "Fetch" | "Note"; key: "ticks" }
  > => ({
    init: { state: { count: 0 }, commands: ["Fetch"] },
    update: (message) => (state) =>
      message === "Done" ? { state: { count: state.count + 1 }, commands: ["Note"] } : { state },
    runCommand: (command) =>
      command === "Fetch" ? Effect.as(Deferred.await(answer), Opt.some("Done" as const)) : Effect.succeedNone,
    subscriptions: ({ count }) => count === 0 ? ["ticks" as const] : [],
    listen: () => Channel.succeed<"Tick" | "Done">("Tick").pipe(Channel.concatWith(() => Channel.never)),
    makeViewModel: (state) => {
      if (state.count === 1) throw new Error("viewModel")
      return state
    }
  })

  test("a run answered by a message whose view model throws fails with the defect, and so does the rehearsal", async () => {
    let call: Exit.Exit<unknown> = Exit.void
    const exit = await Effect.runPromiseExit(Effect.gen(function*() {
      const answer = yield* Deferred.make<void>()
      return yield* rehearse(
        answered(answer),
        Effect.fnUntraced(function*(rehearsal) {
          yield* Deferred.succeed(answer, undefined)
          call = yield* Effect.exit(rehearsal.run((command) => command === "Fetch"))
        })
      )
    }))
    expect([rendered(call), rendered(exit)]).toEqual(["render", "render"])
  })
})
