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
  `src/testing/stage.ts`): no test fails if `tell` no longer removes a wait, which would hold one wait for each message
  of a long test. Shown by a test of the heap over many messages, as `run.test.ts` does with `objectHeap`, with a
  mutation that drops the removal. Found by the review of step 132 on 2 December 2026; the code removes each wait
  today.
- That a message that `hear` gives and `update` rejects might fail the test, as one that `simulate` takes does, where
  it is listed in `ignored` (`site/guide/testing-tools.md`, the table of what a tool does with a rejected message):
  since step 135 every message of a subscription in a rehearsal is one the test gives. Shown by a test of a program of
  the guide whose `hear` of a rejected message hides a mistake. Found by the review of step 135 on 2 December 2026.
- That "step" names two things in the guide: the glossary's step is what `update` returns for a message it accepts,
  while "Guarantees" says "The step of a message is its `update`, then `onApplied` or `onIgnored`, then the listeners",
  and `running.md` "in the step of each message" and "stops its step", the whole of applying a message, a rejected one
  too. Shown by a reader of the guide who reads one sense where the other is meant (`guide-reader`). Found by the
  reading of the promises of 2 December 2026.
- That a cost grows with the messages sent in one step, or with the keys: `apply` takes its pending messages by
  `pending.shift()` (`engine.ts`), and `Core.reconcile` builds its set of starts anew at each state that changes a key.
  Shown by a test of the time or the heap of a step whose listener sends many messages, or of a state with many keys,
  as `run.test.ts` does with `objectHeap`. Noticed, not checked, by the review of the premises of 2 December 2026.

## Next, in order

Steps 133 to 137, done, closed what the readings for 0.12.0 found, and what a weighing that the owner asked for on 2
December 2026 found the code could share or drop. A second reading over steps 132 to 137, asked by the owner on 2
December 2026, found one bug of `rehearse`, which step 139 fixes before the release.

### 139. A `run` whose command answers once the end is marked

Opus 5.5, `high` (`change-engine`). Depends on nothing.

A `run` returns its command though the answer was refused and applied by nobody: the refused branch of the answer's
`submit` (`() => Effect.void` in `testing/stage.ts`, beside `answering`) lets the command's fiber end with success,
which `answered` reads as an answer. Reached under the scheduler of the tests alone, by a detached `run` as the
scenario ends and by a `run` as another fiber's defect ends the program; the rehearsal fails in both, and only the
call's own outcome is wrong. Held by the two `test.failing` of `rehearse.test.ts`, "rehearse, as a run's command
answers once the end is marked". A fix may begin where the refused branch completes the answer with what `cutting()`
gives, so that the `run` ends as a call that the end cuts, or where `answered` reads whether the answer settled its
ticket. The mutation "rehearse interrupts a command whose answer comes once it has ended" stays killed.

The doc comment of `Rehearsal` says that a call of a detached fiber made after the end is interrupted where the program
did not die, as 0.11.0 said, while `model`, read so, returns the last model: the step sets the one or the other.

Done when: the two tests pass without their mark, the fix names the cell of the table of the actors that the bug was
in (`premise-review`, "What to do with the report"), `model` and its sentence agree, and the checks of
`change-engine` pass.

### 138. Release 0.12.0

Opus 5.5, `medium` (`release`, from its point 2). Depends on step 139.

The leads above are weighed first ("How a decision is taken and kept" in `AGENTS.md`): each is taken, as the test
that reaches it, or goes to `docs/rejected.md`. The `CHANGELOG.md` section of 0.12.0 is then read whole against
`release`, "The changelog entry".

Done when: the leads are weighed, the checks of `release` point 2 pass, and the commit `release 0.12.0` is tagged
`v0.12.0`, unpushed.

The readings for 0.12.0 are done over all that came after commit `adb2157`, the commit "The readings for 0.12.0", in
the commit "The second readings for 0.12.0" (`git log --grep "The second readings for 0.12.0"`). The next readings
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
