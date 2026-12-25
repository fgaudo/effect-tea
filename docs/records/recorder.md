# What the recorder of a run is

**Status:** decided on 25 December 2026, as step 172 of [`ROADMAP.md`](../../ROADMAP.md), by a session of Opus 5.6, by
the values of "Deciding" in [`AGENTS.md`](../../AGENTS.md), and read by one that wrote none of it. The owner had a third
judge it the same day, and took its change: past the limit, a session keeps the last messages. Each claim is **run**, by
a test of `recorder/` on the local branch `spike/recorder-0.13`, or **reasoned**. Once it was written, and before a
release, the owner had it judged again: what is marked **changed** below is of that review, and run by the tests of
`src/recorder/`, and what it was before is in [`rejected/api.md`](../rejected/api.md), "The recorder of a run, in other
forms".

A run that dies tells its `ProgramDefect`, and not how it came there. The owner asked, on 24 December 2026, for a
recorder that keeps the messages of a run as data, which a developer plays again, shrinks, and makes a test.

## Decided

**An entry `./recorder` with four functions: `record(program, { limit? })` gives `{ program, session, latest }`,
`sessionCodec(program, schemas)` writes a session as JSON, `replay(program, session)` plays it, and
`shrink(program, session)` finds a shorter part that dies of the same defect.**

- **The engine tells the recorder who sent each message** (**run**, `old-senders.test.ts`), the one that `update` dies
  on too. The first prototype knew an answer by the identity of its message, which a string has not: the click of a
  button was said to be a tick. `record` puts the recorder in a member that a spread of the program keeps, so `start`,
  `Host`, `drive` and `rehearse` need no option.
- **A session starts where the run did while it fits in `limit`, and at a later state past it** (**run**,
  `windowed.test.ts`). It holds at most `limit` messages, 10,000 by default: when full, the older half goes, and the
  state that the rest began in takes the place of the flags. The functions of a program are pure, so a defect that a
  replay meets is met from there too. The start is kept while it fits, since a cause may come before a later state.
  10,000 messages are some 1.2 MB of JSON and 2 MB of memory, at some 60 ns a message (`bench.ts`, `bounce-run.ts`).
- **A parent's codec takes the schemas of each program of the tree**, its own messages and its own state (**changed**,
  `codec.test.ts`). The library writes what it keeps around them, but for the flags or the `key` that each child was
  started from: a replay finds them in the state of its parent. A schema of the state is always asked, since what
  `record` gives may begin at one, and a session says by its `_tag` whether it does.
- **A session is asked for with what the run died of**, `session(died)` (**changed**, `record.test.ts` and
  `bridges/recorder.test.ts`). It took nothing, and was of the latest start: a crash was reported with the session of
  another customer, where React had started the program again, or for a render that it threw away. A `record` for each
  component kept them apart by a rule that nothing checks, and not under `<Activity>`. Two more were weighed: the start
  that died last, told as its run ends, before a layer around it is released, which lets another start in (**run**); and
  a callback that `record` calls at a death, with a site and an entry of its own, which hears of renders that React
  threw away (reasoned). `latest()` is what it was, for a test.
- **What `Host` tells as the program starts is the first step of a session** (**run**, `host.test.tsx`). A recorded
  program started from another `init`, as the guide's recipe starts one again after a crash, has a session that begins
  at that state (`restart.test.ts`), recorded before it was started elsewhere or after (**changed**, `record.test.ts`).
- **An origin is a place and a name, never a value** (**run**, `reviewed.test.ts`): the step that decided the command
  and its place there, or the place of the key in the state's list, with their tags. On a mended program, whose lists
  may differ, the replay looks for the same tags, of the child that the message names, and gives the message the number
  of the instance it finds. By the place alone, a test passed with the bug still there. The answer to a command decided
  before the state that a session begins at has the step 0, and is always possible.
