---
name: premise-review
description: How a review of the premises of @fgaudo/effect-tea is done: a reviewer that wrote none of the changes reads the invariants of docs/invariants.md, what they rest on (docs/premises.md) and the guide's "Guarantees" against the code, and reproduces what it finds with a failing test; then the report that the session writes and decides nothing of, and what a later step makes of the findings, the leads and what was ruled out. Use before a release, over the changes of the engine, of the composition, of the testing tools, of the bridge to React and of the examples since the last review; over all of the code before the library is made known and before 1.0; or when the author asks whether an invariant still holds.
---

# A review of the premises

A change of the engine, of a testing tool or of a bridge may take away a premise of an invariant of
[`docs/invariants.md`](../../../docs/invariants.md) without a test failing, until a run meets the case: commit f415d46
fixed one, a defect lost as `FiberMap` closes. This review looks for the same, by the rule of
[`docs/premises.md`](../../../docs/premises.md): a reading gives a lead, and a finding is a test that fails. It is an
audit: the session that runs it collects, and decides nothing ([`docs/reports/`](../../../docs/reports/README.md)).

## Before it starts

1. Choose what the review reads: the invariants, premises and guarantees that the changes since the last review touch
   (`git log <the commit that the last review read>..main`), by the modules they changed and the names those cite, or
   all of them before the library is made known and before 1.0. A review is due before a release, not after each change.
   No review or hunt covers the bridge to snabbdom, `./snabbdom` and `./snabbdom/testing`, not even one of all the code:
   it is kept as it is ([`docs/rejected/bridges.md`](../../../docs/rejected/bridges.md), its first entry).
2. The reviewer wrote none of the changes, and reads a copy that nothing else writes: a worktree of its own, cut from
   the last commit. So whoever starts the reviewers may go on with `main`, no reviewer runs a program on the code that
   another reads, and its failing tests stay off `main` until the step that analyses the report brings them. A reader
   that changes no file, as those of [`promise-reading`](../promise-reading/SKILL.md), may share one such worktree with
   the others. Check the commit of each copy as its reviewer starts (`git rev-parse HEAD` there): a tool that makes the
   worktree may cut it from another commit than `main`, as from the remote's branch, and did for two reviewers of three
   on 22 December 2026. Each report names the commit that it read, and its copy is checked first ("What the session does
   with the reports"). One reviewer reads each area that the changes touch, apart from the others: the engine and the
   run, the composition, the testing tools, the bridge to React, and the examples with the code written in the guide.
   Reviews of three areas, with the composition under the engine and no reader of the examples, passed over the bugs of
   both that the hunt of 22 December 2026 found. The types are no area of a review: the tests of the types and `bun run
   inference` hold them, for the forms of the guide.
3. Fill the brief's two places: what to read, and what is already known (the open problems of
   [`ROADMAP.md`](../../../ROADMAP.md), the `test.failing` cases of `src/testing/contract.test.ts`, and the premises
   that no test reaches yet, listed in `docs/premises.md`), so that the reviewer does not report them again, and what
   was rejected (the file of [`docs/rejected.md`](../../../docs/rejected.md) for its area), so that it does not propose
   one again.

## The reviewer's brief

Start the reviewer with this brief, with its two places filled in:

