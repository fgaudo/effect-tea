// A star shown as the user leaves it, before the server has answered.
import { defect, type Execution, program, reject, type Step, type Transition } from "@fgaudo/effect-tea"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"

export class Stars extends Context.Service<
  Stars,
  { readonly set: (starred: boolean) => Effect.Effect<void, "Unreachable"> }
>()("examples/recipes/Stars") {}

// #region state
/** How the save goes: the server holds what it confirmed last, or a save is under way, or the last one failed. */
export type Save = Data.TaggedEnum<{ Done: object; Saving: { starred: boolean }; Failed: object }>
export const Save = Data.taggedEnum<Save>()

/** `wanted` is what the screen shows, and `kept` the last value that the server confirmed. */
export type State = Readonly<{ wanted: boolean; kept: boolean; save: Save }>
// #endregion state

export type Message = Data.TaggedEnum<{ StarClicked: { starred: boolean }; Saved: object; SaveFailed: object }>
const Message = Data.taggedEnum<Message>()

export type Command = Readonly<{ _tag: "Save"; starred: boolean }>

const runCommand = ({ starred }: Command): Execution<Message, Stars> =>
  Effect.flatMap(Effect.service(Stars), (stars) => stars.set(starred)).pipe(
    Effect.match({ onSuccess: () => Message.Saved(), onFailure: () => Message.SaveFailed() }),
    Effect.asSome
  )

// #region update
const saving = (wanted: boolean, kept: boolean): Step<State, Command> => ({
  state: { wanted, kept, save: Save.Saving({ starred: wanted }) },
  commands: [{ _tag: "Save", starred: wanted }]
})

const update = (message: Message) => (state: State): Transition<State, Command> => {
  const { kept, save, wanted } = state
  if (message._tag === "StarClicked") {
    if (message.starred === wanted) return reject
    // While a save is under way, its end saves what the user wants by then.
    return save._tag === "Saving" ? { state: { ...state, wanted: message.starred } } : saving(message.starred, kept)
  }
  if (save._tag !== "Saving") return defect("A save ended while none was under way")
  if (message._tag === "Saved") {
    return wanted === save.starred
      ? { state: { wanted, kept: wanted, save: Save.Done() } }
      : saving(wanted, save.starred)
  }
  // The star goes back to what the server confirmed last, unless the user has changed it since: that is saved, even
  // where it is `kept`, since the server may hold the value that failed.
  return wanted === save.starred ? { state: { wanted: kept, kept, save: Save.Failed() } } : saving(wanted, kept)
}
// #endregion update

export const star = program<{ state: State; message: Message; command: Command }>().make({
  init: { state: { wanted: false, kept: false, save: Save.Done() } },
  update,
  runCommand,
  makeViewModel: ({ save, wanted }) => ({
    starred: wanted,
    failed: save._tag === "Failed",
    click: Message.StarClicked({ starred: !wanted })
  })
})
