// Two sliders side by side, both drawn by the program: a native range whose bounds narrow below its value changes that
// value itself, which no edit of the user reports, so the bridges leave it out, and a widget that changes its own value
// is replaced by one the program draws. Neither slider holds a value of its own: a press on its track starts a drag, a
// message that the view model holds without which pointer pressed, where it is and where the track lies, which the view
// fills as the element and its event report them. `update` sets the level at the point pressed, and keeps where the
// track lies for the drag. The track hears the moves and the release too, from the press on, so no move is lost to a
// subscription that would start a moment later. Each says which pointer it is of, so that a second finger neither moves
// the slider nor ends the drag, and where that pointer is, which `update` puts along the track and within the bounds it
// holds, whatever they were when the drag began. The media's bounds never change, and muting draws it at 0, with no
// press, without touching the level, which unmuting gives back; a mute ends a drag of it. The ringer's bounds narrow:
// quiet hours bring its maximum down to 30, under a drag in progress too.
import { program, reject, type Update } from "@fgaudo/effect-tea"
import * as Data from "effect/Data"
import * as Opt from "effect/Option"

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

/**
 * One state machine for both sliders: idle, or one pointer dragging one of them along its track, with where across the
 * page, its `clientX`, that pointer was last.
 */
export type Drag = Data.TaggedEnum<{
  Idle: object
  Dragging: { slider: Slider; pointerId: number; clientX: number; track: Span }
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
  Moved: { pointerId: number; clientX: number; buttons: number }
  Released: { pointerId: number; clientX: number }
  DragEnded: { pointerId: number }
}>

// Not exported, so that no view calls its constructors, as the guide's "View model" says.
const Message = Data.taggedEnum<Message>()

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

// The state once the pointer that drags is at `clientX`. One that is where it was moves nothing: the bounds may have
// changed the level since it came there.
const followed = (state: State, drag: Extract<Drag, { _tag: "Dragging" }>, clientX: number): State =>
  clientX === drag.clientX
    ? state
    : { ...pointed(state, drag.slider, clientX, drag.track), drag: Drag.Dragging({ ...drag, clientX }) }

const dragged = (state: State): Opt.Option<Slider> =>
  state.drag._tag === "Dragging" ? Opt.some(state.drag.slider) : Opt.none()

// Whether a press on `slider` starts a drag: while nothing is dragged, and the media only while heard. Asked by
// `update` and by `makeViewModel` alike, so that both give one answer.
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
          drag: Drag.Dragging({ slider: message.slider, pointerId: message.pointerId, clientX: message.clientX, track })
        }
      }
    }
    // What another finger does on the track of a drag does nothing, here and below. A move says which buttons are held,
    // the main one the first bit, which a finger reports too. With none, the release was lost, as to a menu of the
    // browser's: the drag ended where the pointer was last. With another alone, the main one was lifted there.
    case "Moved": {
      const { drag } = state
      if (drag._tag === "Idle") return reject
      if (message.pointerId !== drag.pointerId) return { state }
      if (message.buttons === 0) return { state: { ...state, drag: Drag.Idle() } }
      const moved = followed(state, drag, message.clientX)
      return { state: (message.buttons & 1) === 1 ? moved : { ...moved, drag: Drag.Idle() } }
    }
    // Where the pointer is let go of is a move of its own: a browser may send the last move after it.
    case "Released": {
      const { drag } = state
      if (drag._tag === "Idle") return reject
      return message.pointerId === drag.pointerId
        ? { state: { ...followed(state, drag, message.clientX), drag: Drag.Idle() } }
        : { state }
    }
    // The track hears the pointer no more, with no release: the browser cancelled it, for a gesture that it took over.
    case "DragEnded":
      if (state.drag._tag === "Idle") return reject
      return message.pointerId === state.drag.pointerId ? { state: { ...state, drag: Drag.Idle() } } : { state }
  }
}

/**
 * What a track hears: the press that starts a drag of it, while any may; the moves, the release and the end of the drag
 * of it; or nothing. Each message is held without what its event reports, which the view fills: which pointer it is of,
 * where that pointer is, which buttons it holds as it moves, and, for a press, where the track lies.
 */
export type Hears = Data.TaggedEnum<{
  Nothing: object
  Press: { press: Readonly<{ _tag: "DragStarted"; slider: Slider }> }
  Drag: {
    move: Readonly<{ _tag: "Moved" }>
    release: Readonly<{ _tag: "Released" }>
    end: Readonly<{ _tag: "DragEnded" }>
  }
}>

export const Hears = Data.taggedEnum<Hears>()

/** What a slider is drawn from: its level, how far it may go, and what its track hears. */
export type Track = Readonly<{ level: number; max: number; hears: Hears }>

export type ViewModel = Readonly<{
  media: Track
  sound:
    | Readonly<{ _tag: "Muted"; unmute: Message }>
    | Readonly<{ _tag: "Audible"; mute: Message }>
  ringer: Track
  limit:
    | Readonly<{ _tag: "Quiet"; full: Message }>
    | Readonly<{ _tag: "Full"; quiet: Message }>
}>

const hears = (state: State, slider: Slider): Hears => {
  if (pressable(state, slider)) return Hears.Press({ press: { _tag: "DragStarted", slider } })
  return Opt.contains(dragged(state), slider)
    ? Hears.Drag({ move: { _tag: "Moved" }, release: { _tag: "Released" }, end: { _tag: "DragEnded" } })
    : Hears.Nothing()
}

export const volume = program<{ state: State; viewModel: ViewModel; message: Message }>().make({
  init: { state: { media: 50, sound: Sound.Audible(), ringer: 80, limit: Limit.Full(), drag: Drag.Idle() } },
  update,
  makeViewModel: (state) => ({
    // Muted, the media's slider shows 0, and cannot be dragged.
    media: { level: state.sound._tag === "Muted" ? 0 : state.media, max: 100, hears: hears(state, "Media") },
    sound: state.sound._tag === "Muted"
      ? { _tag: "Muted", unmute: Message.UnmuteClicked() }
      : { _tag: "Audible", mute: Message.MuteClicked() },
    ringer: { level: state.ringer, max: maxOf(state.limit), hears: hears(state, "Ringer") },
    limit: state.limit._tag === "Quiet"
      ? { _tag: "Quiet", full: Message.FullClicked() }
      : { _tag: "Full", quiet: Message.QuietClicked() }
  })
})
