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

None is open: the last were weighed on 23 December 2026.

## Next, in order

**Step 165. A checkbox that the state locks shows the model, with snabbdom.** On Opus 5.6, `high`. It depends on
nothing.

"What an element gives" says that a lock leaves the view no handler, and "Writing a bridge" that a checkbox is drawn as
a controlled element. A checkbox drawn so, with no handler and not `disabled`, stays as the user clicked it until the
next draw, in the three browsers: no message is sent, so no draw comes. The screen shows a mark that the state does not
have. With React the click is taken back at once. `readOnly` does nothing for a checkbox, and `disabled` loses the
focus.

- Tried, on the local branch `leads-2026-12-23-browsers`: `root.addEventListener("change", notice)` in `drawInto`, and
  its removal in `stop`. The checkbox shows the model again in the three browsers, by a click and by the space key
  (`bridges/leads-controls.test.ts`), and the tests of the bridges and of the examples pass. `bun run test:browsers` was
  not run with it.
- Of `change` alone, in the bubble phase: a draw at `input` would come before the `change` of a checkbox or of a select,
  whose handler would then report the old value; and one asked for in the capture phase, before the handler of the
  target.
- To weigh: a radio and a select that the state locks, a view that stops the `change` on its way, and what a `root` that
  another program draws into later hears.
- Done when: a test of the locked checkbox fails without the listener, in `bridges/browser.test.ts` and in
  `bridges/snabbdom.test.ts`; both lines have a mutation; `docs/invariants.md` ("a target that neither event reached
  shows what the user left until then"), the doc comment of `drawInto` and "Writing a bridge" say what holds, with its
  region of the bridge read again; the changelog has its entry; and `bun run test:browsers` passes. An agent that wrote
  none of it reads the diff.

The readings over steps 143 to 156 are done, in the commit "The readings of the promises and the premises over steps 143
to 156": the next readings start from it, and are due before 0.13.0, the next release, which breaks two promises of
`Host` (step 157, done: `CHANGELOG.md`). They come once step 165 is done, since a reading covers what changed since the
last one, on Opus 5.6, `high`, as [`release`](.agents/skills/release/SKILL.md), "Releasing", orders them.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **0.8.0 to 0.11.0 are published with bugs that a later release fixes**, each under "Fixed" in `CHANGELOG.md`.
- **A report to React of a select that loses what the user chose.** A controlled `<select>` with `onChange`, in a form
  whose `onInput` sets a state, is given its old value before its `change`, in Chromium and in WebKit, with React 19.3.0
  alone ("Writing a bridge", "What is left out"; `bridges/browser.test.ts`, "a select in a form that hears its input").
  In Firefox too, for a list box (`size="3"`) clicked with the mouse. The test passes again, with `keeps` true, once
  React keeps the select.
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

- **What a real browser has not run of the bridges.** Firefox runs in the CI alone (`bun run test:browsers`): on the
  owner's Windows machine, Playwright's Firefox does not start ("side-by-side configuration is incorrect"), so a test
  of the bridges runs in Firefox only after the owner's push. An IME is driven in Chromium alone, through its
  protocol: Playwright drives none in Firefox or WebKit, so a composition there is not run.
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
