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

None is open.

## Leads

What a task or a review found that no failing test shows and no user met ("How a decision is taken and kept" in
`AGENTS.md`): a line each, with what would show it, as the test of the types that would hold a lead of the types, or
the case of the inference matrix (`bun run inference --filter <case>`). A form that no page shows is no lead ("What
the library owes, and to whom" in `AGENTS.md`). None is a step of its own: they are weighed together before a release,
and one not taken then goes to `docs/rejected.md`.

None is open.

## Next, in order

### Step 174: a smaller bridge to snabbdom

(Opus 5.6, `high`) It depends on no step, and comes before 0.13.0, so that no release has the rules that it takes out.

The owner asked on 24 December 2026 whether the fixes of the hunts had made the code too complex. That of
`bridges/snabbdom.ts` went from 104 lines in 0.12.1 to 266 in four days, comments apart, and five of the nine commits
that fixed it mended an earlier one of the nine. The rest of the boundary was read too, and stays as it is.

The local branch `spike/smaller-snabbdom-bridge` holds a prototype (`88ea1f6`), whose commit says what it was compared
with and what came out, and the programs that compared it (`f11b889`, never for `main`). In the three browsers it loses
nothing that the bridge of `main` keeps, but for the two points under "Given up". It writes two mechanisms again:

- **`controlling` gives back what is owed**, in place of comparing each element at each draw but those that have yet to
  report. An element is owed its props once it has reported, or once it is drawn anew, with others or with no handler,
  and every radio is once one has reported. `known`, `unreported` and `begins` go.
- **`hearing` keeps the vnodes of the path of an event** as an element of the view first hears it, and takes no listener
  off. `under`, `before`, `left` and the reading of `eventPhase` go.

Given up, each with the tests that hold it today:

- A change that no browser reports, as that of a form's reset or a choice that WebKit does not report, stays until the
  element reports or the view draws another value. It went at the first draw after the user's next key or press
  elsewhere. The guide leaves both out already.
- An event object that a script sends twice runs the handlers of the first time. No page shows one.

What it takes beside the code:

- `docs/premises.md`: the premise on when a browser reports goes, with its test in `bridges/browser.test.ts`. One comes,
  with a test of its own, or a design without it: snabbdom calls a module's `update` hook on an element before it
  patches what is in it (read in `patchVnode`), so that the bridge reads what a select holds before its options change.
- `docs/rejected.md`, "The bridges": a prop given back only after a report was refused since a select gets its first
  value with no event, and an element drawn anew is now owed it; and the other ways to keep what the user did are of the
  design that goes. Both are written again.
- `docs/invariants.md`, the doc comment of `drawInto`, the opening comment of the file, "Writing a bridge" and its
  ceiling of words, and the entries of 0.13.0 in `CHANGELOG.md` that name the user's next key or press.
- The mutations of both mechanisms, written again for the checks that are left.
- A test that a text typed into a field that reports with `change` alone is kept as the user presses elsewhere, which
  the bridge of `main` loses: `bridges/check3/late.test_browser.ts` of the branch has it.

`moving` stays as it is. Without what serves a fade alone (`removed`, `isReset` and its module, 24 lines), a row that
fades may never go, in WebKit and in Firefox (`bridges/nofade.ts` of the branch). No page shows a fade, so where another
bug is found in that part, it is taken out and not mended: `docs/rejected.md` says so once this step is done.

It is done when the checks of a bridge in `AGENTS.md` and `bun run mutations` pass; when the programs of the branch, run
on the bridge of 3c29c06 and on the new one, differ only as said here; and when an agent that wrote none of it, on Opus
5.6 at `high`, has tried to break it, in an act of the user above all.

### Step 175: the bridges are products, and the guide's example of one is another

(Opus 5.6, `high`) It depends on step 174, which changes the same pages, and comes before 0.13.0, so that one reading of
the promises covers both.

The owner decided on 24 December 2026 that the package's bridges are products to install, with a narrow contract, and no
longer an example to start from too. "Writing a bridge" says both today: that `bridges/snabbdom.ts` is "a minimal
example to start from", and that a user installs it. So a reader takes the entries for a start, and thinks that a bridge
of their own must follow. And what a user of a bridge needs, what it does and what it leaves out, stands in a page for
who writes one. The code of the bridges, their entries and their types do not change.

- **A page of its own for the package's bridges**, for who uses them: which to take, what each promises, what each
  leaves out, and what is the renderer's. "The package's bridges", "What is left out", "Advice" and the part of "A
  controlled element" that a view needs move there. A promise that moves keeps its meaning, each sentence checked
  against the old one.
- **"Writing a bridge" for who writes one**: the rules of "What a bridge does", the tests that a bridge can start from,
  and an example of some tens of lines, a file that is checked, in place of the regions of `bridges/snabbdom.ts`. It has
  the handle, a draw in a microtask, a `dispatch` that asks for a draw, and the value given back. "In short" says first
  that snabbdom and React have a bridge already.
- **What that example does not do is said beside it**, by the rules that it does not keep, as that of a draw in the
  middle of an event: a user who copies it unwarned gets the bugs of 0.12.1. The library owes everything to a form that
  the guide shows ("What the library owes, and to whom" in `AGENTS.md`, which is the owner's to change), so the page
  itself says that a bridge written from the example keeps the rules that it names, and a review reports nothing of the
  others. Mended one by one, they would make the example the bridge of the package again. The step weighs whether the
  page is enough for an agent that reads `AGENTS.md` alone, as a hunt does: where it is not, it leaves the sentence that
  `AGENTS.md` needs under "For the owner", and does not write it there.
- **`docs/rejected.md`, "The bridges"**: the first entry, which calls a bridge "an example to start from", is written
  again. Two come. The bridge to snabbdom made an example, with no entry: it has taken about as many commits as that
  to React over their whole history, and a copy gets no fix; _reopen if_ the hunts after step 174 go on finding bugs in
  it as before. And modules of snabbdom that a user gives to `drawInto`: _reopen if_ a user asks for one.
- **What names the page**: the `@see` lines and the opening comments of `bridges/`, the README, the guide's index and
  glossary, the pages that link to its sections, the tutorial, the index of `skills/effect-tea/SKILL.md`, the skills of
  `.agents/skills/`, and the ceilings of `tools/comments.ts`, where the two pages hold no more words together than the
  one does.

It is done when `bun run comments`, the lint, the typecheck and the tests pass, with each link to a section that moved
read into its page; when the example passes the tests of `bridges/bridge.test_suite.ts`, or the page says which it does
not; and when two readers by [`guide-reader`](.agents/skills/guide-reader/SKILL.md), with the package alone, have done
what each page is for: one draws a program with a bridge of the package, and says what it does not do, without opening
"Writing a bridge"; the other writes a bridge to another renderer from "Writing a bridge".

### 0.13.0, which waits for the owner

The owner postponed the release on 23 December 2026: "proceed with the roadmap" does not take this step, until the owner
asks for it.

The readings of the promises and the premises are done up to the commit "The readings of the promises and the premises
over the hunt of 24 December 2026", which fixes what they found. The next ones start from it, on Opus 5.6, `high`, and
are due before the release where the library, its bridges, its examples or its guide have changed since.

What is left of 0.13.0 is then the release itself, as [`release`](.agents/skills/release/SKILL.md), "Releasing", orders
it, from the check of an upgrade that its point 2 asks for (the changelog has a **Breaking** entry), on Opus 5.6,
`high`. It is done when the tag `v0.13.0` is on `main`, for the owner to push.

### Step 172: what the recorder of a run is, decided from a prototype

(Opus 5.6, `high`) It depends on no step, and changes no code of the package, so it may come before the release.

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

- **0.8.0 to 0.11.0 are published with bugs that a later release fixes**, each under "Fixed" in `CHANGELOG.md`.
- **A report to React of a select that loses what the user chose.** A controlled `<select>` with `onChange`, in a form
  whose `onInput` sets a state, is given its old value before its `change`, in Chromium and in WebKit, with React 19.3.0
  alone ("Writing a bridge", "What is left out"; `bridges/browser.test.ts`, "a select in a form that hears its input").
  In Firefox too, for a list box (`size="3"`) clicked with the mouse. The test passes again, with `keeps` true, once
  React keeps the select.
- **A report to React of a text dragged between two fields, not prepared yet.** In WebKit, a text dragged from a
  controlled field into another is lost from both, with React alone (`bridges/hunt3/react-alone.test_browser.ts` of the
  local branch `hunt3-bridge-draws`), and no report of it was found. Seen in Playwright's WebKit alone: to be seen in
  Safari, and with React 19.3.1, first. It has the cause of the select above.
- **Not reported, by the owner, on 24 December 2026, and not to propose again**: `toEqual` and `toStrictEqual` of Vitest
  5.1.2 take two errors that differ in their message for equal where their class is iterable, as each tagged error of
  Effect. Vitest wants the words of an issue to be written by hand. The reproduction is in
  `scratch/vitest-iterable-error/` on the owner's machine.
- **Reported already, and not to report again**: rows of snabbdom that keep their order are moved as others go, and lose
  the focus, from 0.1.0 to 3.6.4, in
  [a comment](https://github.com/snabbdom/snabbdom/issues/166#issuecomment-8007775961) on
  [snabbdom/snabbdom#166](https://github.com/snabbdom/snabbdom/issues/166), open since 2016; a handler of a `thunk` that
  snabbdom skipped and then drew again is an old one
  ([snabbdom/snabbdom#1149](https://github.com/snabbdom/snabbdom/issues/1149)); a new child that a `null` follows can go
  to the end of its parent in snabbdom, with keys or without
  ([snabbdom/snabbdom#1150](https://github.com/snabbdom/snabbdom/issues/1150)); `Stream.timeout` of Effect,
  interrupted as its source closes, dies of a symbol of its own, from 4.0.0 to 4.2.2
  ([Effect-TS/effect#12251](https://github.com/Effect-TS/effect/issues/12251)); `addEqualityTesters` of `@effect/vitest`
  registers nothing in v4, so `toEqual` fails on equal maps
  ([Effect-TS/effect#12252](https://github.com/Effect-TS/effect/issues/12252)); snabbdom does not load
  where there is no `window` ([snabbdom/snabbdom#1126](https://github.com/snabbdom/snabbdom/issues/1126)); and, in
  happy-dom 21.0.4, a focused `<select>` or `<form>` is still the active element once it is removed and inserted again
  ([capricorn86/happy-dom#2693](https://github.com/capricorn86/happy-dom/issues/2693)), and `activeElement` of a shadow
  root throws where the focus is in a shadow root outside it
  ([capricorn86/happy-dom#2694](https://github.com/capricorn86/happy-dom/issues/2694)). The bridge to snabbdom reads it
  as it moves a row, so either may end the run in `'render'` in a test of a view drawn in a shadow root, which no page
  shows; no browser does. And, in WebKit, emptying a rendered `<ul>` or `<ol>`, or moving its items from the first,
  takes the square of their number ([bug 337442](https://bugs.webkit.org/show_bug.cgi?id=337442)): once it is fixed, the
  order of the moves in `moving` (`bridges/snabbdom.ts`) no longer matters.
- **Two faults of `moveBefore`, of low weight, not reported.** In a bare page, `moveBefore` of the row that holds the
  focus: in Playwright's Firefox 159, which is patched, a key that comes within some 20 ms is at times lost; in Chromium
  159 a range that the user drags stops following the mouse, as it does with `insertBefore`
  (`bridges/hunt2/bare.drive.ts` and `bare-range.drive.ts` of the local branch `trials-2026-12-23`). To be seen in an
  ordinary browser first. The bridge rests on neither. The keys of that Firefox are lost with no `moveBefore` too, where
  an inline sibling that holds a block goes just before the key (`bridges/hunt3/bare-keys.test.ts` of the local branch
  `hunt3-bridge-moves`).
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
