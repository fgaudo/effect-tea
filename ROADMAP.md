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
December 2026, found one bug of `rehearse`, which step 139 was to fix before the release.

The owner then asked, the same day, why changes keep bringing bugs, and for a change that ends the kind. Of the bugs of
behaviour that 0.10.0, 0.11.0 and 0.12.0 fix, some eleven of seventeen are of the testing tools, counted from the
"Fixed" entries of the changelog and not reproduced, and most of those are a wait of a call of a rehearsal that an end,
a death or an interruption must cut. The hangs of steps 128 and 132 and the bug of step 139 are three in a row in one
cell of the table of the actors, the scenario of a testing tool during the end, which no generator of the search draws:
each fix added the rows of its own bug, and the next bug was on an axis not yet listed. Steps 140 to 142 take away what
the bugs were in, in place of a wider net, and come before the release.

### 140. `rehearse` and `simulate` play a program in the fiber of the scenario

Fable 5.2, `high` (`change-engine`, and `change-api` for the doc comment of `Rehearsal`). Depends on nothing.

A call of a rehearsal waits for another fiber twice: for the fiber of effects to reach the commands of its step, and,
in a `run`, for the fiber that the engine parked for its command. Each wait is one that the end, a death and an
interruption must cut, and the bugs were in the cuts. The waits serve nothing since steps 135 and 136: a job of a tool
runs nothing of the program, and `send` returns the commands of its step. And `update` cannot tell a command under way
from one pending, since it hears of a command only as it answers: so every order of arrival is a sequence of calls, and
a rehearsal needs no second fiber to say it.

The form, spiked first:

- The step stays the engine's: its thunk, through `send`, and the handle that `partsOf` makes. Nothing runs the
  engine's effects: no fiber of effects, no job, and no end of the engine.
- The commands of a step are pending as the call that applied its message returns, written from what `send` returns.
- `run` runs its command in the fiber of the call, by `commandFiber` of `shell.ts`: its scope, its site, and its answer
  applied once the scope has closed. `runAll` and `simulate` loop over it.
- A call made after a defect fails with it, by the one check of the register, in its thunk.

The spike checks, each by a test, before anything is deleted: that `contract.test.ts` still finds each tool and the run
alike, the sites of the defects among them; that a command that dies, or interrupts itself, is a defect in `'command'`
where its fiber is the scenario's (`otherwiseDefect` reads the mark against the fiber that runs it, and `rootedIn` takes
what comes once the scope has closed); that a defect of `makeModel` still ends the rehearsal as it ends the run
(`readEach`); that a rehearsal interrupted from outside at each yield leaves no fiber and nothing held (the sweep); and
that an engine nobody runs keeps no job of a step, which would grow with the messages. Where one of them shows a
difference from the run that the form cannot close, the step stops with its report, the form goes to
`docs/rejected.md` with the test that refuted it, and step 139 is done.

What goes, where the spike holds: in `testing/stage.ts`, `Wait` and its set, `halted`, `cutting`, `orDead`, the parked
fiber of a command (`answering`, `answered`) and the cancel of an interrupted `run`; in `testing/ledger.ts`, a command
under way and one cancelled; of `Engine.build`, what only a tool is given (`halted`, `after`, `answering`,
`listening`), each where nothing else uses it; the external span of what a tool runs; their mutations, the tests of
`rehearse.test.ts` that call from a second fiber or under the scheduler of the tests, and the rows of
`contract.test.ts` of a call left waiting; the lead above on `untold`; and step 139, whose two tests fork their call.

The promises, in the doc comment of `Rehearsal`, with a `**Breaking**` entry of the changelog: the fiber of its
scenario plays a rehearsal, and a call from another fiber, forked or detached, or a call interrupted, is unspecified.
So four sentences go (a message sent meanwhile from another fiber, a message whole though its sender is interrupted,
a call forked and joined, a fiber detached), and so does "the test fails when this `run` is interrupted". After a
defect, the call that met it fails with it, and so does each later call: the two sentences that leave a call or
`pending` unspecified go.

The precedents that the step reopens, by a fact each asks for: "One engine under the run and the testing tools, in
other forms" (`docs/rejected.md`), whose engine generic in what performs a job wrote the order of a job again in each
tool, and "A performer that the caller runs" (`docs/records/tools-on-the-engine.md`, "Alternatives"). The facts are
that step 135 left a tool's job nothing to order, and the hangs of steps 128 and 132 and the `test.failing` of step
139. "`simulate` as a fold with no run" is not reopened: a defect keeps the site that the run gives it, through the
engine's thunk and `commandFiber`. The step rewrites those entries, and "How a testing tool ends, in other forms" and
"`rehearse`, owning what the test starts", whose questions it leaves moot.

