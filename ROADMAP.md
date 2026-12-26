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

None is open.

## Next, in order

0.13.1 was published on 26 December 2026. 0.14.0 is under way, with five breaking changes so far: a child's flags are no
longer its identity, `childWhen` takes them in `flags`, a child reads an `input` in the place of a declared `tell`, as a
program under `Host` does, the model is the view model, and `DefectSite` has one more site, `'onDied'`. No other
breaking change is planned. The owner asked for the release on 26 December 2026, with all that it entails, so the audits
were run: a review of the premises, a reading of the promises, a trial and a check of an upgrade. Of `release`, what is
left is steps 210 to 213, which the report of the audits leaves for 0.14.0, the leads weighed, and the points from the
third on.

The report of the audits was analysed in step 209, on 26 December 2026. It is `docs/reports/2026-12-26-before-0.14.0.md`
as of `7d43ff1`. The steps below name its findings as it does (C1, F2, …), and say what was decided of each: they decide
nothing again. The failing tests are on the local branches `review-0.14-engine`, `-composition`, `-testing`,
`-recorder`, `-react` and `-examples`, and the fixes tried are on `spike/audit-0.14`, never to be merged: they have no
comment and no mutation of their own. What was refused is on `spike/audit-0.14-refused`, with what measured it. A review
by Fable 5.2 changed the answers to C1, C2, T1 and U1.

- **Step 210. The engine, the composition and the recorder: C1, C5, S2, T1, L1, F9 and F10.** Opus 5.6, `high`, by
  `change-engine`, and `change-api` for T1. No API is added. All of it but L1 is on `spike/audit-0.14`, where the whole
  suite passes but for the tests of C2, C3, C4, H1 and S1, which become sentences in 212.
  - **C1. `settleBelow` leaves out a child that the step started** (`entry.instance > starts`), which began under the
    new value and never had that of before. The value of before stays: without it a step walks the whole tree
    ([`composition.md`](docs/rejected/composition.md), "Children settled with no value of before").
  - **C5. `onDied` is told in the thunk that reads the register** (`run.ts`), so that no defect comes between the two.
  - **S2. `keyed` keeps the children in the order of the map that it is given.**
  - **T1. Where the library takes an `update`, or `subscriptions`, their shape is written out**, in `make`, `applyAll`
    and `dispatchViolations`. TypeScript compares two uses of the alias `Update` by the variance of its parameters, and
    so takes an `update` that reads a value where nobody gives it one, in a `make` that names no `input` too. A comment
    there says it. `in out Input` on the alias closes it too, but refuses an `update` typed apart that reads nothing, in
    a program whose view model alone reads. `src/update-shape.spike.ts` of the branch has the cases for the test of the
    types.
  - **L1. `input` is asked once for each own state**, for all the children of the declaration that a step starts,
    settles or tells, and once for each declaration by `keyed`. A handler of `onEvent` changes the own state in the
    middle of a call, so what was asked goes with it, and it is asked only where a child is there. Its test counts the
    calls.
  - **The histories of `src/composition.test.ts` get what `src/review-histories.test.ts` (`a39b5ea`) has and they
    lack**: a fourth level, and an `input` and a `key` that throw where no child is there. C1 is found only so.
  - `docs/invariants.md` follows, with each sentence of F10. What is kept of a child holds the value that it was last
    made under, one at most for each of the three, for as long as the child's state stays. F9: the stop of the fiber of
    effects gets its mutation.

  Done when the tests of C1, C5 and S2 pass on Bun and on Node, each check has its mutation, and the checks of
  `change-engine` pass, with `bun run inference` and the smoke test for T1.
