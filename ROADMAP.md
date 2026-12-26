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

None now.

## Leads

What a task or a review found that no failing test shows and no user met ("How a decision is taken and kept" in
`AGENTS.md`): a line each, with what would show it, as the test of the types that would hold a lead of the types, or
the case of the inference matrix (`bun run inference --filter <case>`). A form that no page shows is no lead ("What
the library owes, and to whom" in `AGENTS.md`). None is a step of its own: they are weighed together before a release,
and one not taken then goes to `docs/rejected.md`.

- **`Host` gives what its view throws to `app.die`**, as the bridge to snabbdom does, so that such a crash has its
  session: it has none now, and `latest()` may give another customer's. A prototype of twelve lines, on the local branch
  `lead-host-view-errors`, gives it, and fails one test of the bridge, whose promise it changes: a `**Breaking**` change
  of `./react`. StrictMode, `<Suspense>`, hydration, React Native and `Draw` alone are to be tried. The program of the
  trial of 26 December 2026 did so by hand, with `Draw` (`trials/ferry-tickets/tea/main.tsx` of the local branch
  `trials-2026-12-26`).

## Next, in order

0.13.0 was published on 25 December 2026. The readings of the premises and of the promises due before 0.13.1 are done.
That of the promises read 3dbcea8. That of the premises was done again on the same day, over all of the code, as the
owner asked for a hunt, and read ffda7b2. The next one of each kind starts from the commit that the last one read, so
that it reads what came of it too.

The trial due before 0.13.1 is done too, on 26 December 2026, of the package at 15d4ea6, and its report is analysed: it
found no bug, and asks for no change of the code. What it leaves is step 197, and the report is in
`git show a0835d5:docs/reports/2026-12-26-trial.md`.

- **Step 197. The guide answers what the trial looked for and did not find, or got wrong** (Opus 5.6, `medium`). It
  depends on nothing, and is for 0.13.1. It changes documents, doc comments and one recipe, and no other code. What it
  teaches was run, on the local branch `step-196-prototypes`, whose paths are named here:
  - **A command that waits for a save.** The trial's program saved in `onApplied`, since it is called "before the
    message's commands start", and caught the failure of the save: the card was charged for a purchase that no store
    held. A failure that is not caught ends the run, and charges nothing
    (`trials/ferry-tickets/probes/throws.test.ts`). A recipe, from `examples/recipes/payment.ts` and
    `trial/payment.test.ts`: the save is a command, its answer starts the payment, its failure is told to the user, and
    a program started again from a saved order asks what became of it, and does not pay again. "Running", "Work that
    must wait goes to the effects of the program", says so and links it, in the place of the wrapped `runCommand`.
    "Options", and the doc comment of `onApplied`, say beside the order that a failure which the option catches holds
    back no command. The entry "The command in the `Origin` of its answer", in `docs/rejected/api.md`, names the old
    advice, and follows.
  - **A program with nobody to start it again**, as a kiosk. The recipe "A program started again after a crash" says
    "not by yourself", and the trial's did so all the same, for ever, on a saved value that `init` died on. The recipe
    says how: after a wait, and from nothing saved once a few runs in a row have died of the same value, which is put
    aside, since it may say what a customer has paid (`trials/ferry-tickets/probes/kiosk.test.ts`).
  - **What a program does once a time has gone by is a wait of its own, a subscription**, and no comparison with a
    `now`. The trial's program compared all its deadlines with the time of day, as the advice on `now` of "Structuring a
    program" led it to, and a clock set back an hour kept a purchase open. That advice says that a `now` is for what the
    screen shows, and links "A notice that goes by itself" for the rest (`trial/time.test.ts`).
  - **A request that is asked again and again**: a recipe of a few lines, `Channel.forever` over the request and a
    sleep, as the clock of `pages` ticks. Its failure is a message, or, where it says nothing, `Effect.retry` with the
    same wait asks again (`trial/time.test.ts`).
  - **A view that throws under `Draw`**: the doc comment says that the run goes on, and that an error boundary which
    gives what it caught to `app.die` ends it.

  "Recipes" and "Structuring a program" are at their ceilings of words: the commit raises them, and says why. The first
  three are in the changelog, under "Guide". Done when a test of the recipe fails where the payment starts beside the
  save, and `bun run typecheck`, `lint`, `test` and `comments` pass.

What the hunt of the premises left is under "For the owner" and "Any time", and its report is in
`git show 7a3f9cf:docs/reports/2026-12-25-premise-review.md`. The commits that this file cites are on the local branches
`claude/hunt4-engine-9f1e23`, `claude/hunt4-compose-eb8ab9`, `claude/hunt4-testing-a92412` and
`claude/hunt4-recorder-393180`. These four branches stay until no item of this file cites them.

The entry `./recorder` ([`src/recorder/`](src/recorder)) is done, and is no part of 0.13.0: the changelog has it under
0.13.1, which comes out once the owner asks for it. Of `release`, it still needs step 197, the leads weighed, where one
has come since, and the points from the third on.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **A bug of Effect that 4.2.2 mends**: `Effect.all` and `Effect.forEach` with `concurrency` start the branches that
  come after one that failed, in a rare order (`trial/hunt4-effect-all.test.ts` of `870d896`). It touches no promise of
  the library, only a scenario of `drive` that has already failed. To close it here would raise the peer range from
  `^4.1.6` to `^4.2.2`, for every user. Proposed: leave it, and take it with the next upgrade made for another reason.
- **`fridgy` on 0.13.0.** Two of its tests fail: they call `Draw` as a function under a `useSyncExternalStore` of their
  own, and so rest on the hooks that it uses. The tests of `effect-tea-persistent` pass as they are.

## Any time

None of these waits for the steps above, nor holds them up, and "proceed with the roadmap" takes none of them. Each is
for Opus, `medium`, but where it says otherwise.

- **The local branches and worktrees that nothing needs any more** (Sonnet 5.6, `medium`). The hunts and the reviews
  left some sixty branches on the owner's machine, and nine worktrees under `.claude/worktrees`, of 3.3 GB. The agent
  lists those that neither this file nor `docs/` names, by the branch or by a commit that is on it alone, with what each
  holds that `main` does not, and the owner says which go.
- **What a real browser has not run of the bridges.** An IME is driven in Chromium alone, through its protocol:
  Playwright drives none in Firefox or WebKit, so a composition there is not run. On the owner's Windows machine,
  Playwright's Firefox does not start ("side-by-side configuration is incorrect"): there `bun run test:browsers` runs
  the other two, and Firefox runs in the CI, and on the owner's Linux machine.
- **The composition checked over parents of any shape** (Opus 5.6, `high`). `src/composition.test.ts` draws one shape of
  a parent, and never calls the `external` of the root. `src/hunt4-compose-shapes.ts` of `2e1a17c`, not typed, draws one
  to four children of the three kinds, at three levels, and plays each history by `start` too. It found nothing on the
  code as it is, and fails under six faults and on each of the two bugs of the order of `tell` that 0.13.0 fixes. It
  would take the place of the model there, typed, or go to `docs/rejected/checks.md`.
- **The recorder checked over histories of any shape** (Opus 5.6, `high`).
  `src/recorder/hunt-machines.test.ts` of `1037876`, not typed, plays random trees of three levels under a recorder,
  with limits and through JSON, against an oracle written apart. It fails under each of the eight faults tried, and on
  the bug of `shrink`. Beside it, `src/recorder/hunt-starts.test.ts` starts one recorder several times at once, and
  `bridges/hunt-recorder.test.ts` of `f99e27e` mounts it under `Host`. Each takes the place of a property of `main`,
  typed, or goes to `docs/rejected/checks.md`.
- **What the search does not draw** (Opus 5.6, `high`). `src/interleaving.test.ts` draws no first step with
  commands, no two commands in one step, no command that answers as it starts, no option that sends, and in 1091
  scenarios that went quiet no step that stops one subscription and starts another. And its property on lost answers
  checks little: of 60 scenarios, 0 to 6 go quiet with a command started, so it passes on 17 seeds of 20 where every
  second answer is dropped. Twelve other tests hold that. `hunt4/histories.ts` of `528806f` draws all but the last,
  against a model written apart. Each form goes into the generator, and is counted in the test of what the scenarios
  reach. Two more are weighed with it: a recorder in the search (`trial/search-recorder.patch` of
  `review-0.13.1-engine`), and the tools against the run over random programs, with states of `stateOf` and schedules
  that preempt (`src/testing/hunt4-plays.test.ts`, `hunt4-drive.test.ts` and `hunt4-state-of.test.ts` of `870d896`).
- **A benchmark that runs in the CI.** Many children, many messages per second, to keep what a message costs the event
  that sends it, and a model made only when it is read, from regressing. `bun run bench`
  (`tools/bench/subscriptions.ts`) measures a parent's subscriptions only, and `tools/bench/writes.ts`, run by hand,
  what a message that an element fills costs as a program stores its value, by its own `update`, through the `update`
  that `make` composes, and through a dispatch with its model read, and `tools/bench/children.ts`, run by hand too, what
  a step of a parent's own costs its children by id, by the form of `flags`; none runs in the CI. A CI machine's times
  vary, so what fails is a count that does not: how often `makeModel` runs, how many keys one message reconciles.
  What one step with many keys costs was measured by hand ([`left-points.md`](docs/records/left-points.md), the last
  item): a start for its cases. What a level above a list adds to a message was measured by hand too
  ([`rejected/api.md`](docs/rejected/api.md), "A declaration of the composition of a large program").
- **A devtools bridge over `onApplied`** (e.g. Redux DevTools), with time travel through `init: { state }`, and a run
  played again by `record` and `replay`.
- **An example of hot module reloading** that keeps the state, which the guide hints at (the view lives in a
  module of its own) without showing. It says what it does with a kept state once a declaration changed, which the
  library leaves unspecified ("Guarantees", "What is left to you"): `stateOf` makes a state of the new program from an
  own state and its children's states, and is a testing tool today.
