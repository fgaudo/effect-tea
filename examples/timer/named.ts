// The tutorial's fourth step: a timer with a name the user types. What is typed is a message of this program's, which
// its `update` stores; the timer of the second step is its child, as it is.
import { child, type MessageOf, program, type StateOf, type ViewModelOf } from "@fgaudo/effect-tea"
import * as Timer from "./timer.ts"

// #region state
/** The program's own state: its timer is kept by the library. */
export type Own = Readonly<{ name: string }>

/** What the user types into the name, with the text that the field holds. */
export type NameTyped = Readonly<{ _tag: "NameTyped"; value: string }>
// #endregion state

// #region compose
export const named = program<{ state: Own; message: NameTyped }>().withChildren({ Timer: child(Timer.timer) }).make({
  init: { state: { name: "" } },
  // The text is stored as it is typed, whatever it is: the field on screen already shows it.
  update: ({ value }) => () => ({ state: { name: value } }),
  // The view model holds what is typed without its text: the view fills it.
  makeViewModel: (state, children) => ({
    name: state.name,
    typed: { _tag: "NameTyped" } as const,
    timer: children.Timer()
  })
})

export type State = StateOf<typeof named>

export type ViewModel = ViewModelOf<typeof named>

/** Its messages, made by the library: its own, and `{ _tag: 'Timer', message }` for its timer's. */
export type Message = MessageOf<typeof named>
// #endregion compose
