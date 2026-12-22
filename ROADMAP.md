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

None but those of steps 148 to 153, each with its `test.failing` (`test.fails` in `bridges/browser.test.ts`, which
Vitest runs).

## Leads

What a task or a review found that no failing test shows and no user met ("How a decision is taken and kept" in
`AGENTS.md`): a line each, with what would show it, as the test of the types that would hold a lead of the types, or
the case of the inference matrix (`bun run inference --filter <case>`). A form that no page shows is no lead ("What
the library owes, and to whom" in `AGENTS.md`). None is a step of its own: they are weighed together before a release,
and one not taken then goes to `docs/rejected.md`.

All are of the hunt of 22 December 2026. Its measures were taken once, on a machine that five sessions shared.

- **Forms of the guide that the search may not draw** (`src/interleaving.test.ts`). The engine's session of the hunt
  names eight (`git log -1 --format=%B claude/hunt-engine-1dce01`, "Suspects ruled out"): commands in `init`, several
  commands in one step, an answer given at once, a key listed twice, a `Stream.callback` fed by plain code, a
  subscription whose message removes its own key, an acquire or a release that takes time, and a stop early or once
  quiet. Its own search of them found nothing, over 3000 histories by 2 schedules on three seeds, and was not kept.
  Each form, read against the generator and added where it is missing, with its line in the test of what the scenarios
  reach, would show what it hides.
- **One step with some 130,000 events or commands kills a tool on Node, and not the run**: `applyAll`, `simulate` and
  `Stage` append with `push(...list)`, which throws a `RangeError`. A program whose one message returns 130,000 events,
  given to `rehearse` on Node, would show it.
- **The end of a run whose commands all die as they are stopped takes more than linear time**: 2607 ms for 8000, where
  316 ms if none dies. By a reading, `record` in `src/core.ts` copies and scans the register at each death. A profile
  would show it.
- **The heap on Bun as keys come and go at once** grew by 2645 kB over 60,000 messages, and by less than 10 kB on Node.
  It may be the jobs that wait. The same history, with the heap read once the queue is empty, would tell.
- **The feed of "Subscriptions" whose filter is a command**: two commands run at once, so a `Feed.filter` that waits may
  leave the older filter in force. The code of the page, run with a first call slower than the second, would show it.
- **"Running" advises to interrupt the run on `pagehide`**: a page that the browser restores from its back/forward cache
  would then be dead. A back to such a page, in a real browser, would show it.
- **`timer` opens an `AudioContext` at each ring**, which a browser may keep silent before a gesture, and limits in
  number. The page left ringing in a real browser would show it.

## Next, in order

The readings over steps 140 to 142 are done, in the commit "The readings of the promises and the premises over steps
140 to 142": the next readings start from it, steps 143 to 156 included, and are due before the first release after
0.12.1 that breaks a promise. 0.12.1 breaks none, and is published.

Steps 148 to 156 come from the hunt of 22 December 2026, over all of the code. Every bug of steps 148 to 153 is in
0.12.1 too, so each fix has an entry under "Fixed" of 0.12.2 ([`release`](.agents/skills/release/SKILL.md)). A fix
removes the mark of its tests, and follows the rule of fixes of [`docs/premises.md`](docs/premises.md). Steps 155 and
156 come from the reading of why the hunt's bugs had escaped.

### 148. The bridge to snabbdom draws in the middle of an event

Fable 5.2, `high`: what the bridge promises of a draw pulls against what a browser still owes for the event. Depends on
nothing. [`premise-review`](.agents/skills/premise-review/SKILL.md), "What to do with the report".

`notice` (`bridges/snabbdom.ts`) draws in a microtask, and a browser runs the microtasks after each listener that it
calls, so also between two listeners of one event. Two bugs come of it, in Chromium, Firefox and WebKit. React has
neither, with the same views. The tests are in `bridges/browser.test.ts`:

- **A checkbox in a row that hears the click can never be checked** ("a checkbox in a row that a click chooses"). The
  browser toggles the box and calls the row's listener; the draw gives the box the model's `checked` back (`giveBack`);
  the browser then sends `change`, whose handler reads the model's own value. It is so where the row's message is
  rejected too. A radio, a label and the space key in such a row do the same; a `<select>` with `change` in a form
  that hears `input` does so in Chromium and WebKit. These have no test yet.
- **One click opens a panel and closes it** ("a click that opens a panel, which a click on the page closes"). The draw
  gives an ancestor a listener, and the same click then reaches it.

The fix keeps what the doc comment of `drawInto` promises: a new state is drawn before the browser handles the next
event, and what an element shows and `update` rejected is taken back. A promise that must change is changed by
"Deciding". happy-dom shows neither bug, since a click made by a script runs no microtask between two listeners: so
`setChecked` and `choose` of `bridges/bridge.test_suite.ts` hold less than they seem to.

- The table of `docs/invariants.md`, "Who may act, and when", gets the moment that it lacks for the renderer, in the
  middle of an event. That page, the comment of the bridge and "Writing a bridge" say "before the next event" only as
  far as it is true.
- `messagesSentBy` (`bridges/snabbdom-testing.ts`) is read against the fix, since it says what snabbdom would send.

Done when: both tests pass unmarked in the three browsers, with one for a radio, a label, the space key and the
`<select>`, and `bun run typecheck`, `bun run lint`, `bun run test`, `bun run test:browsers` and `bun run comments`
pass.

### 149. `Host` loses a death, and reports one twice

Opus 5.6, `high`. Depends on nothing. Both are in `bridges/react.ts`, with tests in `bridges/react.test.ts`, "a run
that dies", which fail on happy-dom and in the three browsers.

- **A death is lost in silence** ("that dies as Suspense hides Host, and is unmounted before React commits its throw").
  `Host` sets `thrown.current` in the render that throws, and React may hold that render's commit back, for up to 300 ms
  after a fallback has appeared. Unmounted meanwhile, `Host` takes the death for thrown, and no boundary got it. A ref
  written in a render that React may never commit is where to begin.
- **A defect of `makeModel` is thrown and reported too** ("a makeModel that throws before Host, shown again by
  Activity"). The program starts anew, and its first command answers before React renders the new `App`, so `Draw`
  throws a model that `Host` has not read yet; the run then dies of the very same defect, which goes to `reportError`.
  The first model of the new start, read before its run is forked, is where to begin.

The first test waits 60 ms for React's own scheduler, so a slow machine lets the loss go unseen: once unmarked it still
passes there, and never fails for the machine. `failing`, the alias of that file for both runners, goes with the marks.

Done when: both tests pass unmarked, and `bun run typecheck`, `bun run lint`, `bun run test`, `bun run test:browsers`
and `bun run test:react-native` pass.

### 150. A run keeps its first step, and the state read last

Opus 5.6, `high`. Depends on nothing. [`change-engine`](.agents/skills/change-engine/SKILL.md).

"What is done does not pile up" ("Running") says that a run lets go of the state it replaced, of that state's model and
of a command that ended. It keeps two, of a size that does not grow. The tests are in `src/run.test.ts`, "what a run
that goes on keeps", and fail on Bun and on Node:

- **The first state and the commands it started**, for the whole life of the run. `started` and `firstKeys` of
  `assemble` (`src/engine.ts`) are read by `performing`, which is called once, and share its environment with closures
  that live as long as the engine. The first job, built once in a variable that `performing` takes and clears, made the
  test pass in a trial.
- **The state read last and its model**, until the next read, which may never come where a renderer has stopped. `last`
  of `partsOf` (`src/run.ts`) is assigned by `model()` alone. A listener that clears it at a new state made the test
  pass in a trial. `docs/invariants.md`, "A run that goes on keeps nothing of the steps it has done", says that it is
  replaced, which is true only once a model is read again.

The test beside them, "of what a thousand rounds used, a collection leaves a few at most", allows ten to stay, so it saw
neither. It holds what grows, and stays as it is: the two tests above hold the ends of a run, the first state and the
state read last, each by its own object, with none allowed to stay. `docs/invariants.md` says that the tests of memory
were seen to fail under a retention of each holder that it lists, and neither of these was in the list: one is a
constant that closures share, the other a variable that only a read assigns. So the fix reads `assemble`, `partsOf` and
what the bridges keep of an `App` for any other value that only the first step gives, or only a read, and the page
lists what lets go of each.

Done when: both tests pass unmarked on Bun and on Node, `docs/invariants.md` says what lets go of each, and
`bun run typecheck`, `bun run lint`, `bun run test`, `bun run test:node` and `bun run interleavings` pass.

### 151. The example `school`: saves that outlive their page, and a back followed by a link

Opus 5.6, `high`. Depends on nothing. [`add-example`](.agents/skills/add-example/SKILL.md). The tests are the three
marked of `examples/school/school.test.ts`.

- **A course opened again while a grade saves shows the old grade for good.** `Saving` is held in the child, which goes
  with its page, and `GradeSaved` is only counted by `school.ts`.
- **A grade that the page says is saved is undone by an older save of the page left**: one save at a time holds for one
  opening of the page alone. The saves under way kept in the school would answer both. The records of `main.ts` take
  400 ms for each answer, which hides both; `Records` allows any order.
- **A link followed right after a back leaves the page and the address different.** `popstate` offers its address to a
  stream, a click applies and pushes its own before the run takes it, and `AddressPopped` then goes to the address
  popped. `popstate` bound to the `App`, and dispatched in its own call, is where to begin, as `react-native` binds the
  back button. "Subscriptions" says that a source which only sends is a subscription: its advice on what to bind to the
  `App` is read again with the fix, and changed if this source shows it wrong.

Done when: the three tests pass unmarked, and `bun run typecheck`, `bun run lint`, `bun run test` and
`bun run comments` pass.

### 152. The example `volume`: one pointer drags

Opus 5.6, `medium`. Depends on nothing. [`add-example`](.agents/skills/add-example/SKILL.md). The tests are the two
marked of `examples/volume/main.test.ts`.

A second finger, anywhere on the page, moves the slider that the first drags, and ends its drag when it is lifted:
`held` and the listeners of `moves` (`examples/volume/main.ts`) read no `pointerId`. "Subscriptions" sends its reader to
that file for a stream made from callbacks. `pointerdown` reads no `button` either, so by a reading the right button
starts a drag: the step tests it, and fixes it with the rest.

Done when: both tests pass unmarked, with one of the right button, and `bun run typecheck`, `bun run lint` and
`bun run test` pass.

### 153. A chain of events and tells in one step overflows the stack

Opus 5.6, `medium`. Depends on nothing. [`change-engine`](.agents/skills/change-engine/SKILL.md).

A handler that tells the next child, whose event is handled by telling the one after, and so on, nests `ownStep`,
`tellAt` and `childStep` (`src/compose.ts`) at each link. Past some 1300 children on Node, and 5700 on Bun, `update`
throws a `RangeError`, and the run dies of it. The test is "a turn passed from row to row reaches the last one, however
many the rows" (`src/compose.test.ts`).

The step decides whether the library owes it. The proposal is that it does not: no page shows a chain of that length, as
`docs/rejected.md` says of tens of thousands of sends in one call ("A queue of the messages of one call"), the run dies
in plain sight, and a stack of the call's own in place of the recursion is more code (value 5). Then the marked test
goes, and `docs/rejected.md` gets an entry, with its "Reopen if".

Done when: the test passes unmarked, or is gone with its entry, and `bun run typecheck`, `bun run lint` and
`bun run test` pass.

### 154. Tests and sentences that say more than they hold

Opus 5.6, `medium`. Depends on nothing. The code is right in each case. Each test is seen to fail once under the
mutation named here.

- `src/testing/simulate.test.ts`, "runs the commands of the starting step first": it gives no message, so no order is
  checked. With a message given, the command's answer comes first.
- `examples/pages/app.test.ts`, "the Clock shows the format picked, and rejects the format it shows": it reads the
  state, never the model, and passes with the two formats swapped in `formatted` (`clock.ts`).
- `examples/stocktake/stocktake.test.ts`, "a successful submit closes the stock-take, stops the scanner, and counts the
  items that differ": one item differs and one agrees, so it passes with those that agree counted.
- `src/compose.test.ts`, "a tell of a step reads no declaration outside a sync, and once for each own state in one,
  however many handlers list one": its handlers keep the own state, so it checks one own state alone.
- `src/run.test.ts`, "a program a parent could hold starts too: its external and its output are checked, and never
  called": it checks only that they are never called.
- `src/run.test.ts`: a comment says that a release that interrupts itself, with no defect before it, is what the run
  dies of, and no test beside it shows that.
- `README.md`, "Composition is declared, not wired": it says that a parent says where each child lives in its state. The
  library keeps the children ("Composition").
- `src/dispatch.test.ts`, "keeps nothing for the instances nobody holds" and "keeps nothing for the ids nobody holds":
  each allows ten entries to stay, as the test of step 150 did, so an entry kept for good is not seen. Here the code is
  not known to be right. Each gets a test of the first entry made and of the last, by its own object, with none allowed
  to stay: one that fails is a finding, an open problem with its `test.failing`, and no part of this step.

Done when: each test holds its name, or has a name that says what it holds, and `bun run typecheck`, `bun run lint` and
`bun run test` pass.

### 155. The composition is checked against a model written apart

Opus 5.6, `high`. Depends on nothing. Step 156, which changes `src/compose.ts`, runs against it, and so does step 153
where it runs later and takes the recursion out. [`change-engine`](.agents/skills/change-engine/SKILL.md).

The property of `src/compose.test.ts`, "what a declaration tells its children, over random histories", did not see the
bug that ee78149 fixed, for two reasons. No reaction of its script listed a `tell`, and it compares the last value that
each child heard, never the order. The fix added that reaction, and a check of that one order (`early`): the next order
that nobody thought of has neither.

The hunt's session of the composition wrote a model apart instead, which keeps in each child what the child was told,
and compares the program with it after each message: what each child heard and in which order, the instances, the
outputs, the commands and the events, at two levels and at three, with messages that name an instance right, gone or
none. It is `src/hunt-compose-oracle.test.ts` on the branch `hunt-2026-12-22-scratch` (720f199), not typed, some 320
lines. Run again on 22 December 2026 with `RUNS=300`, it passes on the code of b1d6a79, and fails after 5 histories
with the `compose.ts` of 59c0e61 in its place (seed 320037159).

The step brings it to `main`, as a property beside `compose.test.ts`:

- Typed, with a program made of the forms of the guide, and run on Bun and on Node by `bun run test`, with as many
  histories as the properties beside it.
- With a test of what its histories reach, as `src/interleaving.test.ts` has ("the scenarios reach every message, every
  way of dying, and what each property checks"): each part of a step (`state`, `commands`, `events`, `tell`) from each
  place that makes one (`init`, `update`, `external`, a handler of `onEvent`), a handler's `tell` for a child that the
  enclosing step has not reached yet, and a child that an answer dropped or started again.
- The model says what the doc comment of `ParentMaker`'s `make` promises of an order, and no more. Where it compares
  what no sentence promises, the comparison is cut, so that the property holds nothing unspecified; where a sentence
  promises what the model cannot say, that is a note for the next reading of the promises.
- It takes the place of what it holds (value 7): `early`, and each property of "over random histories" that fails
  under the same mutations. The property of `stateOf` stays unless the model takes it. A mutation whose `killedBy`
  names a test that goes names the new one.
- `hunt-compose-run.test.ts` and `hunt-compose-costs.test.ts`, on the same branch, are read: a case of theirs comes to
  `main` only where no test holds it yet.

Done when: the property passes on `main`, and was seen to fail with the `compose.ts` of 59c0e61 in its place; the test
of what the histories reach passes; and `bun run typecheck`, `bun run lint`, `bun run test`, `bun run test:node` and
`bun run mutations` pass.

### 156. Children by id whose list is made anew at each call

Fable 5.2, `high`: the cost pulls against a mechanism less (value 5) and against the form of `flags` that the guide
teaches. Depends on 155, whose model its change runs against. [`change-engine`](.agents/skills/change-engine/SKILL.md).

It reopens "The last listing of children by id kept in the state", in `docs/rejected.md`, by the fact that its "Reopen
if" names: a common form builds a new iterable at each call. The one form of `flags` that the guide shows,
`state.rows.map((row) => [row.id, row.flags] as const)`, which `examples/school/course.ts` has, never meets the shortcut
of `reconcile` (`src/compose.ts`) for the very same list, so each own step builds the map of the children again.

Measured by the hunt once, on Bun, on a machine that five sessions shared: one step that tells n rows, each raising an
event that changes the own state, took 1030 ms for 1000 rows and 5760 ms for 2000 with the list made anew, and 11.5 ms
and 30 ms with the same list kept. A prototype that compares the two lists item by item before it builds the map,
thrown away, took 96 ms and 470 ms: it still grows as n times n, since each handler's step reads the list. A step in
which one row answers costs one map, 154 µs for 1000 children (`docs/rejected.md`). The hunt of a662bd4 had met the same
cost, and dropped it unmeasured.

The step measures first, alone on the machine, with a script of `tools/bench/` that stays. Then it weighs at least: the
last listing kept, as rejected then; the two lists compared before the map; and no change, where the measure shows less
than the hunt's. No count that a test reads through behaviour tells the cost: the hunt tried an id that counts its
hashes, and Effect keeps the hash of an object. A test of times is rejected ("The checks").

Done when: the measure is taken again and its script is in `tools/bench/`; the entry of `docs/rejected.md` says the new
measure and what was taken, or is gone with the design that it rejected; and `bun run typecheck`, `bun run lint`,
`bun run test`, `bun run test:node` and `bun run interleavings` pass, with the changelog entry of a cost that a user
could meet.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **0.8.0 to 0.11.0 are published with bugs that a later release fixes**, each under "Fixed" in `CHANGELOG.md`.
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
