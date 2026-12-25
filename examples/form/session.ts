// What the form sends of a run that died: its session, which a developer plays again, without what the user typed.
import { replay, type Session, sessionCodec } from "@fgaudo/effect-tea/recorder"
import * as Opt from "effect/Option"
import * as Schema from "effect/Schema"
import { Draft, form, type Message, type State } from "./form.ts"

// #region codec
/** Writes a session as JSON, and reads it. */
export const codec = sessionCodec(form, {
  message: Schema.TaggedUnion({
    NameTyped: { value: Schema.String },
    SaveClicked: {},
    SaveSucceeded: { name: Schema.String },
    SaveFailed: { name: Schema.String }
  }),
  state: Schema.Struct({
    draft: Schema.TaggedUnion({
      Editing: { name: Schema.String, failed: Schema.Option(Schema.String) },
      Saving: { name: Schema.String }
    }),
    saved: Schema.Array(Schema.String)
  })
})
// #endregion codec

// #region hide
// A blank name stays blank, and a name as long as it was, so that `update` does with it what it did.
const hidden = (text: string) => text.replace(/\S/g, "x")

const hiddenMessage = (message: Message): Message => {
  switch (message._tag) {
    case "NameTyped":
      return { ...message, value: hidden(message.value) }
    case "SaveClicked":
      return message
    case "SaveSucceeded":
    case "SaveFailed":
      return { ...message, name: hidden(message.name) }
  }
}

const hiddenState = ({ draft, saved }: State): State => ({
  draft: draft._tag === "Saving"
    ? Draft.Saving({ name: hidden(draft.name) })
    : Draft.Editing({ name: hidden(draft.name), failed: Opt.map(draft.failed, hidden) }),
  saved: saved.map(hidden)
})

/** The session without what the user typed. */
export const hide = ({ state, steps }: Session<typeof form>): Session<typeof form> => {
  const played = steps.map((step) => ({ ...step, message: hiddenMessage(step.message) }))
  return state === undefined ? { steps: played } : { state: hiddenState(state), steps: played }
}
// #endregion hide

// #region report
/** What a crash report holds of a session. `same` says whether it still ends as the run did, with the texts hidden. */
export const reportOf = (program: typeof form, session: Session<typeof form>) => {
  const sent = hide(session)
  const { alike, died } = replay(program, sent)
  const diedOf = replay(program, session).died
  return { session: Schema.encodeSync(codec)(sent), same: alike && String(died) === String(diedOf) }
}
// #endregion report
