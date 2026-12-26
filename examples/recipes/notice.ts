// A notice that goes by itself, or as the user closes it.
import { defect, program, reject } from "@fgaudo/effect-tea"
import * as Channel from "effect/Channel"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"

export type State = Readonly<{ copies: number; notice: Opt.Option<Readonly<{ id: number; text: string }>> }>

export type Message = Data.TaggedEnum<{
  CopyClicked: object
  CloseClicked: { id: number }
  NoticeEnded: object
}>
const Message = Data.taggedEnum<Message>()

export type Key = Readonly<{ notice: number }>

export const copying = program<{ state: State; message: Message; key: Key }>().make({
  init: { state: { copies: 0, notice: Opt.none() } },
  // #region program
  update: (message) => (state) => {
    switch (message._tag) {
      case "CopyClicked": {
        const copies = state.copies + 1
        return { state: { copies, notice: Opt.some({ id: copies, text: "Copied" }) } }
      }
      // It says which notice it closes: a click may come once another is shown.
      case "CloseClicked":
        return Opt.exists(state.notice, ({ id }) => id === message.id)
          ? { state: { ...state, notice: Opt.none() } }
          : reject
      case "NoticeEnded":
        return Opt.isSome(state.notice)
          ? { state: { ...state, notice: Opt.none() } }
          : defect("A notice ended while none was shown")
    }
  },
  subscriptions: ({ notice }) => Opt.toArray(notice).map(({ id }) => ({ notice: id })),
  listen: () => Channel.fromEffectDone(Effect.as(Effect.sleep("3 seconds"), Message.NoticeEnded())),
  // #endregion program
  makeViewModel: ({ notice }) => ({
    copy: Message.CopyClicked(),
    notice: Opt.map(notice, ({ id, text }) => ({ text, close: Message.CloseClicked({ id }) }))
  })
})
