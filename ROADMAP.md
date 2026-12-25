# Roadmap

What is to be done now, and nothing else. Each step names its model and effort, what it depends on, and how to tell that
it is done, and its choices are made by "Deciding" in [`AGENTS.md`](AGENTS.md), without the owner. A step done is
removed, with the reason in the commit, and leaves its number unused. An item rejected goes to the file of
[`docs/rejected.md`](docs/rejected.md) for what it touches, and one deferred to
[`docs/rejected/parked.md`](docs/rejected/parked.md), with what would reopen it, in the same commit. How an item came to
be is in a record of [`docs/records/`](docs/records), or in the commits, not here.

## How the steps run

One at a time, in the order of "Next, in order", each in a context of its own, and with no question to the owner but
those of "Deciding". An agent of the step's model and effort does the step, reports, and stops: the owner starts the
next one. Where the step changes what `change-engine` covers, or the types of an export, an agent that wrote none of it,
on Opus at `high`, then runs the checks of its "Done when" and reads its diff against "Deciding" and the step, and the
step against `docs/invariants.md`; the first agent fixes what it finds, twice at most. A step of names, of documents or
of a tool of `tools/` is read so by the agent that did it. A step whose checks still fail stays here, with a report. A
step ends in one local commit, with its decisions in the body, and takes itself out of this file. Before each step, the
use of the owner's plan is read where a tool reports it: a step that the rest of the week cannot pay for waits for the
reset.

An audit, which is a review of the premises, a reading of the promises or a trial, ends otherwise: it fixes nothing, and
leaves a report and the step that analyses it ([`docs/reports/`](docs/reports/README.md)). That step comes before every
other, and waits for the owner to name its model and effort. Until the owner has named them, "proceed with the roadmap"
takes no step at all: the agent says that the report waits, and stops. Once named, they are written on the step, as the
owner's, and it is the step to take.

## Open problems

A lead of the search (`bun run interleavings`) goes here with its seed and path, until a fix leaves a deterministic test
of it. A bug that a review or a user met goes here with its `test.failing`, until its fix removes the mark and the item,
and so does a finding of an audit, once the step that analyses the report has placed it. A problem whose fix is due
before a step of "Next, in order" leaves this list for a step of its own there.

None is open.

## Leads

