import { InvariantDefect, reject } from "@fgaudo/effect-tea"
import { messagesSentBy } from "@fgaudo/effect-tea/snabbdom/testing"
import { applyAll, dispatchViolations, drive, rehearse } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as Stream from "effect/Stream"
import * as fc from "fast-check"
import { view } from "./view.ts"
import {
  Drag,
  Key,
  Limit,
  maxOf,
  type Message,
  type Model,
  Pointer,
  type Slider,
  Sound,
  type Span,
  type State,
  update,
  volume
} from "./volume.ts"

const start = volume.init.state

// Which pointer pressed, where it is, and where the track lies, across the page: a track of no width is one the browser
// has not laid out, where a pointer is nowhere along it.
type Pressed = Readonly<{ pointerId: number; clientX: number; left: number; width: number }>

const pressed: fc.Arbitrary<Pressed> = fc.record({
  pointerId: fc.nat(),
  clientX: fc.double({ min: -500, max: 1500, noNaN: true }),
  left: fc.double({ min: -500, max: 1000, noNaN: true }),
  width: fc.oneof(fc.constant(0), fc.double({ min: 1, max: 1000, noNaN: true }))
})

const span: fc.Arbitrary<Span> = pressed.map(({ left, width }) => ({ left, width }))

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
        pointerId: fc.nat(),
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

// What the model holds, with which pointer pressed, where it is and where the track lies filled in each press, as the
// view fills them: the messages of its buttons and of its tracks, in the order the view draws them, for the test of the
// view below. The moves of a drag are a subscription's.
const messagesOf = ({ sound, limit, media, ringer }: Model, at: Pressed): ReadonlyArray<Message> => [
  ...Opt.toArray(Opt.map(media.press, (press) => ({ ...press, ...at }))),
  sound._tag === "Muted" ? sound.unmute : sound.mute,
  ...Opt.toArray(Opt.map(ringer.press, (press) => ({ ...press, ...at }))),
  limit._tag === "Quiet" ? limit.full : limit.quiet
]

