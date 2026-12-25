# The hunt for bugs of 25 December 2026

A review of the premises ([`premise-review`](../../.agents/skills/premise-review/SKILL.md)) over all of the code, asked
for by the owner as a hunt over several sessions. It collects, and decides nothing ([`README.md`](README.md)): a step of
[`ROADMAP.md`](../../ROADMAP.md) analyses it.

## What was read

The commit `ffda7b2`, by six reviewers on Opus 5.6 at `high`, each in a worktree of its own cut from it. Five have the
areas of the skill. The sixth has `./recorder`, which is not released yet. Each copy was checked: its base is that
commit, its tree is clean, and it changes no file but tests and programs of the reviewer's.

| Area                              | Branch                         | Report and tests        | Programs        | The rest  |
| --------------------------------- | ------------------------------ | ----------------------- | --------------- | --------- |
| The engine and the run            | `claude/hunt4-engine-9f1e23`   | `528806f`, with no test | the same commit | `ab94864` |
| The composition                   | `claude/hunt4-compose-eb8ab9`  | `73b53c0`               | `2e1a17c`       | `793c876` |
| The recorder                      | `claude/hunt4-recorder-393180` | `c1d4b32`               | `1037876`       | `f99e27e` |
| The testing tools                 | `claude/hunt4-testing-a92412`  | `54d14c3`, with no test | `870d896`       | `32eef5c` |
| The bridge to React               | `claude/hunt4-react-6b45ad`    | `a41195d`               | `54568bd`       | `3708dc3` |
| The examples and the guide's code | `claude/hunt4-examples-62a5df` | `dc5bc6f`               | `d4d79c9`       | `fa45a24` |

The report of a reviewer is the body of the first commit, with a table of what it read whole and what in part. The rows
read in part were read afterwards, and the body of the last commit says what came of each. The programs of the session's
own checks are on `hunt4-checks` (`704106f`), with a test of C2 (`d7425b7`).

Not read: the bridge to snabbdom, which no review covers, and the tests of the types.

"Checked" below is what the session ran itself, in a copy of its own at `ffda7b2`, with the marks `test.failing` taken
off. Each test failed there at its last assertion, and not in its setup. The weight and the fix are the reviewer's.

## Findings

### The bridge to React

**R1. The page of error stays in the place of a new start.** A program under `Host` dies, and the application hides it
with `<Activity>` in the same batch, as where it closes the tab once `reportError` tells it of the crash. The error
boundary is inside `<Activity>`, and the render is not a synchronous one, so none made in a click. Shown again, the tab
still has the page of error, and the program does not start anew. The doc comment of `Host` says that it throws a death
"until its effect ends", and "Bridges", "With React", says "While that effect lasts". React runs the cleanup of the
effect, and renders the hidden `Host`, before the microtask of the cleanup takes the death away (`follow`,
`bridges/react.ts`).

- Shown by: `bridges/react-findings.test.ts`, "a run that dies as Activity hides Host is not thrown once…".
- Checked: it fails on happy-dom, and in Chromium, Firefox and WebKit.
- Weight, by the reviewer: small. The death is reported once all the same. The test of `main` for this batch
  (`bridges/react.test.ts:1399`) runs under `act`, with the boundary around `<Activity>`.
- Ways out: throw only while the effect lasts, which reads a ref in a render; take the death away in the cleanup itself;
  or say less in the doc comment and in the guide. The reviewer tried the first with a fix of R2: the tests of the
  bridge passed.

**R2. The application hears one event twice.** The `fork` of `Host` builds a layer that takes time to acquire, by
`Effect.provide(run, layer)`, as `examples/recipes/booking.tsx` does, and nothing interrupts the acquisition.
`<Activity>` hides `Host` before the layer is made, and shows it again with another `tell`. The old program, which
`Host` has ended, is told the new value all the same, and raises its event. Then the new program is told it, and raises
the event too. An event that asks for a save asks twice.

- Shown by: the same file, "shown again by Activity with another tell, a program whose fork was still opening…". Its
  twin, whose run had begun, passes.
- Checked: it fails on happy-dom, and in Chromium, Firefox and WebKit.
- What falls: "Bridges", "An effect in a later task starts the program again from `init`"; `tell` in the doc comment of
  `Host`, told once where it changes; and `docs/invariants/bridges.md`, "So `Host` ends a program whose run it
  interrupted before it began".
