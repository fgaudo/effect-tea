# Roadmap

What is to be done now, and nothing else. Each step names its model and effort, what it depends on, and how to tell
that it is done, and its choices are made by "Deciding" in [`AGENTS.md`](AGENTS.md), without the owner. A step done
is removed, with the reason in the commit, and leaves its number unused. An item rejected goes to
[`docs/rejected.md`](docs/rejected.md), and one deferred to its "Parked, not rejected", with what would reopen it, in
the same commit. How an item came to be is in a record of [`docs/records/`](docs/records), or in the commits, not
here.

## How the steps run

One after another, in the order of "Next, in order", each in a context of its own (a workflow per step, or a session per
step), and with no question to the owner but those of "Deciding". An agent of the step's model and effort does the step.
Where the step changes what `change-engine` covers, or the types of an export, an agent that wrote none of it, on
Opus 5.5 at `high`, then runs the checks of its "Done when" and reads its diff against "Deciding" and the step, and the
step against `docs/invariants.md`; the first agent fixes what it finds, twice at most. A step of names, of documents or
of a tool of `tools/` is read so by the agent that did it. A step whose checks still fail stops the chain, with a
report. A step ends in one local commit, with its decisions in the body, and takes itself out of this file. Before each
step, the use of the owner's plan is read where a tool reports it: a step that the rest of the week cannot pay for waits
for the reset.

## Open problems

A lead of the search (`bun run interleavings`) goes here with its seed and path, until a fix leaves a deterministic
test of it. A finding of a review goes here with its `test.failing`, until its fix removes the mark and the item. A
problem whose fix is due before a step of "Next, in order" leaves this list for a step of its own there.

The three below are of the review of the decisions of a187bd1, on 22 December 2026, by three reviewers apart.

