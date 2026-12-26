// A search that waits for the last key. The key of the subscription holds the text: another text is another key, which
// stops the wait, or the request, of the text before.
import { defect, program, type Subscription } from "@fgaudo/effect-tea"
import * as Channel from "effect/Channel"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"

export class Catalogue extends Context.Service<
  Catalogue,
  { readonly find: (text: string) => Effect.Effect<ReadonlyArray<string>, "Unreachable"> }
>()("examples/recipes/Catalogue") {}

export type Results = Data.TaggedEnum<{
  None: object
  Searching: object
  Found: { names: ReadonlyArray<string> }
  Failed: object
}>
export const Results = Data.taggedEnum<Results>()

export type State = Readonly<{ text: string; results: Results }>

export type Message = Data.TaggedEnum<{
  TextTyped: { value: string }
  SearchEnded: { results: Results }
}>
const Message = Data.taggedEnum<Message>()

export type Key = Readonly<{ text: string }>

// #region listen
const listen = ({ text }: Key): Subscription<Message, Catalogue> =>
  Channel.fromEffectDone(
    Effect.sleep("300 millis").pipe(
      Effect.andThen(Effect.flatMap(Effect.service(Catalogue), (catalogue) => catalogue.find(text))),
      Effect.match({
        onSuccess: (names) => Message.SearchEnded({ results: Results.Found({ names }) }),
        onFailure: () => Message.SearchEnded({ results: Results.Failed() })
      })
    )
  )
// #endregion listen

export const search = program<{ state: State; message: Message; key: Key }>().make({
  init: { state: { text: "", results: Results.None() } },
  // #region program
  update: (message) => (state) => {
    switch (message._tag) {
      case "TextTyped":
        return {
          state: { text: message.value, results: message.value.trim() === "" ? Results.None() : Results.Searching() }
        }
      // What a search sends once its key is gone is dropped: this is the answer for the text shown.
      case "SearchEnded":
        return state.results._tag === "Searching"
          ? { state: { ...state, results: message.results } }
          : defect("A search ended while none was under way")
    }
  },
  subscriptions: ({ results, text }) => results._tag === "Searching" ? [{ text }] : [],
  // #endregion program
  listen,
  makeViewModel: ({ results, text }) => ({ text, results, typed: { _tag: "TextTyped" } as const })
})
