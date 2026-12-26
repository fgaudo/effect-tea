import { reject } from "@fgaudo/effect-tea"
import { applyAll, dispatchViolations } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as fc from "fast-check"
import { inPage } from "../page.test_dom.ts"
import { duration, type Message, type State, update, type ViewModel } from "./duration.ts"
import { durationView } from "./view.tsx"

// Any valid state: one minute or more.
const state: fc.Arbitrary<State> = fc.integer({ min: 1, max: 1_000 }).map((minutes) => ({ minutes }))

// What the view model holds: the messages of its controls, in the order the view draws them, for the test of the view
// below.
const messagesOf = (viewModel: ViewModel): ReadonlyArray<Message> => [...Opt.toArray(viewModel.less), viewModel.more]

describe("duration", () => {
  test("adds a minute", () => {
    expect(applyAll(update, ["More"], { minutes: 1 }).state).toEqual({ minutes: 2 })
  })

  test("takes a minute away, and rejects going below one", () => {
    expect(applyAll(update, ["Less"], { minutes: 2 }).state).toEqual({ minutes: 1 })
    expect(update("Less")({ minutes: 1 })).toBe(reject)
  })

  test("the view model holds what update accepts, all of it", async () => {
    await fc.assert(fc.property(state, (before) => {
      expect(dispatchViolations(update, {
        state: before,
        held: messagesOf(duration.makeViewModel(before)),
        candidates: ["More", "Less"],
        repeatable: () => true
      })).toEqual([])
    }))
  })

  // The view, drawn with React in a DOM: the test uses each control of the page once, and compares what they sent with
  // what the reader returns.
  describe("the view", () => {
    const sentBy = inPage()

    test("sends what its view model holds", async () => {
      await fc.assert(fc.property(state, (before) => {
        const viewModel = duration.makeViewModel(before)
        expect(sentBy(durationView, viewModel)).toEqual(messagesOf(viewModel))
      }))
    })
  })

  // Two equal states built apart, as `fc.clone` draws them, give two equal view models, which a function in a view
  // model would break, being made anew by each `makeViewModel`.
  test("the view model is data: equal states, built apart, have equal view models", async () => {
    await fc.assert(fc.property(fc.clone(state, 2), ([one, other]) => {
      expect(one).not.toBe(other)
      expect(Equal.equals(duration.makeViewModel(one), duration.makeViewModel(other))).toBe(true)
    }))
  })
})
