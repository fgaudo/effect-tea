import { reject } from "@fgaudo/effect-tea"
import { applyAll, dispatchViolations, stateOf } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Equal from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as Opt from "effect/Option"
import * as fc from "fast-check"
import { inPage, over } from "../page.test_dom.ts"
import { type Message, namedTimers, type State, type ViewModel } from "./named-timers.ts"
import { namedMessages } from "./named.test_reader.ts"
import * as Named from "./named.ts"
import * as Timer from "./timer.ts"
import { namedTimersView } from "./view.tsx"

const to = (id: number, message: Named.Message): Message => ({ _tag: "Timer", id, message })

/** What the user types into the name of the timer `id`, which its view model shows. */
const typing = (viewModel: ViewModel, id: number, text: string): Message => {
  const entry = viewModel.timers.find((entry) => entry.id === id)
  if (entry === undefined) throw new Error(`no timer ${id} in the view model`)
  return to(id, { ...entry.viewModel.typed, value: text })
}

// What the view model holds, in the order the view draws it: the list's own messages, and each timer's with its id,
// wrapped as the list receives them, what is typed filled with the text that `texts` gives for the name shown.
const messagesOf = (viewModel: ViewModel, texts: (name: string) => string): ReadonlyArray<Message> => [
  viewModel.add,
  ...viewModel.timers.flatMap(({ id, viewModel, remove }) => [
    ...namedMessages(viewModel, texts(viewModel.name)).map((message) => to(id, message)),
    remove
  ])
]

const state: fc.Arbitrary<State> = fc
  .uniqueArray(
    fc.record({
      id: fc.integer({ min: 1, max: 20 }),
      timer: fc.record({
        name: fc.string(),
        timer: fc.record({
          minutes: fc.constantFrom(1, 2),
          phase: fc.constantFrom(
            Timer.Phase.Setting(),
            Timer.Phase.Running({ secondsLeft: 30 }),
            Timer.Phase.Paused({ secondsLeft: 30 }),
            Timer.Phase.Finished()
          )
        })
      })
    }),
    { selector: (entry) => entry.id, maxLength: 4 }
  )
  // The ids ascend, as each is added after the last.
  .map((entries) => [...entries].sort((one, other) => one.id - other.id))
  // A named timer is a parent too: its state is made as the list's is, from its own and from its timer's.
  .map((entries) =>
    stateOf(namedTimers, { nextId: 21, ids: entries.map((entry) => entry.id) }, {
      Timer: entries.map((entry) =>
        [entry.id, stateOf(Named.named, { name: entry.timer.name }, { Timer: entry.timer.timer })] as const
      )
    })
  )

/** The named timers that the library keeps, in the order the list holds their ids in: each name, and its timer. */
const kept = (state: State) =>
  state.own.ids.map((id) => {
    const named = Opt.getOrThrow(HashMap.get(state.children.Timer, id)).state
    return { name: named.own.name, timer: Opt.getOrThrow(named.children.Timer).state }
  })

// What a user could ask of a named timer, a tag at a time: what is typed, with the text given, and its timer's clicks.
const namedCandidates = (text: string): ReadonlyArray<Named.Message> =>
  Object.values(
    {
      NameTyped: [{ _tag: "NameTyped", value: text }],
      Timer: Object.values(
        {
          MoreClicked: [{ _tag: "MoreClicked" }],
          LessClicked: [{ _tag: "LessClicked" }],
          StartClicked: [{ _tag: "StartClicked" }],
          PauseClicked: [{ _tag: "PauseClicked" }],
          ResumeClicked: [{ _tag: "ResumeClicked" }],
          ResetClicked: [{ _tag: "ResetClicked" }],
          // Only the clock sends it.
          Ticked: []
        } satisfies { [Tag in Timer.Message["_tag"]]: ReadonlyArray<Extract<Timer.Message, { _tag: Tag }>> }
      ).flat().map((message) => ({ _tag: "Timer", message }) as const)
    } satisfies { [Tag in Named.Message["_tag"]]: ReadonlyArray<Extract<Named.Message, { _tag: Tag }>> }
  ).flat()

