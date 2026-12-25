// The session of a run of the form, as a crash report holds it: as JSON, and without what the user typed.
import { replay, type Session, sessionCodec } from "@fgaudo/effect-tea/recorder"
import * as Schema from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import { form } from "./form.ts"

// #region codec
// What the user typed, written as x's. A blank name stays blank, and a name as long as it was, so that `update` does
// with it what it did.
const Typed = Schema.String.pipe(Schema.encode({
  decode: SchemaGetter.passthrough(),
  encode: SchemaGetter.transform((text) => text.replace(/\S/g, "x"))
}))

/** Writes a session as JSON, without what the user typed, and reads it. */
export const codec = sessionCodec(form, {
  message: Schema.TaggedUnion({
    NameTyped: { value: Typed },
    SaveClicked: {},
    SaveSucceeded: { name: Typed },
    SaveFailed: { name: Typed }
  }),
  state: Schema.Struct({
    draft: Schema.TaggedUnion({
      Editing: { name: Typed, failed: Schema.Option(Typed) },
      Saving: { name: Typed }
    }),
    saved: Schema.Array(Typed)
  })
})
// #endregion codec

// #region report
/** What a crash report holds of a session. `same` says whether it still ends as the run did, with the texts hidden. */
export const reportOf = (program: typeof form, session: Session<typeof form>) => {
  const written = Schema.encodeSync(codec)(session)
  const { alike, died } = replay(program, Schema.decodeSync(codec)(written))
  return { session: written, same: alike && String(died) === String(replay(program, session).died) }
}
// #endregion report
