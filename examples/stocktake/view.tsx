// An item is no child: a component of the sheet's view draws it, given what it shows and the sheet's dispatch. The view
// model of an item is kept while its line is the same, so `memo` draws again only the item that changed.
import type { Dispatch } from "@fgaudo/effect-tea"
import type { View } from "@fgaudo/effect-tea/react"
import * as Opt from "effect/Option"
import { memo } from "react"
import type { ItemLine, ItemViewModel, Message, ViewModel } from "./stocktake.ts"

type ItemProps = Readonly<{ viewModel: ItemViewModel; dispatch: Dispatch<Message> }>

// The editable count is a controlled element: it shows the text the view model holds, and sends what is typed, filled
// with the text that it holds. Where the sheet is locked, the view model holds nothing to type, and the count is
// read-only.
const Item = memo(({ viewModel: { name, expected, entry, count }, dispatch }: ItemProps) => (
  <li>
    <span className="name">{name}</span>
    <span className="expected">of {expected}</span>
    {entry._tag === "Editable"
      ? (
        <input
          className="count"
          value={entry.text}
          onChange={(event) => dispatch({ ...entry.typed, value: event.target.value })}
        />
      )
      : <input className="count" value={entry.text} readOnly />}
    {count._tag === "Invalid" ? <span className="invalid">not a whole number</span> : null}
  </li>
))

const itemsView = (items: ReadonlyArray<ItemLine>, dispatch: Dispatch<Message>) => (
  <ul>{items.map(({ id, viewModel }) => <Item key={id} viewModel={viewModel} dispatch={dispatch} />)}</ul>
)

export const view: View<ViewModel, Message> = (viewModel, dispatch) => {
  switch (viewModel._tag) {
    case "Loading":
      return (
        <main className="stocktake">
          <p>Loading…</p>
        </main>
      )
    case "LoadFailed":
      return (
        <main className="stocktake">
          <p className="error">{viewModel.error}</p>
          <button type="button" onClick={() => dispatch(viewModel.retry)}>Retry</button>
        </main>
      )
    case "Counting": {
      const { scanner, submit } = viewModel
      return (
        <main className="stocktake">
          {scanner._tag === "Listening"
            ? <p className="scanner">Scanner connected</p>
            : (
              <p className="scanner">
                Scanner disconnected{" "}
                <button type="button" className="secondary" onClick={() => dispatch(scanner.reconnect)}>
                  Reconnect
                </button>
              </p>
            )}
          {Opt.match(viewModel.unknown, {
            onNone: () => null,
            onSome: (codes) => <p className="unknown">Unknown codes: {codes.join(", ")}</p>
          })}
          {itemsView(viewModel.items, dispatch)}
          <p>
            Total <output className="total">{viewModel.total}</output>
          </p>
          {submit._tag === "Ready"
            ? <button type="button" onClick={() => dispatch(submit.submit)}>Submit count</button>
            : <button type="button" disabled>Submit count</button>}
          {Opt.match(viewModel.error, { onNone: () => null, onSome: (error) => <p className="error">{error}</p> })}
        </main>
      )
    }
    case "Closed":
      return (
        <main className="stocktake">
          {itemsView(viewModel.items, dispatch)}
          <p>
            Total <output className="total">{viewModel.total}</output>
          </p>
          <p className="summary">
            {viewModel.differing} of {viewModel.items.length} items differ from their expected quantity
          </p>
        </main>
      )
  }
}
