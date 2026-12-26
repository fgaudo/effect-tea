// The reservation as a part of an application in React, whose seat is given up as the part leaves the page.
import type { CommandOf, MessageOf, StateOf, Step, ViewModelOf } from "@fgaudo/effect-tea"
import { Host, type View } from "@fgaudo/effect-tea/react"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { reservation, Seat, Seats } from "./reservation.ts"

/** The application's own client. `giveUp` reports a failure itself, and never rejects. */
export type Client = Readonly<{ reserve: () => Promise<string>; giveUp: (id: string) => Promise<void> }>

// #region seats
/** The seats of one run. As the run ends, it gives up those still held, and then those whose answer is yet to come. */
export const seatsOf = (client: Client): Layer.Layer<Seats> =>
  Layer.effect(
    Seats,
    Effect.gen(function*() {
      const held = new Set<string>()
      let hasEnded = false
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          hasEnded = true
          for (const id of held) void client.giveUp(id)
        })
      )
      // Plain code, which goes on where the command that waits for it is interrupted.
      const reserve = async () => {
        const id = await client.reserve()
        if (hasEnded) void client.giveUp(id)
        else held.add(id)
        return id
      }
      return Seats.of({
        reserve: Effect.tryPromise({ try: reserve, catch: () => "Unreachable" as const }),
        giveUp: (id) =>
          Effect.promise(() => {
            held.delete(id)
            return client.giveUp(id)
          })
      })
    })
  )
// #endregion seats

type First = Step<StateOf<typeof reservation>, CommandOf<typeof reservation>>

// #region again
/**
 * The step to start again from after a crash, made of the one that `onDied` hears. The run has given up each seat that
 * it held. So none is held, and none is given up again: by now it may be another customer's.
 */
export const again = ({ commands = [], state }: First): First => ({
  state: state.seat._tag === "Reserved" ? { ...state, seat: Seat.None({ failed: false }) } : state,
  commands: commands.filter(({ _tag }) => _tag !== "GiveUp")
})
// #endregion again

export const view: View<ViewModelOf<typeof reservation>, MessageOf<typeof reservation>> = (viewModel, dispatch) => {
  switch (viewModel._tag) {
    case "None":
      return (
        <p>
          {viewModel.failed && "No seat was reserved. "}
          <button onClick={() => dispatch(viewModel.reserve)}>Reserve a seat</button>
        </p>
      )
    case "Reserving":
      return <p>Reserving…</p>
    case "Reserved":
      return (
        <p>
          Seat {viewModel.id} <button onClick={() => dispatch(viewModel.giveUp)}>Give up</button>
        </p>
      )
  }
}

// #region component
export const Booking = ({ client }: Readonly<{ client: Client }>) => (
  <Host
    program={reservation}
    view={view}
    fork={(run) => Effect.runFork(Effect.provide(run, seatsOf(client)))}
  />
)
// #endregion component