What a task or a review found that no failing test shows and no user met ("How a decision is taken and kept" in
`AGENTS.md`): a line each, with what would show it, as the test of the types that would hold a lead of the types, or
the case of the inference matrix (`bun run inference --filter <case>`). A form that no page shows is no lead ("What
the library owes, and to whom" in `AGENTS.md`). None is a step of its own: they are weighed together before a release,
and one not taken then goes to `docs/rejected.md`.

- **`Host` gives what its view throws to `app.die`**, as the bridge to snabbdom does, so that such a crash has its
  session: it has none now, and `latest()` may give another customer's. A prototype of twelve lines, on the local branch
  `lead-host-view-errors`, gives it, and fails one test of the bridge, whose promise it changes: a `**Breaking**` change
  of `./react`. StrictMode, `<Suspense>`, hydration, React Native and `Draw` alone are to be tried.

## Next, in order

0.13.0 was published on 25 December 2026. The readings of the premises and of the promises due before 0.13.1 are done.
That of the promises read 3dbcea8. That of the premises was done again on the same day, over all of the code, as the
owner asked for a hunt, and read ffda7b2. The next one of each kind starts from the commit that the last one read, so
that it reads what came of it too.

- **Step 190. The report of the hunt of 25 December 2026 is analysed**
  ([`2026-12-25-premise-review.md`](docs/reports/2026-12-25-premise-review.md)). **It waits for the owner to name its
  model and effort**, and no other step begins before it. Proposed: Opus 5.6, `high`. Each finding has a test that
  fails, and most are small, while the bridge to React and the costs of the composition ask to weigh a mechanism against
  a promise. The step does what [`docs/reports/README.md`](docs/reports/README.md) says: it decides each item of the
  report, plans by cause, and deletes the report. The local branches that the report names stay until then, since they
  hold the tests. Done when nothing of the report is left without a decision, its findings, its leads, the bug of
  Effect, the documents that differ from the code, the promises that no test holds, the weak tests and what nobody
  checked, and `bun run typecheck`, `lint`, `test` and `comments` pass.

The entry `./recorder` ([`src/recorder/`](src/recorder)) is done, and is no part of 0.13.0: the changelog has it under
0.13.1, which comes out once the owner asks for it. Of `release`, it still needs step 190 and the steps that it leaves,
the leads weighed, where one has come since, the trial by an agent that never saw the library (`guide-reader`), and the
points from the third on.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **`fridgy` on 0.13.0.** Two of its tests fail: they call `Draw` as a function under a `useSyncExternalStore` of their
  own, and so rest on the hooks that it uses. The tests of `effect-tea-persistent` pass as they are.

## Any time

None of these waits for the steps above, nor holds them up, and "proceed with the roadmap" takes none of them. Each is
for Opus, `medium`, but where it says otherwise.

- **The local branches and worktrees that nothing needs any more** (Sonnet 5.6, `medium`). The hunts and the reviews
  left some sixty branches on the owner's machine, and nine worktrees under `.claude/worktrees`, of 3.3 GB. The agent
  lists those that neither this file nor `docs/` names, with what each holds that `main` does not, and the owner says
  which go.
- **What a real browser has not run of the bridges.** An IME is driven in Chromium alone, through its protocol:
  Playwright drives none in Firefox or WebKit, so a composition there is not run. On the owner's Windows machine,
  Playwright's Firefox does not start ("side-by-side configuration is incorrect"): there `bun run test:browsers` runs
  the other two, and Firefox runs in the CI, and on the owner's Linux machine.
- **The composition checked over parents of any shape** (Opus 5.6, `high`). `src/composition.test.ts` draws one shape of
  a parent, and never calls the `external` of the root. The model of the local branch `review-0.13-d-composition`
  (`src/composition-shapes.review.ts`, not typed) draws one to four children of the three kinds, at three levels, and
  plays each history by `start` too. It found nothing in some 200,000 histories, and fails on each of the two bugs of
  the order of `tell` that 0.13.0 fixes. It would take the place of the model there, typed, or go to
  `docs/rejected/checks.md`.
- **The recorder checked over histories of any shape** (Opus 5.6, `high`). The readings before 0.13.1 wrote four
  programs, on local branches and not typed for `main`: trees of three levels, run and played again
  (`src/recorder/wide.test.ts` of `review-0.13.1-composition`); what `latest()` says at every step, which it calls
  `session()`, against an oracle written apart (`src/recorder/review-record.test.ts` of `review-0.13.1-codec`); random
  mounts under `Host` (`bridges/recorder-review.test.ts` of `review-0.13.1-react`); and a recorder in the search
  (`trial/search-recorder.patch` of `review-0.13.1-engine`). They found nothing on the code as it is but what that
  commit fixes. The first missed four of ten faults put in by hand, which it names, and the others fail on those tried.
  Each takes the place of a property of `main`, typed, or goes to `docs/rejected/checks.md`.
- **A benchmark that runs in the CI.** Many children, many messages per second, to keep what a message costs the event
  that sends it, and a model made only when it is read, from regressing. `bun run bench`
  (`tools/bench/subscriptions.ts`) measures a parent's subscriptions only, and `tools/bench/writes.ts`, run by hand,
  what a message that an element fills costs as a program stores its value, by its own `update`, through the `update`
  that `make` composes, and through a dispatch with its model read, and `tools/bench/children.ts`, run by hand too, what
  a step of a parent's own costs its children by id, by the form of `flags`; none runs in the CI. A CI machine's times
  vary, so what fails is a count that does not: how often `makeModel` runs, how many keys one message reconciles.
  What one step with many keys costs was measured by hand ([`left-points.md`](docs/records/left-points.md), the last
  item): a start for its cases. A tree of children costs no more than a list of as many
  ([`rejected/api.md`](docs/rejected/api.md), "A declaration of the composition of a large program").
- **A devtools bridge over `onApplied`** (e.g. Redux DevTools), with time travel through `init: { state }`, and a run
  played again by `record` and `replay`.
- **An example of hot module reloading** that keeps the state, which the guide hints at (the view lives in a
  module of its own) without showing. It says what it does with a kept state once a declaration changed, which the
  library leaves unspecified ("Guarantees", "What is left to you"): `stateOf` makes a state of the new program from an
  own state and its children's states, and is a testing tool today.
- **An example of saving each state before its commands start**, which the guide names ("Running", "Work that must
  wait goes to the effects of the program") without showing: `onApplied` offers the state to a queue, a fiber of
  whoever runs the program saves it, and a wrapped `runCommand` waits until the state its step heard is saved.
