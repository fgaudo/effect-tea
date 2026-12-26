# The checks, rejected

An entry is written, kept and reopened as [`rejected.md`](../rejected.md) says.

- **A tool that keeps the table of the functions a user gives** ([`given-functions.md`](../records/given-functions.md)).
  Decided against in step 57, 24 November 2026: the record is history, and what it found is in the guide. _Reopen if_
  an export is found that no page of the guide says how it is called.
- **An audit that mends what it finds**, as `premise-review`, `promise-reading` and `guide-reader` had it until 25
  December 2026: the session that gathered the reports also weighed them, fixed the bugs and changed the promises, in
  one commit. Undone by the owner. Before 0.13.1 that session chose and wrote its fixes in the eleven minutes after the
  last report, at the effort of a review. The owner doubted it, and the two hardest choices, one of the API and one of
  the engine, came out otherwise at a higher effort. An audit now writes a report, and a step at the level that the
  owner names decides ([`reports/`](../reports/README.md)). _Reopen if_ the owner asks for it.
- **A framework of mutation testing (StrykerJS), or a run of mutants made by a rule before each release.** Reasoned, 15
  November 2026: a score is no promise that a named check has a named killer, the mutants equivalent over Effect would
  each be read by hand, and Stryker has no runner for `bun:test`. A rule was run once over the engine's files, on 23
  December 2026: of 1273 mutants 186 survived, of which 11 broke a promise or an invariant that no test held, each with
  a test and a mutation since. It found no bug, and took far longer to read than to run: a check gets its mutation as it
  is written (`change-engine`). _Reopen if_ a bug of these files is met, and such a mutant, run on the code before its
  fix, would have survived where the bug was. (In full: `98c9168`.)
- **Windows of absence awaited under the scheduler of the tests** (`idle`). Reasoned, 16 November 2026, with a second
  opinion: no test of a check runs under that scheduler, which then rested on a reading of `runLoop`, and since step
  129 reads none. The windows with a witness are awaited, and the runner runs again alone a killer that passed.
  _Reopen if_ a window lets a mutant survive on a run alone.
- **The guide tied to the inference matrix**, each item of "What does not compile" naming a `Violation`. Reasoned, 23
  November 2026, with a second opinion that ran 40 mutations: about 6 of 13 items have no `Violation`, and the CI would
  check names against a matrix it never runs. The mutations of the types named the items instead (`refuses`), until
  the lists of "Composition" and of "Anatomy of a program" went to the doc comments, on 25 November 2026: no list of
  the guide is left to name. _Reopen if_ the matrix runs in the CI, or the guide gathers every refusal in one list.
- **A mutation for each check of the types** of `program.ts` and `compose.ts`, killed by a test of the types under
  `tsc`. Kept from step 44, of 23 November 2026, and taken out by the owner on 26 November: 64 mutations in 875 lines,
  each a text of the types to keep in step with every change of them, and a second half of the runner, to show that a
  check has a test, which the test shows as it is written: an `@ts-expect-error` fails once nothing is refused under
  it. What is lost is the proof, at every run, that no check has lost its test. Reasoned; the list is in the history,
  at the commit before this entry. _Reopen if_ a check of the types is found removed with no test of the types failing.
- **The boundary of the testing tools in other forms**: a list of the names of `core.ts` and `shell.ts` refused to
  `src/testing/`; the two files refused whole, with what it takes of them exported again; a script that reads the uses;
  and `no-restricted-properties` on `Core.arrive`. Weighed in step 54, 25 November 2026. A list of refused names holds
  only what it names. The others make a second door to the pure pieces, a tool to keep, or a check that a named import
  escapes. The tools take the names of an allow-list (`.oxlintrc.json`), so a new name is an edit of the boundary.
  _Reopen if_ a tool is found to name a value by another function, or oxlint merges the options of a rule across
  overrides. (In full: `98c9168`.)
