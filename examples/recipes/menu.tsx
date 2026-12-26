// A menu that Escape closes, wherever the focus is, in a program under `Host`.
import { type Dispatch, program, reject } from "@fgaudo/effect-tea"
import { Host, type View } from "@fgaudo/effect-tea/react"
import * as Data from "effect/Data"
import { useLayoutEffect } from "react"

export type Message = Data.TaggedEnum<{ OpenClicked: object; Closed: object }>
const Message = Data.taggedEnum<Message>()

export type ViewModel = Data.TaggedEnum<{ Closed: { open: Message }; Open: { close: Message } }>
const ViewModel = Data.taggedEnum<ViewModel>()

export const menu = program<{ state: Readonly<{ isOpen: boolean }>; viewModel: ViewModel; message: Message }>().make({
  init: { state: { isOpen: false } },
  update: (message) => ({ isOpen }) => {
    const opens = message._tag === "OpenClicked"
    return opens === isOpen ? reject : { state: { isOpen: opens } }
  },
  makeViewModel: ({ isOpen }) =>
    isOpen ? ViewModel.Open({ close: Message.Closed() }) : ViewModel.Closed({ open: Message.OpenClicked() })
})

// #region view
/** Sends the message at each press of Escape on the page, while it is drawn. */
const OnEscape = ({ dispatch, message }: Readonly<{ dispatch: Dispatch<Message>; message: Message }>) => {
  useLayoutEffect(() => {
    const pressed = (event: KeyboardEvent) => {
      if (event.key === "Escape") dispatch(message)
    }
    document.addEventListener("keydown", pressed)
    return () => document.removeEventListener("keydown", pressed)
  }, [dispatch, message])
  return null
}

export const view: View<ViewModel, Message> = (viewModel, dispatch) => (
  <>
    {viewModel._tag === "Open" && <OnEscape dispatch={dispatch} message={viewModel.close} />}
    <button
      disabled={viewModel._tag === "Open"}
      onClick={() => viewModel._tag === "Closed" && dispatch(viewModel.open)}
    >
      Menu
    </button>
    {viewModel._tag === "Open" && <nav>…</nav>}
  </>
)

export const Menu = () => <Host program={menu} view={view} />
// #endregion view
