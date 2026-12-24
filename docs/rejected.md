# What was tried or weighed, and rejected

The ideas for the library that were tried or weighed and rejected, so that a proposal reads them before it makes one
again. A change reads the file of each thing that it touches, and no other:

| What it touches                                                               | What it reads                                   |
| ----------------------------------------------------------------------------- | ----------------------------------------------- |
| the engine, or what "Guarantees" promises                                     | [`engine.md`](rejected/engine.md)               |
| how a parent and its children are put together (`src/compose.ts`)             | [`composition.md`](rejected/composition.md)     |
| a testing tool (`src/testing/`)                                               | [`testing-tools.md`](rejected/testing-tools.md) |
| what the package exports: a function, a type, a name, a doc comment           | [`api.md`](rejected/api.md)                     |
| a bridge                                                                      | [`bridges.md`](rejected/bridges.md)             |
| the tests, the search, the mutations, a tool of `tools/`                      | [`checks.md`](rejected/checks.md)               |
| a page of the guide or of the tutorial, the README, the changelog, an example | [`documentation.md`](rejected/documentation.md) |

What is deferred, with what would reopen it, is in [`parked.md`](rejected/parked.md), which a change of the composition
or of what the package exports reads too. Two of its entries are of others: the draws that a bridge skips, and a run of
the mutations that a diff touches.

An entry is some hundred words, in one paragraph where it can: what the idea was, why it was rejected, on what evidence,
and what would reopen it. The evidence is of two kinds: **run**, where code was written and run (spiked, probed,
measured, tried), and the entry names where; and **reasoned**, by reading and argument alone. An entry that says neither
was run where it names a program, a measure or a test of the idea, and is reasoned otherwise. A record that has the full
account is linked, and not repeated. An entry is not a ban: "How a decision is taken and kept", in
[`AGENTS.md`](../AGENTS.md), says what reopens one of each kind.

An idea rejected is added to its file, and taken out of [`ROADMAP.md`](../ROADMAP.md), in the commit that rejects it.
An entry that is moot goes, in the commit that makes it so. On 24 December 2026 this page was cut into these files, the
long entries were shortened, and those that were moot went: `git show 98c9168:docs/rejected.md` has them all as they
were, and an entry that says "In full: `98c9168`" was longer there.
