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

## Open problems

A lead of the search (`bun run interleavings`) goes here with its seed and path, until a fix leaves a deterministic
test of it. A finding of a review goes here with its `test.failing`, until its fix removes the mark and the item. A
problem whose fix is due before a step of "Next, in order" leaves this list for a step of its own there.

None is open.

## Leads

What a task or a review found that no failing test shows and no user met ("How a decision is taken and kept" in
`AGENTS.md`): a line each, with what would show it, as the test of the types that would hold a lead of the types, or
the case of the inference matrix (`bun run inference --filter <case>`). A form that no page shows is no lead ("What
the library owes, and to whom" in `AGENTS.md`). None is a step of its own: they are weighed together before a release,
and one not taken then goes to `docs/rejected.md`.

None is open.

## Next, in order

### 0.13.0

Points 1 and 2 of [`release`](.agents/skills/release/SKILL.md), "Releasing", are done but for step 185. The premises
were reviewed at 05954e6, and the promises and the examples read at fee7abd, on 25 December 2026. The trial is on the
local branch `trials-2026-12-25`. No application uses what a **Breaking** entry changes, so no agent upgraded one: the
tests of `effect-tea-persistent` pass on the new version as they are, and two of `fridgy` fail, which call `Draw` as a
function under a `useSyncExternalStore` of their own, and so rest on the hooks that it uses. The next readings start
from the commit that closes step 185.

### Step 185: what the readings before 0.13.0 left

(Opus 5.6, `high`) It depends on no step.

1. What the review of fee7abd found, whose report and failing tests are the last commit of the local branch
   `review-0.13-d-fix`. Its first finding, the order of the test files, is fixed by `--isolate`. The others are open:
   - `examples/recipes/customer.tsx` loses a name still where `CustomerPage` itself is left and opened again during a
     save, since the saves are its state, and where `store` ends before the application has read the customers again.
     Keep the saves above what can be left, or say both conditions beside the code and in "Bridges";
   - with a `fork` whose `ManagedRuntime` is not built yet, a `Host` unmounted before its run begins still loses a
     defect in silence: the fiber is interrupted while the layer is built. Fix it, or say the exception in `Fork`, the
     changelog and `docs/invariants/bridges.md`, which state the promise with none;
   - `Host` keeps what an ended program died of until another death, or until it is unmounted;
   - the mutation "the React bridge's Host leaves a program that it unmounted before its run running" interrupts every
     run, so its killer shows nothing of what its name says: rename it, or drop it with the reason;
   - two paragraphs are badly wrapped: the comment above `hosted` in `bridges/react.ts`, and an entry of `CHANGELOG.md`.
2. An agent that wrote none of it reads the commit after fee7abd too: the recipes written again (`star`, `customer`,
   `menu`, `orders`, `restart`, `reservation`), their tests, and the sentences of "Bridges", "Testing" and "Recipes".
3. Three parts of a promise have no test in `bun run test`, each seen by making it false:
   - a step that `tell` makes tells the listeners before `onEvent` hears ("Guarantees", "One message at a time…"). The
     search alone holds it. In `start.test.ts`, "tells it a message that external answers…": a listener that logs, and
     an `onEvent` that reads the model;
   - the run does not wait for the promise of `onEvent` ("Running", "Options"). In `start.test.ts`, "gives an async
     function, whose promise is its own…": a promise that never settles, then a dispatch and a `tell`, applied at once;
   - `onIgnored` is called before the next message ("Running"). A listener sends a rejected message, then an accepted
     one, and one log of the two options shows the rejected one first.
4. `EventOf` reads `external` as well as `update`, which no test holds and no form of the guide needs: cut it, or test
   it.
5. Sentences that leave out what `start` does since it takes `onEvent` and gives `tell`:
   - "Guarantees": the ways in which a message is applied (what is told), the defects outside the program's functions
     (an option that throws), "It gives the parent no child's state" (true of a parent made with `program`, not of
     whoever starts one), what the search draws, and "Only code that calls `app.subscribe` itself… can loop so", which
     an `onApplied` that sends does too;
   - "Running", "What the run still does after a defect": a defect of `external` stops its step too;
   - the glossary: `external` in "Step", and where "Event" and "External message" say that whoever starts a program
     hears and tells, a link to "Running";
   - `on` of `ProgramDefect` (`src/defect.ts`): the message may be one that `external` was given.
6. "Commands", "Commands cannot be cancelled": "What it was still taking then is given up by a service" is worded as
   what the library does, and is what the program must do.
7. README.md, "Examples": "Each is drawn with React", and how to run one, are not true of `recipes`, which has no page.

It is done when each point is closed, with the reason in the commit where nothing changes, and the checks of `AGENTS.md`
pass.

### Step 186: the release of 0.13.0

(Opus 5.6, `high`) It depends on step 185. Points 3 to 5 of "Releasing": `bun run mutations`, whole, which has not run
since fee7abd, `bun run interleavings` (see below), `bun run smoke`, `bun run test:browsers`, `bun run
test:react-native`, the site with no warning, then the date in the changelog, the commit and the tag. It is done when
the tag `v0.13.0` is on `main`, for the owner to push.

One run of the search failed at fee7abd, on a loaded machine, and its seed is lost: "from the first defect on, the run
applies no message". It did not come back in 33 runs of the file, nor in 300,000 scenarios of five seeds. The property
is searched again before the tag, with the whole output kept: a failure is an open problem, with its seed.

### Step 172: what the recorder of a run is, decided from a prototype

(Opus 5.6, `high`) It depends on no step, and changes no code of the package. It comes after the release: it serves
whoever has a crash to send.

The owner asked for it on 24 December 2026. A run that dies tells its `ProgramDefect`, and not how it came there. The
recorder keeps the last messages of a run as data, which an application may send. A developer plays them again on the
program with no renderer and no service, shrinks them to the few that matter, and gets the source of a test. It is an
entry of this package, `./recorder`, since it rests on what the engine promises and adds no dependency. A panel that
shows the states one by one is no part of it.

The local branch `spike/recorder` holds a prototype over the public API alone (`recorder/recorder.ts`), and its commit
says what it measured. The design keeps what it showed:

- **A replay needs the sender of each message**, and `applyAll` has none. Once a bug is mended, a message that was
  applied may be rejected, and the answer of its command then never comes: a replay passes over it. A shrinking with no
  senders ends in a history that no run can have.
- **Whoever starts a program may tell it something**, since step 177: such a message has the origin `Parent`, is
  answered by `external` and not by `update`, and is part of a session. The prototype is of before, and has none. What
  the `tell` of `Host` gives at the start is in the first step, which no option hears.
- **A sender needs no schema of a command or of a key**: the step that decided the command and its place in that step's
  list, or the place of the key in what `subscriptions` gives, are read again by the replay. So a session needs the
  schema of a message, and that of a state only where its first steps were dropped.
- **`onApplied` and `onIgnored` do not hear the message that `update` dies on**, so the prototype wraps `update`, and
  `runCommand` and `listen` for the senders.

What it decides, each with a test tried on the prototype:

- Where the sender comes from. The prototype tells an answer by its identity, which a message that is a string has not:
  `Origin` tells it for each message but the last.
- What a test that the recorder wrote says once its history has become impossible for another reason than the fix. It
  passes today.
- How a session with children by id shrinks where a start taken out gives the others another `instance`, or whether
  that is left as a limit.
- Whether a session that dropped its first steps is refused for a parent, whose state holds the library's own numbers.
- How an application hides what its users typed, and how it learns that the hidden session no longer replays alike.
- Which version of a session's format is read, and what is said of one that is not.
- Which exports go in `./recorder`, which runs in production, and which in `./testing`, with names from the glossary.
- What it says of a defect that no replay meets, that of a command or of a subscription.

It is done when a record of a page, `docs/records/recorder.md`, holds each decision with its reason, step 173 is written
again from it, and what was weighed and refused is in [`docs/rejected.md`](docs/rejected.md).

### Step 173: a run that died is played again, shrunk and made a test

(Opus 5.6, `high`) It depends on step 172, and on the tag `v0.13.0`: the entry is not part of that release.

It builds the entry as the record of step 172 says, by [`change-api`](.agents/skills/change-api/SKILL.md). It is done
when:

- a property plays random runs of a program with commands, and of one with children by id and subscriptions, through
  JSON, and finds the state and the outcomes of each run again;
- a recorded program runs under `start`, the `Host` of the bridge to React, `drive` and `rehearse` as the program does;
- a test of an example records a run that dies, and its shrunk session dies on the program with the bug alone;
- the guide teaches it, with what a session holds of a user's data, and `CHANGELOG.md` has its entry;
- the checks of `AGENTS.md` pass, with those that `change-api` asks of a new entrypoint.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

Nothing waits.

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
- **A devtools bridge over `onApplied`** (e.g. Redux DevTools), with time travel through `init: { state }` and
  replay through `applyAll`.
- **An example of hot module reloading** that keeps the state, which the guide hints at (the view lives in a
  module of its own) without showing. It says what it does with a kept state once a declaration changed, which the
  library leaves unspecified ("Guarantees", "What is left to you"): `stateOf` makes a state of the new program from an
  own state and its children's states, and is a testing tool today.
- **An example of saving each state before its commands start**, which the guide names ("Running", "Work that must
  wait goes to the effects of the program") without showing: `onApplied` offers the state to a queue, a fiber of
  whoever runs the program saves it, and a wrapped `runCommand` waits until the state its step heard is saved.
