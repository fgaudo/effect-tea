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

None open.

## Leads

What a task or a review found that no failing test shows and no user met ("How a decision is taken and kept" in
`AGENTS.md`): a line each, with what would show it, as the test of the types that would hold a lead of the types, or
the case of the inference matrix (`bun run inference --filter <case>`). A form that no page shows is no lead ("What
the library owes, and to whom" in `AGENTS.md`). None is a step of its own: they are weighed together before a release,
and one not taken then goes to `docs/rejected.md`.

Those found before the reading of the promises for 0.11.0 were weighed on 27 November 2026, and the last of them taken
on 28 November 2026. The one the reading found was weighed and rejected that day (`docs/rejected.md`). Those of the
hunt of 28 November 2026 and of step 130 were weighed on 2 December 2026: two taken, each as the test that reaches it,
and one rejected.

Two were found on 2 December 2026, by argument, weighing how a large program is composed and how a piece of it is kept
from another's defect, and both were weighed and rejected the same day, each on a reader's program (`docs/rejected.md`,
"A declaration of the composition of a large program" and "A page on a piece that outlives the defect of another").
The two designs weighed with them are in `docs/rejected.md` too: a child whose defect its parent hears, rejected, and a
child whose program is loaded as the run goes, parked.

- That the waits of a call that the stage holds stay as many as the calls that wait (`untold` in
  `src/testing/stage.ts`): no test fails if `tell` no longer removes a wait, nor if a `hearNext` that leaves untold no
  longer tells its own, and each would hold one wait for each message of a long test. Shown by a test of the heap over
  many messages and many `hearNext` interrupted, as `run.test.ts` does with `objectHeap`, with a mutation that drops
  the removal. Found by the review of step 132 on 2 December 2026; the code removes each wait today.

## Next, in order

Steps 135 and 136 come of a weighing that the owner asked for on 2 December 2026, of what the code could share, or
drop for a promise given up, so that a bug is less likely. Of the four things it proposed, three are steps 135 to
137, the last of them first rejected on a precedent and then taken on a spike, and one was rejected
(`docs/rejected.md`, "A child alone kept as children by id of one id"). Steps 133 and 134 are what the readings for
0.12.0 found and did not close. Once the five are done, 0.12.0 is released (`release`, from its point 2), with the
leads weighed first, if any.

### 135. `rehearse` runs no subscription: `hearNext` goes

Opus 5.5, `high` (`change-engine`, `change-api`, `add-example`, `release`). Depends on nothing.

Decided, on a design weighed by Fable 5.2 and with the owner's yes to the break: `hearNext` leaves `Rehearsal`, and a
rehearsal runs no subscription. The fact that reopens "`rehearse`, owning what the test starts" (`docs/rejected.md`) is
the hangs of steps 128 and 132, the second of which 0.10.0 and 0.11.0 hold: each was a wait that is there only
because a rehearsal runs a subscription, which holds what a job waits to be released, and sends when it chooses, in
the tool whose test decides when each message comes. It is also the one thing of the tool that is done two ways
(`AGENTS.md`, value 3): three errors of a call are there only for it. What it did is done otherwise: `hear` says what
a subscription sent, `drive` runs the subscriptions with the program, and a subscription alone is Effect's `Channel`,
which a test runs with Effect.

What is given up: a test that runs a subscription while it decides, call by call, when each of its messages is
heard. No test of the guide's examples needs both at once: `stocktake`, the one example that calls `hearNext`, hears
four messages in a row.

- **Checked first, before anything is removed**: that without `hearNext` no job of `rehearse` or of `simulate` waits
  for code of the program. A job waits only for its stops (`perform` in `engine.ts`), which then stop fibers that
  have ended: this is read from the code, and not run yet. A test shows it; where a job still can wait, the report
  says where, and the rows of `contract.test.ts` that reach it stay.
- **`rehearse.ts`**: `hearNext` goes, with the asks of a start, `hearHeld`, `sends`, `listening`, `released`,
  `openFor`, and the errors of a start heard both ways or ended. The fiber of a start runs nothing, as in `simulate`,
  so the stage may give it to both. `SubscriptionServices` leaves `Rehearsal`.
- **`hear`** applies its message at once, as the start of the one key that `select` matches in the current state. It
  waits for no start to begin, since none runs: the sentences of its doc comment on a key that has just appeared and
  on the end value go, and the test answers for what it says was heard.
- **`ledger.ts`** is of the commands alone: `hearings`, `starting`, `stopped` and `asking` go, with their transitions
  and the type parameters that served them.
- **The doc comments of `Rehearsal` and `rehearse`** lose what they say of a release: a rehearsal holds nothing of a
  subscription, so a call returns once the commands of its message are pending.
- **The tests**: those of a `hearNext`, and the rows of the table of `contract.test.ts` where a job of a rehearsal is
  held in a release or behind one, by what the first item found. The rows of the run and of `drive` stay.
- **The engine's `released`, and the `Listened` of `stepped`**, have no reader left. Step 136 removes them, not this
  one.
- **The guide and the examples**: "Testing tools" (the rule "A subscription is heard one way", the advice on
  `TestClock`), "Testing" and the skill say how a subscription is tested: `hear` for what the program does with a
  message, the channel that `listen(key)` gives, run with Effect, for what it sends, and `drive` for both together.
  `examples/stocktake` hears its four messages with `hear`, and tests the channel of its scanner on its own.
- **In the same commit**: `docs/invariants.md`; the lint's exception for `nextAsk`; the mutations; the lead on
  `untold` above, which names a `hearNext`; the entry of `docs/rejected.md`, which says that its question is moot;
  and one breaking entry of the changelog, with its `Upgrade:`, in the place of the unreleased one on a `hearNext`
  left waiting.

Done when: `hearNext` is named only in the changelog, in `docs/rejected.md` and in the records; each test added that
holds a check is seen to fail without it; and the checks of `change-engine` and of `change-api`, with
`bun run comments` and `bun run mutations`, pass.

### 136. What the engine tells a tool is what `send` returns

Opus 5.5, `high` (`change-engine`). Depends on step 135, after which no tool reads the keys of a step.

Decided with step 135. A tool then reads of a step only what its own message came to, and learns it by a callback
of the thunk that writes a variable, read as `send` returns (`arrival` in `testing/stage.ts`), whose comment leaves a
corner unspecified. And the engine says that it applies no more in two places: the end, read in the loop of `apply`,
and the register, read in `Core.arrive`, which `engine.ts` alone calls since the tools run on the engine.

- **`Engine.send` returns what its message came to**, or nothing where the message waits behind a step under way, or
  a defect stopped its step. `stepped`, `Stepped` and `released` leave the config, whose `Told` is `halted`, and the
  stage does from what `send` returned what `stepped` did. The commands of the first step are data that whoever
  builds the engine has. Checked before it is written: that no message is applied between the thunk of a call's
  message and the return of its `send`, which would list its events and its commands before those of the call. The
  `finally` of `apply` owes the offer of the jobs, the wake of what waits on a death and the mark of an end, and
  nothing applies after a death or an end. Where one can, the lists keep the order of the thunks by other means.
- **One check of whether the engine still applies**: the loop of `apply` reads the end and the register before each
  message. `Core.arrive` takes no `died`, and `Arrived` has no `Dead`: a call whose message came to nothing fails
  with the defects, as it does today. The mutation of the check of a death moves with it, with killers that stay
  deterministic.
- **`docs/invariants.md`**: a step calls one piece less of code that is not the engine's, and the config that a tool
  gives is smaller.

Done when: the config of `Engine.build` takes no `stepped` and no `released`, `Arrived` has no `Dead`, `stage.ts`
keeps no `arrival`, and the checks of `change-engine`, with `bun run mutations`, pass. No consumer can notice it, so
it has no changelog entry, unless the step finds that one can.

### 137. One fiber does every job, those of the first state too

Opus 5.5, `high` (`change-engine`). Depends on nothing that step 136 does, and comes after it, since both change
`engine.ts`.

Decided on a spike of 2 December 2026, on `e89b794`, not kept. The jobs that waited before `run` are done today by the
fiber that starts the effects (`waited` in `engine.ts`), and every later one by the fiber of effects: two paths for
one `perform`. [`store-and-effects.md`](docs/records/store-and-effects.md), "Found on the way", kept the first so
that the effects of the first state start on the stack of whoever forks `run`, which `Host`'s test of StrictMode
needed then. It no longer does, since `Host` starts its run in a microtask, and that is the fact that reopens it.

What the spike ran, with `waited` taken out, the fiber of effects forked before the jobs are offered, and `began`
given as a job that only tells:

- `typecheck` passed, and `interleavings` (25 properties).
- `test` (1243) and `test:node` (936) failed on the same four tests, all of `start.test.ts`, each of which reads what
  the first effects did on the line after `Effect.runFork(run)`: "applies a message sent before run starts, and its
  effects wait for run, in the order of the states"; "interrupted, its run stops the program: what it started is
  released, and a dispatch after applies nothing"; "is run once: a second run dies, and the first goes on"; and "never
  begins inside a step: a defect a listener throws ends the run once every listener of the step is told". The tests
  of `bridges/react.test.ts`, those of StrictMode among them, passed.
- Not run: `mutations`, `test:browsers` and `test:react-native`.

What the step does:

- **The engine**: `waited` goes. In the one region that nothing interrupts, the fiber of effects is forked and kept,
  then the queue is given and the jobs that wait are offered. `began` is a job that only tells (`after`), offered
  after them. So the effects of the first state start as those of every later state do, in a task of the fiber of
  effects, and never on the stack of whoever runs `run`.
- **The four tests** await what they read, a `Deferred` that the subscription or the command completes as it starts,
  and none sleeps (`AGENTS.md`, "A test never rests on the clock for an order"). "is run once" is the killer of a
  mutation: it is seen to fail under it again.
- **`docs/invariants.md`**: the moment "In a job" loses the run's own fiber, and the item on a run interrupted while
  a key that a message sent before it took away is released says which fiber stops that key now. The premise of
  `docs/premises.md` that no test reaches yet is read again against the new order of the region.
- **Nothing promised changes**: "Guarantees" leaves unspecified when the effects start. A consumer can notice it, as
  a test that reads what a subscription acquired on the line after it forks `run`: a changelog entry, under
  "Changed", with what such a test awaits.

Done when: `waited` is gone, the four tests pass with no sleep, and the checks of `change-engine`, with
`bun run mutations` and `bun run test:browsers`, pass: `Host` was the reason for the form before.

### 133. The test of what a defect stops in `rehearse`

Opus 5.5, `high`. Depends on steps 135 and 136, which change the same tool.

The reading of the promises found two parts of the comment of `Rehearsal` that no test holds. Step 135 takes the
second out with its sentence, a call that waits "for what its message stops to release", and the subscription of the
first. What is left:

- "A defect of the program stops the program at once, as it ends the run." Every test would pass if, at a defect,
  only the fiber of effects were stopped and the commands under way were interrupted once the scenario returned. The
  test: after a `send` that dies, the scenario awaits a `Deferred` that only the release of a command under way,
  through a forked `run`, completes, then returns; the rehearsal fails with the defect.

The test is seen to fail once, with the code changed so that its sentence is false.

Done when: the test is in, seen to fail as said, and the checks pass.

### 134. `school` keeps the rules of the guide

Opus 5.5, `medium` (`add-example`). Depends on nothing.

The reading of the examples found `school` (new in 0.12.0) breaking rules and advice of the guide:

- The header's count of saved grades misses a grade whose page was left while it saved: the Course child is dropped,
  the save ends in `Records`, and its `SaveSucceeded` is rejected, so no `GradeSaved` comes. A count that must outlive
  a command belongs in a service, or the model says what it counts ("Commands", "Rules"). `index.html` promises that a
  grade saved two levels down reaches the header.
- `school.test.ts` lists ten states "in place of an arbitrary" ("Testing", rule 1: an arbitrary), never checks
  `subscriptions` over its states (rule 2), has no test of its own for `ScoreTyped`, `SaveFailed`, the `RetryClicked`
  of course and student, `SubmissionsLoaded`, the `LoadFailed` of course and student, `GradesLoaded`, and the student
  page's `LinkFollowed` (rule 3; and two tests that assert a part only), tests one defect of seven (rule 4), and fills
  one fixed text, `"55"`, where the rule of a held message draws its value.
- `school/view.ts` decides "No grades yet" from the data ("Let the view draw, makeModel decide").
- `student.ts` works out the linked courses from the grades in `update` and in `makeModel` apart ("Decide a condition
  once"); `route.ts` exports `linkTo`, which builds a message ("Export `Message` as a type only"): fixed, or the
  comment says why the advice does not hold.
- `list.test.ts` has no test of a `Stopped` accepted.
- "A child that must wait for its parent" (`events-and-external-messages.md`) says the child's `update` still takes the
  answers of its commands; its example is now `list`, whose stopwatch has no command: the Advice cites an example that
  shows it, or says it of what `list` shows.

Done when: each item is fixed, or the rule it breaks is changed first (`add-example`), and the checks pass.

The readings for 0.12.0 are done over all that came after commits `9534de9` (the premises) and `6ec06c8` (the
promises), in the commit "The readings for 0.12.0" (`git log --grep "The readings for 0.12.0"`). The next readings
start from it, and are due before the release that follows 0.12.0, where it breaks a promise.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **0.10.0** is published. It holds the first bug of the hunt of 27 November 2026, as 0.8.0 and 0.9.0 do: a `run`
  interrupted as it begins may leave a program that applies messages and reports none of their defects. It holds the
  bug that the review of step 121 found too: a run stopped from a listener may end inside the step, and lose the
  defect of a later listener.
- **0.11.0** is published. It holds the bug of the hunt of 28 November 2026 in the bridge to snabbdom, which the next
  release fixes: the element of a `thunk` that skipped its view, then drew it again, ran the handlers of an older draw.
- **0.10.0 and 0.11.0 hold a hang of `rehearse`**, which 0.12.0 fixes (step 132): a `hear` in a fiber the scenario did
  not join, whose start has not begun as the scenario fails, never ends. 0.9.0 has the same wait, and was not probed.
- **Issue fgaudo/effect-tea#1**, the job `unreleased` failing at Effect's `main` from commit `ddc5b589c6cb`, which
  Effect 4.2.0 holds: answered by step 129, whose scheduler of the tests reads no loop of Effect's. It may be closed.
- **1.0.** Not before the library has been made known and used by others for at least one or two months, as the owner
  decided on 20 November 2026: only then may 1.0 be decided, with what its users have asked of the API, after a
  reading of the promises and a review of the premises over everything. Until then, releases stay at 0.x.

## Any time

None of these waits for the steps above, nor holds them up, and "proceed with the roadmap" takes none of them: the
owner left them here on 25 November 2026, while the steps of "Next, in order" are done. Each is for Opus 5.5,
`medium`, but where it says otherwise.

- **What a real browser has not run of the bridges.** The bridges' tests run in Chromium, Firefox and WebKit
  (`bun run test:browsers`, a job of the CI). Firefox runs in the CI alone: on the owner's Windows machine, Playwright's
  Firefox does not start ("side-by-side configuration is incorrect"), so the tests of hydration, transitions and Fast
  Refresh that step 70 added ran in Chromium and WebKit, and run in Firefox after the owner's push. So do all the
  bridges' tests at React 19.3.0, which step 83 made the start of the peer range and the lockfile's version. An IME is
  driven in Chromium alone, through its protocol: Playwright drives none in Firefox or WebKit, so a composition there
  is not run.
- **A benchmark that runs in the CI.** Many children, many messages per second, to keep what a message costs the event
  that sends it, and a model made only when it is read, from regressing. `bun run bench`
  (`tools/bench/subscriptions.ts`) measures a parent's subscriptions only, and `tools/bench/writes.ts`, run by hand,
  what a message that an element fills costs as a program stores its value, by its own `update`, through the `update`
  that `make` composes, and through a dispatch with its model read; neither runs in the CI. A CI machine's times
  vary, so what fails is a count that does not: how often `makeModel` runs, how many keys one message reconciles.
  What one step with many keys costs was measured by hand in step 57 ([`left-points.md`](docs/records/left-points.md),
  the last item): a start for its cases. A tree of children costs no more than a list of as many, as measured by hand
  on 2 December 2026 ([`rejected.md`](docs/rejected.md), "A declaration of the composition of a large program").
- **A devtools bridge over `onApplied`** (e.g. Redux DevTools), with time travel through `init: { state }` and
  replay through `applyAll`.
- **An example of hot module reloading** that keeps the state, which the guide hints at (the view lives in a
  module of its own) without showing. It says what it does with a kept state once a declaration changed, which the
  library leaves unspecified ("Guarantees", "What is left to you"): `stateOf` makes a state of the new program from an
  own state and its children's states, and is a testing tool today.
- **An example of saving each state before its commands start**, which the guide names ("Running", "Work that must
  wait goes to the effects of the program") without showing: `onApplied` offers the state to a queue, a fiber of
  whoever runs the program saves it, and a wrapped `runCommand` waits until the state its step heard is saved.