- **What would have kept out the bugs of the hunt of 27 November 2026, in four forms**:
  - **An axis of names in the inference matrix**, and a rule of review for each `& string` over keys. Reasoned: names
    cross no other axis, the matrix runs by hand and not in the CI, and the children's names have one door,
    `withChildren`. A table of names in the test of the types was taken. _Reopen if_ a type over keys takes them through
    another door.
  - **oxlint's `oxc/no-accumulating-spread`**, against the lists copied at each message. Run on the three sites as they
    were before the fix, it reports none of them. _Reopen if_ a quadratic cost is found in a form the rule sees.
  - **A hunt for bugs as a procedure of its own, before each release.** `premise-review` is one already. Reopened on 22
    December 2026, by eleven bugs that a hunt found and a review had missed: `premise-review` now has a reviewer for
    each of five areas, the composition and the examples among them, and keeps the programs that they write. Met again
    on 23 December 2026, as the hunt of `154e21c` found older bugs of the examples that the five areas of `a187bd1` had
    read, and left as it is by the owner the day after. _Reopen if_ a later review of the five areas misses a bug that a
    reader with another brief then finds.
  - **A test of the time that `applyAll` and `rehearse` take**, given N and then 2N messages. Reasoned: such a test
    holds only the sites it drives, and costs tens of thousands of messages at each run, to read a ratio that the
    machine's load moves (value 7). _Reopen if_ a cost that grows with no need comes back at a site whose comment says
    why, or a user meets one. (In full: `98c9168`.)
- **A benchmark in the CI.** Reasoned, 26 December 2026: the times of a CI machine vary, so only a count could fail
  there, and tests count already how often a view model is made, which lists are reconciled and which keys are made
  anew. _Reopen if_ a cost that grows with no need comes back where no test counts it.
- **More forms of the guide in the random histories** than the suite and the search draw. Tried on 23 December 2026 (the
  local branch `leads-2026-12-23`): the search with commands in `init`, answers at once, slow acquires, and a key that
  its own message takes away finds nothing on four seeds, and a model of the composition that draws every form of a
  declaration nothing in some 80,000 histories. Weighed again on 26 December, for the programs of the hunt of the day
  before: of the run (`528806f`), the testing tools (`870d896`), and the recorder (`1037876`), under `Host` too
  (`f99e27e`). What it found has tests, and more to draw is more to keep (value 7). Nor did `compose.ts`, rewritten for
  `input`, fail in 60,000 histories of the three kinds of children (`f08be35`). Few scenarios check that no answer is
  lost, but twelve tests do. _Reopen if_ a bug is found in a form that the histories do not draw: that form is then
  drawn. (In full: `98c9168`, and `ROADMAP.md` of `7c660e2`.)
- **A scheduler of the tests that reads Effect's loop**, by `currentOpCount`, as the one before step 129 did. Spiked, 2
  December 2026: Effect 4.2.0 asks the scheduler less often (Effect-TS/effect#11051), and two of the rules it read fell.
  The scheduler of today asks the strategy each time a fiber asks `shouldYield`, and reads nothing of a task. It found
  each of six bugs put back by their mutations as often as the other or more, and raised no false alarm. A task named by
  the fiber that scheduled it lost a case that the search counts, so a task names none. _Reopen if_ a search under a
  scheduler that reads the loop finds a bug that this one misses. (In full: `98c9168`.)
- **States with children by id that `toEqual` compares.** Reasoned, 23 December 2026: Effect keeps a hash in the nodes
  of a `HashMap` once `Equal` has compared it, and `toEqual` reads it. A comparison of the testing tools' own, which
  does not hash, is a second `Equal`. A container of the library's own for the children compares ids by value again.
  `expect.addEqualityTesters` does not exist in Bun. Taken: "Testing" says to compare such a state with `Equal.equals`,
  and so a value that holds a `BigDecimal` or a `Chunk`, in which Effect keeps what it has computed too (the hunt of 24
  December 2026). A comparison of the tools' own would not mend those: an `input` that gives a price is compared as a
  child is drawn. _Reopen if_ Bun registers equality testers, or Effect keeps these where `toEqual` does not read them.
- **Random histories of `Host` under React's own scheduler, as a property of the suite**
  (`bridges/review-react-wide.test.ts` of the local branch `step-190-prototypes`). Tried on 25 December 2026. On the
  bridge before step 191, 18 of 1000 histories fail, and 5 of them alone show the page of error in the place of a new
  start. A history takes 50 ms, since it waits for React: five seconds of them would miss that bug six times of ten, and
  ten are a third of the suite's time. On the bridge of that step none of 3000 fails. What they found is held by
  `bridges/react-scheduler.test.ts`. Left out with them are the cases that a reviewer wrote by hand
  (`bridges/review-react-cases.test.ts` of `3708dc3`, on the local branch `claude/hunt4-react-6b45ad`): nine of the 51
  failed on that bridge, all by the same bug, and none does now. _Reopen if_ a bug is met in what `Host` still reads
  once its effect has ended.
