// A payment that starts only once its order is saved, so that a program started again can ask what became of it.
import { defect, type Execution, program, reject } from "@fgaudo/effect-tea"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"

export type Outcome = "Paid" | "Refused"

// #region till
export class Till extends Context.Service<Till, {
  /** Notes that the payment of an order may have started. */
  readonly save: (order: string) => Effect.Effect<void, "NotSaved">
  /**
   * Charges an order at most once, however often it is asked. After a refusal, another call is a new try. An answer that
   * is lost is no refusal.
   */
  readonly pay: (order: string) => Effect.Effect<Outcome, "AnswerLost">
  /**
   * What became of the last call of `pay` for an order, once that is settled: one under way is waited for, and one that
   * never came is `Refused`, and can charge no more.
   */
  readonly outcome: (order: string) => Effect.Effect<Outcome>
}>()("examples/recipes/Till") {}
// #endregion till

export type State = Data.TaggedEnum<{
  /** `failed`: the last try charged nothing. */
  Ready: { order: string; failed: boolean }
  Saving: { order: string }
  Paying: { order: string }
  Paid: { order: string }
}>
export const State = Data.taggedEnum<State>()

export type Message = Data.TaggedEnum<{
  PayClicked: object
  Saved: object
  SaveFailed: object
  Answered: { outcome: Outcome }
}>
const Message = Data.taggedEnum<Message>()

export type Command = Data.TaggedEnum<{ Save: { order: string }; Pay: { order: string }; Ask: { order: string } }>
export const Command = Data.taggedEnum<Command>()

const runCommand = (command: Command): Execution<Message, Till> =>
  Effect.flatMap(Effect.service(Till), (till): Execution<Message> => {
    switch (command._tag) {
      case "Save":
        return till.save(command.order).pipe(
          Effect.match({ onSuccess: () => Message.Saved(), onFailure: () => Message.SaveFailed() }),
          Effect.asSome
        )
      case "Pay":
        return till.pay(command.order).pipe(
          // It may have been charged: only the outcome says so.
          Effect.catch(() => till.outcome(command.order)),
          Effect.map((outcome) => Message.Answered({ outcome })),
          Effect.asSome
        )
      case "Ask":
        return Effect.asSome(Effect.map(till.outcome(command.order), (outcome) => Message.Answered({ outcome })))
    }
  })

export const payment = program<{
  state: State
  message: Message
  command: Command
  /** `isSaved`: the store holds this very order. */
  flags: { order: string; isSaved: boolean }
}>().make({
  // #region program
  // An order that the store holds may be paid already: ask, and do not pay again. A program that died starts again here
  // too: the step of `onDied` would call `pay` again, while the first call may be under way.
  init: ({ order, isSaved }) =>
    isSaved
      ? { state: State.Paying({ order }), commands: [Command.Ask({ order })] }
      : { state: State.Ready({ order, failed: false }) },
  update: (message) => (state) => {
    const { order } = state
    switch (message._tag) {
      case "PayClicked":
        return state._tag === "Ready"
          ? { state: State.Saving({ order }), commands: [Command.Save({ order })] }
          : reject
      case "Saved":
        return state._tag === "Saving"
          ? { state: State.Paying({ order }), commands: [Command.Pay({ order })] }
          : defect("An order was saved while none was being saved")
      case "SaveFailed":
        return state._tag === "Saving"
          ? { state: State.Ready({ order, failed: true }) }
          : defect("A save failed while there was none")
      case "Answered":
        return state._tag === "Paying"
          ? { state: message.outcome === "Paid" ? State.Paid({ order }) : State.Ready({ order, failed: true }) }
          : defect("A payment was answered while there was none")
    }
  },
  // #endregion program
  runCommand,
  makeViewModel: (state) =>
    state._tag === "Ready"
      ? { _tag: "Ready", order: state.order, failed: state.failed, pay: Message.PayClicked() } as const
      : { _tag: state._tag, order: state.order } as const
})
