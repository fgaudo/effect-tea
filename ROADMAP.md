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

An audit, which is a review of the premises, a reading of the promises or a trial, ends otherwise: it fixes nothing, and
leaves a report and the step that analyses it ([`docs/reports/`](docs/reports/README.md)). That step comes before every
other, and waits for the owner to name its model and effort. Until the owner has named them, "proceed with the roadmap"
takes no step at all: the agent says that the report waits, and stops. Once named, they are written on the step, as the
owner's, and it is the step to take.

## Open problems

A lead of the search (`bun run interleavings`) goes here with its seed and path, until a fix leaves a deterministic test
of it. A bug that a review or a user met goes here with its `test.failing`, until its fix removes the mark and the item,
and so does a finding of an audit, once the step that analyses the report has placed it. A problem whose fix is due
before a step of "Next, in order" leaves this list for a step of its own there.

None now.

## Leads

What a task or a review found that no failing test shows and no user met ("How a decision is taken and kept" in
`AGENTS.md`): a line each, with what would show it, as the test of the types that would hold a lead of the types, or
the case of the inference matrix (`bun run inference --filter <case>`). A form that no page shows is no lead ("What
the library owes, and to whom" in `AGENTS.md`). None is a step of its own: they are weighed together before a release,
and one not taken then goes to `docs/rejected.md`.

None is open.

## Next, in order

0.13.1 was published on 26 December 2026. 0.14.0 is under way, with five breaking changes so far: a child's flags are
no longer its identity, `childWhen` takes them in `flags`, a child reads an `input` in the place of a declared `tell`,
as a program under `Host` does, the model is the view model, and `DefectSite` has one more site, `'onDied'`. No other
breaking change is planned, so it may go out as soon as the owner has answered on the audits ("For the owner").

No step is open.

The last reading of the promises read 3dbcea8. That of the premises, done over all of the code as the owner asked for a
hunt, read ffda7b2. The next one of each kind starts from the commit that the last one read, so that it reads what came
of it too. The last trial, of 26 December 2026, was of the package at 15d4ea6.

What the hunt of the premises left is under "For the owner" and "Any time", and its report is in
`git show 7a3f9cf:docs/reports/2026-12-25-premise-review.md`. The commits of the hunt that this file and
[`docs/rejected/checks.md`](docs/rejected/checks.md) cite are on the local branches `claude/hunt4-engine-9f1e23`,
`claude/hunt4-compose-eb8ab9`, `claude/hunt4-testing-a92412` and `claude/hunt4-recorder-393180`. Each branch stays while
one of the two cites a commit of it.

## For the owner

What leaves this machine, or decides what the project is ("Deciding" in `AGENTS.md`): an agent prepares it, and the
owner does it.

- **A bug of Effect that 4.2.2 mends**: `Effect.all` and `Effect.forEach` with `concurrency` start the branches that
  come after one that failed, in a rare order (`trial/hunt4-effect-all.test.ts` of `870d896`). It touches no promise of
  the library, only a scenario of `drive` that has already failed. To close it here would raise the peer range from
  `^4.1.6` to `^4.2.2`, for every user. Proposed: leave it, and take it with the next upgrade made for another reason.
- **`fridgy` on 0.13.0.** Two of its tests fail: they call `Draw` as a function under a `useSyncExternalStore` of their
  own, and so rest on the hooks that it uses. The tests of `effect-tea-persistent` pass as they are.
- **The owner's applications on 0.14.0.** The compiler finds each `child` and `childWhen` with flags that lacks a `key`,
  and each `there` that gave flags, which becomes `flags`. It does not find `childById` with `flags`: there, each row
  that must follow its flags, and each id that is a place in the list, is found by reading. Each `tell` of a declaration
  or of `Host` becomes an `input`, and the compiler finds them all. `makeModel`, `ModelOf` and `model` become
  `makeViewModel`, `ViewModelOf` and `viewModel`: of these, a search alone finds `model` in each `program<{ … }>`, and
  `makeModel` in a program spread anew. A `switch` over a `DefectSite` needs the case `'onDied'`.
- **No more audits until people who do not know the library use it.** Proposed in the review of the API of 26 December
  2026, and not answered yet: the audits are the owner's to decide ("Deciding" in `AGENTS.md`), and `release` asks for
  them before 0.14.0.

## Any time

None of these waits for the steps above, nor holds them up, and "proceed with the roadmap" takes none of them. Each is
for Opus, `medium`, but where it says otherwise.

- **The local branches and worktrees that nothing needs any more** (Sonnet 5.6, `medium`). The hunts and the reviews
  left some ninety branches on the owner's machine, and thirteen worktrees under `.claude/worktrees`, of 3.7 GB. The
  agent lists those that neither this file nor `docs/` names, by the branch or by a commit that is on it alone, with
  what each holds that `main` does not, and the owner says which go.
- **The composition checked once more over parents of any shape** (Opus 5.6, `high`). `6a70701`, which gave a child its
  `input`, wrote much of `src/compose.ts` again, after the hunt had checked it so. `src/composition.test.ts` draws one
  shape of a parent, a `childById` with `flags` and then a `childWhen`. `src/hunt4-compose-shapes.ts` of `2e1a17c`, not
  typed, draws one to four children of the three kinds, at three levels, and plays each history by `start` too. It is of
  the API before 0.14.0, with the declared `tell`, and with flags that start a child again. It is done once the program
  is brought to the API of today, has failed under a fault put in by hand, and has played as many histories as the hunt
  did: 3000 for each property at the first two levels, and 1000 at the third. A bug that it finds goes to "Open
  problems", and `src/composition.test.ts` then draws the form that hid it. Where it finds none, nothing of it comes to
  `main`, and [`rejected/checks.md`](docs/rejected/checks.md), "More forms of the guide in the random histories", says
  so.
- **An example of hot module reloading** that keeps the state. It takes no change of the API: `replay` of the edited
  program, on the session that `latest()` gives of the run under way, gives its `state` and the commands with no answer,
  `pending`, and `{ ...edited, init: { state, commands: pending } }` goes on from there. Tried on 26 December 2026, in
  code not typed: a list of rows kept its state and its command under way, though the edit changed `update` and declared
  one more child. Playing the messages again makes the state by the edited program, so neither `stateOf` nor `onDied` is
  needed. The example says what this costs: each command under way starts a second time, and past the `limit` of
  `record` a session begins at a state, on which a program with other declarations dies. `latest()` is said to be for a
  test, in its doc comment and in "Recording a run": the step says there that it is for this too. It is done once a test
  edits the module of a program as it runs, and finds the state and the command under way in the edited one.