- Not met with the `runFork` of a `ManagedRuntime`, by the reviewer: its fiber waits where it can be interrupted.
- Weight, by the reviewer: small to middle. Rare, but an event asks for something that happens once, as a save.
- Way out seen: mark the program as ended with its run (`follow`), and tell it nothing then (`give`). Tried by the
  reviewer, with the results above.

R1 and R2 seem to have one cause: what `Host` has ended is still read before the bridge has let go of it, by a render in
R1, and by a layout effect in R2.

### The recorder

**C1. `shrink` leaves steps that can go.** Two equal commands are under way at once, as two clicks on Refresh give. The
first load ends well, the second fails, and the program dies. A click and the failure are enough, and `shrink` gives all
four steps. The doc comment says "None can be left out alone". As the first click goes, the answer that lost its command
takes the last equal one, which is that of the failure (`places.splice(own, 1)[0]`, `src/recorder/shrink.ts`).

- Shown by: `src/recorder/shrink.test.ts`, "a click goes though the answer to its command stays…". The test asserts too
  that `replay`, without that click alone, dies of the same defect.
- Checked: it fails. With 50 equal loads at once, `shrink` leaves 96 steps of 100, and with 400 it leaves all the 800,
  after 1.3 million updates: two would do (`trial/shrink-large.ts`).
- What falls: "None can be left out alone", and "It is quick where few steps are needed, however long the session is".
- Weight: the reviewer gave none. Its random programs, which seldom have equal commands under way, met it in 27 steps of
  38,343 parts.
- Ways out: play the rest a second time, with each answer that lost its command left with no sender, which the reviewer
  tried and which costs a second play for each try that fails; keep the own commands of later answers from the others,
  not tried; or say less in the doc comment.
- L2 is of the same lines, and the fix that was tried does not change it.

**C2. A recorded run keeps the first step of a program whose `init` is a step**, its state and its commands, for as long
as it goes on. `record` leaves `init` out of what it closes over, so as not to keep it (`src/recorder/record.ts:154`),
and the pieces that are left hold the very same under `madeKey`.

- What falls: "Running", that a recorded program keeps the last messages, their commands, "and two of its states"; and
  `docs/invariants.md`, "A run that goes on keeps nothing of the steps it has done", which says that no closure of
  `record` holds a first step.
- Shown by: `src/recorder/first-step.test.ts` of `hunt4-checks`, which the session wrote. Checked: it fails at its last
  assertion, with both still there. Its twin, not recorded, passes. The tests of `src/recorder/memory.test.ts` have an
  `init` that takes flags, or one given elsewhere.
- Weight: the reviewer of the engine, who found it, gave it as a lead. It is seen only where nothing else holds the
  program, which the guide declares as a constant of a module, and it does not grow.
- Ways out, the session's and not tried: hold `madeKey` weakly, or have whoever starts the program compare it with the
  `init` that it was started from, and tell the recorder; or say less in the guide and in `docs/invariants.md`. The
  recorder compares the two at each start (`beginningOf`), so it cannot let go of it as `record` is called.

### The composition

No behaviour is wrong. Both findings are costs that grow with the children, which value 6 counts as bugs where they grow
with no need.

**P1. A page above a list makes every key of the list anew at each message of one row.** A list of rows, each with a
subscription, is the child of a page. One row takes a message. The list lifts one key anew, and the page wraps them all
again, as each level above does (`liftedAt`, `src/compose.ts`). The run then compares new objects by value, where it met
the same ones.

- Shown by: `src/compose-costs.test.ts`, "a message of one row makes anew the key of that row alone, in a list that is
  the child of a page". Its control, the list alone, passes.
- Checked: it fails, with 10 of 10 keys and 100 of 100 made anew. The time of a message to one of 1000 rows, by the
  levels above the list, as the median of 300 on a machine that other sessions used:

  |                                  | none   | one     | two     | three   |
  | -------------------------------- | ------ | ------- | ------- | ------- |
  | Bun, as it is                    | 197 µs | 881 µs  | 1584 µs | 2382 µs |
  | Bun, with each wrapped key kept  | 152 µs | 278 µs  | 392 µs  | 482 µs  |
  | Node, as it is                   | 198 µs | 2180 µs | 3443 µs | 5078 µs |
  | Node, with each wrapped key kept | 227 µs | 361 µs  | 648 µs  | 683 µs  |