// What a user can ask of the list, a tag at a time: adding a timer, and removing or using each one, what is typed
// into its name a text other than the one it shows.
const candidatesOf = (viewModel: ViewModel): ReadonlyArray<Message> =>
  Object.values(
    {
      AddClicked: [{ _tag: "AddClicked" }],
      RemoveClicked: viewModel.timers.map(({ id }) => ({ _tag: "RemoveClicked", id })),
      Timer: viewModel.timers.flatMap(({ id, viewModel }) =>
        namedCandidates(over(viewModel.name)).map((message) => ({ _tag: "Timer", id, message }))
      )
    } satisfies { [Tag in Message["_tag"]]: ReadonlyArray<Extract<Message, { _tag: Tag }>> }
  ).flat()

describe("named timers", () => {
  test("each timer keeps its own name", () => {
    const added = applyAll(namedTimers.update, [{ _tag: "AddClicked" }], namedTimers.init.state).state
    const drawn = namedTimers.makeViewModel(added)
    const { state, commands } = applyAll(namedTimers.update, [
      typing(drawn, 1, "Tea"),
      typing(drawn, 2, "Pasta")
    ], added)
    expect(state.own).toEqual({ nextId: 3, ids: [1, 2] })
    expect(kept(state)).toEqual([
      { name: "Tea", timer: Timer.timer.init.state },
      { name: "Pasta", timer: Timer.timer.init.state }
    ])
    expect(commands).toEqual([])
  })

  test("a removed timer is gone, and a name typed into it is rejected", () => {
    const drawn = namedTimers.makeViewModel(namedTimers.init.state)
    const { state, commands } = applyAll(namedTimers.update, [{ _tag: "RemoveClicked", id: 1 }], namedTimers.init.state)
    expect(state.own).toEqual({ nextId: 2, ids: [] })
    expect(kept(state)).toEqual([])
    expect(commands).toEqual([])
    expect(namedTimers.update(typing(drawn, 1, "Tea"))(state)).toBe(reject)
  })

  test("the view model holds what update accepts, all of it, and each acts once when sent twice", async () => {
    await fc.assert(fc.property(state, (before) => {
      const viewModel = namedTimers.makeViewModel(before)
      expect(dispatchViolations(namedTimers.update, {
        state: before,
        held: messagesOf(viewModel, over),
        candidates: candidatesOf(viewModel),
        repeatable: (message) =>
          message._tag === "AddClicked"
          || (message._tag === "Timer" && message.message._tag === "Timer"
            && (message.message.message._tag === "MoreClicked" || message.message.message._tag === "LessClicked"))
      })).toEqual([])
    }))
  })

  // For any state, the timers that run tick, each under its own key, and no other: the test reads the child, its id
  // and its timer, by id, and leaves the numbers of their instances, and the order of the keys, to the library.
  test("listens to the ticks of the running timers, and of no other", async () => {
    await fc.assert(fc.property(state, (before) => {
      const running = before.own.ids.filter((id, i) => kept(before)[i]?.timer.phase._tag === "Running")
      const heard = namedTimers.subscriptions(before).map(({ _tag, id, key }) => ({
        _tag,
        id,
        key: { _tag: key._tag, key: key.key }
      }))
      expect([...heard].sort((a, b) => a.id - b.id)).toEqual(
        [...running].sort((a, b) => a - b).map((id) => ({ _tag: "Timer", id, key: { _tag: "Timer", key: "ticks" } }))
      )
    }))
  })

  // The view, drawn with React in a DOM: the test uses each control of the page once, each timer's through its own
  // dispatch, the field of its name first, and compares what they sent with what the reader returns.
  describe("the view", () => {
    const sentBy = inPage()

    test("sends what its view model holds", async () => {
      await fc.assert(fc.property(state, (before) => {
        const viewModel = namedTimers.makeViewModel(before)
        expect(sentBy(namedTimersView, viewModel)).toEqual(messagesOf(viewModel, over))
      }))
    })
  })

  // Two equal states built apart, as `fc.clone` draws them, give two equal view models, which a function in a view
  // model would break, being made anew by each `makeViewModel`. Each is built by `stateOf`, so that no child's view
  // model is kept from the other.
  test("the view model is data: equal states, built apart, have equal view models", async () => {
    await fc.assert(fc.property(fc.clone(state, 2), ([one, other]) => {
      expect(one).not.toBe(other)
      expect(Equal.equals(namedTimers.makeViewModel(one), namedTimers.makeViewModel(other))).toBe(true)
    }))
  })
})
