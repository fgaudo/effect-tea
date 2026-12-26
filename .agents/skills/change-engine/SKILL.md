---
name: change-engine
description: How a change of the engine of @fgaudo/effect-tea or of a testing tool is made: the invariants and the premises to read first, what to list before writing it, the deterministic test and the mutation a check leaves, how a lead of the search of interleavings is weighed, and the checks to run. Use before changing src/core.ts, shell.ts, engine.ts, run.ts, compose.ts, standalone.ts, dispatch.ts, log.ts, recording.ts or anything under src/testing/, their tests, tools/mutations/ or test/scheduled.test_scheduler.ts.
---

# Change the engine or a testing tool

The engine is `core.ts`, `shell.ts`, `engine.ts`, `run.ts`, `compose.ts`, `standalone.ts`, `dispatch.ts`, `log.ts` and
`recording.ts`;
the testing tools are `src/testing/`. How the engine keeps each guarantee is
[`docs/invariants.md`](../../../docs/invariants.md), and what it rests on
[`docs/premises.md`](../../../docs/premises.md).

## Before the change

1. Read `docs/invariants.md` whole, the rule of `docs/premises.md` and the premises of what the change touches (by the
   names they cite), and what was rejected of it: [`docs/rejected/engine.md`](../../../docs/rejected/engine.md) for the
   engine, [`docs/rejected/composition.md`](../../../docs/rejected/composition.md) and
   [`docs/rejected/parked.md`](../../../docs/rejected/parked.md) for `compose.ts`,
   [`docs/rejected/testing-tools.md`](../../../docs/rejected/testing-tools.md) for a testing tool, and
   [`docs/rejected/checks.md`](../../../docs/rejected/checks.md) for the search, its scheduler or the mutations. A
   design listed there is proposed again only as `AGENTS.md` says ("How a decision is taken and kept").