- **A session needs a schema of the messages, of the external ones, of the flags and of the state**, and none of a
  command or of a key. The types of the codec refuse one that leaves out a case or a field of any of them (**changed**,
  `codec.test.ts`). An optional field left out deeper is refused as the session is written.
- **A replay gives the last state, what each step came to, whether all came to what they did in the run (`alike`), what
  it died of, and the commands with no answer.** A step is `Impossible` where nobody sends its message in this history.
  `subscriptions` is called on each new state, as the engine does, since a mended program makes another history.
  `makeModel` is called on the last alone: a model that nobody read is no death of a run (**run**).
- **A defect that no replay meets**, of a command, a subscription, an option or a renderer, is told by the
  `ProgramDefect`. The replay dies of nothing, `shrink` gives `None`, and a command that died is among those with no
  answer, to run by hand (**run**).
- **A test pins the outcomes** (**run**, `write-test.ts`). `expect(outcomes).toMatchInlineSnapshot()`, after the check
  that nothing died, is written by the first run that passes, so on the mended program. A later change that makes the
  history impossible changes it, and fails. The package writes no source of a test: the guide shows the lines that read,
  shrink and print a session, and a test of five lines with the JSON pasted in it, or beside it in a file where it is
  long (**run**, `make-bounce-test.ts`).
- **Shrinking numbers the instances again** (**run**, `given-ids.test.ts`), or every start before the defect stays: 9
  steps in the place of 5. What the run ignored is taken out first, and an answer looks for the command of its own step
  before an equal one.
- **An application hides what users typed by the schema of each text**, which writes it hidden (**changed**,
  `examples/form`). A replay on the device of what it wrote tells whether the hidden session still serves: `alike`, and
  dead of the same defect (**run**). Neither alone says it, since a model that dies of a text changes the outcome of no
  step.
- **A session names its format, and one of another is refused**, with a message that says to play it with the version
  that wrote it (**run**, `format.test.ts`).
- **All four are in `./recorder`** (reasoned): hiding needs `replay` in production, a bundler leaves out what is not
  imported, and one concept has one module.

## Limits left

- Where the cause came before the state that a session begins at, the mended program may die too. On the form, with 60
  deaths for each limit, it did in 60 at a limit of 2, in 2 at 8, and in none at 32 (**run**, `false-deaths.ts`).
- A session that begins at a state plays on a program of the same declarations of children.
- `session` plays the run once more, to find the places: 1.3 s for 10,000 messages of 500 running children, 0.2 s of 100
  (**run**, by the review).
- A program's own commands of the same tags in one step, or two such keys, are told apart by their place alone. A
  dispatch that names an instance keeps its number in a replay.
- Ids that the parent's own state counts stay as they are, so the list of the examples keeps 7 steps where 5 would do
  (**run**).
- An answer of a part takes its own command where the part has it, though the child that asked has gone and an equal
  command of the child that is there would give the same death: the part then keeps a step more, and is still what
  `shrink` promises. Met once in 38,343 random parts (**run**, step 190, `src/recorder/hunt-instance.test.ts` of
  `1037876`). It would take a third play of each try: to be weighed again if users get parts too long to read.
- A replay does not read the keys of the state it begins at where the first step is one that the program was told: the
  run of `Host` never read them, and a session does not say whether `Host` told that step or `tell` did (**run**,
  step 190). It shows only on a mended program whose `subscriptions` dies of that state: the first one, of which the
  program dies at any start, or the one that a session past the `limit` begins at.
- Two defects are the same when their names and messages are. A dispatch is possible in every state, as an outdated
  click is, even where no model showed its message.

## On `examples/bounce`

It sends some 107 messages a second in flight at 60 Hz, and passes the default limit in a minute and a half. `list` with
five stopwatches passes it in 33 minutes, `timer` and `pages` in some three hours (**run** for `bounce` and `list`).
With a double throw planted in it, 9,615 steps shrink to 3, and a death after 95,948 messages to the two throws, from a
state (**run**). A defect that needs the whole flight shrinks from 396 steps to 198: the replay serves, more than the
test.
