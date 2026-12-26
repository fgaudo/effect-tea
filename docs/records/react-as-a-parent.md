# React as the parent of the program it hosts

**Status:** the `tell` of `Host` was reversed on 26 December 2026 ([`child-input.md`](child-input.md)): the program
reads an `input`, and the first step raises no event. The rest stands. Decided on 24 December 2026, as step 176 of
[`ROADMAP.md`](../../ROADMAP.md), by a session of Opus 5.6, by the values of "Deciding" in
[`AGENTS.md`](../../AGENTS.md), and corrected after a review by Fable 5.2 (at the end). Nothing of the library was
changed: step 177 builds it. The prototype is on the local branch `spike/react-as-a-parent`, never to be merged: its
first commit has the form refused, and its last the form taken. Each claim is **run** there, by the file of `trials/` it
names, or **reasoned**.

## Decided

**1. Whoever starts a program is its parent, and `start` says so.** It takes `onEvent` beside `flags`, required exactly
when the program has events, and gives `tell` beside `app` and `run`, there exactly when it has external messages. The
engine answers what is told by the program's `external`. `Host` is written over the two, and so may the host of any
other renderer be. Where events are heard by nothing, the compiler's error names `onEvent`, or says that an argument is
missing where `start` is given no options, as for flags (`parent/types.tsx`, with TypeScript 5.9, 6.0 and 7.0).

**2. The program is not wrapped in a parent of the library's own**, as the roadmap's prototype did. Such a parent hands
an event over by a command, and a command that has not started as the run ends is not started: a click that chooses in a
menu, and closes it, raised an event that nobody heard (`parent/lost.test.tsx`). And the wrapper shows in the `on` and
the `key` of a defect, and in what the options hear.

**3. An event is heard in the call that raised it**, in order, once its state is the current one and the listeners are
told. A message sent or told there is applied once the step is done (`review/reenter.test.ts`). What the callback throws
is a defect in a site of its own, `'onEvent'`, and ends the run, as in `onApplied`; the other events of the step are
still heard, as the other listeners are. It may return nothing or a promise, so that a setter, a callback of the
application's props and an async function are taken as they are, and an effect, which nothing would run, is refused. The
promise is the application's: one that fails is no defect.

**4. `Host` reads `tell` and `onEvent` at each render, and its other props at each start.**

- `tell` holds a condition, as the `tell` of a child's declaration, and is optional as it is. Its value at the start is
  part of the program's first step, as a child's is: it is drawn first, on a server too, and no option hears it. A later
  value is told in the layout effect of a render that React keeps, where it is another by `Equal`: before the browser
  paints, and before the user's next act.
- Under StrictMode it is told once. In a transition, or hidden by `<Suspense>`, it is told as React shows that render
  (`parent/host.test.tsx`).
- `onEvent` is that of the last render that React kept. What the first step raises waits for one, since React may throw
  a render away. What the callback throws then is in `'render'`, as what a renderer gives `die`.
- Shown again by `<Activity>`, the program starts from the props of the last render, where today it starts from those of
  the first. A start that dies there reaches the error boundary, and is reported (`parent/corners.test.tsx`).
- A moment, as a press of back, is no prop: whoever has one starts the program, tells it, and draws it with `Draw`.

**5. Other flags start nothing, and a new `key` starts the program again.** The roadmap asked for flags that are live,
as a child's. Built so, `Host` lost what the user had typed as the application rendered again with a customer from a
list fetched again, a time read in the render, or a function made in it (`parent/flags.test.tsx`, of the first commit).
A parent's state gives the same flags until a step changes them, and a render makes its values anew. React teaches a
`key` for this already. So an application that gives other flags today sees no change, but where `<Activity>` shows
`Host` again.

**6. A save that must end, whatever React does with the panel, is the application's.** The panel raises an event that
asks for it, and is told how it goes: so the application hears its end under another `key`, and once `Host` is unmounted
(`parent/saves.test.tsx`). `Host` still interrupts its run as its effect ends: a command that never ends would otherwise
outlive its page.

**7. The options hear what is told after the start**, as a message whose `origin` is `{ _tag: "Parent" }`. Unheard, a
session recorded by `onApplied` would play again to another state.

**8. `rehearse` and `drive` tell a program too, and `drive` takes one with events**, which it lists as `rehearse` does.
Otherwise a program written for React is driven only inside a parent made for the test (`parent/tools.test.ts`).

## What the review found

It found nothing that breaks the design, and no third design for the flags. Its tests are in `trials/review`.

- **The options heard the first `tell` in the render**, once for each program that React threw away. Taken: 4, its first
  point.
- **`<Activity>` started a program from the flags of one render and told it the value of another.** Taken: 4.
- **A callback that throws, or whose promise fails, was half decided.** Taken: 3 and 4.
- **A root's `external` that throws is a defect in `'update'`.** Kept: a child's is too.
- **The error of 1 names `onEvent` only where options are given.** Taken: 1.
- **React draws the application's state with the program's in one commit** (`review/commits.test.tsx`), **and no page of
  React's says so.** Taken: the guide promises only what 3 says, and no premise is added.
- **A command that nothing interrupts is a second way to save**, tried too, and on no page. Taken: the guide teaches 6
  alone.
- **Step 177 forgot** how a recorded session is played again, an entry of the changelog and two pages. Taken there.