```text
Read AGENTS.md, docs/invariants.md and docs/premises.md first, and docs/invariants/bridges.md for the bridge to React:
the rules, the invariants and what they rest on bind you. The bridge to snabbdom (bridges/snabbdom*.ts) is not reviewed:
look for no bug of it, and report none, as a finding or as a lead. The guide's "Guarantees" (site/guide/guarantees.md),
"Composition" for the composition, "Testing tools" for the testing tools, "Bridges" for the bridge to React, and the
pages that send their reader to an example, say what the library promises a user.

THE KIND OF BUG: a change takes away a condition an invariant or a guarantee needs, written or unwritten, and no
test fails until a run meets the case. It often does so where a value is taken to its end (none, the same state,
a key that goes and comes back, a scope that closes), or where Effect does something its documentation does not
promise. Commit f415d46 is one found and fixed, a defect lost as FiberMap closes: read it as the example, and do
not report it again.
Most of all it does so where a second actor comes. docs/invariants.md, "Who may act, and when", holds one table of
the actors (the program's effects, the renderer, whoever runs the program, the scenario of a testing tool) by the
moments they may act at (between two tasks, in an act of the user, at a yield of Effect's scheduler, in
a job of the fiber of effects, taken or not yet, in a callback of a step, in a wake of the finally, during the end),
and docs/invariants/actors.md says what reaches each cell.
Read the code that keeps a row against each cell of that table: what the actor may do there, and whether the entry it
makes keeps the property of a step ("A step, and who may enter it"). A cell that says "none yet" has no test: look
there first. An actor or a moment that the table lacks is a finding of its own.
Every bug of the hunt of 27 November 2026 that a review had missed was an act made whole only against the actor its
author had in mind (commit 73aeb05, and the end of a run stopped from a listener).
Two kinds of bug are of no cell. Look for each:
- A cost in memory or in time that grows with the number of messages, or of keys, children or answers, with no need: a
  list copied at each message, a table that keeps what has ended. Found: the testing tools copied their lists at each
  message. And what the engine lets go of, kept though it does not grow, which breaks an invariant and no promise: read
  "A run that goes on keeps nothing of the steps it has done" (docs/invariants.md) thing by thing, and name for each the
  reference that holds it and the assignment that drops it, for the first one made and for the last one read. A test
  that allows a few to stay holds none of this. Found: a run kept its first state, and the state read last.
- A tool that imitates a dependency and does otherwise than it: a testing tool that runs what the engine runs, a
  bridge's tool that does what a renderer does. Found: messagesSentBy called a listener of a thunk as snabbdom does
  not.
Two areas have no cell either, and each has a kind of bug of its own:
- The composition is one pure call, where no second actor comes. Look for an order that the doc comment of
  ParentMaker's make promises, and that the properties of src/compose.test.ts do not draw, or do not compare: each
  part of a step (commands, events, tell) from each place that makes one (init, update, external, a handler of
  onEvent), in a step taken inside another. Found: a handler's tell reached a child before its declared value
  (ee78149).
- An example, and a block of code of the guide, is a program that users copy, and is right under the one order that
  its test plays. Look for the others: two commands under way that answer the other way round, an answer for a page
  that was left and opened again, a second source of one event (a second pointer, a click right after a back). Found:
  the saves of examples/school, and the second finger of examples/volume.

WHAT COUNTS: a bug of a program written as the guide teaches (AGENTS.md, "What the library owes, and to whom"), as
it runs: its orders, its interruptions, its costs. The program of your test is made of the forms that the guide and
the examples show. A form that no page shows, or a corner of JavaScript or of TypeScript under one that a page
shows, is unspecified: do not look for one, and report none, as a finding or as a lead.

WHAT TO READ: <the invariants, premises and guarantees, and the modules of src/ that keep them>.

ALREADY KNOWN, not to report again: <the open problems of ROADMAP.md, the test.failing cases of
src/testing/contract.test.ts, and the premises that no test reaches yet of docs/premises.md, one line each>. A bug
of the same form under another sequence is a new finding. ALREADY REJECTED, not to propose again: read
the file of docs/rejected.md for your area before you propose any fix or change of design; one you propose that is
listed there says what its entry names under "Reopen if", or, where it was refused by reasoning alone, the argument
that the entry does not answer.

HOW:
1. List what you read before you read any of it: each invariant, premise and guarantee, with the declarations of
   src/ that keep it (found by the names the invariant cites and by `grep`), and the test docs/premises.md names for it.
   Write the list as the table of your report, one row each, before step 2.
2. For each row, read the code that keeps it and its test. Write down every condition it needs to hold, the unwritten
   ones too: an order of two fibers, a scope still open, a key compared only inside one call, a state never mutated,
   one call per message. Then ask whether the code still gives each condition, in every case it opens, and whether
   the test would fail without it.
3. A suspect is a finding only once you have tried to confirm it: a test that fails, written beside the module it
   tests, through behaviour (`run`, `Engine.make`, the public functions), of a program that WHAT COUNTS takes. A
   reading of the code alone, or of Effect's
   source, gives a lead and no finding: report it as a lead, with the test that would reproduce it. Run only the
   tests you need. Where you suspect that a dependency does otherwise than it documents, write the test with the
   dependency alone too, and name the sentence of its documentation: the two say whose bug it is.
4. A suspect is ruled out as docs/premises.md says: by the documentation of a stable
   API (for Effect, the JSDoc of the declarations in the version of the lockfile, where the peer range starts; for
   the JavaScript engine, the ECMAScript specification), or by a test that passes for what is not documented.
   Effect's source, effect.website, the examples of its package (`ai-docs`) and its maintainers' answers rule out
   nothing. A property of src/interleaving.test.ts rules a suspect out only under the runs it made: run it with
   `numRuns` of a thousand at least, and name the seeds.
5. While you read the code that keeps a row, note each place where it does otherwise than AGENTS.md,
   docs/invariants.md or the guide says, and each test whose name promises more than its assertions check.

RULES: fix nothing, and change no file other than the tests that reproduce a finding. Mark each such test
`test.failing`, with a name that says what should hold, so that the suite stays green until the fix. Commit the tests
on your branch, with your report as the commit's body, and push nothing. A program that you wrote to rule a suspect
out is kept too, typed or not, in a last commit of its own, after your checks, with the seeds of its runs in your
report: it never comes to main as it is. Other reviewers may run at the same time in other worktrees: do not touch
main or their branches, and run no program in a worktree that is not yours, nor a program of theirs in yours. A
program that changes a source to try it changes it back before it ends.

YOUR REPORT, the deliverable, in this order:
- The commit that you read, as `git rev-parse HEAD` gave it before you changed anything.
- The table of step 1: each row, the code and the test, and how you read it: whole, or in part (say which part).
- Each finding, with the invariant or premise that fell, the sequence that breaks, the files and lines, the test that
  reproduces it, and where a fix could begin. Each lead, with the same, and the test that would reproduce it.
- The suspects you ruled out, each with its reason in a line: the test (with its runs and seeds), or the
  documentation, with the declaration or the section of the specification.
- Every suspect you noticed and did not check, with the sequence you suspect, and why it is left.
- Each place where the code does otherwise than AGENTS.md, docs/invariants.md or the guide says, and each test
  whose name says more than it checks, with the file and line.
Your last message says the branch, the commit and the findings in a few lines.
```

