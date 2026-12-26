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

0.13.1 was published on 26 December 2026. 0.14.0 is under way, with one breaking change so far: a child's flags are no
longer its identity. It goes out once steps 199 to 202 and 204 are done, so that users upgrade once. The steps come from
a review of the whole API that the owner asked for on 26 December 2026. Step 199 was cut in two that day, before any
code: its reading alone passed what a step may take.

- **Step 199. A value of its parent that a child reads, tried in the composition** (Opus 5.6, `xhigh`; waits for
  nothing). A parent reads its child's `output`, where a child keeps a copy of what a declared `tell` gives it. A child
  that reads was rejected on 25 November 2026 (`docs/rejected/api.md`,
  [`condition-down.md`](docs/records/condition-down.md)). What the entry does not weigh: `Host` hands conditions down
  too; 0.13.0 fixed two bugs of the order of a declared `tell`; and the school's piece of work now copies its save.
  Against it: `update` would no longer rest on its message and its state alone, which `applyAll`, `stateOf` and the
  recorder do. It is tried on a local branch, `spike/child-input`, and changes no code of `main`. The spike of that day
  (`79a984e`) is not on the owner's Linux machine: this one is written anew.
  - **The form to try**, reasoned on 26 December 2026 from the code, and not run. The child names the type of the value
    in `program`, as `input` for now, the mirror of `output`. Its `update` and `external` take the value after the
    message, and after `children` in a parent; its `makeModel`, `subscriptions` and `output` take it last. A declaration
    gives it, `input: (state) => …`, one value for all of its children, required exactly when the child names one.
  - **Not in the place of the flags**, by the same reasoning: flags are read once, so a child alone that has them must
    have a `key`, where a lock that is read live needs none. As one thing, the types would ask a `key` of every child
    that has a lock, or of none. The trial confirms it on `school`, whose course has both, or finds otherwise.
  - What the trial answers:
    1. Which program must answer a change with a step. In the examples, `list`, the two pages of `school` and the
       recipe of a customer only copy what they are told. The piece of work takes up its save, and may derive it: what
       is typed as an `Option`, which `SaveClicked` empties.
    2. What a condition forgotten does. `tell` is optional, in a declaration and in `Host`: a parent that leaves it out
       compiles, and its child keeps the value that its `init` made up, as `Unlocked`.
    3. A parent whose `there`, `ids`, `flags` or `key` must read its own value, as a role given from above. A change
       then starts children with no step of that parent's, which its `external` makes today. To try: the composed
       program reconciles again, from the top down, where the value is another by `Equal`.
    4. What a change costs, with 1000 and 10,000 rows. The models, keys and outputs kept by instance (`keptByEntry` in
       `src/compose.ts`) must be kept by the value too, so all are made anew where one row alone is concerned, as by a
       save in `school`: with and without the model of before kept where the new one is equal to it.
    5. What goes from `src/compose.ts`: `sync`, `takeTurn`, `waiting`, what `stateOf` tells, and the defect of an event
       raised as the program starts, some hundred lines, with their invariant and their mutations.
    6. The types, with TypeScript 5.9, 6.0 and 7.0. The readers of a program's types (`MessageOf` and its kin) refuse a
       piece of two parameters as they are. To try: `(message: infer M, input: any) => any`.
  - Done when `list` and the two levels of `school` pass their tests in this form on the branch, and step 204 holds what
    was found for each of the six, with the commit.
- **Step 204. The same value for whoever starts a program, and the decision** (Opus 5.6, `xhigh`, its design read by a
  subagent on Fable 5.2, `high`; after 199, on its branch). It says whether a value that a child reads takes the place
  of the declared `tell`, of the flags, or of neither. It comes before the steps that it may change, 200 to 202, since
  breaking changes go out together.
  - A program that reads starts only where it is given a value: `start`, `rehearse`, `drive` and `Host` take the first
    one, as they take flags, and must change it as the run goes. A change is then a step with no message: the keys and
    the model are made anew though the state is the same. The trial says what `onApplied` and the recorder hear of it.
  - Under `Host`, tried on `examples/recipes/customer.tsx`, the first value would no longer be a part of the first step:
    `hearEarly` and most of `begin`, in `bridges/react.ts`, and `toldKey` of `src/recording.ts` are there for that
    alone.
  - `applyAll` and `dispatchViolations` would be given `(message) => update(message, input)`: the trial writes the tests
    of `list` and of the recipe so, and says what they lose.
  - Done when a record holds what was run and the decision, and either the steps that apply it are written here, or the
    entry has its new reasons. No code of `main` changes.
