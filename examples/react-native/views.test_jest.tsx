// The views of `views.tsx` under React Native's jest preset, drawn by the bridge to React, and alone, and the listener of
// the back button of `App.tsx`: run by `bun run test:react-native` alone, which installs React Native in a project of
// its own. The program of `notes.ts` is tested without it, in `notes.test.ts`. Under jest, `TextInput` is a
// mock that draws a host element with the props the view wrote: these tests check what React draws, and nothing of
// what a native view holds.
import { type App, start } from "@fgaudo/effect-tea"
import { Draw, type Fork, Host, type View } from "@fgaudo/effect-tea/react"
import { stateOf } from "@fgaudo/effect-tea/testing"
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import { Component, type ReactNode, StrictMode } from "react"
import { Text } from "react-native"
import { counter, type Message as CounterMessage, type ViewModel as CounterViewModel } from "../counter/counter.ts"
import { Draft, form, type Message as FormMessage, type ViewModel as FormViewModel } from "../form/form.ts"
import { Storage, type StorageError } from "../form/storage.ts"
import { pressBack } from "./App.tsx"
import * as Note from "./note.ts"
import { notesMessagesOf } from "./notes.test_reader.ts"
import { type Message as NotesMessage, notes, type ViewModel as NotesViewModel } from "./notes.ts"
import { counterView, formView, notesView } from "./views.tsx"

const count = () => screen.getByTestId("count").props.children

test("Host draws the first view model, and each press", async () => {
  await render(<Host program={counter} view={counterView} />)
  expect(count()).toBe(0)
  await fireEvent.press(screen.getByText("+"))
  expect(count()).toBe(1)
  await fireEvent.press(screen.getByText("−"))
  expect(count()).toBe(0)
})

test("Host under StrictMode applies and draws each press once", async () => {
  await render(
    <StrictMode>
      <Host program={counter} view={counterView} />
    </StrictMode>
  )
  await fireEvent.press(screen.getByText("+"))
  await fireEvent.press(screen.getByText("+"))
  expect(count()).toBe(2)
})

test("Draw draws a program started apart, and a message sent outside a handler", async () => {
  const { app, run } = start(counter)
  await render(<Draw app={app} view={counterView} />)
  const fiber = Effect.runFork(run)
  await act(async () => {
    app.dispatch("Increment")
  })
  expect(count()).toBe(1)
  await Effect.runPromise(Fiber.interrupt(fiber))
})

const storing = (save: (name: string) => Effect.Effect<void, StorageError>): Fork<Storage> => (run) =>
  Effect.runFork(Effect.provideService(run, Storage, Storage.of({ save })))

test("a TextInput is given what is typed as its value, and the empty name the program leaves after a save", async () => {
  const user = userEvent.setup()
  await render(<Host program={form} view={formView} fork={storing(() => Effect.void)} />)
  await user.type(screen.getByTestId("name"), "Ada")
  expect(screen.getByTestId("name").props.value).toBe("Ada")
  await user.press(screen.getByText("Save"))
  await act(async () => {})
  expect(screen.getByTestId("name").props.value).toBe("")
  expect(screen.getByTestId("saved").props.children).toBe("Ada")
})

test("a text that the handler of the view before Save sends while the form saves is rejected, by the shape of the state", async () => {
  const applied: Array<string> = []
  const ignored: Array<string> = []
  await render(
    <Host
      program={form}
      view={formView}
      fork={storing(() => Effect.never)}
      options={{
        onApplied: ({ message }) => void applied.push(message._tag),
        onIgnored: ({ message }) => void ignored.push(message._tag)
      }}
    />
  )
  await fireEvent.changeText(screen.getByTestId("name"), "Ada")
  // The handler of the view drawn before Save: what an event queued with the press calls on React Native.
  const older: (text: string) => void = screen.getByTestId("name").props.onChangeText
  await fireEvent.press(screen.getByText("Save"))
  expect(screen.getByText("Saving…")).toBeTruthy()
  expect(screen.getByTestId("name").props.onChangeText).toBeUndefined()
  await act(async () => older("Ada!"))
  expect(screen.getByTestId("name").props.value).toBe("Ada")
  expect([applied, ignored]).toEqual([["NameTyped", "SaveClicked"], ["NameTyped"]])
})

class Boundary extends Component<{ readonly children: ReactNode }, { readonly error: unknown }> {
  override state = { error: undefined as unknown }
  static getDerivedStateFromError(error: unknown) {
    return { error }
  }
  override render() {
    return this.state.error === undefined
      ? this.props.children
      : <Text testID="caught">{String(this.state.error)}</Text>
  }
}

