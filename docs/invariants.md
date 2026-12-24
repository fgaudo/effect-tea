# Invariants the engine keeps

The guide's "Guarantees" says what a user may rely on. This page says how the engine keeps it, and what a change must
not undo. The tests of each check are those its mutation names in `tools/mutations/mutations.ts`, which the runner
checks (`bun run guarantees` prints them by item of "What you can rely on"); a check with no mutation says here why.
What the invariants rest on of Effect and of the JavaScript engine is in [`premises.md`](premises.md), and how a
change is made in [`change-engine`](../.agents/skills/change-engine/SKILL.md). Why a dispatch applies its message at
once is [`synchronous-dispatch.md`](records/synchronous-dispatch.md).

The page has four parts: what a program may rely on, what a step promises those who enter it, what the engine keeps
for itself, and how a check is built, in the engine and in the testing tools.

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
  - The listeners are told last, once the state is current, over a copy of the listeners, each only while it is still
    among them (`tell`): one stopped during a notice is not told of it, and one added is told from the next, so a
    listener that adds another on every notice cannot loop. That they are told after the job is made and the keys
    reconciled is no promise, and has no mutation.
  - Whoever starts a program is its parent. What it tells is a message whose source is `Parent`, which `external`
    answers in the place of `update` (`applyOne`), and is a message in all else. The events of a step are given to its
    `onEvent` as the last of the step, in order (`raise`), so a step that leaves the very same state raises its own, and
    one stopped by a defect before its state is current raises none. One that throws is a defect in `'onEvent'`, and the
    others are still heard, as the other listeners are. The engine keeps no promise that `onEvent` returns.
- **`reject` means one thing: the message does not apply in the state.** The run ignores every rejection, and whether
  the view sends only what applies is for the tests. Never add a runtime check of the model against `update`, nor a way
  for a model to ask `update` what it accepts: the two are derivations of the state that tests check against each
  other, and a model that asked would make a wrong rejection a control that silently disappears. A `defect` is only for
  a message the state and the engine together rule out: an example never dies on a message of its view, nor on an
  event raised for one.
- **A parent and its children talk only through external messages, events and outputs**, so that `reject` means the
  same everywhere.
  - A child answers an external message in its `external`, which returns a step, never a rejection. A parent that
    tells one to a child not there once its step is reconciled breaks what it declared: a `CompositionDefect`, as every
    such break is (`defectAt` in `compose.ts`), so that reports group them and name the child.
  - A parent is not given its children's states: the library keeps them beside its own, in the composed program's state
    ([`kept-children.md`](records/kept-children.md)). So only a child's own `update` and `external` change its state,
    and a parent reads only its `output`, a pure function of its state, of the children of the moment (`outputsOf`): of
    before the step in `update` and `external`, as the child's step and the handlers of its earlier events left them in
    a handler of `onEvent`, of the state given in `makeModel`, `output` and `subscriptions`.
  - What a parent tells is data of its step, `tell`, given to the children once the step's state is reconciled, in
    order, each to its end (`ownStep`). An item bound to an instance that an earlier item, or an answer to
    a declaration, dropped or started again is told nothing.
  - What the `tell` of a declaration gives is told to a child as it starts, and again where it is another, by `Equal`,
    than the last the child was told (`sync`), once the step is reconciled and what it lists is bound, and before that
    is told. No field of the state keeps what a child was told: as a step is taken, every child was last told what the
    own state before it gives, for a state that the program made, and for one of `stateOf`, which tells each child once
    it is in the state given for it (`placer`), but for a child whose turn in an enclosing step of the call is still to
    come. So a name whose value is the one of the own state before the step, and that started no child, is skipped for
    two calls of `tell`. A step marks the children that it is to tell as waiting (`waiting`), with the value of before:
    all of a name whose value it changed, and else those that it started. Those that wait already are left to their turn
    in the enclosing step, so that each child is taken to its end before the next. A turn comes once (`takeTurn`): in
    the order, or just before the first thing that a handler's step lists for the child. So what a step lists reaches a
    child only once its declaration has told it the value of the own state, and a step reads no declaration for what it
    lists for a child that does not wait. A handler that raises an event of the parent's own in a start, `init` or
    `stateOf`, where no step takes events, is a `CompositionDefect`.
  - The types enforce what a parent declares: `runCommand` exactly when it has commands of its own, `onEvent` exactly
    when a child has events, `external` exactly when it names external messages, a `tell`, of a step or of a
    declaration, only with what the child's `external` takes, own subscriptions and commands that send only the
    parent's own messages (`RunCommandOf`), and no own message or command named like a child. A program written
    without `Program<…>` has `unknown` types, read as `never` (`Items` in `program.ts`), so that it opens none of
    these checks.
- **The children are those the parent's own state lists, and an answer reaches the instance that asked for it, or is
  rejected.** After each step of the parent's own code (`init`, `update`, `external`, a handler of `onEvent`), the
  library starts each child the own state lists anew, with its first commands, drops each it no longer lists, and
  starts again one whose flags or key differ by `Equal` (`reconcile` in `compose.ts`), and gives the names that started
  a child to `sync`. A first step runs a child's `external`, and the parent's `onEvent`, only through what a
  declaration tells. So the state stays the fold of `update` over the messages, and the engine and the tools know
  nothing of children.
  - Each start has a number, counted in the state (`starts`), which the child's lifted commands, answers and keys
    carry. A message whose number is not that of the child there is rejected, so a child closed and opened again, or
    started again in one step, never gets the answer of the one before. A message of a view carries the number that
    its dispatch was given (`forwardTo`), which `makeModel` reads from the instance (`children.X.instance`), and is
    rejected by that same check; one that carries none names the place alone.
  - Children by id whose `ids`, or `flags`, gives the same listing for the own states before and after are not
    reconciled: the very same object, or two arrays of the very same ids in one order, each with the very same flags
    (`sameListing`). `ids` is pure, so it lists for the state before the children that are there. An id listed twice
    is a `CompositionDefect`.