- **Step 200. One form for what the three declarations of a child take** (Opus 5.6, `high`; after 204, which may take
  the flags away). `flags` gives a value in `child` and a list of pairs in `childById`, and `there` gives a boolean, or
  an `Option` of the flags. Each other form is tried with TypeScript 5.9, 6.0 and 7.0 against the precedents of
  `docs/rejected/api.md`, of which one list for every `childById` and one function for a child alone.
  - Done when one form is taken, with its entry in the changelog and the checks of `change-api`, or `api.md` says why
    they differ.
- **Step 201. The word for what a view reads** (Opus 5.6, `high`; after 200). It is the model, which in Elm is the
  state, in a library that is said to be The Elm Architecture. No record weighs the word. The step decides first, by
  value 3 of "Deciding", with the word kept among the choices. A rename is one commit, over some 120 files, whose edits
  go to a subagent on Sonnet 5.6.
  - Done when `makeModel`, `ModelOf`, the `model` of an `App` and of the tools, the glossary and the changelog have the
    new word, with the checks of `change-api`, or `api.md` says why the word stays.
- **Step 202. Messages in the model, a rule only where it pays** (Opus 5.6, `high`; after 201, for its word). "Model"
  asks that every message that a view can send is in the model. It pays where a control comes and goes with the state,
  and costs a field, a line of the view and one of the test's reader for a control that is always there. The step says
  which messages a view may write by itself, and what `dispatchViolations` and `messagesSentBy` then miss.
  - Done when "Model", "View", "Guarantees" and "Testing" say one thing, which an example shows, or
    `docs/rejected/documentation.md` says why it stays a rule.
- **Step 203. A program with children starts again after a crash** (Opus 5.6, `high`; waits for nothing). The recipe serves a
  program without children alone, since no state says which commands are still to answer. Run on 26 December 2026: a
  tree given its last state and those commands, as `init: { state, commands }`, goes on, and a `replay` finds the
  commands already (`pending`). Proposed: a run that dies gives both. The step decides where: in the defect, in the
  handle or to an option. It says what becomes of the command that the run died in, keeps nothing of a command that has
  answered ("What is done does not pile up"), and serves `Host` too. It breaks nothing, so 0.14.0 need not wait for it.
  - Done when an example with children that dies during a save starts again and ends it, in a test that fails without
    the commands, the recipe serves a parent, and the checks of `change-engine` pass.

The last reading of the promises read 3dbcea8. That of the premises, done over all of the code as the owner asked for a
hunt, read ffda7b2. The next one of each kind starts from the commit that the last one read, so that it reads what came
of it too. The last trial, of 26 December 2026, was of the package at 15d4ea6.

What the hunt of the premises left is under "For the owner" and "Any time", and its report is in
`git show 7a3f9cf:docs/reports/2026-12-25-premise-review.md`. The commits that this file cites are on the local branches
`claude/hunt4-engine-9f1e23`, `claude/hunt4-compose-eb8ab9`, `claude/hunt4-testing-a92412` and
`claude/hunt4-recorder-393180`. These four branches stay until no item of this file cites them.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **A bug of Effect that 4.2.2 mends**: `Effect.all` and `Effect.forEach` with `concurrency` start the branches that
  come after one that failed, in a rare order (`trial/hunt4-effect-all.test.ts` of `870d896`). It touches no promise of
  the library, only a scenario of `drive` that has already failed. To close it here would raise the peer range from
  `^4.1.6` to `^4.2.2`, for every user. Proposed: leave it, and take it with the next upgrade made for another reason.
- **`fridgy` on 0.13.0.** Two of its tests fail: they call `Draw` as a function under a `useSyncExternalStore` of their
  own, and so rest on the hooks that it uses. The tests of `effect-tea-persistent` pass as they are.
- **The owner's applications on 0.14.0.** The compiler finds each `child` and `childWhen` with flags that lacks a `key`.
  It does not find `childById` with `flags`: there, each row that must follow its flags, and each id that is a place in
  the list, is found by reading.
- **No more audits until people who do not know the library use it.** Proposed in the review of the API of 26 December
  2026, and not answered yet: the audits are the owner's to decide ("Deciding" in `AGENTS.md`), and `release` asks for
  them before 0.14.0.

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
