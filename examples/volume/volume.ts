// Two sliders side by side, both drawn by the program: a native range whose bounds narrow below its value changes that
// value itself, which no edit of the user reports, so the bridges leave it out, and a widget that changes its own value
// is replaced by one the program draws. Neither slider holds a value of its own: a press on its track starts a drag, a
// message that the model holds without which pointer pressed, where it is and where the track lies, which the view
// fills as the element and its event report them. `update` sets the level at the point pressed, and keeps where the
// track lies for the drag. The moves are the messages of a subscription keyed by the pointer that drags, so that a
// second finger neither moves the slider nor ends the drag. Each says where the pointer is, which `update` puts along
// the track and within the bounds it holds, whatever they were when the drag began. The media's bounds never change,
// and muting draws it at 0, with no press, without touching the level, which unmuting gives back; a mute ends a drag of
// it. The ringer's bounds narrow: quiet hours bring its maximum down to 30, under a drag in progress too.
import { defect, program, reject, type Subscription, type Update } from "@fgaudo/effect-tea"
import * as Channel from "effect/Channel"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import * as Stream from "effect/Stream"

/**
 * Where a pointer is across the page, its `clientX`, from the press that started a drag: where it is as this is heard,
 * then each move, ending when it is released. A mouse is a pointer, and so is each finger, by its `pointerId`. The
 * program knows only this interface: `pointer.ts` and the tests provide it.
 */
export class Pointer extends Context.Service<Pointer, {
  readonly moves: (pointerId: number) => Stream.Stream<number>
}>()("examples/volume/Pointer") {}

/** Whether the media is heard: a muted one keeps its level, to give it back. */
export type Sound = Data.TaggedEnum<{
  Audible: object
  Muted: object
}>

export const Sound = Data.taggedEnum<Sound>()

/** How loud the ringer may go: quiet hours bring the maximum down. */
export type Limit = Data.TaggedEnum<{
  Full: object
  Quiet: object
}>

export const Limit = Data.taggedEnum<Limit>()

export const maxOf = (limit: Limit): number => limit._tag === "Quiet" ? 30 : 100

/** The two sliders. */
export type Slider = "Media" | "Ringer"

/** Where a track lies across the page, as the element reports it when it is pressed. */
export type Span = Readonly<{ left: number; width: number }>

/** One state machine for both sliders: idle, or one pointer dragging one of them along its track. */
export type Drag = Data.TaggedEnum<{
  Idle: object
  Dragging: { slider: Slider; pointerId: number; track: Span }
}>

export const Drag = Data.taggedEnum<Drag>()

export type State = Readonly<{
  media: number
  sound: Sound
  ringer: number
  limit: Limit
  drag: Drag
}>

export type Message = Data.TaggedEnum<{
  MuteClicked: object
  UnmuteClicked: object
  QuietClicked: object
  FullClicked: object
  DragStarted: { slider: Slider; pointerId: number; clientX: number; left: number; width: number }
  Moved: { clientX: number }
  DragEnded: object
}>

// Not exported, so that no view calls its constructors, as the guide's "Model" says.
const Message = Data.taggedEnum<Message>()

/** What the program listens to: the pointer that drags. */
export type Key = Data.TaggedEnum<{ Drag: { pointerId: number } }>

export const Key = Data.taggedEnum<Key>()

// What the subscription of a drag sends: each move of the pointer that drags, then its release, the last message.
const dragging = ({ pointerId }: Key): Subscription<Message, Pointer> =>
  Channel.unwrap(
    Effect.map(Effect.service(Pointer), (pointer) =>
      Stream.toChannel(pointer.moves(pointerId)).pipe(
        Channel.flattenArray,
        Channel.map((clientX) => Message.Moved({ clientX })),
        Channel.mapDone(() => Message.DragEnded())
      ))
  )

const within = (at: number, max: number) => Math.min(Math.max(Math.round(at), 0), max)

// Where a pointer at `clientX` is along a track, from 0 to 100: nowhere on a track with no width.
const along = (clientX: number, { left, width }: Span): Opt.Option<number> =>
  width > 0 ? Opt.some(((clientX - left) / width) * 100) : Opt.none()

// The state with the level of `slider` where the pointer is along `track`, within its bounds: as it was, where the
// pointer is nowhere.
const pointed = (state: State, slider: Slider, clientX: number, track: Span): State =>
  Opt.match(along(clientX, track), {
    onNone: () => state,
    onSome: (at) =>
      slider === "Media"
        ? { ...state, media: within(at, 100) }
        : { ...state, ringer: within(at, maxOf(state.limit)) }
  })

