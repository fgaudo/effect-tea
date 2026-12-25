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

Each has a step of its own, under "Next, in order", which names its tests: steps 191, 192 and 193.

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

Steps 191 to 195 are what step 190 made of the report of that hunt, which
`git show 7a3f9cf:docs/reports/2026-12-25-premise-review.md` still gives. The first three have a prototype, at
`a321ae2`, the tip of the local branch `step-190-prototypes`. One that wrote none of it reviewed it, on Fable 5.2 at
`high`, and what it found is mended there. It is not typed whole, nor documented, and a step takes from it what holds.
The other commits that the steps cite are on the local branches `claude/hunt4-engine-9f1e23`,
`claude/hunt4-compose-eb8ab9`, `claude/hunt4-testing-a92412`, `claude/hunt4-recorder-393180`,
`claude/hunt4-examples-62a5df` and `claude/hunt4-react-6b45ad`. These seven branches stay until no item of this file
cites them.

- **Step 191. `Host` lets go of a program as its effect ends** (Opus 5.6, `high`; waits for nothing). A user meets two
  things. A tab that `<Activity>` hides as its program dies shows the page of error when it is shown again, in the place
  of a program started anew. And a program that `Host` has ended, whose `fork` is still opening what it needs, goes on
  hearing: the application gets one event twice, as one that asks for a save. The report blames `tell` for the second,
  and a click does it too, more often.
  - The cause of both: between the end of the effect and the microtask that ends the run, or the opening of `fork`,
    `Host` still reads what it has ended.
  - The design (`bridges/react.ts` of the prototype). A render throws what the state of React holds, and nothing else:
    the cleanup of the effect takes the death out of it, and the setup gives back that of a run that goes on, which the
    run keeps for it. `Run.lasts` goes, since `lasting.run === run` says the same. A program that `Host` has ended is
    told nothing and sent nothing, from its view either (`leave`).
  - Not taken, each run: a render that reads whether the effect lasts, which leaves a dead program on the page where
    `<Activity>` hides and shows it in one task; a cleanup that lets go of a dead run, by which a death was never thrown
    under StrictMode, whose extra cleanup and setup end no run; and a check of `tell` alone, which leaves the clicks. A
    `fork` that throws as it is called leaves its program unmarked, and is a user's error.
  - It rests on one thing more of React: a state set as an effect is cleaned up is in the next render of the hidden
    `Host`. The step reads whether react.dev promises it, or lists the premise, whose test is there.
  - Its tests: the three `test.failing` of `bridges/react-scheduler.test.ts` lose their mark. Its other six pass before
    and after, and each of the five lines of the design has one that fails without it, and gets its mutation. The file
    passed in Chromium, Firefox and WebKit, and joins `tools/browser/vitest.config.ts` once it has no `test.failing`,
    which Vitest has not. `bridges/review-react-wide.test.ts` of the prototype plays random histories with no `act`: 12
    of 780 fail on the bridge as it is, and none of 1300 on the prototype. It becomes a property of `main` where some
    seconds of it still find both bugs, or goes to `docs/rejected/checks.md`, and so do the cases of
    `bridges/review-react-cases.test.ts` of `3708dc3`, nine of which are marked as failing and pass on the prototype.
  - The tests of the bridge that say more than they check are mended here, by the rule of step 195: those of `bridges/`
    in the report, and the two of the premise on StrictMode.
  - The documents: `docs/invariants/bridges.md`, "`Host` keeps one run under StrictMode" and "`Host` reports a death
    once", which says "until it interrupts that run"; and the changelog, under "Fixed".
  - This is the change that may break something else: each mark that `Host` once kept lost a death
    (`docs/rejected/bridges.md`, "A death of `Host`'s run told once"). Where a history or a review finds a hole that
    takes one more flag to close, the step stops and says so to the owner.
  - Done when the marks are gone, and `typecheck`, `lint`, `test`, `test:browsers`, `test:react-native`, `mutations` and
    `comments` pass.
