// A stopwatch that ticks about every second while it runs: its subscription exists only in the running state. It
// asks its parent to be removed with an event, its parent may halt it, in any state, and reads whether it runs.
// While its parent is locked, it is too: told the lock, it keeps it in its state, and its controls are gone.
import { defect, program, reject, type Subscription, type Update } from "@fgaudo/effect-tea"
import * as Channel from "effect/Channel"
import * as Data from "effect/Data"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"

export type Watch = Data.TaggedEnum<{ Running: object; Stopped: object }>

export const Watch = Data.taggedEnum<Watch>()

export type Lock = Data.TaggedEnum<{ Unlocked: object; Locked: object }>

export const Lock = Data.taggedEnum<Lock>()

/** The seconds may have a fraction, since a tick adds the time that has gone by. */
export type State = Readonly<{ seconds: number; watch: Watch; lock: Lock }>

export type Message = Data.TaggedEnum<{
  Started: object
  Stopped: object
  Ticked: { seconds: number }
  RemoveClicked: object
}>

// Not exported, so that no view calls its constructors, as the guide's "Model" says.
const Message = Data.taggedEnum<Message>()

export type Event = Readonly<{ _tag: "RemoveRequested" }>

/** What only its parent sends it: no view, command or subscription of its own can. */
export type External = Readonly<{ _tag: "Halted" }> | Readonly<{ _tag: "LockChanged"; lock: Lock }>

/** What its parent reads of it: a condition that holds while it runs, where an event would say only that it began. */
export type Output = Readonly<{ running: boolean }>

export const update: Update<State, Message, never, Event> = (message) => (state) => {
  switch (message._tag) {
    // What the view sends is rejected while the stopwatch is locked.
    case "Started":
      return state.lock._tag === "Locked" || state.watch._tag === "Running"
        ? reject
        : { state: { ...state, watch: Watch.Running() } }
    case "Stopped":
      return state.lock._tag === "Unlocked" && state.watch._tag === "Running"
        ? { state: { ...state, watch: Watch.Stopped() } }
        : reject
    // A tick arrives only while running, locked too: stopping interrupts the subscription and drops what it sent. One
    // anywhere else is a bug, and the run dies with it.
    case "Ticked":
      return state.watch._tag === "Running"
        ? { state: { ...state, seconds: state.seconds + message.seconds } }
        : defect("A tick while the stopwatch was stopped")
    case "RemoveClicked":
      return state.lock._tag === "Locked" ? reject : { state, events: [{ _tag: "RemoveRequested" }] }
  }
}

// A halt applies in every state, locked too: a step, never `reject`. So does a change of the lock.
export const external = (message: External) => (state: State) => {
  switch (message._tag) {
    case "Halted":
      return { state: state.watch._tag === "Running" ? { ...state, watch: Watch.Stopped() } : state }
    case "LockChanged":
      return { state: { ...state, lock: message.lock } }
  }
}

// A wait may last longer than it asks, as in a hidden tab: each tick says how long its own lasted.
const ticks: Subscription<Message> = Channel.forever(
  Channel.fromEffect(Effect.timed(Effect.sleep("1 second"))).pipe(
    Channel.map(([waited]) => Message.Ticked({ seconds: Duration.toSeconds(waited) }))
  )
)

export type Model = Readonly<{
  seconds: number
  // None while locked: the view draws no control.
  controls: Opt.Option<
    Readonly<{
      remove: Message
      watch: Data.TaggedEnum<{
        Running: { stop: Message }
        Stopped: { start: Message }
      }>
    }>
  >
}>

/** A stopwatch starts unlocked, and is told the lock as it starts. */
export const stopwatch = program<{
  state: State
  model: Model
  message: Message
  event: Event
  external: External
  output: Output
  key: "ticks"
}>().make({
  init: { state: { seconds: 0, watch: Watch.Stopped(), lock: Lock.Unlocked() } },
  update,
  external,
  output: (state) => ({ running: state.watch._tag === "Running" }),
  subscriptions: (state) => state.watch._tag === "Running" ? ["ticks"] : [],
  listen: () => ticks,
  makeModel: (state) => ({
    seconds: Math.round(state.seconds),
    controls: state.lock._tag === "Locked" ? Opt.none() : Opt.some({
      remove: Message.RemoveClicked(),
      watch: state.watch._tag === "Running"
        ? { _tag: "Running", stop: Message.Stopped() }
        : { _tag: "Stopped", start: Message.Started() }
    })
  })
})
