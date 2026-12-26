// A seat reserved by a request that may take too long, and whose late answer still matters: a seat that nobody waits
// for any more must be given up.
import { defect, type Execution, program, reject } from "@fgaudo/effect-tea"
import * as Channel from "effect/Channel"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"

export class Seats extends Context.Service<Seats, {
  /** Reserves a seat, and gives its id. */
  readonly reserve: Effect.Effect<string, "Unreachable">
  readonly giveUp: (id: string) => Effect.Effect<void>
}>()("examples/recipes/Seats") {}

export type Seat = Data.TaggedEnum<{
  None: { failed: boolean }
  Reserving: { attempt: number }
  Reserved: { id: string }
}>
export const Seat = Data.taggedEnum<Seat>()

export type State = Readonly<{ attempts: number; seat: Seat }>

export type Message = Data.TaggedEnum<{
  ReserveClicked: object
  GiveUpClicked: { id: string }
  Reserved: { attempt: number; id: string }
  ReserveFailed: { attempt: number }
  WaitEnded: object
}>
const Message = Data.taggedEnum<Message>()

export type Command = Data.TaggedEnum<{ Reserve: { attempt: number }; GiveUp: { id: string } }>
export const Command = Data.taggedEnum<Command>()

export type Key = Readonly<{ attempt: number }>

const runCommand = (command: Command): Execution<Message, Seats> =>
  Effect.flatMap(Effect.service(Seats), (seats): Execution<Message> => {
    switch (command._tag) {
      case "Reserve": {
        const { attempt } = command
        return seats.reserve.pipe(
          Effect.match({
            onSuccess: (id) => Message.Reserved({ attempt, id }),
            onFailure: () => Message.ReserveFailed({ attempt })
          }),
          Effect.asSome
        )
      }
      case "GiveUp":
        return Effect.as(seats.giveUp(command.id), Opt.none())
    }
  })

export const reservation = program<{ state: State; message: Message; command: Command; key: Key }>().make({
  init: { state: { attempts: 0, seat: Seat.None({ failed: false }) } },
  // #region program
  update: (message) => (state) => {
    const { seat } = state
    const isAwaited = (attempt: number) => seat._tag === "Reserving" && seat.attempt === attempt
    switch (message._tag) {
      case "ReserveClicked": {
        if (seat._tag !== "None") return reject
        const attempt = state.attempts + 1
        return {
          state: { attempts: attempt, seat: Seat.Reserving({ attempt }) },
          commands: [Command.Reserve({ attempt })]
        }
      }
      case "WaitEnded":
        return seat._tag === "Reserving"
          ? { state: { ...state, seat: Seat.None({ failed: true }) } }
          : defect("A wait ended while no seat was awaited")
      case "Reserved":
        return isAwaited(message.attempt)
          ? { state: { ...state, seat: Seat.Reserved({ id: message.id }) } }
          // It came too late: nobody waits for this seat.
          : { state, commands: [Command.GiveUp({ id: message.id })] }
      case "ReserveFailed":
        return isAwaited(message.attempt) ? { state: { ...state, seat: Seat.None({ failed: true }) } } : reject
      case "GiveUpClicked":
        return seat._tag === "Reserved" && seat.id === message.id
          ? { state: { ...state, seat: Seat.None({ failed: false }) }, commands: [Command.GiveUp({ id: seat.id })] }
          : reject
    }
  },
  subscriptions: ({ seat }) => seat._tag === "Reserving" ? [{ attempt: seat.attempt }] : [],
  listen: () => Channel.fromEffectDone(Effect.as(Effect.sleep("15 seconds"), Message.WaitEnded())),
  // #endregion program
  runCommand,
  makeViewModel: ({ seat }) => {
    switch (seat._tag) {
      case "None":
        return { _tag: "None", failed: seat.failed, reserve: Message.ReserveClicked() } as const
      case "Reserving":
        return { _tag: "Reserving" } as const
      case "Reserved":
        return { _tag: "Reserved", id: seat.id, giveUp: Message.GiveUpClicked({ id: seat.id }) } as const
    }
  }
})