- The precedent: `docs/rejected/api.md`, "A declaration of the composition of a large program", says that a tree costs
  no more than a list, and is reopened if "a tree of children costs more than its keys". It had measured 10,000 rows
  under 100 sections, where a message wraps 100 keys again and not all.
- Weight: the reviewer gave no word for it, and an example: a thousand stopwatches in a page, that tick once a second,
  take one to two seconds of each second.
- Why the suite misses it: each test of the lifted keys has one level.
- Way out seen: keep each wrapped key weakly beside the key that it wraps, for one instance. The second and the fourth
  row measure it.

**P2. The output of a child is computed again at each read, though its state is the very same.** A clock beside a list
whose output reads that of each row makes each tick read them all again. And where the output of each level reads that
of its child twice, the leaf's is computed 2, 4 and 8 times for one, two and three levels.

- Shown by: the same file, its last two tests.
- Checked: both fail, with 10 and 100 reads where none is needed, and with 8 where 2 would do.
- Weight, by the reviewer: less than P1. No page promises that an output is kept: only the model is said to be.
- Ways out: keep the output by the instance, as `modelOf` keeps the model; or leave it, and say so.

P1 and P2 are of one kind: the library keeps by the instance what it makes for the children of one parent, and not what
it makes a level above (P1), nor an output (P2).

### The examples

**E1. A crash is told to an old `report`.** In `examples/recipes/recorded.tsx`, which "Recording a run" shows, the page
draws the panel again with the same `key` and another `report`, and the program then dies. The crash goes to the
`report` of the first render, since `Host` keeps the `fork` of that render, as documented, and the recipe closes over
`report` there. The one of now is never called: the second telling is dropped as a copy.

- Shown by: `examples/recipes/recorded.test.tsx`, "where a message dies" and "where a save dies".
- Checked: both fail, with "Ann" where "Bob" was at the desk.
- Weight, by the reviewer: low. The session is the right one, and it bites only where `report` reads what changes while
  the panel is open. The block is in the guide, and users copy it.
- Way out seen: a ref of the last `report`, read by `crashed`. Tried by the reviewer: its tests and those of
  `examples/recipes/view.test.tsx` passed.

### The engine and the run

No bug of a run that is not recorded (C2 is of a recorded one). What came of the area is T1 below, a promise that no
test holds, and tests that say more than they check.

## A bug of Effect, mended in its latest version

`Effect.all` and `Effect.forEach` with `concurrency`: where a branch fails on the stack of a later one, which completed
what it waited for, the branches after that one start all the same, and go on once the effect has ended. The
documentation says "effects not yet started are skipped", and "The returned effect waits for those fibers to finish".

- Shown by: `trial/hunt4-effect-all.test.ts` of `870d896`, with Effect alone.
- Checked: both fail on 4.1.6, the version of the lockfile, and `forEach`, which the reviewer had not run, does the
  same. 4.1.7, 4.2.0 and 4.2.1 do so too, and 4.2.2, the latest, does not (`trial/effect-all.mjs`).
- What it touches: no promise of the library, by the reviewer. A scenario of `drive` meets it where it is made of
  branches, a wait that a send wakes fails, and a branch comes after the one that sent: that branch then sends once
  `drive` has ended, and nothing applies it. The two `Effect.forEach` of `src/engine.ts` stop fibers and fail with
  nothing, so they cannot meet it. The peer range, `^4.1.6`, takes the versions that have it.
- Ways out: nothing; or an upgrade, by [`upgrade-effect`](../../.agents/skills/upgrade-effect/SKILL.md).

## Leads

- **L1. Rows with no subscriptions are visited at each message all the same.** `subscriptions` of a parent walks the
  children of every name. Checked: 64 µs for 1000 rows with no key, and 238 µs for 4000. No count shows it through
  behaviour, and `docs/rejected/checks.md` refuses a test of time.
- **L2. `shrink` keeps a step that only an instance that is gone needs.** An answer takes its own command where the part
  has it, though that command is of an instance that has gone, and an equal one of the instance that is there would give
  the same death. The doc comment holds. It is of the lines of C1. `src/recorder/hunt-instance.test.ts` says what the
  code does.
