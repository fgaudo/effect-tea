import { reject } from "@fgaudo/effect-tea"
import { messagesSentBy } from "@fgaudo/effect-tea/snabbdom/testing"
import { applyAll, dispatchViolations, drive } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as fc from "fast-check"
import { inPage } from "../page.test_dom.ts"
import { counter, type Message, type State, update, type ViewModel } from "./counter.ts"
import { view as reactView } from "./view-react.tsx"
import { view } from "./view-snabbdom.ts"

// The reader is also the test of the view's, below.
// #region reader
// What the view model holds: the messages of its controls, a case at a time, in the order the view draws them.
const messagesOf = (viewModel: ViewModel): ReadonlyArray<Message> =>
  viewModel._tag === "Counting" ? [viewModel.decrement, viewModel.increment] : [viewModel.increment]
// #endregion reader

describe("counter", () => {
  // #region update
  // Any valid state: a count from zero up.
  const states: fc.Arbitrary<State> = fc.nat(1_000).map((count) => ({ count }))

  // `update` alone: pure, no runtime.
  test("counts up and down", () => {
    expect(applyAll(update, ["Increment", "Increment", "Decrement"], { count: 0 }).state).toEqual({ count: 1 })
  })

  test("rejects going below zero", () => {
    expect(update("Decrement")({ count: 0 })).toBe(reject)
  })

  // The view model, for any count: every message it holds is accepted, and nothing `update` accepts is missing from
  // it. Both buttons are meant to repeat.
  test("the view model holds what update accepts, all of it", async () => {
    await fc.assert(fc.property(states, (state) => {
      expect(dispatchViolations(update, {
        state,
        held: messagesOf(counter.makeViewModel(state)),
        candidates: ["Increment", "Decrement"],
        repeatable: () => true
      })).toEqual([])
    }))
  })
  // #endregion update

  // The view, checked with the tools of its renderer: `messagesSentBy`, of the snabbdom bridge, finds what the view
  // sends without a DOM, each control once, which the test compares with what the reader returns.
  test("the view sends what its view model holds", async () => {
    await fc.assert(fc.property(states, (state) => {
      const viewModel = counter.makeViewModel(state)
      expect(messagesSentBy<ViewModel, Message>(view, viewModel)).toEqual(messagesOf(viewModel))
    }))
  })

  describe("the view in React", () => {
    const sentBy = inPage()

    test("sends what its view model holds", async () => {
      await fc.assert(fc.property(states, (state) => {
        const viewModel = counter.makeViewModel(state)
        expect(sentBy(reactView, viewModel)).toEqual(messagesOf(viewModel))
      }))
    })
  })

  // Two equal states built apart, as `fc.clone` draws them, give two equal view models, which a function in a view
  // model would break, being made anew by each `makeViewModel`.
  test("the view model is data: equal states, built apart, have equal view models", async () => {
    await fc.assert(fc.property(fc.clone(states, 2), ([one, other]) => {
      expect(one).not.toBe(other)
      expect(Equal.equals(counter.makeViewModel(one), counter.makeViewModel(other))).toBe(true)
    }))
  })

  // #region drive
  // The program as it runs, driven like a user would.
  test("a user clicks +, + and −", async () => {
    const count = await Effect.runPromise(drive(
      counter,
      Effect.fnUntraced(function*(driver) {
        yield* driver.send((viewModel) => Opt.some(viewModel.increment))
        yield* driver.send((viewModel) => viewModel.count === 1 ? Opt.some(viewModel.increment) : Opt.none())
        yield* driver.send((viewModel) =>
          viewModel._tag === "Counting" && viewModel.count === 2 ? Opt.some(viewModel.decrement) : Opt.none()
        )
        return yield* driver.waitFor((viewModel) => viewModel.count === 1 ? Opt.some(viewModel.count) : Opt.none())
      })
    ))
    expect(count).toBe(1)
  })
  // #endregion drive
})
