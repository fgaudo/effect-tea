// The views of the shared tests (`bridge.test_suite.ts`), drawn with snabbdom: for the bridge of the package
// (`snabbdom.test.ts`), and for the one that the guide shows (`example.test.ts`).
import { type Dispatch, forwardTo, type MessageOf, type ModelOf } from "@fgaudo/effect-tea"
import { h, type VNode } from "snabbdom"
import { view as counterView } from "../examples/counter/view-snabbdom.ts"
import { view as formView } from "../examples/form/view-snabbdom.ts"
import type { Message as VolumeMessage, Model as VolumeModel } from "../examples/volume/volume.ts"
import {
  type Bridge,
  type controls,
  type desk,
  type Dictation,
  type draft,
  type gated,
  type lid,
  type lock,
  type note,
  type steps,
  type
} from "./bridge.test_suite.ts"
import type { View } from "./snabbdom.ts"

/**
 * The data of a controlled text field: its value is the model's, and `send` sends what is typed, the message its model
 * holds filled with the text that the element holds.
 */
export const field = (value: string, send: (value: string) => void) => ({
  props: { value },
  on: { input: (event: Event) => send((event.target as HTMLInputElement).value) }
})

const draftView = (model: ModelOf<typeof draft>, dispatch: Dispatch<MessageOf<typeof draft>>): VNode =>
  h("form", [
    h("input", field(model.text, (value) => dispatch({ ...model.typed, value }))),
    h("button", { props: { type: "button" }, on: { click: () => dispatch("SendClicked") } }, "Send"),
    h("button", { props: { type: "button" }, on: { click: () => dispatch("DiscardClicked") } }, "Discard"),
    h("button", { props: { type: "button" }, on: { click: () => dispatch("Kept") } }, "Keep"),
    h("button", { props: { type: "button" }, on: { click: () => dispatch("Undone") } }, "Undo"),
    h("output", model.text)
  ])

const deskView: View<ModelOf<typeof desk>, MessageOf<typeof desk>> = (model, dispatch) =>
  h("main", [
    draftView(model.draft, forwardTo(dispatch, "Draft")),
    h("ul", model.sent.map((text) => h("li", text)))
  ])

const volumeView: View<VolumeModel, VolumeMessage> = ({ ringer: { hears, level } }, dispatch) =>
  h("main", [
    h("div.track.ringer", {
      on: hears._tag === "Press"
        ? {
          pointerdown: ({ clientX, currentTarget, pointerId }: PointerEvent) => {
            const { left, width } = (currentTarget as Element).getBoundingClientRect()
            dispatch({ ...hears.press, pointerId, clientX, left, width })
          }
        }
        : hears._tag === "Drag"
        ? {
          pointermove: ({ buttons, clientX, pointerId }: PointerEvent) =>
            dispatch({ ...hears.move, pointerId, clientX, buttons }),
          lostpointercapture: ({ pointerId }: PointerEvent) => dispatch({ ...hears.end, pointerId })
        }
        : {}
    }, [h("div.fill", { style: { width: `${level}%` } })]),
    h("output.ringer", String(level))
  ])

const noteView: View<ModelOf<typeof note>, MessageOf<typeof note>> = (model, dispatch) =>
  h("main", [h("input", field(model.note, (value) => dispatch({ ...model.typed, value })))])

// The control listens to the source from the element's insertion: each result is put into the element on screen as a
// key is, and sent by the element's own listener.
const dictatedView = (source: Dictation): View<ModelOf<typeof note>, MessageOf<typeof note>> => (model, dispatch) =>
  h("main", [
    h("input", {
      ...field(model.note, (value) => dispatch({ ...model.typed, value })),
      hook: {
        insert: (vnode) => {
          const input = vnode.elm as HTMLInputElement
          const stopped = source.listen((text) => type(input, text))
          ;(vnode.data ??= {}).stop = stopped
        },
        destroy: (vnode) => (vnode.data?.["stop"] as (() => void) | undefined)?.()
      }
    })
  ])

const lidView: View<ModelOf<typeof lid>, MessageOf<typeof lid>> = (model, dispatch) =>
  model._tag === "Opened"
    ? h("main", [
      h("input", {
        ...field(model.note, (value) => dispatch({ ...model.typed, value })),
        props: { value: model.note, readOnly: false }
      }),
      h("button", { on: { click: () => dispatch(model.close) } }, "Close"),
      h("output", model.note)
    ])
    : h("main", [
      h("input", { props: { value: "Closed", readOnly: true } }),
      h("button", { on: { click: () => dispatch(model.open) } }, "Open")
    ])

const stepsView: View<ModelOf<typeof steps>, MessageOf<typeof steps>> = (model, dispatch) =>
  h("main", [
    h("input", field(model.text, (value) => dispatch({ ...model.typed, value }))),
    ...(model._tag === "First" ? [h("button", { on: { click: () => dispatch(model.next) } }, "Next")] : []),
    h("output", model.text)
  ])

const lockView: View<ModelOf<typeof lock>, MessageOf<typeof lock>> = (model, dispatch) =>
  h("main", [
    h("input", field(model.text, (value) => dispatch({ ...model.typed, value }))),
    ...(model._tag === "Open" ? [h("button", { on: { click: () => dispatch(model.lock) } }, "Lock")] : []),
    h("output", model.text)
  ])

export const checkbox = (checked: boolean, send: (value: boolean) => void) =>
  h("input", {
    props: { type: "checkbox", checked },
    on: { change: (event: Event) => send((event.target as HTMLInputElement).checked) }
  })

const controlsView: View<ModelOf<typeof controls>, MessageOf<typeof controls>> = (model, dispatch) =>
  h("main", [
    h("textarea", field(model.notes, (value) => dispatch({ ...model.notesTyped, value }))),
    h("select", field(model.choice, (value) => dispatch({ ...model.choiceChosen, value })), [
      h("option", { props: { value: "tea" } }, "Tea"),
      h("option", { props: { value: "coffee" } }, "Coffee"),
      h("option", { props: { value: "water" } }, "Water")
    ]),
    checkbox(model.agreed, (value) => dispatch({ ...model.agreedChecked, value })),
    h("input", {
      ...field(model.level, (value) => dispatch({ ...model.levelMoved, value })),
      props: { type: "range", value: model.level }
    })
  ])

export const radio = (value: string, chosen: string, send: (value: string) => void) =>
  h("input", {
    props: { type: "radio", name: "size", value, checked: value === chosen },
    on: { change: (event: Event) => send((event.target as HTMLInputElement).value) }
  })

const gatedView: View<ModelOf<typeof gated>, MessageOf<typeof gated>> = (model, dispatch) =>
  h("main", [
    controlsView(model, dispatch),
    radio("small", model.size, (value) => dispatch({ ...model.sizeChosen, value })),
    radio("large", model.size, (value) => dispatch({ ...model.sizeChosen, value })),
    ...(model.freeze === undefined ? [] : [h("button", { on: { click: () => dispatch("Frozen") } }, "Freeze")])
  ])

export const views: Bridge<VNode>["views"] = {
  counter: counterView,
  form: formView,
  desk: deskView,
  volume: volumeView,
  note: noteView,
  dictated: dictatedView,
  lid: lidView,
  steps: stepsView,
  lock: lockView,
  controls: controlsView,
  gated: gatedView
}
