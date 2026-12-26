---
title: Coming from Elm or React
---

# Coming from Elm or React

## In short

If you know Elm or React, you know many of the ideas here already. This page maps what you know to the words of this
library. It is a summary, and promises nothing of its own: each line links the page that rules.

## From Elm

The loop is the one you know, and most names carry over. Elm's `Model` is the **state** here. The **view model** is
something that Elm does not have: what the view reads, made from the state.

| In Elm                                                        | Here                                                                                                                                                                     | See                                                               |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `Model`                                                       | The state                                                                                                                                                                | [anatomy of a program](./anatomy-of-a-program.md)                 |
| `Msg`                                                         | A message                                                                                                                                                                | [update](./update.md)                                             |
| `update : Msg -> Model -> ( Model, Cmd Msg )`                 | `update(message)(state)` returns a step, `{ state, commands?, events? }`, or `reject`                                                                                    | [update](./update.md)                                             |
| `Cmd Msg`, which a test cannot look into                      | A command: a value of your own type, which `runCommand` turns into an Effect, and a test compares by value                                                               | [commands](./commands.md)                                         |
| A `Task`, a port                                              | An Effect in `runCommand`, with the services provided around `run`                                                                                                       | [commands](./commands.md)                                         |
| `subscriptions : Model -> Sub Msg`                            | `subscriptions(state)` lists their keys, and `listen(key)` makes each: a new key starts one, a missing key stops it. An event that must not come late is heard elsewhere | [subscriptions](./subscriptions.md#advice)                        |
| `view : Model -> Html Msg`                                    | Two steps: `makeViewModel(state)` makes a view model that holds the messages, and a view draws it with your renderer                                                     | [view model](./view-model.md), [view](./view.md)                  |
| `init : flags -> ( Model, Cmd Msg )`                          | `init`: a step, or a function of the flags                                                                                                                               | [anatomy of a program](./anatomy-of-a-program.md)                 |
| `Html.map`, `Cmd.map` and `Sub.map`, by hand                  | `program`: a parent says which children are there, and the library keeps them and does the routing                                                                       | [composition](./composition.md)                                   |
| A child's `update` that returns a value for its parent        | An event the child raises, which the parent handles in `onEvent`                                                                                                         | [events and external messages](./events-and-external-messages.md) |
| A value that a parent passes to a child's `update` and `view` | The child's `input`, which its declaration gives                                                                                                                         | [what a child reads](./composition.md#what-a-child-reads)         |
| `onInput`, a message for each keystroke                       | A message for each keystroke too: the view model holds it without the text, and the view fills it                                                                        | [what an element gives](./what-an-element-gives.md)               |

What is new:

- **`reject`.** In Elm, an `update` usually returns the model unchanged for a message that does not apply. Here
  `update` returns `reject`. So a test can tell a rejection from a step that keeps the state (see
  [rejections and defects](./rejections-and-defects.md)).
- **`defect`.** A message that cannot arrive is a bug. `update` throws `defect(reason)` on it, and the run dies. A
  branch that returns the state unchanged would hide the bug (see
  [rejections and defects](./rejections-and-defects.md)).
- **The view model, between the state and the view.** The view model holds each control's message as data. So a test
  checks the controls against `update` without drawing anything (see [testing](./testing.md)).
- **A message that an element fills.** As in Elm, what the user types is a message, and `update` stores the text. The
  view model holds the message without the value, and the view copies the value from the element into it. A fact that
  comes with a value, as the end of a scroll with its offset, is another case of it (see
  [what an element gives](./what-an-element-gives.md)).

What you lose: Elm's compiler keeps `update` pure, and TypeScript's compiler does not. Two things are left to you:
keeping `update`, `makeViewModel` and `subscriptions` pure, and never mutating a value given to the library (see
[guarantees](./guarantees.md#what-is-left-to-you)).

## From React

You keep React to draw, and JSX to write views. What changes is where the state and the effects live. They live in one
program, outside the components.

| In React                                       | Here                                                                                                                                                           | See                                                                                                |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `useState`, `useReducer`, a store              | The program's state. A component keeps only what the program does not decide by                                                                                | [view](./view.md)                                                                                  |
| A reducer and its actions                      | `update` and its messages. `update` also returns commands, and may `reject`                                                                                    | [update](./update.md)                                                                              |
| `useEffect` that saves                         | A command `update` returns, run by `runCommand`                                                                                                                | [commands](./commands.md)                                                                          |
| `useEffect` that fetches                       | A subscription, whose key the state lists while it waits for the answer                                                                                        | [subscriptions](./subscriptions.md)                                                                |
| `useEffect` that listens, with a cleanup       | A subscription under a key: started when the state lists the key, stopped when it does not. An event that must not come late is heard elsewhere                | [subscriptions](./subscriptions.md#advice)                                                         |
| A component                                    | A view: a function of its view model, which `Host`, of the [package's bridge to React](../../bridges/react.ts), calls as React renders                         | [view](./view.md)                                                                                  |
| A handler that decides what to do              | A handler that sends a message the view model holds: `onClick={() => dispatch(viewModel.save)}`                                                                | [view model](./view-model.md)                                                                      |
| Props down, callbacks up                       | Flags and an `input` down, events up, and an output that a parent program reads                                                                                | [composition](./composition.md), [events and external messages](./events-and-external-messages.md) |
| A controlled `<input>`, `value` and `onChange` | A controlled `<input>` too: `value` is the view model's, and `onChange` sends the message that the view model holds for it, filled with what the element holds | [what an element gives](./what-an-element-gives.md)                                                |
| A test that renders a component                | A test of `update` and of the view model, without a DOM                                                                                                        | [testing](./testing.md)                                                                            |

Some things stay with the platform. A hover, a scroll, an animation or the focus that the platform keeps by itself is
not a state of the program (see [structuring a program](./structuring-a-program.md#view-model-and-view)). An animation
that the program decides by is state, and moves by equal steps (see the same section).

With the package's bridge to React, React hosts the program: `<Host program={counter} view={view} />` runs it while
`Host` is mounted. The components of the view and of the application may keep state and effects of their own, beside
the program (see [view](./view.md#rules)). The component that draws `Host` is the program's parent, as of any
component: its props and its state go down by `input`, and the program's events come up by `onEvent`. What holds in the
program comes up [from its view model](./recipes.md#a-page-that-must-know-what-a-part-holds). A new `key` starts the
program again, as it mounts a component anew, and other `flags` start nothing, as another argument of `useState` does.
[A part of an application in React](./bridges.md#a-part-of-an-application-in-react) shows `input`, `onEvent` and the
`key`. The run lives as long as `Host`'s effect (see [with React](./bridges.md#with-react)).
What the bridge leaves out is in [what is left out](./bridges.md#what-is-left-out). The bridge is the entry
`@fgaudo/effect-tea/react` ([`bridges/react.ts`](../../bridges/react.ts)), with `react` installed beside the package,
and draws with React DOM and with React Native. The [examples](../../examples) are drawn with it.
