import { reject } from "@fgaudo/effect-tea"
import { messagesSentBy } from "@fgaudo/effect-tea/snabbdom/testing"
import { applyAll, dispatchViolations, drive } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as fc from "fast-check"
import { view } from "./view.ts"
import {
  Drag,
  Hears,
  Limit,
  maxOf,
  type Message,
  type Model,
  type Slider,
  Sound,
  type Span,
  type State,
  type Track,
  update,
  volume
} from "./volume.ts"

const start = volume.init.state

// What an event of a pointer over a track reports: which pointer it is, where it is, and where the track lies, across
// the page. A track of no width is one the browser has not laid out, where a pointer is nowhere along it. The pointers
// are few, so that an event is often of the one that drags.
type Reported = Readonly<{ pointerId: number; clientX: number; left: number; width: number }>

const pointerId = fc.nat({ max: 2 })

const reported: fc.Arbitrary<Reported> = fc.record({
  pointerId,
  clientX: fc.double({ min: -500, max: 1500, noNaN: true }),
  left: fc.double({ min: -500, max: 1000, noNaN: true }),
  width: fc.oneof(fc.constant(0), fc.double({ min: 1, max: 1000, noNaN: true }))
})

const span: fc.Arbitrary<Span> = reported.map(({ left, width }) => ({ left, width }))

// Any valid state: the ringer within the bounds of its limit, and a drag of the media only while it is heard, since a
// mute ends one and a press while muted starts none.
const state: fc.Arbitrary<State> = fc.record({
  sound: fc.constantFrom(Sound.Audible(), Sound.Muted()),
  limit: fc.constantFrom(Limit.Full(), Limit.Quiet())
}).chain(({ sound, limit }) =>
  fc.record({
    media: fc.integer({ min: 0, max: 100 }),
    sound: fc.constant(sound),
    ringer: fc.integer({ min: 0, max: maxOf(limit) }),
    limit: fc.constant(limit),
    drag: fc.oneof(
      fc.constant(Drag.Idle()),
      fc.record({
        slider: sound._tag === "Muted" ? fc.constant<Slider>("Ringer") : fc.constantFrom<Slider>("Media", "Ringer"),
        pointerId,
        clientX: fc.double({ min: -500, max: 1500, noNaN: true }),
        track: span
      }).map(Drag.Dragging)
    )
  })
)

// A press at `clientX` on a track that lies from 0 to 100 across the page, where the pointer is as far along it.
const press = (slider: Slider, clientX: number): Message => ({
  _tag: "DragStarted",
  slider,
  pointerId: 1,
  clientX,
  left: 0,
  width: 100
})

// The moves and the end of a drag, of the pointer of the presses above.
const move = (clientX: number): Message => ({ _tag: "Moved", pointerId: 1, clientX })
const end: Message = { _tag: "DragEnded", pointerId: 1 }

// What a track's part of the model holds, each message filled with what its event reports, as the view fills it: the
// track of a drag sends a move twice, as the pointer moves and as it is let go of.
const heardOf = ({ hears }: Track, { clientX, left, pointerId, width }: Reported): ReadonlyArray<Message> => {
  switch (hears._tag) {
    case "Nothing":
      return []
    case "Press":
      return [{ ...hears.press, pointerId, clientX, left, width }]
    case "Drag":
      return [
        { ...hears.move, pointerId, clientX },
        { ...hears.move, pointerId, clientX },
        { ...hears.end, pointerId }
      ]
  }
}

// What the model holds, filled: the messages of its tracks and of its buttons, in the order the view draws them, for
// the test of the view below.
const messagesOf = ({ sound, limit, media, ringer }: Model, at: Reported): ReadonlyArray<Message> => [
  ...heardOf(media, at),
  sound._tag === "Muted" ? sound.unmute : sound.mute,
  ...heardOf(ringer, at),
  limit._tag === "Quiet" ? limit.full : limit.quiet
]

