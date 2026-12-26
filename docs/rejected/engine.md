# The engine and its guarantees, rejected

An entry is written, kept and reopened as [`rejected.md`](../rejected.md) says.

- **A bound on the messages applied in one call, with a defect past it**, for a listener of the `App` that answers each
  state with a message that makes another. Reasoned, 21 November 2026, decided against in step 57: an export and a
  number that nothing gives, for the few who subscribe to the `App` themselves. "What is left to you" names the case.
  _Reopen if_ a user's bridge or application meets the loop and cannot tell why, or a check needs no number.
- **A queue of the messages of one call that costs no more to drain on V8**, in the place of `pending.shift()`
  (`engine.ts`). Measured, 2 December 2026: one listener of the `App` that sends N messages in one call costs, on Node,
  7 ms for 10,000 and 4.4 s for 100,000, and on Bun it is linear. Only a listener on the stack of the step queues many
  at once: the bridges' send none there, and tens of thousands of sends in one call are a form no page shows.
  `Core.reconcile` costs as the listing of the keys does, which step 57 found needed
  ([`left-points.md`](../records/left-points.md), the last item). _Reopen if_ a user's bridge or application meets it.
  The fix is then a head index that resets as the queue drains: a bare index would keep every message of a long chain.
  (In full: `98c9168`.)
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
  written. The premise is listed instead ([`premises.md`](../premises.md), "One channel runs afresh each time it is
  run"). _Reopen if_ its test fails on an Effect the range accepts, or Effect says that a channel may run once.
- **Leaving "Only the run, and whoever runs it, interrupt them" to the program.** Reasoned, 19 November 2026, and
  weighed again on 24 November, when the owner closed the step that was to spike it and kept the guarantee: it would
  keep ways to end in silence (a run that hangs, a `hearNext` that waits for ever, a tool that succeeds) in a library
  that forbids them elsewhere. Of its six premises, four are documented since Effect 4.1.5, one is by the model, and the
  open one went on 26 November 2026, with the question it answered ("Asking a fiber which interruptions it received",
  below). Weighed again in step 61, by the values: a command that never answers ends in silence (value 1), which no
  simpler engine pays for (value 5). _Reopen if_ a fiber the run forks can be interrupted without the run's mark by
  anything but the program.
- **`onApplied` and `onIgnored` as effects, each call in a fiber of its own.** Spiked, 19 November 2026 (`542cb6d` on
  `spike/strict-interruptions`, against `c69b78f` on `spike/synchronous-options`): correct under 1,424 interruptions,
  but about 28% fewer messages a second, where functions gave some 7% more. The owner chose functions as the cleaner
  form: what must wait goes in a command, a subscription or the renderer. Lost: an option that waits, and an option's
  logs through the run's logger. _Reopen if_ a use needs an option that waits and cannot be a command, a
  subscription or the renderer.
- **`void` alone, or `undefined` alone, as the return type of `onApplied` and `onIgnored`.** Probed with `tsc`, 19
  November 2026: a function that returns an effect is assignable to one that returns `void`, so the types would take an
  effect the run never runs. `undefined`, theirs until 25 December 2026, refuses a function declared apart with no
  return type. `void | undefined` does neither, with TypeScript 5.9, 6.0 and 7.0 (`tools/smoke/consumer.ts`), though a
  function already typed `void` may hide an effect. _Reopen if_ a TypeScript takes a function that returns a value for
  one that returns `void | undefined`.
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
  tell the program's from the run's. The engine's way until step 106, 26 November 2026, dropped by a run: what that
  region fails with is not documented, so a guarantee rested on what Effect may change, and an interruption that the
  program made with the annotations of another fiber's stop was taken for the run's. A mark that names the fiber it
  stops (`Stopped` in `core.ts`) needs no answer of Effect's. Gates of tests still ask
  ([`premises.md`](../premises.md)). Not taken either, reasoned: a request to Effect for the rule, and a check of the
  premise as each run starts. _Reopen if_ a stop by the run must be told where no mark can reach, as in a fiber the run
  does not stop itself. (In full: `98c9168`.)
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
  of its own is drawn as a controlled one ([`synchronous-dispatch.md`](../records/synchronous-dispatch.md), E1).
- **A dispatch that records a defect with a fiber made for it, and asks the runtime which fiber it runs in.** Spiked,
  20 November 2026 (`26b2cc1` on `claude/spike-sync-dispatch-b4e430`), refused by the owner
  ([`synchronous-dispatch.md`](../records/synchronous-dispatch.md), E3): each half rested on a premise read only in the
  source. A synchronous `record` and a view model's defect recorded where it is read need neither. Its second premise, a
  fiber resumed on the stack of whoever completes its `Deferred`, was adopted on 21 November as a premise of the tests
  alone. _Reopen if_ a defect must be recorded where a synchronous `record` cannot, and Effect documents that
  `Effect.runSyncExit` inside a running fiber leaves that fiber the current one.
- **A bound on how far the effects lag behind the state.** Reasoned, 20 November 2026
  ([`synchronous-dispatch.md`](../records/synchronous-dispatch.md), E5): it needs a dispatch that waits, which a
  function called in a handler cannot be. Less than a bound, a step's job done before the browser handles its next
  event, was spiked on 23 December 2026 in three browsers (`14e2655` on the local branch
  `spike/effects-before-next-event`), and rejected by what it measured:
  - It is still no bound: of two drags with no pause between them it lost the second, 40 times of 40 in Chromium, so the
    guide could promise nothing. The view, on a track that captures the pointer, lost none with the engine as it is:
    what cannot be late is no subscription ("Subscriptions", "Advice").
  - It breaks programs that work. A subscription starts in the middle of the event that asked for it, and hears the rest
    of it: a menu that a click opens was closed by that click, 10 times of 10 in each browser, and never by the engine
    as it is. The guide leaves unspecified what such a subscription hears, and no test holds it.

  _Reopen if_ a dispatch may wait, or a source that cannot be late is found that neither a view nor the `App` can hear.
  (In full: `98c9168`.)
- **A job for the fiber of effects only while debug logs are enabled.** Refused in the same spike, reasoned: it would
  rest on how `LogLevel.isEnabled` reads the level. Done otherwise: the run writes no log, and a job is made only for a
  step that has effects, decided from the step alone. _Reopen if_ the run writes logs of its own again, and Effect
  documents how `LogLevel.isEnabled` reads the level.
- **The run's own debug logs**, of each message, rejection, message dropped and subscription. Removed 20 November 2026,
  reasoned, with the owner's yes ([`architecture-review.md`](../records/architecture-review.md), "A run without logs of
  its own"): the options with a queue log the same, every program paid a job for each message, and they needed two
  options, three sites of a defect, an invariant and a premise. Lost: the log of a message dropped before `update`.
  _Reopen if_ a user needs to see what no option hears, and an option cannot be given it.
- **Skipping the start of a subscription whose key went away before the fiber of effects reached it.** Reasoned: a
  check of what the thunk changes made in another fiber ([`invariants.md`](../invariants.md), "one thunk"), for nothing,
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
  ([`single-owner.md`](../records/single-owner.md), "Alternatives"): each applied messages after a defect, or rested on
  more mechanism than the form taken. _Reopen if_ a promise of the run comes to need a test that decides the order of
  yields again.
- **The shared core in a smaller form**: the guard alone, a core for `rehearse` alone, and the register of deaths as
  part of the step's state. Reasoned ([`shared-core.md`](../records/shared-core.md), "Alternatives"): each leaves the
  engine's semantics in more than one place, or makes every end of a fiber a write of the step's state. _Reopen if_ the
  run and the testing tools come to share less than a step, so that copies kept in step by a test cost less.
- **Telling `onIgnored` whether a rejected message came from the frame of the current state.** Reasoned, 16 November
  2026: the run has one dispatch and cannot tell a frame without a change of `Dispatch` and of every bridge, and
  reporting what the view model holds and `update` rejects is the runtime check that "`reject` means one thing" rules
  out; `onIgnored` is given the state and the message, so an application may compare them. _Reopen if_ rejections in
  production are shown to hide bugs the property tests cannot reach, and a frame can reach the run without a change of
  `Dispatch`.
- **A bridge that tells the run which state it drew**, so that the run names the instances of that state in each
  message of a view, and a tap on a child started again since is rejected with no change to a program. Reasoned, 26
  November 2026, in step 92 ([`instance-in-view.md`](../records/instance-in-view.md)): it holds exactly where a dispatch
  that names its instance holds, a handler of a draw older than the state, and not where a renderer has given the
  elements of the old child the handlers of the new one. It costs a rule of every bridge that nothing checks, a
  function of every program that names the instances of a message, and a run that knows of frames. A view gives its
  dispatch the number instead, which `makeViewModel` reads. _Reopen if_ a renderer can tell the bridge which draw the
  screen showed when an event was made.
- **Telling a program that was started and never run, as it runs**: a `dispatch` that throws, a warning or a log.
  Reasoned, 21 November 2026, with a second opinion: the library itself makes such programs (a server's first draw, a
  render React throws away, `Host`'s microtask), and nothing tells a forgotten `run` from one left out on purpose. A
  `run` left out of `start`'s result is a variable a linter reports. _Reopen if_ such a signal is found.
- **A tilde as the peer range of Effect** (`~4.1.6`), with a release of the library at each minor of Effect. The range
  from 17 to 26 November 2026, which the owner kept on 23 November against a caret
  ([`premises-and-range.md`](../records/premises-and-range.md)) and undid on 26 November. Reasoned, on a new fact:
  Effect's answers (Effect-TS/effect#10683, Effect-TS/effect#10878) left premises that it will not document, so the
  tilde would have meant following each release of Effect for good, and it kept no broken Effect out, since a patch
  may change what a minor may. The promises that rested on what Effect may change were narrowed instead, and the last
  one was given another design in step 106 ([`premises.md`](../premises.md), "The rule"). _Reopen if_ a promise comes to
  rest on an open premise that no design avoids.
- **A check of the version of Effect by the library**, as it loads or as a program is made. Reasoned, 27 November 2026
  ([`application-report-0.10.md`](../records/application-report-0.10.md), point 3): bun installs an Effect below the
  peer range with no warning, and two upgrades by coding agents ran so. The range is what a package manager enforces, as
  npm does, and the check would read Effect's version as the program runs, one more premise, to refuse an Effect on
  which the library's tests pass (4.1.5, in step 109). The changelog puts the entry of a peer range first instead.
  _Reopen if_ a program is found to misbehave, with no error, on an Effect below the range.
- **A child whose defect its parent hears**: a defect of a child, of its commands or of its subscriptions drops that
  instance and tells the parent, while the run goes on. Reasoned, 2 December 2026, on no report, and again on 5
  December, on the report of the entry below. The engine could do it. But the run that dies of a bug is how the bug is
  loud (value 1; "Running", "When a defect happens"), and a parent that hears it and goes on hides it. Nor does the
  child bound the bug: what its `external` rules out rests on what its parent tells it, so the defect may be the
  parent's. A failure that is no bug is a message already, and a piece that must outlive the bug of another is a program
  with a run of its own. _Reopen if_ a user reports an application that a throw nobody foresaw took down, in a piece it
  could do without, where a run of its own could not hold that piece. (In full: `98c9168`.)
- **A third answer of a step, beside `reject` and `defect`, for a bug that a program can go on from.** Asked by the
  owner, as the user of an application, on 4 and 5 December 2026: the `update` of a choreography throws `defect` on a
  timer's message outside its phase, and a bug in an animation then ends the run of the whole application. Weighed in
  step 144. The library owns a concept only where something of the library reads it, and nothing of it reads how grave a
  bug is, which is a policy of the application. Rejected:
  - **An answer that throws, and leaves its step untaken while the run goes on.** Reasoned: in a piece that its page
    waits for, it leaves the screen locked, where a crash would not (the owner's counterexample), and the branch that
    answers does not see who waits.
  - **A field of a step that carries the bug.** Spiked (`fd258a6`): a program writes it today, as a step to a state
    known to be right, with its event and a command that reports the bug, which a test reads. A field would be a second
    way to say it (value 3), and one more list for `andThen`, the composition and each tool (value 5). "Rejections and
    defects" teaches the command, as an advice: of two readers who wrote three programs from it, one took the step and
    one `defect` at one same branch, each defensibly, so an answer of the API would have no rule to go by.
  - **An option of `run` that decides for each defect of a step.** Reasoned: an application cannot tell the defects
    apart but by `on` or the text of a reason, and going on is worse than dying where the message lost was a fact, or
    was to stop something.
  - **A defect given to the root's `update` as a message.** An application of the owner's had it, and dropped it: one
    handler knows neither the piece nor a state to go to, and a throw that nobody foresaw went on too, with no test
    failing.
  - **`reject`, with an `onIgnored` that reports.** Reasoned: it hides the bug from the tests and from the reader.

  A `makeViewModel`, an `output` or a `subscriptions` can carry no command, and that is no gap known: its assertion says
  that a state cannot be, and nothing it returns would change that state. _Reopen if_ a user reports a bug to go on from
  in such a function all the same, or an application whose report was lost because the run ended before its command
  started. (In full: `98c9168`.)
- **The jobs that waited offered before the fiber of effects is forked**, so that the effects of the first state start
  on the stack of whoever forks `run`. Spiked, 2 December 2026, on `e89b794`: `test` and `interleavings` passed with no
  test changed. Not taken: the first effects start there only because a `Queue.take` on a queue that holds values takes
  them without yielding, which Effect does not document, and four tests of `start.test.ts` would rest on it. Forked
  first, the effects of the first state start as those of every later state do, and nothing rests on when. _Reopen if_
  Effect documents that such a take does not yield, and a program is found that needs its first effects started as `run`
  is forked. (In full: `98c9168`.)
- **Code written twice in `src/`, made one.** Weighed on 23 December 2026, over what a search of clones and a reading
  found. The check that an instance is still the one there, in three places of `compose.ts`, and the value of a `Turn`,
  read in two: a few lines each, in the code that two models and the histories agree on. How a handler is called, by
  `hear` and by `messagesSentBy`: a property holds the two alike. What a call fails with after a defect, in `failed` of
  `rehearse` and in the `viewModel` of `drive`: five lines. The type `Needed`: a copy made for the declarations of a
  consumer. The rest is signatures. _Reopen if_ a bug is found in one copy that another has not.
- **A last word of a run**, an effect made of its last state as it ends, so that a part gives up what its state holds
  with no service that notes it; **or the commands of the last step started all the same**. Missed by a trial
  (`e7dbf50`), whose program told its service by a command that the page pays. Spiked on 26 December 2026, in step 214,
  over `start`, where an effect around `run` says as much already (`examples/recipes/last-word.test.tsx` of the local
  branch `spike/last-word`). A seat whose request is under way as the run ends is in no state: the last word loses it,
  so the service stays, and gains only that a seat whose time has ended, which the state has dropped, is not given up.
  Where the page pays and takes the part away in one draw, no state hears of the payment, nor does a `ref` that a render
  sets, as the trial's. The client that pays knows it, and keeps the seat ("Recipes"). A command started as the run ends
  would begin a save to cut it (reasoned). _Reopen if_ a program must do, as its run ends, what its state alone knows,
  and neither a component of its view nor whoever starts it can.
- **A subscription's source told whether its key is current**, as an `isActive()` given to `listen`. Reasoned, 8
  December 2026, from a user's report: Android asks at each press of the back button whether the app takes it, and a
  source that answered by whether its subscription ran answered of an older state. The reading closes one side alone,
  that of a key that is gone: once a key is there, nothing listens yet. The `App` answers both, for the plain code that
  starts the program: `viewModel()` reads the current state, and `dispatch` applies its message before it returns.
  _Reopen if_ a source must answer by the state where no code can hold the `App`. (In full: `98c9168`.)
- **A hook called in the step as a key comes and goes**, so that a source of the platform's is held and released in
  the call that changed the state. Reasoned, 8 December 2026, from the same report: a second kind of subscription,
  whose code acts inside a step, for what a listener of the `App` does already, told of each new state in the call
  that made it (`AGENTS.md`, value 3: a thing is done one way). Weighed again, 23 December 2026, after the drag of
  `volume`: the view hears that drag from its first move, and a hook would hear no more than a listener of the `App`
  does, the rest of the event that changed the state included. _Reopen if_ a listener of the `App` cannot do what the
  hook would.
