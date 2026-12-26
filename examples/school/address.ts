// The address bar and the page, kept the same. Both ways go through the `App`, in the call of the event: an address
// popped is the state before the next click is applied to it, and the address of a link followed is pushed before the
// browser goes anywhere else. A subscription would apply the first, and a command push the second, a moment late, and
// a back and a click in that moment would leave the page at one address and the bar at another.
import type { App } from "@fgaudo/effect-tea"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import { addressOf, routeOf } from "./route.ts"
import type { Message, ViewModel } from "./school.ts"

/** The address bar and its history, which `main.tsx` and the tests provide. */
export type AddressBar = Readonly<{
  /** The query of the address that the browser is at. */
  query: () => string
  /** Goes to an address, relative to the page's own, and adds it to the history, as a link would. */
  push: (href: string) => void
  /** Calls `listener` each time back or forward has gone to an address. Returns what stops it. */
  popped: (listener: () => void) => () => void
}>

// #region bind
/** Keeps the bar at the address of the page shown, and the page at the address that back and forward go to. */
export const bindAddress = (app: App<ViewModel, Message>, bar: AddressBar): () => void => {
  const unsubscribe = app.subscribe(() => {
    const { address } = app.viewModel()
    // After a back the bar is there already. A page that no address names was popped, never linked.
    if (Opt.isSome(address) && !Equal.equals(address, addressOf(routeOf(bar.query())))) bar.push(address.value)
  })
  const unlisten = bar.popped(() => app.dispatch({ _tag: "AddressPopped", query: bar.query() }))
  return () => {
    unlisten()
    unsubscribe()
  }
}
// #endregion bind
