# What reaches each cell of the table of the actors

The table is in [`invariants.md`](../invariants.md), "Who may act, and when", with what each moment is. This page says,
for each actor and each moment, what the actor may do there and the test that does it. A change reads the cells of the
entries that it adds or alters, and a review of the premises reads them all.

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
- **The renderer** is a listener of the `App`, a handler of a view and a draw: it reads the view model, sends, stops or
  adds a listener, throws, and gives `die` what a draw threw.
  - Between two tasks and at a yield, the user of the search acts on a view model read before, from before the run
    begins until after it has ended, each act at the turn that the scheduler gives it; the bridges' suite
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
    reads a view model.
  - In a callback of a step, the listener of the search reads the view model, sends and throws. One that stops, or adds
    another, in a notice is in `engine.test.ts` ("a listener stopped during a notice is not told of it, and one added
    during a notice is told from the next").
  - In a wake of the `finally` it has no entry: the engine tells no listener there.
  - During the end, and after it, a dispatch applies nothing, a view model read is still made, and `die` throws back
    what the cause lacks (`engine.test.ts`, "the end of the engine"; `run.test.ts`, "die").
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
    application that unmounts Host as it hears the first event of a program started again ends its run"), and the search
    stops the run there. Whoever runs the program stops it there through a fiber that awaits a `Deferred` that a notice,
    or `onApplied`, completes, as the test of the example `bounce` does (`start.test.ts`, "the end of a run"), and the
    search draws such a stop, with a message that the listener sends after it in the step: Effect resumes the fiber that
    stops it inside the step, unless the scheduler of the tests makes it yield as it resumes. From `onIgnored`, and by
    plain code that interrupts the fiber in the callback itself, no page shows it: unspecified, and the search draws
    them at the price of the same generator, so a failure that only they meet is no finding.
  - In a wake of the `finally`, the run ends itself as `died` wakes it (`engine.test.ts`, "died wakes no fiber inside a
    step: a defect a listener throws completes it once every listener is told"; `start.test.ts`, "the end of a run"),
    what whoever runs it does with its cause included. The search has whoever runs the program read the view model and
    send, in an `onError`, as each run ends: on the stack of the read whose view model ends it too (`run.test.ts`, "a
    view model that throws is made once, and is one defect, though whoever runs the program reads it as that defect ends
    the run"). `drive`, which runs the run, interrupts it as its scenario returns from a wait that the return of the
    call woke (`drive.test.ts`, "drive's send, made by a wait that a step wakes").
  - During the end, a second interruption of the run, as a `stop` of "Running" called twice makes, ends with the first
    once the run has ended (`contract.test.ts`, "whoever runs the program, during the end of the run"). `onDied` hears a
    death there, once every fiber has ended: the search checks what it is given, and `start.test.ts` ("whoever starts a
    program hears, once its run has died, the step to start it again from") has it send and throw.
- **The scenario of a testing tool** is the calls of a `Driver` or of a `Rehearsal`, and whoever runs the tool, who
  may interrupt it. A scenario plays a rehearsal, so its calls come one after another, each whole as it returns: a
  call from another fiber, and a call interrupted, are unspecified ("Rehearsal"), and a rehearsal has an entry only
  between two tasks, at a yield, and inside a call, where whoever runs it interrupts it. The cells of a job, of a wake
  of the `finally` and of the end are `drive`'s, and no tool has an entry in a callback of a step.
  - Between two tasks, each tool's tests and `contract.test.ts` make their calls one after another.
  - At a yield, the sweep interrupts `drive` and `rehearse` as they begin.
  - In a job, a scenario of `drive` begins, in the one that the tool asks for once the jobs of the first state are done
    (`began`), and goes on as a subscription that starts completes what it waits for (`drive.test.ts`, "a wait that
    ends once a view model shows a step does not wait for the step's commands, which start after it").
  - Inside a call of a tool, whoever runs it interrupts it while a command runs, and the call stops the command's fiber
    with the run's mark and waits for what it releases: the sweep, of a rehearsal while a command holds what it
    acquired, and `rehearse.test.ts` ("rehearse, interrupted by whoever runs it"). An interruption that comes as
    `runCommand` is called lets the command's effect begin, as in the run (`contract.test.ts`, "a command whose
    runCommand is called as whoever runs the tool interrupts it"). No call of the scenario's comes there: its fiber
    waits for the call.
  - In a callback of a step it has no entry: `drive` takes no option, its listener only reads a view model, and its
    `onEvent` only lists the event. A test that hears each step starts the program, forks its run, and interrupts it at
    its end, as `examples/bounce/bounce.test.ts` does: that is whoever runs the program.
  - In a wake of the `finally`, the waits of `drive` go on as the return of the call wakes them (`drive.test.ts`,
    "drive's send, made by a wait that a step wakes").
  - During the end, a fiber of the test's calls once `drive` has ended (`contract.test.ts`, "a fiber of the test's that
    sends once the tool has ended"), and the end comes while a job waits for a release that waits for another that the
    end alone gives, of a view model that dies, or as the scenario returns or fails (`contract.test.ts`, "an end that
    comes while the job that stops a key waits for a release that only the end gives").