describe("volume", () => {
  // `update` alone: the rules, without running anything.
  describe("update", () => {
    test("a press sets the level where the pointer is along the track, within its bounds, and starts a drag", () => {
      const at = { _tag: "DragStarted", slider: "Media", pointerId: 1, clientX: 230, left: 200, width: 60 } as const
      expect(update(at)(start)).toEqual({
        state: {
          ...start,
          media: 50,
          drag: Drag.Dragging({ slider: "Media", pointerId: 1, clientX: 230, track: { left: 200, width: 60 } })
        }
      })
      const quiet = { ...start, ringer: 30, limit: Limit.Quiet() }
      expect(update(press("Ringer", 95))(quiet)).toEqual({
        state: {
          ...quiet,
          drag: Drag.Dragging({ slider: "Ringer", pointerId: 1, clientX: 95, track: { left: 0, width: 100 } })
        }
      })
    })

    test("a move sets the level where the pointer is along the track of the drag, within its bounds", () => {
      const track = { left: 200, width: 60 }
      const draggedTo = (clientX: number) => Drag.Dragging({ slider: "Media", pointerId: 1, clientX, track })
      const dragging = { ...start, drag: draggedTo(230) }
      expect(update(move(248.24))(dragging)).toEqual({ state: { ...start, media: 80, drag: draggedTo(248.24) } })
      expect(update(move(300))(dragging)).toEqual({ state: { ...start, media: 100, drag: draggedTo(300) } })
    })

    test("the end of the drag leaves the level where the drag left it", () => {
      const { state } = applyAll(update, [press("Media", 50), move(80), end], start)
      expect(state).toEqual({ ...start, media: 80 })
    })

    test("another finger on the track of a drag neither moves the slider nor ends the drag", () => {
      const dragging = applyAll(update, [press("Media", 40)], start).state
      expect(update({ _tag: "Moved", pointerId: 2, clientX: 90 })(dragging)).toEqual({ state: dragging })
      expect(update({ _tag: "DragEnded", pointerId: 2 })(dragging)).toEqual({ state: dragging })
    })

    // A pointer let go of where it was reports that point again: quiet hours have lowered the level since.
    test("a pointer that is where it was moves nothing, though the level has changed under it", () => {
      const { state } = applyAll(update, [
        press("Ringer", 60),
        { _tag: "QuietClicked" },
        { _tag: "FullClicked" },
        move(60),
        end
      ], start)
      expect(state).toEqual({ ...start, ringer: 30 })
    })

    // A track that the browser has not laid out has no point along it: the drag starts, and leaves the level.
    test("a press on a track with no width starts a drag that moves nothing", () => {
      const flat = { _tag: "DragStarted", slider: "Ringer", pointerId: 1, clientX: 10, left: 0, width: 0 } as const
      const { state } = applyAll(update, [flat, move(30)], start)
      expect(state).toEqual({
        ...start,
        drag: Drag.Dragging({ slider: "Ringer", pointerId: 1, clientX: 30, track: { left: 0, width: 0 } })
      })
    })

    test("muting leaves the media's level as it is, and unmuting gives it back", () => {
      const muted = { ...start, sound: Sound.Muted() }
      expect(update({ _tag: "MuteClicked" })(start)).toEqual({ state: muted })
      expect(volume.makeModel(muted).media).toEqual({ level: 0, max: 100, hears: Hears.Nothing() })
      expect(update({ _tag: "UnmuteClicked" })(muted)).toEqual({ state: start })
    })

    // The track is drawn at 0 with no press: a drag of it would move a level nobody sees. A drag of the ringer goes on.
    test("a mute ends a drag of the media, and a press drawn before it starts none", () => {
      const muted = { ...start, sound: Sound.Muted() }
      const media = applyAll(update, [press("Media", 40), { _tag: "MuteClicked" }], start).state
      expect(media).toEqual({ ...muted, media: 40 })
      expect(update(move(60))(media)).toBe(reject)
      const { drag } = applyAll(update, [press("Ringer", 40), { _tag: "MuteClicked" }], start).state
      expect(drag).toEqual(Drag.Dragging({
        slider: "Ringer",
        pointerId: 1,
        clientX: 40,
        track: { left: 0, width: 100 }
      }))
      expect(update(press("Media", 40))(muted)).toBe(reject)
    })

    test("quiet hours bring a louder ringer down to their maximum, and full volume leaves it there", () => {
      const quiet = { ...start, ringer: 30, limit: Limit.Quiet() }
      expect(update({ _tag: "QuietClicked" })(start)).toEqual({ state: quiet })
      expect(update({ _tag: "FullClicked" })(quiet)).toEqual({ state: { ...start, ringer: 30 } })
    })

    // Each move is put within the bounds the state holds when it arrives, whatever they were when the drag began.
    test("a move of the ringer is put within the bounds of quiet hours that began during the drag", () => {
      const quiet = applyAll(update, [press("Ringer", 50), move(90), { _tag: "QuietClicked" }, move(95)], start).state
      expect([quiet.ringer, quiet.drag._tag]).toEqual([30, "Dragging"])
      expect(applyAll(update, [move(10)], quiet).state.ringer).toBe(10)
    })

    test("a second press while a slider is dragged starts nothing", () => {
      const dragging = applyAll(update, [press("Ringer", 50)], start).state
      expect(update(press("Ringer", 60))(dragging)).toBe(reject)
      expect(update(press("Media", 60))(dragging)).toBe(reject)
    })

    // A view drawn before the drag ended may send them.
    test("a move, or an end, with nothing dragged is rejected", () => {
      expect(update(move(40))(start)).toBe(reject)
      expect(update(end)(start)).toBe(reject)
    })
  })

  // The model, for any state and whatever a pointer reports: every message it holds is accepted, each acts once when
  // sent twice, and nothing `update` accepts is missing. What the tracks of a drag hear of another finger does nothing,
  // nor does a move to where the pointer is.
  test("the model holds what update accepts, all of it, and each acts once when sent twice", () => {
    fc.assert(fc.property(state, reported, (before, at) => {
      // A tag at a time, so that a new message does not compile here until the test says what a user could ask with
      // it. Each message of a pointer is filled as the reader fills it.
      const { clientX, pointerId } = at
      const candidates: ReadonlyArray<Message> = Object.values(
        {
          MuteClicked: [{ _tag: "MuteClicked" }],
          UnmuteClicked: [{ _tag: "UnmuteClicked" }],
          QuietClicked: [{ _tag: "QuietClicked" }],
          FullClicked: [{ _tag: "FullClicked" }],
          DragStarted: [
            { _tag: "DragStarted", slider: "Media", ...at },
            { _tag: "DragStarted", slider: "Ringer", ...at }
          ],
          Moved: [{ _tag: "Moved", pointerId, clientX }],
          DragEnded: [{ _tag: "DragEnded", pointerId }]
        } satisfies { [Tag in Message["_tag"]]: ReadonlyArray<Extract<Message, { _tag: Tag }>> }
      ).flat()
      const held = messagesOf(volume.makeModel(before), at)
      const inert = (message: Message, { drag }: State) =>
        drag._tag === "Dragging"
        && (message._tag === "Moved" || message._tag === "DragEnded")
        && (message.pointerId !== drag.pointerId || (message._tag === "Moved" && message.clientX === drag.clientX))
      expect(dispatchViolations(update, { state: before, held, candidates, inert })).toEqual([])
    }))
  })

  // The view, checked with the tools of its renderer: `messagesSentBy`, of the snabbdom bridge, finds what the view
  // sends without a DOM, each control once, each message filled with what the event and the track report, here the
  // values given to the reader, with which the test compares it.
  test("the view sends what its model holds", () => {
    fc.assert(fc.property(state, reported, (before, at) => {
      const model = volume.makeModel(before)
      const reports = () => ({
        element: {
          getBoundingClientRect: () => ({ left: at.left, width: at.width }),
          setPointerCapture: () => undefined
        },
        event: {
          button: 0,
          buttons: 1,
          pointerId: at.pointerId,
          clientX: at.clientX,
          preventDefault: () => undefined
        }
      })
      expect(messagesSentBy<Model, Message>(view, model, reports)).toEqual(messagesOf(model, at))
    }))
  })

  // Two equal states built apart, by the same seed drawn twice, give two equal models, which a function in a model
  // would break, being made anew by each `makeModel`.
  test("the model is data: equal states, built apart, have equal models", () => {
    fc.assert(fc.property(fc.integer(), (seed) => {
      const [one] = fc.sample(state, { seed, numRuns: 1 })
      const [other] = fc.sample(state, { seed, numRuns: 1 })
      if (one === undefined || other === undefined) throw new Error("nothing sampled")
      expect(one).not.toBe(other)
      expect(Equal.equals(volume.makeModel(one), volume.makeModel(other))).toBe(true)
    }))
  })

  // The program as it runs, driven as a user drives it: the ringer is pressed on a track that lies from 100 to 300
  // across the page, moved, lowered by quiet hours under the drag, moved again and let go of.
  test("a user drags the ringer, and the slider ends where the pointer was let go of, within its bounds", async () => {
    const at = { pointerId: 1, left: 100, width: 200 }
    const ringer = ({ ringer }: Model) => ringer.hears
    const levels = await Effect.runPromise(
      drive(
        volume,
        Effect.fnUntraced(function*(driver) {
          const pressAt = (clientX: number) =>
            driver.send((model) => {
              const hears = ringer(model)
              return hears._tag === "Press" ? Opt.some({ ...hears.press, ...at, clientX }) : Opt.none()
            })
          const moveTo = (clientX: number) =>
            driver.send((model) => {
              const hears = ringer(model)
              return hears._tag === "Drag" ? Opt.some({ ...hears.move, pointerId: 1, clientX }) : Opt.none()
            })
          const level = Effect.map(driver.model, (model) => model.ringer.level)
          yield* pressAt(120)
          const pressed = yield* level
          yield* moveTo(280)
          const loud = yield* level
          yield* driver.send((model) => model.limit._tag === "Full" ? Opt.some(model.limit.quiet) : Opt.none())
          yield* moveTo(290)
          const quiet = yield* level
          yield* moveTo(144)
          yield* driver.send((model) => {
            const hears = ringer(model)
            return hears._tag === "Drag" ? Opt.some({ ...hears.end, pointerId: 1 }) : Opt.none()
          })
          return [pressed, loud, quiet, yield* level, ringer(yield* driver.model)._tag]
        })
      )
    )
    expect(levels).toEqual([10, 90, 30, 22, "Press"])
  })
})
