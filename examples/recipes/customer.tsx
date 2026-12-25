// The panel of one customer in an application in React, which keeps the customers and saves them. A page may be left, and
// opened again, while its save is under way.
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
    return message._tag === "NameTyped"
      ? { state: State.Open({ id, name: message.value }) }
      // The application locks the panel, by `tell`, before the user's next act.
      : { state, events: [{ _tag: "SaveRequested", id, name }] }
  },
  makeModel: ({ _tag, name }) =>
    _tag === "Locked"
      ? { _tag, name } as const
      : {
        _tag,
        name,
        typed: { _tag: "NameTyped" },
        save: name.trim() === "" ? Opt.none() : Opt.some(Message.SaveClicked())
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