// What a key sends, as `messagesOf` says what the model holds: a drag sends a move to wherever the pointer is, and
// its release.
const heardFrom = (_: Key, clientX: number): ReadonlyArray<Message> => [
  { _tag: "Moved", clientX },
  { _tag: "DragEnded" }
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
          drag: Drag.Dragging({ slider: "Media", pointerId: 1, track: { left: 200, width: 60 } })
        }
      })
      const quiet = { ...start, ringer: 30, limit: Limit.Quiet() }
      expect(update(press("Ringer", 95))(quiet)).toEqual({
        state: { ...quiet, drag: Drag.Dragging({ slider: "Ringer", pointerId: 1, track: { left: 0, width: 100 } }) }
      })
    })

    test("a move sets the level where the pointer is along the track of the drag, within its bounds", () => {
      const dragging = {
        ...start,
        drag: Drag.Dragging({ slider: "Media", pointerId: 1, track: { left: 200, width: 60 } })
      }
      expect(update({ _tag: "Moved", clientX: 248.24 })(dragging)).toEqual({ state: { ...dragging, media: 80 } })
      expect(update({ _tag: "Moved", clientX: 300 })(dragging)).toEqual({ state: { ...dragging, media: 100 } })
    })

    test("a release ends the drag, and leaves the level where the drag left it", () => {
      const dragging = {
        ...start,
        media: 80,
        drag: Drag.Dragging({ slider: "Media", pointerId: 1, track: { left: 0, width: 100 } })
      }
      expect(update({ _tag: "DragEnded" })(dragging)).toEqual({ state: { ...start, media: 80 } })
    })

    // A track that the browser has not laid out has no point along it: the drag starts, and leaves the level.
    test("a press on a track with no width starts a drag that moves nothing", () => {
      const flat = { _tag: "DragStarted", slider: "Ringer", pointerId: 1, clientX: 10, left: 0, width: 0 } as const
      const { state } = applyAll(update, [flat, { _tag: "Moved", clientX: 30 }], start)
      expect(state).toEqual({
        ...start,
        drag: Drag.Dragging({ slider: "Ringer", pointerId: 1, track: { left: 0, width: 0 } })
      })
    })

    test("muting leaves the media's level as it is, and unmuting gives it back", () => {
      const muted = { ...start, sound: Sound.Muted() }
      expect(update({ _tag: "MuteClicked" })(start)).toEqual({ state: muted })
      expect(volume.makeModel(muted).media).toEqual({ level: 0, max: 100, press: Opt.none() })
      expect(update({ _tag: "UnmuteClicked" })(muted)).toEqual({ state: start })
    })

    // The track is drawn at 0 with no press: a drag of it would move a level nobody sees. A drag of the ringer goes on.
    test("a mute ends a drag of the media, and a press drawn before it starts none", () => {
      const track = { left: 0, width: 100 }
      const muted = { ...start, sound: Sound.Muted() }
      expect(
        update({ _tag: "MuteClicked" })({ ...start, drag: Drag.Dragging({ slider: "Media", pointerId: 1, track }) })
      )
        .toEqual({ state: muted })
      expect(
        update({ _tag: "MuteClicked" })({ ...start, drag: Drag.Dragging({ slider: "Ringer", pointerId: 1, track }) })
      )
        .toEqual({ state: { ...muted, drag: Drag.Dragging({ slider: "Ringer", pointerId: 1, track }) } })
      expect(update(press("Media", 40))(muted)).toBe(reject)
    })

    test("quiet hours bring a louder ringer down to their maximum, and full volume leaves it there", () => {
      const quiet = { ...start, ringer: 30, limit: Limit.Quiet() }
      expect(update({ _tag: "QuietClicked" })(start)).toEqual({ state: quiet })
      expect(update({ _tag: "FullClicked" })(quiet)).toEqual({ state: { ...start, ringer: 30 } })
    })

    // The moves are the program's own messages: each is put within the bounds the state holds when it arrives,
    // whatever they were when the drag began.
    test("a move of the ringer is put within the bounds of quiet hours that began during the drag", () => {
      const quiet = {
        ...start,
        limit: Limit.Quiet(),
        drag: Drag.Dragging({ slider: "Ringer", pointerId: 1, track: { left: 0, width: 100 } })
      }
      const { state } = applyAll(update, [
        press("Ringer", 50),
        { _tag: "Moved", clientX: 90 },
        { _tag: "QuietClicked" },
        { _tag: "Moved", clientX: 95 },
        { _tag: "Moved", clientX: 10 }
      ], start)
      expect(state).toEqual({ ...quiet, ringer: 10 })
      const quietened = applyAll(update, [press("Ringer", 50), { _tag: "QuietClicked" }, {
        _tag: "Moved",
        clientX: 95
      }], start)
      expect(quietened.state).toEqual({ ...quiet, ringer: 30 })
    })

    test("a second press while a slider is dragged starts nothing", () => {
      const dragging = applyAll(update, [press("Ringer", 50)], start).state
      expect(update(press("Ringer", 60))(dragging)).toBe(reject)
      expect(update(press("Media", 60))(dragging)).toBe(reject)
    })

    // Only a drag's subscription sends moves, and it stops with the drag: a move anywhere else is a bug.
    test("dies on a move, or a release, with nothing dragged", () => {
      expect(() => update({ _tag: "Moved", clientX: 40 })(start)).toThrow(InvariantDefect)
      expect(() => update({ _tag: "DragEnded" })(start)).toThrow(InvariantDefect)
    })
  })

  // The model, for any state and wherever the pointer is pressed: every message it holds is accepted, each acts once
  // when sent twice, and nothing `update` accepts is missing, but the moves, which no control sends. A press always
  // acts, since it starts a drag, so no value of it is `inert`.
  test("the model holds what update accepts, all of it, and each acts once when sent twice", () => {
    fc.assert(fc.property(state, pressed, (before, at) => {
      // A tag at a time, so that a new message does not compile here until the test says what a user could ask with
      // it: the moves and the release are a drag's subscription's. The presses are filled as the reader fills them.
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
          Moved: [],
          DragEnded: []
        } satisfies { [Tag in Message["_tag"]]: ReadonlyArray<Extract<Message, { _tag: Tag }>> }
      ).flat()
      const held = messagesOf(volume.makeModel(before), at)
      expect(dispatchViolations(update, { state: before, held, candidates })).toEqual([])
    }))
  })

  // The view, checked with the tools of its renderer: `messagesSentBy`, of the snabbdom bridge, finds what the view
  // sends without a DOM, each control once, each press filled with what the event and the track report, here the
  // values given to the reader, with which the test compares it.
  test("the view sends what its model holds", () => {
    fc.assert(fc.property(state, pressed, (before, at) => {
      const model = volume.makeModel(before)
      const reports = () => ({
        element: { getBoundingClientRect: () => ({ left: at.left, width: at.width }) },
        event: { button: 0, pointerId: at.pointerId, clientX: at.clientX }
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

  test("listens to a drag exactly while a slider is dragged, by the pointer that drags it", () => {
    fc.assert(fc.property(state, (before) => {
      expect(volume.subscriptions(before))
        .toEqual(before.drag._tag === "Dragging" ? [Key.Drag({ pointerId: before.drag.pointerId })] : [])
    }))
  })

  // The keys, for any state: `update` accepts what each key the state lists may send, wherever the pointer is. No
  // control sends a key's messages, so only a rejection is asked of them: each may repeat, and a move to where the
  // slider is does nothing.
  test("update accepts what each key it listens to sends", () => {
    fc.assert(fc.property(state, fc.double({ min: -500, max: 1500, noNaN: true }), (before, clientX) => {
      const heard = Arr.flatMap(
        volume.subscriptions(before),
        (key) => heardFrom(key, clientX)
      )
      expect(dispatchViolations(update, { state: before, held: heard, repeatable: () => true, inert: () => true }))
        .toEqual([])
    }))
  })

  // The drag waits on the test: where the press sets the level, what each move does, and what quiet hours do to one
  // in progress. The ringer is pressed halfway along a track that lies from 0 to 100 across the page.
  test("a drag listens while the ringer is dragged, and its release ends it", async () => {
    const ringer = (model: Model) =>
      Opt.map(model.ringer.press, (press) => ({ ...press, pointerId: 1, clientX: 50, left: 0, width: 100 }))
    const heard = await Effect.runPromise(
      rehearse(
        volume,
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.send(ringer)
          const pressedAt = (yield* rehearsal.model).ringer.level
          yield* rehearsal.hear((key) => Equal.equals(key, Key.Drag({ pointerId: 1 })), { _tag: "Moved", clientX: 90 })
          const loud = (yield* rehearsal.model).ringer.level
          yield* rehearsal.send((model) => model.limit._tag === "Full" ? Opt.some(model.limit.quiet) : Opt.none())
          yield* rehearsal.hear((key) => Equal.equals(key, Key.Drag({ pointerId: 1 })), { _tag: "Moved", clientX: 95 })
          const quiet = (yield* rehearsal.model).ringer.level
          yield* rehearsal.hear((key) => Equal.equals(key, Key.Drag({ pointerId: 1 })), { _tag: "DragEnded" })
          return { pressedAt, loud, quiet, after: yield* rehearsal.model }
        })
      )
    )
    expect(heard.pressedAt).toBe(50)
    expect(heard.loud).toBe(90)
    expect(heard.quiet).toBe(30)
    expect(heard.after.ringer.press).toEqual(Opt.some({ _tag: "DragStarted", slider: "Ringer" }))
  })

  // The program as it runs, driven like a user would, with a pointer pressed on a track that lies from 100 to 300
  // across the page, that moves twice and is released.
  test("a user drags the ringer, and the slider ends where the pointer was released", async () => {
    const ringer = await Effect.runPromise(
      drive(
        volume,
        Effect.fnUntraced(function*(driver) {
          yield* driver.send((model) =>
            Opt.map(model.ringer.press, (press) => ({ ...press, pointerId: 1, clientX: 120, left: 100, width: 200 }))
          )
          return yield* driver.waitFor((model) =>
            Opt.isSome(model.ringer.press) && model.ringer.level !== start.ringer
              ? Opt.some(model.ringer.level)
              : Opt.none()
          )
        })
      ).pipe(Effect.provideService(Pointer, Pointer.of({ moves: () => Stream.make(140, 228.8) })))
    )
    expect(ringer).toBe(64)
  })
})
