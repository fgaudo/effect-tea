// The tutorial's third step: timers by id, each the timer of the second step as it is. Adding one and removing
// one are the list's own messages; everything inside a timer is the timer's.
import { childById, type MessageOf, program, reject, type StateOf, type ViewModelOf } from "@fgaudo/effect-tea"
import * as Arr from "effect/Array"
import * as Timer from "./timer.ts"

// #region state
/** The list's own state: the ids of its timers, in their order. Ids are numbers, so they compare by value. */
export type Own = Readonly<{ nextId: number; ids: ReadonlyArray<number> }>

type AddClicked = Readonly<{ _tag: "AddClicked" }>

type RemoveClicked = Readonly<{ _tag: "RemoveClicked"; id: number }>
// #endregion state

// #region compose
// A timer is there while its id is listed: a click on a view drawn before its removal is rejected.
export const timers = program<{ state: Own; message: AddClicked | RemoveClicked }>().withChildren({
  Timer: childById(Timer.timer, { ids: (state) => state.ids })
}).make({
  init: { state: { nextId: 2, ids: [1] } },
  update: (message) => (state) => {
    switch (message._tag) {
      case "AddClicked":
        return { state: { nextId: state.nextId + 1, ids: [...state.ids, state.nextId] } }
      // A second click on "Remove", from the same view, finds the timer gone.
      case "RemoveClicked":
        return Arr.contains(state.ids, message.id)
          ? { state: { ...state, ids: Arr.filter(state.ids, (id) => id !== message.id) } }
          : reject
    }
  },
  makeViewModel: (state, children) => ({
    add: { _tag: "AddClicked" } as AddClicked,
    timers: Arr.map(state.ids, (id) => ({
      id,
      viewModel: children.Timer(id),
      remove: { _tag: "RemoveClicked", id } as RemoveClicked
    }))
  })
})

export type State = StateOf<typeof timers>

export type ViewModel = ViewModelOf<typeof timers>

/** The list's messages, made by the library: its own, and `{ _tag: 'Timer', id, message }`. */
export type Message = MessageOf<typeof timers>
// #endregion compose
