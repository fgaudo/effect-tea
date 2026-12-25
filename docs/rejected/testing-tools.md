# The testing tools, rejected

An entry is written, kept and reopened as [`rejected.md`](../rejected.md) says.

- **A step of any number of events or commands in the testing tools**, by a loop in place of `push(...list)` in
  `applyAll` and `rehearse`. Tried on 23 December 2026 (`trial/push.ts` of the local branch `leads-2026-12-23`): on
  Node, a step of 130,000 events fails the test with a `RangeError`, and one of 100,000 does not; on Bun, none of
  200,000 does. No page shows a step near that size, and the test fails in plain sight. _Reopen if_ a user's test meets
  it.
- **One engine under the run and the testing tools, in other forms.** `rehearse` plays on the engine's store alone
  (`Engine.store`), which keeps no job, and each command runs in a fiber of its own, which its `run` forks, awaits and
  alone stops, with the mark (`runFirst` in `testing/rehearse.ts`). Taken in steps 140 and 143, 2 December 2026
  ([`one-engine.md`](../records/one-engine.md), "The form";
  [`tools-on-the-engine.md`](../records/tools-on-the-engine.md), "Alternatives"), after hangs that were each a wait for
  a fiber of the engine's, and then a command that shared the fiber of its scenario. Rejected:
  - **An engine generic in what performs a job, and one transition of `core.ts` for the pure half of a step.** Reasoned:
    the first writes the order of a job again in each tool, and the second is moot with one thunk.
  - **A command run in the fiber of whoever runs the tool.** Spiked, and refuted by `rehearse.test.ts`, "while a command
    runs, it ends interrupted, with no defect, once the command has released what it held": whoever runs a tool
    interrupts it with no mark, which a command takes for the program's. Nor does it help to ask the fiber whether it
    was interrupted, which does not say by whom. _Reopen if_ Effect gives a fiber a way to tell who interrupted it that
    the program cannot forge.
  - **A command run in the fiber of the scenario.** Refuted by `contract.test.ts`, "the fates of a command, in the run
    and in each tool": what the program makes of the command's fiber reaches the scenario, and no stable API takes an
    interruption off a fiber that received it. _Reopen if_ Effect gives one.
  - **A fiber for the scenario too.** Reasoned: it has no reason left once a command has its own. _Reopen if_ a scenario
    must be stopped apart from whoever runs the tool.
  - **The promise of `Rehearsal` narrowed**, so that the program's interruption of its command's fiber ends the scenario
    too. Reasoned: a tool that does otherwise than what it imitates, and that fails a program correct in the run.
    _Reopen if_ a command's own fiber costs a tool what a user's report shows.

  _Reopen the whole if_ a tool needs to run two commands at once, as a test of a program whose commands talk to each
  other through a service would, and a user's report shows it. (In full: `98c9168`.)
- **The scenario of `rehearse` interrupted at a defect, as that of `drive` is.** Reasoned in step 128, 2 December 2026:
  a scenario of `rehearse` is the scheduler of its program. What its own code did between the defect and its
  interruption would be decided by the scheduler of the test, where each call after a defect fails with it, in the order
  that the test wrote. _Reopen if_ a user's scenario goes on after a defect in a way that hides it. (In full:
  `98c9168`.)
- **What the tools do with a step that does nothing** ([`inert-steps.md`](../records/inert-steps.md), "Alternatives"):
  `reject` in `onEvent`, whole (spiked: a child could no longer rely on its own transitions) or only where the child's
  step changed nothing (reasoned); a gate on a child, which would reject its own commands' answers; `Inert` by
  identity (spiked: programs that behave alike judged by how they build their state) or as an option (a check that is
  off finds nothing); and four forms reasoned in an application, 26 October 2026. _Reopen if_ `Inert`, always on and
  by `Equal`, blames a program for a step that does something, or misses one that does nothing.
- **A tool that explores a program from `init`.** Spiked, 14 November 2026 (`5476871` on `spike/explore`), rejected by
  the owner ([`exploration.md`](../records/exploration.md)): one timer is 39,050 states, children multiply them, and on
  the five examples it found nothing their tests should have caught. _Reopen if_ a walk keeps a composed program
  tractable without the test choosing its states, or finds a bug that no test the tools allow finds.
