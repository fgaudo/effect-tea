// The tutorial's second step: the duration becomes a timer. Its phase is one state machine: it is set, then runs,
// may pause, and finishes. It ticks about every second only while it runs, and rings a bell when it finishes.
import { defect, type Execution, program, reject, type Subscription, type Update } from "@fgaudo/effect-tea"
import * as Channel from "effect/Channel"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"

// #region state
export type Phase = Data.TaggedEnum<{
  Setting: object
  Running: { secondsLeft: number }
  Paused: { secondsLeft: number }
  Finished: object
}>

export const Phase = Data.taggedEnum<Phase>()

/**
 * `minutes` is kept while the timer runs, so that a reset sets it again as it was. The seconds left may have a fraction,
 * since a tick takes away the time that has gone by.
 */
export type State = Readonly<{ minutes: number; phase: Phase }>

export type Message = Data.TaggedEnum<{
  MoreClicked: object
  LessClicked: object
  StartClicked: object
  PauseClicked: object
  ResumeClicked: object
  ResetClicked: object
  Ticked: { seconds: number }
}>

// Not exported, so that no view calls its constructors, as the guide's "View model" says.
const Message = Data.taggedEnum<Message>()
// #endregion state

// #region command
export type Command = Data.TaggedEnum<{ Ring: object }>

export const Command = Data.taggedEnum<Command>()

/** The bell the timer rings. The program knows only this interface: `main.tsx` and the tests provide it. */
export class Bell extends Context.Service<Bell, { readonly ring: Effect.Effect<void> }>()("examples/timer/Bell") {}

// Ringing only acts on the world: there is no answer for `update`, so the execution answers `None`.
export const runCommand = (command: Command): Execution<Message, Bell> => {
  switch (command._tag) {
    case "Ring":
      return Effect.flatMap(Effect.service(Bell), (bell) => bell.ring).pipe(Effect.as(Opt.none()))
  }
}
// #endregion command

// #region update
// Each is asked by `update` and by `makeViewModel` alike, so that both give one answer.
const canTakeAMinute = ({ minutes, phase }: State): boolean => phase._tag === "Setting" && minutes > 1

const secondsShown = (secondsLeft: number): number => Math.round(secondsLeft)

export const update: Update<State, Message, Command> = (message) => (state) => {
  const { minutes, phase } = state
  switch (message._tag) {
    case "MoreClicked":
      return phase._tag === "Setting" ? { state: { ...state, minutes: minutes + 1 } } : reject
    case "LessClicked":
      return canTakeAMinute(state) ? { state: { ...state, minutes: minutes - 1 } } : reject
    case "StartClicked":
      return phase._tag === "Setting"
        ? { state: { ...state, phase: Phase.Running({ secondsLeft: minutes * 60 }) } }
        : reject
    case "PauseClicked":
      return phase._tag === "Running"
        ? { state: { ...state, phase: Phase.Paused({ secondsLeft: phase.secondsLeft }) } }
        : reject
    case "ResumeClicked":
      return phase._tag === "Paused"
        ? { state: { ...state, phase: Phase.Running({ secondsLeft: phase.secondsLeft }) } }
        : reject
    case "ResetClicked":
      return phase._tag === "Setting" ? reject : { state: { ...state, phase: Phase.Setting() } }
    // Ticks come only while running: pausing stops the subscription, and the run drops what it sent. A tick in
    // any other phase is a bug, and the run dies with it.
    case "Ticked":
      if (phase._tag !== "Running") return defect("A tick while the timer was not running")
      const secondsLeft = phase.secondsLeft - message.seconds
      // Over once none is left to show: a wait may end a little early, and what it leaves is not worth another.
      return secondsShown(secondsLeft) > 0
        ? { state: { ...state, phase: Phase.Running({ secondsLeft }) } }
        : { state: { ...state, phase: Phase.Finished() }, commands: [Command.Ring()] }
  }
}
// #endregion update

// #region subscriptions
// A wait may last longer than it asks, as in a hidden tab: each tick says how long its own lasted.
const ticks: Subscription<Message> = Channel.forever(
  Channel.fromEffect(Effect.timed(Effect.sleep("1 second"))).pipe(
    Channel.map(([waited]) => Message.Ticked({ seconds: Duration.toSeconds(waited) }))
  )
)
// #endregion subscriptions

// #region view-model
export type ViewModel = Data.TaggedEnum<{
  Setting: { minutes: number; more: Message; less: Opt.Option<Message>; start: Message }
  Running: { secondsLeft: number; pause: Message; reset: Message }
  Paused: { secondsLeft: number; resume: Message; reset: Message }
  Finished: { reset: Message }
}>

const makeViewModel = (state: State): ViewModel => {
  const { minutes, phase } = state
  const reset = Message.ResetClicked()
  switch (phase._tag) {
    case "Setting":
      return {
        _tag: "Setting",
        minutes,
        more: Message.MoreClicked(),
        less: canTakeAMinute(state) ? Opt.some(Message.LessClicked()) : Opt.none(),
        start: Message.StartClicked()
      }
    case "Running":
      return { _tag: "Running", secondsLeft: secondsShown(phase.secondsLeft), pause: Message.PauseClicked(), reset }
    case "Paused":
      return { _tag: "Paused", secondsLeft: secondsShown(phase.secondsLeft), resume: Message.ResumeClicked(), reset }
    case "Finished":
      return { _tag: "Finished", reset }
  }
}
// #endregion view-model

// #region program
export const timer = program<{ state: State; viewModel: ViewModel; message: Message; command: Command; key: "ticks" }>()
  .make({
    init: { state: { minutes: 25, phase: Phase.Setting() } },
    update,
    runCommand,
    subscriptions: (state) => state.phase._tag === "Running" ? ["ticks"] : [],
    listen: () => ticks,
    makeViewModel
  })
// #endregion program
