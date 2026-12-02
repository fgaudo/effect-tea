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

None.

## Next, in order

### 143. A command that a fiber of the program interrupts, in `rehearse` and `simulate`

Fable 5.2, `high`: a design whose constraints pull apart, the one fiber of step 140 against the promises of
`Rehearsal` and of `docs/invariants.md`, "The testing tools behave like the engine". Depends on nothing.

Found by the review of the premises of 2 December 2026. Since step 140 a command of `rehearse` and of `simulate` runs
in the fiber of the scenario, so an interruption that another fiber of the program makes of the command's fiber is
received by the scenario's, and Effect keeps it there: once the command's defect is recorded, the scenario is
interrupted at its next step, and the tool ends with that interruption beside the defect, where the run dies of the
defect alone. Two `test.failing` of `src/testing/contract.test.ts` hold it: "rehearse and simulate fail with what the
run dies of, no interruption beside it, …" and "rehearse: a scenario that catches the failure of a run …". No stable
API takes an interruption off a fiber that received it. The reviewer named two ways: a command in a fiber of its own,
forked by its `run`, awaited, and stopped by the stage with the mark, which brings back a wait of a call for another
fiber, which step 140 took away and the lint forbids (read `docs/rejected.md`, "One engine under the run and the
testing tools, in other forms", first); or the promise narrowed, the doc comment of `Rehearsal` and
`docs/invariants.md` saying that the program's interruption of its command's fiber ends the scenario too, with its
changelog entry. A third design is looked for first ("Deciding" in `AGENTS.md`).

What the same review found beside it, settled in this step:

- `docs/invariants.md`, "Who may act, and when", lacks a moment: the program's effects of `rehearse` and `simulate`
  act inside a call, on the scenario's fiber. The finding is in it: the moment gets its cells and their tests.
- `docs/premises.md` names a command of a tool, run in the fiber that `Stage.play` forks, as resting on the premise of
  the forked fiber. `Stage.play` forks with `Effect.forkChild` without `startImmediately`, a form that none of the
  premise's three tests (`test/premises.test.ts`) uses.
- `src/testing/stage.ts`: the comment of `accepted` says it is told of each message that `update` accepted, and it is
  not told of one whose step then died.
- `src/testing/rehearse.test.ts`, "… a defect of what the command it was running releases fails it, alone": "alone"
  is one defect, and the cause holds the interruption of whoever ran the rehearsal too.

Done when: both tests pass without their mark, or the promise is narrowed and they go with it; the items above are
settled; the checks of `change-engine` pass; and a reviewer has read the step, as "How the steps run" says.

### 138. Release 0.12.0

Opus 5.5, `medium` (`release`, from its point 2). Depends on step 143.

The readings over steps 140 to 142 are done, in the commit "The readings of the promises and the premises over steps
140 to 142": the next readings start from it, and are due before the release that follows 0.12.0 where it breaks a
promise. What they left is step 143. Where step 143 changes a promise or the stage, its reviewer reads the change as
`promise-reading` and `premise-review` would.

The leads are weighed then ("How a decision is taken and kept" in `AGENTS.md`): each is taken, as the test that
reaches it, or goes to `docs/rejected.md`. The `CHANGELOG.md` section of 0.12.0 is then read whole against `release`,
"The changelog entry".

Done when: the leads are weighed; the checks of `release` point 2 pass; and the commit `release 0.12.0` is tagged
`v0.12.0`, unpushed.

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