- **L3. A replay does not read the keys of the state it begins at, where the first step is one that the program was
  told.** So a mended program whose `subscriptions` dies of that state dies in no replay, where its run dies as it
  starts. On the program that was recorded nothing changes. `src/recorder/hunt-told.test.ts` says what the code does.
- **L4. The press of back after the one that leaves.** In the example of "Events and external messages", a page declared
  with `childWhen` that has been left is told `BackPressed`, and the run dies of a `CompositionDefect`. The defect is
  documented, `leavePage` is not shown, and `notes.ts` has the guard. Checked: `trials/back.test.ts` shows it.
- **L5. What the search does not draw** (`src/interleaving.test.ts`): a first step with commands, two commands in one
  step, a command that answers as it starts, an option that sends, and a step that stops one subscription and starts
  another whose order a property checks. `hunt4/histories.ts` draws all but the last, which is what hides T1: by the
  reviewer, none of 1091 scenarios that went quiet has such a step.
- **L6. The search seldom checks that an answer is not lost.** "once everything has happened, no row waits for the
  answer of its command" (`src/interleaving.test.ts`) plays 60 scenarios, of which 0 to 6 go quiet once they have
  started a command. By the reviewer, with every second answer dropped, it passes on 17 seeds of 20, and the whole
  search on three of three. Twelve other tests fail with that fault. The test of what the scenarios reach counts none
  that goes quiet with a command, so nothing says how little is checked.

## Where the documents and the code differ

Beside the sentences that the findings name:

- `site/guide/bridges.md`, "`onEvent` hears each event of the program": "an event of the first step is heard once React
  has drawn it". That of a program that `<Activity>` starts again is heard before it is drawn, as the doc comment of
  `Host` says (`hearEarly`).
- `site/guide/running.md`, `onApplied`: it "hears every message that `update` accepts, and every one that the program is
  told". It does not hear the first `tell` of `Host`, as the doc comment of `Host` says.
- `docs/invariants/bridges.md`, "`Host` reports a death once": `Host` throws it "until it interrupts that run". The doc
  comment says "until its effect ends". R1 is between the two.
- `src/recorder/session.ts`, `at`, "Its place among the commands of that step": an answer to a command decided before
  the state that a session begins at has the place 0, whatever its place was. A replay reads it for nothing.
- `src/recorder/record.ts`, `latest`, "`None` before a start": it is `None` too once the latest start was from another
  `init`, which threw, until an earlier run is sent a message.
- `docs/premises.md`, on what a queue keeps: its test "fails with a `MutableList.take` that keeps what it takes". By the
  reviewer, it passes with one that no longer clears what it took.
- `docs/premises.md`, on what a `FiberSet` and a `FiberMap` keep: "one for each form". There is no test of a `FiberMap`
  (`test/premises.test.ts:396`).
- `docs/premises.md`, on a channel run twice: the row of `Channel.unwrap` (`test/premises.test.ts:252`) makes its stream
  anew in each run. By the reviewer, one stream run twice does run afresh.

## What the code keeps and no test holds

**T1. The subscriptions that a step stops have released all that they hold before those of the same step start.**
`docs/invariants.md` says "awaited before any start of that job or a later one", and the code does it (`perform`,
`src/engine.ts`). No test of `main` fails without it.

- Checked, with the fault put in a copy: the stops are forked at once, the new subscriptions start, and the stops are
  awaited only before the commands. The suite on Bun, the 876 tests on Node and the 29 properties of the search all
  pass. `hunt4/cases.test.ts` of `528806f`, "no subscription and no command of a state… starts while a release of that
  state is under way", fails, and passes on the code as it is. The search does see stops that are never awaited
  (`ab94864`), which is another fault.
- Why: `src/engine.test.ts:352` and `:375`, and `src/testing/contract.test.ts:1833`, which are named for it, open their
  gate on the stack of the release itself, which has ended before anything could start.
- The mutation that stands for it, "the fiber of effects starts the keys of a job before its gone keys are released"
  (`tools/mutations/mutations.ts`), is killed, and hides this: its fork begins a moment later, so that the new
  subscriptions start before the release does. Checked: `bun run mutations` kills it as it is written. With
  `startImmediately: true` given to its `forkDetach`, those three tests pass, and six others fail, of other things.

**T2. A recorder is told of every defect, under every tool.** `session` finds a run by any defect of its cause, and no
test of `main` holds two parts of that:

