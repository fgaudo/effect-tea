// The stopwatches are children by id, which the library keeps. The parent's own state is their ids, in their order,
// and its lock: adding one, locking, and halting those that run, are the parent's own messages, and it says what a
// stopwatch's event means. Which ones run it reads from their output, and keeps no copy of it in its own state. The
// lock is a fact that all the stopwatches see as one: the list says once, in their declaration, what they are told,
// and the library tells each the lock as it starts, and again whenever it changes. Halting is in a module of its
// own, `halting.ts`, to show a parent split by concern: a program this small would keep it here.
import { childById, type MessageOf, type ModelOf, program, reject, type StateOf } from "@fgaudo/effect-tea"
import * as Arr from "effect/Array"
import * as Data from "effect/Data"
import * as Halting from "./halting.ts"
import * as Stopwatch from "./stopwatch.ts"

/** The parent's own state. Ids are numbers, so they compare by value. */
export type Own = Readonly<{ nextId: number; ids: ReadonlyArray<number>; lock: Stopwatch.Lock }>

type OwnMessage = Data.TaggedEnum<{ AddClicked: object; LockClicked: object; UnlockClicked: object }>

const OwnMessage = Data.taggedEnum<OwnMessage>()

/**
 * The stopwatches, declared apart from `withChildren`, so that `halting.ts` types its functions by them: apart from it,
 * `ids` and `tell` name the parent's state. One is there while its id is listed: one removed is not, and its late
 * messages are rejected.
 */
export const stopwatches = {
  Stopwatch: childById(Stopwatch.stopwatch, {
    ids: (state: Own) => state.ids,
    tell: (state: Own) => ({ _tag: "LockChanged", lock: state.lock })
  })
}

export const list = program<{ state: Own; message: OwnMessage | Halting.StopAllClicked }>().withChildren(stopwatches)
  .make({
    init: { state: { nextId: 1, ids: [], lock: Stopwatch.Lock.Unlocked() } },
    update: (message, children) => (state) => {
      switch (message._tag) {
        // A stopwatch added while the list is locked starts locked.
        case "AddClicked":
          return { state: { ...state, nextId: state.nextId + 1, ids: [...state.ids, state.nextId] } }
        case "LockClicked":
          return state.lock._tag === "Locked" ? reject : { state: { ...state, lock: Stopwatch.Lock.Locked() } }
        case "UnlockClicked":
          return state.lock._tag === "Unlocked" ? reject : { state: { ...state, lock: Stopwatch.Lock.Unlocked() } }
        case "StopAllClicked":
          return Halting.update(message, children)(state)
      }
    },
    onEvent: {
      Stopwatch: (id) => (state) => ({ state: { ...state, ids: Arr.filter(state.ids, (other) => other !== id) } })
    },
    makeModel: (state, children) => ({
      add: OwnMessage.AddClicked() as OwnMessage,
      lock: state.lock._tag === "Locked"
        ? { _tag: "Locked" as const, unlock: OwnMessage.UnlockClicked() as OwnMessage }
        : { _tag: "Unlocked" as const, lock: OwnMessage.LockClicked() as OwnMessage },
      stopAll: Halting.stopAll(state, children),
      stopwatches: Arr.map(state.ids, (id) => ({ id, model: children.Stopwatch(id) }))
    })
  })

export type State = StateOf<typeof list>

export type Model = ModelOf<typeof list>

/** The list's messages, made by the library: its own, and `{ _tag: 'Stopwatch', id, message }`. */
export type Message = MessageOf<typeof list>