test("Host throws a run that dies to the nearest error boundary", async () => {
  // React logs the error that a boundary caught.
  const errors = jest.spyOn(console, "error").mockImplementation(() => {})
  await render(
    <Boundary>
      <Host program={form} view={formView} fork={storing(() => Effect.die("storage is gone"))} />
    </Boundary>
  )
  await fireEvent.changeText(screen.getByTestId("name"), "Ada")
  await fireEvent.press(screen.getByText("Save"))
  await act(async () => {})
  expect(screen.getByTestId("caught").props.children).toContain("ProgramDefect")
  errors.mockRestore()
})

// What a run dies of is reported as React reports an error itself. React Native has no `reportError` and no
// `ErrorEvent`, and there the report reaches the console. Under jest the process is Node's, whose
// `uncaughtException` the report would take first, and which no listener of jest's hears: the test takes its `emit`
// away.
test("Host reports to the console what its run dies of once it has unmounted, where nothing else hears it", async () => {
  const released = new Error("A release that cannot complete")
  const process = (globalThis as Record<string, unknown>)["process"] as { emit?: unknown }
  const emit = process.emit
  let logged = () => {}
  const reported = new Promise<void>((resolve) => {
    logged = resolve
  })
  const errors = jest.spyOn(console, "error").mockImplementation(() => logged())
  Object.assign(process, { emit: undefined })
  try {
    const fork: Fork<never> = (run) => Effect.runFork(run.pipe(Effect.ensuring(Effect.die(released))))
    const { unmount } = await render(<Host program={counter} view={counterView} fork={fork} />)
    await act(async () => {})
    await unmount()
    await reported
    expect(errors.mock.calls).toEqual([[released]])
  } finally {
    Object.assign(process, { emit })
    errors.mockRestore()
  }
})

// A view is a function: a test draws it with a dispatch that records, acts on each control, and compares what was
// sent with what the view model holds. It finds only the controls it acts on.
const sentBy = async <ViewModel, Message>(
  view: View<ViewModel, Message>,
  viewModel: ViewModel,
  acts: () => Promise<void>
): Promise<ReadonlyArray<Message>> => {
  const sent: Array<Message> = []
  await render(<>{view(viewModel, (message) => void sent.push(message))}</>)
  await acts()
  return sent
}

// What the view model holds, in the order the test acts: −, then +.
const counterMessagesOf = (viewModel: CounterViewModel): ReadonlyArray<CounterMessage> =>
  viewModel._tag === "Counting" ? [viewModel.decrement, viewModel.increment] : [viewModel.increment]

const pressBoth = async () => {
  await fireEvent.press(screen.getByText("−"))
  await fireEvent.press(screen.getByText("+"))
}

test.each([0, 2])("the counter's view sends what its view model holds, at %d", async (count) => {
  const viewModel = counter.makeViewModel({ count })
  expect(await sentBy(counterView, viewModel, pressBoth)).toEqual(counterMessagesOf(viewModel))
})

// What the view model holds, in the order the test acts: what is typed, filled with the text given, where the view
// model shows an editor, then Save. A press of a disabled `Pressable` sends nothing.
const formMessagesOf = ({ editor }: FormViewModel, text: string): ReadonlyArray<FormMessage> =>
  editor._tag === "Saving" ? [] : [{ ...editor.typed, value: text }, ...(editor._tag === "Named" ? [editor.save] : [])]

test.each(
  [
    ["Blank", Draft.Editing({ name: "", failed: Opt.none() })],
    ["Named", Draft.Editing({ name: "Ada", failed: Opt.none() })],
    ["Saving", Draft.Saving({ name: "Ada" })]
  ] as const
)("the form's view sends what its view model holds, %s", async (_, draft) => {
  const viewModel = form.makeViewModel({ draft, saved: [] })
  const sent = await sentBy(formView, viewModel, async () => {
    await fireEvent.changeText(screen.getByTestId("name"), "Ada!")
    await fireEvent.press(screen.getByRole("button"))
  })
  expect(sent).toEqual(formMessagesOf(viewModel, "Ada!"))
})

