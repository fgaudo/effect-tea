// The booking as a part of a checkout, whose page lets the user pay only while the part holds a seat, and takes the
// part away as they pay.
import { Host } from "@fgaudo/effect-tea/react"
import * as Effect from "effect/Effect"
import { useEffectEvent, useLayoutEffect, useState } from "react"
import { type Client, seatsOf, view } from "./booking.tsx"
import { reservation } from "./reservation.ts"

// #region client
/**
 * The client of a page that pays, made once, and given to the part too. The page calls its `pay` before the part
 * leaves, and not again after. So what must come first, as a save of the order, is inside the `pay` given here, and so
 * is another try. It rejects only where the seat is not paid for.
 */
export const payingWith = (client: Client, pay: (id: string) => Promise<void>) => {
  const payments = new Map<string, Promise<boolean>>()
  return {
    ...client,
    /** Says whether the seat is paid for. A seat whose payment is under way, or made, is not paid for again. */
    pay: (id: string): Promise<boolean> => {
      const isPaid = payments.get(id) ?? pay(id).then(() => true, () => {
        payments.delete(id)
        return false
      })
      payments.set(id, isPaid)
      return isPaid
    },
    giveUp: async (id: string): Promise<void> => {
      const isPaid = await payments.get(id)
      if (!isPaid) await client.giveUp(id)
    }
  }
}
// #endregion client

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

type CheckoutProps = Readonly<{ client: ReturnType<typeof payingWith>; needsSeat: boolean }>

export const Checkout = ({ client, needsSeat }: CheckoutProps) => {
  const [seat, setSeat] = useState<Seat>()
  const [payment, setPayment] = useState<"None" | "Asked" | "Failed" | "Made">("None")
  const pay = async (id: string) => {
    setPayment("Asked")
    setPayment(await client.pay(id) ? "Made" : "Failed")
  }
  if (payment === "Asked" || payment === "Made") return <output>{payment === "Asked" ? "Paying…" : "Paid"}</output>
  return (
    <>
      {needsSeat && <Part client={client} onSeat={(seat) => setSeat(seat)} />}
      <output>
        {payment === "Failed" && "The payment failed. "}
        {seat === undefined ? "Choose a seat to pay" : <button onClick={() => pay(seat)}>Pay for {seat}</button>}
      </output>
    </>
  )
}
