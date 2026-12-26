---
title: Running
---

# Running

## In short

This page shows how you start a program, what your renderer reads, and what to do when the run dies.

`start(program, options?)` starts the program by plain code, and gives two things. `app` is the handle a renderer
reads: the view model of the current state, a notice of each new state, and the dispatch. `run` is the effect that runs
the program's effects. For a program with external messages it gives a third, `tell`. Whoever starts the program runs
it:

```ts
const { app, run } = start(counter)
drawInto(root, { app, view })
Effect.runPromise(run)
```

The promise never resolves. It rejects when the run dies, and a browser, Node and Bun report a rejection that nobody
handles. To end the run, interrupt it (see [how the run ends](#how-the-run-ends)).

A message is applied in the call that sends it. Its commands and its subscriptions follow, in the run. A defect
anywhere ends the run too. The run dies, and reporting the crash is the job of the app around the run. Until `run`
runs, no effect of the program runs, and no defect is reported.

## An example

The list (`examples/list/main.tsx`) starts its program in a browser, and logs the crash of its run itself, with every
defect, where a promise rejects with one. It forks the run with `Effect.runFork`, which returns a fiber to interrupt,
and reports nothing: a run forked so reports its own crash. An interruption of the fiber ends the run too, and is no
crash.

{@includeCode ../../examples/list/main.tsx#run}

`logCrash` is a function of the examples (`examples/crash.ts`), for you to copy:

{@includeCode ../../examples/crash.ts#crash}

## Rules

**A program is started, then run.** `start` makes the first state, and runs no effect. `run` starts the subscriptions
and the commands of each state, in the order of the states. It never succeeds: it runs until it is interrupted, or
until a defect ends it.

- A message sent before `run` is applied all the same. Its effects wait for `run`.
- A program that is never run is never stopped. Its state can still change, and no effect follows. It reports no
  defect: from a defect on, it applies no message, and `run` dies of the defect once it runs. Only `viewModel()` throws
  a defect of `makeViewModel` or of `init`, to whoever reads the view model. Nothing checks that a program started is
  run (see [guarantees](./guarantees.md#what-is-left-to-you)).

**Whoever starts a program is its parent.** A program that raises events is started with `onEvent`, which hears them.
One with external messages is told them with `tell`, and its `external` answers each, in every state (see
[events and external messages](./events-and-external-messages.md#external-messages)):

```ts
const { app, run, tell } = start(standalone(stopwatch), { flags: { input: Lock.Unlocked() }, onEvent: remove })
const lock = () => tell({ _tag: "InputChanged", input: Lock.Locked() })
const halt = () => tell({ _tag: "Halted" })
```

`tell` applies its message as `dispatch` does. A program that [reads a value](./composition.md#what-a-child-reads) of
its parent, as this stopwatch does, is started as `standalone` makes it: its flags hold the first value, beside its own
`flags` where it has some, and `InputChanged` tells it another. With React, the props of `Host` give the value, and
hear the events (see [with React](./bridges.md#with-react)).

**The renderer gets an `App`**, `{ viewModel, subscribe, dispatch, die }`: the view model of the current state, made
when it is read; a notice of each new state, in the call that made it; the dispatch; and `die`, which takes what a
renderer threw as it drew outside a listener. The dispatch is the very same function for the whole run, so a view
[memoized](./glossary.md#what-the-user-sees) on it is not drawn again because of it. How a renderer reads them is in
[writing a bridge](./writing-a-bridge.md).

**A program starts elsewhere from another first step**: `{ ...program, init: { state } }`, with the step's commands,
if any. A parent's state is one that this program made, as one that `onApplied` heard in a run of it (see
[what is left to you](./guarantees.md#what-is-left-to-you)). A test gives such a program to `drive` and `rehearse`
the same way.

**A state does not say which commands are under way, and a parent's is not plain data.** A program started from one
listens to the subscriptions that it lists, so what they load starts again by itself. What a command was to answer does
not: the program asks again, in its first step's commands, or waits for ever. After a crash, `onDied` gives those
commands beside the state. The work may be done already, so asking twice must do no harm. The whole state of a parent is
the library's value: do not start from what JSON gives back of it. What goes to disk is a value of the program's own,
which its view model holds, given back as flags. A parent makes it from its children's outputs, and gives each child its
part as flags.

```ts
type Saved = Readonly<{ name: string; isSaving: boolean }>

const init = (saved: Saved) => ({
  state: saved,
  // The answer to the last run's command never comes here, so the save is asked again
  commands: saved.isSaving ? [Command.Save({ name: saved.name })] : []
})

const { app, run } = start(draft, { flags: saved })
```

**The step of `onDied` says what held in the run that died.** Its state may speak of what ended with that run: a seat
that a layer of the run held, the filter that a command told a connection, a finger held down. Make that anew in the
step, before you start the program from it: drop the seat, or tell the filter again with a command. The state of a child
is the library's to write. So where a child says it, tell the program once it has started, and have it tell the child.
Or keep the service outside the runs, or start from the program's own `init`.

**What is done does not pile up.** While the run goes on, it lets go of what a finished step used: its message and what
`onApplied` or `onIgnored` heard of it, the state it replaced and that state's view model, a command or a subscription
that ended or was stopped, what they acquired, a listener that was removed, and a child that the parent's state no
longer lists. The JavaScript engine then frees them when it chooses. What waits is kept, and so is what your program
holds. A child may keep the last value of its `input`. A program that is [recorded](./recording-a-run.md) keeps the last
messages of its run, with their commands, and two of its states.

### Options

- **`flags`**: what the program starts from, for example the product a notification opened the app for. `flags` is
  required exactly when the program has flags.
- **`onEvent`** hears each event of the program. It is required exactly when the program has events. It returns nothing,
  or a promise, as an `async` function does: the run does not wait for it, and one that fails is no defect. A message
  that it sends or tells is applied once the step is done.
- **`onApplied`** hears every message that `update` accepts, and every one that the program is told: where it came
  from (`origin`: a dispatch, a command, a subscription with its key, or the program's parent), the state before and
  after it, and its commands. It is for devtools. To play a run again, [record it](./recording-a-run.md).
- **`onIgnored`** hears every message that `update` rejects, with where it came from and the state it did not apply in.
  It only watches: the message stays ignored. It is for devtools, or to count the taps that did nothing.
- **`onDied`** hears, once a run has died, the step to
  [start the program again](./recipes.md#a-program-started-again-after-a-crash) from: its last state, and the commands
  that have no answer in it, but those that ended with no message. A run that is interrupted, and meets no defect, is
  not heard.

**The run calls `onApplied` and `onIgnored` as it calls `update`.** It calls them in the step of each message, before
the next one, before the listeners of the `App` are told, and before the message's commands start. So they hear every
message in order, and a slow one holds up the whole program, and the call that sent the message. A defect in one of them
ends the run, as one in `onEvent` does. A failure that one catches holds back no command: do not save there what a
command must wait for (see [advice](#advice)).

### When a defect happens

A defect anywhere in the program ends the run, which dies with a `ProgramDefect`. Its `cause` is the defect itself: an
`InvariantDefect` for one thrown with `defect`. Its `where` says where it happened, which only the run knows
(`DefectSite` lists each place), and `on` names the message of a defect in `update`, one told included, by its tags,
never its data. A command or a subscription dies when its effect ends with a defect, or when what its scope releases
dies, once the scope has released all it holds.

From the defect on, the run applies no message, and every defect of the program is in the cause, each with where it
happened, with one exception (see [the defects in the cause](#the-defects-in-the-cause)).

**The run never recovers from a defect, and does not log it.** Reporting the defect, and choosing what the user sees
next, are the job of the app around the run. The screen keeps what was drawn last: show a crash screen, or
[start the program again](./recipes.md#a-program-started-again-after-a-crash). To learn how the run came to its defect,
[record it](./recording-a-run.md).

**The app around the run chooses what leaves the device.** The `cause` is whatever was thrown. The `key` of a
`ProgramDefect` and the `id` of a `CompositionDefect` are the program's own values, as they are, and may hold data.

### What the run still does after a defect

A defect of `update`, `external`, `onApplied`, `onIgnored` or `subscriptions` stops its step before the new state is the
current one: the state stays as it was, and no listener is told of the new one. A message that the run does not apply
starts no command and no subscription, and `onApplied` does not hear it. So the run still does, at most, the step under
way:

- A message for which the run called `update` or `external` before the defect may still start its commands and the
  subscriptions of its new keys, until the end stops the run. So `onApplied` may have heard a step whose view model is
  never drawn and whose commands never start.
- That bound is nothing `update` can count on: for `update`, a command that died is a command that has not answered
  yet. What a command or a subscription does once it has started is the program's business, until the run interrupts
  it.
- A renderer is no part of the run, and the run does not stop it. A view model that the renderer reads after the defect
  is still made, since `makeViewModel` is pure.

### How the run ends

When the run ends, because of a defect or of an interruption, it first stops applying messages: what is sent
meanwhile is not applied. Then it stops its commands and its subscriptions, and waits until what they acquired is
released. What the effects of a step had not started yet is not started. The rest of the order is unspecified.

A renderer is not stopped by the run: whoever started the program stops it, with what its bridge returns. A renderer
that nothing stops still draws nothing new, since no state is made after the end.

**Plain code stops a run, and waits for it,** with Effect's `Fiber.interrupt`, which ends once the run has ended: its
commands and its subscriptions are stopped, and what they acquired is released.

```ts
const fiber = Effect.runFork(logCrash(run))
const stop = (): Promise<void> => {
  stopDrawing()
  return Effect.runPromise(Fiber.interrupt(fiber))
}
```

### The defects in the cause

A defect met while the run ends joins the cause. The order of the defects in the cause is unspecified: rely on each
defect being in the cause, not on its place. Several releases of one command or one subscription that die are the
exception: the run dies, and which of their defects are in the cause is unspecified. Whether a command or a
subscription that the program interrupts while the run stops it dies of a defect is in
[what you can rely on](./guarantees.md#what-you-can-rely-on).

## Advice

**Give slow work to a queue.** A devtools that sends each step away is slow work, which would hold up each step in
`onApplied`. The option offers what it hears to an unbounded queue, with `Queue.offerUnsafe`, which takes it at once.
A fiber run beside the run, with `Effect.all`, takes each item, and does the work. That fiber is also where to log what
the options hear, since the run writes no log of its own and an option runs no effect: choose there what a line holds,
since a message may hold data. The fiber ends with the run, and a defect in it ends the run. `Effect.all` keeps the
defects of both, where `Effect.raceFirst` would drop those the run meets as it ends. What is still in the queue when
the run ends is not reported, which a devtools can afford, and a record that must be whole cannot.

```ts
const main = Effect.gen(function*() {
  const heard = yield* Queue.unbounded<Applied<State, Message, Command>>()
  const report = Queue.take(heard).pipe(Effect.flatMap(sendToDevtools), Effect.forever)
  const { app, run } = start(program, {
    onApplied: (applied) => {
      Queue.offerUnsafe(heard, applied)
    }
  })
  drawInto(root, { app, view })
  yield* Effect.all([run, report], { concurrency: "unbounded" })
})
```

**Work that must wait goes to the effects of the program.** An option cannot hold up the run to wait for something, nor
tell the program what failed. Where a command may start only once something is saved, the save is a command too, and its
answer starts the other (see [recipes](./recipes.md#a-payment-that-starts-once-it-is-saved)). Leave the options to
watch.