- **A cause with two defects.** Checked: with only the first of them told to a recorder (`src/shell.ts:246`), the whole
  suite passes, and `hunt4/cases.test.ts` fails. `src/run.test.ts:3479`, "each defect that it dies of, once…", records
  each alone.
- **`drive` and `rehearse`.** `src/testing/contract.test.ts:319`, "a recorder hears the same of the run, of drive and of
  rehearse…", compares the messages, and drops the defects (`dies: () => undefined`). `src/recorder/record.test.ts:414`
  plays no defect. By the programs of the reviewer of the tools, the code tells them right.

**T3. Eight more conditions that the code keeps.** The reviewers did not judge which of them is promised, and which is
unspecified. Checked: each was taken out in a copy, the whole suite passed, and the one test that its reviewer wrote for
it failed. Those tests pass on the code as it is, and are in `src/compose-gaps.test.ts` of `793c876` and
`src/testing/hunt4-gaps.test.ts` of `32eef5c`.

The first three have no mutation.

- The last message of a child's subscription reaches its parent wrapped as the others are (`src/compose.ts:1104`). By
  the reviewer, the search alone fails without it, and passes with the instance alone left out.
- Two children of other names have dispatches of their own (`madeFor`, `src/dispatch.ts`). Without it, the clicks of one
  reach the other.
- An `external` that changes nothing leaves the very same state (`close`, `src/compose.ts`).
- A wait of `drive` begins at the current model, though another wait has still to read an older one
  (`src/testing/drive.ts:115`). It is the one of the tools that a user would see. `src/testing/drive.test.ts:253` says
  so, and has one wait at a time.
- The scenario of `drive` does not begin once the first state has died (`src/testing/drive.ts:144`). It decides only
  under a schedule that preempts. It has no mutation, and `docs/invariants.md`, which asks for the reason, does not give
  one. `src/testing/contract.test.ts:1323`, "…the scenario that would catch it never begins", passes without it.
- `ignored` of a rehearsal gives a copy (`src/testing/rehearse.ts:353`).
- A message that `send` gives and `update` rejects is not in `ignored` (`src/testing/rehearse.ts:229`).
  `src/testing/rehearse.test.ts:445`, on what `ignored` lists, sends none by `send`.
- `withheld` is asked with the state that is checked, and not with the next one
  (`src/testing/dispatch-violations.ts:100`). `src/testing/dispatch-violations.test.ts:91` holds it for `repeatable`
  alone, and the test of `withheld` reads a part of the state that the step leaves as it was.

One more is held by an example alone, by the reviewer: `stateOf` keeps the flags, or the key, that a child started from.
Without it, four tests of `examples/school` fail, and none of `src/compose.test.ts`.

A line has no effect, and is no bug: `gathered.starts === was.starts` in `close` (`src/compose.ts:676`). By the
reviewer, the line before it says the same, and every test passes without it.

## Tests that say more than they check

By the reviewer of the engine. The code does right wherever this was played further, by `hunt4/cases.test.ts`.