describe("notes", () => {
  const opened = (index: number) => ({ _tag: "NoteOpened", index }) as const
  // A message of the page, as its view's dispatch sends it: naming the instance it was drawn for, the first by default.
  const onPage = (message: Note.Message, instance = 1): NotesMessage => ({ _tag: "Note", instance, message })
  const backPressed: NotesMessage = { _tag: "BackPressed" }
  const list = notes.init.state
  const reading = stateOf(notes, { ...list.own, open: Opt.some(0) }, { Note: Note.State.Reading({ text: "Milk" }) })
  const editing = stateOf(notes, { ...list.own, open: Opt.some(0) }, {
    Note: Note.State.Editing({ text: "Milk", draft: "Mil" })
  })

  const states = [["the list", list], ["a note", reading], ["an edit", editing]] as const

  const actOnEach = (text: string) => async () => {
    for (const draft of screen.queryAllByTestId("draft")) await fireEvent.changeText(draft, text)
    for (const button of screen.getAllByRole("button")) await fireEvent.press(button)
  }

  test.each(states)("the view of the notes sends what its view model holds, in %s", async (_, state) => {
    const viewModel = notes.makeViewModel(state)
    expect(await sentBy(notesView, viewModel, actOnEach("Oat milk"))).toEqual(notesMessagesOf(viewModel, "Oat milk"))
  })

  // A back button of the test's, over a run that the test starts: a press calls the listener, as `BackHandler` would,
  // and gives its answer, whether the press is taken. What the run applies and ignores is recorded.
  type Button = Readonly<{
    app: App<NotesViewModel, NotesMessage>
    applied: ReadonlyArray<NotesMessage>
    ignored: ReadonlyArray<NotesMessage>
    press: () => boolean
  }>
  const withBackButton = async (test: (button: Button) => Promise<void> | void) => {
    const applied: Array<NotesMessage> = []
    const ignored: Array<NotesMessage> = []
    const { app, run } = start(notes, {
      onApplied: ({ message }) => void applied.push(message),
      onIgnored: ({ message }) => void ignored.push(message)
    })
    const fiber = Effect.runFork(run)
    try {
      await test({ app, applied, ignored, press: pressBack(app) })
    } finally {
      await Effect.runPromise(Fiber.interrupt(fiber))
    }
  }

  test("a press of back cancels an edit, then closes the page, and is refused on the list", () =>
    withBackButton(async (button) => {
      await render(<Draw app={button.app} view={notesView} />)
      expect(await act(async () => button.press())).toBe(false)
      await fireEvent.press(screen.getByText("Milk"))
      await fireEvent.press(screen.getByText("Edit"))
      await fireEvent.changeText(screen.getByTestId("draft"), "Oat milk")
      expect(await act(async () => button.press())).toBe(true)
      expect(screen.getByTestId("note").props.children).toBe("Milk")
      expect(await act(async () => button.press())).toBe(true)
      expect(screen.getByText("Call the plumber")).toBeTruthy()
      expect(await act(async () => button.press())).toBe(false)
    }))

  // The two sides of a press as the state changes: the answer is of the state current at the press, in the call that
  // changed it, with nothing awaited between.
  test("a press in the call that opens a note is taken and applied", () =>
    withBackButton((button) => {
      button.app.dispatch(opened(0))
      expect(button.press()).toBe(true)
      expect([button.applied, button.ignored]).toEqual([[opened(0), backPressed], []])
    }))

  test("a press in the call that closes the note is refused, and sends nothing", () =>
    withBackButton((button) => {
      button.app.dispatch(opened(0))
      button.app.dispatch({ _tag: "CloseClicked" })
      expect(button.press()).toBe(false)
      expect([button.applied, button.ignored]).toEqual([[opened(0), { _tag: "CloseClicked" }], []])
    }))

  test("Host rejects what a field of the page drawn for an earlier visit sends", async () => {
    const ignored: Array<NotesMessage> = []
    await render(
      <Host
        program={notes}
        view={notesView}
        options={{ onIgnored: ({ message }) => void ignored.push(message) }}
      />
    )
    await fireEvent.press(screen.getByText("Milk"))
    await fireEvent.press(screen.getByText("Edit"))
    // The handler of the page drawn for the first visit: what a tap queued as the page closed calls on React Native.
    const older: (text: string) => void = screen.getByTestId("draft").props.onChangeText
    await fireEvent.press(screen.getByText("Cancel"))
    await fireEvent.press(screen.getByText("Close"))
    await fireEvent.press(screen.getByText("Milk"))
    await fireEvent.press(screen.getByText("Edit"))
    await act(async () => older("Oat milk"))
    expect(screen.getByTestId("draft").props.value).toBe("Milk")
    expect(ignored).toEqual([onPage({ _tag: "DraftTyped", value: "Oat milk" })])
  })
})
