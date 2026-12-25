// The panel of one customer in an application in React, which keeps the customers and saves them. The panel may be left,
// and opened again, while its save is under way.
import { type ModelOf, program, reject } from "@fgaudo/effect-tea"
import { Host, type View } from "@fgaudo/effect-tea/react"
import * as Data from "effect/Data"
import * as Opt from "effect/Option"
import { useState } from "react"

export type Customer = Readonly<{ id: string; name: string }>
type State = Data.TaggedEnum<{ Open: Customer; Locked: Customer }>
const State = Data.taggedEnum<State>()

export type Message = Data.TaggedEnum<{ NameTyped: { value: string }; SaveClicked: object }>
const Message = Data.taggedEnum<Message>()

// #region program
type PanelChanged = Readonly<{ _tag: "PanelChanged"; canEdit: boolean; isSaving: boolean }>
type SaveRequested = Readonly<{ _tag: "SaveRequested"; id: string; name: string }>

const canSave = (name: string): boolean => name.trim() !== ""

export const panel = program<
  { state: State; message: Message; external: PanelChanged; event: SaveRequested; flags: Customer }
>().make({
  init: ({ id, name }) => ({ state: State.Locked({ id, name }) }),
  external: ({ canEdit, isSaving }) => ({ id, name }) => ({
    state: canEdit && !isSaving ? State.Open({ id, name }) : State.Locked({ id, name })
  }),
  update: (message) => (state) => {
    if (state._tag === "Locked") return reject
    const { id, name } = state
    if (message._tag === "NameTyped") return { state: State.Open({ id, name: message.value }) }
    // The application locks the panel, by `tell`, before the user's next act.
    return canSave(name) ? { state, events: [{ _tag: "SaveRequested", id, name }] } : reject
  },
  makeModel: ({ _tag, name }) =>
    _tag === "Locked"
      ? { _tag, name } as const
      : {
        _tag,
        name,
        typed: { _tag: "NameTyped" },
        save: canSave(name) ? Opt.some(Message.SaveClicked()) : Opt.none()
      } as const
})
// #endregion program

export const view: View<ModelOf<typeof panel>, Message> = (model, dispatch) =>
  model._tag === "Locked"
    ? <input value={model.name} readOnly />
    : (
      <>
        <input value={model.name} onChange={(event) => dispatch({ ...model.typed, value: event.target.value })} />
        <button
          disabled={Opt.isNone(model.save)}
          onClick={() => Opt.isSome(model.save) && dispatch(model.save.value)}
        >
          Save
        </button>
      </>
    )

// #region page
type CustomersProps = Readonly<{
  canEdit: boolean
  /** The customers as the server gave them. Those of the first render count: read again, they come with another `key`. */
  read: ReadonlyArray<Customer>
  /** The id of the one whose panel is open, or none. */
  opened: string | undefined
  /** Saves a customer, and gives what the server then holds. It says a failure itself, and never rejects. */
  store: (customer: Customer) => Promise<Customer>
}>

export const Customers = ({ canEdit, opened, read, store }: CustomersProps) => {
  const [customers, setCustomers] = useState(() => read.map((customer) => ({ customer, isSaving: false })))
  const put = (customer: Customer, isSaving: boolean) =>
    setCustomers((all) => all.map((one) => (one.customer.id === customer.id ? { customer, isSaving } : one)))
  const save = async ({ id, name }: SaveRequested) => {
    put({ id, name }, true)
    put(await store({ id, name }), false)
  }
  const open = customers.find(({ customer }) => customer.id === opened)
  return open === undefined
    ? <ul>{customers.map(({ customer: { id, name } }) => <li key={id}>{name}</li>)}</ul>
    : (
      <Host
        key={open.customer.id}
        program={panel}
        options={{ flags: open.customer }}
        tell={{ _tag: "PanelChanged", canEdit, isSaving: open.isSaving }}
        onEvent={save}
        view={view}
      />
    )
}
// #endregion page
