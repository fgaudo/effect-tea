import type { View } from "@fgaudo/effect-tea/react"
import { applyAll, dispatchViolations, rehearse, stateOf } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as fc from "fast-check"
import { createElement } from "react"
import { inPage, over } from "../page.test_dom.ts"
import { namedMessages } from "./named.test_reader.ts"
import { type Message, named, type State, type ViewModel } from "./named.ts"
import * as Timer from "./timer.ts"
import { NamedView } from "./view.tsx"

const state: fc.Arbitrary<State> = fc.record({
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
}).map(({ name, timer }) => stateOf(named, { name }, { Timer: timer }))

// #region candidates
// What a user could ask of a named timer, a tag at a time: what is typed, with the text given, and its timer's clicks,
// wrapped.
const candidatesOf = (text: string): ReadonlyArray<Message> =>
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
    } satisfies { [Tag in Message["_tag"]]: ReadonlyArray<Extract<Message, { _tag: Tag }>> }
  ).flat()
// #endregion candidates

describe("named", () => {
  // #region update
  test("a name typed is stored", () => {
    const start = named.init.state
    expect(applyAll(named.update, [{ _tag: "NameTyped", value: "Tea" }], start)).toEqual({
      state: { ...start, own: { name: "Tea" } },
      commands: [],
      events: []
    })
  })
  // #endregion update

  // #region violations
  // What is typed is filled with a text other than the name the view model shows: the same text would change nothing.
  test("the view model holds what update accepts, all of it, and each acts once when sent twice", async () => {
    await fc.assert(fc.property(state, (before) => {
      const viewModel = named.makeViewModel(before)
      expect(dispatchViolations(named.update, {
        state: before,
        held: namedMessages(viewModel, `${viewModel.name}1`),
        candidates: candidatesOf(`${viewModel.name}1`),
        repeatable: (message) =>
          message._tag === "Timer"
          && (message.message._tag === "MoreClicked" || message.message._tag === "LessClicked")
      })).toEqual([])
    }))
  })
  // #endregion violations

  // For any state, the ticks of its timer while the timer runs: the test reads the child, and leaves the number of its
  // instance to the library.
  test("listens to the ticks of its timer exactly while the timer runs", async () => {
    await fc.assert(fc.property(state, (before) => {
      const running = Opt.getOrThrow(before.children.Timer).state.phase._tag === "Running"
      expect(named.subscriptions(before).map(({ _tag, key }) => ({ _tag, key })))
        .toEqual(running ? [{ _tag: "Timer", key: "ticks" }] : [])
    }))
  })

  // The view, drawn with React in a DOM: the test uses each control of the page once, the field first, and compares what
  // they sent with what the reader returns.
  describe("the view", () => {
    const sentBy = inPage()
    const view: View<ViewModel, Message> = (viewModel, dispatch) => createElement(NamedView, { viewModel, dispatch })

    test("sends what its view model holds", async () => {
      await fc.assert(fc.property(state, (before) => {
        const viewModel = named.makeViewModel(before)
        expect(sentBy(view, viewModel)).toEqual(namedMessages(viewModel, over(viewModel.name)))
      }))
    })
  })

  // Two equal states built apart, as `fc.clone` draws them, give two equal view models, which a function in a view
  // model would break, being made anew by each `makeViewModel`. Each is built by `stateOf`, so that no child's view
  // model is kept from the other.
  test("the view model is data: equal states, built apart, have equal view models", async () => {
    await fc.assert(fc.property(fc.clone(state, 2), ([one, other]) => {
      expect(one).not.toBe(other)
      expect(Equal.equals(named.makeViewModel(one), named.makeViewModel(other))).toBe(true)
    }))
  })

  // #region rehearse
  // What is typed is sent from the view model, filled as the view fills it, and so is the click on "Start".
  test("a user names a timer, then starts it", async () => {
    const started = await Effect.runPromise(
      rehearse(
        named,
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.send(({ typed }) => Opt.some({ ...typed, value: "Tea" }))
          yield* rehearsal.send(({ timer }): Opt.Option<Message> =>
            timer._tag === "Setting" ? Opt.some({ _tag: "Timer", message: timer.start }) : Opt.none()
          )
          return yield* rehearsal.viewModel
        })
      )
    )
    expect(started.name).toBe("Tea")
    expect(started.timer._tag).toBe("Running")
  })
  // #endregion rehearse
})
