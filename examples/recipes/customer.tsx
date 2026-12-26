// The panel of one customer in an application in React, which keeps the customers and saves them. The panel may be left,
// and opened again, while its save is under way.
import { program, reject, type ViewModelOf } from "@fgaudo/effect-tea"
import { Host, type View } from "@fgaudo/effect-tea/react"
import * as Data from "effect/Data"
import * as Opt from "effect/Option"
import { useState } from "react"

export type Customer = Readonly<{ id: string; name: string }>

export type Message = Data.TaggedEnum<{ NameTyped: { value: string }; SaveClicked: object }>
const Message = Data.taggedEnum<Message>()

// #region program
type SaveRequested = Readonly<{ _tag: "SaveRequested"; id: string; name: string }>
type Access = Readonly<{ canEdit: boolean; isSaving: boolean }>

const isOpen = ({ canEdit, isSaving }: Access): boolean => canEdit && !isSaving
const canSave = (name: string): boolean => name.trim() !== ""

export const panel = program<
  { state: Customer; message: Message; input: Access; event: SaveRequested; flags: Customer }
>().make({
  init: ({ id, name }) => ({ state: { id, name } }),
  update: (message, access) => (state) => {
    if (!isOpen(access)) return reject
    if (message._tag === "NameTyped") return { state: { ...state, name: message.value } }
    // The application locks the panel, by `input`, before the user's next act.
    return canSave(state.name) ? { state, events: [{ _tag: "SaveRequested", ...state }] } : reject
  },
  makeViewModel: ({ name }, access) =>
    isOpen(access)
      ? {
        _tag: "Open",
        name,
        typed: { _tag: "NameTyped" },
        save: canSave(name) ? Opt.some(Message.SaveClicked()) : Opt.none()
      } as const
      : { _tag: "Locked", name } as const
})
// #endregion program

export const view: View<ViewModelOf<typeof panel>, Message> = (viewModel, dispatch) =>
  viewModel._tag === "Locked"
    ? <input value={viewModel.name} readOnly />
    : (
      <>
        <input
          value={viewModel.name}
          onChange={(event) => dispatch({ ...viewModel.typed, value: event.target.value })}
        />
        <button
          disabled={Opt.isNone(viewModel.save)}
          onClick={() => Opt.isSome(viewModel.save) && dispatch(viewModel.save.value)}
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
        input={{ canEdit, isSaving: open.isSaving }}
        onEvent={save}
        view={view}
      />
    )
}
// #endregion page
