import { reject } from "@fgaudo/effect-tea"
import { applyAll, dispatchViolations, drive } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as fc from "fast-check"
import { inPage } from "../page.test_dom.ts"
import { view } from "./view.tsx"
import {
  Drag,
  Hears,
  Limit,
  maxOf,
  type Message,
  type Slider,
  Sound,
  type Span,
  type State,
  type Track,
  update,
  type ViewModel,
  volume
} from "./volume.ts"

const start = volume.init.state

// What an event of a pointer over a track reports: which pointer it is, where it is, which buttons it holds as it
// moves, the main one the first bit, and where the track lies, across the page. A track of no width is one the browser
// has not laid out, where a pointer is nowhere along it. The pointers are few, so that an event is often of the one
// that drags.
type Reported = Readonly<{ pointerId: number; clientX: number; buttons: number; left: number; width: number }>

const pointerId = fc.nat({ max: 2 })

const reported: fc.Arbitrary<Reported> = fc.record({
  pointerId,
  clientX: fc.double({ min: -500, max: 1500, noNaN: true }),
  buttons: fc.nat({ max: 3 }),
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

// The moves of a drag, with the main button held, its release and its end, of the pointer of the presses above.
const move = (clientX: number, buttons = 1): Message => ({ _tag: "Moved", pointerId: 1, clientX, buttons })
const release = (clientX: number): Message => ({ _tag: "Released", pointerId: 1, clientX })
const end: Message = { _tag: "DragEnded", pointerId: 1 }

// What a track's part of the view model holds, each message filled with what its event reports, as the view fills it.
const heardOf = ({ hears }: Track, { buttons, clientX, left, pointerId, width }: Reported): ReadonlyArray<Message> => {
  switch (hears._tag) {
    case "Nothing":
      return []
    case "Press":
      return [{ ...hears.press, pointerId, clientX, left, width }]
    case "Drag":
      return [
        { ...hears.move, pointerId, clientX, buttons },
        { ...hears.release, pointerId, clientX },
        { ...hears.end, pointerId }
      ]
  }
}

// What the view model holds, filled: the messages of its tracks and of its buttons, in the order the view draws them,
// for the test of the view below.
const messagesOf = ({ sound, limit, media, ringer }: ViewModel, at: Reported): ReadonlyArray<Message> => [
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

    test("a release ends the drag where the pointer is let go of", () => {
      const { state } = applyAll(update, [press("Media", 50), move(70), release(80)], start)
      expect(state).toEqual({ ...start, media: 80 })
    })

    test("a drag that ends with no release leaves the level where the pointer was last", () => {
      const lost = [end, move(5, 0)].map((last) => applyAll(update, [press("Media", 50), move(80), last], start).state)
      expect(lost).toEqual([{ ...start, media: 80 }, { ...start, media: 80 }])
    })

    // A mouse whose right button is held too reports its main one lifted by a move.
    test("a move with another button held alone ends the drag where the pointer is", () => {
      const { state } = applyAll(update, [press("Media", 50), move(70, 3), move(80, 2)], start)
      expect(state).toEqual({ ...start, media: 80 })
    })

    test("another finger on the track of a drag neither moves the slider nor ends the drag", () => {
      const dragging = applyAll(update, [press("Media", 40)], start).state
      const others: ReadonlyArray<Message> = [
        { _tag: "Moved", pointerId: 2, clientX: 90, buttons: 1 },
        { _tag: "Moved", pointerId: 2, clientX: 90, buttons: 0 },
        { _tag: "Released", pointerId: 2, clientX: 90 },
        { _tag: "DragEnded", pointerId: 2 }
      ]
      for (const other of others) expect(update(other)(dragging)).toEqual({ state: dragging })
    })

    // A pointer let go of where it was reports that point again: quiet hours have lowered the level since.
    test("a pointer that is where it was moves nothing, though the level has changed under it", () => {
      const { state } = applyAll(update, [
        press("Ringer", 60),
        { _tag: "QuietClicked" },
        { _tag: "FullClicked" },
        move(60),
        release(60)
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
      expect(volume.makeViewModel(muted).media).toEqual({ level: 0, max: 100, hears: Hears.Nothing() })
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
    test("a move, a release or an end with nothing dragged is rejected", () => {
      expect(update(move(40))(start)).toBe(reject)
      expect(update(release(40))(start)).toBe(reject)
      expect(update(end)(start)).toBe(reject)
    })
  })

  // The view model, for any state and whatever a pointer reports: every message it holds is accepted, each acts once
  // when sent twice, and nothing `update` accepts is missing. What the tracks of a drag hear of another finger does
  // nothing, nor does a move to where the pointer is.
  test("the view model holds what update accepts, all of it, and each acts once when sent twice", async () => {
    await fc.assert(fc.property(state, reported, (before, at) => {
      // A tag at a time, so that a new message does not compile here until the test says what a user could ask with
      // it. Each message of a pointer is filled as the reader fills it.
      const { buttons, clientX, left, pointerId, width } = at
      const pressed = { pointerId, clientX, left, width }
      const candidates: ReadonlyArray<Message> = Object.values(
        {
          MuteClicked: [{ _tag: "MuteClicked" }],
          UnmuteClicked: [{ _tag: "UnmuteClicked" }],
          QuietClicked: [{ _tag: "QuietClicked" }],
          FullClicked: [{ _tag: "FullClicked" }],
          DragStarted: [
            { _tag: "DragStarted", slider: "Media", ...pressed },
            { _tag: "DragStarted", slider: "Ringer", ...pressed }
          ],
          Moved: [{ _tag: "Moved", pointerId, clientX, buttons }],
          Released: [{ _tag: "Released", pointerId, clientX }],
          DragEnded: [{ _tag: "DragEnded", pointerId }]
        } satisfies { [Tag in Message["_tag"]]: ReadonlyArray<Extract<Message, { _tag: Tag }>> }
      ).flat()
      const held = messagesOf(volume.makeViewModel(before), at)
      const inert = (message: Message, { drag }: State) =>
        drag._tag === "Dragging"
        && (message._tag === "Moved" || message._tag === "Released" || message._tag === "DragEnded")
        && (message.pointerId !== drag.pointerId
          || (message._tag === "Moved" && (message.buttons & 1) === 1 && message.clientX === drag.clientX))
      expect(dispatchViolations(update, { state: before, held, candidates, inert })).toEqual([])
    }))
  })

  // The view, drawn with React in a DOM: the test uses each control of the page once, and compares what they sent with what
  // the reader returns. A track is sent each event of a pointer, which reports the values given to the reader.
  describe("the view", () => {
    const sentBy = inPage()

    test("sends what its view model holds", async () => {
      await fc.assert(fc.property(state, reported, (before, at) => {
        const viewModel = volume.makeViewModel(before)
        const use = (control: HTMLElement) => {
          if (control instanceof HTMLButtonElement) return control.click()
          control.getBoundingClientRect = () => new DOMRect(at.left, 0, at.width, 10)
          control.setPointerCapture = () => undefined
          for (const type of ["pointerdown", "pointermove", "pointerup", "lostpointercapture"]) {
            control.dispatchEvent(new PointerEvent(type, { ...at, bubbles: true, button: 0 }))
          }
        }
        expect(sentBy(view, viewModel, use, ".track, button")).toEqual(messagesOf(viewModel, at))
      }))
    })
  })

  // Two equal states built apart, as `fc.clone` draws them, give two equal view models, which a function in a view
  // model would break, being made anew by each `makeViewModel`.
  test("the view model is data: equal states, built apart, have equal view models", async () => {
    await fc.assert(fc.property(fc.clone(state, 2), ([one, other]) => {
      expect(one).not.toBe(other)
      expect(Equal.equals(volume.makeViewModel(one), volume.makeViewModel(other))).toBe(true)
    }))
  })

  // The program as it runs, driven as a user drives it: the ringer is pressed on a track that lies from 100 to 300
  // across the page, moved, lowered by quiet hours under the drag, moved again and let go of.
  test("a user drags the ringer, and the slider ends where the pointer was let go of, within its bounds", async () => {
    const at = { pointerId: 1, left: 100, width: 200 }
    const ringer = ({ ringer }: ViewModel) => ringer.hears
    const levels = await Effect.runPromise(
      drive(
        volume,
        Effect.fnUntraced(function*(driver) {
          const pressAt = (clientX: number) =>
            driver.send((viewModel) => {
              const hears = ringer(viewModel)
              return hears._tag === "Press" ? Opt.some({ ...hears.press, ...at, clientX }) : Opt.none()
            })
          const moveTo = (clientX: number) =>
            driver.send((viewModel) => {
              const hears = ringer(viewModel)
              return hears._tag === "Drag" ? Opt.some({ ...hears.move, pointerId: 1, clientX, buttons: 1 }) : Opt.none()
            })
          const level = Effect.map(driver.viewModel, (viewModel) => viewModel.ringer.level)
          yield* pressAt(120)
          const pressed = yield* level
          yield* moveTo(280)
          const loud = yield* level
          yield* driver.send((viewModel) =>
            viewModel.limit._tag === "Full" ? Opt.some(viewModel.limit.quiet) : Opt.none()
          )
          yield* moveTo(290)
          const quiet = yield* level
          yield* driver.send((viewModel) => {
            const hears = ringer(viewModel)
            return hears._tag === "Drag" ? Opt.some({ ...hears.release, pointerId: 1, clientX: 144 }) : Opt.none()
          })
          return [pressed, loud, quiet, yield* level, ringer(yield* driver.viewModel)._tag]
        })
      )
    )
    expect(levels).toEqual([10, 90, 30, 22, "Press"])
  })
})
