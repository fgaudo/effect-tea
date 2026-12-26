---
title: A first program
---

# A first program

Start small. You will build a control that sets how many minutes a timer lasts: "+" adds a minute, and "−" takes one
away, never below one. In this step, you will meet the pieces of every program: the state, `update`, `reject`, the
view model, a view and `Host`.

The rule "never below one" is the interesting part. By the end of this page, that rule holds in one place only.

The code is
[`examples/timer/duration.ts`](../../examples/timer/duration.ts).

## State and messages

The **state** is everything the program knows. A **message** is something that happened to it. Here the program knows
a number of minutes. Two things can happen, a click on either button:

{@includeCode ../../examples/timer/duration.ts#state}

A state may be any value, a number too (see the [glossary](../guide/glossary.md)). This one is an object, `{ minutes }`.

## Update

`update` is where the rules live. It takes a message, then the state, and returns the next state, as `{ state }`. When
a message does not apply in the state, `update` returns `reject` instead. Here that is "−" at one minute:

{@includeCode ../../examples/timer/duration.ts#update}

`update` is pure: it never runs an effect, and never changes the state it is given. So you can call it in a test like
any other function.

What about `reject`? The running program ignores a rejected message and keeps the state as it was. A click can always
come late, from a screen drawn a moment before. Here such a click is harmless (see
[rejections and defects](../guide/rejections-and-defects.md)).

## View model and program

The view does not read the state. It draws a **view model**, which `makeViewModel` makes from the state: what to show,
and the message each control sends. At one minute the view model has no `less`, so the view cannot offer what `update`
rejects.

If you come from Elm: its `Model` is the state here. The view model is something that Elm does not have. It sits between
the state and the view.

{@includeCode ../../examples/timer/duration.ts#program}

`program` makes the program. You name its types first, `program<{ state; viewModel; message }>()`, and `make` checks
each piece against them. The result is a plain object, a `Program<{ state; viewModel; message }>`. `init` is the step
that the program starts with: its first state, and the commands it starts, none here (see
[anatomy of a program](../guide/anatomy-of-a-program.md)).

## View

A view is `(viewModel, dispatch) => node`. It draws the view model, and sends the messages the view model holds through
`dispatch`. It decides nothing on its own: whether "−" can be clicked is already in the view model.

{@includeCode ../../examples/timer/view.tsx#duration}

## Running it

The program and its view are drawn by `Host`, a component of the package's bridge to React:
`<Host program={duration} view={durationView} />`, which React DOM renders in the page. `Host` starts the program,
runs its effects while it is mounted, and draws the view model of the current state with the view. It is a component
like any other, so an application in React may draw it anywhere. A click calls `dispatch`, and when it returns, `update`
has seen the click.

This program has no effects yet. [Step 4](./4-what-the-user-types.md) gives `Host` what the effects of the finished
application need. A program can be started with no component too, by `start` (see [running](../guide/running.md)).

## What you have

One rule, "never below one minute", written once in `canTakeAMinute`, which `update` and `makeViewModel` both call. The
view only draws. In the [finished application](https://fgaudo.github.io/effect-tea/examples/timer/), the "−" and "+"
of a new timer follow the same rule, which the timer of step 2 writes in its own `canTakeAMinute`: at one minute "−"
is disabled, since the view model has no `less`.

Next, [the timer itself](./2-commands-and-subscriptions.md).
