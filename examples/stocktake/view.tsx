// An item is no child: a function of the sheet's view draws it, given what it shows and the sheet's dispatch.
import type { Dispatch } from "@fgaudo/effect-tea"
import type { View } from "@fgaudo/effect-tea/react"
import * as Opt from "effect/Option"
import type { ItemLine, ItemModel, Message, Model } from "./stocktake.ts"

// The editable count is a controlled element: it shows the text the model holds, and sends what is typed, filled with
// the text that it holds. Where the sheet is locked, the model holds nothing to type, and the count is read-only.
const itemView = ({ name, expected, entry, count }: ItemModel, dispatch: Dispatch<Message>) => (
  <>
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
  </>
)

const itemsView = (items: ReadonlyArray<ItemLine>, dispatch: Dispatch<Message>) => (
  <ul>{items.map(({ id, model }) => <li key={id}>{itemView(model, dispatch)}</li>)}</ul>
)

export const view: View<Model, Message> = (model, dispatch) => {
  switch (model._tag) {
    case "Loading":
      return (
        <main className="stocktake">
          <p>Loading…</p>
        </main>
      )
    case "LoadFailed":
      return (
        <main className="stocktake">
          <p className="error">{model.error}</p>
          <button type="button" onClick={() => dispatch(model.retry)}>Retry</button>
        </main>
      )
    case "Counting": {
      const { scanner, submit } = model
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
          {Opt.match(model.unknown, {
            onNone: () => null,
            onSome: (codes) => <p className="unknown">Unknown codes: {codes.join(", ")}</p>
          })}
          {itemsView(model.items, dispatch)}
          <p>
            Total <output className="total">{model.total}</output>
          </p>
          {submit._tag === "Ready"
            ? <button type="button" onClick={() => dispatch(submit.submit)}>Submit count</button>
            : <button type="button" disabled>Submit count</button>}
          {Opt.match(model.error, { onNone: () => null, onSome: (error) => <p className="error">{error}</p> })}
        </main>
      )
    }
    case "Closed":
      return (
        <main className="stocktake">
          {itemsView(model.items, dispatch)}
          <p>
            Total <output className="total">{model.total}</output>
          </p>
          <p className="summary">
            {model.differing} of {model.items.length} items differ from their expected quantity
          </p>
        </main>
      )
  }
}
