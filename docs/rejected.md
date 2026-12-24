# What was tried or weighed, and rejected

The ideas for the library that were tried or weighed and rejected, so that a proposal reads them before it makes one
again. An idea rejected is added here, and taken out of [`ROADMAP.md`](../ROADMAP.md), in the commit that rejects it.

Each entry is a short paragraph: what the idea was, why it was rejected, on what evidence (**spiked**: code was
written and run, and the entry names where; **reasoned**: weighed by reading and argument alone), and what would
reopen it. A record that has the full account is linked, and not repeated. An entry is not a ban: it is reopened by
what its "Reopen if" names, or by another new fact, which the proposal names ("How a decision is taken and kept" in
[`AGENTS.md`](../AGENTS.md)).

## The engine and its guarantees

- **A bound on the messages applied in one call, with a defect past it**, for a listener of the `App` that answers each
  state with a message that makes another. Reasoned, 21 November 2026, decided against in step 57: an export and a
  number that nothing gives, for the few who subscribe to the `App` themselves. "What is left to you" names the case.
  _Reopen if_ a user's bridge or application meets the loop and cannot tell why, or a check needs no number.
- **A queue of the messages of one call that costs no more to drain on V8**, since `apply` takes its pending messages
  by `pending.shift()` (`engine.ts`), and with it `Core.reconcile` building its set of starts at each state that
  changes a key: a lead of the review of the premises of 2 December 2026. Measured the same day, on the engine, by a
  script outside the repository. One listener of the `App` that sends N messages in one call costs, on Node 26, 7 ms
  for 10,000, 975 ms for 50,000 and 4.4 s for 100,000, as V8 moves the array at each `shift`; on Bun it is linear (22
  ms for 100,000), and a chain, each message sending one more, is linear on both. Only a listener of the `App`, on the
  stack of the step, puts many messages in the queue at once: the bridges' listeners send none there (snabbdom queues
  a microtask, React reads through `useSyncExternalStore`), and tens of thousands of sends in one call are a form no
  page shows (`AGENTS.md`, "What the library owes, and to whom"). `Core.reconcile` costs as the listing of the keys
  does (1,000 keys: 65 µs for a state that keeps them, 186 µs with one changed), which step 57 found needed
  ([`left-points.md`](records/left-points.md), the last item). The test the lead proposed, of times, is the one
  rejected under "The checks". _Reopen if_ a user's bridge or application meets it. The fix is then a head index that
  resets as the queue drains: a bare index would keep every message of a long chain, against "What is done does not
  pile up".
