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

The readings over steps 140 to 142 are done, in the commit "The readings of the promises and the premises over steps
140 to 142": the next readings start from it, steps 143 and 144 included, and are due before the first release after
0.12.0 that breaks a promise. Steps 147 and 145 break none, and run in the order they are written in.

Step 147, and step 146 before it (done), come from a user's report of 8 December 2026, of an application on Android
written as "Subscriptions" teaches: "A back button listens while a page says it can go back", a key from a child's
output. Android asks at each press whether the app takes it, and wants the answer as the listener returns. The
application's source answered by whether its subscription ran. The state is ahead of its effects ("Guarantees"), so on
both sides of a change of the key the answer was of an older state:

- **The key is gone, and its subscription is not stopped yet.** The source takes the press, and the run drops its
  message, as promised. The press does nothing, where the user meant to leave the app.
- **The key is there, and its subscription has not started yet.** The source refuses the press, and the platform
  leaves the app, where the user meant to close a page.

The engine does what it promises, and stays as it is: the two changes of it that the report proposed are in
`docs/rejected.md`, "The engine and its guarantees" ("A subscription's source told whether its key is current", "A
hook called in the step as a key comes and goes"). What answers such a source is the `App`, in the plain code that
starts the program: `model()` reads the current state, `dispatch` applies its message before it returns, and a
listener of `subscribe` is told of each new state in the call that made it. All three are promised already
("Running", "Rules", and the doc comment of `App`). What the package ships taught the other form in two places: the
example `react-native`, which step 146 changed, and "Subscriptions", which step 147 changes.

### 147. The guide: a source that asks for an answer is bound to the `App`

Opus 5.5, `medium`. Depends on 146 (done), whose code it shows. [`release`](.agents/skills/release/SKILL.md) for the
entry.

Step 146 left the code to show in `examples/react-native/App.tsx`, region `back`: `pressBack(app)`, the listener that
reads `app.model()` and dispatches the message `back` that the model of `notes` holds while a note is open, and answers
whether the press is taken; then `start(notes)`, the listener added to `BackHandler` once and removed as the run ends,
so that a program that died takes no press, and the run forked. The component is `Root`, so that `App` names only the
library's type. `notes` rejects a press with no note open, as a message of the model may arrive in any state. The
example tells no platform before an event, so the `app.subscribe` part of the advice has no code there to include.

- **"Subscriptions", "Rules"**: the example under "A parent lists its own keys from its own state and its children's
  outputs" is no back button. It becomes a source that only sends, and wants no answer, with the same shape: a key
  listed while a child's output says so.
- **A new piece of "Advice"**, by the test of a sentence in `AGENTS.md`: a user who has read it writes their program
  otherwise. It stands in "Subscriptions", "Advice", where a user decides whether a source is a subscription, unless
  the step finds that "Running", "Advice" serves that user better, and says why in its commit. It says:
  - a source that asks for an answer by the state as it calls, such as Android's back button, is bound to the `App`
    by the code that starts the program, and is no subscription;
  - why: a subscription starts and stops after the state that lists or drops its key, so its answer would be of an
    older state, and here a moment late is a press lost, or the app left;
  - how: the answer is read from `app.model()`, the message is sent with `app.dispatch`, and where the platform must
    be told before the event, a listener of `app.subscribe` tells it at each new state. The code is that of step 146,
    included from `examples/react-native/App.tsx` with a region, as "Running" includes `examples/list/main.ts`;
  - where it does not hold: a source that only sends is a subscription, since nothing reads the moment its
    subscription starts; and a program under `Host` is given no `App`, so such a program is started with `start`.
  - It adds no promise: each of the three is promised by "Running", "Rules", and the advice links there.
- **"Events and external messages", "An example"**, and "Structuring a program" ("Keep in the parent what spans the
  children, such as a menu or the back button"), are read again beside the advice. They say what a press does and
  where it is handled, not what listens to it, and stay unless a sentence now reads false.
- `skills/effect-tea/SKILL.md` indexes the new advice under its page.
- `CHANGELOG.md` has an entry under `Added` for the advice, which names the page and the section (`release`, "The
  changelog entry": a new section of "Advice").
- The ceiling of words of the page (`tools/comments.ts`, "Subscriptions" is at 928 of 950): the step cuts a sentence,
  or raises the ceiling and says why in its commit.

Done when: `bun run comments`, `bun run typecheck` and `bun run lint` pass, and no page of the guide, of the tutorial
or of the skill shows a source that asks for an answer as a key of a subscription.

### 145. Prepare 0.12.1, for the advice of "Rejections and defects" and of the back button

Opus 5.5, `medium`. Depends on 147. [`release`](.agents/skills/release/SKILL.md).

0.12.0 is published, and the package ships the guide at its version. So the advice that step 144 added, "A bug that the
program can go on from is a step that reports it" (commit `136061b`), and what steps 146 and 147 changed, reach a user,
and an agent that reads the documentation from the package, only with a release. Nothing else that a user notices has
changed since `v0.12.0` but the fix of step 146: the step checks that with `git log v0.12.0..`, and gives an entry to
what it finds.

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