Done when: no module of `src/testing/` but `drive.ts` forks a fiber or waits on one, held by the lint as the rule on a
`Deferred` is; the doc comments, `docs/invariants.md` ("The testing tools behave like the engine", and the row of the
scenario of a testing tool, whose cells name `drive` alone where a rehearsal has no entry), `docs/premises.md` (what
`answering` rested on) and `docs/rejected.md` say what the code does; the changelog has its entry; step 139 is removed
with its tests, the reason in the commit; and the checks of `change-engine` and of `change-api` pass, every mutation
killed.

### 139. A `run` whose command answers once the end is marked

Opus 5.5, `high` (`change-engine`). Depends on step 140: done only where step 140 stops at its spike. Where step 140 is
done, it removes this step.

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

### 141. Whether a scenario of `drive` may enter a step

Opus 5.5, `high` (`change-engine`, `change-api`). Depends on step 140, or on step 139 where that one is done.

`drive` takes the options of `start`, `onApplied` and `onIgnored`, and through them alone a scenario enters a step: a
`Deferred` that an option completes wakes it there. That entry is the cell "the scenario of a testing tool, in a
callback of a step" (`docs/invariants.md`, "Who may act, and when"), kept by `outside` in `testing/drive.ts` and by
mutations whose killers rest on an open premise, a fiber resumed on the stack of whoever completes its `Deferred`, and
0.11.0 fixed a bug in it. One example uses it, `examples/bounce/bounce.test.ts`, for two things: to wait for a step,
and to record the steps applied.

The step weighs `drive` with `flags` and `patience` alone, and decides. A test that hears each step would start the
program with `start` and race its `run`, as the tests of `list` and `pages` do, and a scenario of `drive` would wait
for a model (`waitFor`). The weighing is the test of `bounce` written both ways. Taken, the cell has no entry,
`outside` and its mutations go, and the changelog has a `**Breaking**` entry. Not taken, where that test shows that a
test of the guide needs a driver and what the options hear together, it is an entry of `docs/rejected.md` with that
test as its reason, and nothing else changes.

Done when: the options go, with the doc comments of `drive` and of `DriveOptions`, "Testing tools" and "Testing" where
they name them, `docs/invariants.md` and `docs/premises.md` (the killers of its first premise), and the checks of
`change-engine` and of `change-api` pass; or the entry of `docs/rejected.md` is written.

### 142. No test holds what the guide leaves unspecified of an interruption or of several releases

Opus 5.5, `high` (`change-engine`). Depends on step 141.

`docs/premises.md` lists two parts of premises as open that hold no promise: that a fiber keeps an interruption of its
own beside those it received, and what `Scope.close` dies of where several of its finalizers died. By its rule a
premise is listed only where a test, a tool or a killer of a mutation rests on it, and the guide leaves both
unspecified: whether a command or a subscription that interrupts itself while the run stops it dies of a defect, and
which defects of several releases of one command or one subscription are in the cause. So tests hold what nothing
promises, at the price of a premise read again at each upgrade of Effect.

The step lists first what rests on each part, by the names that `docs/premises.md` cites and by
`bun run mutations --discover`: known are the two tests of `run.test.ts`, "a command that interrupts itself as whoever
runs the run interrupts it is a defect in the command" and "a subscription that interrupts itself as the run stops it
is a defect in the subscription", and their mutation. A test that holds only what is unspecified goes with its
mutation, and so does code that served it alone; one that holds an invariant stays, and names it. The part of the
premise goes with its test of `test/premises.test.ts` where nothing rests on it any more. The premise of
`Effect.interruptible` holds gates of tests alone: the step lists the gates that step 140 left, and drops the premise
where none is left.

Not part of the step, weighed on 2 December 2026 (`docs/rejected.md`): the order of the defects stays kept, with the
premise of `Effect.onExit`.

Done when: each open premise of `docs/premises.md` names the test, the tool or the killer that rests on it, and none
rests on a test of what the guide leaves unspecified; `docs/invariants.md` agrees; and the checks of `change-engine`
pass, every mutation killed. No changelog entry: nothing promised changes.

### 138. Release 0.12.0

Opus 5.5, `medium` (`release`, from its point 2). Depends on steps 140 to 142, and on step 139 where it is done.

The readings are due again first, over what steps 140 to 142 changed (`premise-review`, `promise-reading`): step 140
changes promises of `rehearse` and rewrites what it and `simulate` run commands by, so the reviewer of the testing
tools reads both whole, and the reading of the promises reads the doc comment of `Rehearsal` whole.

The leads above are weighed then ("How a decision is taken and kept" in `AGENTS.md`): each is taken, as the test
that reaches it, or goes to `docs/rejected.md`. The `CHANGELOG.md` section of 0.12.0 is then read whole against
`release`, "The changelog entry".

Done when: the readings over steps 140 to 142 are done, with what they find fixed or made a step; the leads are
weighed; the checks of `release` point 2 pass; and the commit `release 0.12.0` is tagged `v0.12.0`, unpushed.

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
