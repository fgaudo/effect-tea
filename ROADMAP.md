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

None.

## Leads

What a task or a review found that no failing test shows and no user met ("How a decision is taken and kept" in
`AGENTS.md`): a line each, with what would show it, as the test of the types that would hold a lead of the types, or
the case of the inference matrix (`bun run inference --filter <case>`). A form that no page shows is no lead ("What
the library owes, and to whom" in `AGENTS.md`). None is a step of its own: they are weighed together before a release,
and one not taken then goes to `docs/rejected.md`.

- "Split in three", in "Subscriptions", says nothing of a connection that the server drops and the user opens again.
  The reader's check of 8 December 2026 opened each connection in the subscription, listened to anew under a new key,
  and copied the filter into the service to tell the next connection, since a command sent with the new key may run
  before the subscription opens it. What would show it: a test of a program written so, where a filter picked as the
  connection opens again is lost, or told twice.
- The `@example` of `start`, `Started`, `Draw` and `drawInto`, the README and "Running", "In short", fork `run` with a
  bare `Effect.runFork`, which in Effect 4.1.6 reports nothing of a run that dies: "Running" says so the line after,
  and a reader of the same check followed it. What would show it: a program copied from one of them whose dead run
  nobody saw.

## Next, in order

The readings over steps 140 to 142 are done, in the commit "The readings of the promises and the premises over steps
140 to 142": the next readings start from it, steps 143 and 144 included, and are due before the first release after
0.12.0 that breaks a promise. Step 145 breaks none.

Steps 146 and 147 (done) answered a user's report of 8 December 2026: a source that asks for an answer, as Android's
back button, is bound to the `App`, and is no subscription. Step 145 releases what they changed.

### 145. Prepare 0.12.1, for the advice of "Rejections and defects" and of the back button

Opus 5.5, `medium`. Depends on 147 (done). [`release`](.agents/skills/release/SKILL.md).

0.12.0 is published, and the package ships the guide at its version. So the advice that step 144 added, "A bug that the
program can go on from is a step that reports it" (commit `136061b`), and what steps 146 and 147 changed, reach a user,
and an agent that reads the documentation from the package, only with a release. Nothing else that a user notices has
changed since `v0.12.0` but the fix of step 146, the advice of step 147, which has its entry under `Added`, and the
advice of "What an element gives" on a copy of what an element keeps (a user's report of 8 December 2026), which has
its entry under `Changed`: the step checks that with `git log v0.12.0..`, and gives an entry to what it finds.

- `CHANGELOG.md` has `## 0.12.1 (unreleased)` already, opened by step 146: an entry under `Fixed` for a report of
  `Host` that was lost on Node 26, and none for the example, which adds no promise. The step adds one entry under
  `Added` for the advice of step 144, which names the page and the section. `release`, "The changelog entry", gives one
  to a new section of "Advice".
- `package.json` says `0.12.1`.
- The release follows "Releasing" of `release`. No reading is due, since no promise is broken, and no check of an
  upgrade, since no entry is breaking.

Done when: the checks of "Releasing" pass, the commit `release 0.12.1` is tagged `v0.12.1`, both local, and "For the
owner" has the item of 0.12.1, which waits for the owner's push and for the package to be published.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **0.8.0 to 0.11.0 are published with bugs that a later release fixes**, each under "Fixed" in `CHANGELOG.md`.
- **Issue fgaudo/effect-tea#1**, the job `unreleased` failing at Effect's `main`: answered by step 129, whose
  scheduler of the tests reads no loop of Effect's. It may be closed.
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
  that `make` composes, and through a dispatch with its model read; neither runs in the CI. A CI machine's times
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