- **Step 192. What a parent makes of a child is kept by its instance** (Opus 5.6, `high`; waits for nothing). A list of
  a thousand stopwatches costs four to nine times as much once a page is put above it, and an output is computed again
  at each read though its child has not changed.
  - The cause of both: the library keeps by the instance the model of a child and its keys, and neither its output nor
    what a level above wraps the keys in.
  - The design (`src/compose.ts` of the prototype). One function, `keptByEntry`, keeps the model, the keys and the
    output. A key that is an object keeps what its parent wraps it in, which is used only where its name, its id, by
    `Equal`, and its instance are those asked for: two children that start from one state share the keys of their own
    children. It is kept weakly at both ends, since a key of a first state lives as long as the program, and would keep
    the id of a child that has gone. `src/shared-start.test.ts` holds the ids and the memory, and
    `src/wrapped-keys.test.ts` has a test that fails without each of the three comparisons alone. Both come to `main`
    typed. Two instances that share a first state take the place from each other, which costs what it costs today, for
    the rows that no message has reached yet.
  - Measured (`src/time-keys.ts`), a message of one of 1000 rows, by the levels above the list, from none to three: 141,
    656, 975 and 1407 µs on Bun become 138, 203, 246 and 290; 176, 1526, 2309 and 3796 on Node become 186, 255, 323 and
    400.
  - With it, `gathered.starts === was.starts` goes from `close`: the line before says the same.
  - Its tests: the three `test.failing` at the end of `src/compose.test.ts` lose their mark, and each of the three
    comparisons gets its mutation.
  - The documents: `docs/invariants.md`, "A child's model and its lifted keys are kept by its instance";
    `docs/rejected/api.md`, "A declaration of the composition of a large program", and the item on a benchmark below,
    which say that a tree costs no more than a list; and the changelog, under "Fixed".
  - Done when the marks are gone, and `typecheck`, `lint`, `test`, `test:node`, `interleavings`, `mutations` and
    `comments` pass.
- **Step 193. The recorder: a part with no step too many, and no first step kept** (Opus 5.6, `high`; waits for
  nothing). Two clicks on Refresh and a load that fails leave four steps in a part where two do, and 400 loads at once
  leave 800. And a recorded run keeps its first step for as long as it goes on, where `init` is a step.
  - The cause of the first: an answer whose command went takes an equal one, which may be the one of a later answer. It
    has two ways on, and `shrink` tried one.
  - Its design (`src/recorder/shrink.ts` of the prototype): a try that fails, and in which an answer took a command so,
    is played once more with those answers left with no sender. On 400 loads the updates go from 1.3 million to 5863. Of
    9553 random sessions, 12 have a shorter part, one has 4 steps for 2, since the search is greedy, and none has a step
    that can go, where 7 had. Not taken: to keep the commands of later answers from the others, since the answer then
    takes one that nobody answers, and a program that dies while one load of two is under way keeps four steps where two
    do; and to say less in the doc comment.
  - The cause of the second: `record` takes `init` out of what it keeps, and the same step is there under `madeKey`,
    which it needs to tell a program started elsewhere.
  - Its design (`src/run.ts`, `src/recording.ts` and `src/recorder/record.ts` of the prototype): `partsOf`, which holds
    both, compares them and tells the recorder (`isOwn`), and `record` keeps neither.
  - Its tests: the `test.failing` of `src/recorder/shrink.test.ts` and that of `src/recorder/memory.test.ts` lose their
    mark. "No step can go alone" of `shrink.test.ts` draws equal commands that wait at once. Four tests that compare all
    that a recorder is told ask for the new field: two of `src/run.test.ts`, "what a recorder is told as a program
    starts", and two of `bridges/react.test.ts`, "a recorder is told of the init that Host was given…".
  - One more test is to be mended: "a recorder lets go of the runs that are over…" of `memory.test.ts` fails each time
    `codec.test.ts` runs before it in one process, as in `bun test --isolate src/recorder`, on `7a3f9cf` too, and the
    whole suite passes. A test of memory of the prototype does the same in the company of other files. Either something
    is held, or such a test needs a process of its own, as `heapTest` gives.
  - The documents: `docs/invariants.md`, "A recorder hears what the program was given" and "A run that goes on keeps
    nothing of the steps it has done". No changelog entry: `./recorder` is not published yet.
  - Done when the marks are gone, and `typecheck`, `lint`, `test`, `test:node`, `mutations` and `comments` pass.
