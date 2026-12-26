// The views of the shared tests (`bridge.test_suite.ts`), drawn with snabbdom: for the bridge of the package
// (`snabbdom.test.ts`), and for the one that the guide shows (`example.test.ts`).
import { type Dispatch, forwardTo, type MessageOf, type ViewModelOf } from "@fgaudo/effect-tea"
import { h, type VNode } from "snabbdom"
import { view as counterView } from "../examples/counter/view-snabbdom.ts"
import { view as formView } from "../examples/form/view-snabbdom.ts"
import type { Message as VolumeMessage, ViewModel as VolumeViewModel } from "../examples/volume/volume.ts"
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
 * The data of a controlled text field: its value is the view model's, and `send` sends what is typed, the message its
 * view model holds filled with the text that the element holds.
 */
export const field = (value: string, send: (value: string) => void) => ({
  props: { value },
  on: { input: (event: Event) => send((event.target as HTMLInputElement).value) }
})

const draftView = (viewModel: ViewModelOf<typeof draft>, dispatch: Dispatch<MessageOf<typeof draft>>): VNode =>
  h("form", [
    h("input", field(viewModel.text, (value) => dispatch({ ...viewModel.typed, value }))),
    h("button", { props: { type: "button" }, on: { click: () => dispatch("SendClicked") } }, "Send"),
    h("button", { props: { type: "button" }, on: { click: () => dispatch("DiscardClicked") } }, "Discard"),
    h("button", { props: { type: "button" }, on: { click: () => dispatch("Kept") } }, "Keep"),
    h("button", { props: { type: "button" }, on: { click: () => dispatch("Undone") } }, "Undo"),
    h("output", viewModel.text)
  ])

const deskView: View<ViewModelOf<typeof desk>, MessageOf<typeof desk>> = (viewModel, dispatch) =>
  h("main", [
    draftView(viewModel.draft, forwardTo(dispatch, "Draft")),
    h("ul", viewModel.sent.map((text) => h("li", text)))
  ])

const volumeView: View<VolumeViewModel, VolumeMessage> = ({ ringer: { hears, level } }, dispatch) =>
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

const noteView: View<ViewModelOf<typeof note>, MessageOf<typeof note>> = (viewModel, dispatch) =>
  h("main", [h("input", field(viewModel.note, (value) => dispatch({ ...viewModel.typed, value })))])

// The control listens to the source from the element's insertion: each result is put into the element on screen as a
// key is, and sent by the element's own listener.
const dictatedView =
  (source: Dictation): View<ViewModelOf<typeof note>, MessageOf<typeof note>> => (viewModel, dispatch) =>
    h("main", [
      h("input", {
        ...field(viewModel.note, (value) => dispatch({ ...viewModel.typed, value })),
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

const lidView: View<ViewModelOf<typeof lid>, MessageOf<typeof lid>> = (viewModel, dispatch) =>
  viewModel._tag === "Opened"
    ? h("main", [
      h("input", {
        ...field(viewModel.note, (value) => dispatch({ ...viewModel.typed, value })),
        props: { value: viewModel.note, readOnly: false }
      }),
      h("button", { on: { click: () => dispatch(viewModel.close) } }, "Close"),
      h("output", viewModel.note)
    ])
    : h("main", [
      h("input", { props: { value: "Closed", readOnly: true } }),
      h("button", { on: { click: () => dispatch(viewModel.open) } }, "Open")
    ])

const stepsView: View<ViewModelOf<typeof steps>, MessageOf<typeof steps>> = (viewModel, dispatch) =>
  h("main", [
    h("input", field(viewModel.text, (value) => dispatch({ ...viewModel.typed, value }))),
    ...(viewModel._tag === "First" ? [h("button", { on: { click: () => dispatch(viewModel.next) } }, "Next")] : []),
    h("output", viewModel.text)
  ])

const lockView: View<ViewModelOf<typeof lock>, MessageOf<typeof lock>> = (viewModel, dispatch) =>
  h("main", [
    h("input", field(viewModel.text, (value) => dispatch({ ...viewModel.typed, value }))),
    ...(viewModel._tag === "Open" ? [h("button", { on: { click: () => dispatch(viewModel.lock) } }, "Lock")] : []),
    h("output", viewModel.text)
  ])

export const checkbox = (checked: boolean, send: (value: boolean) => void) =>
  h("input", {
    props: { type: "checkbox", checked },
    on: { change: (event: Event) => send((event.target as HTMLInputElement).checked) }
  })

const controlsView: View<ViewModelOf<typeof controls>, MessageOf<typeof controls>> = (viewModel, dispatch) =>
  h("main", [
    h("textarea", field(viewModel.notes, (value) => dispatch({ ...viewModel.notesTyped, value }))),
    h("select", field(viewModel.choice, (value) => dispatch({ ...viewModel.choiceChosen, value })), [
      h("option", { props: { value: "tea" } }, "Tea"),
      h("option", { props: { value: "coffee" } }, "Coffee"),
      h("option", { props: { value: "water" } }, "Water")
    ]),
    checkbox(viewModel.agreed, (value) => dispatch({ ...viewModel.agreedChecked, value })),
    h("input", {
      ...field(viewModel.level, (value) => dispatch({ ...viewModel.levelMoved, value })),
      props: { type: "range", value: viewModel.level }
    })
  ])

export const radio = (value: string, chosen: string, send: (value: string) => void) =>
  h("input", {
    props: { type: "radio", name: "size", value, checked: value === chosen },
    on: { change: (event: Event) => send((event.target as HTMLInputElement).value) }
  })

const gatedView: View<ViewModelOf<typeof gated>, MessageOf<typeof gated>> = (viewModel, dispatch) =>
  h("main", [
    controlsView(viewModel, dispatch),
    radio("small", viewModel.size, (value) => dispatch({ ...viewModel.sizeChosen, value })),
    radio("large", viewModel.size, (value) => dispatch({ ...viewModel.sizeChosen, value })),
    ...(viewModel.freeze === undefined ? [] : [h("button", { on: { click: () => dispatch("Frozen") } }, "Freeze")])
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
