# Parked, not rejected

What is deferred is kept here, with what would reopen it, and is out of [`ROADMAP.md`](../../ROADMAP.md). An item
reopened goes back there; one decided against becomes an entry of the file of what it touches
([`rejected.md`](../rejected.md)).

- **Running only the mutations a diff touches** (`--changed`). Deferred by the owner on 15 November 2026, for the
  parallel run: a change elsewhere can make a check redundant, which such a selection does not run. _Reopen if_ the
  parallel run grows slow again; the whole run stays before a release.
- **Draws a bridge skips by the equality of models** ([`registers.md`](../records/registers.md), "To explore"). Measured
  on 16 and 17 November 2026 in happy-dom, on the bridge of frames since gone: a skip by `Equal` cost about twice the
  drawing it saved, and drawing a thousand rows again about 1 ms. The bridge to snabbdom skips a model that is the very
  one it drew last. _Reopen if_ a browser, or a heavier row, shows drawing an unchanged model to cost more than its
  comparison by `Equal`.
- **A first step that carries events**, so that a parent may raise an event of its own as it starts. Deferred in
  step 79, 25 November 2026, reasoned and not run ([`condition-down.md`](../records/condition-down.md)): with a `tell`
  declared from the state, a child may answer what it is told as it starts with an event, and its parent's handler may
  raise one of the parent's own, which is a `CompositionDefect`, since `init` gives a state and commands alone. To
  carry it, the `init` of every program, `Core.init` and each tool that starts a program would take events, and a
  parent would handle those of the children that it starts. Added later, it turns a defect into a step, and breaks
  nothing. _Reopen if_ a program is found whose child must answer what it is told as it starts with an event that its
  parent passes on.
- **A `key` beside the `flags` of a child**, so that it can start again from equal flags
  ([`kept-children.md`](../records/kept-children.md), "Decided, under the store"). Deferred in step 59, 24 November
  2026, reasoned ([`api-review.md`](../records/api-review.md)): a child's flags are what it starts from, and other flags
  start it again, as another value of `key` does, so a `key` beside them adds a field to `Child` and to `Instance`, a
  test and a mutation, for a use that no program has shown. Added later, it breaks nothing. Until then such a child
  starts again by other flags, or goes back to its first state on an external message. _Reopen if_ a program must start
  a child with flags again from equal flags in one step, and an external message cannot say it: the answers of its
  commands under way must be rejected, as a start rejects them.
- **A declared `tell` that gives several messages**, as a list, or one `tell` for each. Asked by an application on 26
  November 2026 ([`application-report-0.9.md`](../records/application-report-0.9.md), point 2), which told a time and a
  lock as one message made for it. Deferred the same day, reasoned and not run: a declared `tell` is a condition, one
  value that holds in a state and is compared with `Equal`, and a message with a field for each fact says it. A list
  would keep what each child was last told item by item, and say which items a change tells again, for one case.
  _Reopen if_ a child that two parents use must shape its external messages for the declaration of one of them, or a
  child must tell which of two conditions changed and its own state cannot say.
- **A `listening` that reads the children's outputs**, as a parent's own `subscriptions` does since step 95, 26
  November 2026 ([`subscriptions-read-outputs.md`](../records/subscriptions-read-outputs.md)). Deferred the same day,
  reasoned: `listening` is read once every child is in place, so it could, with no order among the children, but every
  option of a declaration reads the parent's own state alone, and no program has asked for it. Added later, it breaks
  nothing. _Reopen if_ a program must run a child's subscriptions only while another child's output says so.
- **A child whose program is loaded as the run goes**, so that a bundler may split its code from its parent's. Deferred
  on 2 December 2026, reasoned, on no report: `child`, `childWhen` and `childById` take the program itself, so the code
  of a parent holds its children's. A declaration that took an effect giving the program would have the library run the
  load, keep a child that is not loaded yet, and tell the parent of a load that failed, which every tool and every
  reading of `children` would learn. Until then an application loads the code before `start`, or runs the piece as a
  program of its own. Added later, it breaks nothing. _Reopen if_ a user's application is too large to load whole before
  its first draw, and the piece to load later must be a child, for what its parent tells it or reads of it. (In full:
  `98c9168`.)
