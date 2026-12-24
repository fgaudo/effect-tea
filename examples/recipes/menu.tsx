// A menu that Escape closes, wherever the focus is, in a program under `Host`.
import { type Dispatch, program, reject } from "@fgaudo/effect-tea"
import { Host, type View } from "@fgaudo/effect-tea/react"
import * as Data from "effect/Data"
import * as Opt from "effect/Option"
import { useLayoutEffect } from "react"

export type Message = Data.TaggedEnum<{ OpenClicked: object; Closed: object }>
const Message = Data.taggedEnum<Message>()

export type Model = Readonly<{ open: Opt.Option<Message>; close: Opt.Option<Message> }>

export const menu = program<{ state: Readonly<{ isOpen: boolean }>; model: Model; message: Message }>().make({
  init: { state: { isOpen: false } },
  update: (message) => ({ isOpen }) =>
    message._tag === "OpenClicked"
      ? isOpen ? reject : { state: { isOpen: true } }
      : isOpen
      ? { state: { isOpen: false } }
      : reject,
  makeModel: ({ isOpen }) => ({
    open: isOpen ? Opt.none() : Opt.some(Message.OpenClicked()),
    close: isOpen ? Opt.some(Message.Closed()) : Opt.none()
  })
})

// #region view
/** Sends the message at each press of Escape on the page, while the model holds one. */
const OnEscape = ({ dispatch, message }: Readonly<{ dispatch: Dispatch<Message>; message: Opt.Option<Message> }>) => {
  useLayoutEffect(() => {
    if (Opt.isNone(message)) return
    const pressed = (event: KeyboardEvent) => {
      if (event.key === "Escape") dispatch(message.value)
    }
    document.addEventListener("keydown", pressed)
    return () => document.removeEventListener("keydown", pressed)
  }, [dispatch, message])
  return null
}

const view: View<Model, Message> = ({ close, open }, dispatch) => (
  <>
    <OnEscape dispatch={dispatch} message={close} />
    <button disabled={Opt.isNone(open)} onClick={() => Opt.isSome(open) && dispatch(open.value)}>Menu</button>
    {Opt.isSome(close) && <nav>…</nav>}
  </>
)

export const Menu = () => <Host program={menu} view={view} />
// #endregion view
