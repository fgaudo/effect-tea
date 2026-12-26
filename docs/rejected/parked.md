# Parked, not rejected

What is deferred is kept here, with what would reopen it, and is out of [`ROADMAP.md`](../../ROADMAP.md). An item
reopened goes back there; one decided against becomes an entry of the file of what it touches
([`rejected.md`](../rejected.md)).

- **Running only the mutations a diff touches** (`--changed`). Deferred by the owner on 15 November 2026, for the
  parallel run: a change elsewhere can make a check redundant, which such a selection does not run. _Reopen if_ the
  parallel run grows slow again; the whole run stays before a release.
- **Draws a bridge skips by the equality of view models** ([`registers.md`](../records/registers.md), "To explore").
  Measured on 16 and 17 November 2026 in happy-dom, on the bridge of frames since gone: a skip by `Equal` cost about
  twice the drawing it saved, and drawing a thousand rows again about 1 ms. The bridge to snabbdom skips a view model
  that is the very one it drew last. _Reopen if_ a browser, or a heavier row, shows drawing an unchanged view model to
  cost more than its comparison by `Equal`.
- **A child by id that starts again at its id**, as by a key listed beside its flags, `[id, flags, key]`. Deferred on 26
  December 2026, tried on `examples/school`: an id says who a child by id is, and what changes while it is there it
  reads as its `input`, as a piece of work reads the saves of its course. Added later, it breaks nothing. _Reopen if_ a
  program must start a row again in one step, so that the answers of its commands under way are rejected, and another id
  cannot say it.
- **A `listening` that reads the children's outputs**, as a parent's own `subscriptions` does since step 95, 26 November
  2026 ([`subscriptions-read-outputs.md`](../records/subscriptions-read-outputs.md)). Deferred the same day, reasoned:
  `listening` is read once every child is in place, so it could, with no order among the children, but every option of a
  declaration reads the parent's own state and what the parent reads, alone, and no program has asked for it. Added
  later, it breaks nothing. _Reopen if_ a program must run a child's subscriptions only while another child's output
  says so.
- **A child whose program is loaded as the run goes**, so that a bundler may split its code from its parent's. Deferred
  on 2 December 2026, reasoned, on no report: `child`, `childWhen` and `childById` take the program itself, so the code
  of a parent holds its children's. A declaration that took an effect giving the program would have the library run the
  load, keep a child that is not loaded yet, and tell the parent of a load that failed, which every tool and every
  reading of `children` would learn. Until then an application loads the code before `start`, or runs the piece as a
  program of its own. Added later, it breaks nothing. _Reopen if_ a user's application is too large to load whole before
  its first draw, and the piece to load later must be a child, for what its parent tells it or reads of it. (In full:
  `98c9168`.)
- **The bridge to snabbdom, and the recorder, out of this package.** Proposed by an agent on 26 December 2026, for what
  each costs to keep, and left by the owner the same day: not now. _Reopen if_ the owner says so.
