---
title: Composition
---

# Composition

## In short

This page shows how to make a program out of other programs. A part of a program that is a program of its own
becomes a child (see [splitting a program](./structuring-a-program.md#splitting-a-program)).

- A child is any program.
- A parent declares its children with `child`, `childWhen` and `childById`, in the call of `withChildren`, before
  `make`. For each child, the parent says, from its own state, when the child is there, what it starts from and what it
  reads.
- The library keeps the children. It starts a child when the parent's state lists it, and drops the child when the
  state no longer lists it. The parent's functions are given the parent's own state alone.
- The library does the routing: the parent's messages, commands and subscriptions include each child's.
- A parent and its children talk only through [events, external messages, outputs](./events-and-external-messages.md)
  and [inputs](#what-a-child-reads).

## An example

This app has two pages, a clock and an about page ([`pages`](../../examples/pages/app.ts)):

```ts
type Own = Readonly<{ about: Opt.Option<About.Flags> }>

export const app = program<{ state: Own }>().withChildren({
  // Always there. Hidden under About, the Clock keeps its state but stops ticking.
  Clock: child(Clock.clock, { listening: (state) => Opt.isNone(state.about) }),
  // There while the state gives its flags, and started from them.
  About: childWhen(About.about, { flags: (state) => state.about, key: (state) => state.about })
}).make({
  init: { state: { about: Opt.none() } },
  onEvent: {
    // Opening About again while it is open changes nothing, so a second click from the same view does no harm.
    Clock: (event) => (state) =>
      Opt.isSome(state.about) ? { state } : { state: { about: Opt.some({ openedAt: event.at }) } },
    About: () => () => ({ state: { about: Opt.none() } })
  },
  // Only the page on top is drawn.
  makeViewModel: (_, children) => ({
    page: Opt.match(children.About(), {
      onNone: () => ({ _tag: "Clock" as const, viewModel: children.Clock() }),
      onSome: (viewModel) => ({ _tag: "About" as const, viewModel })
    })
  })
})
```

The parent's own state says only whether About is open, and with what. The clock's state, and the about page's, are
kept by the library.

## Rules

What the compiler refuses of a parent, and each defect of one, is in the doc comments of the API: of `program` and
of what it returns, of `child`, `childWhen` and `childById`, of `forwardTo` and of `CompositionDefect`.

### When a child is there

A parent declares each child by name, in `withChildren`, with functions of the parent's own state.

- **`child(program)` is always there.**
- **`childWhen(program, { there })`** is there where `there` holds. Its view model is an `Option`.
- **A program that has flags starts from them**, and its declaration gives them in `flags`.
  `child(program, { flags, key })` is always there, and `childWhen(program, { flags, key })` is there where `flags` gives
  `Some` of them. Other flags, later, leave the child as it is: what changes while it is there, it
  [reads](#what-a-child-reads).
- **`key` says who the child is**, as the route of a page. A child without flags may have one too.
- **A child that the state no longer lists is dropped.** Its state is gone, its subscriptions stop, and a message for
  it is rejected. A child that a later state lists again starts again, from its `init`.
- **Another value of `key` is another child**, which starts again. Keys are compared with `Equal`, by value: a function
  made anew there starts the child again at each step that makes the parent's own state anew, with no error (see
  [what is left to you](./guarantees.md#what-is-left-to-you)).
- **`listening`** says in which states the child's subscriptions run. Without it, they run whenever the child is there.

### What a child reads

- **A child reads one value of its parent's state, its `input`**, such as the lock of its list. It names the type of the
  value with its other types, as `input: Lock`, and its `update`, `external`, `output`, `makeViewModel` and
  `subscriptions` take the value last: `update: (message, lock) => (state) => …`.
- **The declaration gives it**: `childById(stopwatch, { ids: (state) => state.ids, input: (state) => state.lock })`. It
  is one value for all the children declared together. What is of one child alone, the child finds in it by its own id,
  which its flags give it, as each piece of work finds its save in [`school`](../../examples/school/submission.ts).
- **The child reads the value as it is now** (see [guarantees](./guarantees.md#what-you-can-rely-on)). So it keeps no
  copy, and no message says that the value changed (see
  [a child that must act on a change](./events-and-external-messages.md#a-child-that-must-act-on-a-change)).
- **A parent may read a value too.** Its own functions of a state take it last, after `children`, and each option of its
  declarations after its state: `input: (_, lock) => lock` hands it down. Another value starts and drops its children as
  a step does. Its `init` is a function, `() => ({ state })`, even with no flags.
- **Where there is no parent**, as in a test, [`standalone`](./running.md#rules) gives the program its value.

### How a parent and its children start

- **A parent's `init` is a step of its own state**: `init: { state, commands }`. The library starts each child that
  this state lists, from the child's `init`, with the child's first commands. So the program that `make` gives starts
  from the parent's whole state, with the children's first commands among its own.
- **A step that lists a child anew starts it** in the same way, once the step is taken.
- **The order of the starts.** The children that one state lists anew start in the order of their names in
  `withChildren`, then in the order in which `ids`, or `flags`, lists their ids. Each start takes the next number,
  from 1 (see [the number of an instance](./testing.md#the-number-of-an-instance)).

### The parent's own pieces

- **`makeViewModel: (state, children) => …`** makes the parent's view model from its own state and its children's view
  models. `children.Clock()` is the view model of a child that is always there, `children.About()` an `Option` of the
  view model of a child that may not be there, and `children.Row(id)` the view model of a child by id.
- **`update: (message, children) => (state) => …`** takes the parent's own messages, and its own state. Here
  `children` holds no view model: it holds what each child declares as its `output`, as it does in `external`,
  `onEvent`, `output` and `subscriptions` (see [outputs](./events-and-external-messages.md#outputs)). A step of the
  parent lists in `tell` what it tells its children (see
  [external messages](./events-and-external-messages.md#external-messages)).

### What the library derives

- **The parent's state** is its own state and the children that the library keeps. `StateOf<typeof app>` names it, and
  a test makes one (see [testing](./testing.md#the-number-of-an-instance)).
- **Each start of a child is an instance**, with a number of its own. A child started again is another instance.
- **The parent's messages** are its own, plus `{ _tag: <child>, message }` for each child, and
  `{ _tag: <child>, id, message }` for children by id. `MessageOf<typeof app>` names them. The program that `make`
  gives has the `update` of any program, `(message) => (state) => …`, over all of them and the whole state.
- **A child's commands, and the keys of its subscriptions, are wrapped as its messages are**, with `command` or `key`
  in place of `message`, and with the instance that asked: `{ _tag: <child>, instance, command }`. The answer of a
  command names that instance too. So an answer reaches the instance that asked for it, or is rejected, and a child
  started again starts its subscriptions again (see [guarantees](./guarantees.md#what-you-can-rely-on)). A message of
  the child's view names an instance only where its dispatch is given one (see
  [children's views](#childrens-views)): otherwise it reaches the instance that is there.
- **A child's view model is kept.** `children.Clock()` is the very same object while the child keeps the very same state
  and reads an equal value. So a renderer can skip redrawing it (see `memo` in
  [`pages`](../../examples/pages/view.tsx)).

### Children's views

- **A child's view gets a dispatch of its own**: `forwardTo(dispatch, 'Clock')`, which wraps each message of the
  child as the parent receives it. A grandchild's dispatch is made from its parent's:
  `forwardTo(forwardTo(dispatch, 'Home'), 'Products')`.
- **That dispatch is the same function in every draw**, for the same dispatch, name, id and instance. So a view
  [memoized](./glossary.md#what-the-user-sees) on its view model and its dispatch is drawn again only when its view
  model changes. A lambda that wraps the message, `(message) => dispatch({ _tag: 'Clock', message })`, sends the same
  messages, but is a new function in every draw: a view memoized on it is drawn every time.

```tsx
// Both made with `memo`; snabbdom has `thunk`.
const view: View<ViewModel, Message> = (viewModel, dispatch) =>
  viewModel.page._tag === "Clock"
    ? <ClockPage viewModel={viewModel.page.viewModel} dispatch={forwardTo(dispatch, "Clock")} />
    : <AboutPage viewModel={viewModel.page.viewModel} dispatch={forwardTo(dispatch, "About")} />
```

- **A dispatch may name the instance of its child.** In `makeViewModel`, `children.About.instance()` is the number of
  the child's instance, read as its view model is: an `Option` for a child that may not be there, and
  `children.Row.instance(id)` for a row. Given in place of the name, as
  `forwardTo(dispatch, { _tag: 'About', instance })`, with the `id` for children by id, it makes each message name
  that instance. Once the child has started again, such a message is rejected. When to give it is in
  [advice](#advice).

### Children by id

For children by id, such as the rows of a list, use `childById` in place of `child` (see
[`list`](../../examples/list/list.ts)).

- **`ids` lists the ids of the children that are there**: `childById(Stopwatch.stopwatch, { ids: (state) => state.ids })`.
  For a program with flags, `flags` lists each id with its flags:
  `{ flags: (state) => state.rows.map((row) => [row.id, row.flags] as const) }`.
- **`listening` lists the ids of the rows that listen**: `(state) => state.running`.
- **A row is read by its id.** `children.Row(id)` is its view model, `children.Row.output(id)` its output, and
  `forwardTo(dispatch, 'Row', id)` its dispatch.
- **Ids are compared by value**, with `Equal`. An id can be a string, a number, a tuple or a struct of them. It names
  its row, never its place in the list: a row dropped gives its state to the next.
- **Ids that come back.** A row removed in one step, and listed again at the same id in a later step, is another
  instance, and the old row's answers are rejected. A click on a view drawn for the old row reaches the new one, unless
  the ids are never reused, or the view's dispatch names its instance (see [children's views](#childrens-views)).

## Advice

**Where the screen may show an older draw, give a child's view the number of its instance, in its dispatch and as its
key.** A handler may then run on a view older than the state (see
[what both bridges do](./bridges.md#what-both-do)), and its message would reach a child that has started
again since. A dispatch that names the instance has that message rejected. But a renderer gives an element that it
keeps the handlers of its latest draw, so a click on what the screen still shows may run a handler of the new
instance. A key that is the number, `key` in snabbdom and in React, draws the new instance as other elements, and the
old ones keep the old handlers. Neither is needed where each state is drawn before the next event, as with the
package's bridges in a browser. [`react-native`](../../examples/react-native/views.tsx) gives both to a page started at
each visit.

**Read a child declared with `childWhen` as one `Option`.** Its view model, its instance and its output are `Option`s of
one fact: `Opt.all` makes them one, as [`notes.ts`](../../examples/react-native/notes.ts) does in `makeViewModel`, and a
piece that reads one of them alone needs none. Where a case of the parent's state holds more than that the child is
there, as the index of the note open, the case and the child go together: a parent's children are those its state
lists (see [guarantees](./guarantees.md#what-you-can-rely-on)), so a `None` of one where the other is there is a
`defect`, as in the `onEvent` of `notes.ts`.

## A function over any program

You may want a function that takes any program and makes a parent of it, such as a dialog around any content. Try the
dialog first as a child beside the content: the parent of both is then a program like any other.

Where the function is what you want, write it as an overload: the doc comments of `child`, `childById` and
`withChildren` say what does not compile for a type parameter. What a child needs from its parent, an
`onEvent`, flags or a `runCommand`, depends on the child's types, and the compiler cannot decide it there. So the
function's signature names the types, and its body makes the parent from a program whose types are all `unknown`. The
compiler checks the body. It does not check that the signature says what the body makes.

```ts
type Visibility = Readonly<{ _tag: "Opened" }> | Readonly<{ _tag: "Closed" }>
type Dialog<S> = Kept<Readonly<{ open: boolean }>, { readonly Content: Opt.Option<Instance<S>> }>
type DialogViewModel<M> = Readonly<{ open: boolean; button: Visibility; content: M }>
type InDialog<Msg> = Visibility | Readonly<{ _tag: "Content"; message: Msg; instance?: number }>

export function inDialog<S, M, Msg>(
  content: Program<{ state: S; viewModel: M; message: Msg }>
): Program<{ state: Dialog<S>; viewModel: DialogViewModel<M>; message: InDialog<Msg> }>
export function inDialog(content: Program<{ state: unknown; viewModel: unknown; message: unknown }>) {
  const dialog = program<{ state: Readonly<{ open: boolean }>; message: Visibility }>()
  return dialog.withChildren({ Content: child(content) }).make({
    init: { state: { open: false } },
    update: (message) => () => ({ state: { open: message._tag === "Opened" } }),
    makeViewModel: (state, children) => ({
      open: state.open,
      button: state.open ? { _tag: "Closed" as const } : { _tag: "Opened" as const },
      content: children.Content()
    })
  })
}
```