- `src/engine.ts` with no check of the end and of a death in `apply`: 34 tests fail (25 in the reviewer's run), and
  `src/run.test.ts:1837`, "a run whose subscription of init dies as it starts applies no message after: an answer starts
  nothing…", passes. Checked. Its command never starts, so there is no answer.
- `src/testing/contract.test.ts:1963`, six rows, "an end that comes while the job that stops a key waits": the end comes
  first. Checked: with the stops made uninterruptible, the six pass, and one test of `src/run.test.ts` alone fails.
- `src/testing/contract.test.ts:1799`, "its commands start once the release has ended": read on the stack of the
  release, as T1.
- `src/start.test.ts:84`, `:91` and `:284`, "nothing of init has started", "its effects wait for run", "starts nothing":
  the log is read before anything could have started. By the reviewer, with the effects started by `start` itself, the
  three pass.
- `src/run.test.ts:2673`: its comment says that nothing starts, and it compares two counts that may both be 2. Checked:
  with `perform` uninterruptible it passes, and `src/engine.test.ts` holds it.
- `src/run.test.ts:712`, "…without an onEvent, which hears them": no event is raised. `src/start.test.ts` holds it.
- `src/engine.test.ts:114` and `:222`, "at once" and "in the call that sends them": by the reviewer, each passes where
  the thing is done in a microtask, and others fail.
- `src/engine.test.ts:1067`, "once every listener is told": it passes where none is told after the one that throws, and
  others fail.
- `src/dispatch.test.ts:215`, whose comment says that each entry is found by its identity: it passes where the first of
  a bucket is always dropped, and another fails.

By the other reviewers:

- `examples/form/session.test.ts`, "a report says that its session no longer ends as the run did". Checked: with the
  comparison of the two defects taken out of `reportOf`, all of `examples/form` passes. `trials/same.test.ts` of
  `d4d79c9` has the case that is missing.
- `examples/timer`: with `secondsLeft > 0` in the place of `secondsShown(secondsLeft) > 0`, all of its folder passes.
  Checked: `examples/waits.test.ts`, which is outside the folder that a user copies, alone fails.
- `src/testing/drive.test.ts`, "…its external and its output are never called": true of a scenario that tells nothing,
  as this one. `driver.tell` calls `external`.
- `src/recorder/shrink.test.ts`, "No step can go alone" of its property: C1 passes its three programs.
- `bridges/react.test.ts`, "that dies as Activity hides Host, in one batch…": under `act`, and with the boundary around
  `<Activity>`, alone.
- `bridges/react.test.ts`, "…and the run releases what it holds": its program holds nothing. "in StrictMode, one run
  starts…": nothing counts the starts. The review of 0.13.0 said both.
- The two tests of the premise on StrictMode (`docs/premises.md`) run under `act` alone, which hid R1. By the reviewer,
  the order is the same under React's own scheduler.
- `bridges/browser.test.ts:151`, "keeps the focus throughout": the focus is read after two frames, and at the end.
  `:215`, "is drawn once it returns there", and `:228`, "is drawn once, as it returns": both read the page a task later.
  `:822`, "a range that reports with both its events": with React it is the case before it.
- `bridges/recorder.test.ts:309`, "whole": it compares the flags and the messages, and neither the origins nor the
  outcomes.
- `src/compose.test.ts:3103`, "…where a handler starts another child of their name": it leaves out what that child says.
  `:2024`, "a tell is asked only of a state where a child of its declaration is there": never in a step that a handler
  makes. `:2676`, on a state of a child alone that is not listed: any error passes. The programs, or another test, hold
  the first two.
- `src/testing/contract.test.ts:1012`, "…when it sends": the scenario never begins. `src/testing/rehearse.test.ts:212`,
  "around run": it is around `runAll`.
- `examples/school/school.test.ts`, "whatever the order of the answers, the pages show the grades that the records
  hold". Checked: where a student's page shows the score of a save that failed (`scoreIn`,
  `examples/school/student.ts`), the tests of the folder fail in 9 runs of 12, and pass in 3. No other test holds that
  line.
- `examples/school/school.ts`, the guard of `graded` against a second save of one work. Checked: without it, the tests
  of the folder pass, in six runs. By the reviewer, the page of the work rejects the second click before it.
- `examples/timer/timer.test.ts`, "rejects a second start, and changing the minutes while running": of the two ways to
  change them, it tries "+" alone. A property holds the other.

## What was ruled out

Each suspect with what ruled it out: a program of the branch, with its runs and seeds, or a documentation.

**The engine and the run**, by `528806f`:

- A message lost, heard twice, out of order or outside its call; a command or an answer lost; a defect lost or false;
  something held after the end: `hunt4/histories.ts`, some 210,000 histories against a model written apart. Seeds 1 to
  80000, 400001 to 430000 and 900001 to 930000 on Bun; 200001 to 230000, 700001 to 720000 and 800001 to 820000 on Node.
  It fails under five faults put in by hand.
- A release that dies as its source ends, two defects in one cause, `Effect.all([run, report])`, keys of equal hashes, a
  key that goes and comes back in one call, 20,000 effects that end as they start, the recipe of the restart:
  `hunt4/cases.test.ts`, 24 cases, on Bun and on Node. Checked: they pass on Bun.
- What a run keeps, the first and the last of each thing included: `hunt4/last.ts`.
- The suspects of the second hunt (`claude/hunt2-engine-6c3e0a`): its programs, run again on this commit with new seeds.
- An order that the search draws: `bun run interleavings`, 1000 runs of each of the seeds 41201 to 41204.
- A premise that Effect no longer documents: the JSDoc of 4.1.6, which is as `docs/premises.md` quotes it.
- An answer that is lost, which L6 says is seldom searched: `hunt4/histories.ts`, with the seeds above.