- **Step 194. The promises that no test holds** (Opus 5.6, `high`; after 192 and 193, which change the same files). The
  code is right in each of them, and nothing would say so if it stopped: the report has them under "What the code keeps
  and no test holds". Each was taken out in a copy, and the test of a reviewer that failed is the one to bring, typed
  and in the file of its module.
  - **T1**, the subscriptions that a step stops have released before those of the step start: `hunt4/cases.test.ts` of
    `528806f`, "no subscription and no command of a state…". Its mutation forks the stops at once, starts the new keys,
    and awaits the stops after: the one there now begins its fork a moment late, and hides the fault.
  - **T2**, a recorder is told of every defect: two defects of one command, from the same file, and the defects of
    `drive` and of `rehearse` in `src/testing/contract.test.ts`, "a recorder hears the same of the run…".
  - **T3**, from `src/compose-gaps.test.ts` of `793c876` and `src/testing/hunt4-gaps.test.ts` of `32eef5c`: all of them
    are kept. The first three of the report have no mutation, and get one. That `stateOf` keeps the flags, or the key,
    that a child started from has no test to bring, and gets one in `src/compose.test.ts`. And one is no test: that the
    scenario of `drive` does not begin once the first state has died decides only under a schedule that preempts. So the
    check goes, if the run is seen to end first by its construction, or `docs/invariants.md` says why it has no
    mutation.
  - **The premises** (`test/premises.test.ts`): a `Queue` that still holds a value, for what was taken before it, since
    the test of now empties the queue, and passes with a `MutableList.take` that clears nothing; a `FiberMap` beside the
    `FiberSet`; and a stream made once under `Channel.unwrap`. `docs/premises.md` then says what each fails with.
  - Done when each test has been seen to fail without what it checks, and `typecheck`, `lint`, `test`, `test:node`,
    `mutations` and `comments` pass.
- **Step 195. The tests that say more than they check** (Opus 5.6, `medium`; after 191 and 194). The report lists them
  under that title, with the file and the line. One rule for all: where another test holds what the name says, the name
  comes to say what the test checks, or the test goes; where none does, the test is made to reach it. The report names
  the other test for some of them, and the step looks for that of the rest. The second is due at least for these:
  - `src/run.test.ts:1837`, `src/testing/contract.test.ts:1963` (six rows) and `src/start.test.ts:84`, `:91` and `:284`:
    `hunt4/cases.test.ts` of `528806f` has each played to where it would fail.
  - `examples/form/session.test.ts`, a hidden session that dies of another defect (`trials/same.test.ts` of `d4d79c9`);
    `examples/timer`, whose folder, which a user copies, must hold the end at no second left to show; and
    `examples/school`, the score of a save that failed, which a random order meets three times of four.
  - `src/compose.test.ts:2676`, which any error passes.
  - `examples/school/school.ts`, the guard of `graded` against a second save, which nothing reaches: it goes, or a test
    reaches it.
  - Done when each line of the list is mended or gone, and `typecheck`, `lint`, `test` and `comments` pass.

The entry `./recorder` ([`src/recorder/`](src/recorder)) is done, and is no part of 0.13.0: the changelog has it under
0.13.1, which comes out once the owner asks for it. Of `release`, it still needs steps 191 to 195, the leads weighed,
where one has come since, the trial by an agent that never saw the library (`guide-reader`), and the points from the
third on.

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
- **The recorder checked over histories of any shape** (Opus 5.6, `high`; after 193).
  `src/recorder/hunt-machines.test.ts` of `1037876`, not typed, plays random trees of three levels under a recorder,
  with limits and through JSON, against an oracle written apart. It fails under each of the eight faults tried, and on
  the bug of `shrink`. Beside it, `src/recorder/hunt-starts.test.ts` starts one recorder several times at once, and
  `bridges/hunt-recorder.test.ts` of `f99e27e` mounts it under `Host`. Each takes the place of a property of `main`,
  typed, or goes to `docs/rejected/checks.md`.
- **What the search does not draw** (Opus 5.6, `high`; after 194). `src/interleaving.test.ts` draws no first step with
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
