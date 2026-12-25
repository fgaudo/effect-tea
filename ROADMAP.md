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

0.13.0 is prepared and tagged ("For the owner"). The next readings of the premises and of the promises start from
a2d6836, the commit that closed step 185.

The three steps below build the entry `./recorder`, which the owner asked for on 24 December 2026: a run that dies tells
its `ProgramDefect`, and not how it came there. [`recorder.md`](docs/records/recorder.md) decided it. None is part of
0.13.0. The local branch `spike/recorder-0.13` holds the prototype, `recorder/`, whose code is written again, not
merged. What the engine tells a recorder is in the code already ([`src/recording.ts`](src/recording.ts)). A panel that
shows the states one by one is no part of it. Each adds to the changelog the exports that it adds.

### Step 187: a run is recorded, written as JSON and played again

(Opus 5.6, `high`) It depends on no step. It builds the entry `./recorder` with `record`, `sessionCodec` and `replay`,
and the types that they take and give, by [`change-api`](.agents/skills/change-api/SKILL.md) and, for what it adds to
`src/compose.ts`, by [`change-engine`](.agents/skills/change-engine/SKILL.md). It reads `src/recording.ts`, `makeParent`
in `src/compose.ts`, and of the prototype `recorder.ts` up to `replay`, `codec.ts` and the tests, but not the engine.

- **A session** says `origin`, as `onApplied` does, where the prototype says `sender`. It has `flags` where the program
  has them, and not an `Option`. It is one of two, `{ flags?, steps, state?: never }` or `{ state, steps }`: with no
  `state?: never`, the second would pass for the first of a program without flags.
- **What the hook gives** differs from the prototype's. A start is told once its first step is made, or has died, with
  that step. What `Host` told is given even where `init` died before it: `init`, called again, since it is pure, tells
  the two apart, by whether it throws, and gives the commands decided before what was told. A start whose `init` is not
  the one of the program recorded begins its session at its state. A message comes with what it came to, and the state
  before: the recorder keeps the state that its session begins at, and the one after its older half, where the next cut
  begins.
- **A replay tells a child's command and key by the names of the children that the parent declares**, and not by a field
  `instance`, as the prototype does: a command of the program's own may have one. A composed program does not say those
  names yet: it takes a hidden member of `src/compose.ts`, as `statesKey` is, that gives each child's program by its
  name, so that a child that is a parent too says its own.
- **The codec** holds the format itself, and refuses, as it writes, a field that its schemas do not name. The prototype
  does both around it (`writeWith` in `recorder/codec.ts`).
- **The doc comments say** that the program recorded is the one that is started, never a child of it; that two starts at
  once, as of two `Host`, take a `record` each; that `session()` is read before the program starts again, and is `None`
  before a start alone; and that a session past `limit` needs the schema of the state to be written.

It is done when:

- a property plays random runs of a program with commands, of one with children by id and subscriptions, and of one
  whose messages are strings that a view and a subscription both send, through JSON, and finds the state and the
  outcomes of each run again, with small limits too, odd ones among them, and with commands under way as the session is
  cut; and so does `Host`, StrictMode and `tell` included;
- the session begins at its state where the program was started from another `init`, and its first step is what `Host`
  told, dead where `external` dies of it, and none where `init` died, each with a mutation;
- each case of `recorder/reviewed.test.ts` that shrinks nothing, and of `recorder/host.test.tsx`, has a test, since the
  properties may not meet it, and the types refuse what `codec-types.ts` and `window-types.ts` refuse;
- a recorded program runs under `start`, `Host`, `drive` and `rehearse` as the program does;
- the checks of `AGENTS.md` pass, with those that the two skills ask, a new entrypoint included.

### Step 188: the session of a run that died is shrunk

(Opus 5.6, `high`) It depends on step 187. It adds `shrink` to `./recorder`, by the same two skills. It tells a child's
command and key as `replay` does. It is done when:

- a property shrinks random runs that die: each part found plays as it is written and dies alike, and neither it nor the
  whole session dies on the program without the bug; and so with small limits, odd ones among them, on a parent through
  JSON, under `Host`, whose `tell` is the first step, and with commands under way as the session is cut. A session cut
  so may die on the program without the bug, where the cause came before its state, and is not asked of it;
- each case of `recorder/reviewed.test.ts` that shrinks, and those of `given-ids.test.ts`, have a test;
- the checks of `AGENTS.md` pass, with those that the two skills ask.

### Step 189: the guide and the examples teach the recorder

(Opus 5.6, `high`) It depends on step 188. It is done when:

- the guide teaches it, "Session" and "replay" in its glossary: what a session holds of a user's data, its state
  included, that a mended program may die too where the cause came before that state, the lines that read, shrink and
  print a session, how an application hides it and learns that it no longer plays alike, the test that pins the
  outcomes, and what to do of a defect that no replay meets;
- "Running" says no more what is no longer so: that a session is recorded with `onApplied` and played with `applyAll`,
  that what `Host` tells as it starts is in no session, that a parent does not start from what JSON gives back, which it
  may by a schema of its whole state on the same declarations, and, in "What is done does not pile up", that the run
  lets go of each message;
- `examples/bounce` records a death past the default limit, and its shrunk session dies on the program with the bug
  alone; the recipe that starts a program again has a session;
- a test of an example records a run that dies, and its shrunk session dies on the program with the bug alone;
- `CHANGELOG.md` has the changes of the guide, and the checks of `AGENTS.md` pass.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **0.13.0** is tagged `v0.13.0`, on the commit `release 0.13.0` of 25 December 2026, and waits for the owner to push
  the commits and the tag, and to publish the package. The tag deploys the site. Two tests of `fridgy` fail on it: they
  call `Draw` as a function under a `useSyncExternalStore` of their own, and so rest on the hooks that it uses. The
  tests of `effect-tea-persistent` pass as they are.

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
