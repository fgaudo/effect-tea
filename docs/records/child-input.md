# A value of its parent that a child reads

**Status:** decided on 26 December 2026, as step 204 of [`ROADMAP.md`](../../ROADMAP.md), by a session of Opus 5.6, by
the values of "Deciding" in [`AGENTS.md`](../../AGENTS.md), and corrected after a review by Fable 5.2 (at the end). It
reverses form 1 of [`condition-down.md`](condition-down.md). Nothing of the library was changed: steps 205 to 207 build
it. The trial is on the local branch `spike/child-input-no-tell`, never to be merged. What follows was **run** there,
but where it says reasoned.

## Decided

Reading takes the place of the `tell` that a declaration gives, and of the prop `tell` of `Host`. The flags stay.

1. **A program names an `input`.** Its `update`, `external`, `onEvent`, `makeModel`, `subscriptions` and `output` take
   the value last. Its `init`, `runCommand` and `listen` do not: a child starts from its flags, and an effect is made
   from its command, or its key, alone.
2. **A declaration gives it**, `input: (state) => …`, one value for all of its children. It is required exactly where
   the child names one. Each option of a declaration takes the parent's own value after its state.
3. **What a child reads is of its parent's state as it is.** Nothing is told, answered or raised, so there is no order
   to promise.
4. **A parent that reads is settled under each value**: the children that its own state lists under another value are
   started and dropped, at every level below, in the step that changed the value. Without it, a parent in the middle
   could not say by a role which children are there, and would copy the role again. Such a parent gives its `init` as a
   function, since its children start under a value, and a state kept under another value is settled as it starts.
5. **A child's model is the very same object** while the value makes an equal one, though to make each anew costs less
   (at 10,000 rows, 3 ms for 12 to 19 ms): one save would have a view draw every row again.
6. **`standalone(program)` makes a program that reads into one that reads nothing**: its state is `{ input, state }`,
   its flags `{ input, flags }`, and another value is an external message, `InputChanged`. `start`, `drive`, `rehearse`,
   `applyAll` and `dispatchViolations` take it with no change, so the state of a run is still made only from a message.
   A test gives a parent's state its value in one place, `stateOf(standalone(parent), { input, state }, …)`.
7. **`Host` takes `input`**, that of its first render as the program starts, and that of each render that React keeps,
   in a layout effect, where it is another by `Equal`.
8. **`external`, and the `tell` of a step, stay, for a moment**: a press of back, a halt. A child that must answer a
   change derives the answer from what it stored, or its parent's step tells it, or a subscription whose key is listed
   under the value sends it a message, once the call has returned.

## Why

- **A condition forgotten does not compile** (value 2). A declared `tell` left out does, and the child keeps the value
  that its `init` made up.
- **A value goes down as `output` goes up, and a moment goes down as an event goes up** (value 3). To hand a lock down
  took an external message, a field, a first value for it, a handler that copies, and the `tell`. It takes a type, an
  option and a parameter.
- **No copy of a parent's state** (value 4), and no order of telling: the turns of the children still to be told, the
  events of a first step, which `Host` kept until React kept a render, and what a recorder says of a program told as it
  started, all go. A value read cannot loop, where a child that answers a declared `tell` with an event that changes the
  value back overflows the stack. That bug is the program's own, and weighs little.
- **The cost** is of values 5 and 7: some 200 lines of code more, types included, two concepts, a parameter on six
  pieces, and a break for each program that declares a `tell`. The examples are 9 lines shorter, no more. And a child
  that empties what is typed as it asks for a save rests on its parent for the save to begin in that step, as the
  school's does.

## Refused

- **An option `input` in `start`, the tools and the recorder, with a function that changes it**, reasoned: a step with
  no message, in four places, and a parent folded alone would still have to be settled.
- **The pieces as a function of the value**, `make((input) => ({ … }))`, reasoned: `runCommand` and `listen` would read
  a value that is another by the time that they run.
- **Reading beside the declared `tell`**: a condition would go down two ways, and a child that a value starts was not
  told what its declaration gives (a `test.failing` of `src/child-input.test.ts` at `84c3e9e`, on `spike/child-input`).
- **Reading in the place of the flags**, reasoned: one value serves every child of a declaration, and flags are of one
  id, read once. As one value, a page whose `key` is forgotten would show the load of another course.

## What the review found

The composition stood: 3000 random histories of three levels that read, against a model written apart
(`src/child-input-histories.test.ts`). The program that stands alone did not, and is mended on the branch:

- **A recorded program that reads was not recorded under `Host`, in silence.** `standalone` keeps the recorder, which is
  told of the program that is started: `record(panel)` gives sessions of `standalone(panel)`, and `replay`,
  `sessionCodec` and `shrink` take that program alone.
- **A session that begins at a state could not be written**: the codec takes a schema of the value, and writes the rest.
- **One started from another `init` was recorded as started from its own.**
- **`stateOf` was given the value twice**, and two that differ compiled: 6, its last sentence.
- **An external message of the program's own named `InputChanged`** was taken for the library's: the types refuse it.
- **A value made anew at each call was compared once for each child**, once each was drawn under an object of its own:
  6.3 ms for a message of one of 10,000 rows, and 2.5 with the very same object. What was read last is kept, and it is
  2.6.
- **A program that stands alone kept, for the whole run, the first step that it was given elsewhere**, which the fixes
  had left: its `init` is made apart (`src/standalone-memory.test.ts`).
