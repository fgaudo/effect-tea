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

Step 144 comes of a report of the owner's, as the user of an application, of 4 and 5 December 2026. The readings over
steps 140 to 142 are done, in the commit "The readings of the promises and the premises over steps 140 to 142": the
next readings start from it, step 143 included, and are due before the release that follows 0.12.0 where it breaks a
promise. 0.12.0 is prepared and tagged ("For the owner").

### 144. Weigh a bug that a program can go on from

Fable 5.2, `high`. Depends on nothing. It decides, and writes no code of `src/`: a form taken becomes step 145.

**The owner asked that this be weighed with care.** The API has reached a stable base, and a concept added to it is a
risk: a wrong one costs every user at every branch of an `update`, and a break to take it back. So "not taken" is a
full result of this step, and the form is taken only where the step can say why no cheaper end holds.

**The criterion of the weighing**, reached with the owner on 5 December 2026: the library owns a concept only where
something of the library reads it. What it does not read is the application's, and the library gives it a mechanism
at most.

- `reject` passes. The composition makes a rejection itself, for a child or an instance that is gone, and passes a
  child's on (`compose.ts`); `dispatchViolations`, and the tools that fail on a rejection, read it; and `onIgnored`
  hears it apart from `onApplied`. For the run alone it is a step that keeps the state.
- A throw that ends the run passes: the engine calls `update`, so it must say what a throw does. The function `defect`
  is an expression for that throw, and nothing of the library reads an `InvariantDefect`.
- Whether a message may arrive is a judgment of the program's logic, and how grave a bug is a policy of the
  application. Neither is read by the library. The form below asks it for the second, and the counterexample of
  question 2 is what that comes to. The third place of question 3 asks it for one mechanism, a report that a step
  carries, and leaves the state to its author.

The report. An application has a child that is a short choreography: three phases that timers end, told by its page
when to start, and whose event the page waits for. Its `update` throws `defect` on a timer's message outside its
phase, and its `external` on a start while it is there. Both say a bug, and must: a `reject` would pass the tests, and
tell a reader that the message may arrive. But a bug in an animation then ends the run of the whole application. A run
of its own cannot hold the piece, since its page tells it, draws its model and waits for its event. That is the
"Reopen if" of `docs/rejected.md`, "A child whose defect its parent hears".

What the engine gives. A step is all or nothing: `applyOne` in `engine.ts` writes the state and its keys last, and a
parent's children are in the composed state. So a step that a defect stops can be left untaken while the run goes on,
with the state as it was and none of its commands started. Today the run dies by choice, not by need.

The form that the weighing reached, to be judged and not yet decided: a third answer of the functions of a step,
beside `reject` and `defect`, which throws as `defect` does and says "a bug, and the program can go on from this
state".

- The step is not taken, and the run goes on.
- The run gives the bug to an option of `run`, which reports it. With no such option the run dies, as of a `defect`,
  so that nothing fails in silence.
- The testing tools fail on it as on a `defect`: they take no option of `run`.

What was weighed on the way, and why it was left:

- **`reject`, with an `onIgnored` that reports by `origin`.** It hides the bug from the tests and from the reader.
- **An option of `run` alone, which decides for each defect that stopped a step, with the program unchanged.** The
  application cannot tell the defects apart but by reading `on`, or the text of a reason. And one rule for all is
  unsafe, since going on is worse than dying in three cases: the message lost was a fact, as the answer of a command,
  so the state waits for ever, or the user repeats what was done; the bug shows that the state was wrong already, and
  later steps write from it; and the message lost was to stop something. Whoever writes the assertion knows which.
- **A child whose defects its parent's declaration contains.** The one form that holds a throw nobody foresaw, since
  it drops the whole instance. It costs a declaration, a handler, and the fall of an instance with its fibers inside
  a step. It stays rejected, unless question 3 finds that the mark belongs to the piece.