- **What a screen shows of a controlled element is the bridges', and the library keeps no rule of an element.** The
  guide promises it in "What an element gives" and "Bridges", and `bridges/bridge.test_suite.ts` checks it in
  a DOM. A message that an element fills carries the value the element holds, and names no value it replaces, so a
  key typed on a view older than the state would send that view's text over the state: so a bridge draws each new
  state before the browser handles the next event.
  - The bridge to React reads the model with `useSyncExternalStore` (`premises.md`, of a controlled input and of a
    store updated outside its events).
  - The bridge to snabbdom gives an element drawn with a `value` or a `checked` in `props` that prop back in the draw
    after it has reported, where the element differs (`giveBack`), since snabbdom sets a prop only where the vnode
    changed. It draws in a microtask after each notice, and after each message its view's `dispatch` sends, whether it
    made a state or not (`notice`): the HTML Standard runs the microtasks after each task and each listener the browser
    calls. It draws so after the `input` of an element that has no handler of `input` or of `change` too (`isLocked`):
    one that the state locks sends no message that would ask for the draw. After `input` and not `change`, which a
    browser sends for a text field only as the user leaves it. The notices of one task are drawn once; a message a
    listener sends during a patch is drawn after it, in a microtask of its own; a draw asked for before the bridge stops
    is not made after it. The check that asks one microtask for a task's notices (`if (queued) return`) has no mutation:
    a second one draws the model drawn last, which patches nothing.
  - A browser changes an element for the user first, and reports it with `input` or `change` later, so a draw may come
    between the two: a click on a checkbox toggles it, is heard by its row, and only then is reported; WebKit drops a
    text dragged from a field into another in both, then reports one after the other; and Firefox reports a choice in
    the list of a select in a later task. A prop given back there would lose what the user did, whose report would then
    carry the old value. So the bridge to snabbdom gives back only what it owes (`owed`, of `controlling`), and a draw
    leaves any other element as it is. An element is owed its props:
    - While it holds what it last reported (`known`), as a handler of its own is about to hear its `input` or its
      `change`, or, where it has neither handler, at either: so one that the state locks is given its prop back though a
      draw gives it a handler during that event, and one that the user has changed again since is left as it is, though
      the handler that heard the first report has yet to send. One that hears `change` alone has not reported with its
      `input`. One that hears `input` alone has with its `change`, which is all that Chromium and WebKit send for a
      letter that chooses in a list box.
    - Once it is drawn for the first time, or with another prop: the program has set it since.
    - Once a draw has locked it: no handler would hear its report.
    - Where it is a radio, as any radio reports, or once a draw has removed one that the user had checked, or drawn it
      anew (`drop`): one that the browser unchecks for another is never reported.
    - While it holds what it held in the place of props that it could not hold (`known` too): a select whose options a
      command is yet to load, or a range whose bounds leave its value out.

    A patch may change what any other element holds, with no other prop: snabbdom makes the options of a select into
    others, or changes the bounds of a range, or gives a radio the name of another, or checks one of its group, and the
    browser unchecks it. So each is given again what it held before the patch (`before`), after those that are owed
    their props: the radio that the user has clicked stays checked until it reports. One that cannot hold that any more,
    as a select whose option has gone, is given its prop. A change that is never reported, as that of a form's reset, a
    value that a script writes and a choice of WebKit's select ("Bridges", "What is left out"), stays until the
    element reports or the view draws another value.
  - So may the bridge to snabbdom draw between two listeners of one event. A draw there changes nothing of an event
    under way. The bridge calls the handlers itself, by one listener of its own (`hear`, of `hearing`) in the place of
    snabbdom's module, and keeps, as an element of the view first hears an event, the vnode of each element on its path
    (`heard`): each runs the handlers of that vnode, or none where it had none. So the click that opens a panel does not
    reach the handler that the panel's draw gives the page. The bridge takes no listener off an element, so a handler
    that such a draw takes away is still called: one left on an element drawn with no handler finds none to call.
    - With that listener an element runs the handlers of the vnode drawn last, through a `thunk` that skipped its view
      too: snabbdom's own module leaves such an element with the listener of an older draw.
    - React needs none of this: one listener of its own, on its root, runs every handler of an event before it
      renders, and it sends the `onChange` of a checkbox and of a radio at their click. It keeps no other element that
      has yet to report ("Bridges", "What is left out").
  - The bridge to snabbdom never moves an element that holds the focus, since a browser takes the focus from an element
    moved with `insertBefore`, and the user's next keys go nowhere. It gives snabbdom a DOM of its own (`moving`), whose
    `insertBefore`, asked to move such an element among its siblings, moves those between it and its new place to its
    other side, in their order: the page ends in the order that snabbdom asked for. They move from the last to the
    first, since the other way costs WebKit the square of a list of `li`, from one end of it to the other. A row that a
    patch has removed, and that the style module keeps on screen while it fades, is not among them (`removed`): moved
    with `insertBefore`, it would never go. One that the same patch removes after the move, from the list or from inside
    a row that moved, goes, since the bridge has the page laid out before its fade starts (`isReset`). It does so only
    after such moves around the focus, once at most for each list that the focus is in, and never for a row without the
    focus that snabbdom asks to move: laid out after each of those, a patch would cost the square of its rows. Every
    element that is moved, around the focus or not, is moved with `moveBefore` where the browser has it, which keeps
    what it holds, as its scroll, and with `insertBefore` in WebKit, which has none. That choice, the order of the moves
    and the layout itself have no mutation, since happy-dom has no `moveBefore`, no fade and no such cost:
    `bridges/browser.test.ts` holds them. How few layouts it asks for has one. React gives the focus and the selection
    back itself, after it has moved an element. In WebKit a sibling so moved loses the rest of what the browser keeps
    for it, as a drag that it has captured, or the fade of a child, which then never goes: so does any element that
    snabbdom moves there, and the guide leaves it out.
  - No check holds an event that the program's own code dispatches before a draw (`element.click()`, `focus()`), whose
    handler runs on the view of before the notice: `bridges/browser.test.ts` shows it in real browsers.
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
    `Hash` again at each `get` and `run`, for what the generation says already ([`rejected.md`](rejected.md), "The
    fibers of the subscriptions kept by their key"). Nothing of the engine is built for an `Equal` or a `Hash` that
    throws, which the guide leaves undefined, and no premise is held for one (`premises.md`, "The rule").
- **Commands are data; only `runCommand` runs them.** Never let a command carry its effect, or a description kept in
  step with one: a test and `onApplied` read the command itself.
- **Commands cannot be cancelled**, a choice of design.
- **Each command and each subscription has a scope of its own** (`scopedIn`; a command's closes before its answer is
  applied), in the run and in the tools that run them. Never let them acquire into the run's scope: what they hold
  would outlive them, and be released before their fibers are interrupted.
- **A model is made only when it is read**: `app.model()` makes the model of the current state, kept in one slot
  (`last` in `run.ts`), a model that failed included, so a second read of the same state gives the very same model, or
  throws the very same defect, recorded once. It is made in a call of the engine (`enter`), so a defect recorded there
  ends the run only once the slot holds it. The first listener of the engine, added before the handle is given,
  empties the slot at each new state, so no read finds the model of the state before, and the slot needs no check of
  the state it was made of. Never make a model in the thunk: a model nobody reads would cost every message.
  - A parent keeps its own state when a child's step leaves the child's as it is, so the very same state has the very
    same model. The bridge to snabbdom draws no model that is the very one it drew last.
  - The bridge to React reads the model in each notice, where `useSyncExternalStore` compares it, so a model is made for
    every new state on the sender's stack: the guide leaves that unspecified.
  - `rehearse` and `drive` read the model of each new state in a listener, and the first whatever the first keys did,
    by one function (`readEach` in `run.ts`), so a defect of `makeModel` ends each as it ends the run, and a later
    model's defect never cuts its step short.
- **`onApplied` and `onIgnored` are given no dispatch, and return nothing**: functions of whoever runs the program,
  called in the thunk as `update` is (`attempt` in `applyOne`), whose types refuse a value, an effect or a promise
  among them. They hear each accepted, or rejected, message in order, with where it came from, before the new state is
  current. They return nothing, so nothing holds a step: a release holds the fiber of effects alone, as `gate` in
  `test/gate.test_helper.ts` does in a test. They are no functions of the program, and nothing keeps one pure: what it
  does as it hears, as the guide's offers a step to a queue and a test's completes a `Deferred`, it does as a callback
  of a step ("A step, and who may enter it"). A defect in one stops the step, and one of `onApplied` leaves the state
  as it was. Neither hears a message dropped before `update`: that is the engine's.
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
    (`recordThrown`, over `Core.wrapDefects`), and so is what `makeModel` throws as the model is read (`modelOf` in
    `run.ts`). Every site, a `diesIn`, a `scopedIn` or a `recordThrown`, in the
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
    Never stop a fiber of the program otherwise. `rehearse` and `simulate` stop so the fiber of each command they run
    (`runFirst` in `testing/stage.ts`).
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
    `start` or `drive` and given through `startWith`; `rehearse`'s, through `partsOf`; one per simulation), in a cleanup
    nothing interrupts (`Effect.onExit`), and a fiber with a scope as it dies, before its scope releases (`scopedIn`,
    with what a subscription's channel adds to it, `runSubscription`): so the defects are in the order they happened,
    and what a release dies of is wrapped apart. What a function of the program throws outside a fiber of the run (in
    the thunk, in the handle) is recorded at once, in the same register.
  - `'render'` is the site of what a renderer meets: `makeModel` wherever the model is read, a listener, and what a
    renderer gives `die`. A defect of `makeModel` is recorded where the model is read, once for each state, and a
    listener's site and `die` take that very defect as it is, as they take the defect of an `init` that threw. Once the
    run has ended, `die` throws back a defect the register lacks, checked after it records.
  - `scopedIn` closes the scope itself, so that what the release dies of is wrapped and recorded apart from what the
    effect died of, each defect as it is. What `scopedIn` ends with once the scope has closed joins the two, each
    defect and each interruption once (`Core.released`): the register reads it, and so does the call of a tool that
    ran the command.
  - The order of the defects is the engine's to keep, and no promise: the guide leaves it unspecified, as it rests on
    a premise that Effect may change (`premises.md`, "The rule"). The guide leaves unspecified too, and no test holds,
    whether a fiber that the program interrupts as the run stops it dies of a defect, and which defects of several
    releases of one command or one subscription are in the cause.
  - The register is read once, as the run ends. One function runs the engine and ends it (`run` in `engine.ts`, called
    by `startWith`): its effects end once a defect is recorded (`died`), or as whoever runs it interrupts it, and the
    end follows. The run then reads the register, and ends with the defects first, in that order, then what else it
    ended with (`endedWith` in `core.ts`, which the tools end with too). Where `init` threw there is no engine, and the
    run reads it at once. The end of the engine reports nothing, since the register holds it all: it stops applying
    (`stopped`, its one check, read in `apply` before each message), stops the fiber of effects first and waits for it
    (`stop`), so that nothing forks while it reads the sets, interrupts the other fibers and waits for their releases,
    which record what they die of as they end. The stop of the fiber of effects has no mutation: the end interrupts
    every fiber at once after it, so only the scheduler of the tests reaches what it keeps. The end never begins inside
    a step: what waits on a death waits on the engine's `died`, which resumes it, for a defect recorded during a step,
    only as the outermost call returns, and an end that comes during a step, as whoever runs the program stops it on the
    stack of a listener that completed what it waits for, is marked as that call returns (`end`, `owe`), in the engine's
    `run` and in its finalizer. It may begin on the stack of the dispatch, once it has applied, on that of a read of the
    model outside a step, once the model's slot is written, and on that of `die` and of a fiber that dies, as each
    records ("A step, and who may enter it").
  - From the first defect on, the run applies no message: it calls no `update`, checked in the thunk before each
    message, with the end (the loop of `apply` in `engine.ts`), the only check. A defect in the thunk stops the step
    there: one of `update` changes nothing, and one of `onApplied` or of `subscriptions` leaves the state and its keys
    as they were, tells no listener and offers no job, so that a state is current only once its keys are; one of a
    listener is in `'render'`, and one of `onEvent` in `'onEvent'`, the others still told. A step whose `update` ran
    before goes on whole, its job included, until the end stops the fiber of effects. Never add a check in the middle of
    a job: it would leave a state whose commands never started, which `onApplied` heard of
    ([`single-owner.md`](records/single-owner.md)).
  - What an effect of the program does once started is its own until the end interrupts it, and so is what a renderer
    reads: `model()` checks no register.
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
    job), unless the program has died. It reads each model in its listener (`readEach`), so a defect of `makeModel`
    is the run's, and the scenario races only the end of the run. A scenario of `rehearse` goes on after a death: each
    call of it then fails with the defects, by the check of the register in its thunk ("The testing tools behave like
    the engine").

## A step, and who may enter it

A step is what one message comes to, once the engine is seen to still apply: the check of the message's start, `update`,
the option that hears it, the new state with its keys, the notice of each listener, and `onEvent` for each event
(`applyOne` in `engine.ts`). The outermost call of `apply` does the step of its message, then that of each message sent
meanwhile, and does in its `finally` what they owe: the offer of the jobs, the wake of a death, the mark of an end, the
waits of `drive` (`owe`). A read that makes a model outside a step is an outermost call too, with no step: `enter`,
which both go through, is the one place that sets `applying` and does what is owed. `makeModel` is pure, so nothing is
sent there.

A step calls code that is not the engine's: `update` and `subscriptions`, the options, `onEvent` among them, and the
listeners. That code may call the engine back, and may wake a fiber that does, on the same stack, since a fiber that
waits on a `Deferred` runs where it is completed (`premises.md`). So a step is not whole because nothing else runs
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

- A read (`current`, `active`, `model()`) gives the state that is current then: the one of before the step in an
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

A tool that plays a program gives its scenario no way into a step: no tool takes an option that hears one, and the one
listener of a tool reads a model, and in `drive` owes the wake of its waits as the outermost call returns (`owe`). So a
call that a wait makes acts there, as one made right after the call.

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
- **Inside a call of a tool**: in the fiber of a command that a call of `rehearse` or of `simulate` forks, awaits and
  stops (`runFirst` in `testing/stage.ts`), as the scenario waits for the call. The command runs there to its end, its
  answer applied in that fiber, and only an interruption of whoever runs the tool cuts the wait. `drive` has none: its
  commands are the run's, started in a job.
- **In a callback of a step**: on the stack of an option, of a notice, of `onEvent`, or of a fiber that one of them
  wakes.
- **In a wake of the `finally`**: on the stack of what the outermost call owes as it returns, its steps done (`owe`):
  what waits on `died` or on an end, and the waits of `drive`. A message sent there is the outermost call of its own. A
  read that makes a model outside a step has the same `finally`. A defect that `die` or a fiber that dies records
  outside a step wakes at once, on the stack of what records it: the same moment, with no call to return, since neither
  writes anything after ("A step, and who may enter it").
- **During the end**: from the mark of the end (`stopped`) until the run has ended. A rehearsal and a simulation have
  no end of their own: nothing of theirs outlives a call.

Each cell names what reaches it: the search (`src/interleaving.test.ts`), the sweep (`src/testing/contract.test.ts`,
"the run and each tool, interrupted by whoever runs it at any yield of the scheduler"), or a test file, whose tests the
list below names. "None yet" is a cell that a page shows and no test reaches: it is owed a generator of the search, or
a row of `contract.test.ts` (`ROADMAP.md`). "Unspecified" is a cell that no page shows ("Deciding" in
[`AGENTS.md`](../AGENTS.md)), and "no entry" one where the actor cannot call the engine.

|                                | Between two tasks              | In an act of the user                 | At a yield                                      | In a job           | Inside a call of a tool                          | In a callback of a step       | In a wake of the `finally`                                     | During the end                                |
| ------------------------------ | ------------------------------ | ------------------------------------- | ----------------------------------------------- | ------------------ | ------------------------------------------------ | ----------------------------- | -------------------------------------------------------------- | --------------------------------------------- |
| The program's effects          | the search                     | as between two tasks                  | the search                                      | `contract.test.ts` | `contract.test.ts`                               | unspecified: no page shows it | `start.test.ts`, `contract.test.ts`                            | the search, `run.test.ts`, `contract.test.ts` |
| The renderer                   | the search, the bridges' suite | `snabbdom.test.ts`, `browser.test.ts` | the search                                      | no entry           | no entry                                         | the search, `engine.test.ts`  | no entry                                                       | the search, `engine.test.ts`, `run.test.ts`   |
| Whoever runs the program       | the search, `start.test.ts`    | as between two tasks                  | the sweep as the run begins, the search past it | `engine.test.ts`   | no entry                                         | the search, `start.test.ts`   | the search, `engine.test.ts`, `start.test.ts`, `drive.test.ts` | `contract.test.ts`                            |
| The scenario of a testing tool | each tool's tests              | no entry                              | the sweep                                       | `drive.test.ts`    | the sweep, each tool's tests, `contract.test.ts` | no entry                      | `drive.test.ts`                                                | `contract.test.ts`                            |

- **The program's effects** are a command, a subscription and what they release: they send an answer, a message or an
  end value, die, interrupt themselves, and end.
  - Between two tasks and at a yield, the search draws each of them (`Fates`), under the scheduler of the tests, which
    makes any fiber yield between two of its steps.
  - In a job, a subscription sends as it starts, and the job of its message comes after the one under way
    (`contract.test.ts`, "a message heard while the job of its own start is under way"). The subscriptions of the
    search wait a turn before they send.
  - Inside a call of a tool, a command answers, answers nothing, dies, dies as it releases, interrupts itself, is
    interrupted by another fiber of the program as it runs and as it releases, and has ended as an interrupter that it
    left interrupts its fiber, while the next command runs or between two calls of the scenario, each as in the run
    (`contract.test.ts`, "the fates of a command, in the run and in each tool").
  - In a callback of a step, an effect acts only where a listener or an option wakes it: no page shows one. A message
    that it would send there waits in `pending`, as any does.
  - In a wake of the `finally`, an end that a defect begins stops them on the stack of the dispatch (`start.test.ts`,
    "the end of a run"). A command that a service of the test's holds, freed by a scenario of `drive` that the return of
    the call woke, answers there, in an outermost call of its own, as one freed right after the call does
    (`contract.test.ts`, "the program's effects, in a wake of the finally, under drive").
  - During the end, one sends, dies or interrupts itself as it is stopped, or waits for the release of another
    (`run.test.ts`; `contract.test.ts`, "an end where the release of a fiber waits for the release of another"; the
    search, "once the run has ended, the subscriptions and the commands have released all").
- **The renderer** is a listener of the `App`, a handler of a view and a draw: it reads the model, sends, stops or adds
  a listener, throws, and gives `die` what a draw threw.
  - Between two tasks and at a yield, the user of the search acts on a model read before, from before the run begins
    until after it has ended, each act at the turn that the scheduler gives it; the bridges' suite
    (`bridges/bridge.test_suite.ts`) does so in a DOM.
  - In an act of the user, a handler of the view has sent, or an effect of the program, and the bridge draws: a draw
    there would add, change and take away handlers of the event under way, and give back a prop whose element has yet to
    report (`bridges/snabbdom.test.ts`, "a draw in the middle of an event, between two of its listeners", where a
    listener of the test's runs the microtasks as a browser does, and "a draw that comes before a browser has reported
    what the user changed"). A browser alone orders the events of an act of the user: a click on a checkbox, on its
    label and by the space key, on a radio, a key in a select, and a click that opens or closes a panel, and a text
    dragged into another field, are in `bridges/browser.test.ts`, with snabbdom and with React. The same file draws each
    control (a checkbox, one that hears its own click too, a radio, a range, a select, a text field), with each bridge,
    in a row that hears the mouse, key, `click` or `input` events of the act that changes it, stored and rejected: the
    generator that this cell lacked, which shows what one browser alone does. And it draws each with no handler, as the
    state locks it, alone and in such a row, whose message is rejected or unlocks it.
  - In a job it has no entry: a notice of a message sent there is a callback of its step.
  - Inside a call of a tool it has no entry: no tool gives a renderer its handle, and the one listener of `rehearse`
    reads a model.
  - In a callback of a step, the listener of the search reads the model, sends and throws. One that stops, or adds
    another, in a notice is in `engine.test.ts` ("a listener stopped during a notice is not told of it, and one added
    during a notice is told from the next").
  - In a wake of the `finally` it has no entry: the engine tells no listener there.
  - During the end, and after it, a dispatch applies nothing, a model read is still made, and `die` throws back what
    the cause lacks (`engine.test.ts`, "the end of the engine"; `run.test.ts`, "die").
- **Whoever runs the program** starts it, forks `run` and interrupts it, gives the options, which hear each step, and,
  as its parent, tells it messages and hears its events.
  - Between two tasks, the search tells the program a message between two acts, and interrupts the run when the program
    is quiet, a second time where it stopped the run before, and `start.test.ts` runs a program twice, late, or never.
  - At a yield, the sweep interrupts the run at each yield of its beginning, of a program that holds a command and a
    subscription from its first state. Where a message sent before the run took a key away, the fiber of effects stops
    that key, and the end stops that fiber first and waits for the release: a run interrupted at each turn of it is in
    `start.test.ts` ("interrupted while a key that a message sent before it took away is released"), and no row of the
    sweep, under whose scheduler the stop comes before the subscription has acquired anything. Past the beginning, the
    search stops the run before an act, once it has started an effect, while the user goes on acting, jobs are under
    way and releases are awaited (`Stop` in `src/interleaving.test.ts`).
  - In a job, the end begins where a command or a subscription that the job starts makes whoever runs the program stop
    it (`engine.test.ts`, "a command whose runCommand begins the end of the engine as it is called is interrupted by
    that end", and the same of a subscription).
  - Inside a call of a tool it has no entry: a tool has no `run`, and whoever runs a tool is of its scenario.
  - In a callback of a step, the options and `onEvent` hear and throw in the search, and `onEvent` tells the program a
    message there. `Host` may be unmounted there too, by the state that an event sets (`bridges/react.test.ts`, "an
    application that unmounts Host as it hears the first step of a program started again ends its run"), and the search
    stops the run there. Whoever runs the program stops it there through a fiber that awaits a `Deferred` that a notice,
    or `onApplied`, completes, as the test of the example `bounce` does (`start.test.ts`, "the end of a run"), and the
    search draws such a stop, with a message that the listener sends after it in the step: Effect resumes the fiber that
    stops it inside the step, unless the scheduler of the tests makes it yield as it resumes. From `onIgnored`, and by
    plain code that interrupts the fiber in the callback itself, no page shows it: unspecified, and the search draws
    them at the price of the same generator, so a failure that only they meet is no finding.
  - In a wake of the `finally`, the run ends itself as `died` wakes it (`engine.test.ts`, "died wakes no fiber inside a
    step: a defect a listener throws completes it once every listener is told"; `start.test.ts`, "the end of a run"),
    what whoever runs it does with its cause included. The search has whoever runs the program read the model and send,
    in an `onError`, as each run ends: on the stack of the read whose model ends it too (`run.test.ts`, "a model that
    throws is made once, and is one defect, though whoever runs the program reads it as that defect ends the run").
    `drive`, which runs the run, interrupts it as its scenario returns from a wait that the return of the call woke
    (`drive.test.ts`, "drive's send, made by a wait that a step wakes").
  - During the end, a second interruption of the run, as a `stop` of "Running" called twice makes, ends with the first
    once the run has ended (`contract.test.ts`, "whoever runs the program, during the end of the run").
- **The scenario of a testing tool** is the calls of a `Driver` or of a `Rehearsal`, and whoever runs the tool, who
  may interrupt it. A scenario plays a rehearsal, so its calls come one after another, each whole as it returns: a
  call from another fiber, and a call interrupted, are unspecified ("Rehearsal"), and a rehearsal has an entry only
  between two tasks, at a yield, and inside a call, where whoever runs it interrupts it. The cells of a job, of a wake
  of the `finally` and of the end are `drive`'s, and no tool has an entry in a callback of a step.
  - Between two tasks, each tool's tests and `contract.test.ts` make their calls one after another.
  - At a yield, the sweep interrupts `drive`, `rehearse` and `simulate` as they begin.
  - In a job, a scenario of `drive` begins, in the one that the tool asks for once the jobs of the first state are done
    (`began`), and goes on as a subscription that starts completes what it waits for (`drive.test.ts`, "a wait that
    ends once a model shows a step does not wait for the step's commands, which start after it").
  - Inside a call of a tool, whoever runs it interrupts it while a command runs, and the call stops the command's fiber
    with the run's mark and waits for what it releases: the sweep, of a rehearsal and of a simulation while a command
    holds what it acquired, and `rehearse.test.ts` and `simulate.test.ts` ("rehearse, interrupted by whoever runs it";
    "interrupted while a command runs, it ends interrupted, with no defect"). An interruption that comes as `runCommand`
    is called lets the command's effect begin, as in the run (`contract.test.ts`, "a command whose runCommand is called
    as whoever runs the tool interrupts it"). No call of the scenario's comes there: its fiber waits for the call.
  - In a callback of a step it has no entry: `drive` takes no option, and its listener only reads a model. A test
    that hears each step starts the program, forks its run, and interrupts it at its end, as
    `examples/bounce/bounce.test.ts` does: that is whoever runs the program.
  - In a wake of the `finally`, the waits of `drive` go on as the return of the call wakes them (`drive.test.ts`,
    "drive's send, made by a wait that a step wakes").
  - During the end, a fiber of the test's calls once `drive` has ended (`contract.test.ts`, "a fiber of the test's that
    sends once the tool has ended"), and the end comes while a job waits for a release that waits for another that the
    end alone gives, of a model that dies, or as the scenario returns or fails (`contract.test.ts`, "an end that comes
    while the job that stops a key waits for a release that only the end gives").

## What the engine keeps for itself

- **A child's model and its lifted keys are kept by its instance** (`models` and `lifted` in `compose.ts`), for as
  long as that object lives: they rely on `makeModel` and `subscriptions` being pure and on states never mutated. The
  instance is at one place, and replaced with the child's state, so its keys carry its place and its number with no
  check, and an instance kept with the very same state keeps the very same model, whatever value the state is. A lifted
  key holds no subscription.
- **A state that changes no key costs a lookup for each key** (`reconcile` in `core.ts`): where no key appeared and
  every active key was found, none went either, and the active ones are left the very same. Whether a key is active is
  asked once, for that shortcut and for the starts, so that no check stands in front of another. A key that stays is
  kept as the listing that started it gave it.
- **A child's dispatch is the same while anyone holds it** (`forwardTo` in `dispatch.ts`): kept weakly by its parent's
  dispatch, its name, its id (by `Equal`) and the instance it names, and removed by a `FinalizationRegistry` once
  collected, or by the dispatch that takes its place before that callback has run. Never hold them strongly: ids that
  are never reused, and the instances of a child that starts again, would pile up for as long as the run lasts.
- **A run that goes on keeps nothing of the steps it has done**, but what waits. What lets go of each:
  - A state is replaced by the next (`current` in `engine.ts`), and the model read last goes at the next state, read
    again or not (`last` in `run.ts`). A message leaves `pending`, and a job `waiting` and then the queue. A command's
    or a subscription's fiber leaves its `FiberSet` or `FiberMap` as it ends, and Effect keeps nothing of it nor of
    what its scope released (`premises.md`). A listener stopped leaves `listeners`. A child's model and dispatch are
    kept weakly.
  - The first step goes as any other: the next state replaces its own, and its commands and its keys are a job. No
    closure that lives as long as the run reads that step, nor its keys, since it would keep them as a constant that
    nothing replaces: only the bodies of `partsOf` and of `assemble` do. Nor does one of `partsOf` read the program,
    whose `init` may hold a first step that nothing else holds (`{ ...program, init }`).
  - A bridge reads the model again at each new state while it draws: the bridge to snabbdom in the draw that each notice
    asks for, which replaces the model and the tree of the draw before, and `Host` in each notice, for as long as its
    run goes on (`hosted` in `bridges/react.ts`). The bridge to snabbdom keeps the handlers that an event found, and
    what they read, for as long as something holds the event (`heard` in `bridges/snabbdom.ts`). A bridge that is
    stopped is no listener, and the run keeps nothing of it.
  - The two tests of memory of a thousand rounds and more (`run.test.ts`), by collection and by the growth of the heap,
    hold what grows with the messages, those rejected too, and allow a few objects to stay. The ends of a run, what only
    the first step gives, what only a read replaces and the first and the last message, have a test each, by their own
    objects, with none allowed to stay. What lets go is an assignment that replaces, or a closure that does not read,
    not a check, so only the removal of a listener, the emptying of `last`, and the emptying of `pending` once the
    engine applies nothing (`engine.test.ts`, after a death) have a mutation: the tests were seen to fail under a
    retention of each of the others, written by hand on 21 and 23 November 2026, and met in the code on 22 December
    2026 for the first step.
  - A store, which a testing tool makes with no fiber of effects, keeps no job at all (`performed` in `engine.ts`), by a
    check with a mutation and a test of the heap (`engine.test.ts`): a job kept for each step would grow with the
    messages of a test.
- **`Host` tells its program what React shows, and hears it as React shows it** (`bridges/react.ts`). React may render
  `Host` and throw the render away, so nothing of a render reaches the application or a program on the page before React
  keeps it. React runs the effects of a render that it keeps alone. An insertion effect, which comes before any layout
  effect, keeps the props (`kept`), which a start and `onEvent` read. A layout effect, which comes before the browser
  paints, and again as React shows what `<Suspense>` hid, gives the events of the first step (`early`), and tells the
  value of `tell` that is another by `Equal` (`give`): react.dev, "useInsertionEffect", "useLayoutEffect", "<Suspense>".
  - The first `tell` is part of the first step (`begin`), as what a declaration tells a child as it starts: a program
    that React throws away has then told no option anything. `begin` is a function apart, so that no closure that lives
    as long as the program keeps that step.
  - The events of the first step are heard before any other. A component of the view may send in a layout effect, or as
    an element takes the focus, before `Host`'s own effect, and a command of a program that `<Activity>` starts anew may
    answer before React renders it: so each event has those that wait heard first.
  - A program that `<Activity>` starts anew is started outside a render, so what it throws is told as a death.
- **`Host` starts one run under StrictMode** (`bridges/react.ts`): it starts its run in a microtask after its effect,
  which its cleanup cancels, so that the commands of `init` start once
  ([`store-and-effects.md`](records/store-and-effects.md), "Decided", 4). The guide leaves it unspecified, since it
  rests on a premise of React.
- **`Host` reports a death once, where the run ends** (`bridges/react.ts`): the fiber that awaits the one `fork`
  returned gives what the run died of to `reportError`, whatever React does with a render. `Host` throws it too, in
  each render, for an error boundary to draw its page, while the effect that ran the program lasts: the state keeps the
  death with a flag of that effect, which its cleanup alone writes, since `<Activity>` keeps the state of a `Host` that
  it hides, and shows again a `Host` that starts anew. A run whose effect has ended sets no death: it may end after the
  death of the run that the next effect started, whose place it would take. Nothing marks whether a boundary got what a
  render threw: React may drop that render, hold its commit back, or render at once again without `Host`, and tells a
  component of none, and each mark that `Host` kept lost a death ([`rejected.md`](rejected.md), "A death of `Host`'s
  run told once"). A defect of `makeModel` is told as the run ends, by that death alone: the model that `Draw` reads
  never throws past the first, which is read before the run is forked, so `Draw` throws nothing of a run that has ended.
- **No span lives as long as the run**: the `run` and the engine's `effects` are untraced, and a command or a
  subscription sees the span of whoever runs it as an external one, since Effect keeps every log as an event of the
  current span until it ends. That is a step of what its fiber runs (`underExternalSpan`, in `commandFiber` and
  `startFiber` of `shell.ts`), not of whoever forks it: so a command of `rehearse` or of `simulate`, whose fiber its
  call forks, logs where a command of the run does (`contract.test.ts`, "what the commands log, under a span of
  whoever runs the program"). The fiber of effects sees that span as it is, and logs nothing.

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
    fork, the wait and the stop in one region nothing interrupts but in the wait (the fiber of a command that
    `runFirst` of `testing/stage.ts` forks); or `FiberSet.run` and `FiberMap.run`, which fork and add in one step.

  Every fiber the engine and the tools fork, each side of a race included, is interruptible, though forked where
  nothing interrupts: Effect's forks and races make it so, as documented. What cannot be one thunk with its check, as
  the first step of an effect of the program, is no act the guide promises about.

  A thunk writes first and offers or completes last. In the engine, what a step leaves to offer or to wake is owed, and
  done in one place, the `finally` of the outermost call (`enter`), once every step of the call is written and every
  listener told, or the model read is kept (`owe`): the jobs offered, what waits on `died`, the mark of an end, and the
  waits of `drive`. So the engine and the tools wake no fiber inside a step: one that a callback of the step wakes
  enters as "A step, and who may enter it" says. What records a defect outside every call of the engine writes nothing
  after it (the same section). The check of `owe`, its loop in the `finally`, and each entry that owes have a mutation,
  whose killers rest on a fiber resumed on the stack of whoever completes its `Deferred`, a premise of the tests alone.
  A wait of `drive` reads each model in order, from a place of its own among the models `drive` read (`place` in
  `drive.ts`), never only the latest; the models are kept from the oldest place a wait holds, and a wait lets go of its
  place however it ends. That the effects of a step start only once its call has returned rests on the queue resuming
  the fiber of effects in a task, which the guide leaves unspecified. So a subscription that an event asks for hears
  nothing more of that event, which no test holds ([`rejected.md`](rejected.md), "A bound on how far the effects lag
  behind the state"). A region nothing may interrupt holds no code of the
  program, but it is no exemption: whoever runs the program may interrupt its fiber at any yield of the scheduler,
  before the region or where `restore` makes it interruptible. One test sweeps that interruption over every yield of
  whoever runs the run, `drive`, `rehearse` and `simulate`, on Effect's own scheduler, given a program that holds a
  command and a subscription from its first state, and checks that each was never begun or is stopped, with no fiber
  left and nothing held as it ends (`contract.test.ts`, "the run and each tool, interrupted by whoever runs it at any
  yield of the scheduler"). It kills the mutation that takes out the region of `run` (`startWith` in `run.ts`), of
  `runFirst` in `testing/stage.ts`, by the row of `simulate`, whose scenario runs a command, and of `drive`. The region
  of `Stage.play` keeps only the read of the register as an interruption ends the scenario, which a program that dies of
  nothing does not show: `rehearse.test.ts` kills it ("a defect of what the command it was running releases fails it,
  once, before the interruption"). One has none: the region of the fork of the fiber of effects (the end of `effectsIn`
  in `engine.ts`), which only keeps that fiber for the end to stop first: without it, `FiberSet` and `FiberMap` still
  stop what that fiber forks late, and only the order of the releases at the end changes, which the guide leaves
  unspecified, as for the stop of the fiber of effects. The checks beside them have mutations with deterministic
  killers.
- **What the engine gives a testing tool is its store** ([`one-engine.md`](records/one-engine.md), "What the engine
  gets", for how it came to be).
  - `Engine.store` makes the half of the engine that applies messages, by plain code, with no effect: `current`,
    `subscribe` and `dispatch`, which a handle is made of (`partsOf` in `run.ts`), `send`, which applies a message as
    its source sends it, the parent among them, and returns what it came to, so that a tool knows the commands and the
    events of every step, `active`, the keys of the current state, and `enter`, the call in which the handle makes a
    model. A store keeps no job, since nothing would do it.
  - `Engine.build` makes the engine over the same store (`assemble`), given the program's `runCommand` and `listen`,
    and adds the effects: `effects`, `died` and `run`, and two that `drive` is given through `startWith`:
    `after`, a job that only tells, done once every job before it is, and `owe`, what is done once no step is under
    way, where `drive` wakes its waits.
  - They add no premise, and each has a test in `engine.test.ts` and a mutation.
- **The testing tools behave like the engine** where it is deterministic, with the test as the scheduler ("Testing
  tools" in the guide), since a tool that plays a program applies its messages by the engine's thunk. `rehearse` and
  `simulate` play on a store of the engine (`Engine.store`), with the register of the run: the step is the engine's,
  held by its tests and mutations, and a command runs in a fiber of its own by the function that the run's fiber of a
  command runs it by (`commandFiber` in `shell.ts`): its scope, its site, its root, its record and its span. `drive`
  acts only as a user
  can, through `run` and the run's dispatch. A tool decides at most when a command runs, when a subscription's message
  is heard, and what fails the test; it makes no step, no scope of a subscription or a command, and no site of a
  defect.
  A state it makes is one that a start makes, `stateOf` with the states given for the children in place of their first
  states: so what holds of the states that the program makes holds of it, and a test over random histories starts from
  each: `composition.test.ts` from a start, against a model of the composition written apart, and `compose.test.ts`
  ("what a declaration tells the children of a state that stateOf makes, over random histories"). The lint holds
  its boundary with the engine: a module of `src/testing/`, its tests aside, takes of `core.ts` and `shell.ts` only the
  names of the allow-list in `.oxlintrc.json`, by name, and a name added there is read against this rule.
  `src/testing/contract.test.ts` gives the same program and messages to each tool and to the run, and a difference found
  is a `test.failing` there and an item of `ROADMAP.md` until it is fixed.
  - **The scenario plays the program.** `update` hears of a command only as it answers, so it cannot tell a command
    under way from one pending: every order in which messages and answers may arrive is a sequence of calls, and a
    rehearsal needs no two commands at once to say one. So `rehearse` and `simulate` run no fiber of effects, no job
    and no end of an engine, and no call of theirs waits on another fiber but its command's: nothing of a call is to be
    cut by an end, a death or an interruption but that wait, and the bugs of the tools were in such cuts
    ([`rejected.md`](rejected.md), "One engine under the run and the testing tools, in other forms"). The lint keeps
    `rehearse.ts`, `simulate.ts`, `stage.ts` and `ledger.ts` from a fork, a race, a `Fiber` and a `Deferred`, but for
    the two lines of `inOwnFiber`, which `runFirst` calls. A call made from another fiber, and a call that is
    interrupted, are unspecified ("Rehearsal"): they get no test but an invariant's, as what an interrupted call
    leaves of its command (`contract.test.ts`, "a command whose runCommand is called as whoever runs the tool
    interrupts it"), which kills the mutation that takes out the region of `runFirst`.
  - A call is decided in one thunk with the check of the register, the only one (`call` in `testing/stage.ts`): after a
    defect it calls nothing of the program, and fails with the defects. A call that applies a message gives it to the
    store's `send` in that thunk, lists what it came to as `send` returns, its commands pending from then on
    (`ledger.ts`), and ends with the defects where its step met one: a step that a defect stopped, and one that went on
    whole past a defect of a later model, which `readEach` recorded in its listener. `hear` finds its key in the
    current state in the same thunk, so it never gives the store a message whose start is gone. A tool names a value in
    its errors by one function (`failure` in `testing/failure.ts`), which throws nothing: what a value throws as it is
    named is a failure of the test, no defect, and the tool's error comes first, with what was thrown as its `cause`.
  - A `run` checks the register, takes the oldest pending command that its `select` matches (`Ledger.take`) and calls
    `runCommand`, in one thunk, in a region nothing interrupts but in the wait below (`runFirst` in
    `testing/stage.ts`). The effect then runs in a fiber of its own (`commandFiber`), which the call forks with
    `Effect.forkChild` at once, so that it begins as in the run, waits for, and stops with the run's mark
    (`stopping`), a stop that does nothing once the fiber has ended. Its answer is applied in a thunk of its own, in
    that fiber, once the command's scope has closed. The store checks the register as it applies (`apply` in
    `engine.ts`), so an answer that comes once the program has died is applied by nobody. The call never joins the
    fiber, as the run joins none, whose exit would add the interruptions that it received: it fails with how it was
    interrupted, or with the defects of the register, as every call after a defect does. What a command is to the test
    is whether it is pending, and the ledger holds nothing else: a transition takes it (`ledger.ts`), tested on its
    own.
  - So a command has in a tool what it has in the run: a fiber of its own, which ends with it, and which only its
    `run` stops, as only the run stops a fiber of the program. It takes the stop of whoever runs the tool for what it
    is, and an interruption that the program makes for a defect in `'command'`, as in the run; and what the program
    makes of that fiber, once the command has ended too, reaches no other (`contract.test.ts`, "the fates of a
    command, in the run and in each tool"). That is why a command has a fiber of its own: whoever runs a tool
    interrupts it with no mark, and that interruption lands on the wait of the call, which stops the command with the
    mark; in a fiber shared with the scenario, a command could not tell the two, and the scenario would receive what
    the program made of the command. An interruption that comes as `runCommand` is called lets the command's effect
    begin, as in the run (`contract.test.ts`, "a command whose runCommand is called as whoever runs the tool interrupts
    it").
  - `Stage.play` forks nothing: the scenario runs in the fiber of whoever runs the tool, and the stage ends with the
    defects first, then what the scenario ended with, or how it was interrupted (`endedWith`), read in a region
    nothing interrupts but in the scenario.
  - `simulate` shares with `rehearse` `testing/stage.ts` (the ledger of the commands, a call, a message applied, a
    command run, the play of the scenario). It has no handle and no model. It runs the commands oldest first until none
    is pending, applies each message of the test as a dispatch, and runs them again, all as one scenario of the stage;
    it fails on no command left.
- **Windows of absence.** A test that checks that something does not happen awaits a witness where a correct run gives
  one: a command of a later state, a dispatch that has returned. Where none can, since what would signal the absence is
  what does not happen, the test sleeps once a signal it awaits has come, under a `TestClock` where it can be, and says
  so where it sleeps, in a comment that begins "A window of absence": a search for the words lists them. So a loaded
  machine can only let a mutant survive, and the runner of the mutations runs a killer that passed under its mutation
  again, alone, before it reports a survivor. The scheduler of the tests could await quiescence instead, and does not
  ([`rejected.md`](rejected.md), "The checks").
