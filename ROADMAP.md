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

- **Step 128. A testing tool ends as the run ends: `rehearse` hangs where a release waits for what only the end
  stops.** Fable 5.2, `high`: the design has constraints that pull apart, one form of it was tried and dropped, and
  the one below is reasoned and not spiked. Depends on nothing.
  - The bug, found by the hunt of 28 November 2026: a step takes a key away while a command is under way, and the
    subscription's release waits for the command's. The run's end stops its fiber of effects in the middle of that job,
    then every fiber at once, and ends ("Running", "How the run ends"). `rehearse` hangs: a call waits for the job
    whole once its message is applied (`applying` in `src/testing/stage.ts`), and a scenario that returns waits for the
    jobs offered before its end (`finish` in `Stage.play`), so the end that would stop the command never comes. With a
    defect of the program it hangs too, where its doc comment says the rehearsal fails with the defect. Two
    `test.failing` of `src/testing/contract.test.ts`, "a key taken away while its release waits for the release of a
    command under way", hold it.
  - The cause, reasoned on 1 December 2026 from `engine.ts`, `run.ts`, `testing/stage.ts`, `testing/rehearse.ts` and the
    contracts, with nothing run: the machine had no runtime that day, so the step spikes the form before it writes it.
    A tool decides when a command runs and when a message is heard (`docs/invariants.md`, "The testing tools behave
    like the engine"). The stage decides one thing more, which the run decides otherwise: when the engine ends. The run
    ends at a death, at once, and when whoever runs it interrupts it (`startWith` in `run.ts`: the effects, then `died`,
    in one scope). The stage writes an end of its own (`play`: a scope, `finish`, `engine.stop`, `undelivered`, the
    close), reaches it only once its scenario has ended, does every job until then, after a death too, and finishes
    the jobs before it stops. Each hang is a job that only the end would cut, awaited before that end. The same holds
    where the release waits for a subscription that a `hearNext` runs and whose key stays, with no command under way:
    no test holds that one yet.
  - The form, in four parts.
    1. One function runs an engine and ends it: the effects started, `began` called, a death awaited, then the end (the
       mark, the fiber of effects stopped, every other fiber at once, their releases awaited), and the same end where
       it is interrupted. It is the line of `startWith`, moved to where `start`, `drive`, `rehearse` and `simulate` all
       go through it. The end tells a tool once more (`Told`), once the fiber of effects is stopped and before the
       other fibers are: the jobs not done will not be. A call that waits for one may hold what a release waits for.
    2. `Stage.play` keeps no scope, no `finish`, no stop and no close. It forks that run as `drive` forks `run`, begins
       the scenario once the effects have started or the run has ended, marks the end with its read of the ledger when
       the scenario ends, interrupts the fork and waits for it. A scenario goes on after a death, as today, and its
       calls fail with the defect.
    3. A call whose message is applied waits for its job, or for the end that cuts it: told by (1), it fails with the
       defects where the engine died, and is interrupted otherwise. This takes the place of "for the job whole, though
       another fiber dies".
    4. A scenario that returns stops the engine at once, as whoever runs a program stops its run. What `finish` held is
       kept without the wait: a command of a message sent before the end fails the rehearsal though no job reached it.
       The commands of a step are known in its thunk (`Arrived`), the first step's as the engine is made.
  - What a test can notice, each with its entry of the changelog. A rehearsal ends where it hung. Once the scenario
    returns, what a message sent from a fiber it did not join had still to do is not done: what it stopped is released
    at the end, with the rest, and its commands fail the rehearsal as before. So the sentence of `rehearse`'s doc
    comment "Once the scenario returns, the rehearsal finishes what the messages sent before still had to do" goes. And
    after a defect the engine is stopped, so `pending` gains nothing more: the commands of the step that the death cut
    may never be pending, as the run may never start them.
  - The contracts that change, and why this is not the form dropped. "rehearse applies the message whose release dies
    whole, as the run does, its commands owed", and its twin of a model that dies, keep the state and the failure and
    lose `pending`. Their twins of the run assert `onApplied` alone, and say that the step goes on "until the end of
    the run stops its fiber of effects": the commands owed were the tool's, never the run's. `e4331a4` dropped "raced
    throughout", where a call returned at a death and the engine went on, so that `pending` changed after the call.
    Here the engine has stopped once a call fails: nothing changes after it. Every other row of `contract.test.ts`
    stays, and a row that fails for another reason stops the step, with a report.
  - Weighed, and not taken: each goes to `docs/rejected.md` with the step. The scenario interrupted at a death, as
    `drive`'s is: what the test's own code did between the death and its interruption would be the scheduler's. A
    check of the register before each start of a job (`perform`), so that `pending` after a death is one thing: a
    check of the engine for what the guide leaves unspecified, taken only if the spike shows a test that the
    scheduler decides. And `finish` skipped only where a command is under way: it leaves the hang on a subscription's
    release.
  - Done when the two tests lose their mark; a row for the release that waits for a subscription's, seen to hang
    before the fix, passes; `change-engine`'s checks pass (`mutations` included, those of `finish` gone and one for
    each check the fix adds), and the search; `docs/invariants.md` says how a tool ends and how a call waits, the
    entry "`rehearse`, owning what the test starts, in other forms" of `docs/rejected.md` says what reopened it, and
    the doc comments of `rehearse` and of `Rehearsal` say what holds; and the reader of the step ("How the steps run")
    finds nothing. The fix names its cell of the table of the actors, the scenario of a testing tool during the end,
    and adds the generator that would have found it (`docs/premises.md`, the rule of fixes): a program whose release
    waits for the release of another fiber, a key taken away while that fiber runs, and a scenario that returns, or a
    model that dies, meanwhile.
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
- **Step 130. The options of `childById` are read in any order: `listening` lists the ids that listen.** Opus 5.5,
  `high`: the types of an export, probed under three compilers before they are written. Depends on nothing.
  - The fact: the owner's report of 1 December 2026, as a user of the library. A `listening` that takes the id, written
    before `ids`, does not compile, and the same options in the other order do, where the order of an object's keys
    means nothing. TypeScript types the functions of an object in the order written, and fixes a type parameter at the
    first function that takes it as a parameter. So an option whose parameter is typed by what another option returns
    is read in order, and the default of `Id`, `Refused<"listening is written after ids or flags, …">`, names the rule
    without removing it. Reasoned from `src/compose.ts`, with no compiler run that day.
  - The form: no option takes an id. `listening: (state) => Iterable<Id>` lists the ids of the children that listen,
    among those that are there, as `ids` lists those that are there: `there` is to `ids` what the `listening` of
    `child` is to this one. `Id` comes from `ids` or `flags` alone (`NoInfer` in `listening`), and has no default. An
    id listed that is not there, or listed twice, listens no more than a child that is there, once: no defect. Without
    `listening`, every child listens, as today.
  - Probed first, with TypeScript 5.9, 6.0 and 7.0, as a signature with no body: both orders of the keys compile and
    give one type, in the call of `withChildren` and apart from it; literal ids are kept as today. Then whether the
    two forms are a conditional type over `P` alone, `ids` for a program without flags and `flags` for one with them:
    `docs/rejected.md` found that the `Id` of `ids` did not reach `listening` under it ("A child alone, …, and
    children by id by overloads or by a conditional type"), which no longer needs it. Where it holds, `ByIdForm` and
    the two optional lists go, with their two `Refused`.
  - If the probe fails, `listening` is that of `child`, `(state) => boolean`, for all the children of the declaration,
    as `tell` gives one value for all: it loses a row that listens alone, which no example writes. The form not taken
    goes to `docs/rejected.md`, as does `(state, id) => boolean`, with what would reopen it.
  - What one state costs is measured against today's, at 1,000 and 10,000 children (`bun run bench`): one call and a
    lookup for each id listed, with no set made for a state whose list is the very same.
  - Done when a test of the types has both orders, for `ids` and for `flags`, in place of "a listening that takes the
    id is written after the ids or flags that give it"; the tests of `compose.test.ts` hold a child that listens alone,
    an id listed that is not there and one listed twice; the doc comment of `childById` and "Composition" say the new
    form, under the page's ceiling; the changelog has its `**Breaking**` entry with its `Upgrade:`, in a section
    renamed 0.12.0; and `change-api`'s checks pass (`inference`, `api`, `smoke` under the three compilers,
    `comments`), with `change-engine`'s for `compose.ts`.