- **A `try` around a user's own `update`.** Pure code cannot report: the piece would need a command for it.
- **A defect given to `update` as a message of the root.** An application of the owner's had it before the library
  was a package, and dropped it on 15 October 2026: its engine caught the defect of a command or of a subscription,
  and the root's `update` logged it and kept the state. One handler for every defect knows neither the piece nor a
  state to go to, so it can only stay where it is, as the option of `run` above. A throw that nobody foresaw went on
  too, and no test failed. The third place of question 3 is of the same family, and differs by each of these: the
  branch that finds the bug writes the state, a throw still ends the run, and the testing tools fail.

What the step answers, in this order. A "no" to the first or to the second ends it.

1. **Is a third answer worth a concept?** Against it: the assertions of the report fire only on a bug of the page or
   of the library, so the crash is a guess, and the concept is for ever (value 3). For it: where an assertion costs a
   crash, a user writes `reject` and hides the bug (value 1). Adding nothing is an end of the step.
2. **Is there a rule that a user applies at a branch, with no judgment of how much the piece matters?** "The state of
   this piece feeds nothing that outlives it" is the candidate. A concept with no such rule is the wrong one. The
   rule is tried on a reader: an agent with the draft of the page alone chooses among the three answers for the
   branches of two or three programs (`guide-reader`), and its choices are read against the rule.
   - A counterexample of the owner's, of 5 December 2026, which the candidate rule does not pass. A step left untaken
     in a piece that its page waits for, or whose view covers the screen meanwhile, leaves the screen locked, where a
     crash would not. So whether a program can go on rests on who waits for the piece and on what its view draws, and
     the line sees neither: one file would take one answer in one application, and the other in another. `reject` and
     `defect` are told apart by a cause, which the program knows alone. This answer would be told from `defect` by
     what follows, which it does not.
3. **Does the mark belong to the line, or to the piece?** A defect thrown in a child's `external` may show that its
   parent's state is wrong, not the child's.
   - The counterexample points to whoever holds the piece, who knows what follows. There a step left untaken is not
     enough either, since the state left as it was is what locks the screen: the piece starts again, and its parent
     is told and stops waiting. That is the contained child of `docs/rejected.md`.
   - A third place, not weighed yet, which the counterexample leaves standing: the step is taken, to a state that
     its author writes and knows to be right, as the choreography ended with its event, and it carries the bug,
     which the run gives to the option and the testing tools fail on. Its rule is the program's alone: is there a
     state known to be right to go to? Where there is none, it is a `defect`. A program writes such a step today,
     but for the report.
4. **The name.** It says what follows, not what was found: a `defect` is an inconsistency too, so `inconsistency`,
   the placeholder of the report, tells the two apart by nothing. The option's name comes with it (`change-api`).
5. **The rest of the form**: what the answer is where no step is under way (`init`, `makeModel`), which has no state
   to go back to; what the option hears, and whether it only watches, as `onIgnored` does; a bug that comes again at
   every message; and `onApplied`, which hears a step today before the keys of its state are read, so that it would
   hear a step that `subscriptions` leaves untaken.
6. **What it changes of what is promised**: "The run never recovers from a defect" ("Running"), "Nothing ends in
   silence" ("Guarantees"), and "from a defect on, the run applies no message" (`docs/invariants.md`), each one
   sentence at a time. And whether it is breaking: with no option given, a program of today behaves as it did.

Done when: either `docs/rejected.md` has the entry of the form not taken, with the question it stopped at and what
would reopen it, or this file has step 145, for Opus 5.5 at `high` (`change-api`, `change-engine`), with each answer
above decided, the reader's choices in it, and a "Done when" of its own. A spike of the engine may be run, and is not
kept.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **0.8.0 to 0.11.0 are published with bugs that a later release fixes**, each under "Fixed" in `CHANGELOG.md`.
- **0.12.0** is tagged `v0.12.0`, on the commit `release 0.12.0` of 2 December 2026, and waits for the owner to push
  the commit and the tag, and to publish the package. Its section has breaking entries, and no check of an upgrade
  was run for it: the projects of the earlier readers' checks are on the owner's Windows machine, and no application
  was given. One may be run before publishing (`guide-reader`, "A check of an upgrade").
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