- **A chain of events and tells of any length in one step**, by a stack of the call's own in place of the recursion of
  `ownStep`, `tellAt` and `childStep` (`compose.ts`). Found by the hunt of 22 December 2026: a handler of `onEvent` that
  tells the next child, whose event is handled by telling the one after, and so on, throws a `RangeError` past some 1200
  children on Node, and 6300 on Bun, measured that day on `update` alone. Reasoned, in step 153. No page shows a chain
  whose length grows with a list: the guide tells many children in one `tell`, which nests nothing (`AGENTS.md`, "What
  the library owes, and to whom"). The run dies of the error in plain sight. The stack would hold what is left of each
  step, of its events, of its tells and of what the declared `tell` gives, each resumed where it stopped: more code for
  every step (value 5). _Reopen if_ a user's program meets it, or a page comes to show such a chain.
- **Promising in which of two orders the children still to be told hear their declared value, where the step of a
  handler lists them anew.** Reasoned, in the reading of the promises of 22 December 2026: the order they had, or the
  one that the handler's step gives them. The doc comment of `make` does not say which, and a promise would fix how the
  engine nests its steps, for a program that no page shows. The order can show, in what the handlers store, and so in
  what a declaration that gives what they stored tells a child in the end. In either, each child was last told the
  value of its parent's last state ("Guarantees"). That the siblings that wait are left to their turn, whatever the
  handler's step changes, is another question, and the doc comment answers it: "each child to its end". _Reopen if_
  a user's program rests on one of the two.
- **A step of any number of events or commands in the testing tools**, by a loop in place of `push(...list)` in
  `applyAll`, `simulate` and `Stage`. Tried on 23 December 2026 (`trial/push.ts` of the local branch
  `leads-2026-12-23`): on Node, a step of 130,000 events fails `simulate` with a `RangeError`, and one of 100,000 does
  not; on Bun, none of 200,000 does. No page shows a step near that size, and the test fails in plain sight. _Reopen if_
  a user's test meets it.
- **A register of the deaths that is not copied at each** (`record`, in `core.ts`). Measured the same day, on a machine
  that others loaded (`trial/deaths.ts`): the end of a run whose 8000 commands all die as they are stopped takes about
  half a second, and 16,000 some two seconds, most of it in `record`: measured again, by a clock around it, 60 to 80%,
  where this entry said a fifth. What grows is the number of the defects of one run, which ends at the first. _Reopen
  if_ a user's run ends slowly.
- **Memory kept on Bun as keys come and go at once**: a lead of the hunt of 22 December 2026, and no fault. The heap
  read right after 60,000 messages holds some 20 MB, and none of it once the jobs that wait are done, on Bun as on Node
  (`trial/heap.ts`, the same day).
- **Asking every `listen` to make its channel anew**, so that the library rests on no channel run twice. Reasoned, 24
  November 2026, in step 57: a rule nothing could check, where a value run again is how Effect's descriptions are
  written. The premise is listed instead ([`premises.md`](premises.md), "One channel runs afresh each time it is run").
  _Reopen if_ its test fails on an Effect the range accepts, or Effect says that a channel may run once.
- **Leaving "Only the run, and whoever runs it, interrupt them" to the program.** Reasoned, 19 November 2026, and
  weighed again on 24 November, when the owner closed the step that was to spike it and kept the guarantee: it would
  keep ways to end in silence (a run that hangs, a `hearNext` that waits for ever, `simulate` succeeding) in a library
  that forbids them elsewhere. Of its six premises, four are documented since Effect 4.1.5, one is by the model, and
  the open one went on 26 November 2026, with the question it answered ("Asking a fiber which interruptions it
  received", below). Weighed again in step 61, by the values: a command that never answers ends in silence (value 1),
  which no simpler engine pays for (value 5).
  _Reopen if_ a fiber the run forks can be interrupted without the run's mark by anything but the program.
- **`onApplied` and `onIgnored` as effects, each call in a fiber of its own.** Spiked, 19 November 2026 (`542cb6d` on
  `spike/strict-interruptions`, against `c69b78f` on `spike/synchronous-options`): correct under 1,424 interruptions,
  but about 28% fewer messages a second, where functions gave some 7% more. The owner chose functions as the cleaner
  form: what must wait goes in a command, a subscription or the renderer. Lost: an option that waits, and an option's
  logs through the run's logger. _Reopen if_ a use needs an option that waits and cannot be a wrapped `runCommand`,
  subscription or renderer.
- **`void` as the return type of `onApplied` and `onIgnored`.** Probed with `tsc`, 19 November 2026: a function that
  returns an effect is assignable to one that returns `void`, so the types would take an effect the run never runs.
  _Reopen if_ TypeScript can refuse a function that returns a value where it takes one typed `void`.
- **The root of a fiber the run forks as its one check of an unmarked interruption.** Spiked on the same branches: a
  root alone records the death only after the scope has released, and the run applies messages meanwhile (the search
  found it, seed `-1180227867`, path `819:0:0:0:0:4:3:5:5:5:3`); a root that takes any cause gave two defects for one
  interruption. Hence the scope and the root both. _Reopen if_ a death recorded after its release keeps the order of
  the defects and the end of the messages.
- **A flag for each fiber, in place of the mark on the run's interruptions.** Spiked, 13 November 2026 (`8b714ff`):
  false `ProgramDefect`s in `init` under some interruptions, nothing added once the fiber is asked what it received,
  and a self-interruption in a stopped fiber's release always lost, for one premise saved (documented since 4.1.5). The
  owner kept the mark; weighed again on 24 November 2026, read and not run. Since 26 November 2026 the mark names
  the fiber it stops, which tells the run's stop from an interruption of the program's with no question to the fiber,
  reason by reason, so a flag would add nothing still. _Reopen if_ Effect no longer carries a request's
  annotations on its `Interrupt` reason, which it documents.
- **Asking a fiber which interruptions it received**, by entering `Effect.interruptible` where it is uninterruptible, to
  take for the program's each interruption of its cause that it did not receive. The engine's way until 26 November
  2026, dropped in step 106: what that region fails with is not documented, so "Only the run, and whoever runs it,
  interrupt them" rested on what Effect may change. It also took for the run's an interruption that a fiber of the
  program made with the annotations of another fiber's stop, which the fiber did receive. Run, not only reasoned: a mark
  that names the fiber it stops (`Stopped` in `core.ts`) needs no answer of Effect's, and was taken, with a test of each
  case in `run.test.ts`; gates of tests still ask the question ([`premises.md`](premises.md)). The mark named the fiber
  that stops it too, until step 142 of 2 December 2026: that told only an interruption that the program makes with the
  mark as the run stops the fiber, which the guide leaves unspecified. Reasoned, and not taken, since the first held: a
  request to Effect for the rule of what an interrupted fiber fails with as it enters an interruptible region, and a
  check of that premise as each run starts. _Reopen if_ a stop by the run must be told where no mark can reach, as in a
  fiber the run does not stop itself.
- **Promising the order of the defects.** Reasoned, 13 November 2026 (`858b819`): the owner would not bind a
  guarantee to what a function of Effect makes of a cause, even a stable one (`Cause.squash` takes the first defect).
  The run keeps the order; the guide promises that every defect is in the cause, with where. _Reopen if_ the promise
  can rest on the library's own code.
- **The order of the defects no longer kept, so that the premise of `Effect.onExit` goes.** Reasoned, 2 December 2026,
  for the owner, who asked what could be dropped to rest less on what Effect does not document: the guide promises no
  order and the premise is open, so its tests hold what is unspecified (value 7). But the first defect of a cause is
  what a report shows first (`Cause.squash`), and the order kept makes it the one that happened first, at the price of
  one test of a premise. The other open parts that hold no promise are step 142 of `ROADMAP.md`. _Reopen if_ Effect
  changes what the cleanup of `Effect.onExit` fails with, or keeping the order comes to need a mechanism of its own.
- **"A dispatch never runs `update` on the caller's stack", as a guarantee.** Reasoned, 13 and 14 November 2026, and
  reversed on 20 November 2026: a dispatch applies its message on the caller's stack, so that an element with a value
  of its own is drawn as a controlled one ([`synchronous-dispatch.md`](records/synchronous-dispatch.md), E1).
- **A dispatch that records a defect with a fiber made for it, and asks the runtime which fiber it runs in.** Spiked,
  20 November 2026 (`26b2cc1` on `claude/spike-sync-dispatch-b4e430`), refused by the owner
  ([`synchronous-dispatch.md`](records/synchronous-dispatch.md), E3): each half rested on a premise read only in the
  source. A synchronous `record` and a model's defect recorded where it is read need neither. Its second premise, a
  fiber resumed on the stack of whoever completes its `Deferred`, was adopted on 21 November as a premise of the tests
  alone. _Reopen if_ a defect must be recorded where a synchronous `record` cannot, and Effect documents that
  `Effect.runSyncExit` inside a running fiber leaves that fiber the current one.
- **A bound on how far the effects lag behind the state.** Reasoned, 20 November 2026
  ([`synchronous-dispatch.md`](records/synchronous-dispatch.md), E5): it needs a dispatch that waits, which a function
  called in a handler cannot be. Weighed again as less than a bound, once the drag of `volume`, a subscription, was
  found to lose the moves made right after the press: a step's job done before the browser handles its next event.
  Spiked, 23 December 2026 (`14e2655` on the local branch `spike/effects-before-next-event`): the fiber of effects is
  resumed by `Queue.flushUnsafe`, as documented, in the call that owes the job, or in a microtask, where every test of
  `src/` passed, and three of the bridges' did not. Rejected by what it measured in Chromium, Firefox and WebKit, alike
  for the two forms:
  - It is still no bound. Of 40 quick drags the engine as it is lost 40 in Chromium, and the spike none. But the spike
    lost the second of two drags with no pause between them, 40 times of 40 there, as the engine as it is does: the end
    of the first came from its stream a task late. A release that waits holds the next drag back in either. So the guide
    could promise nothing, and a user would still have to tell which source may lose an event.
  - The view heard the same drags, on a track that captures the pointer, and lost none, with the engine as it is. So
    what cannot be late is no subscription ("Subscriptions", "Advice"), and the spike gives nothing to one that can.
  - It breaks programs that work. A subscription starts in the middle of the event that asked for it, and hears the rest
    of it: a menu that a click opens, and that a subscription to the clicks of the page closes, was closed by the click
    that opened it 10 times of 10 in each browser, with each bridge, and never by the engine as it is. A listener in the
    capture phase is not reached. The guide leaves unspecified what such a subscription hears, and no test holds it: it
    gives that click to the view, where a bridge promises that a draw changes nothing of the event under way.

  _Reopen if_ a dispatch may wait, or a source that cannot be late is found that neither a view nor the `App` can hear.
- **A job for the fiber of effects only while debug logs are enabled.** Refused in the same spike, reasoned: it would
  rest on how `LogLevel.isEnabled` reads the level. Done otherwise: the run writes no log, and a job is made only for a
  step that has effects, decided from the step alone. _Reopen if_ the run writes logs of its own again, and Effect
  documents how `LogLevel.isEnabled` reads the level.
- **The run's own debug logs**, of each message, rejection, message dropped and subscription. Removed 20 November
  2026, reasoned, with the owner's yes ([`architecture-review.md`](records/architecture-review.md), "A run without logs
  of its own"): the options with a queue log the same, every program paid a job for each message, and they needed two
  options, three sites of a defect, an invariant and a premise. Lost: the log of a message dropped before `update`.
  _Reopen if_ a user needs to see what no option hears, and an option cannot be given it.
- **Skipping the start of a subscription whose key went away before the fiber of effects reached it.** Reasoned: a
  check of what the thunk changes made in another fiber ([`invariants.md`](invariants.md), "one thunk"), for nothing,
  since such a start's messages are dropped by their start. _Reopen if_ such a start is found to cost more than a start
  and a release, as a message of it that reaches `update`.
- **The fibers of the subscriptions kept by their key**, in a `FiberMap` keyed by `K`, once an `Equal` that throws was
  left undefined, so that where the map compares its keys no longer mattered. Spiked, 27 November 2026, uncommitted:
  `typecheck`, `test`, `test:node` and `interleavings` passed. Not taken: no line goes, the generation stays for the
  source of a message and for `rehearse`'s ledger, the map alone would differ from every other register of a start,
  and it would call the program's `Equal` and `Hash` again at each `get` and `run`. _Reopen if_ the generation goes
  from the messages and the ledger, so that its key is all that names a start.
- **One owner of the run's decisions, in other forms**: a death queued as a message of the loop, no check at all, the
  death interrupting the loop, and the loop calling `runCommand`. Spiked, 13 November 2026, and reasoned
  ([`single-owner.md`](records/single-owner.md), "Alternatives"): each applied messages after a defect, or rested on
  more mechanism than the form taken. _Reopen if_ a promise of the run comes to need a test that decides the order of
  yields again.
- **The shared core in a smaller form**: the guard alone, a core for `rehearse` alone, and the register of deaths as
  part of the step's state. Reasoned ([`shared-core.md`](records/shared-core.md), "Alternatives"): each leaves the
  engine's semantics in more than one place, or makes every end of a fiber a write of the step's state. _Reopen if_ the
  run and the testing tools come to share less than a step, so that copies kept in step by a test cost less.
- **One engine under the run and the testing tools, in other forms**: an engine generic in what performs a job, and
  one transition of `core.ts` for the pure half of a step. Reasoned, 21 November 2026
  ([`one-engine.md`](records/one-engine.md), "The form"): the first writes the order of a job again in each tool, and
  the second is moot with one thunk. Reopened on 2 December 2026, in step 140, with "A performer that the caller runs"
  ([`tools-on-the-engine.md`](records/tools-on-the-engine.md), "Alternatives"), by three facts: step 135 left a job of
  a tool nothing to order, since a rehearsal runs no subscription; the hangs of steps 128 and 132; and the
  `test.failing` of step 139, a `run` that returned its command though nobody had applied its answer. Each was a wait
  of a call for a fiber of the engine's, which an end, a death and an interruption had to cut, and eleven of the
  seventeen bugs of behaviour that 0.10.0 to 0.12.0 fix were of the testing tools. Taken: `rehearse` and `simulate`
  play on the engine's store alone (`Engine.store`), which applies a message and keeps no job, and run each command by
  the function that the run's fiber of a command runs it by (`commandFiber`). No job is performed, so no order of a job
  is written twice. Reopened in step 143, the same day, by the two `test.failing` of the review of the premises: step
  140 ran a command in the fiber of the scenario, so it shared the code of the run's fiber of a command, not the fiber
  that code assumes, one of the command's own that ends with it. The scenario received what the program made of the
  command's fiber: the tool ended with an interruption beside the defect, the scenario could not go on after it, and an
  interrupter that a command left, once it had ended, interrupted the scenario or killed the next command with a false
  defect, where the run does nothing. Taken since: each command runs in a fiber of its own, which its `run` forks,
  awaits and alone stops, with the mark (`runFirst` in `testing/stage.ts`), and the scenario runs in the fiber of
  whoever runs the tool. A stage still forks one fiber at a time, its command's, and waits for it, a wait cut by an
  interruption alone, and a call waits on no other fiber. Weighed for the fiber that runs a command, and rejected:
  - The fiber of whoever runs the tool, with no fork at all, as step 140 was first written. Spiked in that step, and
    refuted by `contract.test.ts`, "simulate: never begun, or stopped, with no fiber left and nothing held, wherever
    the interruption reaches it", and by `simulate.test.ts`, "interrupted while a command runs, it ends interrupted,
    with no defect": interrupted while its command ran, the tool died of a defect in `'command'`, "It was interrupted
    by the program". A command takes an interruption without the run's mark for the program's, and whoever runs a tool
    interrupts its fiber with none. The scenario runs there since step 143: the command has a fiber of its own, and that
    interruption lands on the wait of its call, which stops the command with the mark. _Reopen if_ Effect gives a
    fiber a way to tell who interrupted it that the program cannot forge, so that a command needs no fiber of its own.
  - The fiber of the scenario, which the stage forked and alone stopped, with the mark, as step 140 took it. Refuted in
    step 143 by the two `test.failing` (`contract.test.ts`, "the fates of a command, in the run and in each tool"):
    what the program makes of the command's fiber reaches the scenario, and no stable API takes an interruption off a
    fiber that received it. _Reopen if_ Effect gives one.
  - A fiber for the scenario and one for each command. Reasoned, step 143: the scenario's fiber has no reason left
    once a command has its own, and costs one more fork and wait. _Reopen if_ a scenario must be stopped apart from
    whoever runs the tool.
  - The promise narrowed: the doc comment of `Rehearsal` saying that the program's interruption of its command's fiber
    ends the scenario too. Reasoned, step 143: a tool that does otherwise than what it imitates
    ([`premises.md`](premises.md), the rule of fixes), and that fails a program correct in the run, one whose command
    leaves an interrupter of its own fiber that fires once it has ended. _Reopen if_ a command's own fiber costs a
    tool what a user's report shows.
  - The command's fiber asked whether it had received an interruption, in the fiber of whoever runs the tool: it would
    tell an interruption of that fiber from one that the command made itself, but not whose it was, the program's by
    another fiber or whoever runs the tool, and it rests on the premise of "Asking a fiber which interruptions it
    received" above. Reasoned.

  What the form gave up is in the doc comment of `Rehearsal`: a call made from another fiber, and a call that is
  interrupted, are unspecified, where 0.11.0 promised what each did. Since step 143 a command whose `runCommand` is
  called as whoever runs the tool interrupts it begins its effect, as in the run (`contract.test.ts`, "a command whose
  runCommand is called as whoever runs the tool interrupts it"), and no difference from the run is known, for
  a program that a page shows: a `run` of a rehearsal also waits for the child fibers that its command left to stop, as the run's end
  alone does, and no page shows a command that forks.
  _Reopen if_ a tool needs to run two commands at once, as a test of a program whose commands talk to each other
  through a service would, and a user's report shows it.
- **Other caches of a parent's lifted subscriptions, for children that share one state object.** Spiked and measured
  with `bun run bench`, 15 November 2026, against the positional cache taken then. Moot since the store (22 November
  2026): each child is kept in an instance of its own.
- **Telling `onIgnored` whether a rejected message came from the frame of the current state.** Reasoned, 16 November
  2026: the run has one dispatch and cannot tell a frame without a change of `Dispatch` and of every bridge, and
  reporting what the model holds and `update` rejects is the runtime check that "`reject` means one thing" rules out;
  `onIgnored` is given the state and the message, so an application may compare them. _Reopen if_ rejections in
  production are shown to hide bugs the property tests cannot reach, and a frame can reach the run without a change of
  `Dispatch`.
- **A bridge that tells the run which state it drew**, so that the run names the instances of that state in each
  message of a view, and a tap on a child started again since is rejected with no change to a program. Reasoned, 26
  November 2026, in step 92 ([`instance-in-view.md`](records/instance-in-view.md)): it holds exactly where a dispatch
  that names its instance holds, a handler of a draw older than the state, and not where a renderer has given the
  elements of the old child the handlers of the new one. It costs a rule of every bridge that nothing checks, a
  function of every program that names the instances of a message, and a run that knows of frames. A view gives its
  dispatch the number instead, which `makeModel` reads. _Reopen if_ a renderer can tell the bridge which draw the
  screen showed when an event was made.
- **`run` split into a synchronous half and the fibers.** Parked on 20 November 2026, then spiked and taken the same day
  ([`store-and-effects.md`](records/store-and-effects.md)): `start` gives `{ app, run }`.
- **Telling a program that was started and never run, as it runs**: a `dispatch` that throws, a warning or a log.
  Reasoned, 21 November 2026, with a second opinion: the library itself makes such programs (a server's first draw, a
  render React throws away, `Host`'s microtask), and nothing tells a forgotten `run` from one left out on purpose. A
  `run` left out of `start`'s result is a variable a linter reports. _Reopen if_ such a signal is found.
- **`rehearse`, owning what the test starts, in other forms**: spiked (`cb7dfd0`, `74b271f`) and reasoned; `db8309a` was
  taken ([`rehearse-owned-effects.md`](records/rehearse-owned-effects.md), "Alternatives"): the others leave a release
  that waits for ever, let the scheduler decide what a test sees, or change the state with no call of the test. _Reopen
  if_ the form taken lets something happen that the test did not do, or leaves a release waiting for ever. Reopened on 2
  December 2026, in step 128, by a release left waiting for ever: the form taken finished the jobs offered before the
  end of a scenario that returned, and had a call wait for its job whole, where the release of a key taken away waited
  for what only the end gives (the hunt of 28 November 2026; `contract.test.ts`, "an end that comes while the job that
  stops a key waits for a release that only the end gives"). What the test starts is owned as it was: how a rehearsal
  ends is the engine's now, and the forms weighed for it are the next entry. Reopened again on 2 December 2026, by the
  hangs of steps 128 and 132, each a wait there only because a rehearsal ran a subscription: step 135 took `hearNext`
  out, and a rehearsal runs no subscription, so the question of this entry is moot. What it gave up, a test that runs a
  subscription while it decides when each of its messages is heard, no example needs: `hear` gives the messages, the
  channel of `listen(key)` is run with Effect, and `drive` runs both. Since step 140 a rehearsal starts nothing that
  outlives a call: a command runs in its `run`, to its answer.
- **How a testing tool ends, in other forms.** Weighed in step 128, 2 December 2026, with a spike, while `rehearse` and
  `simulate` ran an engine of their own and ended it as the run ends. Since step 140 they run none ("One engine under
  the run and the testing tools, in other forms"): a rehearsal ends as its scenario does, with nothing to stop, and
  the forms weighed for the end of its engine, a check before each start of a job, a wait for the jobs before the end,
  a call that returns at a defect while the engine goes on, and the run of the engine started on the stack of the
  stage, are moot. One is still a choice:
  - The scenario interrupted at a defect, as `drive`'s is. A scenario of `rehearse` is the scheduler of its program:
    what its own code did between the defect and its interruption would be decided by the scheduler of the test, where
    each call after a defect fails with it, in the order that the test wrote. _Reopen if_ a user's scenario goes on
    after a defect in a way that hides it.
- **What the tools do with a step that does nothing** ([`inert-steps.md`](records/inert-steps.md), "Alternatives"):
  `reject` in `onEvent`, whole (spiked: a child could no longer rely on its own transitions) or only where the child's
  step changed nothing (reasoned); a gate on a child, which would reject its own commands' answers; `Inert` by
  identity (spiked: programs that behave alike judged by how they build their state) or as an option (a check that is
  off finds nothing); and four forms reasoned in an application, 26 October 2026. _Reopen if_ `Inert`, always on and
  by `Equal`, blames a program for a step that does something, or misses one that does nothing.
- **A tool that explores a program from `init`.** Spiked, 14 November 2026 (`5476871` on `spike/explore`), rejected by
  the owner ([`exploration.md`](records/exploration.md)): one timer is 39,050 states, children multiply them, and on
  the five examples it found nothing their tests should have caught. _Reopen if_ a walk keeps a composed program
  tractable without the test choosing its states, or finds a bug that no test the tools allow finds.
- **A mark on a model's messages, so that a tool finds a reader that forgets one.** Reasoned, 15 November 2026
  ([`boundary.md`](records/boundary.md)): `Missing` finds such a reader, given a candidate that acts, and the mark costs
  a constructor in every model. _Reopen if_ a reader forgets a fixed message and no test with `Missing` finds it.
- **A failure of a call of `rehearse` failing the rehearsal from any fiber.** Reasoned, 15 November 2026, with a second
  opinion: the register of deaths means what the run died of, and a second record would fail a scenario that caught the
  failure. A call's failure fails the fiber that made it. Since step 140 its scenario plays a rehearsal, one call
  after another, and a call made from another fiber is unspecified, so the question is moot. _Reopen if_ a call from
  another fiber comes to be specified.
- **Every tool starting from `from` or `flags`.** Reasoned, 15 November 2026: `simulate` folds pieces from a step, as
  `applyAll` does, and `drive` and `rehearse` start as `run` does (`rehearse`'s `from` went in 0.8.0). _Reopen if_ a
  defect of an `init` with flags goes untested under `simulate`.
- **`hear` refusing a write into an input**, while the library had inputs. By a type parameter of `Shape` (reasoned, 16
  November 2026): invariant in `Rehearsal`, so every annotation by hand breaks, for one method. By shape (shipped in
  0.8.0, removed on 22 November 2026): it refused right tests with an error that named no rule
  ([`application-report.md`](records/application-report.md), point 4), and a heard write was applied as the run applied
  it. _Reopen if_ `Shape` gains a type of what its subscriptions send for another reason.
- **`rehearse` and `simulate` taking the options of `drive`** (`RunOptions`). Reasoned, 16 November 2026, with a second
  opinion: options are how a program runs, `onApplied` and `onIgnored` cannot change what a test checks, and in
  `rehearse` they would add points between a check and its act in the largest tool. _Reopen if_ a test of a program
  needs what an observer is told: then as records of data (`applied`, `ignored`), not callbacks.
- **A child's model kept by its state where the state is an object, and made anew, or kept by value, where it is
  not.** Reasoned, 24 November 2026, in step 61 ([`decisions-weighed.md`](records/decisions-weighed.md)), beside the
  model kept by the child's instance: a model made anew at each read is no model that a renderer can skip, so a state
  that is a number would keep less than the guide promises, and nothing lets go of a cache by value. _Reopen if_ a
  parent comes to keep a child with no object of the library's own for it.
- **`simulate` as a fold with no run**, as `applyAll` is. Reasoned, 24 November 2026
  ([`tools-on-the-engine.md`](records/tools-on-the-engine.md), "Alternatives"), and weighed again in step 61, by the
  values: it is simpler (value 5), and it would give a defect another site than the run gives it, so that two tools
  disagree on where a defect is (value 4). Step 140 took the engine's fibers from under `simulate` and kept what this
  entry holds: a defect has the site that the run gives it, by the engine's thunk and by `commandFiber`. _Reopen if_
  what the engine gives the tools comes to cost the run a guarantee.
- **`simulate` taken out of the API**, as what a rehearsal with `runAll` after each message does. Reasoned, 2 December
  2026, for the owner, who asked what could be dropped for fewer bugs: it would save a concept (value 3), and four
  calls in three examples use it. But it answers a question of its own, a flow played from a step given, with the
  test's messages and no model, where `send` of a rehearsal sends only what a model shows; and it has no mechanism of
  its own, since it runs commands by what `rehearse` runs them by, a loop since step 140 (value 5). _Reopen if_
  `simulate` comes to need a mechanism that `rehearse` does not have.
- **A list of what a step told, in what the testing tools give.** Reasoned, 26 November 2026, in step 93
  ([`application-report-0.9.md`](records/application-report-0.9.md), point 6): a parent's `tell` is taken by the
  `update` that `make` composes, and leaves it as the child's state and commands, which a test reads where it reads the
  rest of the step ("Testing"). A list would be a fourth thing that each tool gives, made by the composed `update`
  beside the step that the engine takes (values 3 and 5), and would tie a test of the parent to the messages it sends
  rather than to what they did. _Reopen if_ what a child is told can leave nothing in its state or its commands that a
  test reads, or a test must tell apart two messages told that leave the same state.
- **`stateOf` refusing a state given that being told would change**, in place of telling each child once it is in the
  state given for it. Reasoned, 26 November 2026, in step 93: the check would rest on a child's `external` leaving an
  equal state when it is told again what its state holds, a premise of each program and false of one that counts what
  it is told, and on comparing states by `Equal`. Telling the child as a start does keeps "A child was last told what
  its parent's state gives" by construction, and a rule of the guide asking a test for such states was the last rung
  (value 2). _Reopen if_ a test must hold a child in a state that its declared `tell` would change.
- **A tilde as the peer range of Effect** (`~4.1.6`), with a release of the library at each minor of Effect. The range
  from 17 to 26 November 2026, which the owner kept on 23 November against a caret
  ([`premises-and-range.md`](records/premises-and-range.md)) and undid on 26 November. Reasoned, on a new fact:
  Effect's answers (Effect-TS/effect#10683, Effect-TS/effect#10878) left premises that it will not document, so the
  tilde would have meant following each release of Effect for good, and it kept no broken Effect out, since a patch
  may change what a minor may. The promises that rested on what Effect may change were narrowed instead, and the last
  one was given another design in step 106 ([`premises.md`](premises.md), "The rule"). _Reopen if_ a promise comes to
  rest on an open premise that no design avoids.
- **A check of the version of Effect by the library**, as it loads or as a program is made. Reasoned, 27 November 2026
  ([`application-report-0.10.md`](records/application-report-0.10.md), point 3): bun installs an Effect below the peer
  range with no warning, and two upgrades by coding agents ran so. The range is what a package manager enforces, as
  npm does, and the check would read Effect's version as the program runs, one more premise, to refuse an Effect on
  which the library's tests pass (4.1.5, in step 109). The changelog puts the entry of a peer range first instead.
  _Reopen if_ a program is found to misbehave, with no error, on an Effect below the range.
- **A child whose defect its parent hears**: a declaration under which a defect of the child's functions, of its
  commands or of its subscriptions drops that instance and tells the parent, which shows something else or starts the
  child again, while the run goes on. Reasoned, 2 December 2026, on no report. The engine could do it: a step that
  throws leaves the state as it was, and an instance already bounds the answers of a child. But a defect is a bug, and
  the run that dies of it is how the bug is loud ("Deciding" in [`AGENTS.md`](../AGENTS.md), value 1; "Running", "When
  a defect happens"): a parent that hears it and goes on hides it wherever its handler shows something else. Nor is
  the child the bound of the bug: what a child's `external` rules out rests on what its parent tells it, so the defect
  may be the parent's, whose state the run would keep. A failure that is no bug is a message already, since a command
  cannot fail, and a piece that must outlive the bug of another is a program with a run of its own. Reopened by the
  report of the entry below, whose piece its page tells, draws and waits for, so that no run of its own holds it, and
  left again on 5 December 2026: the assertions of that report are branches that their author writes, and such a
  branch takes a step, with the event that the parent waits for, so nothing need fall. What this form alone would hold
  is a throw that nobody foresaw, which says nothing of what is wrong, and there the run that dies is right. _Reopen
  if_ a user reports an application that a throw nobody foresaw took down, in a piece it could do without, where a
  run of its own could not hold that piece.
- **A third answer of a step, beside `reject` and `defect`, for a bug that a program can go on from.** Asked by the
  owner, as the user of an application, on 4 and 5 December 2026: a child that is a short choreography, three phases
  that timers end, told by its page when to start, and whose event the page waits for. Its `update` throws `defect`
  on a timer's message outside its phase, and its `external` on a start while it plays. Both are right to say a bug,
  since a `reject` would pass the tests and tell a reader that the message may arrive, and a bug in an animation then
  ends the run of the whole application. Weighed in step 144 of the roadmap, by a criterion reached with the owner:
  the library owns a concept only where something of the library reads it. A rejection is read by the composition,
  which makes one itself, by the testing tools and by `onIgnored`, and the engine, which calls `update`, must say
  what its throw does. How grave a bug is, is a policy of the application, which nothing of the library reads: the
  library gives it a mechanism at most. Two forms, and neither taken:
  - **An answer that throws, as `defect` does, and leaves its step untaken while the run goes on**, the bug given to
    an option of `run`. Reasoned. The engine could do it, since a step is all or nothing (`applyOne` in `engine.ts`).
    But a step left untaken in a piece that its page waits for, or whose view covers the screen, leaves the screen
    locked, where a crash would not (the owner's counterexample). So whether the program can go on rests on who waits
    for the piece and on what its view draws, which the branch does not see: one file would take one answer in one
    application, and the other in another. `reject` and `defect` are told apart by a cause, which the program knows
    alone, and this answer would be told from `defect` by what follows, which it does not.
  - **A step that carries the bug**: taken, to a state that its author knows to be right, as the choreography ended with
    its event, and with a report that the run gives to an option, and that the testing tools fail on. Spiked, on
    `fd258a6`, not kept: a program writes it today, since a report is a command. The branch returns the state, the event
    and a command that names the bug. The application gives the command's service, which the types ask for, where an
    option left out would have to end the run. A service of the tests that dies fails `rehearse` with a `ProgramDefect`
    in `'command'` whose `cause` is the bug, as "Testing tools" promises of `simulate` and `drive` too, and a test of
    `update` reads the command. A throw still ends the run. A field of a step for it would be a second way to say what a
    command says (value 3), one more list for `andThen`, the composition and each tool (value 5), and three promises
    worded again ("Running", "Guarantees", `docs/invariants.md`). "Rejections and defects" teaches the form of today
    instead, as an advice.
  - **Tried on two readers**, on 5 December 2026: each, with the draft of the page and no code, wrote the branches of
    three programs. Both wrote the command, its service and what it does in the tests from the page, and neither took
    the step where a form keeps what its user typed, nor for a message that may arrive. For a timer's answer outside its
    phase, in a choreography whose state is its phase alone, one took the step and one `defect`, and each called both
    defensible. So where the step applies is a judgment, which an advice may leave to its reader, and an answer of the
    API may not: it would have no rule that a user applies at a branch.
  - Left on the way: an option of `run` alone that decides for each defect of a step, the program unchanged, since
    an application cannot tell the defects apart but by `on` or the text of a reason, and going on is worse than
    dying where the message lost was a fact, as a command's answer, where the bug shows that the state was wrong
    already, and where the message lost was to stop something; a defect given to `update` as a message of the root,
    which an application of the owner's had before the library was a package and dropped on 15 October 2026, since
    one handler for every defect knows neither the piece nor a state to go to, and a throw that nobody foresaw went
    on too, with no test failing; and `reject` with an `onIgnored` that reports by `origin`, which hides the bug from
    the tests and from the reader.

  A function that returns no step, as `makeModel`, `output` or `subscriptions`, can carry no command, and that is no
  gap known: it is given the state alone, so its assertion says that a state cannot be. That state is the current one
  already, made by an earlier step, so the branch knows no state that is right, and nothing it returns would change
  it. Of the 24 `defect`s of the examples, one is of this kind (`examples/school/school.ts`). _Reopen if_ a user
  reports a bug to go on from in such a function all the same, or an application whose report was lost because it
  was a command: a run that ended before the command started.
- **The jobs that waited offered before the fiber of effects is forked**, so that one fiber does every job, and the
  effects of the first state still start on the stack of whoever forks `run`. Spiked, 2 December 2026, on `e89b794`,
  not kept, beside the form that step 137 of the roadmap took, which forks first: `test` (1243) and `interleavings`
  (25) passed with no test changed. Not taken: the first effects start there only because a `Queue.take` on a queue
  that holds values takes them without yielding, which [`store-and-effects.md`](records/store-and-effects.md) saw,
  and Effect does not document, and four tests of `start.test.ts` would rest on it. Forked first, the effects of the
  first state start as those of every later state do, and nothing rests on when. _Reopen if_ Effect documents that
  such a take does not yield, and a program is found that needs its first effects started as `run` is forked.
- **Code written twice in `src/`, made one.** Weighed on 23 December 2026, over what a search of clones and a reading
  found. The check that an instance is still the one there, in three places of `compose.ts`, and the value of a `Turn`,
  read in two: a few lines each, in the code that two models and the histories agree on. How a handler is called, by
  `hear` and by `messagesSentBy`: a property holds the two alike. What a call fails with after a defect, in
  `Stage.deadOr` and in the `model` of `drive`: five lines. The type `Needed`: a copy made for the declarations of a
  consumer. The rest is signatures. _Reopen if_ a bug is found in one copy that another has not.
- **A child alone kept as children by id of one id**, so that `reconcile` in `compose.ts` has one body, as `sync`
  already reads a child alone as the one id `undefined`. Proposed by the weighing of 2 December 2026, of what the
  code could share for a promise or an invariant given up, and rejected the same day, reasoned, and weighed again
  once the owner said that a break was no obstacle. `makeParent` forks on the kind of a child in eleven places. Six
  are of shapes that a user writes or reads, and are right to differ: a child alone has no `id` in its messages nor
  in its defects, none in its handler of `onEvent`, none in what reads its model and its output, one state in
  `stateOf`, and a boolean for `listening`. Five are of how a child is kept: three of one line (`entryAt`, `putAt`,
  `empty`), one in `sync`, and `reconcile`, two short bodies whose rules differ, since an id listed twice, and a
  listing skipped by its identity, are of the children by id alone. One form would save some twenty lines of 480,
  and `Kept`, which is exported, would say `HashMap<undefined, Instance>` where an `Option` says that the child is
  there or not (`AGENTS.md`, value 2: a type holds only what can be given). _Reopen if_ a bug is found in one body
  that the other does not have.
- **A subscription's source told whether its key is current**, as an `isActive()` given to `listen`. Reasoned,
  8 December 2026, from a user's report of an application on Android. The platform asks at each press of the back
  button whether the app takes it, and wants the answer as its listener returns. The application listed a key while
  something took a press, as "Subscriptions" showed, and its source answered by whether its subscription ran. The
  state is ahead of its effects, so the answer was of an older state on both sides of a change of the key: a press
  taken and dropped once the key was gone, and a press refused, which left the app, once the key was there. The
  reading closes the first side only. On the second nothing listens yet, so the press would need a way in that is no
  subscription's, or a buffer. The `App` answers both, for the plain code that starts the program: `model()` reads
  the current state, and `dispatch` applies its message before it returns. _Reopen if_ a source must answer by the
  state where no code can hold the `App`.
- **A hook called in the step as a key comes and goes**, so that a source of the platform's is held and released in
  the call that changed the state. Reasoned, 8 December 2026, from the same report: a second kind of subscription,
  whose code acts inside a step, for what a listener of the `App` does already, told of each new state in the call
  that made it (`AGENTS.md`, value 3: a thing is done one way). Weighed again, 23 December 2026, after the drag of
  `volume`: the view hears that drag from its first move, and a hook would hear no more than a listener of the `App`
  does, the rest of the event that changed the state included. _Reopen if_ a listener of the `App` cannot do what the
  hook would.

## The API

- **A check of the names in `program<{ … }>()` and `Program<{ … }>`.** Added and removed on 17 November 2026
  (`738f49c`): a misspelled name is a name not given, and the check kept none of the three rules of the types, for two
  twin markers. _Reopen if_ a misspelled name can make a broken program compile.
- **Checks of the names of the children of `withChildren`**: a name written as a number, a symbol or `__proto__`, a
  union of objects of children, and an optional child, each refused by the types. Added by three reviews
  (`73aeb05`, `a9c9747`, `c074855`) and removed on 27 November 2026, reasoned, by the owner's rule of that day
  ("What the library owes, and to whom" in `AGENTS.md`): no page shows any of the five, and none was met by use. Of
  the five, the optional child spread in by a condition, `{ ...(flag ? { b: … } : {}) }`, is the one a user is
  likeliest to write: it compiles, and its `makeModel` throws where the flag is off. A child that is there by a
  condition is declared with `childWhen`. _Reopen if_ a user reports one of the five.
- **Checks of a program that `make` does not make, and of a wide tag**: a child written as an object, checked as a
  program of the types read back from it (`CheckedChild`); an own message, command or key whose tag is `string`, a
  template or `unknown`, refused beside a child; and the sentences that said that the types refuse a `new`,
  an `extends` or an object written as a `Child`, a `ChildById` or a defect. Removed on 27 November 2026 by the same
  rule: a program is made by `make`, and each check served only a form that no page shows. The classes stay opaque, as
  their shape makes them. _Reopen if_ a user reports one of these forms.
- **Checks that hold for a type parameter**, so that a function over any program declares it a child. Probed with
  `tsc`, 17 November 2026: a rule "exactly when" over a deferred conditional accepts nothing, and making it hold would
  rework every reader of `Program`. Such a function is an overload over erased types ("Composition"). _Reopen if_ a
  library of components over this one needs such functions often.
- **`DeclareChild<State>` in place of `DeclareChild<T>`**, and the same for its kin. Spiked, 18 November 2026: the types
  are the same, but a state written `Readonly<{ … }>` loses its name in the declarations, and the smoke test's count
  failed. Moot since step 115: the functions are of the package, their state a type parameter of each call, and
  `DeclareChild` takes no type argument. A child declared apart, whose options annotate a state written
  `Readonly<{ … }>`, still spells it out in the declarations (the smoke test's `children`). _Reopen if_ TypeScript
  keeps the name of an alias of an alias when it prints it.
- **`attempt`**, an effect that may fail as an execution with a message for each outcome. Removed in 0.7.0
  (`775f140`) by "A function earns its place" (`AGENTS.md`): it named `Effect.match` and `Effect.asSome`. _Reopen if_
  it does what they cannot.
- **`write`, `isRejected` and `raise`.** Removed in 0.8.0 by the same rule: names over the literal of a write, over
  `=== reject` and over the step `{ state, events: [event] }`, which `tsc` narrows and checks as they did. _Reopen if_
  one comes to do what the literal or the operator cannot.
- **An export that reports the crash of a run**, as `onCrash(run, report)`, for `Host` and the examples to go through.
  Reasoned in step 162, 23 December 2026. The fact was a bug: from 12 November 2026 the examples, "Running" and the
  tutorial reported with `Effect.tapCause`, which does not run for a defect that the run meets as it is stopped. By "A
  function earns its place" it is a name over `Effect.onErrorIf`, given `Cause.hasInterruptsOnly`: that a cause of
  interruptions alone is no crash is Effect's rule, which `Runtime.makeRunMain` and `FiberSet` apply. An application
  writes it once, where it starts its program. `Host` could not use it: it reads the exit of the fiber that `fork`
  returns, which holds what `fork` adds around the run, and not the run. The ten copies of the examples are one
  function, `logCrash` of `examples/crash.ts`, which "Running" shows and `test/guide.test.ts` tests. _Reopen if_ a user
  loses a crash with a report of their own, or a run's cause comes to say a stop otherwise than Effect does.
- **A dispatch as an `Effect` that completes synchronously.** Reasoned, refused by the owner on 20 November 2026
  ([`synchronous-dispatch.md`](records/synchronous-dispatch.md), E2): an `Effect.runSync` and a fiber for each event
  from a plain callback, and a type that reads as a step that may wait. _Reopen if_ a dispatch may wait.
- **`onClick` and `onPress` in the bridges.** Removed on 20 November 2026 by "A function earns its place"
  ([`synchronous-dispatch.md`](records/synchronous-dispatch.md), B2): names over a call a handler writes as it is.
  _Reopen if_ one does what a handler that calls `dispatch` cannot.
- **`subscriptions` optional on a program's type, with a public `subscriptionsOf`**, as from 0.4.0 to 0.7. Decided on
  18 November 2026: `make` is the one place where a config without them means listening to nothing; the `?` taken off
  broke only the library's own tests. _Reopen if_ a program cannot be written with `subscriptions`, or a test has no
  other way to read what it listens to.
- **Checking a program's external messages in `make`.** Spiked on 17 November 2026, with a second opinion: in the
  compiler's first pass the check breaks valid parents, and the form that holds only moves an error at the cost of a
  type parameter in every hover. Parts of it were taken, then went with external messages as a function of their own
  ([`external-handler.md`](records/external-handler.md)): moot since 20 November 2026.
- **An error at `make` for a `runCommand` that returns `any`.** Reasoned, 17 November 2026: services read as `unknown`
  close it for `any` and `unknown` alike; an `any` given by hand is TypeScript's own escape. _Reopen if_ one can be told
  from a program that needs no services.
- **`satisfies Program<…>` as the way to write a program without children.** Reasoned, 17 November 2026: `satisfies`
  leaves the literal its own type, which loses what its pieces do not show, and a second way to write a program
  confuses. _Reopen if_ a program that `make` cannot express is written that way.
- **`make` as `program` itself**, a call that names the types and takes the pieces. Reasoned, 17 November 2026:
  TypeScript infers no type arguments once one is given, so `make<T>()(config)` would come back under another name.
  The same reasoning kept `child` and `childById` in what `program<T>()` returns, so that their options knew the
  parent's state; step 115 probed it, found that in the call of `withChildren` they read that state from the type that
  `withChildren` expects, and made them functions of the package. _Reopen if_ TypeScript infers the type arguments a
  call does not give (microsoft/TypeScript#26242).
- **A second function beside `program` for a parent, `parent<T>()` or `parentProgram<T>()`**, while `child`,
  `childWhen` and `childById` are functions of the package. Weighed with the owner in the review of 27 November 2026,
  and decided in step 115: it would take the same types by the same signature. A program and a parent differ by their
  children, and the API forks there, at `withChildren`. _Reopen if_ a parent must name a type that a program without
  children cannot.
- **The functions that declare children given to a callback, `withChildren(({ child }) => ({ … }))`.** Probed in the
  review of 27 November 2026, with TypeScript 5.9, 6.0 and 7.0: it holds, with the state, the messages and the model
  of `examples/pages` the very same and the tags of a `tell` kept, and children declared apart are read from
  `ParentMaker<T, infer C>`. Decided in step 115: it is a callback for what an import does. _Reopen if_ the state no
  longer reaches the options of a child declared in the call of `withChildren`.
- **The children in the call that names the types, `program<T>(children)`.** Reasoned in the review of 27 November
  2026: TypeScript infers no type argument once one is given (microsoft/TypeScript#26242), so the children fall to
  their constraint, and lose their names. _Reopen if_ TypeScript infers the type arguments a call does not give.
- **The children and the pieces in one call, as two arguments.** Probed in the review of 27 November 2026: the children
  fall to their constraint there too, as in `program<T>(children)`. _Reopen if_ TypeScript infers one argument's type
  before it types the other's functions.
- **`program` as the name of `withChildren`, and `children` as another.** Weighed in the review of 27 November 2026:
  `program` would be one word for two signatures, which a module that imports `program` cannot destructure; and
  `children` is the word of what a parent's pieces take last. _Reopen if_ another word is found that says what takes
  the children and names no other concept.
- **A parent's children declared in the call of `make`.** Spiked, 22 November 2026 (`spike/tell-matrix.ts` on
  `spike/kept-children`), with TypeScript 5.9, 6.0 and 7.0: the literals of a `tell` lose their tags, and each needs
  `as const`. The owner chose `withChildren(children).make(config)`
  ([`kept-children.md`](records/kept-children.md), "Decided, under the store"). _Reopen if_ TypeScript keeps the literal
  types of a return inferred against a contextual type that holds a type parameter being inferred.
- **A child alone, always there or not, declared by one function, and children by id by overloads.** Spiked in steps
  111 and 114, 27 November 2026, with TypeScript 5.9, 6.0 and 7.0. One `child`, whose form is read from what `there`
  returns, types options of either form, or that may be `undefined`, as a child that may not be there, and runs it as
  one always there. Its overloads print the error of the last one, at the option of the other form, and a last
  overload whose result is no child is a refusal at `withChildren`. Step 114 gave each form of a child alone a
  function, `child` and `childWhen`, read by the run from the function called. Under a conditional type of the two
  forms of `childById`, the `Id` of `ids` did not reach a `listening` that took the id; step 130, once `listening`
  took none (below), made `childById` that conditional over `P` alone. _Reopen if_ the run can tell the form of a
  child from the types of its declaration, or TypeScript reports a failed overloaded call against the overload meant.
- **A piece or an option that a program does not take, typed by the rule that refuses it**: `update?:` typed
  `{ "a program has an update only where its types name messages": never }`, and so for 13 more members of `make` and
  of the declarations of a child (`Refused` of `compose.ts`), and the `flags` of `FlagsOption<never>`. Chosen in step
  114 by value 2 as it read then, that a refusal by the types says what to write instead, and removed in step 131,
  2 December 2026, after the owner's report as a user of 1 December: an editor offered each member, and each was an
  error once written. Value 2 was written again that day: a type holds only what can be given. The compiler refuses
  such a member as a property that does not exist, in an object written in place, the one form the guide shows, and
  the doc comment says what to write. The cost: a program that gives `update` and names no `message` is told that
  `update` does not exist, not to name its messages; options that are no literal are not refused. _Reopen if_ a user
  writes a piece or an option that the compiler's error and the doc comment did not tell them how to fix, or
  TypeScript stops refusing a property too many in an object written in place.
- **A `listening` of children by id that takes the id, `(state, id) => boolean`, or one boolean for all of them.** The
  first was the form until step 130, 2 December 2026. TypeScript types the functions of an object in the order they
  are written, and fixes a type parameter at the first that takes it as a parameter: a `listening` written before
  `ids` or `flags` did not compile, which the owner met as a user on 1 December 2026. Step 130 made `listening` list
  the ids that listen, `(state) => Iterable<Id>`, probed with TypeScript 5.9, 6.0 and 7.0 in both orders, and gave
  `childById` the plain errors of the compiler. The second, `(state) => boolean`, loses a row that listens alone.
  Measured on 2 December 2026, on `subscriptions` over 2,000 states that each change one row, in a script not kept:
  at 1,000 and 10,000 rows, half of them listening, a list that the state keeps costs 27 µs and 354 µs a state,
  where `(state, id) => id % 2 === 0` cost 37 µs and 401 µs; a list made at each state 30 µs and 395 µs; every id
  listed 60 µs and 708 µs, where `() => true` cost 56 µs and 487 µs, and no `listening` costs as before. Ids listed
  told apart by `Equal`, in a set kept for each list, cost 174 µs and 2.5 ms for a list made at each state: an id
  listed twice lists its keys twice, which the run counts once. _Reopen if_ TypeScript infers a type parameter from a later
  function of an object before it types an earlier one that takes it.
- **`childById` with one list for every program**: `ids`, and `flags: (state, id) => FlagsOf<P>`, required exactly
  when the program has flags, in place of the two lists and `ByIdForm`, so that `flags` has in `childById` the form it
  has in `child`. Probed in the review of 27 November 2026, with a signature declared and no body, with TypeScript 5.9,
  6.0 and 7.0: the types hold, as the `Id` inferred from `ids` alone types the `id` of `listening` and of `flags`.
  Measured on 27 November 2026, on the loop of `reconcile` in a script not kept, for a step of the parent's own that
  changes no child. With the rows in an array, as the guide keeps them, a `flags` that finds its row by id costs
  0.6 ms at 1,000 children and 59 ms at 10,000, where today's list, mapped from that array, costs 0.15 ms and 1.8 ms.
  With the rows in a `HashMap` it costs 0.09 ms and 1.2 ms, at every step: a list of pairs that the state keeps is
  skipped by its identity, and flags read at each id never are, as the id of a declared `tell` (below). The form
  would make the slow program the one that reads best, and break each program with flags by id, for a word that
  already says in `childById` what it says in `child` ("What `child` and `childById` take, mirrored in what they
  make", below). _Reopen if_ programs with flags by id are found to keep their rows by id, in a `HashMap` or a record,
  and to build the list of pairs for the library alone.
- **External messages answered by `update`**, so that a program has one function of its messages. Reasoned, 20
  November 2026 ([`external-handler.md`](records/external-handler.md)), and weighed again in step 61, by the values: a
  `tell` that `update` may reject ends in silence, or `reject` comes to mean a defect there (values 1 and 2), where
  `external` costs a second function for the message that a view and a parent both send. _Reopen if_ a program must
  refuse what its parent tells it, and neither its state nor an event can say so.
- **A message that a declaration routes down a chain of children, and an external message that a child refuses**: a
  `reject` in `external`, or a defect of the library's where a child is told what its output did not ask for. Asked by
  an application on 27 November 2026 ([`application-report-0.10.md`](records/application-report-0.10.md), point 6),
  whose back button goes down two levels. Reasoned. Which child takes a message, and before which other, is the logic
  of each parent, in one line of its `external` and one of its `output`, and the library knows no tie between an
  output and an external message. A `reject` would take back the step of the parent that told, as the entry above
  says, and would make silent what only a bug brings, where the child's `defect` is loud. _Reopen if_ a child must
  refuse what it is told in a state that its parent could not read from its output.
- **A list of ids that refuses a string.** A string is an `Iterable<string>`: where the ids are strings,
  `listening: (state) => state.focused`, meant for one row, compiles, and lists the rows whose ids are the characters
  of that id, as an `ids` given one string lists a row for each of its characters. A lead of step 130, weighed on
  2 December 2026, reasoned. What the run does is defined, so value 2 owes the mistake no refusal: it is the user's own
  bug, and shows as the program is first tried, in rows that do not listen. The types could refuse it only by a member
  that no program gives, on the `Iterable<Id>` of `ids` and of `listening` (a `charAt?: never`): it would print in the
  declarations of both, and its error would name a method of `String`, not the option or its rule. _Reopen if_ a user
  gives one id where a list is taken, and finds the cause late.
- **A child's subscriptions paused by an external message, in place of `listening`.** Reasoned, 24 November 2026, in
  step 61: the two would do one job, but a parent says from its own state when a child listens, as it says when the
  child is there, and each child that can be hidden would keep a state and an external message for it. _Reopen if_ a
  child must know that it does not listen, as one that waits for an end that its subscription sends.
- **A value of its parent that a child reads**, the mirror of `output`: the child names its type, and its `update`,
  `external`, `makeModel`, `subscriptions` and `output` take the value last. Spiked in the engine, 25 November 2026
  (`examples/cart/given.ts` on `spike/condition-down`; [`condition-down.md`](records/condition-down.md)), and reasoned
  for the rest. A child that reads cannot answer a change with a step, so one that must is told by hand again, and a
  condition goes down two ways. It leaves no copy and costs least, for a name in `program`, a parameter on five
  pieces, an option in `start` and in three tools, every reader of a program's types written again, and a program
  that no longer runs alone. A `tell` declared from the parent's state was taken instead. _Reopen if_ a condition is
  found that a child cannot keep a copy of, as one too large to tell each child, or a child must read it in its
  `init`.
- **A first step that tells its children.** Left in step 34 as what could be added with no break, and spiked on 25
  November 2026, in two lines of the engine (`examples/cart/init-tells.ts` on `spike/condition-down`): of the three
  rules of a condition handed down by hand, it removes the first value kept apart, which the declared `tell` removes
  with the other two. _Reopen if_ a parent must tell a child a moment as the program starts, which neither the
  child's flags nor a declared `tell` can say.
- **A declared `tell` that takes the id of a child, and what a child was last told kept in its instance.** Spiked, 25
  November 2026 ([`condition-down.md`](records/condition-down.md)). With the id, a step of the parent's own that
  changes nothing costs a call and a comparison for each child: 1 ms at 10,000 children with a constant, 9 ms with a
  literal, where one value for the children of a declaration costs 0.6 µs to 2.4 µs. Kept in each instance and
  compared at each step, what was told also set right a state that another program made, as one saved under an older
  `tell` and given back as `init`, at that same cost for each step: the call that tells keeps what it told, adds
  nothing to the state, and leaves such a state as it is until the value changes. A condition of each child, as which
  row is chosen, is told by hand. _Reopen if_ such a condition is handed down by hand in an application and its
  telling is found wrong where its tests pass, or a state saved under another `tell` is found to mislead a program.
- **`forEach`**, the n-ary `andThen`. Removed with the store, 22 November 2026: a parent lists what it tells in one
  `tell`, which `Arr.map` makes. `andThen` stays, the one place where two steps combine. _Reopen if_ a program must
  fold steps over items that each read the state before, and `andThen` in a reduce does not read well.
- **`andThen` over a `Transition`**, which would pass `reject` through, so that a program's `update` could chain the
  `update`s of two concerns. Weighed in step 68, 25 November 2026, on a copy of `stocktake` split into modules by
  concern, not kept: no chain was needed, since the concern that owns a message decides once whether it applies, and
  asks the others for a `Step` ("Structuring a program", "Splitting a program"). A second step that may reject would
  decide the same message twice, and `own === reject ? reject : andThen(own, next)` writes it where it is meant.
  _Reopen if_ a program shows a message that two concerns must each be able to reject.
- **A child's `key` that says whether the child is there**, beside `there`. Weighed in step 34, 22 November 2026: two
  functions would say one thing. _Reopen if_ a child there and one not need a key from one function, in a way `there`
  cannot say.
- **The last listing of children by id kept in the state**, for the shortcut of the reconciliation. Measured, 22
  November 2026: the same object from `ids` already skips it, at 0.2 µs, where 1000 children cost 154 µs without.
  Reopened in step 156, 22 December 2026: the one form of `flags` that the guide shows, `state.rows.map(…)`, makes its
  list anew at each call, and never met the shortcut. Measured again, alone on the machine, on Bun 1.4.5 and on Node 26
  (`tools/bench/children.ts`): a step of the parent's own cost 125 µs and 138 µs for 1000 rows, and one that tells each
  of 1000 rows, each answering with an event that changes the own state, 125 ms and 146 ms, where the same list kept in
  the state costs 1 ms. That is less than the hunt's 1030 ms, so no change was weighed too, and not taken: five parts in
  six of the cost were a map that held what the one before held. Taken: the two lists are read item by item before any
  map is built (`sameListing` in `compose.ts`), and the very same ids with the very same flags, by `Object.is`, skip it,
  for 22 µs and 18 µs a step, and 25 ms and 24 ms where each row answers. Read by `Equal` instead, flags made anew at each
  call, as `examples/school/course.ts` has, cost more on Node than the map did, 1069 ms against 665 ms, and less on Bun,
  285 ms against 353 ms: such flags, and ids made anew, go to the map as before, and gain nothing. The listing kept
  would save one of the two calls of `flags` that are left to each step, for a field of the state. Two more were
  weighed. A `Proxy` of the own state, which would tell the fields that `flags` reads: a premise more, and a function of
  the program given what is not its state. An option that names what the list is made of: a rule that nothing checks.
  What is left is the program's own: `flags` is called for each step, so a step for each row costs rows times rows, 86
  ms and 71 ms for 2000 rows. _Reopen if_ a user's program meets the cost of a list made anew, at a step or at a step
  for each row, or of flags made anew.
- **Handlers of `update` by the case of the state.** Reasoned, 22 November 2026: `update` would no longer be one
  function a test calls with any message in any state, and the number of an instance and the state machine hold what it
  was for ([`kept-children.md`](records/kept-children.md), "What was not taken from the second opinion"). _Reopen if_
  an answer reaches, inside one program, a state its `update` cannot tell from the one that asked.
- **`renderToString`, a first frame for server-side rendering.** Reasoned, 16 November 2026, with a second opinion: the
  first model is data a program gives (`program.makeModel(program.init.state)`), and a server now calls `start` and
  reads the handle. _Reopen if_ a server needs the state after the commands of `init` have answered.
- **Offers as tokens, checked against `update`.** Shipped in 0.3.0 (`ae4661b`), removed in 0.6.0 (`3c3fdf9`): every
  page carried rules for a bug that leaves the state unchanged and the property tests find. _Reopen if_ such a bug is
  found in an application, and neither the property tests nor `dispatchViolations` find it.
- **An offer that asks `update`, and is an `Option`.** Reasoned, 22 November 2026: a model has cases and an `Option`
  two, it holds nothing by construction, it hides a rejection by mistake that `Rejected` finds today, it costs a call
  of `update` per message of each model, it can die in `makeModel`, and it is three lines over `update` and `reject`.
  A condition is a case of the state, or one function of it that `update` and `makeModel` both call. _Reopen if_ a
  control is shown in a state where `update` rejects its message, and no test with `dispatchViolations` finds it.
- **`describeKey`, an option for how a key appears in the logs and in a `ProgramDefect`.** Reasoned, 13 and 14 November
  2026, with a second opinion: a key is the identity its author chose, and reporting is the job of whoever runs the
  program. The guide says that what must stay private goes in a service. _Reopen if_ a program needs a key that must
  hold private data.
- **Input through a subscription**, a keystroke sent through a key in place of a dispatch. Reasoned, November 2026
  ([`declared-inputs.md`](records/declared-inputs.md), "What was proposed"): typed-then-Save would rest on scheduling,
  a typed message would be checked by nothing, a key that goes away drops what it sent, and the renderer would feed the
  run by a service. _Reopen if_ a renderer cannot call a dispatch from the callback where the user types.
- **What reaches `update`, declared as data.** Spiked three times on 14 November 2026, suspended, and rejected by the
  owner on 23 November 2026 ([`declared-inputs.md`](records/declared-inputs.md), "Weighed again"): its aims were reached
  otherwise, and the rest would rewrite every program. _Reopen if_ a key's message or a command's answer that `update`
  rejects is found in an application, and no test the tools allow finds it.
- **A subscription that declares what it sends.** Parked on 15 November 2026, rejected by the owner on 23 November: a
  type of the library's own where `Subscription` is Effect's. A test lists what each key sends, a function of the type
  of the keys ([`bounce`](../examples/bounce/bounce.test.ts)). _Reopen if_ a key's message that `update` rejects, or
  that does nothing, is found in an application, and such a test does not find it.
- **A value that an element reports, declared in `make` with the message made of it.** Reasoned, 23 November 2026: it
  holds nothing the held message does not, for a third way to send. _Reopen if_ a model cannot hold such a message as
  data, or a view cannot fill it without building the rest.
- **A write, then a message, as the advised way for a fact that comes with a value.** Advised from 22 November 2026,
  while the library had inputs, dropped on the 23rd for a message the model holds without its value
  ([`value-in-message.md`](records/value-in-message.md), "Decided"): two steps per fact, and a view that forgot the
  write compiled. _Reopen if_ a held message cannot be filled with what the element gives.
- **An input declared in `make`, whose writes the library stores**, with its forms: a `Field` with a revision, the
  replacements of whoever steps declared, a bare optic, an exported `byId` optic, a value changed as it is stored, a
  condition on the declaration, handles of the inputs in `makeModel`, a lock derived from the model, a `set` free to
  change the state, a place as an optic alone, and the form's place kept while it saves with its writes `withheld`
  (14 to 22 November 2026: [`registers.md`](records/registers.md), [`stored-form.md`](records/stored-form.md),
  [`application-report.md`](records/application-report.md)). Shipped in 0.8.0, removed on 25 November 2026, as step 61
  decided ([`decisions-weighed.md`](records/decisions-weighed.md), point 4): it did by a second concept what a message
  that the model holds without its value does, with a place declared in `make`, a write that no model held, a rule of
  `set` that nothing checked, and a tool for that rule. What is typed is a message of the program, as a click is, and
  `update` decides what it does. _Reopen if_ a value of an element is found that a held message cannot carry, or
  programs lose what is typed where their tests with `dispatchViolations` pass.
- **A parent that reads its children's inputs; a parent's `update` given its children's models; a write into a child's
  input that raises an event**, the first and the last while the library had inputs. Reasoned, 16 November 2026, and
  weighed again on 22 November when `output` was taken ([`kept-children.md`](records/kept-children.md), "A value that a
  parent reads"): a parent gets no child's state, a model has one reader, and a parent keeps no copy. A value the user
  writes belongs to the program whose rules use it ("Structuring a program"); what a parent must read of a child is its
  `output`. _Reopen if_ a value the parent must read can be neither a message of its own, by id or not, that `update`
  stores in its state, nor a child's `output`.
- **An entry of each input in the model, which a view wrote through**, while the library had inputs. Spiked on 20
  November 2026 (`17534ff` on `claude/spike-input-in-model`), rejected by the owner
  ([`input-in-the-model.md`](records/input-in-the-model.md)): it bought what the tests found already, cost a type of
  the library's in every model, and closed neither a write built by hand nor the route above the program. Weighed again
  in step 61, 24 November 2026, as plain data, the write without its value, given to `makeModel`: left, since a message
  of the program held without its value is that data with no declaration, which took the inputs' place on 25 November
  ([`decisions-weighed.md`](records/decisions-weighed.md)). _Reopen if_ a view sends a value its model does not hold
  for that element, where its program's tests pass.
- **The wrapping of a child's message as a public, or an internal, function.** Reasoned with a probe of `tsc`, 15
  November 2026 ([`boundary.md`](records/boundary.md), "A question"): the compiler already refuses a wrong name, id or
  message in a literal; the one check it adds is a stray `id` on a literal that is not fresh. Asked again on 27
  November 2026, for a test's messages that name an instance
  ([`application-report-0.10.md`](records/application-report-0.10.md), point 7), with no new fact: the literal is
  `{ _tag, instance, message }`, and a message for a child that is not there names no instance. _Reopen if_ a tool must
  lift a child's message with no type to lean on, or the stray `id` is found in an application's tests.
- **Every message of a child's view bound to its instance**, so that `forwardTo` always takes the number, a message
  has one form, and the rule of ids that are never reused goes. Reasoned, 26 November 2026, in step 92
  ([`instance-in-view.md`](records/instance-in-view.md)), by the values: it is the form of a command's answer (value
  4), and one way to send (value 3). But every parent would hold a number for each child in its model, and every test
  would name instances in the messages that it writes and in its `candidates`, where a message that names none says
  what such a test means: the child that is there. And it would not close the case that only a key of the renderer
  closes, a tap that runs a handler of the latest draw. The number is given where the view may be older than the
  state. _Reopen if_ a message that names no instance reaches a child started again in an application whose renderer
  draws each state before the next event, or the tests come to name an instance without its number.
- **The number of an instance as a parameter of `forwardTo`**, after the id, `forwardTo(dispatch, 'Row', id,
  instance)`, or in an object of options; **an address that `makeModel` reads whole**, `children.X.address()`; and
  **the number read in `update`, `external`, `onEvent` and `output`**. Reasoned, in the same step. `forwardTo` is given
  no program, so at run time it cannot tell an instance from an id: `forwardTo(dispatch, 'Clock', 3)` from
  `forwardTo(dispatch, 'Row', 3)`. An object in place of the name, `{ _tag, id, instance }`, says which it is, and is
  the child's message without its `message`, which a test's reader writes too. An address would be a new word for the
  number, the name and the id together, where a view needs the number alone as a key. A step that read the number
  would make two states that differ in their numbers alone behave apart. _Reopen if_ a view is found to pair a
  child's model with another child's name, which an address would refuse, or a step must tell one start from another.
- **A reading of a child that may not be there which throws where it is not**, a `CompositionDefect` as for an id that
  is not listed, **and one reading of its model, its output and its instance**. Asked by an application on 27 November
  2026 ([`application-report-0.10.md`](records/application-report-0.10.md), point 5). Reasoned. The first would give
  the three kinds of children one form of reading, and take from a parent the defect that it writes where a case of
  its state goes with the child. But it would compile and then die where the `Option` refuses, against the second
  rule of the types of a program (`AGENTS.md`, "What belongs here"): a child by id throws only because no type lists
  its ids. The second is `Opt.all`, and would be a name over Effect's combinator. _Reopen if_ TypeScript comes to
  narrow what `children` gives by the case of the state that `there` reads, or parents are found to write that defect
  at most of their readings.
- **Following a string in a child's wrapping, in the default description of a message.** Reasoned, 15 November 2026:
  `describeByTag` meets a program's own values, and would name its text, where only tags are named. _Reopen if_ a
  wrapping the describer can tell from a program's own value comes for another reason.
- **`forwardTo` dual.** Spiked, 16 November 2026, uncommitted: the overloads made the errors of the common form worse,
  for one nesting. _Reopen if_ `dual`, or TypeScript, reports a failed overloaded call against the overload meant.
- **Other names for `forwardTo`** (`dispatchTo`, `dispatchOf`, `dispatchFor`, `childDispatch`, `tagged`, `wrapAs`).
  Reasoned, 16 November 2026, with a second opinion: `forwardTo` reads as it works, as Elm's `Signal.forwardTo` did.
  _Reopen if_ a reader of the guide finds it misleading.
- **Other names for `childById` and `inputById`** (`each`, `eachInput`, `eachChild`, one `each` for both). Reasoned,
  17 November 2026: the four names make a grid, the noun what and the suffix how. _Reopen if_ a reader finds `ById`
  misleading.
- **Other names for `simulate`, `rehearse` and `drive`**, and one form for `Driver` and `Rehearsal`. Reasoned, 24
  November 2026, in step 59 ([`api-review.md`](records/api-review.md)): `perform` beside `rehearse`, or a name that
  says the difference (`applyAllAnswered`), trades one metaphor for another, or a word for a phrase, at some 300
  calls, and `drive` is the word of testing tools for acting on a running application as its user. Their form tells
  them apart: two fold messages, two play a scenario. `Drive`, for `Driver`, would hide the tool in a scenario that
  names its parameter so. _Reopen if_ a reader of the guide takes one tool for another by its name.
- **`onRejected`, for `onIgnored`.** Reasoned, in the same step: `update` rejects, and the run ignores what it
  rejects, as it applies what `update` accepts, so each option is named by what the run did. In a testing tool the two
  words part: a rejected message is ignored, or fails the test. And `Rejected` is the type of `reject`. _Reopen if_ a
  reader looks for the option under `reject`, and the glossary's line on what is ignored does not lead there.
- **`model` for `makeModel`, and `keys` for `subscriptions`**, so that each piece reads as `output` and `listen` do.
  Reasoned, in the same step: a model is made, and kept by the identity of its state, where an output is read;
  `subscriptions` is Elm's word for what a state listens to, and its keys are how it says it; and `makeModel` is in
  every program, and in 735 lines of the repository. _Reopen if_ a reader takes either piece for something else.
- **A second entry of the package for the types that only signatures name** (`ProgramMaker`, `DeclareChild` and their
  kin). Spiked, 24 November 2026, with TypeScript 7.0.2, on a package of two entries, outside git: a declaration that
  needs such a type, in a file that imports the first entry alone, fails under `bundler` (TS2883), and names a path
  inside the package under `nodenext`. They stay in `.`, last in the reference, in a group of their own. _Reopen if_
  TypeScript names a type through an entry that the file does not import.
- **The types of the functions of `program` written in place**, with no name for `MakeProgram`, `MakeParent` and the
  five `Declare…`, to leave two exports of nine. Spiked, in the same step and the same way, on a copy of `src/`: a
  module that exports `child` or `make` then spells out the types of `compose.ts` in its declarations, and the smoke
  test counted its consumer's state spelled out 80 times with `make` written in place, where it counts 14. _Reopen
  if_ a declaration comes to print such a function without spelling out its types.
- **A group of the reference for each concept**, as the comments of `src/index.ts` sort the exports. Reasoned, in the
  same step: a tag on each of 84 exports, kept by hand with nothing to check it, for a page that a reader reaches
  after the guide, which sorts the concepts already. One group is kept, for what no program writes. _Reopen if_ a
  reader cannot find an export in the reference by its kind, or a tool reads the groups from the index.
- **Another name for `Field`**, the type that reads one name of `program<{ … }>`, since a state has fields too.
  Reasoned, in the same step: both are the field of an object type, so it is one concept; no program writes it, and
  the reference lists it among the types of the signatures; and some 100 lines of `src/`, of the reports and of the
  mutations hold it. _Reopen if_ a user comes to write it, or the guide names a concept of its own a field.
- **Other names for `run` and `runAll` of a `Rehearsal`**, since the run of the glossary is what `start` gives.
  Reasoned, in the same step, within value 3 of "Deciding": "one word for each concept" won over "one concept for
  each word". A command is run, in the guide and in `runCommand`, so `execute` or `perform` would give that concept a
  second word, and `rehearsal.runCommand` would give the name of the piece to a function of another shape. The two
  meanings share no object: `rehearse` starts no run, a `Driver` has no `run`, and a `Started` has no command to run
  by hand. Some 70 lines hold the name. The glossary's row **Rehearsal** says which `run` it is. _Reopen if_ a reader
  takes `rehearsal.run` for the run of the program, or one tool comes to give both.
- **Another name for the `key` of an `Instance` and of a `Child`** (`given`, `startedFrom`), which is the flags of a
  child with flags. Reasoned, in the same step: the member holds what the parent's state gave as the child started,
  the one value that tells a start from another, and flags do there what `key` does. No common word says both:
  `startedFrom` would say of what `key` gives what the glossary says of flags alone, and a new word is one more
  concept, for a member that no program writes and `stateOf` fills. Its doc comment says which of the two it holds.
  _Reopen if_ a child comes to have a `key` beside its flags (parked below), so that the member holds two values, or
  a test that reads `instance.key` takes it for a subscription's key.
- **What `child` and `childById` take, mirrored in what they make**: `ids` and `flags` in a `ChildById`, for `listed`
  and `flagged`, and `there` as a function in a `Child`; and another name for the `flags` of `childById`, which lists
  each id with its flags. Reasoned, 25 November 2026, in step 86 ([`names.md`](records/names.md)): a `Child` and a
  `ChildById` hold a declaration as the library reads it, with one function for whether a child is there and what it
  starts from. A mirror would have the types that read them decide by which option is present. `flags` says in
  `childById` what it says in `child`: the flags of each child that is there. Reopened on 26 November 2026, in step
  105 ([`child-declarations.md`](records/child-declarations.md)), by what it did not weigh: a program could write one,
  as a child always there whose `key` gives `None`, which compiled and died. Each is now a class whose constructor is
  private, and whose one member, the declaration, no program writes or reads, so a mirror has still less to mirror.
  _Reopen if_ a user comes to need what a declaration holds, outside the library.
- **A private constructor for `InvariantDefect`, `ProgramDefect` and `CompositionDefect`**, and a public one that
  takes their fields. The first was taken on 18 November 2026 (commit 41ba879), and dropped on 27 November 2026 by a
  test of the types: TypeScript refuses such a class wherever a public construct signature is asked for, so
  `expect(…).toThrow(InvariantDefect)`, which "Testing" teaches, did not compile under jest's types, nor did
  `Match.instanceOf` and `Schema.instanceOf` of Effect. Each constructor is public, and takes with its fields a member
  typed `never`, named by the rule. A program that goes out of its way gives one, as by a getter typed `never` or a
  type predicate that lies, and only misleads its own crash report. The second would make a defect two ways, `defect`
  and `new`, and a `ProgramDefect` that no run died with. _Reopen if_ TypeScript takes a class whose constructor is
  private where a construct signature is asked for, or a program is found to build one by mistake.
- **A copy of a child refused as its parent is made**: what `child` and `childById` made kept in a `WeakMap` of the
  object they made, and a `CompositionDefect` for an object that has none, as `Object.assign({}, child(p))`, which the
  types take. Written in step 105, and taken out by the owner on 26 November 2026: a copy holds the declaration that
  `child` made, so it cannot lie, and the defect was a promise, with its test and its mutation, that only the `WeakMap`
  needed. The declaration is the member of the class, and a copy is a child like the one it copies. Reasoned, with a
  sketch outside git that the types refuse the same forms either way. _Reopen if_ a copy that the types take is found
  to hold a declaration that `child` or `childById` did not make.
- **One word for the state in `Applied` and in `Ignored`**: `state` for `after`, or `before` for the `state` of an
  `Ignored`. Reasoned, in the same step: an applied message has two states and an ignored one has one. `state` beside
  `before` would not say which of the two it is, and `before` alone would promise an `after`. _Reopen if_ a third
  report of the run comes to hold a state.
- **`'runCommand'` and `'listen'`, for the sites `'command'` and `'subscription'` of `DefectSite`; `'makeModel'`, apart
  from `'render'`; and `site`, for `where`.** Reasoned, in the same step: a site is a moment of the run, not a function
  of the program. `'update'` holds `onEvent` and a child's `external` too, and `'render'` holds `makeModel` because a
  model is made as it is read, while a renderer draws. What dies in `'command'` is most often the effect that a command
  became, as it runs, and seldom `runCommand` as it makes that effect; and `Origin` names the same two, `Command` and
  `Subscription`. `'subscriptions'` and `'subscription'` differ by a letter, as the piece and what it lists do. `where`
  is the question that the field answers, as `on` is, and `DefectSite` names its answers. _Reopen if_ a crash report or
  a test is found to take `'subscription'` for `'subscriptions'`, or a user must tell a defect of `makeModel` from one
  of the renderer where the `cause` does not say which it is.
- **Other names in a `Rehearsal` and a `Driver`**: `listen`, for what was `hearNext` (gone in step 135); `dispatch`,
  for `send`; and `model` as a function, as an `App` has it. Reasoned, in the same step: `send` goes through the model,
  as a user does, and `dispatch` is a `Dispatch<Message>` wherever it appears, so a `Driver` has both. `hear` says what
  was heard: `listen` would give the name of the piece to a function of another shape, as `runCommand` would for `run`
  (above). `model` is the model of the current state in each: a function for plain code, which a renderer calls, and
  an effect in a scenario, where it fails with the program's defect, as `state` and `pending` are effects. _Reopen if_
  one object comes to give a model both ways.
- **`timeout`, for the `patience` of `drive`.** Reasoned, in the same step: beside a scenario, a timeout reads as the
  limit of the whole scenario, which the test runner has, and `patience` is that of each wait: how long the driver, a
  user, waits for a model. _Reopen if_ a reader sets `patience` to bound a scenario, or looks for it under `timeout`
  and does not find it.
- **Another name for the `subscribe` of an `App`** (`watch`, `onChange`), since a subscription, in the glossary, is a
  program's. Reasoned, in the same step, within value 3 of "Deciding", as for the `run` of a `Rehearsal` (above): it is
  the word of the contract that it fills. A bridge gives it as it is to React,
  `useSyncExternalStore(app.subscribe, app.model)`, and the writer of a bridge looks for a store's `subscribe`. The two
  meanings share no object: an `App` has no key and no `listen`, and a program no `subscribe`. _Reopen if_ a reader
  takes `app.subscribe` for a way to start a subscription of the program.
- **`onExternal`, for `external`, beside `onEvent`; and a plural noun for the `tell` of a step**, beside `commands` and
  `events`. Reasoned, in the same step, where the owner's choice of `external`
  ([`external-handler.md`](records/external-handler.md), "Decided") was weighed by the values: `external` has the
  name of its type in `program<{ … }>`, as `output` has, and is one function of a message, as `update` is, where
  `onEvent` is a record of handlers by child. `tell` is one word in a step and in a declaration, the guide's verb for
  what a parent does: a step lists the commands and the events that it made, and tells its children. _Reopen if_ a
  reader looks for `external` under `on…`, or takes the `tell` of a step for something else than a list.
- **A link from a doc comment to the site.** Spiked, 16 November 2026: the site keeps no older release, so a hover would
  show the next release's promises; `tools/comments.ts` refuses one. _Reopen if_ the site keeps each release.
- **A site that keeps each release.** Reasoned: infrastructure the owner declined for a rule of the documentation.
  _Reopen if_ the site is versioned for a reason of its own.
- **Links to the guide on GitHub, at the tag.** Reasoned: hosting outside the package, and GitHub shows TypeDoc's
  syntax as written. _Reopen if_ the guide no longer needs TypeDoc to read.
- **The guide in the package, linked from the comments by a relative path.** Reasoned: the hover never shows the rule,
  and whether an editor follows such a link was not checked. _Reopen if_ both are checked, and a hover that names a rule
  is enough.
- **Quotes of the guide written only into what the build makes.** Reasoned: they would miss the `src/` the package
  ships, and shift the declaration maps. _Reopen if_ the copy in `src/` costs more, in reviews or conflicts.
- **Doc comments for the users apart from those of the implementation.** Spiked on scratch projects, with TypeScript 6
  and TypeDoc 0.28.20: a comment on a re-export is ignored, a declaration again writes each signature twice, an alias
  loses its fields, and `@privateRemarks` shows in the hover. A note on the implementation is a `//` comment instead.
  _Reopen if_ TypeScript and TypeDoc hide alike a part of a doc comment from a package's users.
- **Doc comments that quote the guide, word for word** (`tools/quotes.ts`, now `tools/comments.ts`). Spiked from
  `bb7ee37`, kept a day: a section copied alone is no hover. _Reopen if_ a hover can show a short form of a section that
  the guide itself writes, kept in step with the version installed.
- **Every line of the guide quoted by a doc comment, or set aside with a reason** (`tools/unquoted.ts`). Spiked,
  `0e1738d` to `ca9b91b`: 481 lines came into the comments, and `run`'s grew from 57 to 136. _Reopen if_ the comments
  quote the guide again, with a bound on their length.
- **The `init` of a parent without flags called by `start`, not by `make`.** Reasoned, 21 November 2026, with a second
  opinion that probed each form: `make` cannot tell what that `init` returns without calling it, and each other form
  breaks a type or a spread. It now holds of the children's starts, which `make` makes (the doc comment of `init`, in
  `compose.ts`). Weighed again in step 61, by the values, as one form, an `init` that is a function always: it would
  treat `init` alike wherever it appears (value 4), and every program and test would write a call to move one
  throw from `make` to `start`, where `init` is pure and a step reads as data (value 3). _Reopen if_ a parent's `init`
  takes an input that `start` gives.
- **A subscription made from its key alone, in other forms**
  ([`subscription-from-key.md`](records/subscription-from-key.md), "For the owner"): the keys in a `HashSet`
  (spiked, `40d9400`: three times slower, and `as const` on a string key); the key known to `make` alone (a program's
  type would not change with a subscription); `hear` taking a key of the program's type (14 errors in the tests, to
  move an error); a defect that names its key by its tags (as `describeKey`); and the name `runSubscription` (nothing
  is run). _Reopen if_ a key listed twice hides a mistake a set would have
  refused, or a test that gives `hear` a wrong key passes.
- **An optional member that takes `undefined`, as one not given**, under `exactOptionalPropertyTypes`: `| undefined` on
  each optional member of what `make`, `child`, `childWhen`, `childById`, `start` and the testing tools take, and on
  the lists of a `Step`, so that `listening: paused ? undefined : (state) => …` compiles under that option as it does
  without it. Spiked in step 117, 27 November 2026: the types took it with no other change, as the run already reads
  `undefined` as a member not given, and the tests of the types failed without it. Undone by the owner the same day:
  `undefined` is not a value of an option where it means nothing of its own, and only says that the option is not
  given, which leaving it out says. Without the compiler's option, a consumer may still write it, and the run reads it
  as a member left out, which stays unspecified. _Reopen if_ an option comes to have a meaning for `undefined` of its
  own, or a user's program cannot be written without it.
- **A declaration of the composition of a large program**: an event of a child passed on to the parent's own events
  with no handler, one child among several read as a tagged union of its name and model, or a tool of the tests that
  wraps a message of a grandchild by a path. Weighed on 2 December 2026, on the lead "What composition costs a large
  program": an agent wrote, from the package alone (`guide-reader`, package mode), a school's console of twenty pages
  with links, an event and a feed three levels of children down, in 3,063 lines that compiled and passed their 12
  tests at the first run. What repeats costs one line for each child at each level: an `onEvent` that passes an event
  on (3 in all), a `forwardTo` (19, one for each child's view, never a chain), a case of the page's `makeModel` and of
  its view (13 each). A page added takes about seven edits in two files, as Elm's pages do. Each design would save
  those lines with a second way to do what `onEvent`, `makeModel` or a literal does (value 3), and the page's case
  would stay in the view. Measured the same day, a tree of children costs no more than a list: with a root, 100
  sections and 100 rows in each, a message to a row costs 2.6 µs of `update`, runs two `makeModel`s and 73 µs of
  `subscriptions`, where a list of 10,000 rows costs 440 µs (`bun run bench`). _Reopen if_ a user's program pays more
  than a line for each child at each level, or a tree of children costs more than its keys.
- **A message that `hear` gives and `update` rejects failing the test**, as one that `send` gives does, and as a
  subscription's message does in `simulate`, where the test sends it: a lead of the review of step 135. Reasoned, 2
  December 2026. `hear` stands for a subscription, and a subscription's message that arrives while its key is still
  listed, and no longer applies, is an order owed to a program of the guide: `rehearse` is the one tool that puts it
  between commands. A wrong message given to `hear` exposes a test to its own bug only, and is listed in `ignored`
  (value 2). The lead read step 135 as a change of `hear`, and there was none: `hear(select, message)` listed a
  rejection in `ignored` in 0.11.0, with the same row of the table of "Testing tools", so no new fact asked for it,
  and taking it would break a tested promise. _Reopen if_ a user's test passes on a `hear` that `update` rejected by
  mistake.
- **The command in the `Origin` of its answer**, as the key is in that of a subscription's message, so that a log of
  `onApplied` says which command answered. A lead of the hunt of 23 December 2026, tried the same day (`trial/log.ts`
  and `trial/tie.ts` of the local branch `leads-2026-12-23-2`): a program started with its `runCommand` wrapped, as
  "Running" says of work that must wait, logs each command beside its answer, where two commands answer with one same
  message, and in a parent, whose commands name the child. The answer that the wrap sees is the very message that
  `onApplied` hears, so that a log may join the two, and `Applied` holds the commands that each step decides. The field
  would be a second way to that line (value 3). A key is what the run tells a subscription by, where two equal commands
  are two, and a defect of a command names none either. _Reopen if_ a user's log, or a reader's, cannot be written so.

## The bridges

- **Bridges that support what a renderer does beyond drawing.** Decided by the owner on 16 November 2026, after a review
  found four gaps (a reset the user begins, a root in a shadow tree, Suspense in React, a field that strips line
  breaks): each fix brought more premises on the DOM and the renderer, outside the library's concern. The owner decided
  on 24 December 2026 that the bridges are products to install, each with a narrow contract (the guide's "Bridges"), and
  no example to start from too: that is `examples/bridge.ts`, which "Writing a bridge" shows. Reopened once, by a test
  of 23 December 2026 that failed what `drawInto` says of the focus: a field lost it, and the user's next keys, as its
  row moved. Since 20 November 2026 the bridge to React is hosted by React
  ([`hosted-react.md`](records/hosted-react.md)), the bridges are entries of the package
  ([`adoption.md`](records/adoption.md)), and both draw native controlled elements; what they leave out is a form's
  reset, a value written past React's setter, and a value the element changes by itself. _Reopen if_ a user of an entry
  needs a feature of its renderer that it leaves out.
- **The bridge to snabbdom made an example**, with no entry, as the one to start from. Weighed by the owner on 24
  December 2026, and reasoned: over their whole history it has taken about as many commits as the bridge to React, so
  it is no cheaper to keep as an example, and a copy in a user's project gets no fix. _Reopen if_ the hunts after 24
  December 2026 go on finding bugs in it as before.
- **Modules of snabbdom that a user gives to `drawInto`.** Weighed the same day, and reasoned: the bridge's own modules
  rest on their order and on what the others do to an element (`controlling`, `hearing` and `moving`), so each module of
  a user's would widen what `drawInto` promises. _Reopen if_ a user asks for one.
- **The four rules that the guide's example of a bridge breaks, kept by it** (`examples/bridge.ts`): a draw in the
  middle of an event, a change yet to be reported, a locked element, and the focus of an element that moves. Decided in
  step 175, 24 December 2026: mended one by one, they make it the package's bridge again, which is not read as an
  example. The page names them beside it, and calls what a program meets by them unspecified,
  with the older handler that snabbdom leaves to a `thunk`. _Reopen if_ a reader
  writes a bridge from the page and does not learn of one of the four.
- **`Host` running its program in its effect, with no microtask**, so that the premise of StrictMode goes
  ([`premises.md`](premises.md)). Accepted on 20 November 2026 ([`hosted-react.md`](records/hosted-react.md),
  "Decided", 6), reversed the same day ([`store-and-effects.md`](records/store-and-effects.md), "Decided", 4), and
  weighed again in step 61: the premise holds no promise, and its fall costs what the microtask saves each day, the
  commands of `init` twice in development and a program started anew. _Reopen if_ a first effect must start in the
  task of `Host`'s effect, or React says when StrictMode runs a cleanup.
- **`Host` starting its program anew before `<Activity>` shows it again**, so that the frame that shows it draws the
  new run's first model, and a handler of that frame reaches it. Weighed with the leads before 0.11.0, on 27 November
  2026, reasoned and not run. Shown again, `Host` draws the ended run's last model until React renders the program
  that its effect starts anew, and a click meanwhile is a dispatch after the run has ended, which applies nothing and
  throws nothing (`src/run.test.ts`), as an outdated click. The ended run may still release what it holds as the new
  one starts, as with a remount by `key`, and a `fork` of the application's can wait for the last run to end before it
  runs the next. A program begun in the cleanup that hides `Host` would be drawn while hidden, on a premise of when
  React renders a hidden tree before it shows it again. One begun in a layout effect, and drawn before the paint, is a
  second effect and a second place where `Host` begins its program, for a behaviour that is defined and that no user
  has met. _Reopen if_ a user reports a click lost, or the last state shown again, as `<Activity>` shows `Host`, or a
  test of that frame fails.
- **`Host` wrapping its program in a parent of the library's own**, with the flags and the `tell` of `child`. Spiked in
  step 176, 24 December 2026 (the first commit of the local branch `spike/react-as-a-parent`;
  [`react-as-a-parent.md`](records/react-as-a-parent.md), 2). Such a parent gives its events to the application by a
  command, and a command that has not started as the run ends is not started: a click that chooses in a menu, and closes
  it, raised an event that nobody heard. The wrapper shows in a defect's `on` and `key`, and the options hear it unless
  the bridge takes it off. `start` tells a program and hears its events instead. _Reopen if_ `Host` needs of `child`
  what `start` cannot give.
- **Flags of `Host` that are live**, so that other flags start the program again, as a child's do, and a save under way
  ends. Spiked in the same step: what the user had typed was lost as the application rendered again with a customer from
  a list fetched again, a time read in the render, or a function made in it, since a render makes its values anew where
  a parent's state keeps them. A new `key` of `Host` starts the program again, as React teaches. The save is lost there
  as when `Host` is unmounted, and has one answer for both: the application saves, or the command is
  `Effect.uninterruptible`. _Reopen if_ users leave out the `key`, and find the cause late.
- **`Host` letting the commands under way end as its effect does**, so that no save is cut by an unmount or a new `key`.
  Reasoned in the same step: a command that never ends would outlive its page, with nobody to stop it, and whoever
  waits for the fiber that `fork` returned would wait for it. `Effect.uninterruptible` says which command must end, and
  the run waits for that one alone. _Reopen if_ a user's save is cut so, where the guide says how it is not.
- **A handle of `Host`, by a `ref`, to tell a program a moment**, as a press of back; **and a prop that hears its
  `output`**, as `onEvent` hears its events. Reasoned in the same step. Whoever has a moment to tell starts the program,
  and draws it with `Draw`. What holds in a state is in the model, which the application's own `view` reads. No program
  has asked for either, and added later they break nothing. _Reopen if_ a user's application needs one.
- **A death of `Host`'s run told once**, thrown to the nearest error boundary or given to `reportError`, never both.
  So it was until step 157, 23 December 2026, by a mark of what React had done with a render. Each mark lost a death,
  by a test of `bridges/react.test.ts`. A `told` set by the render that threw: React held that render's commit back
  while `<Suspense>` hid `Host` ("is unmounted before React shows Host again"). A throw in a layout effect, with no
  render after it: React keeps it as an update of the boundary, which went with a boundary that another effect of the
  same commit removed ("the dialog around Host closes itself"). A layout effect that asked for the render that throws:
  React rendered at once again, with a transition that waited, and without `Host` ("while a transition of the
  application waits"). React tells a component of none of these. So a death is reported where the run ends, and
  thrown too, and the wait of a death behind `<Suspense>`, until React shows `Host` again, went with the marks. The
  cost: an application hears a death twice where it has a boundary and listens to the reports, and where it has no
  boundary React reports what `Host` threw as well. _Reopen if_ React tells a component that a render of its own was
  dropped, or a user's crash reports count a death twice and cannot tell it for one.
- **A `Host` that sets no state while React renders**, so that React does not warn, in development, that it "cannot
  update a component while rendering a different component". A lead of the review of the bridges before 0.13.0, 23
  December 2026: `<Activity>` shows `Host` again, the first command of the new start answers before React has drawn it,
  and its model throws, so the first read of it, in the render of `Draw`, ends the run on that stack. The death is
  reported once and thrown once. A wait before `Host` sets it would put a moment between the end of a run and its page
  of error in every program, for a warning in one whose crash is reported anyway. _Reopen if_ React does more than warn,
  or a user meets it.
- **`Host` giving React the model as the program makes it**, with no last model kept, so that a `makeModel` that throws
  is thrown as `Draw` renders, as for a program that the application starts. Written and dropped in step 157, 23
  December 2026, once each death was reported: `<Activity>` keeps the program of a `Host` that it hides, and a program
  that died of its model is drawn as `Host` is shown again, before the effect starts it anew. `Draw` threw there the
  defect of a run that had ended, and the program never started again ("a makeModel that throws as Activity hides
  Host", `bridges/react.test.ts`). _Reopen if_ `Host` starts its program anew before `<Activity>` shows it, which the
  entry above weighs.
- **A frame of the very same model taken at once.** Rejected on 20 November 2026, and superseded the same day: there are
  no frames ([`synchronous-dispatch.md`](records/synchronous-dispatch.md), R1), and the bridge to snabbdom draws in a
  microtask after each notice ([`write-without-was.md`](records/write-without-was.md)).
- **A view of the library's own, as data over snabbdom.** Rejected by the owner on 23 November 2026
  ([`adoption.md`](records/adoption.md), "A wider form"; [`architecture-review.md`](records/architecture-review.md),
  "Smaller points"): what it was for is done otherwise (a dispatch that applies at once, a write of the element's value
  alone, `messagesSentBy`), for a second product to keep that knows a renderer. _Reopen if_ a view shows a message that
  `messagesSentBy` cannot find, or the same dispatch in every draw costs users what `forwardTo` does not answer.
- **The bridges under `src/`**, since they are entries of the package. Proposed by the owner on 25 November 2026, who
  left the choice to the agent. Reasoned: `src/` is what is generic and only Effect, and four globs say so with no
  exception: the root `tsconfig.json`, whose `lib` has no `DOM`; oxlint's refusal of a renderer; `test:node`; and
  `files` in `package.json`, which packs no test of `src/` and every test of the bridges, for a bridge of a user's own
  to start from. The move changes no entry
  and nothing that a user imports, for an exception in each of the four. _Reopen if_ a bridge needs a module that
  `src/` keeps to itself, or the package stops shipping the bridges' tests.
- **An entry `./react-native`.** Decided against in step 82, 25 November 2026
  ([`react-native.md`](records/react-native.md), 1): the bridge to React imports `react` alone, and `Host` and `Draw`
  draw with React Native as they are, run under its jest preset. An entry that exports again what `./react` exports
  is a second name for one thing. _Reopen if_ React Native needs code that `./react` cannot hold, as a testing tool
  that imports `react-native`.
- **A dead run reported through React Native's `ErrorUtils`**, so that it reaches a handler which an application sets
  with `ErrorUtils.setGlobalHandler`. Decided against in step 82, 25 November 2026
  ([`react-native.md`](records/react-native.md), 4): it is a global of one renderer in the bridge, for a report that
  React itself gives to `console.error` there, and an application that wants the cause wraps the run in the `fork` it
  gives `Host`. _Reopen if_ a user's crash reports miss a dead run that `fork` cannot give them.
- **A premise on what a `TextInput` of React Native shows.** Decided against in step 82, 25 November 2026
  ([`react-native.md`](records/react-native.md), 2): no test without a device reaches the native view, and a premise
  has a test that fails without it. What it shows until the native view takes the model's value is left out. _Reopen
  if_ a test can run React Native's own renderer with no device.
- **A draw of the bridge to snabbdom after the event, in a task of its own**, so that none comes between two listeners
  of an event. Rejected in step 148, 22 December 2026. A browser may handle the next event before that task: a key is
  then typed over a value that the program has replaced, which the draw in a microtask rules out ("Bridges", "What both
  do"). And nothing tells the last listener of an act of the user from inside it: the microtasks run after each. So the
  draw stays where it is, and changes nothing of an event under way (`hearing`). _Reopen if_ a browser gives a callback
  as a task ends, before the next event.
- **A handler that a draw takes away stopping at once**, where one that it adds or changes waits for the event to end.
  Weighed in the same step: the event would then run that handler or not by when the draw comes, so a click that a
  script dispatches, as in a user's test, would run what a user's click does not, and React would send a message that
  snabbdom does not. _Reopen if_ a test shows a handler that must not hear the rest of an event that its own view heard.
- **Each controlled element compared at each draw with what it last reported**, in the place of a prop given back to
  those that are owed it (`owed`, of `controlling`). So the bridge did for some days before 0.13.0, and it took back a
  change that no browser reports, as that of a form's reset or a choice of WebKit's select, at the first draw after the
  user's next key or press elsewhere. That needed a premise on when a browser reports, which a text field with a handler
  of `change` alone breaks: it lost what was typed as the user pressed elsewhere. Replaced on 24 December 2026, once the
  two were compared in the three browsers (the programs are on the local branch `step-174-review`): the guide leaves
  both of those changes out. A prop given back only after a report had been refused before, since a select gets its
  first value with no event: an element drawn anew is now owed it. _Reopen if_ a user meets a change that stays on the
  screen since no browser reports it.
- **Other ways to keep what the user did until the browser reports it** (`controlling`), weighed on 24 December 2026.
  - Waiting for the report for a time: none is right for a list box, which reports once the button is let go of.
  - Asking for a draw as the user begins another act, so that what was never reported goes at once: in WebKit a choice
    rejected would go back just before the key that makes it again, which WebKit does not report.
  - No change, with the limit in "What is left out": a text or a choice would be lost in silence (value 1).
  - The prop given back to a select whose options the patch has changed, though the user's option is still there: the
    choice would be lost in silence too, by a list that an answer brings.
  - What a select holds read as snabbdom updates it, before it draws its options: tried, and a premise on the order of
    the two, where the bridge reads what every element holds before it patches (`read`).
  - What a select alone holds kept through a patch: tried, and a patch changes others too. The browser unchecks a radio
    as a row with no key takes the names of another's, and a range loses its value as its bounds change.
  - A prop owed from a report until the next draw, whatever the element holds by then: tried, and the `change` that
    follows an `input` already drawn left the prop owed, so that the next click on that control was taken back before
    its report.

  With React nothing is done: it loses the change by itself, and its bridge does not reach the element. _Reopen if_ a
  user's change is lost before its report.
- **More for a row that fades in the bridge to snabbdom** (`removed`, `isReset` and its module, in `moving`). Without
  the 24 lines that serve a fade alone, a row that fades may never go, in WebKit and in Firefox, once rows have moved
  around the focus: tried on 24 December 2026 (`bridges/nofade.ts` of the local branch `spike/smaller-snabbdom-bridge`).
  They stay, but no page shows a fade: where another bug is found in that part, it is taken out, and not mended. _Reopen
  if_ a page comes to show one, or a user meets it.
- **Four other ways to keep the focus of an element that snabbdom moves**, in the place of moving its siblings around it
  (`moving`). The first three were tried in the three browsers on 23 December 2026, on the local branch
  `trials-2026-12-23`. The element itself moved with `moveBefore`: in Playwright's Firefox the keys typed next were
  lost, 13 of 24, and in Chromium a range stopped following the mouse that drags it. The focus given back after the
  patch, as React does: a `blur` and a `focus` that nobody made reach the program, and an IME doubled a character. The
  siblings moved with `insertBefore` in every browser: they lose their scroll where `moveBefore` would keep it. And,
  reasoned, the sentence of `drawInto` made narrower: the user's keys would be lost in silence (value 1). What the
  choice costs was tried in the three browsers the same day: in WebKit a drag in another row ends where that row is
  moved around the focus, and not the focused one; and a row whose own `pointerdown` changes the order of the rows is
  moved during the press, so in Chromium and Firefox the control pressed gets no focus. No page shows a list that does
  either. And in WebKit, where an `li` that moves costs a time that grows with how many follow it, the focused row sent
  from the middle of a list of 2000 to its start takes 0.4 s, and 0.1 s in one of 1000, where snabbdom alone takes some
  30 ms: no order of the moves is cheap there, and a fragment costs as much. _Reopen if_ every browser of the tests has
  a `moveBefore` that keeps the keys and the drag, snabbdom moves no element that holds the focus, or a user meets that
  cost.
- **A draw of the bridge to snabbdom after each `change`**, for an element that the state locks, in the place of one
  after the `input` of an element with no handler that reports. Tried in the three browsers in step 165, 23 December
  2026. A text field sends its `change` as the user leaves it, after the browser has changed the range or the list box
  pressed next and before that one reports: the draw there lost the user's choice, before the bridge waited for the
  report. Asked for only by an element with no handler, it left a locked text field as typed until the user left it, and
  in Firefox a locked range that a second key moved. What the draw after `input` costs: a view that reports a control by
  a `change` handler of an element around it alone reads the old value, and a text field whose only handler is of
  another event, as `blur`, takes no key, as with React. No page shows either: the guide's handler is the control's own.
  _Reopen if_ a user's view reports so.
- **Removing the listener of `examples/react-native/App.tsx` as Fast Refresh evaluates it again.** A lead of the review
  of a187bd1, and no fault. Read in Metro's source on 23 December 2026: a module is evaluated again in place only up to
  one whose exports are all components. `App.tsx` exports `pressBack`, and `index.js` exports nothing, so a change that
  reaches either reloads the whole application, with no older listener. _Reopen if_ a second `notes` is seen.
- **A `messagesSentBy` for a view of React**, in an entry `./react/testing`, as snabbdom has one. Removed on 14
  November 2026 ([`boundary.md`](records/boundary.md), item 1), and decided against again in step 84, 25 November 2026,
  after a spike ([`react-view-tests.md`](records/react-view-tests.md)). A walk that calls no component misses in
  silence what a component sends by a function it was given, and can refuse it only by refusing views that are right.
  A render by `test-renderer` finds what the view wrote with React DOM alone: on React Native a host element holds
  what `Pressable` made of `onPress`, and what the view wrote is read from React's fibers. The bridges differ because
  their renderers do: a view of snabbdom returns its whole tree as data, and React alone calls a component. A test
  draws `view(model, record)` with its renderer's testing library instead. _Reopen if_ React gives a stable way to
  read the props of the components it has rendered, or keeps a renderer of tests of its own.
- **A list box, `<select size="3">`, kept while the row around it hears `pointerup` or `mouseup`.** Tried in the three
  browsers on 23 December 2026, on the local branch `leads-2026-12-23-browsers` (`bridges/leads-controls.test.ts`): the
  browser selects the option before `pointerup`, and reports it after `mouseup`, so a draw between the two gives the
  select its old value back, and the choice is lost. With snabbdom it is lost no more since 24 December 2026, as the
  bridge waits for the report. React alone, with no program of the library, loses it. No page shows a list box, nor a
  control in a row that hears either event. _Reopen if_ a user's view does, or a page comes to show one.
- **A range that reports with `change` alone, or a list box, clicked while the focus is in a field whose `blur` sends a
  message.** Tried in the three browsers in step 165, 23 December 2026. The browser changes the range, then takes the
  focus from the field, and only then has the range report: the draw of the message gives the range its old value back,
  and the click is lost, with snabbdom in Chromium and in WebKit. So is that of a list box in Firefox, with React too.
  With snabbdom neither is lost since 24 December 2026, as the bridge waits for the report.
  No page shows a handler of `blur`, nor either control. _Reopen if_ a user's view does, or a page comes to show one.
- **Holding a `change` for the page that its click left.** A click on a checkbox, in a row whose click opens another
  page with a checkbox in the same place, checks the one of the new page: snabbdom keeps the element, and its `change`
  runs the handler drawn last. Tried again the same day, on the same branch (`bridges/leads-reuse.test.ts`): so in the
  three browsers with snabbdom, and not with React, nor with a `key` on the row. No page shows a control inside what a
  click opens another page by: their clicks are on buttons and links. The advice of "Composition" that the package's
  bridges need no `key` is of a click on an older draw, and stays right. _Reopen if_ a user's program meets it, or a
  page comes to show such a row.
- **A drag of `volume` that Firefox ends out of its window.** A lead of the review of step 161, and no fault.
  Playwright's Firefox makes a move out of the window by itself, at the corner and with no button. Firefox with a mouse
  of the system (`xdotool`, on X11, 23 December 2026, on the same branch) sends each move with the button held, and the
  release too, and the slider follows. Not tried on Windows, on macOS or on Wayland. _Reopen if_ a user sees the drag
  end.
- **Leaving unsent a report to WebKit of a select that sends no `change`.** Decided by the owner on 22 December 2026,
  since the tracker asks for more than the bug is worth to the library, and undone by the owner the same day: the report
  is [bug 337316](https://bugs.webkit.org/show_bug.cgi?id=337316), with its test case, in plain DOM code. With the keys,
  WebKit sends neither `input` nor `change` for a choice that it reported last, though a script has changed the value
  since. Before it was sent, it was run again in Playwright's WebKit of 21 December 2026 (build 2416), and WebKit's
  source was read for the cause. It is still seen in no Safari.

## The checks

- **A tool that keeps the table of the functions a user gives** ([`given-functions.md`](records/given-functions.md)).
  Decided against in step 57, 24 November 2026: the record is history, and what it found is in the guide. _Reopen if_
  an export is found that no page of the guide says how it is called.
- **A framework of mutation testing (StrykerJS), or a run of mutants made by a rule before each release.** Reasoned, 15
  November 2026: a score is no promise that a named check has a named killer, the mutants equivalent over Effect would
  each be read by hand, and Stryker has no runner for `bun:test`. The run was made parallel instead (162 s to 44 s on 24
  processors). Reopened once, on 23 December 2026, to judge the list for what it misses, by a script that was not kept:
  in `core.ts`, `shell.ts`, `engine.ts`, `run.ts`, `compose.ts` and `dispatch.ts`, each statement inside a function
  taken out, each two that follow one another swapped, and each condition negated, with the tests of `bun run test`
  under each. Of 1273 mutants 186 survived: 11 broke what the guide, a doc comment or `invariants.md` says and no test
  held, in six places, each with a test and a mutation since; 10 changed what is unspecified; and 165 changed nothing,
  or a cost that does not grow. It found no bug, and took eleven minutes to run and far longer to read, so none is due
  before a release: a check gets its mutation as it is written (`change-engine`). _Reopen if_ a bug of these files is
  met, and a mutant of one of these kinds, run on the code before its fix, would have survived where the bug was.
- **Windows of absence awaited under the scheduler of the tests** (`idle`). Reasoned, 16 November 2026, with a second
  opinion: no test of a check runs under that scheduler, which then rested on a reading of `runLoop`, and since step
  129 reads none. The windows with a witness are awaited, and the runner runs again alone a killer that passed.
  _Reopen if_ a window lets a mutant survive on a run alone.
- **The guide tied to the inference matrix**, each item of "What does not compile" naming a `Violation`. Reasoned, 23
  November 2026, with a second opinion that ran 40 mutations: about 6 of 13 items have no `Violation`, and the CI would
  check names against a matrix it never runs. The mutations of the types named the items instead (`refuses`), until
  the lists of "Composition" and of "Anatomy of a program" went to the doc comments, on 25 November 2026: no list of
  the guide is left to name. _Reopen if_ the matrix runs in the CI, or the guide gathers every refusal in one list.
- **A mutation for each check of the types** of `program.ts` and `compose.ts`, killed by a test of the types under
  `tsc`. Kept from step 44, of 23 November 2026, and taken out by the owner on 26 November: 64 mutations in 875 lines,
  each a text of the types to keep in step with every change of them, and a second half of the runner, to show that a
  check has a test, which the test shows as it is written: an `@ts-expect-error` fails once nothing is refused under
  it. What is lost is the proof, at every run, that no check has lost its test. Reasoned; the list is in the history,
  at the commit before this entry. _Reopen if_ a check of the types is found removed with no test of the types failing.
- **The boundary of the testing tools in other forms**: a list of the names of `core.ts` and `shell.ts` refused to
  `src/testing/`; the two files refused whole, with what it takes of them exported again by `engine.ts` and `run.ts`;
  a script that reads the uses, as `tools/comments.ts` reads the doc comments; `no-restricted-properties` on
  `Core.arrive`; and the same check refusing `effect/Inspectable` and `describeByTag` outside `testing/failure.ts`.
  Weighed in step 54, 25 November 2026. A list of refused names holds only what it names: it let pass `init`,
  `wrapDefects`, `record` and the other exports that make a step or a site of a defect, and named two that `shell.ts`
  does not export. The second makes `engine.ts` a second door to the pure pieces, the third a tool to keep, and the
  fourth misses a named import. The tools take instead the names of an allow-list, by name and from any depth of the
  folder (`.oxlintrc.json`), so a new name is an edit of the boundary. The last needs an override of its own for
  `failure.ts`, all of the rule written again, to guard how a value is named in an error, which `String` would pass all
  the same. _Reopen if_ a tool is found to name a value by another function, or oxlint merges the options of a rule
  across overrides.
- **What would have kept out the bugs of the hunt of 27 November 2026, in four forms**, the first three weighed after it
  with a second opinion, the fourth on 28 November 2026. Taken instead: steps 118 to 121 of `ROADMAP.md`.
  - An axis of names in the inference matrix, and a rule of review for each `& string` over keys. Names cross no other
    axis, the matrix runs by hand and not in the CI, and every `& string` of `src/` is `keyof C & string` of the
    children, whose one door, `withChildren`, refuses what it drops. A table of names in the test of the types instead
    (step 120). _Reopen if_ a type over keys takes them through another door.
  - oxlint's `oxc/no-accumulating-spread`, against the lists copied at each message. Run on the three sites as they
    were before the fix, it reports none of them (closures called for each message, a copy behind `appendStep`), and its
    one report then was the idiomatic `reduce` of a test of an example since removed, `cart`. A count in the
    benchmark sees no copy either. _Reopen if_ a quadratic cost is found in a form the rule sees.
  - A hunt for bugs as a procedure of its own, before each release. `premise-review` is one already: reviewers apart,
    each finding a test that fails. What it lacked was its brief and its scope, which step 121 widens. _Reopen if_ a
    review over all of the code misses a bug that a reader with another brief then finds. It did, on 22 December 2026:
    of the eleven bugs of that hunt, four were of the examples, which no reviewer read, and one of the composition,
    read until then under the engine, as was the order that ee78149 fixed. It is still no procedure of its own:
    `premise-review` now has a reviewer for each of five areas, a kind of bug for the composition and one for the
    examples, and keeps the programs that its reviewers write. _Reopen if_ a review of the five areas misses a bug that
    a reader with another brief then finds.
  - A test of the time that `applyAll`, `simulate` and `rehearse` take, given N and then 2N messages, against the lists
    copied at each message: a lead of the reading of the promises for 0.11.0. Weighing it, a benchmark by hand found one
    more site of the same cost, the pending commands of `rehearse`'s ledger, copied at each step and at each take
    (64,000 messages whose commands ran at the end: 9.9 s, and 1.9 s once fixed). A test of times would not have found
    it, since it holds only the sites it drives, and this one needs commands left pending. A bug found is held by a
    test (`AGENTS.md`, "Tests"), and here only one of times would see it, which costs more than it protects (value 7):
    tens of thousands of messages at each run, on Bun and on Node, and a ratio of times that the machine's load moves,
    to hold what a comment at each site says and a diff that copies again would show. _Reopen if_ a cost that grows
    with no need comes back at a site whose comment says why, or a user meets one.
- **More forms of the guide in the random histories**, those that `src/interleaving.test.ts`, `src/composition.test.ts`
  and a program of the review of step 157 do not draw: leads of three reviews. Tried on 23 December 2026, on the local
  branch `leads-2026-12-23`. The search with commands in `init`, answers at once, slow acquires, and a key that its own
  message takes away (`src/widened.test.ts`) finds nothing on four seeds. The review's model of the composition, which
  draws every form of a declaration, was given the rule of 1cb1333 (`src/premise-compose.test.ts`), and finds nothing in
  some 80,000 histories. What the histories of `Host` pass over, two mutations hold ("the React bridge's Host does not
  throw what its run died of", "… runs again a program whose run has ended"), and those histories never came to `main`.
  Each other form has a test of its own, or was drawn by the hunt, and more to draw is more to keep (value 7). _Reopen
  if_ a bug is found in a form that the histories do not draw, by whatever way: that form is then drawn.
- **A scheduler of the tests that reads Effect's loop**: the one before step 129, which told by `currentOpCount` a fiber
  that starts, resumes or ends from one that runs on, named the task of each yield it made, and ran in two modes, a
  fiber resumed `'inline'`, where Effect resumes it, or `'queued'`, made to wait for a pick. Spiked, 2 December 2026, in
  step 129: Effect 4.2.0 asks the scheduler less often (Effect-TS/effect#11051), and two of the rules it read fell.
  Against it was measured the scheduler of the tests today, which asks the strategy each time a fiber asks `shouldYield`
  and reads nothing of a task: six bugs put back by their mutations ("a subscription's channel releases its scopes
  before its defect is recorded", "a self-interruption beside the run's stop of the fiber is no defect", "the run's stop
  of a fiber is taken for the program's", "a command no longer under way answers", "an end that whoever runs the program
  makes during a step begins inside it", "a message of a stopped start reaches update"), the search run three to nine
  times under each scheduler. It found each as often as the better of the two modes or more (the end begun during a step
  9 times of 9, against 8 `'inline'` and none `'queued'`; the self-interruption 1 of 6, as `'queued'`), raised no false
  alarm when no bug was put back, and reached every case that the search counts in 20 runs of 20. The review of the step
  put back two more that the search found in November 2026: "update is called after the first defect", found 3 times of
  3, and "the fiber of effects releases the gone keys of a job one after the other", found by neither scheduler in 3
  runs of each mode. A task named by the fiber that scheduled it lost one of the cases that the search counts, a message
  of an earlier start of a key that came back, in 8 runs of 8: so tasks name none. The two bugs of the renderer the
  search found in November 2026 could not be put back, the code they were in being gone. The premise of the loop went
  with its tests. _Reopen if_ a search under a scheduler that reads the loop finds a bug that this one misses.

- **States with children by id that `toEqual` compares.** Reasoned, 23 December 2026: Effect keeps a hash in the nodes
  of a `HashMap` once `Equal` has compared it, and `toEqual` reads it. A comparison of the testing tools' own, which
  does not hash, is a second `Equal`. A container of the library's own for the children compares ids by value again.
  `expect.addEqualityTesters` does not exist in Bun. Taken: "Testing" says to compare such a state with `Equal.equals`,
  and so a value that holds a `BigDecimal` or a `Chunk`, in which Effect keeps what it has computed too (the hunt of 24
  December 2026). A comparison of the tools' own would not mend those: a declared `tell` that gives a price compares it
  in the step. _Reopen if_ Bun registers equality testers, or Effect keeps these where `toEqual` does not read them.

## The documentation

- **The scanner of `stocktake` bound to the `App`**, or named by the advice of "Subscriptions" as a source that a moment
  late harms. A lead of the reading of the examples before 0.13.0, 23 December 2026: a scan given to the stream, and a
  click on Submit in the same task, leave the scan rejected, since the counts are locked by then. The click submits the
  counts that the page shows, and the scan that is lost is not among them: the page and the server agree, where a drag
  or a back that comes late leaves two things that do not. And the subscription is what starts the scanner, says that
  it is gone and starts it again, all from the state. _Reopen if_ a user loses a scan so.
- **A scheduler of the example's own, for the bell of `timer` in a hidden tab.** Found and tried in the hunt of 24
  December 2026: with Effect 4.1.6, which resumes a fiber by `setTimeout` in a browser, the bell of a hidden tab of
  Chromium rang at the wake after the one that showed "Done", a minute later. With Effect 4.2.2, which a user installs
  today, it rang 38 ms after it, in one run (Effect-TS/effect#11051, #11344). No promise rests on it ("Guarantees"
  leaves unspecified when a command starts), so the peer range stays. _Reopen if_ it is so with the newest Effect.
- **A `timer`, or a stopwatch, that keeps the part of a second under way as it is paused.** A lead of the hunt of 23
  December 2026, tried the same day (`trial/pause.ts` of the local branch `leads-2026-12-23-2`): a timer of one minute
  paused after ten runs of 900 ms still has its 60 seconds, and after ten of 1.9 s it has 50. Each pause drops what the
  wait under way has lasted, less than a second unless the browser wakes the page late. The number on the screen never
  jumps: the timer goes on from the one it showed. What a stopped subscription sends is dropped, so to keep that part
  takes a command that reads the clock at the pause, and a phase that waits for its answer, in the step of the tutorial
  that shows a first command and a first subscription. A shorter wait loses less, for more messages and more draws, and
  is one word for whoever wants it. _Reopen if_ a user counts on that part, or a page comes to show less than a second.
- **Naming Foldkit in the README**, for a reader who weighs the two, as the adoption record
  ([`adoption.md`](records/adoption.md)) and step 67 asked. Written in step 67, in Foldkit's own words and with no
  comparison, since none may decide what this library does (`AGENTS.md`, "What belongs here"), and taken out by the
  owner on 25 November 2026: a paragraph that offers to help weigh the two and then compares nothing is of no use to
  the reader. Reasoned. _Reopen if_ the README can say something of the two that helps a reader choose, true of each,
  with no reading of Foldkit deciding anything here.
- **The compiler's error beside each `Upgrade:` of the changelog**, so that an upgrade finds its entry by the error.
  Asked by an application on 27 November 2026
  ([`application-report-0.10.md`](records/application-report-0.10.md), point 11). Reasoned: the code and the text of an
  error are TypeScript's, and change with its version and with how the call is written, as a literal or a variable.
  The one error that did not say its fix is for the types to say (step 111), and an entry says where the old spelling
  still compiles (step 113). _Reopen if_ an upgrade is found to miss its entry where the error names what is wrong.
- **A page on a piece that outlives the defect of another**, an "Advice" of "Running" or an example of a program run
  beside another, which the lead "No page says how a piece outlives the defect of another" asked. Weighed on 2 December
  2026: an agent wrote, from the package alone (`guide-reader`, package mode), a garage's terminal whose advertising
  panel, a program of another team with a bug in its `update`, must fail alone. It took a run of its own for the panel,
  from "Running" ("A defect anywhere in the program ends the run", "run the program again"), started it in a
  subscription whose end is the panel's death, and passed its 17 tests at the first full run; the panel died and the
  rest went on. It guessed two things no page says, that a dispatch does not throw what its `update` throws and that a
  run may be started inside another's subscription, and guessed both right. No reader's program went wrong, so no
  sentence is owed it (`AGENTS.md`, "What the library owes, and to whom"), and an example would teach a form for a need
  that no user has shown. _Reopen if_ a user, or a reader's program, gets such a piece wrong: a child where a run of its
  own was needed, or a run whose death goes unseen.
- **A sentence on a connection that drops and is opened again**, in "Split in three", of "Subscriptions": the service
  keeps the last value it was told, for the next connection. A lead of the reader's check of 8 December 2026. Spiked on
  20 December 2026, not kept: in a feed whose connection opens late, a service that forgets the filter loses it at each
  new connection, picked before the drop or while the new one opens, and one that keeps it tells each connection once.
  So the fault and its cure are both inside the service, which is the application's, and the library's part, a key that
  goes and comes back, does what "Subscriptions" says. The reader wrote the service that keeps it, with no page to say
  so: no program went wrong, so no sentence is owed it (as the entry above). _Reopen if_ a user, or a reader's program,
  loses the value so.
- **A sentence on an event that comes after its child was dropped, or started again**, by the handler of an earlier
  event of the same step. Tried on 23 December 2026 (`trial/dropped.test.ts` of the local branch `leads-2026-12-23`):
  the event is handled, with its id, and a handler that then tells that place reaches the new child, or is a
  `CompositionDefect` where there is none. Two sentences already give it: "The events of a step are handled in order,
  each to its end", and the doc comment of `make`, by which a step tells the instance that is there once it is taken. No
  page shows a child that raises another event after the one that closes it. _Reopen if_ a user's program, or a
  reader's, goes wrong so.
- **A word of its own for all that the run does with one message**, since "step" names both what `update` returns for
  a message it accepts (the glossary) and the whole of applying a message, a rejected one too ("Guarantees": "The step
  of a message is its `update`, then `onApplied` or `onIgnored`, then the listeners"; "Running"): a lead of the
  reading of the promises of 2 December 2026. Reasoned, the same day. Value 3 pulls both ways: one concept for each
  word asks for a new word, one word for each concept refuses a second one for what a user sees as one step. Of the
  ten or so sentences of the second sense, on five pages, the senses part only for a rejected message, and each such
  sentence names `onIgnored` or the rejection, so no reader writes a program otherwise; a new word would cost those
  sentences and a row of the glossary (value 7). The glossary's row **Step** says the second sense instead, as the row
  **Rehearsal** says which `run` it is. _Reopen if_ a reader's program (`guide-reader`) goes wrong on which step is
  meant.

## Parked, not rejected

What is deferred is kept here, with what would reopen it, and is out of [`ROADMAP.md`](../ROADMAP.md). An item
reopened goes back there; one decided against becomes an entry above.

- **Running only the mutations a diff touches** (`--changed`). Deferred by the owner on 15 November 2026, for the
  parallel run: a change elsewhere can make a check redundant, which such a selection does not run. _Reopen if_ the
  parallel run grows slow again; the whole run stays before a release.
- **Draws a bridge skips by the equality of models** ([`registers.md`](records/registers.md), "To explore"). Measured
  on 16 and 17 November 2026 in happy-dom, on the bridge of frames since gone: a skip by `Equal` cost about twice the
  drawing it saved, and drawing a thousand rows again about 1 ms. The bridge to snabbdom skips a model that is the very
  one it drew last. _Reopen if_ a browser, or a heavier row, shows drawing an unchanged model to cost more than its
  comparison by `Equal`.
- **A first step that carries events**, so that a parent may raise an event of its own as it starts. Deferred in
  step 79, 25 November 2026, reasoned and not run ([`condition-down.md`](records/condition-down.md)): with a `tell`
  declared from the state, a child may answer what it is told as it starts with an event, and its parent's handler may
  raise one of the parent's own, which is a `CompositionDefect`, since `init` gives a state and commands alone. To
  carry it, the `init` of every program, `Core.init` and each tool that starts a program would take events, and a
  parent would handle those of the children that it starts. Added later, it turns a defect into a step, and breaks
  nothing. _Reopen if_ a program is found whose child must answer what it is told as it starts with an event that its
  parent passes on.
- **A `key` beside the `flags` of a child**, so that it can start again from equal flags
  ([`kept-children.md`](records/kept-children.md), "Decided, under the store"). Deferred in step 59, 24 November 2026,
  reasoned ([`api-review.md`](records/api-review.md)): a child's flags are what it starts from, and other flags start
  it again, as another value of `key` does, so a `key` beside them adds a field to `Child` and to `Instance`, a test
  and a mutation, for a use that no program has shown. Added later, it breaks nothing. Until then such a child starts
  again by other flags, or goes back to its first state on an external message. _Reopen if_ a program must start a
  child with flags again from equal flags in one step, and an external message cannot say it: the answers of its
  commands under way must be rejected, as a start rejects them.
- **A declared `tell` that gives several messages**, as a list, or one `tell` for each. Asked by an application on 26
  November 2026 ([`application-report-0.9.md`](records/application-report-0.9.md), point 2), which told a time and a
  lock as one message made for it. Deferred the same day, reasoned and not run: a declared `tell` is a condition, one
  value that holds in a state and is compared with `Equal`, and a message with a field for each fact says it. A list
  would keep what each child was last told item by item, and say which items a change tells again, for one case.
  _Reopen if_ a child that two parents use must shape its external messages for the declaration of one of them, or a
  child must tell which of two conditions changed and its own state cannot say.
- **A `listening` that reads the children's outputs**, as a parent's own `subscriptions` does since step 95, 26
  November 2026 ([`subscriptions-read-outputs.md`](records/subscriptions-read-outputs.md)). Deferred the same day,
  reasoned: `listening` is read once every child is in place, so it could, with no order among the children, but every
  option of a declaration reads the parent's own state alone, and no program has asked for it. Added later, it breaks
  nothing. _Reopen if_ a program must run a child's subscriptions only while another child's output says so.
- **The check of step 87 on Firefox** (`bun run test:browsers`). Deferred by the owner on 26 November 2026: on the
  machine of the step, Windows 11 build 26300, the Firefox of Playwright 1.65.1 (`firefox-1572`) does not start, even
  installed again with `--force`. The event log says that the assembly `mozglue`, which `firefox.exe` depends on, could
  not be found, though `mozglue.dll` is beside it; Smart App Control is off, and Code Integrity blocked nothing. The
  tests pass on Chromium and WebKit, 294 of them, and step 87 renames, with no behaviour of a bridge changed.
  _Reopen if_ Firefox starts on this machine (a newer Playwright, or a cause found with `sxstrace.exe`, which needs an
  administrator), or the CI runs `test:browsers` on Firefox: then it runs once at the commit that closed step 87.
- **A child whose program is loaded as the run goes**, so that a bundler may split its code from its parent's. Deferred
  on 2 December 2026, reasoned and not run, on no report: `child`, `childWhen` and `childById` take the program
  itself, before `make`, so the code of a parent holds its children's. A declaration that took an effect giving the
  program would have the library run the load, keep a child that the state lists and that is not loaded yet, and tell
  the parent of a load that failed: a state of a child that every tool and every reading of `children` would learn,
  for a use that no program has shown. Until then an application loads the code before `start`, or runs the piece as a
  program of its own once its code is there. Added later, it breaks nothing. _Reopen if_ a user's application is too
  large to load whole before its first draw, and the piece to load later must be a child, for what its parent tells it
  or reads of it.