**The composition**, by `2e1a17c`:

- The orders of a step, at up to three levels, over parents of any shape, by `start` too; and `tell`, `key` or
  `listening` asked of a child that is not there: `src/hunt4-compose-shapes.ts`. Under fast-check 5.0.1, seeds 51, 52,
  61, 62 and 81 on Bun, and 63, 64 and 82 on Node, 3000 or 4000 histories for each property at the first two levels, and
  a third of that at the third. It fails under six faults, and on `compose.ts` of `05954e6`.
- Answers of instances that have gone, `stateOf` at three levels, and what a child that has gone leaves: the programs of
  `claude/hunt2-compose-718be0`, seeds 71, 72, 83, 84, 171 and 183.
- An event that each level passes on: `src/hunt4-compose-costs.ts`, 3 µs for one level and 65 for forty.
- The cost of many names, which the reviewer left unchecked. Checked: 3.4 µs for a message of one child of 50 names, and
  22 µs of 200 (`trial/names.ts`).

**The recorder**, by `1037876`:

- A replay other than its run, a session that the codec reads back otherwise, a wrong cut at `limit`, a wrong `pending`,
  a `session` other than `latest` of the start that died, a part that is not `alike`:
  `src/recorder/hunt-machines.test.ts`, 55,901 runs, of which 38,343 died, seeds 1000001 to 1060000. It sees eight
  faults put in by hand.
- Several starts at once of one recorder, starts that die in `init`, and the flags, the first state and what `Host` told
  kept past the limit: `src/recorder/hunt-starts.test.ts`, 1500 runs of each of the seeds 1 and 2.
- A `HashMap` listed in another order once a replay or the codec has made it again, and odd values through the codec, as
  `NaN`, `undefined`, a `Date` or an `Option` of an `Option`: `src/recorder/hunt-probe.test.ts`, 20,000 maps, no seed.
- `shrink` slow for the length of a session with no equal commands: `src/recorder/hunt-cost.test.ts`, nine lengths from
  1001 to 9999.
- The time to write and read a session of 10,000 messages: `src/recorder/hunt-told.test.ts`.
- A session missing, or of another run, under the real `Host`, with `<Activity>`, `<Suspense>`, StrictMode and another
  `key`: `bridges/hunt-recorder.test.ts` of `f99e27e`, 1500 histories of each of the seeds 1, 2 and 3. It sees three
  faults put in by hand.
- A schema of a form of the guide that the types of the codec refuse, or one with a mistake that they take:
  `examples/hunt-codec-types.ts` of `f99e27e`, 17 programs and 11 mistakes. One mistake compiles, the schemas of a child
  that the program has not, which the codec does not read.
- What a recorder keeps on Node: `bun run test:node`.

**The testing tools**, by `870d896`:

- `rehearse` or `drive` other than the run: `src/testing/hunt4-plays.test.ts`, seeds 11 to 16 with 3000 programs of
  each, and 301 to 304 with 2000 of each, under a recorder.
- A tool that hangs, leaves something held, or acts after its end, under a schedule that preempts anywhere:
  `src/testing/hunt4-drive.test.ts`, seeds 101 to 104 with 100,000 runs of each tool, and 201 to 203 with 60,000. With
  the program above it sees six of seven faults, and `contract.test.ts` holds the seventh.
- A state of `stateOf`, for a parent of parents, that goes on otherwise than the one it stands for:
  `src/testing/hunt4-state-of.test.ts`, seeds 1 to 3 with 40,000 and 8000 runs.
- A cost, or a heap, that grows faster than the messages: `trial/hunt4-costs.ts`, `hunt4-heap.ts` and `hunt4-heap2.ts`.
- A patience of 0 or infinite, a tool in a tool, a tool interrupted twice, a scenario that catches a defect:
  `trial/hunt4-edges.ts`.
- The cause of a tool that does not give the session of its run: `trial/hunt4-session.test.ts`.

**The bridge to React**, by `54568bd`:

