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

None is open: what the hunt of 23 December 2026 found is steps 167 to 171.

## Leads

What a task or a review found that no failing test shows and no user met ("How a decision is taken and kept" in
`AGENTS.md`): a line each, with what would show it, as the test of the types that would hold a lead of the types, or
the case of the inference matrix (`bun run inference --filter <case>`). A form that no page shows is no lead ("What
the library owes, and to whom" in `AGENTS.md`). None is a step of its own: they are weighed together before a release,
and one not taken then goes to `docs/rejected.md`.

- **`Origin` of a command's answer names no command**, where that of a subscription names its key: a log of `onApplied`
  cannot say which command answered. Shown by a user's log, or a program of a reader, that needs it.
- **A pause of `timer` drops the part of a second under way**, up to a second for each. Shown by a user who counts on
  it.

## Next, in order

Steps 167 to 171 answer the second hunt of 23 December 2026, by the classes of what it found, and come before 0.13.0,
which would otherwise ship the bugs of 167 and 168. The reports are the bodies of `0acb634`, `bba1962`, `ee31751`,
`ba1a1ff`, `73b9ad2` and `3e9fe59`, on the local branches `claude/hunt2-*`; the failing tests are on `main`, marked. The
steps are corrected for a review by Fable 5.2.

### 167. A draw moves nothing out of the user's hands

Opus 5.6, `high`. Depends on nothing. `bridges/snabbdom.ts`. Tried: `bridges/snabbdom.ts` of the local branch
`trials-2026-12-23`, whose commit says how its programs run.

snabbdom is given a DOM of the bridge's own (`init(modules, domApi)`), whose `insertBefore`, asked to move an element
that holds the focus, leaves it where it is and moves those between it and its place around it. What it moves, it moves
with `moveBefore` where the browser has it, which keeps the scroll, and with `insertBefore` elsewhere (WebKit). An
element that a patch has removed, and that the style module keeps on screen while it fades, is not moved: its fade would
never end.

Seen, in Chromium 159, Firefox 159 and WebKit 27.2: none of the 270 lists, nor of 169 random nested ones, loses the
focus; the keys typed at once after a move all arrive; no event is heard; a composition (Chromium) and the drag of a
range go on; the whole of `bun run test:browsers` passes, and the hunt's marked tests, three times each.

Weighed, for `docs/rejected.md`: the focused element moved with `moveBefore`, the first choice (`snabbdom-p4.ts` there):
in Playwright's Firefox the keys typed next are lost, 13 of 24, and in Chromium a range stops following the mouse; the
focus given back after the patch, as React does (`p3`): a `blur` and a `focus` that nobody made, and a character doubled
under an IME; the others moved with `insertBefore` everywhere (`p1`): they lose their scroll; the sentence of `drawInto`
made narrower: keys are lost in silence, against value 1.

It costs one premise, that snabbdom moves an element only through `insertBefore` of its DOM, and in WebKit the rows
moved around the focus lose their scroll, as any moved row does there today. It reopens "Bridges that support what a
renderer does beyond drawing" on a new fact, a test that fails what `drawInto` says of the focus. The report drafted for
snabbdom ("For the owner") asks it to move no row that keeps its order: the step stays for the rows that change it.

Done when: the marked tests pass; a test of the bridges in the three browsers lists random nested lists of up to eight
rows, and checks the order, the focus, the selection and the key typed at once after, and, with snabbdom alone, that no
`blur`, `focus` or `change` is heard (React sends some itself); a row that fades goes away; the premise has its test;
the order in which the others move has a mutation, killed on happy-dom, and `docs/invariants.md` says that the choice of
`moveBefore` has none, since happy-dom lacks it, and that the browser tests hold it; "Writing a bridge" says in its last
rule that an element keeps its focus where it moves among its siblings too.

Then an agent that wrote none of it, on Opus 5.6 at `high`, tries to break it, as "How the steps run" asks of the
engine: this file has had most of the bugs of the last days, and the fixes tried for this very fault were each seen
right on the case at hand and wrong beside it. It reads the diff, and compares the bridge with the one before the step
over random sequences of lists: rows with and without keys, `null` children, keys given twice, thunks, rows that fade,
controlled fields, a draw in the middle of an event. The order on the page is held to what snabbdom gives alone, and not
to the list asked for, since snabbdom 3.6.4 places some rows wrong beside a `null`
([snabbdom/snabbdom#1150](https://github.com/snabbdom/snabbdom/issues/1150)). The step ends once it finds nothing, or
stops the chain after two rounds.

### 168. A program that measures time asks how long it waited

Opus 5.6, `medium`. Depends on nothing. `examples/timer`, `examples/list`, steps 2 and 5 of the tutorial,
"Subscriptions", the doc comment of `Subscription`. Tried, on the same branch, with `examples/clock-changes.test.ts`.

`Effect.timed(Effect.sleep("1 second"))` gives how long the wait lasted, by the clock that only goes forward, and
`Ticked({ seconds })` carries it: `update` adds or takes it, and `makeModel` rounds it (`Math.round`: Firefox wakes a
page up to a millisecond early, 13 waits of 600). It is as many lines as today's, with no module and no arithmetic of
the clock.

Seen: the two marked tests pass; so do a system clock set back and set forward by an hour, and a timer started again
from a saved state, which a first trial (the seconds since the subscription began, by the wall clock) failed. Three
tests fail, those that write `Ticked` with no seconds. `main.test_browser.ts` shortens the waits and must speed
`performance.now` alike.

Left: a pause drops the part of a second under way; whether a browser counts the time a computer sleeps is not checked.
`pages/clock.ts` reads the clock already, and `bounce` loses the time of a hidden page on purpose.

Done when: the two tests pass unmarked, and the four of `clock-changes.test.ts` are beside them; no page nor doc comment
counts wakes; `add-example` says that a test of an example has its world answer late, and out of order.

### 169. The tests of the documentation hold with fast-check 5

Opus 5.6, `medium`; the `await` of the call sites on Sonnet 5.6, `medium`. After 168, which changes some of the same
tests. `upgrade-effect`, "Upgrading the development dependencies".

fast-check goes to `^5.0.1`, with `import * as fc`, and `await` at the README's test, the guide's, the tutorial's and
the 67 calls of `assert`. The 28 of `sample` are fourteen pairs, the copies of "the model is data", and become one
function of the examples, of an asynchronous property. Two places take judgment: `tools/inference/play.ts` calls
`fc.check`, which 5 has not, and each test that now returns a promise is read for what it leaves shared. `await` is
right with fast-check 4 too. It runs as fast as 4 does.

Done when: the checks pass, `bun run inference --run` among them, and a floating `fc.assert` fails the lint.

### 170. The examples are built as a user builds them

Opus 5.6, `medium`. After 169. `tools/smoke/smoke.ts`, `tools/react-native/check.ts`, `examples/volume/view.ts`.

`bun run smoke` also typechecks the examples of the installed package with `strict` and `allowImportingTsExtensions`
alone; and runs the README's test, and one of a view with `messagesSentBy`, under Vitest and Node, on the README's
program and on one broken on purpose, where it asks that the runner marks the test as failed: a right program passes
with or without `await`. The versions are those of the lockfile, and a daily job, as `renderers-latest.yml` is, takes
the newest fast-check, Vitest, happy-dom and TypeScript, so that no major turns a commit red. `heard` of `volume` says
its type, `On`. The check of React Native drops `exactOptionalPropertyTypes`. The doc comment of `messagesSentBy` says
what to load before snabbdom outside Bun. The two tools share the making of the project.

Left with no check: the blocks of code written in the guide's pages, 34 fragments with no imports, each of which would
need a program around it, and the `@example` of the doc comments.

Done when: `bun run smoke` fails on `volume` as it was, and on the README as it is today with fast-check 5, and passes;
the marked test of `volume` goes, since the tool holds it.

### 171. What the pages say of a state

Opus 5.6, `medium`. Depends on nothing. "Testing", "Running", "Structuring a program", `examples/school/school.test.ts`,
the item of "Any time" on saving each state.

"Running" says, once, what a state is not: it does not say which commands are under way, so a program started from one
asks again, in the commands of its first step, for what its state waits for; and the whole state of a parent is the
library's value, not plain data, so what goes to disk is a value of the program's own, given back as flags. "Testing"
links to it, and says that a value that holds a `HashMap` or a `HashSet`, as that state does, is compared with
`Equal.equals`; `school` does so. The sentence stays whatever Effect does: the report sent
([Effect-TS/effect#12252](https://github.com/Effect-TS/effect/issues/12252)) is of `@effect/vitest`, and Bun has no
equality testers to register. A map made with `HashMap.mutate` is not `toEqual` to an equal one even before a
comparison. "Structuring a program" says that a double click sends one message twice on React Native, the one place
where it still does.

Weighed: a comparison that does not hash (a second `Equal`, value 5); a container of the library's own for the children
(ids compared by value again); `expect.addEqualityTesters`, which Bun has not.

Done when: `bun run comments` passes, with the ceilings of "Testing" and of "Running" raised by what the sentences take,
since both pages are full and the mistake is silent; a block of "Running" is run by `test/guide.test.ts`; the marked
test of `dispatchViolations` goes, for one of the form that the page gives.

### Then the readings, and 0.13.0

The readings of the promises and the premises over steps 157 to 166 are done, in the commit "The readings of the
promises over steps 157 to 166": the next ones start from it, read steps 167 to 171 alone, and are due before the
release, on Opus 5.6, `high`.

What is left of 0.13.0 is then the release itself, as [`release`](.agents/skills/release/SKILL.md), "Releasing", orders
it, from the check of an upgrade that its point 2 asks for (the changelog has a **Breaking** entry), on Opus 5.6,
`high`. It is done when the tag `v0.13.0` is on `main`, for the owner to push.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **0.8.0 to 0.11.0 are published with bugs that a later release fixes**, each under "Fixed" in `CHANGELOG.md`.
- **A report to React of a select that loses what the user chose.** A controlled `<select>` with `onChange`, in a form
  whose `onInput` sets a state, is given its old value before its `change`, in Chromium and in WebKit, with React 19.3.0
  alone ("Writing a bridge", "What is left out"; `bridges/browser.test.ts`, "a select in a form that hears its input").
  In Firefox too, for a list box (`size="3"`) clicked with the mouse. The test passes again, with `keeps` true, once
  React keeps the select.
- **A report to snabbdom, drafted and not sent**: `scratch/snabbdom-focus-issue.md`, on the owner's machine, with
  `snabbdom-focus-fix.diff`, run as it is written, before and after its fix. Rows that keep their order are moved as
  others go, and lose the focus (step 167). Better sent some days after the two before it,
  [snabbdom/snabbdom#1149](https://github.com/snabbdom/snabbdom/issues/1149) and
  [snabbdom/snabbdom#1150](https://github.com/snabbdom/snabbdom/issues/1150). Reported already: a new child that a
  `null` follows can go to the end of its parent in snabbdom, with keys or without (#1150); `Stream.timeout` of Effect,
  interrupted as its source closes, dies of a symbol of its own, from 4.0.0 to 4.2.2
  ([Effect-TS/effect#12251](https://github.com/Effect-TS/effect/issues/12251)); `addEqualityTesters` of `@effect/vitest`
  registers nothing in v4, so `toEqual` fails on equal maps
  ([Effect-TS/effect#12252](https://github.com/Effect-TS/effect/issues/12252), step 171); and snabbdom does not load
  where there is no `window` ([snabbdom/snabbdom#1126](https://github.com/snabbdom/snabbdom/issues/1126)).
- **Two faults of `moveBefore`, of low weight, not reported.** In a bare page, `moveBefore` of the row that holds the
  focus: in Playwright's Firefox 159, which is patched, a key that comes within some 20 ms is at times lost; in Chromium
  159 a range that the user drags stops following the mouse, as it does with `insertBefore`
  (`bridges/hunt2/bare.drive.ts` and `bare-range.drive.ts` of the local branch `trials-2026-12-23`). To be seen in an
  ordinary browser first. The bridge rests on neither.
- **Whether the bridge to snabbdom works around the select of WebKit.** With the keys, WebKit sends neither `input` nor
  `change` for a choice that it reported last, though a script has changed the value since: a choice rejected, or stored
  and then taken back, and made again is lost, until the select gets a new focus or its list is opened ("Writing a
  bridge", "What is left out"; `bridges/browser.test.ts`, "a choice made with the keys in a select that the program has
  set"). It is reported, as [bug 337316](https://bugs.webkit.org/show_bug.cgi?id=337316) of WebKit: a fix there would
  leave the workaround with nothing to do. A prototype of the bridge sends the `change` itself as a key is released,
  where the select shows neither the value drawn last nor the one reported last
  (`bridges/review-decisions/snabbdom-reporting.ts` of the local branch `worktree-agent-ac1dc767d0ef6613a`). It passes
  the reviewer's five cases in the three browsers, run again on 22 December 2026, and the reviewer says it passes every
  test of `bun run test:browsers` of before step 164 but the one that held the limit. It costs a mechanism for the bug
  of one browser, events whose `isTrusted` is false, and a wrong value shown while a key is held; nothing is tried for
  React, whose bridge does not reach the element. It rests on what WebKit sends as a key is released: a premise, so the
  owner's (`docs/premises.md`, "Reviews and fixes"). Until it is decided, the guide names the limit.
- **1.0.** Not before the library has been made known and used by others for at least one or two months: only then
  may 1.0 be decided, with what its users have asked of the API, after a reading of the promises and a review of the
  premises over everything. Until then, releases stay at 0.x.

## Any time

None of these waits for the steps above, nor holds them up, and "proceed with the roadmap" takes none of them. Each is
for Opus 5.5, `medium`, but where it says otherwise.

- **What a real browser has not run of the bridges.** An IME is driven in Chromium alone, through its protocol:
  Playwright drives none in Firefox or WebKit, so a composition there is not run. On the owner's Windows machine,
  Playwright's Firefox does not start ("side-by-side configuration is incorrect"): there `bun run test:browsers` runs
  the other two, and Firefox runs in the CI, and on the owner's Linux machine.
- **A benchmark that runs in the CI.** Many children, many messages per second, to keep what a message costs the event
  that sends it, and a model made only when it is read, from regressing. `bun run bench`
  (`tools/bench/subscriptions.ts`) measures a parent's subscriptions only, and `tools/bench/writes.ts`, run by hand,
  what a message that an element fills costs as a program stores its value, by its own `update`, through the `update`
  that `make` composes, and through a dispatch with its model read, and `tools/bench/children.ts`, run by hand too, what
  a step of a parent's own costs its children by id, by the form of `flags`; none runs in the CI. A CI machine's times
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
