// The booking as a part of a checkout, whose page lets the user pay only while the part holds a seat.
import { Host } from "@fgaudo/effect-tea/react"
import * as Effect from "effect/Effect"
import { useEffectEvent, useLayoutEffect, useState } from "react"
import { type Client, seatsOf, view } from "./booking.tsx"
import { reservation } from "./reservation.ts"

// #region part
type Seat = string | undefined

/** Gives the page the seat of the view model before the browser paints, and takes it back as the part leaves. */
const Held = ({ seat, ...page }: Readonly<{ seat: Seat; onSeat: (seat: Seat) => void }>) => {
  const onSeat = useEffectEvent(page.onSeat)
  useLayoutEffect(() => {
    onSeat(seat)
    return () => onSeat(undefined)
  }, [seat])
  return null
}

export const Part = ({ client, onSeat }: Readonly<{ client: Client; onSeat: (seat: Seat) => void }>) => (
  <Host
    program={reservation}
    view={(viewModel, dispatch) => (
      <>
        <Held seat={viewModel._tag === "Reserved" ? viewModel.id : undefined} onSeat={onSeat} />
        {view(viewModel, dispatch)}
      </>
    )}
    fork={(run) => Effect.runFork(Effect.provide(run, seatsOf(client)))}
  />
)
// #endregion part

export const Checkout = ({ client, needsSeat }: Readonly<{ client: Client; needsSeat: boolean }>) => {
  const [seat, setSeat] = useState<Seat>()
  return (
    <>
      {needsSeat && <Part client={client} onSeat={(seat) => setSeat(seat)} />}
      <output>{seat === undefined ? "Choose a seat to pay" : `Pay for ${seat}`}</output>
    </>
  )
}
