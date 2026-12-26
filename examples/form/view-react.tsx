import type { View } from "@fgaudo/effect-tea/react"
import * as Opt from "effect/Option"
import type { Message, ViewModel } from "./form.ts"

// The view of `form/view-snabbdom.ts`, in React: the same view model, the same messages.
export const view: View<ViewModel, Message> = (viewModel, dispatch) => {
  const { editor } = viewModel
  return (
    <main>
      {
        /* A controlled element, as with snabbdom: read-only while saving, not disabled, as the advice of "What an
          element gives" says, with no handler, since the view model holds nothing to type there. */
      }
      {editor._tag === "Saving"
        ? <input value={viewModel.name} readOnly placeholder="A name" />
        : (
          <input
            value={viewModel.name}
            onChange={(event) => dispatch({ ...editor.typed, value: event.target.value })}
            placeholder="A name"
          />
        )}
      {editor._tag === "Named"
        ? <button type="button" onClick={() => dispatch(editor.save)}>Save</button>
        : <button type="button" disabled>{editor._tag === "Saving" ? "Saving…" : "Save"}</button>}
      {Opt.match(viewModel.failed, {
        onNone: () => null,
        onSome: (name) => <p className="error">Could not save “{name}”: try again.</p>
      })}
      <ul>
        {viewModel.saved.map((name, index) => (
          // Names may repeat, and the list only grows at its end: a row's place is its identity.
          <li key={index}>{name}</li>
        ))}
      </ul>
    </main>
  )
}
