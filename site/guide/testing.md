---
title: Testing
---

# Testing

## In short

Most of a program is pure, so most of its tests need no runtime: `update` and the view model are tested as plain
functions, with `applyAll` and `dispatchViolations`. A user's scenario is played without running the program with
`rehearse`, and on the running program with `drive`.
[Testing tools](./testing-tools.md) says which tool answers which question.

## An example

The counter's tests (`examples/counter/counter.test.ts`). The reader lists the messages that a view model holds, one
case of the view model at a time:

{@includeCode ../../examples/counter/counter.test.ts#reader}

Then `update` is tested with `applyAll`, a rejection with `toBe(reject)`, and the view model of any count with
`dispatchViolations`:

{@includeCode ../../examples/counter/counter.test.ts#update}

## Rules

### How a program is tested

A program is tested in four steps:

1. **Generate its states** with a property-testing library (fast-check in the examples). One arbitrary produces only
   valid states, and every case of each state machine is among them.
2. **Check, for any of them:**
   - that the view model holds what `update` accepts, and no control that does nothing (`dispatchViolations`);
   - that the view model is data;
   - what the program listens to (`program.subscriptions`).
3. **Write one test per message.** Assert the next state, the commands and the events by value. Assert a rejection as
   `reject` itself, with `toBe(reject)`. Never assert it as "the state did not change": a step that keeps the state
   would pass that test too. What a parent tells a child shows in the child's state and commands. Test `external` the
   same way: `applyAll(program.external, messages, state)`.

   Compare a value that holds a `HashMap`, a `HashSet`, a `Chunk` or a `BigDecimal` with
   `expect(Equal.equals(one, other)).toBe(true)`, as [`school`](../../examples/school/school.test.ts) does. The whole
   state of a parent with children by id is one (see [running](./running.md#rules)). `toEqual` can fail on two equal
   ones, as it does once `Equal` or `dispatchViolations` has compared one of them.
4. **Check the defects apart.** The invariants rule out some pairs of state and message (see
   [rejections and defects](./rejections-and-defects.md)). The steps above skip those pairs. Check them as defects:
   `expect(() => update(message)(state)).toThrow(InvariantDefect)`.

### The view model of any state

`program.makeViewModel(state)` makes the view model of any state, as the run does. `program.subscriptions(state)` lists
the keys of what the program listens to in that state, and `program.listen(key)` gives the subscription of a key.

**That the view model is data** is checked on two equal states built apart, which `fc.clone` draws, as
[`form`](../../examples/form/form.test.ts) does. One state object used twice hides a function in a child's
view model, because a parent keeps that view model while the child keeps its state (see
[what the library derives](./composition.md#what-the-library-derives)):

```ts
await fc.assert(fc.property(fc.clone(states, 2), ([one, other]) => {
  expect(one).not.toBe(other)
  expect(Equal.equals(counter.makeViewModel(one), counter.makeViewModel(other))).toBe(true)
}))
```

### A program that reads a value

Its functions take the value last in a test too: `stopwatch.makeViewModel(state, lock)`. Give `applyAll` and
`dispatchViolations` its `update` under a value, `(message) => stopwatch.update(message, lock)`. The other tools take
the program as [`standalone`](./running.md#rules) makes it, whose state is `{ input, state }`:

- the first one is `standalone(stopwatch).init({ input: lock }).state`;
- one of a parent is `stateOf(standalone(course), { input: saves, state: own })`. Where that parent is a child, its own
  parent's `stateOf` takes the `state` in it, as in [`school`](../../examples/school/school.test.ts).

### The number of an instance

A test makes a state of a parent, its children in it, with `stateOf`, of `@fgaudo/effect-tea/testing`, or folds messages
from `init` with `applyAll`: `stateOf(app, { about: Opt.none() }, { Clock: clock })`.

A child's commands, as its parent's `update` returns them, name the instance that asked:
`{ _tag: 'About', instance: 2, command }`. The keys of a child's subscriptions are `{ _tag: <child>, instance, key }`,
and `{ _tag: <child>, id, instance, key }` for children by id. The instances are numbered in the order the library
starts them, from 1 (see [the order of the starts](./composition.md#how-a-parent-and-its-children-start)). `stateOf`
numbers them from 1, even where a run would reach that state with others. A test that needs only the child reads the
`_tag`, as [`pages`](../../examples/pages/app.test.ts) does, and `run` and `hear` of a rehearsal select by it with no
count of the starts: `(key) => Predicate.isTagged(key, 'Clock')`.

### The reader

**The reader is the test's own**: a function from a view model to the messages that the view model holds (`messagesOf`
above).

**A message held without its value.** The reader takes the value as a parameter, `messagesOf(viewModel, offset)`, and
fills it into each message that the view model holds without it, as the view does (see
[what an element gives](./what-an-element-gives.md)).

- For what is typed, fill a text other than the one the view model shows, as that text with a letter more: the text that
  the field holds already changes nothing, which `Inert` finds. [`form`](../../examples/form/form.test.ts) and
  [`stocktake`](../../examples/stocktake/stocktake.test.ts) do this.
- Draw a value that the view model does not show, with fast-check. A test that fills one value, as the one at which the
  message always acts, also passes an `update` that rejects the other values.
- Exempt with `inert` the values at which the message means nothing.
- Fill the held messages and the `candidates` with the same values: `Missing` compares whole messages.

[`volume`](../../examples/volume/volume.test.ts) does this, for the press and the moves on its tracks.

**Children.** A parent's reader calls the readers of its children, and wraps what they return as the parent receives
it: `{ _tag: 'Clock', message }`, with the `id` for children by id, as [`pages`](../../examples/pages/app.test.ts) and
[`list`](../../examples/list/list.test.ts) do. A value that a child's reader takes is a parameter of the parent's
reader too. Where the view's dispatch names the instance of a child, the reader wraps with the number that the view
model holds, `{ _tag: 'About', instance, message }`, and the `candidates` of that child name it too. A child that is not
there has no number: its candidates name none, and `update` rejects them.

**The reader is complete only as far as the candidates go.** A reader that forgets a field of the view model still
passes `Rejected`, `Inert` and `ActsTwice`, which judge only what the reader returns. `Missing` finds the forgotten
field when `update` accepts its message in the state, the message would do something, and the test lists it among the
`candidates`.

### The view

**That the view draws what its view model holds**, each control once and through the right dispatch, is checked with
your renderer's tools. For snabbdom, `messagesSentBy`, of `@fgaudo/effect-tea/snabbdom/testing`, finds what a view sends
without a DOM, and a test compares it with what its reader returns, in the order the view draws them. Where a handler
reads what its element or its event reports, the test gives `messagesSentBy` the values that it gives its reader.
For React, a test draws `view(viewModel, dispatch)` with a `dispatch` that records, acts on each control, and compares
what was sent with what its reader returns. It finds only the controls it acts on: in a DOM, act on every button, field
and link, as [`page.test_dom.ts`](../../examples/page.test_dom.ts) does. On React Native, see
[`views.test_jest.tsx`](../../examples/react-native/views.test_jest.tsx).

**A program run under its renderer, in a DOM,** is run as the app runs it. The test file registers a DOM, as happy-dom's
`GlobalRegistrator.register()` does in a `beforeAll`. With snabbdom, which reads `window` as it loads, a file that sets
`window` to `undefined` is loaded before the test's imports: with Bun, a `preload` of `bunfig.toml`, as
[`bridges/snabbdom-preload.ts`](../../bridges/snabbdom-preload.ts) is for the package's own tests. `react-dom/client`
reads the DOM as it loads too, and Bun loads it before the body of a module imported ahead of it: the DOM is registered
by a `preload`, or before an `await import(…)` of what imports it, or a text field sends no `onChange`. Then the test:

1. starts the program with `start`, draws `app` into a `root`, and forks `run`, with its services provided;
2. acts on the page, then waits until the page shows what it expects. The bridge to snabbdom draws in a microtask after
   each new state, and React as React schedules it. A message of a subscription or the answer of a command may come
   later (see [guarantees](./guarantees.md#what-is-left-to-you)): so the test looks at the page again after each turn
   of the event loop (`setTimeout(resolve, 0)`), with a bound that only a failing test reaches;
3. at the end, stops the bridge, interrupts the run's fiber, and waits for it (see
   [how the run ends](./running.md#how-the-run-ends)).

Under `Host`, a test moves the time by a runtime: `ManagedRuntime.make(TestClock.layer())`, whose `runFork` is the
`fork` of `Host`, and which runs each `TestClock.adjust` in React's `act`, as
[`recipes`](../../examples/recipes/view.test.tsx) does.

## Advice

**Keep the candidates in a record that the compiler checks.** The examples whose messages are tagged list their
candidates one tag of `Message` at a time, in a record checked against the type with `satisfies`, as
[`timer`](../../examples/timer/timer.test.ts) does. A new message then does not compile until the test says what a user
could ask for with it, even if that is nothing. A program of a few messages that seldom change can list them in an
array, as the counter does.
