// For the tests of the examples' views, drawn with React: a page in a DOM (happy-dom), where a user uses each control.
import type { View } from "@fgaudo/effect-tea/react"
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll } from "bun:test"
import { act, type ReactNode } from "react"

/** A text other than the one a field shows: typing the text that it shows changes nothing, and sends nothing. */
export const over = (shown: string): string => `${shown}1`

/**
 * Types into a text field, as a browser does: the value is written past React's own setter, then the event. The text is
 * made from the one that the field shows.
 */
const type = (field: HTMLInputElement, text: (shown: string) => string): void => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, text(field.value))
  field.dispatchEvent(new Event("input", { bubbles: true }))
}

/** Whether a control is drawn as one that cannot be used. */
const isLocked = (control: HTMLElement): boolean =>
  (control instanceof HTMLButtonElement && control.disabled)
  || (control instanceof HTMLInputElement && (control.disabled || control.readOnly))

/** Uses a control as a user does: types into a text field, the text that `text` makes, and clicks any other. */
export const using = (text: (shown: string) => string) => (control: HTMLElement): void =>
  control instanceof HTMLInputElement ? type(control, text) : control.click()

/**
 * A page for the tests of the `describe` that calls it, where React DOM draws. It gives `sentBy`: what `view` sends for
 * `viewModel`, drawn alone with a dispatch that records, as a user uses each control that `controls` selects in turn,
 * in the order of the page, locked ones too. A test compares it with what its reader returns. A control that sends
 * nothing and is not drawn locked fails the test: a user would see it live, and it would do nothing. A handler on
 * another element, or of another event of a control, is not seen.
 */
export const inPage = () => {
  let draw: (node: ReactNode) => HTMLElement
  let close: () => void
  beforeAll(async () => {
    GlobalRegistrator.register()
    // React draws at once, and leaves nothing for later, in `act`, which asks for this flag.
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    // React DOM reads the DOM as it loads, so it is loaded once there is one.
    const { createRoot } = await import("react-dom/client")
    const page = document.body.appendChild(document.createElement("div"))
    const root = createRoot(page)
    draw = (node) => {
      act(() => root.render(node))
      return page
    }
    close = () => act(() => root.unmount())
  })
  afterAll(async () => {
    close()
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false })
    await GlobalRegistrator.unregister()
  })
  return <ViewModel, Message>(
    view: View<ViewModel, Message>,
    viewModel: ViewModel,
    use: (control: HTMLElement) => void = using(over),
    controls = "a, button, input"
  ): ReadonlyArray<Message> => {
    const sent: Array<Message> = []
    const page = draw(view(viewModel, (message) => void sent.push(message)))
    for (const control of page.querySelectorAll<HTMLElement>(controls)) {
      const before = sent.length
      use(control)
      if (sent.length === before && control.matches("a, button, input") && !isLocked(control)) {
        throw new Error(`This control sends nothing, and is not drawn locked: ${control.outerHTML}`)
      }
    }
    return sent
  }
}
