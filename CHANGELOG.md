# Changelog

Versions follow [semantic versioning](https://semver.org): before 1.0, a breaking change raises the minor
version, and everything else, features included, the patch version. Under "Guide" are only the
rules and the advice that change how to write a program: nothing there changes what the package does.

## 0.14.0 (2026-12-26)

### Added

- `onDied`, an option of `start` and of `Host`, hears the step to start a program again from once its run has died: its
  last state, and the commands that have no answer in it, those of its children too.
- `standalone` makes a program that names an `input` into one that reads nothing, to `start` it, or to give it to a
  testing tool, with no parent: its flags hold the first value, and `InputChanged` tells it another. `record` keeps the
  sessions of the program so made, which `replay`, `shrink` and `sessionCodec` take, the last with a schema of `input`.

### Changed

- **Breaking**: other flags no longer start a child again: it starts from its flags, and takes no others. A child alone
  with flags, of `child` or `childWhen`, says who it is with `key`, which is required: another key starts it again.
  Upgrade: `child(p, { flags })` becomes `child(p, { flags, key: flags })`, and `childWhen(p, { there })` becomes
  `childWhen(p, { flags: there, key: there })` (see the next entry). The compiler finds these. It does not find
  `childById(p, { flags })`, where a row keeps its state under other flags: the row reads what changes as its `input`,
  or is listed under another id. Where an id is a place in the list, a row dropped gives its state to the next: give
  each row an id of its own.
- **Breaking**: `childWhen` takes the flags of a child in `flags`, an `Option` of them, as `child` and `childById` take
  them in `flags`. Its `there` is for a program without flags, and gives a boolean.
  Upgrade: for a program with flags, rename `there` to `flags`. The compiler finds each.
- **Breaking**: the `tell` of a declaration is gone: a child names an `input`, which its declaration gives from the
  parent's state, and which each of its functions of a state takes last: the type `Update` names it in a fifth
  parameter. The `tell` of a step stays. The two errors of `stateOf` that came of a declaration's `tell` are gone.
  Upgrade: `childById(row, { ids, tell: (s) => ({ _tag: 'LockChanged', lock: s.lock }) })` becomes
  `childById(row, { ids, input: (s) => s.lock })`, and the child loses the external message and the field that kept it.
  A parent that names an `input` gives its `init` as a function. The compiler finds each. A test takes the `external`
  and the first state of such a program from `standalone(row)`: `standalone(row).init({ input }).state`.
- **Breaking**: `Host`, of `./react`, takes `input` in the place of `tell`: the value that the program reads, made in
  each render, and required where the program names one. Its `options` hear the program as `standalone` makes it. The
  first view model is still made of the first value, which can start no command and raise no event any more.
  Upgrade: `tell={{ _tag: 'RoleChanged', canEdit }}` becomes `input={{ canEdit }}`, and the program loses the external
  message and the field that kept it. The compiler finds each `tell`, once the `program` beside it compiles. To act on
  another value, see "Recipes", "A part that acts as its input changes".
  For a moment, `start` the program, tell it, and draw it with `Draw`.
- **Breaking**: what a view reads is called the view model, no longer the model: `makeModel` is `makeViewModel`,
  `ModelOf` is `ViewModelOf`, and `model`, as a program names it and an `App`, a `Rehearsal` and a `Driver` give it, is
  `viewModel`.
  Upgrade: rename each first, and compile after: one `makeModel` left makes many errors elsewhere. The compiler does not
  find two: `model` in `program<{ … }>`, which it takes for a type not named, so the view model is inferred and no
  longer checked; and `makeModel` in a program spread anew, as `{ ...program, makeModel }`, which is left unused. Search
  for both.
- **Breaking**: `DefectSite` gains `'onDied'`. Upgrade: a `switch` over it, with no default, needs the new case.
- With children by id whose `flags` are made anew at each call, a step of the parent costs up to twenty times less.

### Fixed

- `shrink` could leave in a step that could go, where the session begins at a state whose children by id had changed
  their order.

### Guide

- "Recipes": a program with children starts again after a crash too, from the step that `onDied` gives, with no code of
  its own that lists what it waited for. A payment starts again from its `init`.
- "Recipes": a seat that the page buys, though the part that held it leaves, is kept by the client that pays, and by no
  command of the part, which may never start.
- "Running": before a program is started from the step of `onDied`, the step makes anew what the state says of anything
  that ended with the run, as a seat that a layer of the run held.
- "Bridges": a component of the view may give the page a handle, which sends a message for a moment under `Host`.
- "Events and external messages": a child reads what holds in its parent. To act as it changes, it is told by the step
  that changes it, listens under it, or, under `Host`, has its view send a message.
- "Structuring a program": load with a subscription, which stops when the page is left, and starts by itself in a
  program started from a state that waits for it.

## 0.13.1 (2026-12-26)

### Added

- `@fgaudo/effect-tea/recorder`: `record` keeps the messages of a run as a session, `sessionCodec` writes it as JSON,
  and `replay` plays it again, with no effect, on the same program or on a mended one. `shrink` finds a short part of
  the session of a run that died, which dies of the same defect.

### Fixed

- A message of one row of a long list cost four to nine times as much once the list was the child of a page, and more at
  each level above. Now a level adds little: with 1000 rows that all listen, 142 µs become 201 on Bun, where they became
  670.
- The `output` of a child was computed again at each read, though the child had not changed, and more often at each
  level of a tree that reads it. Now it is computed once for each state of the child, as its model is.
- `Host`, of `./react`, showed the page of error in the place of a program started anew, where `<Activity>` hid it as
  its program died, with the error boundary inside `<Activity>`. Now the program starts anew as it is shown again.
- `Host`, of `./react`, told and sent messages to a program that it had ended, where `<Activity>` hid it and showed it
  again while its `fork` was still opening what the program needs, as a layer: `onEvent` could hear one event twice, as
  one that asks for a save. Now such a program hears nothing more.

### Guide

- "Recording a run", a new page: hide what users typed before a session leaves the device, ask for a session with what
  the run died of, and pin the outcomes of a replay in a test.
- "Running": to play a run again, record it with `record`, and no more with `onApplied` and `applyAll`.
- "Running" and "Recipes": a command that may start only once something is saved, as a payment, is started by the answer
  of the save, which is a command too. "Running" advised to wrap `runCommand`.
- "Recipes": a program that nobody is there to start again, as at a ticket machine, starts again by itself, and from
  nothing saved after a few deaths in a row with the same value saved.
- "Structuring a program": what a program does once a time has gone by is a subscription that waits, and no comparison
  with a `now` in the state, which a system clock that is set moves.

## 0.13.0 (2026-12-25)

### Fixed

- A child could get its messages in the wrong order. This happened when a handler of `onEvent` listed a `tell` for a
  child whose declaration has a `tell` too. The child could get the handler's message first. Now it always gets the
  message of its declaration first.
- Children told by their declaration's `tell` could be told out of turn. This happened when a handler of `onEvent`, as
  it heard one of them, changed the value or started another child of their name: those still to be told were told at
  once, before the other events of the first. Now they wait until every event of the first is handled.
- `drawInto`, of `./snabbdom`, drew in the middle of an event, between two of its listeners. A checkbox or a radio in
  an element that hears its click, as a row, could not be checked, and one click could open a panel and close it.
  Now such a draw changes no handler of the event under way.
- `drawInto`, of `./snabbdom`, took back what the user had done to a controlled element where a draw came before the
  browser reported it: a click on that checkbox, a choice in a drop-down select in Firefox, or a text dragged from a
  field into another in WebKit. Now the element keeps it until it is reported, or drawn with another value: a change
  that is never reported, as that of a form's reset, stays until then.
- `drawInto`, of `./snabbdom`: a controlled element that the state locks, drawn with no handler, as a checkbox, kept
  what the user changed on the screen until the next draw. Now it shows the model again at once.
- `drawInto`, of `./snabbdom`: a field lost its focus, and the user's next keys, as the rows of its list changed. Now it
  keeps it, where the view gives it a `key`. In Chromium and Firefox a row that moves keeps its scroll too; in WebKit
  the rows around the field lose it.
- `Host`, of `./react`, lost what its run died of where `<Suspense>` hid it and it was unmounted soon after, where a
  transition of the application waited as the run died, and where it was unmounted before its run began, in the task
  that mounted it or while `fork` was still building a layer: now it reports it there too. A program unmounted in the
  task that mounted it is run, and interrupted at once.
- `Draw` and `Host`, of `./react`, drew late a message sent just after the first paint, where a second key took the
  place of the first. Now it is drawn at once, and the effects of the render that mounts them run before that paint.
- `Host`, of `./react`, under StrictMode, in development, started its program anew as `<Suspense>` showed it again: it
  lost what the user had typed, and interrupted the commands under way. Now the run goes on, as in production. So `Host`
  interrupts its run a microtask after React unmounts it, and no more in the same call, and a part that `<Activity>`
  hides and shows again at once, before any microtask, goes on too.
- A run kept its first state and the commands it started, for as long as it went on. It kept the state read last and its
  model too, until the next read. Now it lets go of them as it does of any other step, and `Host`, of `./react`,
  of the props of its first render and of what a run that has ended died of.
- A model that throws was made again, and gave a second defect that the run's cause did not hold, where whoever
  runs the program read `app.model()` as that defect ended the run. Now it is made once, and is one defect, also where
  `onApplied` or `onIgnored` reads it.
- The `tell` of a declaration was asked of states where no child of it is there, as before a `childWhen` opens: one that
  is a `defect` there ended the run. Now it is asked only where one is there.
- A step of a parent with children by id cost more where `ids` or `flags` gave a list made anew at each call, as
  `state.rows.map(…)`, of ids and flags that the state keeps: 125 µs for 1000 rows, and now 22 µs.
- `rehearse` did not compile on some programs started elsewhere, `{ ...program, init: { state, commands: […] } }`, whose
  commands were written there in place. Now it does, as `drive` does.
- `StateOf` and `CommandOf` of a program started elsewhere, `{ ...program, init: { state: "Open" } }`, gave `string` for
  a state that is `"Open" | "Closed"`, and `{ _tag: string }` beside its commands where its first step lists one. So
  did the types of a parent of such a child. Now they give the types of the program.
- `dispatchViolations` with `candidates` compared each candidate with every message of the model, so its time and its
  memory grew as the one times the other: 13.6 s and 3.6 GB for a list of 1600 timers, and now 2.9 s and 120 MB.

### Added

- Whoever starts a program is its parent. `start` takes `onEvent`, which hears each event of the program in the call
  that raised it, and gives `tell` beside `app` and `run`, which tells it an external message. So a program with events
  can be started: before, only a parent program could hear them. `onEvent` is required exactly when the program has
  events, and `tell` is there exactly when it has external messages.
- `Host`, of `./react`, takes `tell` and `onEvent`. `tell` is a value that each render gives, as a role: the program is
  told it as it starts, and again where it is another by `Equal`, and keeps what the user has typed. Before, an
  application gave a prop that changed only by starting the program again, and heard from it only by a command.
- `rehearse` and `drive` tell a program with `tell`, and `drive` takes one with events, which it lists in `events`.
- `EventsOption`, the type of the option `onEvent`, beside `FlagsOption`.

### Changed

- **Breaking**: `Origin` has a case more, `{ _tag: "Parent" }`, of an external message that whoever started the program
  told it, and `DefectSite` has `'onEvent'`. Upgrade: a `switch` over either, with no default, needs the new case.
- **Breaking**: `onApplied`, of a program with external messages, hears those that whoever started the program told it,
  and the messages of `onApplied` and of `onIgnored` are typed so.
  Upgrade: write `Applied<State, Message | External, Command>` where a function declared apart names the messages alone.
- **Breaking**: `simulate`, and its type `Simulated`, are gone: `rehearse` plays the same flow.
  Upgrade: rehearse `{ ...program, init: from }`, with `runAll` first and after each `send(() => Opt.some(message))`,
  then read `state`, `events` and `ignored`. Nothing lists the messages applied, nor the commands started. Pieces alone
  need `makeModel: () => null`, and with keys `listen: () => Channel.never`.
- **Breaking**: `Host`, of `./react`, shown again by `<Activity>`, starts the program from the `program`, the `options`
  and the `fork` of the last render. It started it from those of its first render. Upgrade: give `Host` a value kept
  from its first render, with `useState`, where the program must start from that one again.
- **Breaking**: `Host`, of `./react`, gives each run that fails or dies to `reportError` as it ends, and throws it to
  the nearest error boundary too. It reported only a death that no render had thrown.
  Upgrade: an application that sends on what its error boundary catches, and what the `error` event brings, now sends
  a death twice: send it from one of the two. With no error boundary, React reports what `Host` threw as well.
- `onApplied` and `onIgnored` may be functions declared apart with no return type, or call one that returns nothing: the
  types asked for the return type `undefined`. One that returns a value, an effect or a promise is refused as before.

### Guide

- The tutorial and the examples are drawn with React, and `counter` and `form` with snabbdom too. "Testing", "The view":
  in a DOM, a test of a React view acts on every button, field and link of the page.
- "Bridges" shows a part of an application in React whose props change: what holds is told by `tell`, an event asks the
  application for what is its own, and a new `key` starts the program again. "Coming from Elm or React" said that the
  application learns what the program does from a command. A save that must end is the application's: the program asks
  for it by an event, and is told how it goes.
- "Running": a session that holds what the program was told is played again one message at a time, with
  `program.external` for an external message.
- "Bridges", a new page, says what the package's bridges do and leave out. "Writing a bridge" is for another renderer,
  and shows a smaller example, `examples/bridge.ts`, in the place of the code of `./snabbdom`: it names what the example
  does not do. A bridge that you copied from `bridges/snabbdom.ts` gets none of its fixes: with snabbdom, import the
  entry.
- "Bridges", "With snabbdom": this bridge is kept as it is. It changes for a bug that a user reports, or for a newer
  snabbdom 3 that breaks it, and gets no new feature.
- "Bridges" and `drawInto`: give a `key` to a field where siblings before it come, go or change. With none,
  snabbdom may make it anew, or take it for another. They said that the bridge always keeps it.
- "Writing a bridge" asks four things more of a bridge of your own: a draw in the middle of an event changes nothing of
  it, one leaves a change that is yet to be reported, one follows the `input` of an element with no handler, and an
  element keeps its focus where it moves among its siblings.
- "Running": a run that reports its own crash does so with `Effect.onErrorIf`, as `logCrash` of `examples/crash.ts`.
  `Effect.tapCause`, shown before, reports no defect that the run meets as it is stopped.
- "Running" no longer names `pagehide` as a place to interrupt the run: a page that the browser brings back from its
  back/forward cache would answer nothing.
- "Subscriptions": a tick says how long its wait lasted, by `Effect.timed`, and `update` counts that. A timer that
  counts its ticks, as shown before, falls behind in a hidden tab.
- "Subscriptions", "Advice": a subscription is for a source for which a moment late does no harm. The view hears any
  other where an element does, as the drag of a slider, and code bound to the `App` where none does, as the address bar
  or a key pressed anywhere on the page. The guide made a subscription of the three, whose events could be lost.
- "Recipes", a new page, has code to start from for what many programs need, as a search that waits for the last key.
  Under `Host`, a component of the view hears a key pressed anywhere: "Subscriptions" asked for `start` there.
  Another gives the page around the program what the model holds, with no event for each change.
- "Subscriptions", "Advice": where a command sets the filter of a feed, its service waits for nothing as it takes one,
  and each item says its filter. Otherwise an item may be shown under another filter than its own.
- "Running": a program started from a kept state asks again, in the commands of its first step, for what that state
  waits for. A parent's state is not started from what JSON gives back of it.
- "Testing": compare a value that holds a `HashMap`, a `HashSet`, a `Chunk` or a `BigDecimal` with `Equal.equals`.
  `toEqual` can fail on two equal ones.
- "Testing": under `Host`, a test moves the time by a runtime that holds a `TestClock`, whose `runFork` is the `fork`.
- "Structuring a program", "Advice": the parent runs a save that goes on after its page is left, and tells the page how
  it goes.
- "Structuring a program", "Advice": in a long list whose rows are no children, keep the model of a row while the row is
  the same, and memoize the view of a row, so that a key draws one row and not all of them. And keep a tree flat, each
  item with the id of its parent.

## 0.12.1 (2026-12-20)

### Fixed

- `Host`, of `./react`, reports what its run dies of once it has unmounted where `window` is a global with an
  `ErrorEvent` and no `dispatchEvent`, as under React Native's jest preset on Node 26, instead of losing it.

### Guide

- "Rejections and defects", "Advice": where a branch that finds a bug knows a state that is right whatever the bug was,
  it takes a step to that state, with a command that reports the bug, instead of `defect`.
- "Subscriptions", "Advice": bind to the `App` a source that asks for an answer as it calls, such as Android's back
  button.
- "What an element gives" and "Structuring a program", "Advice": do not copy into the state what an element keeps by
  itself, as whether a list is scrolled.
- "Running": run a program with `Effect.runPromise(run)`, whose rejection reports a run that dies.
  `Effect.runFork(run)`, shown before, reports nothing.

## 0.12.0 (2026-12-02)

### Changed

- **Breaking**: unspecified, and no longer promised: what a call of a rehearsal does when another fiber than its
  scenario's makes it, forked or detached, or when it is interrupted. The scenario plays a rehearsal one call after
  another, and a `run` returns once its command's answer is applied.
  Upgrade: a scenario that forked `rehearsal.run(…)` to hold a command leaves the command pending instead, and runs it
  where the test wants its answer; one that forked a `send` or a `hear` calls it in line.
- **Breaking**: `drive` takes no option of `start`: `onApplied` and `onIgnored` are gone from `DriveOptions`, which
  holds `patience` alone and takes no type argument. So no callback of a test wakes a scenario inside a step.
  Upgrade: a test that hears each step starts the program with `start` and those options, forks its `run`, and at its
  end interrupts that fiber and reads its exit, as the test of the example `bounce` does;
  `DriveOptions<State, Message>` becomes `DriveOptions`. The compiler finds both.
- **Breaking**: `rehearse` runs no subscription, and `hearNext` is gone, with the last type parameter of `Rehearsal`,
  `SubscriptionServices`. `hear` applies its message at once to the key that `select` matches in the current state,
  where it waited for a key that had just appeared to start, and hears a key whose subscription has ended too.
  Upgrade: `rehearsal.hearNext(select)` becomes `rehearsal.hear(select, message)`, with the message that the test
  expects; `Rehearsal<…, CommandServices, SubscriptionServices>` drops its last argument. The compiler finds both.
- **Breaking**: the `listening` of `childById` lists the ids of the children that listen, among those that are there,
  and takes no id: `(state) => Iterable<Id>`. Its options compile in any order, where a `listening` that took the id
  was written after `ids` or `flags`. An id that it lists and that is not there, or that it lists twice, is no defect.
  An option of the other form, `ids` for a program with flags or `flags` for one without, is refused as a property
  that does not exist.
  Upgrade: `listening: (state, id) => test(state, id)` becomes
  `listening: (state) => state.ids.filter((id) => test(state, id))`, or a list of ids that the state keeps.
- **Breaking**: `rehearse` of a program without flags takes no options, where it took `{}`.
  Upgrade: `rehearse(program, scenario, {})` becomes `rehearse(program, scenario)`.
- **Breaking**: unspecified, and no longer promised: that `rehearse` lists in `pending` the commands of a message
  applied as a defect of the program came.
  Upgrade: a scenario reads `pending` before the defect, or not at all: the rehearsal fails with the defect.
- **Breaking**: an `onEvent` where no child has events does not compile, where it took any value.
  Upgrade: remove it: its handlers never ran. The compiler finds each.
- **Breaking**: no longer promised: that a message of a view whose dispatch names a child's instance is rejected once
  a parent above it, which the dispatch does not name, has started again. It is rejected at each level it names.
  Upgrade: the view of a child under a parent that may start again names the parent's instance too, as
  `forwardTo(forwardTo(dispatch, { _tag: "Page", instance }), { _tag: "Row", instance: row })`.
- A piece of `make` that the program's types do not name, as `update` with no `message`, and an option that a child
  does not take, as `there` in `child`, are refused as a property that does not exist: an editor no longer offers them.
- `rehearse`: a defect stops the program at once, as it ends the run, and the call that met it fails with it.
- `messagesSentBy` throws for a `thunk` whose selector is not the one of its view's root, as `thunk("section", …)` of
  a view that draws a `ul`: snabbdom draws the thunk's element, without the root's tag, id and classes.
- The effects of the first state, and of a message sent before `run`, start as those of every later state do, once the
  run's fiber of effects runs, and no longer on the stack of whoever forks `run`: the guide left that unspecified.
  Upgrade: a test that reads what a subscription or a command did on the line after it forks `run` awaits it first,
  as a `Deferred` that the effect completes as it starts.

### Fixed

- `drawInto`: the element of a `thunk` that skipped its view, then drew it again, ran the handlers of an older draw.

### Guide

- "Running", "Give slow work to a queue": the fiber that reports is run beside the run with `Effect.all`.
  `Effect.raceFirst`, shown before, dropped a defect that the run met as it ended.

## 0.11.0 (2026-11-28)

### Changed

- **Breaking**: a child alone that may not be there is declared with `childWhen(program, { there })`, beside `child`,
  and `child` declares one always there, with no `there`.
  Upgrade: `child(program, { there })` becomes `childWhen(program, { there })`.
- **Breaking**: `child`, `childWhen` and `childById` are functions of the package, and `program<…>()` returns only
  `make` and `withChildren`. In the call of `withChildren`, their options take the parent's state with no annotation;
  a child declared apart from it names that state, `(state: Own) => …`, and `withChildren` refuses a child declared for
  another state. `DeclareChild`, `DeclareChildWhen` and `DeclareChildById` take no type argument.
  Upgrade: import `child`, `childWhen` and `childById` from `@fgaudo/effect-tea`, not from `program<…>()`, whose
  `withChildren` stays; a child declared apart annotates the state in each option that takes it, `(state: Own) => …`;
  `DeclareChild<T>`, `DeclareChildWhen<T>` and `DeclareChildById<T>` lose their type argument.
- **Breaking**: the `makeModel` of a program without children takes its state alone, as its other pieces do: one
  written with a second parameter, which was `{}`, does not compile, nor does an empty `onEvent`, which only a parent
  takes.
  Upgrade: drop the second parameter of the `makeModel` of a program made with `make`, not `withChildren`, and its
  `onEvent: {}`.
- **Breaking**: the id of `childById` is the one that its options give, never one taken from the type it is assigned
  to. A `listening` that takes the id with no annotation is written after `ids` or `flags`: before them, it took the
  id as `any` in the call of `withChildren`, with no error, and it does not compile now, there or apart from it. A
  child declared apart with a type of literal ids, `ChildById<State, 1 | 2, P>`, takes `ids` that give them as such.
  `DeclareChildById` takes its type parameters as `State`, `P`, then `Id`.
  Upgrade: write `ids` or `flags` before a `listening` that takes the id; give literal ids with `as const`,
  `ids: () => [1, 2] as const`.
- **Breaking**: unspecified, and no longer promised: whether a call of `rehearse` that has applied its message, or its
  command's answer, as a fiber of the program dies fails with the defect or returns, where `run` and `runAll` failed
  with it at once. The rehearsal fails with the defect, as before.
  Upgrade: a test that expects such a call to fail with the defect expects the rehearsal to fail with it.
- **Breaking**: unspecified, and no longer promised: that a program whose `run` was interrupted before it began may
  still be run (`Started`).
  Upgrade: start the program again to run it again.
- The errors of `child`, `childWhen` and `childById`, and of `make`, `start`, `drive` and `rehearse` given a piece or
  `flags` that the program does not name, are at the option, and say what to write or the type it takes, in place of
  that it takes `never` or the error of another form.
- The types check what a program made by `make` can get wrong, and no more. A child written by hand as an object is
  no longer checked as a program, and an own message, command or key is refused only where its tag is the name of a
  child, not where it is `string`, a template or `unknown`. What such a form does is unspecified.

### Fixed

- `rehearse` applies a subscription's end value before a `hearNext` that waited beside the one that heard it fails.
- What the commands and subscriptions of `rehearse` log no longer piles up as events of the test's span, which stays
  the parent of the spans they open, as in the run.
- `InvariantDefect`, `ProgramDefect` and `CompositionDefect` can be passed where a class is asked for: to jest's
  `toThrow`, as "Testing" writes it, and to Effect's `Match.instanceOf` and `Schema.instanceOf`.
- A `run` interrupted as it began, at a yield of Effect's scheduler, could leave a program that had begun and was never
  stopped: it went on applying messages, a defect of a later one was reported nowhere, and a second `run` died as one
  run twice. A run that has begun now always stops the program as it ends.
- `applyAll`, `simulate` and `rehearse` copied the lists they return at each message, and `rehearse` its pending
  commands at each message and at each `run`, so a test of many messages took time quadratic in their number for those
  copies alone. They copy them no more.
- `messagesSentBy`, of `./snabbdom/testing`, called a listener drawn by a `thunk` with the node the thunk's function
  gave, where snabbdom calls it with the thunk's node: a handler that read the node's key or data sent one message in
  the test and another in the browser. It calls it with the thunk's node, as snabbdom does.
- A run that whoever runs it stopped from a listener, as a test does that awaits a `Deferred` the listener completes,
  could lose what the step still owed, against "Guarantees": a later listener's defect was reported nowhere, and a
  message an earlier listener sent in that step was not applied.
- A scenario of `drive` that an option woke inside a step, as a test does that awaits a `Deferred` its `onApplied`
  completes, acted on the state of before that step: its `send` selected on the model of before, and returned before
  `update` had seen its message, against the comment of `Driver`, and `waitFor` and `model` read that model too. Each
  call made there now waits for the step, and does what it does once the step is done.

## 0.10.0 (2026-11-27)

### Added

- `children.X.instance()` in `makeModel`, the number of a child's instance, and `forwardTo(dispatch, { _tag: 'X',
  instance })`, with `id` for children by id: a dispatch whose messages are rejected once the child has started again.
- A parent's own `subscriptions` takes its children's outputs last, as its `update`, `external`, `onEvent`, `makeModel`
  and `output` read them: `subscriptions: (state, children) => …`, of the children of the state it is given.
- `OutputsOf` and `TellOf`, read from a parent's children declared apart from `withChildren`: the `children` that its
  `update`, `external`, `onEvent`, `output` and `subscriptions` take, and the `Tell` of its `Step`, for a function
  written apart from `make`, as `examples/list/halting.ts` is.

### Changed

- **Breaking**: the peer dependency on `effect` is `^4.1.6`, where it was `~4.1.5`: every later Effect 4 is accepted,
  and 4.1.5 no longer is.
  Upgrade: `"effect": "4.1.5"` becomes `"effect": "^4.1.6"` in `package.json`.
- **Breaking**: `child(program, { flags })` declares a child with flags that is always there: `flags` gives its flags,
  not an `Option` of them, and its model, its output and the number of its instance are read with no `Option`. A child
  with flags that may not be there is declared with `there`, which gives `Some` of its flags where it is there.
  Upgrade: `child(program, { flags: (state) => state.page })`, where `flags` gives an `Option`, becomes
  `child(program, { there: (state) => state.page })`; where it always gave `Some`, give the flags to `flags` alone, and
  read the child with no `Option`. Where the flags are typed `unknown` or `object`, an `Option` is flags too and the
  old call still compiles, as a child always there: check each `child(…, { flags })` of such a program.
- **Breaking**: `hear` and `hearNext` of a rehearsal take `select: (key) => boolean` over the keys of the current
  state, as `run` takes one over the commands, in place of a key, and fail the test where it matches no key, or more
  than one. A test of a parent selects a child's key by its `_tag` with no count of the starts. What a key's `Equal`
  throws in `select` is the test's failure, not a defect of the program.
  Upgrade: `hear(key, message)` becomes `hear((listed) => Equal.equals(listed, key), message)`, and
  `hearNext(key)` becomes `hearNext((listed) => Equal.equals(listed, key))`; `(listed) => listed === 'ticks'` for a key
  that is a string.
- **Breaking**: `forwardTo` no longer takes a name whose type is a union of names, which could send one child's
  message as another's.
  Upgrade: call `forwardTo` once for each name, each a literal.
- **Breaking**: `stateOf` tells each child what its declaration's `tell` gives once the child is in the state given for
  it, as a start tells a child in its first state, so that each child of a state it makes was last told what the own
  state gives. It told the child first, and then put the state given in its place ("Testing").
  Upgrade: check each `stateOf` of a parent with a child declared with `tell`: a state given for the child that being
  told changes is now what its `external` makes of it, with what the parent's `onEvent` makes of its answer, or their
  errors.
- **Breaking**: unspecified, and no longer promised: that a state made by a program of another `tell`, and given as
  `init: { state }`, keeps what each child was told until the value changes. A parent's state given as
  `init: { state }` is one that the program made, or that `stateOf` made for it; a program without children may start
  from any state of its own ("Guarantees").
  Upgrade: a state kept across a reload after a declaration changed is not given back; start from `init`.
- **Breaking**: an `Equal` and a `Hash` that the program writes do not throw: what the library does of one that throws
  is undefined, where it was a defect, a key's in `'subscriptions'` ("Guarantees", "What is left to you").
  Upgrade: an `Equal` or a `Hash` that may throw returns a value instead.
- **Breaking**: unspecified, and no longer promised: which defects of several releases of one command or one
  subscription that die are in the cause. The run dies, as before ("Running", "The defects in the cause").
  Upgrade: a crash report that lists each defect of a command's releases may now list fewer.
- **Breaking**: `hearNext` whose message is applied returns it once the job of the message is done, as `send` returns,
  though a fiber of the program dies meanwhile, its message's model among them: the rehearsal then fails with the
  defect. It failed with the defect at once. It fails with the defect while it waits for its message.
  Upgrade: a test that expects such a call to fail with the defect expects the rehearsal to fail with it.
- **Breaking**: a `Child` and a `ChildById` are made only by `child` and `childById`. An object written as one, which
  could say that a child is always there and then not give it, no longer compiles, and a program reads none of their
  members. A child always there no longer compiles typed as one that may not be, whose model it read as an `Option`,
  nor children by id typed with fewer ids than theirs.
  Upgrade: declare each child with `child` or `childById`, and give `withChildren` what they return; a program that
  read a member of a declaration (`_tag`, `program`, `there`, `key`, `listening`, `tell`, `listed`, `flagged`) keeps
  what it gave to `child` or `childById` instead, and a type written for a child names its own `There` and `Id`.

### Fixed

- A `run` of a rehearsal whose interruption reaches its command once the command has answered, as it releases what it
  held, applies no answer, as the run applies none to a command it stops. It applied the answer, and counted the
  command as cancelled too: the rehearsal fails either way.
- `rehearse` and `simulate` apply no answer of a command that a fiber of the program interrupts as the command's scope
  closes, as the run applies none. They applied the answer before the interruption made them fail, so that `simulate`
  could fail with a defect of the answer's `update`.
- `hear` that waits for the start of its key fails as soon as another fiber dies, as `hearNext` does once it waits for
  a message. It waited until the release that held the start had ended.
- `hearNext` that waits for its message while a release holds the job that opens it fails as soon as another fiber
  dies, as its doc comment says. It waited until the release had ended.
- A `run` of a rehearsal interrupted as its command answers applies the answer, or fails the rehearsal as a command
  whose run was interrupted, never both: the answer could come between the cancel of the command and its stop.
- A command or a subscription that a fiber of the program interrupts with the annotations of an interruption by the
  run, read from the cause of another command or subscription that the run stopped, is a defect, as any interruption
  by the program is. It ended in silence, taken for a stop by the run.

## 0.9.0 (2026-11-26)

### Added

- `stateOf(program, own, states)`, in `@fgaudo/effect-tea/testing`, makes a parent's whole state for a test, from its
  own state and the states of its children.
- `output`: a program that names `output: Output` gives `output: (state) => Output`, which its parent reads as
  `children.X.output()` in `makeModel` and in a last parameter of its `update`, `external` and `onEvent`; `OutputOf`.
- `messagesSentBy(view, model, reports)`, in `@fgaudo/effect-tea/snabbdom/testing`: `reports` gives what a handler
  reads of its element and its event, as `scrollTop` or `clientX`, and each event's `currentTarget` is its element too
  ("Testing").
- The bridge to snabbdom draws a node's `class`, `attrs` and `dataset` too, with snabbdom's modules of each, where it
  dropped them ("Writing a bridge", "The package's bridges").
- `tell` in `child` and `childById`: a function of the parent's state that gives an external message of the child,
  `tell: (state) => ({ _tag: 'LockChanged', locked: isLocked(state) })`, one value for the children of a declaration.
  The library tells a child the value as it starts, and after each step of its parent, before what the step lists in
  `tell`, so that the child was last told what its parent's state gives ("Guarantees", "A child was last told what
  its parent's state gives"). So where a declaration has `tell`, a first step and `stateOf` run the child's `external`
  and its parent's `onEvent`; a handler that raises an event of the parent's own there is a `CompositionDefect`, and
  one that gives `stateOf` another own state than the one given is an error.
- The bridge to React draws with React Native, with nothing more under Metro and Hermes
  ("Writing a bridge", "Coming from Elm or React").
- `repeatable`, of `dispatchViolations`, is given the state too, `(message, state)`, as `inert` and `withheld` are.

### Changed

- **Breaking**: the library keeps a parent's children. A parent declares them with `withChildren({ … }).make(config)`;
  its own state lists them (`child(p, { there, key, flags })`, `childById(p, { ids })`), and its functions get that
  state alone. Its whole state is `{ own, starts, children }`.
  Upgrade: drop a child's `at`, `get`, `set` and `subscribed` (`listening` is optional), and `children.X.init` from
  `init`; `children.X.external(…)` becomes `{ state, tell: [{ _tag: 'X', message }] }`; `children.X(state)` in
  `makeModel` becomes `children.X()`, an `Option` for a child that may not be there.
- Under a parent, what a step tells its children arrives after the step, a child whose flags, or what its `key` gives,
  change starts again, an answer for a child closed or started again is rejected, and no step can copy a child's state
  or bring one back.
- **Breaking**: `forEach` is removed: a parent lists what it tells its children in `tell`. `andThen` folds `tell` too.
  Upgrade: `forEach(step, ids, (id) => children.Row.external(id, m))` becomes `{ ...step, tell: ids.map(…) }`.
- **Breaking**: a subscription is made from its key alone: `subscriptions(state)` lists keys in an array, a key listed
  twice once, and `listen(key)` makes the subscription of one; `key` names their type (`Listen`, `WithListen`,
  `KeyOf`).
  Upgrade: `subscriptions: () => HashMap.make(['ticks', ticks])` becomes `subscriptions: () => ['ticks']` with
  `listen: () => ticks` and `key: 'ticks'` among the types; the key of a child's subscription,
  `[<child>, instance, key]`, becomes `{ _tag: <child>, instance, key }`, and `Subscriptions<State, Message>` becomes
  `Subscriptions<State, Key>`.
- **Breaking**: `dispatchViolations` reports `Inert`, a message the model holds whose step does nothing, unless the
  new option `inert`, of the message and the state, lists it ("Testing tools", "dispatchViolations").
  Upgrade: leave such a control out of the model, reject it in `update`, or list it in `inert`; a `switch` over a
  `DispatchViolation`'s `_tag` handles `'Inert'`.
- **Breaking**: the messages of a program written as an object are inferred from its `update` alone, by `start`,
  `drive`, `rehearse` and `simulate`: an answer of `runCommand` or a message of `listen` no longer narrows them.
  Upgrade: `{ ...counter, update: (message) => … }` becomes `{ ...counter, update: (message: Message) => … }`.
- **Breaking**: `applyAll` and `simulate` are called in one step, as every other tool is: the messages and the state,
  or the step, to start from follow the first parameter. The types still come from `update`, or from the program,
  alone ("Testing tools").
  Upgrade: `applyAll(update)(messages, from)` becomes `applyAll(update, messages, from)`, and
  `simulate(program)(messages, from)` becomes `simulate(program, messages, from)`.
- **Breaking**: `Simulation`, what `simulate` succeeds with, is `Simulated`, as `Folded` is what `applyAll` returns,
  and it lists the messages that `update` accepted as `applied`, where it listed them as `messages`.
  Upgrade: `Simulation<State, Message>` becomes `Simulated<State, Message>`, and a test reads its `applied` where it
  read its `messages`.
- **Breaking**: `Interpreter` is `WithRunCommand`, as `WithListen` names a program's `listen`, and `ExternalHandler` is
  no longer exported.
  Upgrade: `Interpreter<Command, Message, R>` becomes `WithRunCommand<Command, Message, R>`, and a type that named
  `ExternalHandler` names `Pick<typeof program, 'external'>`.
- **Breaking**: `Host` takes its view as `view`, as `Draw` and `drawInto` do, where it took it as `children`;
  `HostProps` has `view` in place of `children` ("Writing a bridge").
  Upgrade: `<Host program={counter}>{view}</Host>` becomes `<Host program={counter} view={view} />`.
- **Breaking**: `ObjectState` is removed: a program's state is any value, a number or a string too, and a state that
  is a type parameter compiles in `make`.
  Upgrade: drop `ObjectState` where a signature names it.
- **Breaking**: a child's model is kept while the child keeps the very same state, and no longer by its state object:
  two children in the very same state object make a model each, and a child started again in the state object it had
  makes its model anew.
  Upgrade: a view changes nothing, and draws such a child once more. A test that expected the very same model of the
  two compares them by value.
- **Breaking**: `Applied` has no `revision`.
  Upgrade: an `onApplied` that reads it counts, from 0, the messages it hears whose `after` is not `before`.
- **Breaking**: a `Child` has `_tag: 'Child'` in place of `kind: 'one'`, and a `ChildById` has `_tag: 'ChildById'` in
  place of `kind: 'byId'`.
  Upgrade: no program writes either. Code that read `kind` reads `_tag`.
- **Breaking**: inputs are removed: `input`, `inputById`, `Input`, `InputById`, `DeclareInput`, `DeclareInputById`,
  `Written`, `placeViolations` and `PlaceViolation`. What an element holds or reports is a message that the model
  holds without its value, and that the view fills ("What an element gives").
  Upgrade: an input `Name` becomes a message of the program, as `NameTyped { value }`. `update` stores the value where
  the input's place was there, in the form that `store` gave it, and rejects the message elsewhere. The model holds
  `{ _tag: 'NameTyped' } as const` in each case where its view draws the field to be typed into. A write sent through
  `forwardTo(dispatch, 'Name')` becomes `dispatch({ ...model.nameTyped, value })`. An input by id becomes a message
  with its `id`. A test that called `placeViolations` tests `update`.
- `rehearse`'s `hear` takes any message of the program, as `send` does: a wrapper built by a parent's constructor, or
  a value typed as the whole message, now compiles.
- The peer dependency on `effect` is `~4.1.5`, where it was `~4.1.4`.
- `react-dom` is no longer a peer, and `react` is `^19.3.0`, where it was `^19.3.1`: the bridge to React imports
  `react` alone. Where there is no `reportError`, as on React Native, it reports a run that dies after `Host` unmounts
  as React reports an error itself ("Writing a bridge").
- The package's JavaScript is ES2022, without the class `static {}` blocks that some
  toolchains, as Metro for Hermes, need a plugin for.
- No value given to the library, or taken from it, is to be mutated: the rule of a state now holds of a message, a
  command, an event, flags, a key, a model and an output too ("Guarantees", "What is left to you").
- **Breaking**: `program<{ … }>()` refuses `commandServices` and `subscriptionServices`, which it took and ignored:
  `make` infers the services from `runCommand` and `listen`.
  Upgrade: remove them from the types given to `program`.

### Fixed

- `simulate` takes a program written as an object without commands or events, whose `commands` and `events` it gives
  as `never`.
- `simulate` gives the state that a program's `init` names, as `start` does, where it gave the type of the steps its
  `update` returns; so it refuses a program whose `init` names another state than its `update` takes.
- `start` and `drive` take a program with an `external`, which they refused, and check it as `child` does; their run
  needs no service that a program's type names for commands or subscriptions it does not have.
- `rehearse` and `simulate` fail, as the run dies, with the defect of `update` and what a message's tag throws while it
  is said, where `simulate` kept the second alone; `rehearse` also when the scenario catches the call that sent it.
- A testing tool fails with its own error on a key, a message or a command that throws as the error names it, where
  `rehearse` could wait for ever on such a key, and what a tag threw took the place of the error.
- A state whose `subscriptions` dies is no longer the current one: `model()` gives the state before, as a defect of
  `onApplied` leaves it, where it gave a state that no listener was told of ("Running", "What the run still does after
  a defect").
- A wait of `drive` looks at the model of each state in order, where it could skip the model of the state that woke
  it when another wait woken by that state sent first.

### Guide

- "Structuring a program", "Advice": a value that the user writes belongs to the program whose rules use it: the
  parent's where it changes or locks it, and otherwise the child's, whose `output` gives the parent what the child
  concludes from it.

## 0.8.0 (2026-11-21)

### Added

- Inputs: `inputs: { Name: input({ at }) }` in `make`, a plain value of the state that the view writes with
  `{ _tag: 'Written', value }`; the library stores a write wherever its place is there, and rejects it where it is not.
  `inputById` declares one per id, as `childById` does ("Inputs the user types into").
- `forEach(step, items, (item) => (state) => step)`, the `andThen` of many. Both are dual, for a `pipe`, and return a
  `Folded`, whose `commands` and `events` are always there.
- `program<{ …; model }>()` may name the program's model, which is then checked against `makeModel`; `children` in
  `make` is optional.
- A `CompositionDefect` says in `on`, by its tags, which external message or event broke the parent's rule.
- What a type does not need defaults to `never`: `R` in `Execution`, `RunCommand`, `Subscription` and
  `Subscriptions`, `Command` in `Applied`, `Simulation` and `Rehearsal`, and `Event` in `Simulation`.
- The types in the API's signatures are exported (`Child`, `ChildById`, `Input`, `InputById`, `ProgramMaker` and the
  others), so that a consumer's declarations and hovers name them.
- The package ships its documentation, at its version: the guide (`site/guide/`), the tutorial (`site/tutorial/`), the
  examples (`examples/`) and the bridges' sources (`bridges/`), and a skill for coding agents,
  `skills/effect-tea/SKILL.md`.
- The bridges, as entries of the package: `@fgaudo/effect-tea/snabbdom`, with `messagesSentBy` in
  `@fgaudo/effect-tea/snabbdom/testing`, and `@fgaudo/effect-tea/react`, whose renderer is an optional peer
  (`snabbdom` ^3.6.4, `react` and `react-dom` ^19.3.1). They draw native controlled elements, React's with `Host` or
  `Draw`, which draw the first model on a server too, snabbdom's with `drawInto`, in a microtask after each new state.
  They replace the files to copy ("Writing a bridge").

### Changed

- **Breaking**: `parent` is renamed `program`, its `compose` `make`, `each` `childById`, and `dispatchTo` `forwardTo`.
  Every program is made with `make`, one without children or inputs too, and its services are inferred.
  Upgrade: `parent<{ state: State }>()` becomes `program<{ state: State }>()`, `compose({ … })` becomes `make({ … })`,
  `each(program, place)` becomes `childById(program, place)`, and `dispatchTo(dispatch, 'Clock')` becomes
  `forwardTo(dispatch, 'Clock')`. `make` returns a `Program<…>` of the types the program has, and a program written as
  a `Program<…>` still compiles, with its `subscriptions`.
- **Breaking**: a program names its own messages in `program<{ … }>()`, and has an `update` exactly when it names
  them: they are no longer inferred from `update`, `runCommand` or `subscriptions`.
  Upgrade: `make({ update: (message: Message) => … })` becomes `program<{ state: State; message: Message }>()` with
  `make({ update: (message) => … })`.
- **Breaking**: a program names the services of its commands and of its subscriptions apart, read with
  `CommandServicesOf` and `SubscriptionServicesOf`; `ServicesOf` is gone. `simulate` asks only for the commands'.
  Upgrade: `services: Storage` becomes `commandServices: Storage` or `subscriptionServices: Storage`, and
  `ServicesOf<P>` becomes `CommandServicesOf<P> | SubscriptionServicesOf<P>`.
- **Breaking**: a model is data: it holds no function, and compares by `Equal` ("Model").
  Upgrade: a function of the model that makes a message from what the user typed, `changeName: (name) =>
  NameChanged({ name })`, becomes an input, and the view writes into it through `forwardTo(dispatch, 'Name')`.
- **Breaking**: a `Dispatch` is a function that applies its message before it returns, `(message) => void`, where it
  was `(message) => Effect<void>`: when a handler returns, `update` has seen its message ("View").
  Upgrade: `Effect.runSync(dispatch(message))` becomes `dispatch(message)`, `yield* dispatch(message)` becomes
  `yield* Effect.sync(() => dispatch(message))`, and a dispatch written by hand returns nothing.
- **Breaking**: `run(program, render)` and `Frame` are removed: `start(program, options)` starts a program by plain
  code, and gives `{ app, run }`: `app`, the handle a renderer reads, `{ model, subscribe, dispatch, die }`, and `run`,
  which runs the program's effects; a model is made when it is read, once for the current state ("Running", "Writing a
  bridge").
  Upgrade: `Effect.runFork(run(program, render))` becomes `const { app, run } = start(program)`, plain code that draws
  `app.model()` with `app.dispatch` and again on each notice of `app.subscribe`, then `Effect.runFork(run)`.
- A message is applied in the call that sends it, a command's answer and a subscription's message in their own fiber;
  its subscriptions and commands start after, in the order of the states, and the next message waits for no release.
- **Breaking**: `Driver.latest` is gone: `Driver.model` is the model of the current state, and `Driver.dispatch` the
  run's own.
  Upgrade: `(yield* driver.latest).model` becomes `yield* driver.model`, and `(yield* driver.latest).dispatch`
  becomes `driver.dispatch`.
- **Breaking**: `rehearse` makes the model of each new state as it applies the message, and fails on the state whose
  model dies.
  Upgrade: a test that expects a defect of `makeModel` in `model`, `send` or `waitFor` wraps the tool.
- **Breaking**: the `Origin` of a dispatched message is tagged `'Dispatch'`, where it was `'View'`.
  Upgrade: `origin._tag === 'View'` becomes `origin._tag === 'Dispatch'`.
- **Breaking**: `RunOptions` and `DriveOptions` start from the state, as `Applied`, `Ignored` and `Update` do, and the
  state is required.
  Upgrade: `RunOptions<Message, State, Command>` becomes `RunOptions<State, Message, Command>`, and
  `DriveOptions<Message>` becomes `DriveOptions<State, Message>`.
- **Breaking**: `DefectSite` gains `'init'`, for an `init` that takes flags and throws.
  Upgrade: an exhaustive `switch` over `where` adds `case 'init'`.
- **Breaking**: the run writes no log of its own: `describeMessage`, `describeCommand` and their sites are removed.
  Upgrade: log what `onApplied` and `onIgnored` hear, in a fiber that takes it from a queue ("Running", "Logs"), and
  drop `case 'describeMessage'` and `case 'describeCommand'` from a `switch` over `where`.
- **Breaking**: `isRejected`, `raise`, `subscriptionsOf` and `View` are removed.
  Upgrade: `isRejected(result)` becomes `result === reject`, `subscriptionsOf(app)(state)` becomes
  `app.subscriptions(state)`, `onEvent: { Products: raise }` becomes `onEvent: { Products: (event) => (state) => ({
  state, events: [event] }) }`, and a bridge declares its own `View`, as `bridges/snabbdom.ts` does.
- **Breaking**: a program answers its `external` messages in a function `external`, apart from `update`, which never
  rejects; they are no longer among its messages, and a handle's `update` is `external` ("Events and external messages").
  Upgrade: `children.Page.update(message)` becomes `children.Page.external(message)`, and an external message leaves
  `message`: its case moves from `update` to `external: (message) => (state) => step`, which `Program<{ …; external }>`
  asks for.
- **Breaking**: these no longer compile: a parent's own command whose answer is a message for a child; a parent's own
  message or command whose tag can take a child's name, as a `string` tag does; a state whose type has no fields, such
  as `{}`, or that is a type parameter in `make`; a child with commands and no `runCommand`, or with events and no
  `onEvent`, those of its `external` included; a child written as an object that is no program, or whose `external`
  returns `reject`, and one that is a type parameter in `child`; a `Program<…>` that names more `external` messages
  than it takes; a program written as an object, or the pieces given to `simulate`, without `subscriptions`.
  Upgrade: answer a parent's own command with its own message; tag own messages with literals; write `state: object`
  where it was `state: {}`; give the child its `runCommand` and its parent an `onEvent`; answer an external message
  with a step; write `subscriptions: () => HashMap.empty()` in a program written as an object that listens to nothing.
- **Breaking**: `dispatchViolations` is called once, and reports as `Missing` only a candidate whose step would do
  something.
  Upgrade: `dispatchViolations(update, { repeatable, withheld })(state, sent, candidates)` becomes
  `dispatchViolations(update, { state, held, candidates, repeatable, withheld })`.
- **Breaking**: `rehearse` starts from the program's `init`, given `flags` for a program with them: `from` and
  `RehearseOptions` are gone. Its type parameters start with the program's type.
  Upgrade: `rehearse(program, scenario, { from })` becomes `rehearse({ ...program, init: from }, scenario)`, and
  `rehearse<State, Model, Message>(…)` becomes `rehearse<typeof app, State, Model, Message>(…)`, or names none.
- **Breaking**: `rehearse` applies each message in the call that sends it, and its effects after, as the run does,
  and fails on a defect of the program in any fiber.
  Upgrade: a test that expects a defect wraps `rehearse`, where its scenario caught it with `Effect.exit`.
- **Breaking**: `rehearse`'s `hearNext` keeps its subscription while its key stays, each call hearing its next message,
  and each start of a key is heard with `hear` or with `hearNext`, never both.
  Upgrade: after its end value, a key must go away and come back before it is heard again.
- **Breaking**: `simulate` runs each command after those started before it, as the run does.
  Upgrade: a step starting `A` and `B`, with `A`'s answer starting `C`, is heard `A, B, C`, where it was `A, C, B`.
- **Breaking**: as the run ends, it stops applying messages first, then its commands and subscriptions.
  Upgrade: a command or a subscription that sent a message for the program to act on as it is released does that work
  itself.
- **Breaking**: `onApplied` and `onIgnored` are functions that return nothing, called as `update` is, not effects.
  Upgrade: `(applied) => Effect.sync(() => record(applied))` becomes `(applied) => { record(applied) }`, and one
  declared apart returns `: undefined`, not `void`; slow work goes to a queue, offered with `Queue.offerUnsafe`
  ("Running", "Give slow work to a queue").
- **Breaking**: the constructors of `InvariantDefect`, `ProgramDefect` and `CompositionDefect` are private.
  Upgrade: `throw new InvariantDefect({ reason })` becomes `defect(reason)`; another error of a program's own is an
  error class of its own.
- The peer dependency on `effect` is `~4.1.4`, where it was `^4.0.0`: a later minor of Effect needs a release of the
  library.
- A parent lifts once the subscriptions of children that share one state object, and keeps them by that object.
- A child whose state is not an object, past the types, is a `CompositionDefect` that names it, not a `TypeError`.
- `simulate` and `rehearse` read `subscriptions` and compare keys on each new state, and fail where the run dies of a
  defect, as a `ProgramDefect` in the run's site.

### Fixed

- The declarations of `dist/` import `.js` files, where they imported `.ts` files that `dist/` lacks, which tools
  other than TypeScript could not resolve.
- A package that exports a program, a child or what the API returns emits its declarations, where TypeScript failed
  with `TS2742`, `TS2883` or `TS4023`; `Applied`'s `revision` is a `number` in them.
- A child's types read the `external`, `flags`, events, commands and services it has, where some read as `never`, as
  `unknown` or as absent, and a `Program<…>` that names fewer `external` messages than it takes compiles. `CommandOf`
  and `EventOf` read what `external` returns too, and a program written as an object that listens to nothing needs no
  service.
- `andThen` over steps that list no commands or no events gives a step that has none, where they were `unknown`.
- The run ends with every defect of its pieces and their releases, two equal by `Equal` among them, in the order they
  happened and saying where, and applies no message once one happened.
- `drive` puts a defect of the program before the scenario's failure, waits for the run's release, and says its
  patience with a unit, `within 500ms`, with the latest model as the `cause`, where it gave an `Option` of it. It
  calls `init` before the scenario, so a scenario that returns at once fails on an `init` that throws, as `rehearse`.
- `rehearse` no longer loses a command's answer or a message, and hears, applies and ends as the run does.
- A command or a subscription that another fiber of the program interrupts is a defect in its site, in the run,
  `simulate` and `rehearse`, where the run went on, or ended, in silence.
- `simulate` closes a command's scope as the run does.
- A message or command whose wrapping comes back to itself is described by its tags until then, `Loop › …`, where its
  description overflowed the stack.
- A parent whose `subscribed` lists an id twice says so, not that an own key took a child's.

## 0.7.1 (2026-10-28)

### Added

- `andThen(step, (state) => step)`, a step and the next one made from its state, with both commands and events.
- `raise(event)`, a step that raises a child's event as the parent's own: `onEvent: { Products: raise }`.
- `defect(reason)`, the twin of `reject` for a message that cannot arrive: it throws an `InvariantDefect`.

## 0.7.0 (2026-10-26)

### Changed

- **Breaking**: the run dies with a `ProgramDefect` that says where, and no longer logs its defects at the error level.
  Upgrade: read `defect.cause` where you inspected the defect the run died with, e.g. with `Cause.squash`.
- `describeMessage` and `describeCommand` are called only while debug logs are enabled.
- The subscriptions one message stops are interrupted together, not one after the other.
- **Breaking**: a parent breaking what it declared throws a `CompositionDefect` naming the child, not an `Error`.
  Upgrade: a test that matched `compose: …` matches the `CompositionDefect` by its `_tag`.
- A parent's own subscription key equal to a child's lifted key is a `CompositionDefect`, where it replaced it.
- `Applied` says where its message came from, as `origin`, and `DefectSite` gains `'onIgnored'`.
- **Breaking**: `attempt` is removed: it only named two combinators of Effect.
  Upgrade: write `Effect.match(effect, { onSuccess, onFailure })` and `Effect.asSome` for `attempt(effect, { … })`,
  and `Effect.match({ onSuccess, onFailure }), Effect.asSome` in a `pipe` for `attempt({ onSuccess, onFailure })`.

### Added

- `ProgramDefect`, `DefectSite` and `CompositionDefect`; a `ProgramDefect` of `update` names its message as `on`.
- `at`, an optic that places a child in place of `get` and `set`: `child(clock, { at: Optic.id<State>().key(…) })`.
- `onIgnored`, an option of `run` that hears every message `update` rejects (`Ignored`, `Origin`).
- `hearNext(key)` in `rehearse`, which runs the subscription under `key` until its first message, and applies it.

## 0.6.0 (2026-10-23)

### Changed

- **Breaking**: models hold plain data, and views send messages: offers are gone, and so is every check of a model.
  Upgrade:
  - `makeModel: (state, { offer, offerInput }) =>` becomes `makeModel: (state) =>`: write `Message` where you
    wrote `offer(Message)`, and `(value) => Message` where you wrote `offerInput((value) => Message, current)`;
    `Offered<Message>` becomes `Message` in a model's type. A parent's `makeModel: (state, { children })`
    becomes `makeModel: (state, children)`.
  - `Dispatch` and `View` take the program's messages: `Dispatch<Message>`, `View<Model, Message, Node>`, and
    `Frame<Model, Message>`. A child's view gets its own dispatch, `dispatchTo(dispatch, '<child>')`, or
    `dispatchTo(dispatch, '<child>', id)` for children by id, where it got the parent's.
  - `run` takes no `onRejectedInput`. `RejectedInput`, `RejectedOffer` and `OnRejectedInput` are gone.
  - `modelOf(program)(state)` becomes `program.makeModel(state)`.
  - In `drive` and `rehearse`, `send` takes the message: `model.save` for `tap(model.save)`, and
    `model.changeName('Ada')` for `input(model.changeName, 'Ada')`. `Action`, `tap`, `input` and `messageOf` are
    gone, and `Driver<Model, Message>` takes the messages again.
  - `missingOffers` is gone: write `dispatchViolations(update, { repeatable, withheld })(state, sent, candidates)`
    where you wrote `dispatchViolations(update, { repeatable })(state, sent)` and `missingOffers(update, { withheld
    })(state, sent, candidates)`.
  - `dispatchUnsafe` is gone: write `Effect.runSync(dispatch(message))` where you wrote
    `dispatchUnsafe(dispatch)(message)`.
- A child's model is kept while its state object lives, where it was kept for the root's last two frames.
- **Breaking**: a parent's handle gives its child an external message and returns a step, never a rejection.
  Upgrade: a child that rejected to let its parent act raises an event, handled in `onEvent`, and the parent drops its
  `isRejected` check: `update: (_, children) => children.Page.update(message)`, with `onEvent: { Page: … }`.
- **Breaking**: a program keeps its state in an object, the root's included: a primitive or `null` no longer compiles.
  Upgrade: wrap the state, `{ count }` where it was `count`.

### Added

- `dispatchTo(dispatch, name, id?)`, the dispatch of a child for its view, the same function every time.

### Fixed

- A parent's own command named like one of its children is a type error, where it went to that child's `runCommand`.
- `CommandOf` reads a program's commands from its `update` too, not from its `init` alone.
- A defect in `subscriptions`, `describeMessage`, `describeCommand`, the renderer or `makeModel` says where.
- `rehearse`'s `hear` says that nothing listens for a key that holds a `bigint`, where it failed with a JSON error.

## 0.5.1 (2026-10-22)

### Added

- `flags`, as in Elm: a program that declares them has `init: (flags) => step`, given by whoever starts it.
- `run` and `drive` take the root's `flags`, `rehearse` them or a step to start `from`, and `FlagsOf` reads them.

### Fixed

- `run`, `drive` and `rehearse` accept a program written without `Program<…>` that has no commands.

## 0.5.0 (2026-10-22)

### Changed

- **Breaking**: a parent's `init` is a function of its `children`, so that a child's first commands are not lost.
  Upgrade: write `init: () => ({ … })` where you wrote `init: { … }`, and start each child with its handle's `init`.

## 0.4.0 (2026-10-22)

### Changed

- **Breaking**: `onRejectedInput`'s function gets the `RejectedInput` itself, and `InputRejection` is gone.
  Upgrade: replace `InputRejection<Message>` with `RejectedInput`.
- **Breaking**: `RejectedInput` and `RejectedOffer` hold the message in `rejected`, and `message` names its tags.
  Upgrade: read `rejection.rejected` where you read `rejection.message`.

### Added

- `rehearse(program, scenario, { from })`, between `simulate` and `drive`: each command waits for the test to run it.
- `Action`, `tap` and `input` serve `rehearse` as well as `drive`.
- `subscriptionsOf(program)(state)`, what a program listens to in a state, by key, as `run` reconciles it.

### Fixed

- A parent keeps its state for a child's message that leaves the child's state as it was.

## 0.3.1 (2026-10-22)

### Added

- `attempt({ onSuccess, onFailure })`, with the handlers alone, returns the function that takes the effect.

### Fixed

- Each command and each subscription has a scope of its own, where what they acquired was kept in the run's.
- A fiber that a command forks with `forkScoped` stops when the command ends: work that should go on is a subscription.
- What the run's fibers log no longer piles up as events of a span that lives as long as the run.
- The models of children by id under a shared state object are kept for the last two frames, not for every id.
- A parent used as a child by id keeps its children's models by their place too, where two instances shared them.

## 0.3.0 (2026-10-21)

### Added

- `parent<{ state; command?; event?; external? }>()`, a parent of declared children: `child`, `each` and `compose`.
- `StateOf`, `ModelOf`, `MessageOf`, `CommandOf`, `EventOf`, `ExternalOf` and `ServicesOf` read a program's types.
- `messageOf` in `@fgaudo/effect-tea/testing`: the message an offer sends, as the root of its program receives it.

### Changed

- **Breaking**: an offer is an opaque token, and one `dispatch` per run takes the offers of any level.
- Rejections are judged by the offer, no longer by the frame's state, and an offer made by another run is a defect.
- **Breaking**: `onRejected` is `onRejectedInput`, `OnRejected` is `OnRejectedInput`, `Rejection` is
  `InputRejection`, and `RejectedMessage` is `RejectedInput`.
- **Breaking**: `Program` names its types: `Program<{ state: State; model: Model; message: Message }>`.
- `offerInput(toMessage, current)` widens its value type from `current`: a literal `true` no longer narrows it.
- The logs describe a child's message or command by the tags on its way (`Home › Products › Deleted`).
- **Breaking**: `drive`'s `Action`, `tap` and `input` take offers of any level, and `Driver<Model>` loses `Message`.
- **Breaking**: `embed`, `embedEach` and `mapDispatch` are removed: `parent` replaces them.

To upgrade:

- Write each `Program<State, Model, Message, …>` as `Program<{ state: State; model: Model; message: Message; … }>`,
  and drop the `Message` parameter of `View`, `Dispatch` and `Frame`.
- Rename `onRejected` to `onRejectedInput` in the options of `run`, and `OnRejected`, `Rejection` and
  `RejectedMessage` to `OnRejectedInput`, `InputRejection` and `RejectedInput`.
- Replace a parent built with `embed` and `embedEach` by `parent<{ state: State; … }>()`: declare each child
  with `child(program, { get, set, subscribed? })` or `each(program, { get, set, subscribed })`, move the
  `onEvent` of each `embed` into `compose`'s `onEvent` under the child's name, and drop `wrap`, `wrapCommand`,
  `key` and `liftCommands`. Where the parent's `update` sent a child a message, use
  `children.<Child>.update(message)` and name that message in the child's type as `external`; where it started
  a child, use `children.<Child>.init`. In `makeModel`, replace each embedded `makeModel(childState)` with
  `children.<Child>(state)`. Name the parent's messages with `MessageOf<typeof parent>`.
- In views, drop `mapDispatch`: pass the run's `dispatch` to a child's view as it is.
- In tests that collect what a view sends, read each offer with `messageOf`.

## 0.2.0 (2026-10-18)

### Added

- `onApplied`, an option of `run` that hears every accepted message, in order, before its frame is drawn.
- `simulate` in `@fgaudo/effect-tea/testing`, which runs a flow without a runtime, commands included.
- `drive` in `@fgaudo/effect-tea/testing`, which runs a program with `run` and acts as its user through a `Driver`.
- `missingOffers` in `@fgaudo/effect-tea/testing`: the messages `update` accepts in a state and the view leaves out.
- `applyAll` also returns the `events`, in order.
- The `makeModel` of `embed` and `embedEach` keeps a child's model while the child's state is the same object.
- The step that `onEvent` returns, in `embed` and `embedEach`, may emit events of the parent's own.

### Changed

- **Breaking**: an offer is an `Offered<Message>`, no longer an `Option`, and `offer` throws `RejectedOffer`.
  Upgrade: turn each model whose actions depend on the state into a union with a case per state, holding only the
  actions of that case, and return `Opt.some(tap(...))` from `send` in scenarios, where the case has the action.
- **Breaking**: `makeModel` receives the offers, `makeModel(state, { offer, offerInput })`, and `offers` is gone.
  Upgrade: take `{ offer, offerInput }` as `makeModel`'s second argument instead of calling `offers(update, state)`,
  call the `makeModel` that `embed` returns instead of the child's, and write `modelOf(program)(state)` for
  `program.makeModel(state)`.
- **Breaking**: commands are data, which `runCommand` turns into an `Execution<Message, R>`, the former `Command`.
  Upgrade: declare a command union, move each command's effect into `runCommand`, return the union's values from
  `update`, rename `Command` to `Execution`, add `wrapCommand` to the `embed` of a child with commands and delegate
  to the `runCommand` it returns, and pass the program to `simulate`.
- **Breaking**: `Dispatch` returns an `Effect<void>`, and `dispatchUnsafe(dispatch)` sends at once.
  Upgrade: wrap the dispatch your renderer's callbacks call with `dispatchUnsafe`, and yield it inside an Effect.
- **Breaking**: `embed` and `embedEach` return `liftCommands` instead of `init`.
  Upgrade: put the child's initial state in the parent's state yourself, and write `liftCommands(step.commands)`
  (`liftCommands(id, step.commands)` for `embedEach`) for `init(step).commands`.
- A renderer slower than the program gets only the latest frame, instead of every frame in turn.
- **Breaking**: the run fails with its defects, which whoever runs it reports, and `onBug` is gone.
  Upgrade: report defects with `Effect.tapCause` around `run`, replace `{ onRejected: 'ignore', onBug }` with
  `{ onRejected: (rejection) => ... }`, and drop `onBug` where `onRejected` is `'die'`.
- What a subscription sent before its key went away, and `update` has not received yet, is dropped.
- **Breaking**: a program has a `runCommand` exactly when it has commands, and `subscriptions` only when it listens.
  Upgrade: remove `runCommand: absurd` and `subscriptions: () => HashMap.empty()`.
- **Breaking**: `Subscribe` is renamed `Subscriptions`, and the former `Subscriptions` is no longer exported.
  Upgrade: write `HashMap<K, Subscription<Message, R>>` where you used the old `Subscriptions`.
- **Breaking**: `embed`'s `getSubscribed` is renamed `subscribed`, as in `embedEach`.
- Every accepted message is logged at `debug`, also when it leaves the state as it was and starts nothing.
- `DriveOptions` is `RunOptions` without `onRejected`, plus `patience`.

## 0.1.0 (2026-10-17)

First release.
