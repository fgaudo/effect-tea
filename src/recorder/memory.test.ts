import { describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import { collectUntil } from "../../test/gc.test_helper.ts"
import { childWhen, program } from "../compose.ts"
import { defect } from "../defect.ts"
import { start } from "../run.ts"
import { standalone } from "../standalone.ts"
import { record } from "./record.ts"

// "A run that goes on keeps nothing of the steps it has done" (docs/invariants.md): it lets go of a state replaced and
// of a command that ended, and one that is recorded keeps the last messages alone.
// One `record` serves every start of its program, and lives as long as the page.
test("a recorder lets go of the runs that are over, but of the latest, and of one whose defect someone holds", async () => {
  type Message = Readonly<{ _tag: "Typed" }> | Readonly<{ _tag: "Broke" }>
  const fragile = program<{ state: number; message: Message }>().make({
    init: { state: 0 },
    update: ({ _tag }) => (count) => _tag === "Broke" ? defect("broken") : { state: count + 1 },
    makeViewModel: (count) => count
  })
  const recorder = record(fragile)
  /** Runs it until it dies, or is stopped, and gives what it ended with, and a message that it was sent. */
  const ended = async (dies: boolean) => {
    const { app, run } = start(recorder.program)
    const message: Message = { _tag: "Typed" }
    app.dispatch(message)
    if (dies) app.dispatch({ _tag: "Broke" })
    else app.subscribe(() => undefined)
    const running = Effect.runFork(Effect.sandbox(run))
    if (!dies) await Effect.runPromise(Fiber.interrupt(running))
    const exit = await Effect.runPromise(Fiber.await(running))
    return { exit, sent: new WeakRef<object>(message) }
  }
  const held = await ended(true)
  const over: Array<WeakRef<object>> = []
  for (const dies of [true, false, true, true, false]) over.push((await ended(dies)).sent)
  const latest = await ended(true)
  await collectUntil(() => over.every((sent) => sent.deref() === undefined))
  expect(over.map((sent) => sent.deref())).toEqual(over.map(() => undefined))
  expect(latest.sent.deref()).toBeDefined()
  const cause = Exit.isFailure(held.exit) ? Cause.squash(held.exit.cause) : undefined
  expect(Opt.map(recorder.session(cause as Cause.Cause<never>), ({ steps }) => steps.length)).toEqual(Opt.some(2))
})

// An `init` that is a step is held by nobody else where whoever started the program let go of it.
test.each(["with no children", "with a child"] as const)(
  "a recorded run that has passed its limit lets go of the first step of a program whose init is a step, %s",
  async (form) => {
    type Doc = Readonly<{ text: string }>
    type Message = Readonly<{ _tag: "Typed"; text: string }>
    type Command = Readonly<{ _tag: "Backup"; doc: Doc }>
    const starting = () => {
      const state: Doc = { text: "kept" }
      const command: Command = { _tag: "Backup", doc: { text: "first" } }
      const pieces = {
        init: { state, commands: [command] },
        update: ({ text }: Message) => () => ({ state: { text } }),
        runCommand: () => Effect.succeedNone,
        makeViewModel: ({ text }: Doc) => text
      }
      const Editor = program<{ state: Doc; message: Message; command: Command }>()
      const help = program<{ state: number }>().make({ init: { state: 0 }, makeViewModel: (state) => state })
      const { app, run } = form === "with a child"
        ? start(
          record(
            Editor.withChildren({ Help: childWhen(help, { there: ({ text }: Doc) => text === "help" }) }).make(pieces),
            {
              limit: 10
            }
          ).program
        )
        : start(record(Editor.make(pieces), { limit: 10 }).program)
      return { app, run, first: [state, command].map((held) => new WeakRef<object>(held)) }
    }
    const { app, first, run } = starting()
    const fiber = Effect.runFork(run)
    for (let typed = 1; typed <= 100; typed++) app.dispatch({ _tag: "Typed", text: `${typed}` })
    await collectUntil(() => first.every((held) => held.deref() === undefined))
    expect(fiber.pollUnsafe()).toBeUndefined()
    expect(first.map((held) => held.deref())).toEqual([undefined, undefined])
    await Effect.runPromise(Fiber.interrupt(fiber))
  }
)

describe("a recorded run that has passed its limit lets go of what came before its session, and keeps two states", () => {
  type Doc = Readonly<{ text: string }>
  type Message = Readonly<{ _tag: "Typed"; text: string }>
  type Command = Readonly<{ _tag: "Backup"; doc: Doc }>
  const editor = program<{ state: Doc; message: Message; command: Command; flags: Doc }>().make({
    init: (state) => ({ state, commands: [{ _tag: "Backup", doc: state }] }),
    update: ({ text }) => () => ({ state: { text }, commands: [{ _tag: "Backup", doc: { text } }] }),
    runCommand: () => Effect.succeedNone,
    makeViewModel: ({ text }) => text
  })
  const limit = 10

  /** Starts the editor, recorded as `form` says, and gives what may be let go of its first step. */
  const starting = (form: "recorded" | "recorded, then started elsewhere" | "started elsewhere, then recorded") => {
    const state: Doc = { text: "kept" }
    const command: Command = { _tag: "Backup", doc: state }
    const init = { state, commands: [command] }
    const recorder = form === "started elsewhere, then recorded"
      ? record({ ...editor, init }, { limit })
      : record(editor, { limit })
    const started = form === "recorded, then started elsewhere" ? { ...recorder.program, init } : recorder.program
    // Each state that the run comes to, and each command that its steps decide.
    const states: Array<WeakRef<object>> = []
    const commands: Array<WeakRef<object>> = []
    const { app, run } = start(started as typeof editor, {
      flags: state,
      onApplied: ({ after, commands: decided }) => {
        states.push(new WeakRef<object>(after))
        for (const command of decided) commands.push(new WeakRef<object>(command))
      }
    })
    return {
      app,
      states,
      commands,
      run,
      latest: recorder.latest,
      first: [state, command].map((held) => new WeakRef<object>(held))
    }
  }

  for (
    const form of ["recorded", "recorded, then started elsewhere", "started elsewhere, then recorded"] as const
  ) {
    test(`of a program that is ${form}`, async () => {
      const { app, commands, first, latest, run, states } = starting(form)
      const fiber = Effect.runFork(run)
      const sent: Array<WeakRef<object>> = []
      const type = (text: string) => {
        const message: Message = { _tag: "Typed", text }
        sent.push(new WeakRef<object>(message))
        app.dispatch(message)
      }
      for (let typed = 1; typed <= 100; typed++) type(`${typed}`)
      const left = (held: ReadonlyArray<WeakRef<object>>) => held.filter((ref) => ref.deref() !== undefined).length
      // The current state is the run's own.
      const isLetGo = () =>
        left([...first, ...sent.slice(0, -limit), ...commands.slice(0, -limit)]) === 0 && left(states.slice(0, -1)) <= 2
      await collectUntil(isLetGo)
      // The run goes on, and the program that `record` gave, and its flags, are held by nobody else.
      expect(fiber.pollUnsafe()).toBeUndefined()
      expect(Opt.getOrThrow(latest())).toMatchObject({ _tag: "FromState" })
      expect({
        first: left(first),
        sent: left(sent.slice(0, -limit)),
        commands: left(commands.slice(0, -limit))
      }).toEqual({ first: 0, sent: 0, commands: 0 })
      expect(states).toHaveLength(100)
      expect(left(states.slice(0, -1))).toBeLessThanOrEqual(2)
      await Effect.runPromise(Fiber.interrupt(fiber))
    })
  }

  // The recorder is told of the program that `standalone` made, which holds the one that reads.
  const reader = program<{ state: Doc; message: Message; input: boolean }>().make({
    init: { state: { text: "" } },
    update: ({ text }) => () => ({ state: { text } }),
    makeViewModel: ({ text }, isLocked) => `${text} ${isLocked}`
  })
  test.each(["recorded, then made to stand alone", "made to stand alone, then recorded"] as const)(
    "of a program that reads a value and is started elsewhere, %s",
    async (form) => {
      const begin = () => {
        const state: Doc = { text: "kept" }
        const input = { flags: { input: true } }
        const started = { ...reader, init: { state } }
        const { app, run } = form === "recorded, then made to stand alone"
          ? start(standalone(record(started, { limit }).program), input)
          : start(record(standalone(started), { limit }).program, input)
        return { app, run, first: new WeakRef<object>(state) }
      }
      const { app, first, run } = begin()
      const fiber = Effect.runFork(run)
      for (let typed = 1; typed <= 100; typed++) app.dispatch({ _tag: "Typed", text: `${typed}` })
      await collectUntil(() => first.deref() === undefined)
      expect(fiber.pollUnsafe()).toBeUndefined()
      expect(first.deref()).toBeUndefined()
      await Effect.runPromise(Fiber.interrupt(fiber))
    }
  )
})
