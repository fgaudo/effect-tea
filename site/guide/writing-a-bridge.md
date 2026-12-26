---
title: Writing a bridge
---

# Writing a bridge

## In short

The package has bridges to snabbdom and React: see [bridges](./bridges.md). This page is for whoever writes one to
another renderer. A bridge does three things:

- it draws the view model of the current state, at first and after each new state;
- it lets the handlers of the view send messages, with `dispatch`;
- it draws each controlled element, such as a text field, with the value its view model holds.

## An example

A small bridge to snabbdom ([`examples/bridge.ts`](../../examples/bridge.ts)), to read before you write yours. You
need not know snabbdom. `patch(tree, next)` changes the page from the tree drawn before into the next one, and calls
the hooks `create`, `update` and `destroy` for each element.

{@includeCode ../../examples/bridge.ts#bridge}

A bridge is plain code over the `App` that `start` gives, `{ viewModel, subscribe, dispatch, die }` (see
[running](./running.md#rules)), and returns what stops it. Only two places are the renderer's own:

- **Where it draws**: the line of `patch`.
- **How the bridge reaches each controlled element after a draw**: `drawn`, and the loop that gives each its value back.
  Most renderers set a value only where the view changed it, so an element whose message was rejected would keep what
  was typed. A renderer that keeps a controlled element by itself, as React does, needs none of this.

The rest is the same whatever the renderer:

- **A draw comes in a microtask after each notice.** The HTML Standard runs the microtasks after each task, and
  after each listener that the browser calls: so what one of them sends is drawn once, before the next event.
- **The view's `dispatch` applies the message, then asks for a draw**, whether the message made a new state or not:
  after a message rejected too, the element must be given its value back.
- **What a draw throws goes to `die`**, since nothing of the run calls a microtask.
- **Once the bridge is stopped, a draw asked for before is not made**: another program may draw into the root by then.

A renderer that reads a store needs less: the bridge to React reads the view model with
`useSyncExternalStore(app.subscribe, app.viewModel)`, and sets a state in a layout effect, so that React subscribes
before the browser paints.

### What the example does not do

The example breaks four of the [rules](#what-a-bridge-does):

- **A draw in the middle of an event may change that event.** A click that opens a panel may reach the handler that the
  draw of the panel adds, and close it.
- **A draw takes back what the user has changed and the browser has yet to report.** A checkbox in a row that hears its
  click cannot be checked.
- **No draw follows the `input` of an element with no handler.** A checkbox that the state locks keeps the user's click
  on the screen until the next draw.
- **An element that moves among its siblings may lose its focus.**

And snabbdom may leave the element of a `thunk` with the handler of an older draw. The example keeps the other rules,
and so does a bridge written from it. What a program drawn with it meets by these faults, or by what no rule names, is
unspecified, and no bug of the library. Keep those that your programs need, as
[`bridges/snabbdom.ts`](../../bridges/snabbdom.ts), the package's bridge, does with snabbdom.

## Rules

### What a bridge does

- **It draws the view model of the current state, and says what else it draws.** What else the screen may show is in
  [view](./view.md#rules).
- **A handler calls `dispatch` itself**, with a message the view model holds, never one the view builds. Sending needs
  no services, and returns once the message is applied.
- **A controlled element is drawn with the value its view model holds**, and its handler sends the message that its view
  model holds for it, filled with what the element holds.
- **After each draw, the element shows the value of its view model.** A bridge whose renderer sets a value only where
  its own tree changed gives each controlled element its value back after a draw, where the element differs from it. But
  it leaves one that the user has changed until the browser reports that, with `input` or `change`: a checkbox reports
  after its row has heard the click. A bridge draws after the `input` of an element with no handler of either too, as
  one that the state locks: no message asks for that draw.
- **Each new state is drawn before the browser handles the next event**, as React renders a store. So is each message
  that a handler sends, whether it made a new state or not. Otherwise a handler runs on a view older than the state: a
  key is typed over a value that the program has replaced since, and its message carries the old value back. A
  renderer whose elements live in another thread cannot keep this rule, as React Native (see
  [what both do](./bridges.md#what-both-do)).
- **A draw in the middle of an event changes nothing of that event**, once an element of the view has heard it. A
  handler that the draw adds does not hear the event, and one that it replaces or takes away still does.
- **The renderer keeps an element drawn in the same place from one draw to the next**, with a key where it needs one.
  Otherwise the element is made anew, and loses its focus, its caret and its selection. An element keeps its focus where
  it moves among its siblings too. A browser takes the focus from an
  element that is moved.

## Tests to start from

The package's bridges share their tests, [`bridges/bridge.test_suite.ts`](../../bridges/bridge.test_suite.ts), which run
in a DOM ([happy-dom](https://github.com/capricorn86/happy-dom)) and in three browsers. They check the rules of
[what a bridge does](#what-a-bridge-does), but for a draw before the browser handles the next event and the four that
the example breaks, which [`bridges/browser.test.ts`](../../bridges/browser.test.ts) checks.

The example passes them, in [`bridges/example.test.ts`](../../bridges/example.test.ts). To run them on your bridge:

- copy that file, the suite and the examples that it imports, in the same folders;
- draw the views of [`bridges/snabbdom.test_views.ts`](../../bridges/snabbdom.test_views.ts) with your renderer;
- give `bridgeTests` your `drawInto`, these views, and `drawn`, which a test awaits for your bridge to have drawn.

For the other rules, write your own: the suite's `row`, `sealed` and `panel` are programs for them.