- **Step 211. A program that must act as its `input` changes, and one started again after a crash: U1, V1, V3, X1, X2,
  L2 and E1 to E6.** Opus 5.6, `high`, by `add-example`. After 210. Two forms of the guide, and no API.
  - **U1 and V1. The form that a program under `Host` has.** Its state keeps the value that it last acted on. While the
    `input` is another, its view model holds a message, where `update` takes it, and a component of its view sends that
    message in a layout effect: `update` then changes the state, runs commands and raises events, in the commit that
    gives the value, before the browser paints. `bridges/review-react-order.test.ts` (`2e28e16`) shows when each way is
    heard. An example of `examples/recipes`, with its tests, keeps to what the review found (`bridges/zz-form.test.ts`
    of `spike/audit-0.14-refused`):
    - the component that sends is outside each `<Suspense>` of the view, or a view that suspends sends nothing;
    - the message carries the value, so that a second value in the same commit is another message;
    - `update` rejects it once it has acted, since StrictMode sends it twice, and one test runs under StrictMode;
    - `init` is given no `input`: the example says what the program does about the first value, and that it does it
      again each time `<Activity>` shows it;
    - a page that gives another value at each event never ends, and React stops it.

    "A child that must act on a change" says which way serves whom: the parent's step where the parent is a program,
    this one under `Host`, and a subscription where the view may show the new value first. "Bridges", the doc comment of
    `Host` and the changelog's entry on `tell` link it. Why no piece that hears a change:
    [`api.md`](docs/rejected/api.md), "A condition that a declaration, or `Host`, tells a program".
  - **V3.** "Bridges" says that a page which has a moment to tell may also be given a handle by a component of the view,
    which sends a message that the view model holds.
  - **X1. "Running" gets the rule**, and "Recipes" links it where a program is started again and where a part holds a
    seat: the step of `onDied` says what held in the run that died. What the state says of anything that ended with that
    run, as a seat that its layer held, a filter told to a connection, or a pointer held down, is made anew in the step
    before it is started. A user writes no child's state, so where a child says it, the program is told once it has
    started, and tells the child; or the service outlives the runs; or the program starts from its own `init`. One test
    is of a parent, since the three that fail have no children: those, of `examples/recipes` and `test/review.test.ts`,
    come in with the example mended. L3 and L4 are cases of that rule in examples that never start again: nothing else
    is done of them.
  - **L2.** The recipe of the payment says to start again from `init`, which asks whether the order was paid.
  - **X2.** `recorded.tsx` runs one save at a time, and holds only the two bugs that it says. **E1 to E5** are mended as
    the report says, but **E3**, whose reason holds. Of **E6**, `recorded.tsx` says to hide what a user typed.

  Done when the tests of X1 and X2 pass, the new example is drawn in the three browsers, and `comments` passes.