2. List the premises the change rests on. Each is checked before the change is written, as `docs/premises.md` says.
3. List the points where another fiber can run between a check and the act it guards (`docs/invariants.md`, "A check of
   what another fiber may change, and the act it guards, are one thunk"). Each leaves a test that fails without the
   check, deterministic, of the core or with a gate, and a mutation that takes the check out. List the entries that the
   change adds or alters too, each against every cell of the table of the actors (`docs/invariants.md`, "Who may act,
   and when"; [`docs/invariants/actors.md`](../../../docs/invariants/actors.md) has the tests of each): an entry made
   during a step keeps the property of a step, and a cell that the change opens gets a generator of the search, or a row
   of `contract.test.ts`.
4. A tool that plays a program runs it on the engine: it decides at most when a command runs, when a subscription's
   message is heard and what fails the test, and makes no step, no scope of a subscription or a command, and no site of
   a defect (`docs/invariants.md`, "The testing tools behave like the engine").

## Tests

Each kind of test (`AGENTS.md`, "Tests") lies in one place: the pure pieces in the test file of their module
(`compose.test.ts` holds those of a `Step`); the composition against a model of it written apart, over random
histories, in `src/composition.test.ts`, whose model says of an order what the doc comments and the guide say, and no
more; the search in `src/interleaving.test.ts`; the contracts in
`src/testing/contract.test.ts`; the boundary of the run in `run.test.ts`, `engine.test.ts` and `start.test.ts`, of a
tool in its own file of `src/testing/`, of a premise in `test/premises.test.ts`, of the scheduler of the tests in
`test/scheduled.test.ts`, and of the memory guard in `test/memory-guard.test.ts`; the types beside the tests of their
function. A test that needs more of `bun:test` on Node adds it to `test/node/bun-test.test_shim.ts`, and one that asks
for a collection calls `test/gc.test_helper.ts`, never `Bun.gc`. One that reads the heap is a `heapTest` of that file,
which runs it in a process of its own. See each new test fail without what it checks, and name the premises listed and
the tests seen to fail in the report of the change.

A property of the search sits in the `describe` named by the bold title, without its final period, of the item of
"What you can rely on" that it checks, and `bun run comments` fails on a `describe` named by no item. A property that
would check two items is two properties.

### Mutations

Each check an invariant rests on has a mutation in `tools/mutations/mutations.ts` that takes it out, with the tests
that must fail under it (`bun run mutations`, or `--jobs=<n>`). So has every site of `diesIn`, `scopedIn` and
`recordThrown`, in the engine and in each tool. A new check adds its mutation; a test renamed or removed, or code
rewritten, updates the list, which the script refuses otherwise. `--discover <name>` lists every test that fails under
one, and the files that the memory guard ends under it ("ran away"): such a file is fixed to fail instead, as a
listener that stops once done. After a change that rewrites code without changing what it does (a format, a rename),
the list is rewritten to match, and `--against=<rev>`, with the commit before, fails on a mutation that no longer
changes the same code.

A killer fails alone, not only beside the others of its file. A property of fast-check is a killer only when it fails
under the mutation on each of a hundred runs, which the script does not check. A form the structure rules out (a
second read of `pending` apart from `Ledger.take`) has no mutation, and is held by the test of the transition that
rules it out (`ledger.test.ts`, `core.test.ts`). A region nothing may interrupt is no such form: whoever runs the
program may interrupt at any yield of the scheduler around it, so a mutation that takes the region out is killed by a
test that interrupts at each yield, a row of the sweep of `contract.test.ts`, unless what it keeps shows only in an
order the guide leaves unspecified (`docs/invariants.md`).

A mutation of the engine whose check holds a part of an item of the guide's "What you can rely on" names that item in
its `guarantees`, by its bold title without its final period; one of a tool or a bridge names none. `bun run comments`
fails on a title the list lacks and on an item no mutation names, and `bun run guarantees` prints the index. It is a
tripwire: an item reworded, or given a sentence, is weighed by hand, for which check holds it and which test fails
without it.

A check of the types has no mutation (`docs/rejected/checks.md`): its test of the types refuses what it refuses,
written as a user writes, and is seen to fail without the check, once, as the test is written. What the checks refuse
is in the doc comments of `program.ts` and `compose.ts`, and no list of the guide names it.

### A lead of the search

`bun run interleavings` searches from a seed drawn on each run, under `test/scheduled.test_scheduler.ts`, and so is a
lead checked. That scheduler rests on what Effect's `Scheduler` documents alone: it answers `shouldYield` as its
strategy says, each time a fiber asks, and runs the oldest task first. Effect resumes a fiber where it does, on the
stack of whoever wakes it, which a stop inside a step needs, and a fiber made to yield there gives that stack back,
which reaches the orders of a fiber resumed later. So a failure of the search is an order that a scheduler given to
Effect may give: a finding. `INTERLEAVINGS_SEED` runs from a seed, and `INTERLEAVINGS_RUNS` at least that many runs of
each property, and a search that checks a lead or a change names them. A finding goes in `ROADMAP.md` with its seed and
path until a fix leaves a deterministic test of it.

A bug that the search did not find, met by a review, a user or a test written by hand, is fixed by the rule of fixes
([`docs/premises.md`](../../../docs/premises.md#reviews-and-fixes), "Reviews and fixes").

## In the same commit

- `docs/invariants.md`, or the page beside it, where the change alters how an invariant is kept, and `docs/premises.md`
  where it adds, drops or moves a premise.
- Where a promise changes, the place that holds it: "Guarantees", the doc comment of the export, or the rule of a page
  of the guide (`AGENTS.md`, "Three places say what the library does").
- A changelog entry, where a consumer can notice the change ([`release`](../release/SKILL.md)).

## Checks

`bun run typecheck`, `bun run lint`, `bun run test`, `bun run test:node` and `bun run interleavings`;
`bun run mutations` after a change of a file it mutates.