const dragged = (state: State): Opt.Option<Slider> =>
  state.drag._tag === "Dragging" ? Opt.some(state.drag.slider) : Opt.none()

// Whether a press on `slider` starts a drag: while nothing is dragged, and the media only while heard. Asked by
// `update` and by `makeModel` alike, so that both give one answer.
const pressable = (state: State, slider: Slider): boolean =>
  state.drag._tag === "Idle" && !(slider === "Media" && state.sound._tag === "Muted")

export const update: Update<State, Message> = (message) => (state) => {
  switch (message._tag) {
    // A mute ends a drag of the media: the slider is drawn at 0, with no press.
    case "MuteClicked":
      return state.sound._tag === "Muted" ? reject : {
        state: {
          ...state,
          sound: Sound.Muted(),
          drag: Opt.contains(dragged(state), "Media") ? Drag.Idle() : state.drag
        }
      }
    case "UnmuteClicked":
      return state.sound._tag === "Audible" ? reject : { state: { ...state, sound: Sound.Audible() } }
    case "QuietClicked":
      return state.limit._tag === "Quiet"
        ? reject
        : { state: { ...state, ringer: within(state.ringer, maxOf(Limit.Quiet())), limit: Limit.Quiet() } }
    case "FullClicked":
      return state.limit._tag === "Full" ? reject : { state: { ...state, limit: Limit.Full() } }
    // A press on a view drawn before the last one ended may come while a drag goes on, or on the media's track
    // drawn before a mute: it starts nothing. Wherever it is, a press that applies starts a drag.
    case "DragStarted": {
      if (!pressable(state, message.slider)) return reject
      const track = { left: message.left, width: message.width }
      return {
        state: {
          ...pointed(state, message.slider, message.clientX, track),
          drag: Drag.Dragging({ slider: message.slider, pointerId: message.pointerId, track })
        }
      }
    }
    // A move comes only while dragging: the subscription that sends it stops with the drag, and the run drops what
    // it sent after. Anywhere else it is a bug, and the run dies with it.
    case "Moved":
      return state.drag._tag === "Dragging"
        ? { state: pointed(state, state.drag.slider, message.clientX, state.drag.track) }
        : defect("A move of a slider while nothing was dragged")
    case "DragEnded":
      return state.drag._tag === "Dragging"
        ? { state: { ...state, drag: Drag.Idle() } }
        : defect("A drag ended while nothing was dragged")
  }
}

/**
 * What a slider is drawn from: its level, how far it may go, and the press that starts a drag of it, while any may.
 * The press is held without which pointer pressed, where it is and where the track lies, which the view fills.
 */
export type Track = Readonly<{
  level: number
  max: number
  press: Opt.Option<Readonly<{ _tag: "DragStarted"; slider: Slider }>>
}>

export type Model = Readonly<{
  media: Track
  sound:
    | Readonly<{ _tag: "Muted"; unmute: Message }>
    | Readonly<{ _tag: "Audible"; mute: Message }>
  ringer: Track
  limit:
    | Readonly<{ _tag: "Quiet"; full: Message }>
    | Readonly<{ _tag: "Full"; quiet: Message }>
}>

const press = (state: State, slider: Slider): Track["press"] =>
  pressable(state, slider) ? Opt.some({ _tag: "DragStarted", slider } as const) : Opt.none()

export const volume = program<{ state: State; model: Model; message: Message; key: Key }>().make({
  init: { state: { media: 50, sound: Sound.Audible(), ringer: 80, limit: Limit.Full(), drag: Drag.Idle() } },
  update,
  subscriptions: (state) => state.drag._tag === "Dragging" ? [Key.Drag({ pointerId: state.drag.pointerId })] : [],
  listen: dragging,
  makeModel: (state) => ({
    // Muted, the media's slider shows 0, and cannot be dragged.
    media: { level: state.sound._tag === "Muted" ? 0 : state.media, max: 100, press: press(state, "Media") },
    sound: state.sound._tag === "Muted"
      ? { _tag: "Muted", unmute: Message.UnmuteClicked() }
      : { _tag: "Audible", mute: Message.MuteClicked() },
    ringer: { level: state.ringer, max: maxOf(state.limit), press: press(state, "Ringer") },
    limit: state.limit._tag === "Quiet"
      ? { _tag: "Quiet", full: Message.FullClicked() }
      : { _tag: "Full", quiet: Message.QuietClicked() }
  })
})