- **A mark on a model's messages, so that a tool finds a reader that forgets one.** Reasoned, 15 November 2026
  ([`boundary.md`](../records/boundary.md)): `Missing` finds such a reader, given a candidate that acts, and the mark
  costs a constructor in every model. _Reopen if_ a reader forgets a fixed message and no test with `Missing` finds it.
- **`rehearse` and `drive` starting from a state given apart**, as `applyAll` does. Reasoned, 15 November 2026: they
  start as `run` does (`rehearse`'s `from` went in 0.8.0), and `{ ...program, init }` starts them elsewhere. _Reopen if_
  a test needs a start that no `init` says.
- **`rehearse` taking the options of `drive`** (`RunOptions`). Reasoned, 16 November 2026, with a second opinion:
  options are how a program runs, `onApplied` and `onIgnored` cannot change what a test checks, and in `rehearse` they
  would add points between a check and its act in the largest tool. _Reopen if_ a test of a program needs what an
  observer is told: then as records of data (`applied`, `ignored`), not callbacks.
- **A tool that plays a flow from a list of messages, each command answered at once.** The package had one until 0.13.0,
  `simulate`, and `rehearse` with `runAll` after each `send` does the same: tried on 24 December 2026
  (`examples/flow.test.ts` of the local branch `trials-2026-12-24`), the two ended alike on 3000 random flows of two
  examples. What was lost is the list of the messages applied, and a flow of a program that has no `makeModel`, or keys
  and no `listen`. It was one of four ways to play a program, which a trial of the library took time to tell apart, and
  neither of two trials used it (value 3). _Reopen if_ a user's test needs what a rehearsal cannot say.
- **A list of what a step told, in what the testing tools give.** Reasoned, 26 November 2026, in step 93
  ([`application-report-0.9.md`](../records/application-report-0.9.md), point 6): a parent's `tell` is taken by the
  `update` that `make` composes, and leaves it as the child's state and commands, which a test reads where it reads the
  rest of the step ("Testing"). A list would be a fourth thing that each tool gives, made by the composed `update`
  beside the step that the engine takes (values 3 and 5), and would tie a test of the parent to the messages it sends
  rather than to what they did. _Reopen if_ what a child is told can leave nothing in its state or its commands that a
  test reads, or a test must tell apart two messages told that leave the same state.
- **`stateOf` refusing a state given that being told would change**, in place of telling each child once it is in the
  state given for it. Reasoned, 26 November 2026, in step 93: the check would rest on a child's `external` leaving an
  equal state when it is told again what its state holds, a premise of each program and false of one that counts what
  it is told, and on comparing states by `Equal`. Telling the child as a start does keeps "A child was last told what
  its parent's state gives" by construction, and a rule of the guide asking a test for such states was the last rung
  (value 2). _Reopen if_ a test must hold a child in a state that its declared `tell` would change.
- **A message that `hear` gives and `update` rejects failing the test**, as one that `send` gives does. Reasoned, 2
  December 2026: `hear` stands for a subscription, and a message that arrives while its key is still listed, and no
  longer applies, is an order owed to a program of the guide, which `rehearse` alone puts between commands. A wrong
  message given to `hear` exposes a test to its own bug only, and is listed in `ignored` (value 2). It was so in 0.11.0
  too, and to take it back would break a tested promise. _Reopen if_ a user's test passes on a `hear` that `update`
  rejected by mistake. (In full: `98c9168`.)
- **A wait of `drive` on an event**, which ends where a command's answer raises one and leaves the very same state, as
  no wait does. Reasoned, 25 December 2026: a program whose command ends shows it in its state, or it would show the
  work under way still, `send` and `tell` return with their events listed, and `rehearse` plays an answer by hand. A
  second kind of wait is a concept more (value 3). _Reopen if_ a user's test has to wait for such an event.
- **A rehearsal that runs a subscription**, and a `hearNext` that waits for its next message, as until step 135, 2
  December 2026. Run: the hangs of steps 128 and 132 were each a wait, for the release of a key taken away, that was
  there only because a rehearsal ran a subscription. What went with it, a test that runs a subscription while it decides
  when each of its messages is heard, no example needs: `hear` gives the messages, the channel of `listen(key)` is run
  with Effect, and `drive` runs both. _Reopen if_ a user's test needs the three at once. (In full: `98c9168`,
  "`rehearse`, owning what the test starts".)