- **Step 131. A type of options holds what can be given, and nothing else: `Refused` goes.** Opus 5.5, `high`: the
  types of every function that declares or makes a program. Depends on step 130, and on the owner's sentence ("For
  the owner"): until it is changed, "proceed with the roadmap" passes over this step.
  - The fact: the owner's report of 1 December 2026, as a user. `child` lists `there`, an option of `childWhen`, and
    `flags` for a program that has none: an editor offers each, and each is an error once written. The members are
    typed by the rule that refuses them (`Refused` in `src/compose.ts`, 17 sites today, and `FlagsOption` in
    `src/program.ts`), by the sentence of value 2 that a refusal by the types says what to write instead. Step 114
    chose them (`docs/rejected.md`, "A child alone, always there or not, declared by one function, …").
  - The form: a piece or an option that a program does not take is absent from the type. The compiler refuses it by
    its own error, a property that does not exist, as it refuses by its own error a piece that is missing: named,
    a piece is required, and not named, it is not there. What to write instead is in the doc comment of the export,
    which says it already for most: each is read, and completed where it does not. `start` refuses so today the
    `flags` of a program without them.
  - Site by site, since the compiler checks a property too many only in an object written in place, and not against
    an empty type. Each refusal has its test of the types, as a user writes it, seen to fail without what refuses it.
    Where the type left is empty, the parameter goes: the options of `rehearse` for a program without flags. A site
    where the absence lets a mistake of a form of the guide compile keeps its member, with the reason in
    `docs/rejected.md`. The tests of options that are no literal (`keyedAlways`, `keyedSometimes`) go: no page shows
    the form.
  - Not touched: the members that a clash of names requires (`NoClash`, `NoKeyClash`) and the member typed `never` of
    a defect. They offer nothing to write, and refuse what would compile without them.
  - Reasoned, with no compiler run: what the errors read like once the members are gone is seen in the step. The cost
    known beforehand is one: a program that gives `update` and names no `message` is told that `update` does not exist,
    where today it is told to name its messages.
  - Done when no type of the API has a member that no program gives, but those kept with a reason; `AGENTS.md`, the
    doc comments and `skills/effect-tea/SKILL.md` say where a refusal says what to write; the changelog has its entry;
    `docs/rejected.md` has the members typed by their rule, with what would reopen them; and `change-api`'s checks
    pass, the smoke test's count explained where it moved.

