import type { View } from "@fgaudo/effect-tea/snabbdom"
import * as Opt from "effect/Option"
import { h } from "snabbdom"
import type { Message, ViewModel } from "./form.ts"

export const view: View<ViewModel, Message> = (viewModel, dispatch) => {
  const { editor } = viewModel
  return h("main", [
    // A controlled element, the same one throughout: it shows the name the view model holds, and where the view model
    // shows an editor, it sends what is typed, filled with the text that it holds. While saving it is read-only, and
    // has no handler: the view model holds nothing to type there. Read-only, not disabled, as the advice of "What an
    // element gives" says. snabbdom's props module never removes a prop, so both cases set `readOnly`.
    editor._tag === "Saving"
      ? h("input", { props: { value: viewModel.name, readOnly: true, placeholder: "A name" } })
      : h("input", {
        props: { value: viewModel.name, readOnly: false, placeholder: "A name" },
        on: {
          input: (event: Event) => dispatch({ ...editor.typed, value: (event.target as HTMLInputElement).value })
        }
      }),
    // The enabled button sets `disabled` too, for the same reason.
    editor._tag === "Named"
      ? h("button", { props: { disabled: false }, on: { click: () => dispatch(editor.save) } }, "Save")
      : h("button", { props: { disabled: true } }, editor._tag === "Saving" ? "Saving…" : "Save"),
    ...Opt.match(viewModel.failed, {
      onNone: () => [],
      onSome: (name) => [h("p.error", `Could not save “${name}”: try again.`)]
    }),
    h("ul", viewModel.saved.map((name) => h("li", name)))
  ])
}
