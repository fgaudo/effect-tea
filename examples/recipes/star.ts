// A star shown as the user leaves it, before the server has answered.
import { defect, type Execution, program, type Step } from "@fgaudo/effect-tea"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"

export class Stars extends Context.Service<
  Stars,
  { readonly set: (starred: boolean) => Effect.Effect<void, "Unreachable"> }
>()("examples/recipes/Stars") {}

// #region state
/**
 * `wanted` is what the screen shows, `kept` the last value that the server confirmed, and `saving` the one being saved.
 * Once a save has failed, `isSure` is false until another ends well: the server may hold the value that failed.
 */
export type State = Readonly<{
  wanted: boolean
  kept: boolean
  isSure: boolean
  saving: Opt.Option<boolean>
  failed: boolean
}>
// #endregion state

export type Message = Data.TaggedEnum<{ StarClicked: object; Saved: object; SaveFailed: object }>
const Message = Data.taggedEnum<Message>()

export type Command = Readonly<{ _tag: "Save"; starred: boolean }>

const runCommand = ({ starred }: Command): Execution<Message, Stars> =>
  Effect.flatMap(Effect.service(Stars), (stars) => stars.set(starred)).pipe(
    Effect.match({ onSuccess: () => Message.Saved(), onFailure: () => Message.SaveFailed() }),
    Effect.asSome
  )

// #region update
/** Saves what the user wants, unless the server is known to hold it, or a save is under way. */
const saving = (state: State): Step<State, Command> =>
  Opt.isSome(state.saving) || (state.isSure && state.wanted === state.kept)
    ? { state }
    : { state: { ...state, saving: Opt.some(state.wanted) }, commands: [{ _tag: "Save", starred: state.wanted }] }

const update = (message: Message) => (state: State): Step<State, Command> => {
  if (message._tag === "StarClicked") return saving({ ...state, wanted: !state.wanted, failed: false })
  if (Opt.isNone(state.saving)) return defect("A save ended while none was under way")
  const saved = state.saving.value
  if (message._tag === "Saved") return saving({ ...state, kept: saved, isSure: true, saving: Opt.none() })
  const unsure: State = { ...state, isSure: false, saving: Opt.none() }
  // What the user has changed to since is saved. Otherwise the star goes back to what the server confirmed last.
  return state.wanted === saved ? { state: { ...unsure, wanted: state.kept, failed: true } } : saving(unsure)
}
// #endregion update

export const star = program<{ state: State; message: Message; command: Command }>().make({
  init: { state: { wanted: false, kept: false, isSure: true, saving: Opt.none(), failed: false } },
  update,
  runCommand,
  makeModel: ({ failed, wanted }) => ({ starred: wanted, failed, click: Message.StarClicked() })
})