- A death reported twice or not at all, a run that outlives its `Host`, an event lost, twice or out of order, under
  React's own scheduler with no `act`: `bridges/review-react-scheduler.test.ts`, seeds 1 to 8 and 21 to 28 with 1500
  histories, and 11 to 18 with 1000. The seeds 1 to 8 ran on a version that never hid `Host` first, nor answered an
  event. It does not see R1, nor five faults that the report of `a41195d` lists.
- `Draw` hidden while the state changes, hydration held back, two `Host`s swapped in one commit, a `Host` closed by the
  event of its first step, what an unmounted `Host` keeps: `bridges/review-react-cases.test.ts`.
- A draw that comes after the user's next act, by a real double click on Save: `bridges/review-react.test_browser.tsx`
  of `3708dc3`, in Chromium, Firefox and WebKit.
- A death of `Host` outside a step of its run without its session, and the premise on StrictMode under React's own
  scheduler: `bridges/review-react-rows.test.ts` of `3708dc3`.
- A fault on React Native: `bun run test:react-native` passes, its 19 tests on React Native 0.88.1. The project of the
  tool was under the repository, and not outside it, so a package that it lacks could have been found above.
- A field that takes no key in WebKit, clicked while it is `readOnly` right after a double click whose first click took
  its button away: it is the same with plain code, with no React and no bridge. Not tried in Safari.

**The examples**, by `d4d79c9`, seed 20261225 where none is named:

- A crash of the recorded panel, or of `form`, not reported, reported twice, or with another session or with what was
  typed: `trials/recorded.test.tsx` and `trials/panel.test.tsx`.
- `customer`, a wrong save or an old name: `trials/customer.test.tsx`, 1000 histories of each of the seeds 1 and 2.
- `booking` and `checkout`, a seat kept, given up twice, or paid for and not held: `trials/activity.test.tsx`, 2000 of
  each of the seeds 11 and 12.
- `volume`, under three pointers at once: `trials/pointers.test.ts`, 50,000 of each of the seeds 11 and 12.
- `list`, `notes`, `pages`, the timers and `bounce`, a defect under any order: `trials/world.test.ts`, 2000 of each of
  the seeds 11 and 12, and 1000 of `bounce`.
- "Give slow work to a queue", a defect lost: `trials/queue.test.ts`.
- `codes` of "Subscriptions", a burst that a bounded queue would drop: the JSDoc of `Stream.callback`, 'By default it
  uses an "unbounded" buffer size'.
- `school` in a DOM, with its address bound, over records that fail or lose an answer: `trials/school.test.tsx` of
  `fa45a24`, 1000 histories of each of the seeds 1 and 2, and 250 of 3 and 4 with the history of the browser compared.
- `stocktake` in a DOM, over a server and a scanner that fail: `trials/stocktake.test.tsx` of `fa45a24`, 1000 histories
  of each of the seeds 1 and 2.
- `PhaseEnded`, `rowModel` and `inDialog` of the guide, other than their pages say: `trials/blocks.test.ts` of
  `fa45a24`.
- These searches see 27 of 28 lines broken by hand (`trials/see.py`): the other is the guard of `graded`.

## What nobody checked

- `<ViewTransition>`, which no page shows.
- The pages of the examples in a real browser, and any new history of `form`, `star`, `orders`, `search` and `notice`,
  whose code no change has touched since the reviews before.
- A step that comes between the change of the address and its `popstate`, in `examples/school`: reasoned to be
  impossible, and the HTML Standard was not read for it.
- A random mended program under `replay`, whose outcomes no oracle gives: only L3 was tried.
- Under `Host` with a recorder: a page drawn on a server and hydrated, two renders in one task, and a program without
  `external`. The first two passed in `review-0.13.1-react`, before the last change of `session`.
- A `send` of `drive` that has sent, and then fails for its patience: it takes a yield as the timer is due, which only a
  budget of two operations gave to an earlier hunt.
- A run that dies in `onApplied` of a message whose new state has no model, or no keys: a replay would die of that. It
  takes two bugs at once.

## Checks

On `ffda7b2`: `bun run typecheck`, `bun run lint`, `bun run test` (1504 tests) and `bun run test:node` (876) pass, run
by the session, and so does `bun run interleavings`, at its default. Of the mutations, the one of T1 alone was run. `bun
run test:browsers` passes too, in the three browsers, with the tests of Fast Refresh, which run there alone.

No typo, broken link or wrong name was met, so no document is mended here.
