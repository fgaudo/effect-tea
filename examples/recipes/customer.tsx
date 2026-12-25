// The panel of one customer in an application in React, which keeps the customers and saves them. A page may be left, and
// opened again, while its save is under way.
import { type MessageOf, type ModelOf, program, reject } from "@fgaudo/effect-tea"
import { Host, type View } from "@fgaudo/effect-tea/react"
import { useState } from "react"

export type Customer = Readonly<{ id: string; name: string }>
type State = Customer & Readonly<{ canEdit: boolean; isSaving: boolean }>
type Message = Readonly<{ _tag: "NameTyped"; value: string }> | Readonly<{ _tag: "SaveClicked" }>

// #region program
type PanelChanged = Readonly<{ _tag: "PanelChanged"; canEdit: boolean; isSaving: boolean }>
type SaveRequested = Readonly<{ _tag: "SaveRequested"; id: string; name: string }>

const panel = program<
  { state: State; message: Message; external: PanelChanged; event: SaveRequested; flags: Customer }
>().make({
  init: ({ id, name }) => ({ state: { id, name, canEdit: false, isSaving: false } }),
  external: ({ canEdit, isSaving }) => (state) => ({ state: { ...state, canEdit, isSaving } }),
  update: (message) => (state) => {
    if (!state.canEdit || state.isSaving) return reject
    return message._tag === "NameTyped"
      ? { state: { ...state, name: message.value } }
      : { state, events: [{ _tag: "SaveRequested", id: state.id, name: state.name }] }
  },
  makeModel: ({ canEdit, isSaving, name }) =>
    canEdit && !isSaving
      ? { _tag: "Open", name, typed: { _tag: "NameTyped" }, save: { _tag: "SaveClicked" } } as const
      : { _tag: "Locked", name } as const
})
// #endregion program

const view: View<ModelOf<typeof panel>, MessageOf<typeof panel>> = (model, dispatch) =>
  model._tag === "Locked"
    ? <input value={model.name} readOnly />
    : (
      <>
        <input value={model.name} onChange={(event) => dispatch({ ...model.typed, value: event.target.value })} />
        <button onClick={() => dispatch(model.save)}>Save</button>
      </>
    )

type PageProps = Readonly<{
  canEdit: boolean
  customer: Customer
  store: (id: string, name: string) => Promise<void>
}>

// #region page
export const CustomerPage = ({ canEdit, customer, store }: PageProps) => {
  const [saves, setSaves] = useState<ReadonlyArray<SaveRequested>>([])
  const save = async (asked: SaveRequested) => {
    setSaves((saves) => [...saves, asked])
    await store(asked.id, asked.name) // it says a failure itself, and never rejects
    setSaves((saves) => saves.filter((other) => other !== asked))
  }
  const underWay = saves.find(({ id }) => id === customer.id)
  return (
    <Host
      key={customer.id}
      program={panel}
      options={{ flags: underWay ?? customer }}
      tell={{ _tag: "PanelChanged", canEdit, isSaving: underWay !== undefined }}
      onEvent={save}
      view={view}
    />
  )
}
// #endregion page
