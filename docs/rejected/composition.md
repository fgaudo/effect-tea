# The composition, rejected

How a parent and its children are put together (`compose.ts`). An entry is written, kept and reopened as
[`rejected.md`](../rejected.md) says. What a declaration takes, and its names, are in [`api.md`](api.md).

- **A chain of events and tells of any length in one step**, by a stack in the place of the recursion of `ownStep`,
  `tellAt` and `childStep` (`compose.ts`). Reasoned in step 153, 22 December 2026, on a measure of that day: a handler
  that tells the next child, whose event tells the one after, throws a `RangeError` past some 1200 children on Node, and
  6300 on Bun. No page shows a chain whose length grows with a list, the run dies of the error in plain sight, and the
  stack is more code for every step (value 5). _Reopen if_ a user's program meets it, or a page comes to show such a
  chain. (In full: `98c9168`.)
- **A child alone kept as children by id of one id**, so that `reconcile` in `compose.ts` has one body. Reasoned, 2
  December 2026, and weighed again once the owner said that a break was no obstacle. Of the eleven places where
  `makeParent` forks on the kind of a child, six are of shapes that a user writes or reads, and are right to differ: a
  child alone has no `id` in its messages nor in its defects. Five are of how a child is kept, short bodies whose rules
  differ. One form would save some twenty lines of 480, and `Kept`, which is exported, would say
  `HashMap<undefined, Instance>` where an `Option` says that the child is there or not (value 2). _Reopen if_ a bug is
  found in one body that the other does not have. (In full: `98c9168`.)
- **A child's view model kept by its state where the state is an object, and made anew, or kept by value, where it is
  not.** Reasoned, 24 November 2026, in step 61 ([`decisions-weighed.md`](../records/decisions-weighed.md)), beside the
  view model kept by the child's instance: a view model made anew at each read is no view model that a renderer can
  skip, so a state that is a number would keep less than the guide promises, and nothing lets go of a cache by value.
  _Reopen if_ a parent comes to keep a child with no object of the library's own for it.
- **The last listing of children by id kept in the state**, for the shortcut of the reconciliation. Measured on 22
  November 2026, and again in step 156, 22 December (`tools/bench/children.ts`), since `state.rows.map(…)`, the one form
  of `flags` that the guide shows, makes its list anew at each call. Taken instead: the two lists are read item by item
  before any map is built, and the very same ids, by `Object.is`, skip it (`sameListing` in `compose.ts`): 22 µs a step
  for 1000 rows, which cost 125 µs, and since 26 December 2026 whatever the flags, which no longer start a child again.
  The listing kept would save one of the two calls of `flags` left to each step, for a field of the state. Rejected too:
  - The two lists compared by `Equal` (measured): ids made anew at each call would cost more on Node than the map does.
  - A `Proxy` of the own state, which would tell the fields that `flags` reads (reasoned): a premise more.
  - An option that names what the list is made of (reasoned): a rule that nothing checks.

  _Reopen if_ a user's program meets the cost of a list made anew, at a step or at a step for each row, or of ids made
  anew. (In full: `98c9168`.)
- **An `input` that takes the id of a child**, as which row is chosen: one value serves every child of a declaration.
  Spiked, 25 November 2026, on the declared `tell` whose place `input` took
  ([`condition-down.md`](../records/condition-down.md)): with the id, a step that changes nothing cost a call and a
  comparison for each child, 1 ms to 9 ms at 10,000 children, and 0.6 µs to 2.4 µs with one value. A child is given what
  names the one chosen, and knows its own id from its flags. _Reopen if_ such a condition is found wrong in an
  application whose tests pass. (In full: `98c9168`.)
- **A copy of a child refused as its parent is made**: what `child` and `childById` made kept in a `WeakMap`, and a
  `CompositionDefect` for an object that has none, as `Object.assign({}, child(p))`, which the types take. Taken out by
  the owner on 26 November 2026: a copy holds the declaration that `child` made, so it cannot lie. _Reopen if_ a copy
  that the types take is found to hold a declaration that `child` or `childById` did not make. (In full: `7a3f9cf`.)
- **Every message of a child's view bound to its instance**, so that `forwardTo` always takes the number, and the rule
  of ids that are never reused goes. Reasoned, 26 November 2026, in step 92
  ([`instance-in-view.md`](../records/instance-in-view.md)): it is the form of a command's answer (value 4), and one way
  to send (value 3). But every parent would hold a number for each child in its view model, and every test would name
  instances where it means the child that is there. And it would not close the case that only a key of the renderer
  closes, a tap that runs a handler of the latest draw. The number is given where the view may be older than the state.
  _Reopen if_ a message that names no instance reaches a child started again in an application whose renderer draws each
  state before the next event, or the tests come to name an instance without its number. (In full: `98c9168`.)
- **The `init` of a parent without flags called by `start`, not by `make`.** Reasoned, 21 November 2026, with a second
  opinion that probed each form: `make` cannot tell what that `init` returns without calling it, and each other form
  breaks a type or a spread. It now holds of the children's starts, which `make` makes (the doc comment of `init`, in
  `compose.ts`). Weighed again in step 61, by the values, as one form, an `init` that is a function always: it would
  treat `init` alike wherever it appears (value 4), and every program and test would write a call to move one
  throw from `make` to `start`, where `init` is pure and a step reads as data (value 3). _Reopen if_ a parent's `init`
  takes an input that `start` gives.
- **The rows whose program has no `listen` left out as a parent lists its keys**, which costs a message some 60 µs for
  1000 of them. Run, 25 December 2026: three tests fail, since the `CompositionDefect` of a child whose keys nothing
  listens to goes, and a defect in its `listening` too. _Reopen if_ a user's program meets the cost.
- **Children settled with no value of before**, so that no child can be asked for under a value that it never had, as
  one was that the step had just started (C1 of the audits before 0.14.0). Run on 26 December 2026
  (`spike/audit-0.14-refused`): with nothing to compare, a step walks every level below, though the values there stay
  the same: 1.28 ms for 0.02 at three levels of 20 children, and 4.75 for 0.03 at three of 30. The children that the
  step started are left out instead. _Reopen if_ another such pair is found.
- **The value that a child read held weakly**, by a `WeakRef`, so that a run lets go of the last value that each child
  read (C2 and C4 of the same audits). Run the same day. V8 keeps what a `WeakRef` was made of until the task ends: 2000
  messages in one call, each with a value of 160 kB, hold 334 MB, and 15 as it is. A value made anew at each call is
  collected, and every child is then made again: 3.0 ms a message for 1.6, at 10,000 rows on Node. And a string is held
  as before. What is kept is bounded by the children, and grows with no message. _Reopen if_ a user's program holds too
  much so.
- **An instance replaced as the value that it reads changes**, and not only with the child's state, which mends C2, C3
  and C4 at once. Run the same day: a step that gives 1000 rows another value takes 1.9 ms for 0.3, and 10,000 of them
  23 for 4 (Bun; 28 for 8 on Node), which is the very case that it is for. _Reopen if_ as above.
- **Instances of its own for each start of a parent without flags**, for C3 alone: two rows that started from one first
  state, and give a child other values, take its kept view model from each other. Reasoned, the same day: a thousand
  rows would each make their children anew, to save a draw of a child as its parent changes. _Reopen if_ a user's view
  is slow for it.