- **Step 212. The sentences: F1 to F8, F11, C2 to C4, H1, H2, S1, U2 to U6, and the report's lists from "Too broad" to
  "Sentences that no reader could sort".** Opus 5.6, `medium`, by `promise-reading` and `release`. After 211. In each
  finding from F1 to F11 the code is right, and the sentence is mended.
  - **F1, with C3.** A child's view model is the very same object while the child keeps the very same state and reads an
    equal value. The doc comment of `ViewModels` alone adds the corner of C3: of two parents that started from one first
    state, and give the child other values, each may have it made anew.
  - **C2 and C4.** "What is done does not pile up" says that a child which reads an `input` may keep the last value that
    it was read under. It is bounded by the children, and each way to let go of it costs more
    ([`composition.md`](docs/rejected/composition.md), "The value that a child read held weakly").
  - **F2.** The effects of the next state wait for the release of a subscription that it stops, and not of a command.
  - **H1 and H2.** `onDied` hears a run that has ended of a defect while `Host`'s effect lasts, which is where `Host`
    throws it. One that ends later is reported alone, though it met its defect before; and whether one that ends in the
    very task in which the effect does is heard is unspecified ([`bridges.md`](docs/rejected/bridges.md), "`onDied` of
    `Host` hearing each death"). The tests of `7bc96ae` come in, turned to say so.
  - **S1.** `shrink` may leave a step that could go where several commands are equal. "Some seconds for a part of two
    thousand" goes: no test may hold it.
  - **A lock** is a case of the state where the program itself locks, and is read from the `input` where its parent
    does: "What an element gives" says both.
  - **The changelog**: rename first, then compile (U2); tests of `external` and of `init.state` take `standalone` (U3);
    the fifth parameter of `Update` (U4); the first view model is made of the first `input` (U5); whether the compiler
    names the `tell` of `Host`, once tried (U6); and the two errors of `stateOf` that went.
  - **The trial.** "Testing" shows `(message) => update(message, input)` (V5). Nothing is done of the rest: V2 is said
    by "Bridges", and V4 is one trial's, which its closure served.
  - The rest is mended as the report words it, by the test of "What belongs here": a sentence that no user would build
    on goes. A sentence that no reader could sort stays where it is true and short.

  Done when each item has its line in the commit, and `typecheck`, `lint`, `test` and `comments` pass.
- **Step 213. The tests: the report's "Gaps", T2, and "Tests whose name says more than they check".** Opus 5.6,
  `medium`. After 212, whose sentences they hold. Each row gets the test of its last column, but these: the time of
  `shrink`, gone in 212; a `tell` in a declaration, a form that no page shows now; and the number of an instance refused
  in the four other pieces, since one type serves the five. The `input` of a declaration dies in `'render'` where the
  child's `listening` is false: that is its row. A test whose name says more than it checks gets the name of what it
  checks, or the assertion. What the search never draws, and other tests hold in one order, stays so. Done when each row
  has a test seen to fail with its promise broken, and `test`, `test:node` and `interleavings` pass.

The three audits read a79ed44: the next one of each kind starts from it, so that it reads what came of it too. The trial
and the check of an upgrade were of the package at a79ed44.

What the hunt of the premises left is under "For the owner", and its report is in
`git show 7a3f9cf:docs/reports/2026-12-25-premise-review.md`. The commits of the hunt that this file and
[`docs/rejected/checks.md`](docs/rejected/checks.md) cite are on the local branches `claude/hunt4-engine-9f1e23`,
`claude/hunt4-testing-a92412` and `claude/hunt4-recorder-393180`. Each branch stays while one of the two cites a commit
of it.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **A bug of Effect that 4.2.2 mends**: `Effect.all` and `Effect.forEach` with `concurrency` start the branches that
  come after one that failed, in a rare order (`trial/hunt4-effect-all.test.ts` of `870d896`). It touches no promise of
  the library, only a scenario of `drive` that has already failed. To close it here would raise the peer range from
  `^4.1.6` to `^4.2.2`, for every user. Proposed: leave it, and take it with the next upgrade made for another reason.
- **`fridgy` on 0.13.0.** Two of its tests fail: they call `Draw` as a function under a `useSyncExternalStore` of their
  own, and so rest on the hooks that it uses. The tests of `effect-tea-persistent` pass as they are.
- **The owner's applications on 0.14.0.** The compiler finds each `child` and `childWhen` with flags that lacks a `key`,
  and each `there` that gave flags, which becomes `flags`. It does not find `childById` with `flags`: there, each row
  that must follow its flags, and each id that is a place in the list, is found by reading. Each `tell` of a declaration
  or of `Host` becomes an `input`, and the compiler finds them all. `makeModel`, `ModelOf` and `model` become
  `makeViewModel`, `ViewModelOf` and `viewModel`: of these, a search alone finds `model` in each `program<{ … }>`, and
  `makeModel` in a program spread anew. A `switch` over a `DefectSite` needs the case `'onDied'`.
- **One more trial before 0.14.0 goes out.** Proposed on 26 December 2026, and not answered yet. An agent that never saw
  the library writes the delivery slot of `trials/upgrade-0.14.0` (`trials-2026-12-26`) anew, from the guide as step 211
  leaves it: it is the part that `input` under `Host` served worst (U1). It comes after step 213. If the program goes
  wrong where the `input` changes, `input` under `Host` is weighed again while no release has it.
- **After 0.14.0, no change of the API and no audit until use shows a problem.** Proposed on 26 December 2026, first for
  the audits alone, and not answered yet. A step's own change is still reviewed. Of the six trials none found a bug of
  the library, and what kills a program in the last audit (C1) came with an API a day old. What would show more is the
  owner's `fridgy` on 0.14.0, used for some weeks.
- **What the library is presented for**: whole applications, with `Host` as a help for a part of a page in React.
  Proposed the same day, and not answered yet. The trials said to adopt it for two whole applications of two, and for
  one part in React of four (`9a4001c`, `8efdc1e`, `10a9266`, `31d5f65`, `90d2036`), where the same behaviour took from
  34 to 76 more lines in a hundred. If the owner agrees, the README and "In short" of the guide's index say so, in a
  step before the release.

## Any time

None of these waits for the steps above, nor holds them up, and "proceed with the roadmap" takes none of them. Each is
for Opus, `medium`, but where it says otherwise.

- **The local branches and worktrees that nothing needs any more** (Sonnet 5.6, `medium`). The hunts and the reviews
  left some ninety branches on the owner's machine, and thirteen worktrees under `.claude/worktrees`, of 3.7 GB. The
  agent lists those that neither this file nor `docs/` names, by the branch or by a commit that is on it alone, with
  what each holds that `main` does not, and the owner says which go.
- **An example of hot module reloading** that keeps the state. It takes no change of the API: `replay` of the edited
  program, on the session that `latest()` gives of the run under way, gives its `state` and the commands with no answer,
  `pending`, and `{ ...edited, init: { state, commands: pending } }` goes on from there. Tried on 26 December 2026, in
  code not typed: a list of rows kept its state and its command under way, though the edit changed `update` and declared
  one more child. Playing the messages again makes the state by the edited program, so neither `stateOf` nor `onDied` is
  needed. The example says what this costs: each command under way starts a second time, and past the `limit` of
  `record` a session begins at a state, on which a program with other declarations dies. `latest()` is said to be for a
  test, in its doc comment and in "Recording a run": the step says there that it is for this too. It is done once a test
  edits the module of a program as it runs, and finds the state and the command under way in the edited one.
