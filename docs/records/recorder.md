# What the recorder of a run is

**Status:** decided on 25 December 2026, as step 172 of [`ROADMAP.md`](../../ROADMAP.md), by a session of Opus 5.6, by
the values of "Deciding" in [`AGENTS.md`](../../AGENTS.md), and read by one that wrote none of it, whose findings are in
it. Each claim is **run**, by a test of `recorder/` on the local branch `spike/recorder-0.13`, or **reasoned**.

A run that dies tells its `ProgramDefect`, and not how it came there. The owner asked, on 24 December 2026, for a
recorder that keeps the messages of a run as data, which a developer plays again, shrinks, and makes a test.

## Decided

**An entry `./recorder` with four functions: `record(program, { limit? })` gives `{ program, session }`,
`sessionCodec(program, schemas)` writes a session as JSON, `replay(program, session)` plays it, and
`shrink(program, session)` finds a shorter part that dies alike.**

- **The engine tells the recorder who sent each message** (**run**, `old-senders.test.ts`), the one that `update` dies
  on too. The first prototype knew an answer by the identity of its message, which a string has not: the click of a
  button was said to be a tick. `record` puts the recorder in a member that a spread of the program keeps, so `start`,
  `Host`, `drive` and `rehearse` need no option.
- **A session starts where the run did, and holds its flags** (**run**). What `Host` tells as the program starts is its
  first step. A recorded program started from another `init` has no session: its replay would start elsewhere, and find
  nothing wrong. `session()` is of the latest start, or of an earlier one that applied a message since, as under
  StrictMode.
- **A session never drops its first steps.** Past `limit`, 10,000 messages by default, there is none. One that began at
  a later state would need the state's schema, and a parent's state does not come back from JSON (**run**): it would
  serve programs without children alone, with two more concepts. 10,000 messages are 1 MB of JSON and 1.5 MB of memory,
  at some 60 ns a message (`bench.ts`).
- **An origin is a place and a name, never a value** (**run**, `reviewed.test.ts`): the step that decided the command and
  its place there, or the place of the key in the state's list, with their tags. On a mended program, whose lists may
  differ, the replay looks for the same tags, of the child that the message names, and gives the message the number of
  the instance it finds. By the place alone, a test passed with the bug still there.
- **A session needs a schema of the messages, of the external ones and of the flags**, and of nothing else. The types of
  the codec refuse one that leaves out a message, or a field of the message itself, down to the messages of children
  (**run**, `codec-types.ts`): `instance` is optional, and would be lost in silence. A field left out deeper is refused
  as the session is written.
- **A replay gives the last state, what each step came to, whether all came to what they did in the run (`alike`), what
  it died of, and the commands with no answer.** A step is `Impossible` where nobody sends its message in this history.
  `subscriptions` is called on each new state, as the engine does, since a mended program makes another history.
  `makeModel` is called on the last alone: a model that nobody read is no death of a run (**run**).
- **A defect that no replay meets**, of a command, a subscription, an option or a renderer, is told by the
  `ProgramDefect`. The replay dies of nothing, `shrink` gives `None`, and a command that died is among those with no
  answer, to run by hand (**run**).
- **A test pins the outcomes** (**run**, `write-test.ts`). `expect(outcomes).toMatchInlineSnapshot()`, after the check
  that nothing died, is written by the first run that passes, so on the mended program. A later change that makes the
  history impossible changes it, and fails. The guide shows the test, and a developer pastes the JSON in it.
- **Shrinking numbers the instances again** (**run**, `given-ids.test.ts`), or every start before the defect stays: 9
  steps in the place of 5. What the run ignored is taken out first, and an answer looks for the command of its own step
  before an equal one.
- **An application hides what users typed by a map over the messages and the flags**, before the codec. A replay on the
  device tells whether the hidden session still serves: `alike`, and dead of the same defect (**run**). Neither alone
  says it, since a model that dies of a text changes the outcome of no step.
- **A session names its format, and one of another is refused**, with a message that says to play it with the version
  that wrote it (**run**, `format.test.ts`).
- **All four are in `./recorder`** (reasoned): hiding needs `replay` in production, a bundler leaves out what is not
  imported, and one concept has one module.

## Limits left

- A run past `limit` has no session: a program told of each frame passes it in some three minutes. `limit` can be raised.
- A program started again from its last state, as the guide's recipe does, is played only where that state is.
- `session()` plays the run once more, to find the places: 1.3 s for 10,000 messages of 500 running children, 0.2 s of
  100 (**run**, by the review).
- A program's own commands of the same tags in one step, or two such keys, are told apart by their place alone, and
  commands that are the same string by their order. A dispatch that names an instance keeps its number in a replay.
- Ids that the parent's own state counts stay as they are, so the list of the examples keeps 7 steps where 5 would do
  (**run**).
- Two defects are alike when their names and messages are. A dispatch is possible in every state, as an outdated click
  is, even where no model showed its message.