The readings for 0.11.0 are done over all that came after commit `5f13b2b`: the review of the premises in step
121, commit `9534de9`, and the reading of the promises in the commit "The promises read again for 0.11.0"
(`git log --grep "The promises read again for 0.11.0"`). The next readings start from those two commits, and are due
before the release that follows 0.11.0, which steps 128, 130 and 131 come before: 0.12.0, since step 130 breaks.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **0.10.0** is published. It holds the first bug of the hunt of 27 November 2026, as 0.8.0 and 0.9.0 do: a `run`
  interrupted as it begins may leave a program that applies messages and reports none of their defects. It holds the
  bug that the review of step 121 found too: a run stopped from a listener may end inside the step, and lose the
  defect of a later listener.
- **0.11.0** is published. It holds the bug of the hunt of 28 November 2026 in the bridge to snabbdom, which the next
  release fixes: the element of a `thunk` that skipped its view, then drew it again, ran the handlers of an older draw.
- **What a refusal by the types says** ("Deciding" in `AGENTS.md`, value 2). "A refusal by the types or by a defect
  says what to write instead" is what gave the API its members typed by a rule. Step 131 waits for the sentence to
  change, as to: "A refusal by a defect says what to write instead. One by the types is the compiler's own, of a type
  that holds only what can be given, and the doc comment of the export says what to write." For a user: an editor no
  longer offers an option that cannot be given, and the error of one written all the same no longer names the rule.
  It can be undone, at the cost of step 131 again.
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
