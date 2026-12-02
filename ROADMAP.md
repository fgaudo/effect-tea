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

None open but step 132's.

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

None open.

## Next, in order

Steps 132 to 134 are what the readings for 0.12.0 found and did not close. Once they are done, 0.12.0 is released
(`release`, from its point 2), with the leads weighed first, if any.

### 132. A wait of a call and what ends it are one mechanism

Opus 5.5, `high` (`change-engine`). Depends on nothing. Its design was weighed by Fable 5.2 at `high` on 2 December
2026, after the review of the premises for 0.12.0 found the bug below.

The bug: in a fiber the scenario forked and did not join, a `hear` whose start has not begun waits for
`starting.begun` (`src/testing/rehearse.ts`, in `hear`), which only the job that begins the start completes, and
`Stage.waiting` races it with a death alone. Where the job never comes (it waits for a release that only the end
gives, or the scenario ends before the fiber of effects takes it), the `hear` never ends once the rehearsal has
returned. It is as old as step 19: 0.10.0 and 0.11.0 hang so where the scenario fails (probed), and where it returned
the whole rehearsal hung, step 128's bug, which hid this one. It breaks "a call never waits for what only the end
gives" (`docs/invariants.md`), in the cell of the scenario of a testing tool during the end, and the comment of
`Rehearsal`: "what it asks for once the rehearsal has ended is interrupted". Its test is in
`src/testing/rehearse.test.ts`, `test.failing`: "a hear still waiting for its start to begin in a fiber the scenario
did not join ends as the rehearsal ends".

Why it escaped: the end cuts the waits of a call by enumeration. A call waits on four kinds of `Deferred`, each with
its own registry and cutter: the jobs that tell (`undelivered`, cut by `halted`), what a `hearNext` hears
(`ledger.calls`, swept by the last step of `play`), the handle's fiber (`ended`), and `begun`, with none.
`Stage.waiting` takes any `Deferred`, so the lint makes a wait go through the stage, but not be known to the end. No
mutation can say that a cut is missing; the search (`src/interleaving.test.ts`) drives `start` alone, never a tool;
and the contracts of step 128 leave only a `send` waiting.

What the step does:

1. **The stage makes each `Deferred` a call waits on, in the one set that the end completes**, as "a fiber and how it
   stops" is one mechanism already. `hear` waits through `afterJobs` instead of `begun`, a job that only tells and that
   `halted` cuts, and `Start.begun` goes. `Stage.waiting(deferred)` leaves the stage's interface, so that no call can
   wait on what the end does not know. `ledger.calls` and the sweep of the last step may then merge with
   `undelivered`. To decide in the step: a `hearNext` cut at `halted` ends as a call that `cutting` ends does, not as
   one stopped, which is a changelog entry if a user can see it; and `hear` then resumes after the job, not inside it,
   so `contract.test.ts`, "a message heard while the job of its own start is under way", is read again.
2. **The tool's row of the table of the actors gets a table of calls with one oracle**, in `contract.test.ts`, in
   place of the per-call tests of a fiber not joined: each call (`send`, `run`, `runAll`, `hear` on a start not
   begun, `hearNext` before and after its job), in a fiber forked and joined or detached, by each end (the scenario
   returns, fails, is interrupted, a defect), by each place of the job (held in a release, not yet taken). The oracle:
   `rehearse` ends, and no fiber of the call is left once every task has run. It holds the waits inside `stage.ts`
   too (`answered`, the release of `runFirst`), which point 1 does not govern.
3. **Amendments**: the rule of fixes of `docs/premises.md` names, among the places a fix checks, what waits for what a
   job or a fiber gives; `docs/invariants.md` cites the table of point 2 for the tool's row; the message of the lint in
   `.oxlintrc.json`, "for its job whole", is set to the stage as it now is.
4. **Not done, and why**: a random generator of scenarios, since the table of point 2 is exhaustive over its axes and
   cheaper (reopen if a hang of a tool is found outside them); making a fiber not joined unspecified, since with point
   1 its behaviour is defined at no cost.

The same comment of `Rehearsal` says that what a detached fiber asks for once the rehearsal has ended is interrupted,
where after a defect such a call fails with the defect (`cutting` in `stage.ts`): the sentence is set to the code, as
point 1 leaves it, with a row of point 2. `applying` in `stage.ts` returns `failedOr(Effect.never)` where nothing
arrived and nothing died: unreachable as read, it becomes an `InvariantDefect` if point 1 leaves it.

Done when: the mark is gone and the test passes; no call of a tool waits on a `Deferred` the end does not complete,
`Stage.waiting` is gone, and the lint holds it; the table of point 2 passes, and a row of it fails with `hear` waiting
on a `Deferred` of its own again; the rule of fixes of `docs/premises.md` is kept; the checks of `change-engine` pass;
and the line of 0.10.0 and 0.11.0 in "For the owner" says the release that fixes it.

### 133. The tests of what a defect stops in `rehearse`

Opus 5.5, `high`. Depends on step 132, which changes the same waits.

The reading of the promises found two parts of the comment of `Rehearsal` that no test holds:

- "A defect of the program stops the program at once, as it ends the run" (and `hearNext`: "a defect of the program"
  interrupts the subscription). Every test would pass if, at a defect, only the fiber of effects were stopped and the
  subscriptions and commands under way were interrupted once the scenario returned. The test: after a `send` that
  dies, the scenario awaits a `Deferred` that only the release of a subscription started by `hearNext` completes
  (and one for a command under way, through a forked `run`), then returns; the rehearsal fails with the defect.
- "and so does a call that was waiting: … any of them for what its message stops to release" holds for `send` alone
  (`rehearse.test.ts`, "a defect cuts the job of a step applied before it…"). The test: the same program with the call
  that waits on the release being a `run` whose answer drops the key, then a `hearNext` whose message does.

Each test is seen to fail once, with the code changed so that its sentence is false.

Done when: both tests are in, seen to fail as said, and the checks pass.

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
- **0.10.0 and 0.11.0 hold a hang of `rehearse`**, which step 132 fixes: a `hear` in a fiber the scenario did not
  join, whose start has not begun as the scenario fails, never ends. 0.9.0 has the same wait, and was not probed.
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
