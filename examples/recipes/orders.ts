// The pages of a list, one after the other, under a filter that the user may change while a page loads.
import { defect, program, reject, type Subscription } from "@fgaudo/effect-tea"
import * as Channel from "effect/Channel"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"

export type Filter = "Open" | "Closed"

/** Where a page starts: what the server gave with the page before, or none for the first page. */
export type Cursor = Opt.Option<string>

export type Page = Readonly<{ orders: ReadonlyArray<string>; next: Cursor }>

export class Orders extends Context.Service<
  Orders,
  { readonly page: (filter: Filter, from: Cursor) => Effect.Effect<Page, "Unreachable"> }
>()("examples/recipes/Orders") {}

// #region state
/** What comes after the orders shown: a page that loads, one to ask for, one that failed, or nothing. */
export type Rest = Data.TaggedEnum<{
  Loading: { from: Cursor }
  More: { from: Cursor }
  Failed: { from: Cursor }
  End: object
}>
export const Rest = Data.taggedEnum<Rest>()

export type State = Readonly<{ filter: Filter; orders: ReadonlyArray<string>; rest: Rest }>

/** Where the page that the user may ask for starts, if there is one. */
const askable = (rest: Rest): Opt.Option<Cursor> =>
  rest._tag === "More" || rest._tag === "Failed" ? Opt.some(rest.from) : Opt.none()
// #endregion state

export type Message = Data.TaggedEnum<{
  FilterPicked: { filter: Filter }
  MoreClicked: object
  Loaded: { page: Page }
  LoadFailed: object
}>
const Message = Data.taggedEnum<Message>()

export type Key = Readonly<{ filter: Filter; from: Cursor }>

const listen = ({ filter, from }: Key): Subscription<Message, Orders> =>
  Channel.fromEffectDone(
    Effect.flatMap(Effect.service(Orders), (orders) => orders.page(filter, from)).pipe(
      Effect.match({ onSuccess: (page) => Message.Loaded({ page }), onFailure: () => Message.LoadFailed() })
    )
  )

const firstPage = (filter: Filter): State => ({ filter, orders: [], rest: Rest.Loading({ from: Opt.none() }) })

export const orders = program<{ state: State; message: Message; key: Key }>().make({
  init: { state: firstPage("Open") },
  // #region program
  update: (message) => (state) => {
    const { filter, rest } = state
    switch (message._tag) {
      case "FilterPicked":
        return message.filter === filter ? reject : { state: firstPage(message.filter) }
      case "MoreClicked": {
        const from = askable(rest)
        return Opt.isSome(from) ? { state: { ...state, rest: Rest.Loading({ from: from.value }) } } : reject
      }
      case "Loaded": {
        if (rest._tag !== "Loading") return defect("A page came while none was loading")
        const { next, orders } = message.page
        return {
          state: {
            filter,
            orders: [...state.orders, ...orders],
            rest: Opt.isSome(next) ? Rest.More({ from: next }) : Rest.End()
          }
        }
      }
      case "LoadFailed":
        return rest._tag === "Loading"
          ? { state: { ...state, rest: Rest.Failed({ from: rest.from }) } }
          : defect("A page failed while none was loading")
    }
  },
  subscriptions: ({ filter, rest }) => rest._tag === "Loading" ? [{ filter, from: rest.from }] : [],
  // #endregion program
  listen,
  makeViewModel: ({ filter, orders, rest }) => ({
    orders,
    rest: rest._tag,
    more: Opt.as(askable(rest), Message.MoreClicked()),
    other: Message.FilterPicked({ filter: filter === "Open" ? "Closed" : "Open" })
  })
})
