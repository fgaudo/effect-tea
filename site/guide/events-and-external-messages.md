---
title: Events and external messages
---

# Events and external messages

## In short

This page shows how a parent and its children talk to each other. What happens is an event, from a child to its parent,
or an external message, from a parent to a child. What holds is read: a parent reads what a child declares as its
output, and a child reads a value of its parent, its [`input`](./composition.md#what-a-child-reads). The page
[composition](./composition.md) shows how a parent declares its children.

- A child raises an event to ask its parent for something. The parent handles the event in `onEvent`.
- A parent tells a child an external message, in the `tell` of a step. The child answers it in its `external`, apart
  from `update`, in every state.
- A child may declare an `output`, a value of its state. Its parent reads it, and reads nothing else of the child.
- To make two steps one, combine them with `andThen`.

## An example

A back button closes the open menu of the page. When no menu is open, the page asks its parent to leave it. The parent
tells the page `BackPressed`, an external message, and leaves the page when it raises its event:

```ts
// In the page: back always means something.
external: (_: BackPressed) => (state) =>
  state.menu._tag === 'Open'
    ? { state: { ...state, menu: { _tag: 'Closed' } } }
    : { state, events: [{ _tag: 'LeaveRequested' }] },

// In its parent: tell the open page, and do what it asks for, in the same step.
update: (_: BackPressed) => (state) =>
  isPageOpen(state) ? { state, tell: [{ _tag: 'Page', message: { _tag: 'BackPressed' } }] } : reject,
onEvent: { Page: () => (state) => ({ state: leavePage(state) }) },
```

## Rules

A parent and its children talk only through events, external messages, outputs and
[inputs](./composition.md#what-a-child-reads), and the parent's `makeViewModel` is given its children's view models.

### Events

- **A child raises an event** to ask its parent for something, such as leaving the page in the example above. It lists
  the event in the `events` of its step.
- **The parent handles an event in `onEvent`**, which has one handler for each child that has events, so that no event
  goes unhandled. A handler is `(event, children) => (state) => step`, and `(id, event, children) => (state) => step`
  for children by id.
  - Its step is a step of the parent's own: it may change the parent's state, run commands, raise events and tell
    children. For a handler that does not apply, see
    [an event keeps the timing of its cause](./rejections-and-defects.md#an-event-keeps-the-timing-of-its-cause).
  - The events of a step are handled in order, each to its end.
- **An event to pass on.** A parent that has nothing to say about an event raises it as its own, for its own parent to
  handle: `onEvent: { Products: (event) => (state) => ({ state, events: [event] }) }`. Its `Event` must include the
  child's event, or this does not compile.

### External messages

- **A child answers its external messages in every state**, with its state or with an event. Its type names them, as
  `external`, and its function `external`, apart from `update`, takes the message, then the state, and returns the
  next step.
  - An external message reaches only `external`. What the child's view, its commands and its subscriptions send are
    its messages, and they reach `update`. In [`list`](../../examples/list/stopwatch.ts), only the list halts a
    stopwatch.
  - A message that both the child's view and its parent send is named in both, `message` and `external`. Its `update`
    and its `external` can then call one function.
- **A parent sends an external message** to a child by listing it in the `tell` of a step: of its own `update`,
  `external` or `onEvent`. An item is `{ _tag: <child>, message }`, and `{ _tag: <child>, id, message }` for children
  by id.
  - **What a step tells arrives after the step.** Each item is given to the child once the step's state is taken, and
    the children that this state lists are there. So a step that lists a child anew can tell it in the same step: the
    child is started first.
  - The children are told in order, each to its end: the events of one are handled before the next one is told.
- **A parent passes an external message on** to a child in its own `external`:
  `external: (message) => (state) => ({ state, tell: [{ _tag: 'Page', message }] })`.

### Outputs

- **A child may declare an `output`**: a value of its state that its parent reads. It names the output's type with its
  other types, `program<{ state: State; output: Output }>()`, and gives `output: (state) => Output` to `make`. An
  event says that something happened. An output says what holds in a state, such as whether a stopwatch runs.
- **A parent reads it as `children.Row.output(id)`**, as it reads a view model: a value for a child that is always there
  and for a listed id, and an `Option` for a child alone that may not be there. It reads it in its `update`, `external`,
  `onEvent`, `makeViewModel`, own `output` and own `subscriptions`.
  - In `update` and `external`, the outputs are of the children as they were before the step.
  - In a handler of `onEvent`, the outputs are of the children as the child's step that raised the event left them,
    and as the handlers of that step's earlier events, with what they told, left them.

### Combining steps

A program combines two steps as one with `andThen`, such as a parent's own step and one that tells a child:
`andThen(leave(state), (state) => ({ state, tell: [{ _tag: 'Home', message: ProductGone({ at }) }] }))`. The result
has the second step's state, and the commands, the events and what is told of both steps, in order.

**Do not take a step's `.state` by hand to make the next step**: you drop that step's commands, its events and what it
tells.

```ts
// Don't: taking .state by hand drops the commands and the events of clear(state)
update: (_: Cleared) => (state) => ({ state: clear(state).state, tell: [{ _tag: 'Watch', message: Halted() }] }),

// Do: combine the two steps with andThen
update: (_: Cleared) => (state) =>
  andThen(clear(state), (state) => ({ state, tell: [{ _tag: 'Watch', message: Halted() }] })),
```

To tell many children, list one item for each in one `tell`, as a message to every child by id:
`{ state, tell: Arr.map(state.ids, (id) => ({ _tag: 'Row', id, message: Cleared() })) }`.

## Advice

- **Read a condition of a child, do not copy it.** A parent that keeps a copy of what a child's state says must change
  the copy at each change of the child: it is derived data in a state (see
  [state and messages](./structuring-a-program.md#state-and-messages)). [`list`](../../examples/list/halting.ts) offers
  "Stop all" only while a stopwatch runs, and tells only those that run:

  ```ts
  const running = runningOf(state, children)
  return Arr.isReadonlyArrayEmpty(running)
    ? reject
    : { state, tell: Arr.map(running, (id) => ({ _tag: "Stopwatch", id, message: { _tag: "Halted" } })) }
  ```

  It does not hold for a value fixed at a moment, such as what the child said when the user confirmed: that is a fact
  of the parent's own.

### A child that must wait for its parent

Sometimes an operation of the parent, such as a payment, must stop the parent's children from acting.

First, ask whether they are children at all. A part whose controls the parent would lock from the parent's own state
is most often not a child, but the parent's own state and messages (see
[splitting a program](./structuring-a-program.md#splitting-a-program)). A part that has commands or subscriptions of
its own may still be a child.

If the parts are children, the operation is a fact of the parent's state, which each child reads as its
[`input`](./composition.md#what-a-child-reads). [`list`](../../examples/list/list.ts) locks its stopwatches while the
list is locked:

```ts
Stopwatch: childById(Stopwatch.stopwatch, {
  ids: (state: Own) => state.ids,
  input: (state: Own) => state.lock
})
```

- While the fact holds, the child's `update` rejects what the child's view sends, and takes what its commands and
  subscriptions send: a locked stopwatch ticks.
- While the fact holds, the child's view model shows no controls.

### A child that must act on a change

A change of the `input` runs nothing in the child. Most often nothing has to: what the child shows and accepts
follows from the value and its state. Where the child must change its state, or ask for something:

- Where its parent is a program, the step that changes the value tells the child too, in its `tell`. The child's
  `external` is given the new value.
- Under `Host`, a component of its view sends a message as it draws the new value, before the browser paints (see
  [recipes](./recipes.md#a-part-that-acts-as-its-input-changes)).
- Where the view may draw the new value first, or many steps of a parent may change it, the child lists a key while the
  value asks for it. The subscription of the key sends a message, which comes later.