## What the session does with the reports

It fixes no bug, opens none, and brings nothing of a reviewer's branch to `main`.

- Check the copy first. In the reviewer's worktree, `git status --short` shows nothing, and `git diff --stat <the commit
  that the report names> <branch>` names only tests and programs that the reviewer wrote. Where anything else changed,
  the rows whose code changed count as unread: a reviewer reads them again, in a clean copy.
- Read the report from the branch (`git log -1 --format=%B <branch>`), its table first: a row read in part is a gap,
  and the reviewer reads it on the same branch before the session writes its own report.
- Run the reviewer's tests yourself, in a copy, without their `test.failing` mark, and again on the commit of `main` the
  branch was cut from. A test that fails by an error of its own setup, not at its assertion, proves nothing.
- A lead, or a suspect left unchecked, gets the test that would reproduce it, on the reviewer's branch, where a test can
  reach it: one that fails makes it a finding, and one that passes rules it out.
- Write the report as [`docs/reports/`](../../../docs/reports/README.md) says. It holds each finding, each lead, each
  suspect that no test reached, each place where the code does otherwise than a document says, and each test whose name
  says more than it checks. For each suspect ruled out, it says by what: a test, with its runs and seeds, or a
  documentation. The rest of a reviewer's report stays in the commit of its branch, which the session's names.

## What the step that analyses the report does

- A finding is placed first, as the library's or a dependency's (`docs/premises.md`, "Reviews and fixes"): what is
  done of one of a dependency is said there.
- A finding of the library's is an open problem of `ROADMAP.md`, and its test comes to `main` with its `test.failing`
  mark. The step that fixes it follows the rule of fixes
  ([`docs/premises.md`](../../../docs/premises.md#reviews-and-fixes), "Reviews and fixes"), removes the mark and the
  item in one commit, and names the places it checked: `startWith`, the engine's finalizer, `drive`, `rehearse`, and any
  added since.
- A fix or a design the report proposes is read against `docs/rejected.md`; one rejected is added there.
- A suspect ruled out by a test, resting on what Effect or the JavaScript engine does without promising it, is a
  premise, added to `docs/premises.md` with its test. One ruled out by a stable API's documentation is no premise.
- A lead no test can reach yet goes under "Premises that no test reaches yet".
- A place where the code does otherwise than `AGENTS.md`, `docs/invariants.md` or the guide says is a bug of one or the
  other, and so is a test whose name says more than it checks.
- A program that the reviewer wrote to rule a suspect out is read before its branch goes. Where it drew a form of the
  guide that no generator of the search or of a property draws, the form is added to that generator, with its line in
  the test of what the scenarios reach, or is a lead of `ROADMAP.md` that names the branch. A model written apart,
  which fails on a bug put back, is weighed as a property of `main`. The hunt of 22 December 2026 kept none of the
  programs of its engine's session, and its model of the composition saw in 5 histories a bug that the property of
  `main` had never drawn.
- Do not merge the reviewer's branch whole: take what the points above bring to `main`.
