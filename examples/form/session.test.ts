// The form with a bug, which a user's double click finds: recorded as it dies, shrunk, and played on the form without it.
import { program, reject } from "@fgaudo/effect-tea"
import { record, replay, type Session, shrink } from "@fgaudo/effect-tea/recorder"
import { drive } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Opt from "effect/Option"
import * as Schema from "effect/Schema"
import * as fc from "fast-check"
import { Command, form, type Message, type State, update } from "./form.ts"
import { codec, reportOf } from "./session.ts"
import { Storage, StorageError } from "./storage.ts"

const typed = (value: string): Message => ({ _tag: "NameTyped", value })
const clicked: Message = { _tag: "SaveClicked" }

const formWith = (
  { makeModel = form.makeModel, update: change = update }: Partial<Pick<typeof form, "makeModel" | "update">>
): typeof form =>
  program<{ state: State; command: Command; message: Message }>().make({
    init: form.init,
    update: change,
    runCommand: form.runCommand,
    makeModel
  })

// The bug: a second click on Save saves again, and the second answer finds nothing saving.
const savingTwice: typeof update = (message) => (state) =>
  message._tag === "SaveClicked" && state.draft._tag === "Saving"
    ? { state, commands: [Command.Save({ name: state.draft.name.trim() })] }
    : update(message)(state)
const savesTwice = formWith({ update: savingTwice })

/** The session of a user who types and saves "Ada", then "Bo" with a double click, on a form that dies of it. */
const crashed = async (program: typeof form, where = "update"): Promise<Session<typeof form>> => {
  const recorder = record(program)
  const exit = await Effect.runPromiseExit(
    drive(
      recorder.program,
      Effect.fnUntraced(function*({ send, waitFor }) {
        for (const message of [typed("A"), typed("Ada"), clicked]) yield* send(() => Opt.some(message))
        yield* waitFor(({ saved }) => saved.length > 0 ? Opt.some(saved) : Opt.none())
        for (const message of [typed("B"), typed("Bo"), clicked, clicked]) yield* send(() => Opt.some(message))
        return yield* Effect.never
      })
    ).pipe(Effect.provideService(Storage, Storage.of({ save: () => Effect.void })))
  )
  expect(Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined).toMatchObject({ where })
  return Opt.getOrThrow(recorder.session())
}

// #region pinned
// Printed by `shrink`, from the session of a crash.
const twoClicks: Schema.Json = {
  format: 1,
  _tag: "FromStart",
  steps: [
    { message: { _tag: "NameTyped", value: "xx" }, origin: { _tag: "Dispatch" }, outcome: "Applied" },
    { message: { _tag: "SaveClicked" }, origin: { _tag: "Dispatch" }, outcome: "Applied" },
    { message: { _tag: "SaveClicked" }, origin: { _tag: "Dispatch" }, outcome: "Applied" },
    {
      message: { _tag: "SaveSucceeded", name: "xx" },
      origin: { _tag: "Command", step: 2, at: 0, tags: "Save" },
      outcome: "Applied"
    },
    {
      message: { _tag: "SaveSucceeded", name: "xx" },
      origin: { _tag: "Command", step: 3, at: 0, tags: "Save" },
      outcome: "Died"
    }
  ]
}

test("two clicks on Save save once", () => {
  const { died, outcomes } = replay(form, Schema.decodeSync(codec)(twoClicks))
  expect(died).toEqual(Opt.none())
  expect(outcomes.join(" ")).toMatchInlineSnapshot(`"Applied Applied Ignored Applied Impossible"`)
})
// #endregion pinned

test("the session of a run that dies is shrunk to those two clicks, and dies on the form with the bug alone", async () => {
  const { same, session } = reportOf(savesTwice, await crashed(savesTwice))
  expect(same).toBe(true)
  const read = Schema.decodeUnknownSync(codec)(JSON.parse(JSON.stringify(session)))
  expect(read.steps).toHaveLength(10)
  const part = Opt.getOrThrow(shrink(savesTwice, read))
  expect(Schema.encodeSync(codec)(part)).toEqual(twoClicks)
  expect(Opt.isSome(replay(savesTwice, part).died)).toBe(true)
  expect(replay(form, read).died).toEqual(Opt.none())
})

describe("a report says that its session no longer ends as the run did", () => {
  const sent = (program: typeof form, session: Session<typeof form>) => {
    const { same, session: written } = reportOf(program, session)
    return { same, ...replay(program, Schema.decodeSync(codec)(written)) }
  }

  // The hidden session comes to the same outcomes, and dies of nothing.
  test("where the model dies of what was typed", async () => {
    const drawsNoBo = formWith({
      makeModel: (state) => {
        if (state.draft.name === "Bo") throw new Error("a bug of a name")
        return form.makeModel(state)
      }
    })
    const session = await crashed(drawsNoBo, "render")
    expect(Opt.isSome(replay(drawsNoBo, session).died)).toBe(true)
    expect(sent(drawsNoBo, session)).toMatchObject({ alike: true, died: Opt.none(), same: false })
  })

  // The hidden session dies of the same defect, and by another history.
  test("where `update` ignored what was typed", async () => {
    const ignoresB = formWith({
      update: (message) => message._tag === "NameTyped" && message.value === "B" ? () => reject : savingTwice(message)
    })
    const session = await crashed(ignoresB)
    const { alike, died, same } = sent(ignoresB, session)
    expect(String(died)).toBe(String(replay(ignoresB, session).died))
    expect([alike, same]).toEqual([false, false])
  })
})

// Texts of any kind, blank ones too, saves that succeed and saves that fail, with small limits, so that sessions that
// begin at a state are among them.
test("what is hidden changes nothing of what the form does, and no text is left", async () => {
  const text = fc.oneof(fc.string({ unit: "grapheme" }), fc.constantFrom("  ", "Ada", "error"))
  const acts = fc.array(fc.oneof(text.map(typed), fc.constant(clicked)), { minLength: 1, maxLength: 20 })
  const storage = Storage.of({
    save: (name) => name === "error" ? Effect.fail(new StorageError({ cause: name })) : Effect.void
  })
  const seen = new Set<string>()
  await fc.assert(fc.property(acts, fc.constantFrom(1, 2, 4, 100), async (messages, limit) => {
    const recorder = record(form, { limit })
    await Effect.runPromise(
      drive(
        recorder.program,
        Effect.fnUntraced(function*({ send, waitFor }) {
          for (const message of messages) {
            yield* send(() => Opt.some(message))
            yield* waitFor(({ editor }) => editor._tag === "Saving" ? Opt.none() : Opt.some(editor))
          }
        })
      ).pipe(Effect.provideService(Storage, storage))
    )
    const written = Schema.encodeSync(codec)(Opt.getOrThrow(recorder.session()))
    const session = Schema.decodeSync(codec)(written)
    const { alike, died } = replay(form, session)
    expect([alike, died]).toEqual([true, Opt.none()])
    if (session._tag === "FromState") {
      const { draft, saved } = session.state
      if (saved.length > 0) seen.add("saved")
      if (draft._tag === "Editing" && Opt.isSome(draft.failed)) seen.add("failed")
    }
    for (const { message } of session.steps) seen.add(message._tag)
    JSON.parse(JSON.stringify(written), (key, value) => {
      if (typeof value === "string" && !["_tag", "tags", "outcome"].includes(key)) expect(value).toMatch(/^[x\s]*$/)
      return value
    })
  }))
  expect(Array.from(seen).sort()).toEqual([
    "NameTyped",
    "SaveClicked",
    "SaveFailed",
    "SaveSucceeded",
    "failed",
    "saved"
  ])
})
