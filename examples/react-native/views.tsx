import { type Dispatch, forwardTo } from "@fgaudo/effect-tea"
import type { View } from "@fgaudo/effect-tea/react"
import * as Opt from "effect/Option"
import { Pressable, Text, TextInput, View as Box } from "react-native"
import type { Message as CounterMessage, ViewModel as CounterViewModel } from "../counter/counter.ts"
import type { Message as FormMessage, ViewModel as FormViewModel } from "../form/form.ts"
import type * as Note from "./note.ts"
import type { Message as NotesMessage, ViewModel as NotesViewModel } from "./notes.ts"

// The view of `counter/view-react.tsx`, in React Native: the same view model, the same messages.
export const counterView: View<CounterViewModel, CounterMessage> = (viewModel, dispatch) => (
  <Box>
    {viewModel._tag === "Counting"
      ? (
        <Pressable role="button" onPress={() => dispatch(viewModel.decrement)}>
          <Text>−</Text>
        </Pressable>
      )
      : (
        <Pressable role="button" disabled>
          <Text>−</Text>
        </Pressable>
      )}
    <Text testID="count">{viewModel.count}</Text>
    <Pressable role="button" onPress={() => dispatch(viewModel.increment)}>
      <Text>+</Text>
    </Pressable>
  </Box>
)

// The view of `form/view-react.tsx`, in React Native: the same view model, the same messages.
export const formView: View<FormViewModel, FormMessage> = (viewModel, dispatch) => {
  const { editor } = viewModel
  return (
    <Box>
      {
        /* A controlled `TextInput`, as React Native's documentation draws one: not editable while saving, with no
          handler, since the view model holds nothing to type there. */
      }
      {editor._tag === "Saving"
        ? <TextInput testID="name" value={viewModel.name} editable={false} placeholder="A name" />
        : (
          <TextInput
            testID="name"
            value={viewModel.name}
            onChangeText={(value) => dispatch({ ...editor.typed, value })}
            placeholder="A name"
          />
        )}
      {editor._tag === "Named"
        ? (
          <Pressable role="button" onPress={() => dispatch(editor.save)}>
            <Text>Save</Text>
          </Pressable>
        )
        : (
          <Pressable role="button" disabled>
            <Text>{editor._tag === "Saving" ? "Saving…" : "Save"}</Text>
          </Pressable>
        )}
      {Opt.match(viewModel.failed, {
        onNone: () => null,
        onSome: (name) => <Text testID="error">Could not save “{name}”: try again.</Text>
      })}
      {viewModel.saved.map((name, index) => (
        // Names may repeat, and the list only grows at its end: a row's place is its identity.
        <Text key={index} testID="saved">{name}</Text>
      ))}
    </Box>
  )
}

const noteView = (viewModel: Note.ViewModel, dispatch: Dispatch<Note.Message>) =>
  viewModel._tag === "Reading"
    ? (
      <Box>
        <Text testID="note">{viewModel.text}</Text>
        <Pressable role="button" onPress={() => dispatch(viewModel.edit)}>
          <Text>Edit</Text>
        </Pressable>
      </Box>
    )
    : (
      <Box>
        <TextInput
          testID="draft"
          value={viewModel.draft}
          onChangeText={(value) => dispatch({ ...viewModel.typed, value })}
        />
        <Pressable role="button" onPress={() => dispatch(viewModel.save)}>
          <Text>Save</Text>
        </Pressable>
        <Pressable role="button" onPress={() => dispatch(viewModel.cancel)}>
          <Text>Cancel</Text>
        </Pressable>
      </Box>
    )

// The list, or the page of the note open. A tap may run a handler of a page drawn for an earlier visit, as the screen
// animates: the page's dispatch names its instance, so that such a message is rejected, and its key is the number, so
// that a new visit is drawn as other elements, which keep no handler of the old one.
export const notesView: View<NotesViewModel, NotesMessage> = (viewModel, dispatch) =>
  viewModel._tag === "List"
    ? (
      <Box>
        {viewModel.notes.map(({ open, text }, index) => (
          // The list's rows are its places, and their texts may repeat: a row's place is its identity.
          <Pressable key={index} role="button" onPress={() => dispatch(open)}>
            <Text>{text}</Text>
          </Pressable>
        ))}
      </Box>
    )
    : (
      <Box key={viewModel.instance}>
        {Opt.match(viewModel.close, {
          onNone: () => null,
          onSome: (close) => (
            <Pressable role="button" onPress={() => dispatch(close)}>
              <Text>Close</Text>
            </Pressable>
          )
        })}
        {noteView(viewModel.viewModel, forwardTo(dispatch, { _tag: "Note", instance: viewModel.instance }))}
      </Box>
    )