- **What a declaration tells does not reach the children "each to its end" where a handler starts another child of their
  name.** The doc comment of `make` says "in the order of the names in `withChildren`, then of the ids, each child to
  its end". Rows 1 and 2 are told a new value, and each answers with two events. The handler of row 1's first event adds
  row 3, and leaves the value as it is: row 2 is told in that handler's step, before row 1's second event is handled.
  Test, marked: `src/compose.test.ts`, "what a declaration tells reaches the children in order, each to its end, where a
  handler starts another child of their name". `docs/rejected.md`, "Promising in what order the children still to be
  told hear their declared value", says that no sentence gives this order, and that "what each child is told in the end
  is the same": a child told by its declaration which row answered last ends told row 1, and row 2 under the other order
  (`src/review-decisions.test.ts` of the local branch `worktree-agent-a24d79c2711b1cdf6`, 8756da0, "the badge is told
  row 2 in the end"). To decide: the sentence takes the exception, or the siblings that wait are left to their turn,
  which the reviewer says passes the tests of `compose.test.ts` and of `composition.test.ts`, not checked since.
  `src/composition.test.ts` takes any of the readings, so it does not see this order. What holds, over 20,000 histories
  on three levels: each child was last told the value of its parent's last state, none twice, and none a value that no
  state declared.
- **`volume`: a mouse pressed twice before the drag of its first press listens drags the slider to the second press.**
  Pressed on the track, released, and pressed again beside it, in one task: the slider goes to where the second press
  is, and the drag stays open and follows the mouse. `Pointer.moves` names a pointer, and not a press, and a mouse is
  always pointer 1 (`examples/volume/pointer.ts`). Test, marked: `examples/volume/pointer.test.ts`, "a mouse pressed on
  the track, released, and pressed again beside it before the drag listens drags nothing". Seen in happy-dom, with
  events that the test dispatches: a browser needs a page held up for as long as a double click, which was not shown.
  Step 161 may take this source away, so the fix waits for it.
- **`timer`: the bell does not ring in WebKit, and leaves an `AudioContext` open at each ring.**
  `examples/timer/main.ts` opens an `AudioContext` as a timer ends, a minute or more after the user's last click. WebKit
  leaves it suspended, as its rule for audio with no gesture says: no tone, `onended` never comes, and `close` is never
  called. Chromium and Firefox ring. The block is in page 4 of the tutorial too (the region `bell`). Test:
  `examples/review-decisions/timer-browser.test.ts` of the local branch `worktree-agent-a72031e0649fe06b0` (c78d8fe),
  "rings, and closes what it opened, in WebKit", run again on 22 December 2026: `played: false`, and `interrupted`. It
  is not on `main`: it takes a minute of real time in a real browser, and Playwright evaluates in WebKit as if in a
  gesture, so a test that polls the page passes. Seen in Playwright's WebKit on Linux, not in Safari. The fix finds the
  test a home.

## Leads

What a task or a review found that no failing test shows and no user met ("How a decision is taken and kept" in
`AGENTS.md`): a line each, with what would show it, as the test of the types that would hold a lead of the types, or
the case of the inference matrix (`bun run inference --filter <case>`). A form that no page shows is no lead ("What
the library owes, and to whom" in `AGENTS.md`). None is a step of its own: they are weighed together before a release,
and one not taken then goes to `docs/rejected.md`.

The first are of the hunt of 22 December 2026. Its measures were taken once, on a machine that five sessions shared.

- **Forms of the guide that the search may not draw** (`src/interleaving.test.ts`). The engine's session of the hunt
  names eight (`git log -1 --format=%B claude/hunt-engine-1dce01`, "Suspects ruled out"): commands in `init`, several
  commands in one step, an answer given at once, a key listed twice, a `Stream.callback` fed by plain code, a
  subscription whose message removes its own key, an acquire or a release that takes time, and a stop early or once
  quiet. Its own search of them found nothing, over 3000 histories by 2 schedules on three seeds, and was not kept.
  Each form, read against the generator and added where it is missing, with its line in the test of what the scenarios
  reach, would show what it hides.
- **One step with some 130,000 events or commands kills a tool on Node, and not the run**: `applyAll`, `simulate` and
  `Stage` append with `push(...list)`, which throws a `RangeError`. A program whose one message returns 130,000 events,
  given to `rehearse` on Node, would show it.
- **The end of a run whose commands all die as they are stopped takes more than linear time**: 2607 ms for 8000, where
  316 ms if none dies. By a reading, `record` in `src/core.ts` copies and scans the register at each death. A profile
  would show it.
- **The heap on Bun as keys come and go at once** grew by 2645 kB over 60,000 messages, and by less than 10 kB on Node.
  It may be the jobs that wait. The same history, with the heap read once the queue is empty, would tell.
- **The feed of "Subscriptions" whose filter is a command**: two commands run at once, so a `Feed.filter` that waits may
  leave the older filter in force. The code of the page, run with a first call slower than the second, would show it.
- **"Running" advises to interrupt the run on `pagehide`**: a page that the browser restores from its back/forward cache
  would then be dead. A back to such a page, in a real browser, would show it.

The two below are of the review of step 148, by tests that it did not keep.

- **A checkbox that the state locks, drawn with no handler and not disabled, stays as the user clicked it** where
  nothing else hears the click: no message is sent, so no draw comes. A click on such a checkbox, in happy-dom, would
  show it.
- **A list box, `<select size="3">`, in a row that hears `mouseup` or `pointerup`, loses what the user chose**, in
  Chromium and in Firefox, with snabbdom and with React alike. A case of the matrix of `bridges/browser.test.ts`
  ("each control in a row that hears an event of the act that changes it") would show it.

The two below are of the readings over steps 143 to 156.

- **Forms of the guide that the model of the composition does not draw** (`src/composition.test.ts`): another id in the
  place of one with the very same flags, a handler that keeps the very same own state and tells a child, `ids` without
  flags, `child`, `key`, a name with no declared `tell`, a listing that is no array, flags made anew at each call, and
  `listening` of a child alone. Examples of `src/compose.test.ts` hold the checks of the first two, seen by a mutant of
  each, and the others were read and not tried. The review of 22 December 2026 drew all of them against a model of its
  own, over 80,000 histories, and found nothing: its program, not typed, is on the local branch
  `premise-143-156-compose`.
- **With snabbdom, a `change` that reaches the control of another page.** A click on a checkbox, in a row whose click
  opens another page, draws that page's checkbox in the same element, where neither has a key. The checkbox stays as
  clicked, and its `change` runs the new page's handler: the check is stored for the new page. React stores it for the
  old one, and with a key on the row nothing is stored. Seen in the three browsers by
  `bridges/review-reuse.test.ts` of the local branch `premise-143-156-bridges`. What would settle it: whether a page
  shows such a row, and whether "Composition", "Advice", is right that the package's bridges need no key there.

The four below are of the review of the decisions of a187bd1.

- **An event of a child that an earlier event of the same step dropped or started again is still handled, with its id.**
  A handler that then tells that place reaches the new instance, or is a `CompositionDefect` where the child is gone,
  and no page says so. A child that raises two events, whose first handler starts it again and whose second tells it,
  would show it.
- **The records of `school`, in its `main.ts`, share their three failures between two loads of physics.** Its comment
  says "the first three loads of physics fail, all the tries of one command". Physics opened, left and opened again
  within 400 ms, with a look for "Could not load", would show it.
- **The `Unscored` case of the editor of `school` carries `last`, which no state reaches with a value**: how the last
  save ended always comes with a score as its text. "Model", "Advice", asks for only what makes sense in a case.
  `examples/review-decisions/school-editor.test.ts` of the local branch `worktree-agent-a72031e0649fe06b0` holds the
  test, marked.
- **`examples/react-native/App.tsx` under Fast Refresh may start a second `notes` with the first listener of the back
  button still there.** The module evaluated twice under Metro would show it.

## Next, in order

The readings over steps 143 to 156 are done, in the commit "The readings of the promises and the premises over steps 143
to 156": the next readings start from it, and are due before the first release after 0.12.2 that breaks a promise.
0.12.2 breaks none.

Step 164 comes of a review of the decisions of a187bd1, and is due before 0.12.2 as step 157 is. Steps 159 to 163 come
of a reading, on 22 December 2026, of the bugs fixed since 0.12.0: of 18, 2 were of the engine, 2 of the composition, 5
of the bridges and 9 of the examples and the guide. Each bug had brought a check. These steps take a mechanism out, or
change a promise, and each names the bug that a test showed. None of the five holds 0.12.2 up.

### Step 157: `Host` loses the death of its run while a transition of the application waits

Fable 5.2, `high`: the constraints pull apart. It depends on nothing, and comes before 0.12.2.

The application opens its next page in `startTransition`, a part of that page suspends, and React keeps the page there,
with `Host`, whose run dies then. `Host` renders, sets `told` and throws. After a render that errored, React renders at
once again with every lane that waits, the transition included. So the next page has no `Host`, or has it behind a part
that suspends: no boundary got the throw, and the cleanup finds `told` set. The death is told to nobody. It was so
before step 149. The tests are marked, in `bridges/react.test.ts`, "while a transition of the application waits", and
fail in the three browsers too.

What is known of a fix:

- `told` is written by a render that React may drop. Nothing in the cleanup tells a removal by the boundary that got
  the throw from one by that second render. A count of the renders would rest on how many React makes.
- Thrown in the layout effect, the death is an update of the boundary, and no render errors. It is then lost where the
  same commit removes the boundary, which `docs/rejected.md` holds, with its test. Not tried: whether that throw mends
  the two marked tests, and whether the boundary's end can be told from `Host`'s alone.
- Reported by the cleanup in any case, a death that a boundary got is told twice, which the doc comment of `Host` rules
  out.
- Not tried, and the road to try first: a death told without asking what React did with a render. The fiber that awaits
  the run gives it to `reportError` as the run ends, once, mounted or not, and `Host` throws it in each render while its
  state has it, for a boundary to put its page in the place of the program's: no `told`, no `due`, no layout effect, and
  no write in a render. The two losses fixed in 0.12.2 and this one were each of a mark of what React had done. It
  changes a promise: a death that a boundary gets is reported too. That is breaking (`release`), where 0.12.2 breaks
  nothing: the step says whether 0.12.2 then breaks, or goes out with the loss named while the change waits for the next
  release that breaks.

Done when the two tests pass without their mark, with every test of "a run that dies", but those that hold a promise
changed, which change with it; and `bridges/review-host.test.ts` of the local branch `premise-143-156-bridges`, run with
its transitions from the seed that found the bug (1000, 7 histories of 2500), finds none, and is weighed as a property
of `main` (`premise-review`). Or when the loss is weighed as one that no design avoids: it is then named in the doc
comment of `Host`, in `docs/invariants.md` and in `docs/rejected.md`, with a changelog entry, and the two tests go.

### Step 164: the sentences that 0.12.2 adds say what holds

Opus 5.5, `high`: promises, each changed one sentence at a time. It depends on nothing, and comes before 0.12.2, which
would publish them.

The review of the decisions of a187bd1 found three sentences of that commit false, each by a test run again on `main` on
22 December 2026.

- **The order of a parent's events**, in the doc comment of `make` (`src/compose.ts`): "Its own parent handles its
  events in the order they were raised". It holds of the events of one step. Where a handler of its own parent makes the
  parent act again, the event of that answer is heard before those that the first step raised earlier: 1, 3, 2. The code
  does what "Events and external messages" says, "the events of a step are handled in order, each to its end". Test,
  marked: `src/compose.test.ts`, "a parent's events are heard in the order raised, where a handler of its own parent
  tells it what it answers with an event"; the same by a declared value that the handler changes is in
  `src/review-decisions.test.ts` of the local branch `worktree-agent-a24d79c2711b1cdf6` (8756da0). The sentence says
  less too: it names the handlers run for the answers to what the children are told, and not those run for a child's own
  message, where the order holds as well.
- **The select of WebKit**, in "Writing a bridge", "What is left out", and its line of `CHANGELOG.md`: "a select whose
  same choice is rejected twice in a row". It is too weak: a choice that was stored is lost too, where the program puts
  the old value back and the user makes it again, as after a save that fails, and so is the first choice after the
  program set a value; React loses them as snabbdom does. And it is too strong: only a choice made with the keys is
  lost, a press of the mouse on the select or a new focus ends it, and a list box is not touched. The programs, of plain
  DOM code and of both bridges, are in `bridges/review-decisions/` of the local branch
  `worktree-agent-ac1dc767d0ef6613a` (29b5a2b). What they measured: WebKit reports a choice made with the keys only
  where it differs from the last that it reported, or from what the select held as it got the focus or was last pressed
  with the mouse, and a value set by a script does not count. The test of `bridges/browser.test.ts` that holds the limit
  relies on the page that the test before it left, so it fails run alone, and it draws neither React nor the stored
  choice.
- **The entry of `docs/rejected.md`** "Promising in what order the children still to be told hear their declared value":
  two of its reasons are false, by the open problem above. It is written again with what that problem decides, or with
  the facts alone where it is still open.

Done when each sentence is true of the tests named and no stronger, the marked test of `src/compose.test.ts` gives way
to one of what holds, unmarked, the test of the select runs alone and draws the stored choice with both bridges, and
`bun run comments`, `bun run test` and `bun run test:browsers` pass.

### Step 158: the notes of `react-native` are tested on any state

Opus 5.5, `medium`. It depends on nothing. "Testing", "Rules", asks a program's test to draw its states, and to check
for any of them that the model holds what `update` accepts and that it is data. The tests of `notes.ts` take three fixed
states (`examples/react-native/views.test_jest.tsx`, "the model holds what update accepts"), and none checks that the
model is data: the project in which they run (`tools/react-native/check.ts`) installs no fast-check. The program is
pure, and needs no React Native to be tested.

Done when a property over drawn states checks both, seen to fail on a model that holds a function and on one that holds
what `update` rejects, and `bun run test:react-native` passes.

### Step 159: the rule of fixes asks for a design first

Opus 5.5, `medium`. It depends on nothing.

The rule of fixes (`docs/premises.md`, "Reviews and fixes", and `change-engine`) says that a bug that escaped is a bug
of the search first. So each bug has added a check: a cell, a generator, a mutation, a sentence. The one kind of bug
that stopped coming stopped by a design: the testing tools had more than fifteen fixes from 0.8.0 to 0.11.0, and the
review over steps 143 to 156 found none, since they play on the engine's store.

The rule asks first which mechanism the bug needed, and whether it can go: taken out, made one with another, or its
promise narrowed. The generator of the search comes second, for what stays. It is written in the place of the sentence
that opens the rule of fixes, and adds none. The paragraph before it, which places a bug as the library's or a
dependency's, stays first: whose the bug is, then which mechanism it needed, then the generator.

Done when the rule says so in its one place, and `change-engine` and `premise-review` say it by a link.

### Step 160: a defect recorded wakes nobody on the stack of what records it

Opus 5.5, `high`: it keeps invariants. It depends on nothing.

A defect recorded completes the register's `died` (`makeDeaths` in `src/shell.ts`), and a fiber that waits on it runs
on that stack. Inside a step the engine owes that wake to the `finally` of the outermost call (`owe` in
`src/engine.ts`). Outside one, `owe` acts at once: the end of the run, and what whoever runs the program does with its
cause, run in the middle of the function that recorded. So "a thunk writes first and offers or completes last" is kept
by hand at each site that records outside a step: the `model` and the `die` of `src/run.ts`, and each fiber that dies.

The fact: a model that throws was made twice (a187bd1). It is the third bug of code that enters the engine in the
middle of what it does, after the two of 0.11.0: a run stopped from a listener, and a scenario of `drive` woken inside
a step. `owe` closed those two, for a step alone.

What is known:

- `model()` and `die` could enter the engine as a dispatch does, under the same mark and the same `finally`, so that a
  record made there owes its wake.
- A fiber that dies records on its own stack, before its scope releases (`scopedIn`). What it writes after the record
  has not been read.
- The fix of a187bd1 left the test of its sequence alone, where the rule of fixes asks for a generator. In the search,
  whoever runs the program only stops the run (`Stop` in `src/interleaving.test.ts`). `src/reads.test.ts` of the local
  branch `premise-143-156-engine` draws its reads.

Done when the search draws a read of the model and a send by whoever runs the program as the run ends, seen to fail on
the `src/run.ts` of before a187bd1; then the test "a model that throws is made once, and is one defect, though whoever
runs the program reads it as that defect ends the run" passes with the record first in `model`, as it was, and the
mutation of that order goes, since no test kills it; each site that records owes its wake, or has a sentence of
`docs/invariants.md` that says what it writes after; the moment "a defect recorded outside a step wakes at once" leaves
the table of "Who may act, and when", or stays with its reason; and the checks of `change-engine` pass.

### Step 161: the effects of a step start before the browser handles its next event

Fable 5.2, `high`: the constraints pull apart. It depends on step 160, which changes what the `finally` of a call owes.
It is a spike first, on a branch of its own.

A subscription that a message asks for starts a task later. The fiber of effects takes its jobs from a queue, and
Effect resumes it through its scheduler, which in a browser is `setTimeout(f, 0)` (`MixedScheduler`, in
`node_modules/effect/src/Scheduler.ts`, Effect 4.1.6). A browser may send events before that timer.

The facts: `volume` lost the moves made right after the press, in 20 quick drags of 40 in Chromium (a187bd1), with its
drag written as "Subscriptions" showed one; the back button of an application on Android, on 8 December 2026; and the
address bar of `school`. Each brought the guide another way to listen: a subscription, a source bound to the `App`, and
a source that keeps what came before it listens (`examples/volume/pointer.ts`). A user must tell which of them a source
needs, and a wrong choice is an event lost in silence.

It reopens "A bound on how far the effects lag behind the state" and "A hook called in the step as a key comes and
goes" of `docs/rejected.md`, by the first fact. What is asked is less than a bound: that a job whose stops wait for
nothing is done before the browser handles its next event, as the bridge to snabbdom draws before it.

What is known:

- `FiberSet.run` and `FiberMap.run` run a fiber at once on their caller's stack, as documented. So a job done in what
  the outermost call owes, or in a microtask, starts each subscription as far as its first wait.
- The gone keys of a job are awaited before its starts. A release that waits holds the starts of that job and of the
  later ones, by need: no design promises more than a job whose stops wait for nothing.
- A fiber resumed on the stack of whoever completes what it waits for is an open premise, which holds no promise
  (`docs/premises.md`). A design that rests on it has today's delay where the premise falls, and the guide promises
  nothing of it.
- Code of the program would run in the call of the dispatch: `listen` and `runCommand`, each as far as its first wait.
- A source that asks for an answer as it calls, as Android's back button, stays bound to the `App` in any design.

Done when a design is taken or rejected, by a measure. Taken: the drag of `volume` written as a plain subscription to
the events of the page, as its `main.ts` was before a187bd1, loses no move in 40 quick drags in Chromium and in
Firefox, measured as the review did (`examples/review/browser.ts` of the local branch `premise-143-156-examples`);
"Subscriptions" teaches one way for a source that only sends; and the checks of `change-engine` pass. Rejected: the two
entries of `docs/rejected.md` say what the spike measured; "Subscriptions" gives one rule by which a user tells a
subscription from a source bound to the `App`; and a drag is no longer its example of a subscription. Taken, the
ceilings of words of "Subscriptions" and of "Structuring a program" go back by the 20 words that a187bd1 raised each
for, with the sentences that they were raised for.

### Step 162: the report of a crash is written once

Opus 5.5, `high`: the types of an export (`change-api`). It depends on step 157, which changes how `Host` tells a death.

Every program that `start` starts is run with the same line: it reports the crash of the run, and takes an interruption
for no crash. The line stands in the `main.ts`, `main.tsx` or `App.tsx` of ten examples, in "Running" and in the
tutorial. The fact: from 12 November 2026 to a187bd1 it was written with `Effect.tapCause`, which reports nothing once
the run is interrupted. `Host` applies the same rule itself, to the exit of the fiber (`bridges/react.ts`), so a program
under `Host` writes none of it. The rule is the library's: every defect is in the cause of the run, and a cause of
interruptions alone is a stop.

To weigh, by "A function earns its place" of `AGENTS.md`: an export that is the one place where that rule is applied,
which `Host` and each example go through, against a name over `Effect.onError`. It writes no log of its own: whoever
runs the program gives what is done with the cause.

Nothing ties the copy that `test/guide.test.ts` tests to the files: a reviewer put `Effect.tapCause` back in
`examples/list/main.ts`, in `examples/timer/main.ts` and in `App.tsx`, one at a time, and the typecheck, the lint, `bun
run comments` and the tests passed each time (the report of c78d8fe, not run again). `App.tsx` alone is loaded by a
test, `views.test_jest.tsx`, for its `pressBack`.

Done when the rule is written once, `Host`, the examples, "Running" and the tutorial go through it, and the tests of
`test/guide.test.ts` hold it, and not a copy of the block. Or when the export is rejected, with an entry of
`docs/rejected.md`: the copies of the examples are then one module of theirs, with those tests on it.

### Step 163: the list of mutations is judged for what it misses

Opus 5.5, `high`: a review. It depends on steps 160 and 161, which change the engine first.

Each check has a mutation, written by hand (`tools/mutations/mutations.ts`), so the list holds what its authors thought
of. The facts, of the readings over steps 143 to 156: an engine that kept every rejected message passed the 726 tests of
`src/`, and a parent that handled its events in the reverse order passed all 1129. It reopens "A framework of mutation
testing (StrykerJS)" of `docs/rejected.md`, whose entry says: reopen if the list is to be judged for what it misses.

One run, by a script that is not kept on `main`, as a reviewer's program is not: over `src/core.ts`, `shell.ts`,
`engine.ts`, `run.ts`, `compose.ts` and `dispatch.ts`, each statement taken out, each pair of statements that follow
one another swapped, and each condition negated, with `bun run test` on each mutant.

Done when each survivor is read as one of three: a promise that no test holds, which gets a test seen to fail under the
mutant; a behaviour that is unspecified, which gets nothing; or a mutant that changes nothing. The commit gives the
count of each, and the entry of `docs/rejected.md` says what the run found, and whether one is due before a release.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **0.8.0 to 0.11.0 are published with bugs that a later release fixes**, each under "Fixed" in `CHANGELOG.md`.
- **A report to React of a select that loses what the user chose.** A controlled `<select>` with `onChange`, in a form
  whose `onInput` sets a state, is given its old value before its `change`, in Chromium and in WebKit, with React
  19.3.0 alone ("Writing a bridge", "What is left out"; `bridges/browser.test.ts`, "a select in a form that hears its
  input"). The test passes again, with `keeps` true, once React keeps the select.
- **A report to WebKit of a select that sends no `change`, and whether the bridge to snabbdom works around it.** With
  plain DOM code and the keys, WebKit sends neither `input` nor `change` for a choice that it reported last, though a
  script has changed the value since, where the HTML Standard sends them each time the user picks an option ("The select
  element"). Seen in Playwright's WebKit 27.2 on Linux, not in Safari. No open report was found, by some twenty searches
  of the titles: bug 12701, of 2007 and fixed, has the same symptom, and bug 23721 is near. The draft is the local file
  `scratch/webkit-select-issue.md`, which git ignores. A prototype of the bridge sends the `change` itself as a key is
  released, where the select shows neither the value drawn last nor the one reported last
  (`bridges/review-decisions/snabbdom-reporting.ts` of the local branch `worktree-agent-ac1dc767d0ef6613a`). It passes
  the reviewer's five cases in the three browsers, run again here, and the reviewer says it passes every test of `bun
  run test:browsers` but the one that holds the limit. It costs a mechanism for the bug of one browser, events whose
  `isTrusted` is false, and a wrong value shown while a key is held; nothing is tried for React, whose bridge does not
  reach the element. It rests on what WebKit sends as a key is released: a premise, so the owner's (`docs/premises.md`,
  "Reviews and fixes").
- **1.0.** Not before the library has been made known and used by others for at least one or two months: only then
  may 1.0 be decided, with what its users have asked of the API, after a reading of the promises and a review of the
  premises over everything. Until then, releases stay at 0.x.

## Any time

None of these waits for the steps above, nor holds them up, and "proceed with the roadmap" takes none of them. Each is
for Opus 5.5, `medium`, but where it says otherwise.

- **What a real browser has not run of the bridges.** Firefox runs in the CI alone (`bun run test:browsers`): on the
  owner's Windows machine, Playwright's Firefox does not start ("side-by-side configuration is incorrect"), so a test
  of the bridges runs in Firefox only after the owner's push. An IME is driven in Chromium alone, through its
  protocol: Playwright drives none in Firefox or WebKit, so a composition there is not run.
- **A benchmark that runs in the CI.** Many children, many messages per second, to keep what a message costs the event
  that sends it, and a model made only when it is read, from regressing. `bun run bench`
  (`tools/bench/subscriptions.ts`) measures a parent's subscriptions only, and `tools/bench/writes.ts`, run by hand,
  what a message that an element fills costs as a program stores its value, by its own `update`, through the `update`
  that `make` composes, and through a dispatch with its model read, and `tools/bench/children.ts`, run by hand too, what
  a step of a parent's own costs its children by id, by the form of `flags`; none runs in the CI. A CI machine's times
  vary, so what fails is a count that does not: how often `makeModel` runs, how many keys one message reconciles.
  What one step with many keys costs was measured by hand ([`left-points.md`](docs/records/left-points.md), the last
  item): a start for its cases. A tree of children costs no more than a list of as many
  ([`rejected.md`](docs/rejected.md), "A declaration of the composition of a large program").
- **A devtools bridge over `onApplied`** (e.g. Redux DevTools), with time travel through `init: { state }` and
  replay through `applyAll`.
- **An example of hot module reloading** that keeps the state, which the guide hints at (the view lives in a
  module of its own) without showing. It says what it does with a kept state once a declaration changed, which the
  library leaves unspecified ("Guarantees", "What is left to you"): `stateOf` makes a state of the new program from an
  own state and its children's states, and is a testing tool today.
- **An example of saving each state before its commands start**, which the guide names ("Running", "Work that must
  wait goes to the effects of the program") without showing: `onApplied` offers the state to a queue, a fiber of
  whoever runs the program saves it, and a wrapped `runCommand` waits until the state its step heard is saved.
