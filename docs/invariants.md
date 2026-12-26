# Invariants the engine keeps

The guide's "Guarantees" says what a user may rely on. This page says how the engine keeps it, and what a change must
not undo. The tests of each check are those its mutation names in `tools/mutations/mutations.ts`, which the runner
checks (`bun run guarantees` prints them by item of "What you can rely on"); a check with no mutation says here why.
What the invariants rest on of Effect and of the JavaScript engine is in [`premises.md`](premises.md).

A change of the engine or of a testing tool reads this page whole. Two pages beside it are read by what a change
touches:

- [`invariants/bridges.md`](invariants/bridges.md), what the bridges keep: a change of a bridge reads it, with "A step,
  and who may enter it" here.
- [`invariants/actors.md`](invariants/actors.md), what reaches each cell of the table of "Who may act, and when": a
  change that adds or alters an entry of the engine reads the cells of that entry.

## What a program may rely on

- **`update` is pure and called freely.** Tests call it more than once per message (`dispatchViolations` sends each
  one twice): never assume it runs once per message.
- **Messages are applied one at a time, in the order they were sent, each in the call that sends it.** One synchronous
  thunk applies each (`applyOne` in `engine.ts`), once `apply` has checked that the engine still applies: the check of
  the message's start, `update`, the option that hears it, the new state and its keys. A message sent during it waits in
  `pending` until it is done (`apply`). The thunk calls code that is not the engine's, which may call the engine back:
  what makes the step whole is that `applying` keeps every other writer of `current` and of `active` out ("A step, and
  who may enter it").
  - The subscriptions a step stops and starts, and the commands it starts, are a job. The jobs of a call are offered
    once the outermost `apply` returns, to one fiber of effects, which takes them from an unbounded queue one at a time,
    in the order of the states (`perform`). A step that stops, starts and commands nothing makes no job (`queue`). A
    message sent before the effects start is applied all the same, and its job waits for them (`effects`). The engine's
    fiber of effects applies no message of its own, and starts a step's commands only in its job. A message is still
    applied on its stack by a fiber that a job starts or resumes there, as a subscription that sends as it starts. Such
    a message is applied whole, and its job offered after the one under way.
  - The listeners are told once the state is current, before the events, over a copy of the listeners, each only while
    it is still among them (`tell`): one stopped during a notice is not told of it, and one added is told from the next,
    so a listener that adds another on every notice cannot loop. That they are told after the job is made and the keys
    reconciled is no promise, and has no mutation.
  - Whoever starts a program is its parent. What it tells is a message whose source is `Parent`, which `external`
    answers in the place of `update` (`applyOne`), and is a message in all else. The events of a step are given to its
    `onEvent` as the last of the step, in order (`raise`), so a step that leaves the very same state raises its own, and
    one stopped by a defect before its state is current raises none. One that throws is a defect in `'onEvent'`, and the
    others are still heard, as the other listeners are. The engine keeps no promise that `onEvent` returns.
- **`reject` means one thing: the message does not apply in the state.** The run ignores every rejection, and whether
  the view sends only what applies is for the tests. Never add a runtime check of the view model against `update`, nor a
  way for a view model to ask `update` what it accepts: the two are derivations of the state that tests check against
  each other, and a view model that asked would make a wrong rejection a control that silently disappears. A `defect` is
  only for a message the state and the engine together rule out: an example never dies on a message of its view, nor on
  an event raised for one.
- **A parent and its children talk only through external messages, events and outputs**, so that `reject` means the
  same everywhere.
  - A child answers an external message in its `external`, which returns a step, never a rejection. A parent that
    tells one to a child not there once its step is reconciled breaks what it declared: a `CompositionDefect`, as every
    such break is (`defectAt` in `compose.ts`), so that reports group them and name the child.
  - A parent is not given its children's states: the library keeps them beside its own, in the composed program's state
    ([`kept-children.md`](records/kept-children.md)). So only a child's own `update` and `external` change its state,
    and a parent reads only its `output`, a pure function of its state, of the children of the moment (`outputsOf`): of
    before the step in `update` and `external`, as the child's step and the handlers of its earlier events left them in
    a handler of `onEvent`, of the state given in `makeViewModel`, `output` and `subscriptions`.
  - What a parent tells is data of its step, `tell`, given to the children once the step's state is reconciled, in
    order, each to its end (`ownStep`). An item bound to an instance that an earlier item dropped or started again is
    told nothing.
  - What the `input` of a declaration gives is asked for as a child is given it, from the own state as it is then, and
    no state keeps it. A call asks it once of each own state and each value that the parent reads (`Under` in
    `compose.ts`), for all the children of the name, and only where one is there, as `key` and `listening` are.
  - A parent that reads a value is settled under each. Once a step of its parent's own is reconciled, and before what
    the step lists in `tell` is told, a child that is a parent too, and reads another value than before the step, has
    its own children reconciled under it, at every level below (`settleBelow`, `settle`). One that the step started is
    left as it is: it never had the value of before. So each child in a state is settled under what that state gives it,
    and in one of `stateOf`, which settles the states given (`placer`). A child settled raises no event: only the
    commands of the children that it starts come of it. Its `init` is made under the value too (`startUnder`), and one
    given elsewhere, whose state may be of another value, is settled as it starts.
  - Whoever starts a program has no value to give it, so one that reads is started as `standalone` makes it
    (`standalone.ts`): the value is a field of its state, and another is an external message, which settles it. The
    engine, the run and the testing tools know nothing of a value.
  - The types enforce what a parent declares: `runCommand` exactly when it has commands of its own, `onEvent` exactly
    when a child has events, `external` exactly when it names external messages, a `tell` only with what the child's
    `external` takes, an `input` exactly when the child names one, own subscriptions and commands that send only the
    parent's own messages (`RunCommandOf`), and no own message or command named like a child. The events
    of a step that no type names are `unknown`, read as `never` (`Items` in `program.ts`), so that they open none of
    these checks.
- **The children are those the parent's own state lists, and an answer reaches the instance that asked for it, or is
  rejected.** After each step of the parent's own code (`init`, `update`, `external`, a handler of `onEvent`), the
  library starts each child the own state lists anew, with its first commands, drops each it no longer lists, and
  starts again one alone whose key differs by `Equal` (`reconcile` in `compose.ts`). A first step runs no child's
  `external`, and no `onEvent` of the parent's. So the state stays the fold of `update` over the messages, and the
  engine and the tools know nothing of children.
  - Each start has a number, counted in the state (`starts`), which the child's lifted commands, answers and keys
    carry. A message whose number is not that of the child there is rejected, so a child closed and opened again, or
    started again in one step, never gets the answer of the one before. A message of a view carries the number that
    its dispatch was given (`forwardTo`), which `makeViewModel` reads from the instance (`children.X.instance`), and is
    rejected by that same check; one that carries none names the place alone.
  - Children by id whose `ids`, or `flags`, gives the same listing for the own states before and after are not
    reconciled: the very same object, or two arrays of the very same ids in one order, whatever their flags, which are
    read as a child starts (`sameListing`). `ids` is pure, so it lists, for the own state and the value of before, the
    children that these left. An id listed twice is a `CompositionDefect`.
- **A dispatch is a function, and needs no services**: it applies its message on its caller's stack, and records what
  the program throws there (`attempt` and `recordThrown` in `engine.ts`, `record` of `Deaths` in `shell.ts`), never
  throwing it to the caller, whose fiber would take it for its own. No fiber is made for a message nor for a defect, so
  a renderer calls it from a plain callback, and effect code wraps it in `Effect.sync`.
  - The queue of the jobs is unbounded, offered with `Queue.offerAllUnsafe`, which never waits: a bounded one would
    refuse a job, and lose the effects of its step.
  - A dispatch sent once the end has stopped the engine applies nothing, and throws nothing.
  - What the loop of `apply` meets thrown outside the program's functions, by the engine or by what `recordThrown` reads
    of a message, its `catch` records as it is, after the defect it was saying, and the run dies of it. The `finally`
    of the outermost call (`enter` in `engine.ts`) resets `applying` and does what the call owes; nothing that is called
    there throws, so that it is a `finally` has no mutation, only what it does.
- **A subscription never ends in silence**: its end value is a message (or `never`). An ended subscription keeps its
  key among the active ones until the key goes away and comes back: never restart it automatically, which would loop
  on one that ends at once. What the end of a stream means is the caller's decision, and the type asks for it
  (`Channel.mapDone`).
- **Subscriptions are reconciled by key**: a new key starts, a kept key runs on, a gone key interrupts.
  - The keys are reconciled in the thunk that makes the state (`Core.reconcile` in `applyOne`), so the engine's keys
    are the current state's, while the fibers that run are those the fiber of effects has reached: the two diverge by
    design. The gone keys of a job are interrupted together, and awaited before any start of that job or a later one
    (`perform`). That they are interrupted together is no promise, and the engine's to keep: the stops of a job cost
    its longest release, not the sum of them. `reconcile` counts the starts of the active keys it finds, not the keys
    listed, so a key listed twice starts once and hides no key that went away.
  - A subscription is made from its key alone, by `listen`, which the fiber of its start calls: a defect of `listen` is
    the subscription's, with its key. A parent lifts its children's keys under their names, and its `listen` lifts a
    child's subscription once for each start.
  - Each start has a generation that its messages carry: a message whose key is gone, or came back with a new start, is
    dropped before `update`, though the fiber of effects has not stopped or started it yet. Such a start is still
    started, and dropped by its start: never skip it in the fiber of effects, which would check from another fiber what
    the thunk changes. `rehearse` never gives the engine such a message: `hear` finds its key in the current state, in
    the thunk that applies its message.
  - Keys and their `Equal` and `Hash` are the program's: the run compares the keys only as it makes a state
    (`Core.reconcile`), and from there on knows a start by its generation, in every register of a start: the messages it
    sends, and the fiber the engine keeps for it. A `FiberMap` keyed by the keys would call the program's `Equal` and
    `Hash` again at each `get` and `run`, for what the generation says already
    ([`rejected/engine.md`](rejected/engine.md), "The fibers of the subscriptions kept by their key").
- **Commands are data; only `runCommand` runs them.** Never let a command carry its effect, or a description kept in
  step with one: a test and `onApplied` read the command itself.
- **Commands cannot be cancelled**, a choice of design.
- **Each command and each subscription has a scope of its own** (`scopedIn`; a command's closes before its answer is
  applied), in the run and in the tools that run them. Never let them acquire into the run's scope: what they hold
  would outlive them, and be released before their fibers are interrupted.
- **A view model is made only when it is read**: `app.viewModel()` makes the view model of the current state, kept in
  one slot (`last` in `run.ts`), a view model that failed included, so a second read of the same state gives the very
  same view model, or throws the very same defect, recorded once. It is made in a call of the engine (`enter`), so a
  defect recorded there ends the run only once the slot holds it. The first listener of the engine, added before the
  handle is given, empties the slot at each new state, so no read finds the view model of the state before, and the slot
  needs no check of the state it was made of. Never make a view model in the thunk: a view model nobody reads would cost
  every message.
  - A parent keeps its own state when a child's step leaves the child's as it is, so the very same state has the very
    same view model. The bridge to snabbdom draws no view model that is the very one it drew last.
  - `rehearse` and `drive` read the view model of each new state in a listener, and the first whatever the first keys
    did, by one function (`readEach` in `run.ts`), so a defect of `makeViewModel` ends each as it ends the run, and a
    later view model's defect never cuts its step short.
- **`onApplied` and `onIgnored` are given no dispatch, and return nothing**: functions of whoever runs the program,
  called in the thunk as `update` is (`attempt` in `applyOne`), whose types refuse a value, an effect or a promise
  among them. They hear each accepted, or rejected, message in order, with where it came from, before the new state is
  current. They return nothing, so nothing holds a step: a release holds the fiber of effects alone, as `gate` in
  `test/gate.test_helper.ts` does in a test. They are no functions of the program, and nothing keeps one pure: what it
  does as it hears, as the guide's offers a step to a queue and a test's completes a `Deferred`, it does as a callback
  of a step ("A step, and who may enter it"). A defect in one stops the step, and one of `onApplied` leaves the state
  as it was. Neither hears a message dropped before `update`: that is the engine's.
- **A recorder hears what the program was given, whoever started it** (`recording.ts`): a member of the program that a
  spread keeps, read as the program starts (`partsOf` in `run.ts`), so by the run, by `Host` and by each tool alike. It
  is told of each start, one whose `init` threw too, then of each message in its thunk, before the options, which may
  stop the step (`applyOne`): the one that `update` dies on too, and none that is dropped. It is told of each defect as
  the register has it, before what waits on a death wakes (`heard` in `shell.ts`): so whoever is given a defect finds
  the session of the run that died of it. It alone hears which command an answer is of: each that a step decides is an
  object of its own (`Decided` in `core.ts`), which is the source of its answer, and so two equal commands are two. It
  is the library's own code, throws nothing and sends nothing, so it has no site and no entry.
  - A program was started elsewhere where its `init` is not the one that `make` gave it, which a spread keeps apart
    (`madeKey`), recorded before or after: `partsOf` compares them (`isOwn`).
  - It is told the pieces of the program started apart from its `init` (`Pieces`). What `standalone` makes of a recorded
    one keeps the recorder, and says the children of the one that reads (`insideKey`), which a replay finds there.
  - A replay (`src/recorder/`), of a session or of a part that `shrink` tries, makes no run: it calls the pure
    functions, and knows a child's command or key by the names that its parent says (`childrenKey` in `compose.ts`).
  - The JSON of a session leaves out the `key` of each `Instance`: once a step is taken it is equal to what the own
    state gives, with the value that the parent reads (`reconcile`), and a replay asks them for it (`keyed` in
    `recorder/replay.ts`). The children by id stay in the order of the map.
- **The run writes no log of its own.** What the program logs is its own. Where the library names a message, in the
  `on` of a defect and in what the tools say, it names it by its tags alone (`describeByTag` in `log.ts`): a wrapped
  `message` or `command` is followed only when it is itself tagged, since a program's own field may hold data.
- **Defects always die, and the run dies with them.** Nothing in the library may retry, swallow, log or turn them into
  messages: reporting is the job of whoever runs the program.
  - A fiber of the program dies when its effect ends with a defect. What the program wraps around its own code runs
    first, and may still catch it, so never learn of a defect earlier (a `Supervisor`, a look at a fiber's state). What
    it acquires in the scope the library gives it is released after.
  - Where the engine knows where a defect happened, it wraps each defect of the cause in a `ProgramDefect` that holds it
    as its `cause` and says where (`diesIn` in `shell.ts`); what a function throws in the thunk is wrapped alike
    (`recordThrown`, over `Core.wrapDefects`), and so is what `makeViewModel` throws as the view model is read
    (`viewModelOf` in `run.ts`). Every site, a `diesIn`, a `scopedIn` or a `recordThrown`, in the
    engine and in each tool, has a mutation that takes it out or gives it another site, and one that drops the key or
    the message it names: where is what a report groups defects by.
  - The run stops each fiber of the program with a mark of its own, made anew for each stop, which names the fiber it
    stops (`stopping` in `shell.ts`, `Stopped` in `core.ts`). `diesIn` takes an interruption for the run's stop of its
    fiber only with a mark that names that fiber, read from the cause alone, with no question to Effect of what the
    fiber received (`dying`). An id alone the program can make too (`FiberMap`, `FiberSet` and `FiberHandle` interrupt
    as the fiber -1, and `Cause.interruptors` gives a fiber the id of its interrupter), and a mark that the program
    finds says whose stop it was: on a reason that reaches another fiber, which joined that one or was interrupted with
    its annotations, it is the program's. An interruption that the program makes in a fiber as the run stops it, with
    the fiber's mark or without, the guide leaves unspecified: the engine takes it as it finds it, and no test holds it.
    Never stop a fiber of the program otherwise. `rehearse` stops so the fiber of each command it runs (`runFirst` in
    `testing/rehearse.ts`).
  - Only the run interrupts a fiber the run forks. Such a fiber takes an interruption that is not the run's stop of it
    (`Core.otherwiseDefect`) for one the program made, in two places. Its scope (`scopedIn`) takes it while the effect
    runs and as it releases, and records the death before the scope releases, so that from it on no message applies.
    Its root (`rootedIn` in `shell.ts`), its last step, takes an end of interruptions only, one that reached the fiber
    once its scope had closed; a cause with a defect is none, so the root leaves a death the scope recorded as it is.
    The scope, the root and the record are one function for each kind of fiber (`commandFiber`, `startFiber`), so
    that whoever runs a command or a subscription runs all three. Nothing interrupts such a fiber unmarked before the
    run stops it: the engine forks it with `FiberSet.run` or `FiberMap.run`, as no child of its forker, and the sets
    close only after the end has stopped their fibers. The fiber of whoever runs the program has no root, since only
    what a thunk calls runs there, and the guide leaves that to the program; nor has the fiber of effects, where none
    runs. A command of a testing tool runs in a fiber of its own, which its call forks as a child, in a region nothing
    interrupts but in its wait for it, and alone stops, with the mark, before the call can end: so the end of the call's
    fiber never interrupts it ("The testing tools behave like the engine").
  - Each fiber of the run records what it dies of in one register (`makeDeaths` in `shell.ts`: the run's, made by
    `start` or `drive` and given through `startWith`; `rehearse`'s, through `partsOf`), in a cleanup nothing interrupts
    (`Effect.onExit`), and a fiber with a scope as it dies, before its scope releases (`scopedIn`, with what a
    subscription's channel adds to it, `runSubscription`): so the defects are in the order they happened, and what a
    release dies of is wrapped apart. What a function of the program throws outside a fiber of the run (in the thunk, in
    the handle) is recorded at once, in the same register.
  - `'render'` is the site of what a renderer meets: `makeViewModel` wherever the view model is read, a listener, and
    what a renderer gives `die`. A defect of `makeViewModel` is recorded where the view model is read, once for each
    state, and the sites of a step (`attempt`) and `die` take that very defect as it is, as they take the defect of an
    `init` that threw. Once the run has ended, `die` throws back a defect the register lacks, checked after it records.
  - `scopedIn` closes the scope itself, so that what the release dies of is wrapped and recorded apart from what the
    effect died of, each defect as it is. What `scopedIn` ends with once the scope has closed joins the two, each
    defect and each interruption once (`Core.released`): the register reads it, and so does the call of a tool that
    ran the command.
  - The order of the defects is the engine's to keep, and no promise: the guide leaves it unspecified, as it rests on
    a premise that Effect may change (`premises.md`, "The rule"). The guide leaves unspecified too, and no test holds,
    whether a fiber that the program interrupts as the run stops it dies of a defect, and which defects of several
    releases of one command or one subscription are in the cause.
  - `onDied` hears the current state and the commands with no answer in it (`unanswered` in `engine.ts`). The two agree:
    a step takes out the command that it answers, and adds its own, where its state becomes the current one. It is told
    once every fiber has ended, in the thunk that then reads the register (`tellDeath`): no defect comes between, and
    what it throws is in the cause.
  - The register is read once, as the run ends. One function runs the engine and ends it (`run` in `engine.ts`, called
    by `startWith`): its effects end once a defect is recorded (`died`), or as whoever runs it interrupts it, and the
    end follows. The run then reads the register, and ends with the defects first, in that order, then what else it
    ended with (`endedWith` in `core.ts`, which the tools end with too). Where `init` threw there is no engine, and the
    run reads it at once. The end of the engine reports nothing, since the register holds it all: it stops applying
    (`stopped`, its one check, read in `apply` before each message), stops the fiber of effects first and waits for it
    (`stop`), so that nothing forks while it reads the sets, interrupts the other fibers and waits for their releases,
    which record what they die of as they end. Without that stop, a command whose start begins the end, not in its set
    yet, would be interrupted as the set closes, with no mark: a defect that the program did not make. The end never
    begins inside a step: what waits on a death waits on the engine's `died`, which resumes it, for a defect recorded
    during a step, only as the outermost call returns, and an end that comes during a step, as whoever runs the program
    stops it on the stack of a listener that completed what it waits for, is marked as that call returns (`end`, `owe`),
    in the engine's `run` and in its finalizer. It may begin on the stack of the dispatch, once it has applied, on that
    of a read of the view model outside a step, once the view model's slot is written, and on that of `die` and of a
    fiber that dies, as each records ("A step, and who may enter it").
  - From the first defect on, the run applies no message: it calls no `update`, checked in the thunk before each
    message, with the end (the loop of `apply` in `engine.ts`), the only check. A defect in the thunk stops the step
    there: one of `update` changes nothing, and one of `onApplied` or of `subscriptions` leaves the state and its keys
    as they were, tells no listener and offers no job, so that a state is current only once its keys are; one of a
    listener is in `'render'`, and one of `onEvent` in `'onEvent'`, the others still told. A step whose `update` ran
    before goes on whole, its job included, until the end stops the fiber of effects. Never add a check in the middle of
    a job: it would leave a state whose commands never started, which `onApplied` heard of
    ([`single-owner.md`](records/single-owner.md)).
  - What an effect of the program does once started is its own until the end interrupts it, and so is what a renderer
    reads: `viewModel()` checks no register.
  - Never report a defect only through a `join` or a fiber that races: once nothing awaits it, it is lost, and
    `FiberSet` and `FiberMap` discard the exits of the fibers they interrupt as they close.
  - A program started is run once: the run's first operation is a region nothing interrupts, whose thunk reads and sets
    `begun` (`startWith` in `run.ts`), and a second `run` dies with a plain `Error`, while the first goes on. A program
    whose `run` was interrupted before that operation, or never forked, is never stopped: its state can still change,
    and no effect follows. One that has set `begun` is stopped by that region as the effects end, by the mark that the
    engine's `run` makes last (`end`), which waits for a step under way, before the read: the scope's own stop is added
    after steps that can be interrupted, at a yield of the scheduler, and a scope interrupted before it closes without
    it.
  - `drive` starts the program by plain code (`startWith`), subscribes before its first read, forks its run, stops and
    awaits it however it ends, and begins its scenario once the jobs of the first state are done (`began`, told by a
    job), unless the program has died. It reads each view model in its listener (`readEach`), so a defect of
    `makeViewModel` is the run's, and the scenario races only the end of the run. A scenario of `rehearse` goes on after
    a death: each call of it then fails with the defects, by the check of the register in its thunk ("The testing tools
    behave like the engine").

## A step, and who may enter it

A step is what one message comes to, once the engine is seen to still apply: the check of the message's start, `update`,
the option that hears it, the new state with its keys, the notice of each listener, and `onEvent` for each event
(`applyOne` in `engine.ts`). The outermost call of `apply` does the step of its message, then that of each message sent
meanwhile, and does in its `finally` what they owe: the offer of the jobs, the wake of a death, the mark of an end, the
waits of `drive` (`owe`). A read that makes a view model outside a step is an outermost call too, with no step: `enter`,
which both go through, is the one place that sets `applying` and does what is owed. `makeViewModel` is pure, so nothing
is sent there.

A step calls code that is not the engine's: `update`, `external` and `subscriptions`, the options, `onEvent` among them,
and the listeners. That code may call the engine back, and may wake a fiber that does, on the same stack, since a fiber
that waits on a `Deferred` runs where it is completed (`premises.md`). So a step is not whole because nothing else runs
inside it. It is whole because `applying` keeps every other writer of `current` and of `active` out, and because the
engine wakes nobody before the outermost call returns. Every entry of the engine keeps one property, but `effects`,
which `run` begins once: a run begun inside a step is a form that no page shows.

**An entry made during a step has the effect of the same entry made right after the outermost call returns.**

- A message (`dispatch`, `tell`, `send`, an answer, a subscription's message) waits in `pending` behind the step, and is
  applied before the call returns, in the order sent.
- The end (`end`, and so the engine's finalizer and the end of its `run`) is marked as the outermost call returns.
- A job that only tells (`after`) is offered with the jobs of the call.
- What an entry owes (`owe`) is done in the `finally` alone, once `applying` is reset, and at once outside a step:
  the offer of the jobs first, then, in the order owed, the wake of what waits on `died`, the mark of an end, and the
  waits of `drive`. A thunk owed there that applies a message makes an outermost call of its own, before the next thunk.
  That the offer comes first has no mutation: each offer takes all of `waiting`, first in, first out, and the queue
  wakes the fiber of effects in a task of its own, so no thunk owed after it is seen to run before it.

Three entries act at once instead:

- A read (`current`, `active`, `viewModel()`) gives the state that is current then: the one of before the step in an
  option, and the new one in a notice and in `onEvent`.
- A listener stopped is told no more, of the notice under way either, and one added is told from the next (`tell`).
- A defect recorded (a throw of the code that a step calls, `die`, a fiber that dies there) is in the register at once:
  no message applies from it on, those that wait in `pending` included (`apply`). What waits on the engine's `died`
  wakes as the call returns: a fiber that the register's own `died` resumes inside the step only owes its resumption
  (`outside`).

A defect recorded outside every call of the engine wakes what waits on `died` at once, in the middle of what recorded
it. Each site that records so writes nothing after that the end, or whoever runs the program, may read:

- `die` (`run.ts`) then only checks whether the run had ended without the defect, which a run that ends of it has not.
- A fiber of the run records as the last act of a cleanup (`recorded` in `shell.ts`), and from there on writes the
  register alone, with what its release dies of. It reads its own scope and the exit of its effect, to which the end
  that it woke may have added the run's stop of it, beside the defect, as for any fiber that dies as it is stopped. One
  that dies as a job starts it does so on the stack of the fiber of effects, which has yet to keep it in its set: the
  end stops that fiber first, and waits for it, before it reads the sets (`stop`).
- An `init` that throws, and the first `subscriptions`, are recorded as the program is started, before a run waits.

A tool that plays a program gives its scenario no way into a step: no tool takes an option that hears one, `onEvent` of
`drive` only lists the event, and the one listener of a tool reads a view model, and in `drive` owes the wake of its
waits as the outermost call returns (`owe`). So a call that a wait makes acts there, as one made right after it.

### Who may act, and when

Four actors enter the engine, each at eight moments:

- **Between two tasks**: nothing of the engine is on the stack, and no step is under way.
- **In an act of the user**: in a microtask that a browser runs as a listener it called returns, while it still
  dispatches the event, or has yet to send another for the same act; or in a task between the change that it makes in an
  element for the user and the event that reports it. Nothing of the engine is on the stack, and no step is under way:
  the engine cannot tell it from the moment between two tasks, and neither can the program's effects nor whoever runs
  the program, whose cells are those. A renderer can, since it hears the events. A testing tool hears no event of a
  browser.
- **At a yield of the scheduler**: between two operations of a fiber of the run or of a tool, where Effect's scheduler
  may run another fiber, or a task.
- **In a job**: on the stack of the fiber of effects as it does a job (`perform`), where it starts a subscription or a
  command, and where `drive` is told (the `done` of a job that only tells). It does every job, those of the first state
  and of the messages sent before `run` too. A message sent there is the outermost call of its own, and its job is
  offered after the one under way.
- **Inside a call of a tool**: in the fiber of a command that a call of `rehearse` forks, awaits and stops (`runFirst`
  in `testing/rehearse.ts`), as the scenario waits for the call. The command runs there to its end, its answer applied
  in that fiber, and only an interruption of whoever runs the tool cuts the wait. `drive` has none: its commands are the
  run's, started in a job.
- **In a callback of a step**: on the stack of an option, of a notice, of `onEvent`, or of a fiber that one of them
  wakes.
- **In a wake of the `finally`**: on the stack of what the outermost call owes as it returns, its steps done (`owe`):
  what waits on `died` or on an end, and the waits of `drive`. A message sent there is the outermost call of its own. A
  read that makes a view model outside a step has the same `finally`. A defect that `die` or a fiber that dies records
  outside a step wakes at once, on the stack of what records it: the same moment, with no call to return, since neither
  writes anything after ("A step, and who may enter it").
- **During the end**: from the mark of the end (`stopped`) until the run has ended. A rehearsal has no end of its own:
  nothing of it outlives a call.

Each cell names what reaches it: the search (`src/interleaving.test.ts`), the sweep (`src/testing/contract.test.ts`,
"the run and each tool, interrupted by whoever runs it at any yield of the scheduler"), or a test file, whose tests
[`invariants/actors.md`](invariants/actors.md) names. "None yet" is a cell that a page shows and no test reaches: it is
owed a generator of the search, or a row of `contract.test.ts` (`ROADMAP.md`). "Unspecified" is a cell that no page
shows ("Deciding" in [`AGENTS.md`](../AGENTS.md)), and "no entry" one where the actor cannot call the engine.

|                                | Between two tasks              | In an act of the user                 | At a yield                                      | In a job           | Inside a call of a tool                          | In a callback of a step       | In a wake of the `finally`                                     | During the end                                |
| ------------------------------ | ------------------------------ | ------------------------------------- | ----------------------------------------------- | ------------------ | ------------------------------------------------ | ----------------------------- | -------------------------------------------------------------- | --------------------------------------------- |
| The program's effects          | the search                     | as between two tasks                  | the search                                      | `contract.test.ts` | `contract.test.ts`                               | unspecified: no page shows it | `start.test.ts`, `contract.test.ts`                            | the search, `run.test.ts`, `contract.test.ts` |
| The renderer                   | the search, the bridges' suite | `snabbdom.test.ts`, `browser.test.ts` | the search                                      | no entry           | no entry                                         | the search, `engine.test.ts`  | no entry                                                       | the search, `engine.test.ts`, `run.test.ts`   |
| Whoever runs the program       | the search, `start.test.ts`    | as between two tasks                  | the sweep as the run begins, the search past it | `engine.test.ts`   | no entry                                         | the search, `start.test.ts`   | the search, `engine.test.ts`, `start.test.ts`, `drive.test.ts` | `contract.test.ts`                            |
| The scenario of a testing tool | each tool's tests              | no entry                              | the sweep                                       | `drive.test.ts`    | the sweep, each tool's tests, `contract.test.ts` | no entry                      | `drive.test.ts`                                                | `contract.test.ts`                            |

## What the engine keeps for itself

- **What a parent makes of a child is kept by its instance**: its view model, its lifted keys and its output
  (`keptByEntry` in `compose.ts`), for as long as that object lives, since the functions of a program are pure. The
  instance is replaced with the child's state, so what is kept needs one check, that the value which the child reads is
  equal to the one that it was made for, and the very same state keeps the very same view model. Parents, or runs, that
  started from one first state share its instances: where they give a child other values, each may have its view model
  made anew.
  - What is made under another value, and is equal to what was made before, gives the object of before, so that a
    renderer draws no child that the value leaves as it was. The value read last takes the place of an equal one: one
    made anew at each call is then compared once for all the children, since `Equal` keeps what it found of two objects.
    So an instance holds, while the child's state stays, the value that its view model, its keys and its output were
    each last made under.
  - A key that is an object keeps, weakly, what its parent last wrapped it in (`wrapped`), so a message of one row makes
    one key anew at each level above its list. It is used only for the name, the id and the instance it was made for,
    since lists that start from one state share their rows' keys, and remake them in turn.
- **A state that changes no key costs a lookup for each key** (`reconcile` in `core.ts`): where no key appeared and
  every active key was found, none went either, and the active ones are left the very same. Whether a key is active is
  asked once, for that shortcut and for the starts, so that no check stands in front of another. A key that stays is
  kept as the listing that started it gave it.
- **A child's dispatch is the same while anyone holds it** (`forwardTo` in `dispatch.ts`): kept weakly by its parent's
  dispatch, its name, its id (by `Equal`) and the instance it names, and removed by a `FinalizationRegistry` once
  collected, or by the dispatch that takes its place before that callback has run. Never hold them strongly: ids that
  are never reused, and the instances of a child that starts again, would pile up.
- **A run that goes on keeps nothing of the steps it has done**, but what waits, and the last values that its children
  read (above), which grow with the children alone. What lets go of each:
  - A state is replaced by the next (`current` in `engine.ts`), and the view model read last goes at the next state,
    read again or not (`last` in `run.ts`). A message leaves `pending`, a job `waiting` and then the queue, and a
    command `unanswered` as it is answered, or ends with no message. A command's or a subscription's fiber leaves its
    `FiberSet` or `FiberMap` as it ends, and Effect keeps nothing of it nor of what its scope released (`premises.md`).
    A listener stopped leaves `listeners`.
  - The first step goes as any other: the next state replaces its own, and its commands and its keys are a job. No
    closure that lives as long as the run reads that step, nor its keys, since it would keep them for good: only the
    bodies of `partsOf` and of `assemble` do. Nor does one of `partsOf` read the program, whose `init`, as the one under
    `madeKey`, may hold a first step that nothing else holds, nor one of `record`, which is told them as the program
    starts, and keeps of it the pieces, two states and the entries of its session, until a cut (`recorder/record.ts`). A
    session outlives its run while its defect is held, or no other has started.
  - A bridge reads the view model again at each new state while it draws: the bridge to snabbdom in the draw that each
    notice asks for, which replaces the view model and the tree of the draw before, and `Host` in each notice, for as
    long as its run goes on (`hosted` in `bridges/react.ts`). The bridge to snabbdom keeps the handlers that an event
    found, and what they read, for as long as something holds the event (`heard` in `bridges/snabbdom.ts`). A bridge
    that is stopped is no listener, and the run keeps nothing of it.
  - Two tests of a thousand rounds and more (`run.test.ts`) hold what grows with the messages, and allow a few objects
    to stay. The ends of a run, what only the first step gives, what only a read replaces and the first and the last
    message have a test each, with none allowed to stay. What lets go is an assignment, or a closure that does not read,
    not a check, so only the removal of a listener, the emptying of `last`, and the emptying of `pending` once the
    engine applies nothing (`engine.test.ts`, after a death) have a mutation: the tests were seen to fail under a
    retention of each of the others, written by hand.
  - A store, which a testing tool makes with no fiber of effects, keeps no job at all (`performed` in `engine.ts`), by a
    check with a mutation and a test of the heap (`engine.test.ts`): a job kept for each step would grow with the
    messages of a test.
- **No span lives as long as the run**: the `run` and the engine's `effects` are untraced, and a command or a
  subscription sees the span of whoever runs it as an external one, since Effect keeps every log as an event of the
  current span until it ends. That is a step of what its fiber runs (`underExternalSpan`, in `commandFiber` and
  `startFiber` of `shell.ts`), not of whoever forks it: so a command of `rehearse`, whose fiber its call forks, logs
  where a command of the run does (`contract.test.ts`, "what the commands log, under a span of whoever runs the
  program"). The fiber of effects sees that span as it is, and logs nothing.

## How a check is built, and how the testing tools follow

- **A check of what another fiber may change, and the act it guards, are one thunk.** Where the engine or a tool
  decides from what another fiber may change (the register of deaths, the keys of a state, the end, `pending`), the
  check and its act (a call of the program, the start of a fiber) are one synchronous thunk: the scheduler may yield at
  any other operation. In the engine, the thunk that applies a message is one by construction, and the fiber of effects
  decides nothing from what the thunk writes after it offered the job. The check is a transition of the core
  (`core.ts`, `testing/ledger.ts`), tested on its own, or held by a gate (program code held by a `Deferred`) where
  program code lies between the check and what the test watches. No test of a check runs under the scheduler of the
  tests: a check whose mutation no deterministic test kills is moved until one does, or goes. Three rules keep a check
  where such a test reaches it ([`single-owner.md`](records/single-owner.md)):
  - **A function of the program is called where the call is decided**, never as the first step of a fiber forked for
    it, unless the fork runs it at once on its own stack (`FiberSet.run`, as documented).
  - **One check for each call.** No earlier check of the same register stands in front of it in another thunk, where it
    would answer in its place in every deterministic order. The end's `stopped` is read once, before each message, in
    the loop of `apply`.
  - **A fiber and how it stops are one primitive**: `Effect.acquireRelease(fork, stop)`; the fork and what keeps it for
    the stop in one region nothing interrupts, where the stop is the end's (the fiber of effects; `drive`'s run), or the
    fork, the wait and the stop in one region nothing interrupts but in the wait (the fiber of a command that `runFirst`
    of `testing/rehearse.ts` forks); or `FiberSet.run` and `FiberMap.run`, which fork and add in one step.

  Every fiber the engine and the tools fork, each side of a race included, is interruptible, though forked where
  nothing interrupts: Effect's forks and races make it so, as documented. What cannot be one thunk with its check, as
  the first step of an effect of the program, is no act the guide promises about.

  A thunk writes first and offers or completes last. In the engine, what a step leaves to offer or to wake is owed, and
  done in one place, the `finally` of the outermost call (`enter`), once every step of the call is written and every
  listener told, or the view model read is kept (`owe`): the jobs offered, what waits on `died`, the mark of an end, and
  the waits of `drive`. So the engine and the tools wake no fiber inside a step: one that a callback of the step wakes
  enters as "A step, and who may enter it" says. What records a defect outside every call of the engine writes nothing
  after it (the same section). The check of `owe`, its loop in the `finally`, and each entry that owes have a mutation,
  whose killers rest on a fiber resumed on the stack of whoever completes its `Deferred`, a premise of the tests alone.
  A wait of `drive` reads each view model in order, from a place of its own among the view models `drive` read (`place`
  in `drive.ts`), never only the latest; the view models are kept from the oldest place a wait holds, and a wait lets go
  of its place however it ends. That the effects of a step start only once its call has returned rests on the queue
  resuming the fiber of effects in a task, which the guide leaves unspecified. So a subscription that an event asks for
  hears nothing more of that event, which no test holds ([`rejected/engine.md`](rejected/engine.md), "A bound on how far
  the effects lag behind the state"). A region nothing may interrupt holds no code of the program, but it is no
  exemption: whoever runs the program may interrupt its fiber at any yield of the scheduler, before the region or where
  `restore` makes it interruptible. One test sweeps that interruption over every yield of whoever runs the run, `drive`
  and `rehearse`, on Effect's own scheduler, given a program that holds a command and a subscription from its first
  state, and checks that each was never begun or is stopped, with no fiber left and nothing held as it ends
  (`contract.test.ts`, "the run and each tool, interrupted by whoever runs it at any yield of the scheduler"). It kills
  the mutation that takes out the region of `run` (`startWith` in `run.ts`), of `runFirst` in `testing/rehearse.ts`, by
  the row of `rehearse`, whose scenario runs a command, and of `drive`. The region that the scenario of `rehearse` is
  played in keeps only the read of the register as an interruption ends the scenario, which a program that dies of
  nothing does not show: `rehearse.test.ts` kills it ("a defect of what the command it was running releases fails it,
  once, before the interruption"). One has none: the region of the fork of the fiber of effects (the end of `effectsIn`
  in `engine.ts`), which keeps that fiber for the end to stop first: interrupted before it is kept, it is offered no
  job, and has forked nothing. The checks beside them have mutations with deterministic killers.
- **What the engine gives a testing tool is its store** ([`one-engine.md`](records/one-engine.md), "What the engine
  gets", for how it came to be).
  - `Engine.store` makes the half of the engine that applies messages, by plain code, with no effect: `current`,
    `subscribe` and `dispatch`, which a handle is made of (`partsOf` in `run.ts`), `send`, which applies a message as
    its source sends it, the parent among them, and returns what it came to, so that a tool knows the commands and the
    events of every step, `active`, the keys of the current state, and `enter`, the call in which the handle makes a
    view model. A store keeps no job, since nothing would do it.
  - `Engine.build` makes the engine over the same store (`assemble`), given the program's `runCommand` and `listen`,
    and adds the effects: `effects`, `died` and `run`, and two that `drive` is given through `startWith`:
    `after`, a job that only tells, done once every job before it is, and `owe`, what is done once no step is under
    way, where `drive` wakes its waits.
- **The testing tools behave like the engine** where it is deterministic, with the test as the scheduler ("Testing
  tools" in the guide), since a tool that plays a program applies its messages by the engine's thunk. `rehearse` plays
  on a store of the engine (`Engine.store`), with the register of the run: the step is the engine's, held by its tests
  and mutations, and a command runs in a fiber of its own by the function that the run's fiber of a command runs it by
  (`commandFiber` in `shell.ts`): its scope, its site, its root, its record and its span. `drive` acts only as a user
  can, through `run` and the run's dispatch. A tool decides at most when a command runs, when a subscription's message
  is heard, and what fails the test; it makes no step, no scope of a subscription or a command, and no site of a defect.
  A state it makes is one that a start makes, `stateOf` with the states given for the children in place of their first
  states: so what holds of the states that the program makes holds of it, and a test over random histories starts from
  a start: `composition.test.ts`, against a model of the composition written apart. The lint holds its
  boundary with the engine: a module of `src/testing/`, its tests aside, takes of `core.ts` and `shell.ts` only the
  names of the allow-list in `.oxlintrc.json`, by name, and a name added there is read against this rule.
  `src/testing/contract.test.ts` gives the same program and messages to each tool and to the run, and a difference found
  is a `test.failing` there and an item of `ROADMAP.md` until it is fixed.
  - **The scenario plays the program.** `update` hears of a command only as it answers, so it cannot tell a command
    under way from one pending: every order in which messages and answers may arrive is a sequence of calls, and a
    rehearsal needs no two commands at once to say one. So `rehearse` runs no fiber of effects, no job and no end of an
    engine, and no call of it waits on another fiber but its command's: nothing of a call is to be cut by an end, a
    death or an interruption but that wait, and the bugs of the tools were in such cuts
    ([`rejected/testing-tools.md`](rejected/testing-tools.md), "One engine under the run and the testing tools, in other
    forms"). The lint keeps `rehearse.ts` and `ledger.ts` from a fork, a race, a `Fiber` and a `Deferred`, but for the
    two lines of `inOwnFiber`, which `runFirst` calls. A call made from another fiber, and a call that is interrupted,
    are unspecified ("Rehearsal"): they get no test but an invariant's, as what an interrupted call leaves of its
    command (`contract.test.ts`, "a command whose runCommand is called as whoever runs the tool interrupts it"), which
    kills the mutation that takes out the region of `runFirst`.
  - A call is decided in one thunk with the check of the register, the only one (`call` in `testing/rehearse.ts`): after
    a defect it calls nothing of the program, and fails with the defects. A call that applies a message gives it to the
    store's `send` in that thunk, lists what it came to as `send` returns, its commands pending from then on
    (`ledger.ts`), and ends with the defects where its step met one: a step that a defect stopped, and one that went on
    whole past a defect of a later view model, which `readEach` recorded in its listener. `hear` finds its key in the
    current state in the same thunk, so it never gives the store a message whose start is gone. A tool names a value in
    its errors by one function (`failure` in `testing/failure.ts`), which throws nothing: what a value throws as it is
    named is a failure of the test, no defect, and the tool's error comes first, with what was thrown as its `cause`.
  - A `run` checks the register, takes the oldest pending command that its `select` matches (`Ledger.take`) and calls
    `runCommand`, in one thunk, in a region nothing interrupts but in the wait below (`runFirst` in
    `testing/rehearse.ts`). The effect then runs in a fiber of its own (`commandFiber`), which the call forks with
    `Effect.forkChild` at once, so that it begins as in the run, waits for, and stops with the run's mark (`stopping`),
    a stop that does nothing once the fiber has ended. Its answer is applied in a thunk of its own, in that fiber, once
    the command's scope has closed. The store checks the register as it applies (`apply` in `engine.ts`), so an answer
    that comes once the program has died is applied by nobody. The call never joins the fiber, as the run joins none,
    whose exit would add the interruptions that it received: it fails with how it was interrupted, or with the defects
    of the register, as every call after a defect does. What a command is to the test is whether it is pending, and the
    ledger holds nothing else: a transition takes it (`ledger.ts`), tested on its own.
  - So a command has in a tool what it has in the run: a fiber of its own, which ends with it, and which only its `run`
    stops, as only the run stops a fiber of the program. It takes the stop of whoever runs the tool for what it is, and
    an interruption that the program makes for a defect in `'command'`, as in the run; and what the program makes of
    that fiber, once the command has ended too, reaches no other (`contract.test.ts`, "the fates of a command, in the
    run and in each tool"). That is why a command has a fiber of its own: whoever runs a tool interrupts it with no
    mark, and that interruption lands on the wait of the call, which stops the command with the mark; in a fiber shared
    with the scenario, a command could not tell the two, and the scenario would receive what the program made of the
    command.
  - The scenario runs in the fiber of whoever runs the tool, which forks nothing for it, and the rehearsal ends with the
    defects first, then what the scenario ended with, or how it was interrupted (`endedWith`), read in a region nothing
    interrupts but in the scenario.
- **Windows of absence.** A test that checks that something does not happen awaits a witness where a correct run gives
  one: a command of a later state, a dispatch that has returned. Where none can, since what would signal the absence is
  what does not happen, the test sleeps once a signal it awaits has come, under a `TestClock` where it can be, and says
  so where it sleeps, in a comment that begins "A window of absence": a search for the words lists them. So a loaded
  machine can only let a mutant survive, and the runner of the mutations runs a killer that passed under its mutation
  again, alone, before it reports a survivor.
