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
on 28 November 2026. The one the reading found was weighed and rejected that day (`docs/rejected.md`).

- The sweep of interruptions in `contract.test.ts` interrupts a run whose one waiting job is the first state's. A
  message sent before `run` that takes a key away adds a stop inside `waited` (`engine.ts`), on the fiber that starts
  the effects; a row of the sweep for such a program, interrupted at each yield, would show whether a region there is
  held.
- The property of trees of `bridges/snabbdom-testing.test.ts` draws each tree twice with the same arguments, so it
  never draws again a `thunk` that skipped its view, where the bug of the thunk's listener was. Trees drawn by
  `drawInto` over a sequence of models, each thunk's arguments kept or changed, with every event fired after each draw
  and compared with `messagesSentBy` of the last model, would reach it.

## Next, in order

- **Step 128. `rehearse` ends where a release waits for a command that only its end stops.** Fable 5.2, `high`: the
  design has constraints that pull apart, and one form of it was tried and dropped. Depends on nothing.
  - The bug, found by the hunt of 28 November 2026: a step takes a key away while a command is under way, and the
    subscription's release waits for the command's. The run's end stops its fiber of effects in the middle of that job,
    then every fiber at once, and ends ("Running", "How the run ends": what the effects of a step had not started yet is
    not started). `rehearse` hangs: a call waits for the job whole once its message is applied (`applying` in
    `src/testing/stage.ts`, which `dispatch` calls for a `send`), and a scenario that returns waits for the jobs offered before its end (`finish` in
    `Stage.play`), so the end that would stop the command never comes. With a defect of the program it hangs too, where
    its doc comment says the rehearsal fails with the defect. Two `test.failing` of `src/testing/contract.test.ts`,
    "a key taken away while its release waits for the release of a command under way", hold it; a send of that message
    joined with no defect waiting for ever is what the doc comment of `Rehearsal` says, and stays.
  - The precedent: `docs/rejected.md`, "`rehearse`, owning what the test starts, in other forms", is to be reopened
    where the form taken "leaves a release waiting for ever", which these tests show. And `e4331a4` tried a call
    "raced throughout" with a death first: it broke the contracts that `rehearse` applies a message whose release or
    model dies whole, its commands owed, as the run does. A fix keeps those contracts, and every row of
    `contract.test.ts`.
  - Done when the two tests lose their mark, `change-engine`'s checks pass (`mutations` included, with a mutation for
    each check the fix adds), the search passes, and the reader of the step ("How the steps run") finds nothing. The
    fix names the cell of the table of the actors it was in, and adds the generator that would have found it
    (`docs/premises.md`, the rule of fixes).
- **Step 129. The scheduler of the tests reads the loop of the next Effect, or no loop at all.** Opus 5.5, `high`: a
  tool that the search rests on, and a measure that decides whether a premise stays. Depends on a release of Effect
  that holds commit `ddc5b589c6cb` of Effect-TS/effect (#11051), which the job `newest` or `next-minor` of
  `effect-latest.yml` shows by failing: until then, "proceed with the roadmap" passes over it, since `main` of Effect
  may change again.
  - The fact: on 29 November 2026 the job `unreleased` failed at that build (issue fgaudo/effect-tea#1). The commit
    starts a fiber forked with no `startImmediately` through `yieldNow` on its parent's dispatcher, where it had a
    `scheduleTask` of its own. Two tests fail: "a fiber started inline yields with no task ready, …" of
    `test/scheduled.test.ts`, whose prioritized schedules reach `p c1 c2 c3 c4` and no longer `c1 c2 c3 c4 p`, and "a
    fiber whose run ends interrupts its children before they go on, …" of `test/effect-scheduler.test.ts`, whose child
    takes one step more. The premise is the scheduler's ("Every fiber of a run asks the `Scheduler` it is given…" in
    `docs/premises.md`), open: no promise fell, so no patch, no range, and no request to Effect. The typecheck passed
    there; `test:node` and `interleavings` did not run, and run first.
  - Before the scheduler is fitted to the new loop, a scheduler over the documented contract alone is measured: tasks
    with no fiber read behind them, `shouldYield` answered by the strategy, no reading of `runLoop`, so no premise. It
    loses the `queued` resumptions and the fibers' identity. The bugs that the search found, from the git history, are
    put back one at a time: if it finds each, it replaces `controlled`, and the premise goes with its tests; if it
    misses one, that bug is the reason the premise stays, written in its entry. Between the two, `inline` resumptions
    alone may go, the part that copies Effect's budget and broke first.
  - Done when the tests and ten runs of the search pass at that Effect, the lockfile upgraded to it (`upgrade-effect`,
    "Upgrading Effect") where the scheduler still reads the loop, the premise's entry and its tests say what Effect does
    now or are gone, `change-engine`'s checks pass, and the measure is in the commit, with the design not taken in
    `docs/rejected.md`.

The readings for 0.11.0 are done over all that came after commit `5f13b2b`: the review of the premises in step
121, commit `9534de9`, and the reading of the promises in the commit "The promises read again for 0.11.0"
(`git log --grep "The promises read again for 0.11.0"`). The next readings start from those two commits, and are due
before the release that follows 0.11.0, 0.11.1, which step 128 comes before.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **0.10.0** is published. It holds the first bug of the hunt of 27 November 2026, as 0.8.0 and 0.9.0 do: a `run`
  interrupted as it begins may leave a program that applies messages and reports none of their defects. It holds the
  bug that the review of step 121 found too: a run stopped from a listener may end inside the step, and lose the
  defect of a later listener.
- **0.11.0** is published. It holds the bug of the hunt of 28 November 2026 in the bridge to snabbdom, which 0.11.1
  fixes: the element of a `thunk` that skipped its view, then drew it again, ran the handlers of an older draw.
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
  the last item): a start for its cases.
- **A devtools bridge over `onApplied`** (e.g. Redux DevTools), with time travel through `init: { state }` and
  replay through `applyAll`.
- **An example of hot module reloading** that keeps the state, which the guide hints at (the view lives in a
  module of its own) without showing. It says what it does with a kept state once a declaration changed, which the
  library leaves unspecified ("Guarantees", "What is left to you"): `stateOf` makes a state of the new program from an
  own state and its children's states, and is a testing tool today.
- **An example of saving each state before its commands start**, which the guide names ("Running", "Work that must
  wait goes to the effects of the program") without showing: `onApplied` offers the state to a queue, a fiber of
  whoever runs the program saves it, and a wrapped `runCommand` waits until the state its step heard is saved.
