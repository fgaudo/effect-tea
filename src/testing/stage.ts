// What `rehearse` and `simulate` share: the program on the engine itself (`engine.ts`), whose fiber of a command waits
// until the test runs it, the ledger of those commands, a message applied in one thunk with the check of the end and
// what the call waits for, a command taken and run, and the scenario played beside the engine's run. The engine is made
// by the tool, told what the stage gives it (`Staging`), and given to the stage once made (`on`): `rehearse` makes it
// through the handle the run makes, with the fibers of its starts, and `simulate` with starts that run nothing
// (`docs/records/tools-on-the-engine.md`). The engine ends as it ends in the run (`Engine.run`): at a death, at once,
// and where the stage interrupts its run, once the scenario has ended. A call of a tool waits in one way, given here:
// on a `Wait`, which the stage makes and the end cuts where nothing has told it (`halted`), never on a `Deferred` of
// its own. Cut, it fails with the defects, where the engine died, and is interrupted otherwise: so a death fails every
// call that waits once the end has stopped the fiber of effects, and a `run` that waits for its command's fiber as soon
// as it comes, since the end waits for that fiber's release. The lint holds the tools to it: they await no `Deferred`
// themselves.
import * as Arr from "effect/Array"
import * as Cause from "effect/Cause"
import type * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Opt from "effect/Option"
import type * as Scope from "effect/Scope"
import type { RunCommand } from "../command.ts"
import { type Arrived, endedWith, fromCommand, fromDispatch, type Generation, type Source } from "../core.ts"
import type * as Engine from "../engine.ts"
import { commandFiber, type Deaths, stopping, withExternalSpan } from "../shell.ts"
import * as Ledger from "./ledger.ts"

// What a `run` gives the fiber of the command it took: the effect `runCommand` returned, called in the thunk that took
// it, the services of the call, its span seen as an external one (`withExternalSpan`), which the effect runs with, and
// where the fiber leaves what the call does last, once the answer is applied.
type Given<Message, R> = Readonly<{
  ticket: Ledger.Ticket
  effect: Effect.Effect<Opt.Option<Message>, never, R | Scope.Scope>
  context: Context.Context<Exclude<R, Scope.Scope>>
  answer: Deferred.Deferred<Effect.Effect<void>>
}>

/**
 * What a call waits on: told once, by `tell`, or by the end of the engine, which cuts every wait still untold
 * (`halted`), with the defects, where the engine died, and an interruption otherwise. A death ends the engine at once,
 * so a call that waits fails with the defect once the end has stopped the fiber of effects, whatever the job under way
 * waits for.
 */
export type Wait<A> = Readonly<{
  /** Tells the wait, where nothing has: the first that tells it, the end included, is kept. */
  tell: (exit: Exit.Exit<A>) => void
  /** What the call waits for: what the wait was told. */
  told: Effect.Effect<A>
}>

/** The fiber the engine started for a command, once it has begun, and what a `run` gives it. */
export type Parked<Message, R> = Readonly<{
  fiber: Wait<Fiber.Fiber<void>>
  given: Deferred.Deferred<Given<Message, R>>
}>

/** What a take of the oldest pending command a `select` matches came to: none, or the command and the wait for its job. */
export type Ran<Command> =
  | Readonly<{ _tag: "None"; pending: ReadonlyArray<Command> }>
  | Readonly<{ _tag: "Ran"; command: Command; answer: Effect.Effect<void> }>

type Taking<Message, Command, R> =
  | Readonly<{ _tag: "None"; pending: ReadonlyArray<Command> }>
  | Readonly<{
    _tag: "Running"
    ticket: Ledger.Ticket
    command: Command
    parked: Parked<Message, R>
    answer: Deferred.Deferred<Effect.Effect<void>>
  }>

/** The ledger of a stage: its commands, and how a tool that hears its starts hears them (`S`, `W`). */
export type StageLedger<Message, Command, CommandServices, S, W> = Ledger.Ledger<
  Command,
  Parked<Message, CommandServices>,
  S,
  W,
  Message
>

/**
 * Fails with the defects recorded so far, if any: else runs `effect`. It guards no call of the program: one that must
 * not follow a death has its own check, the only one, in the thunk that calls it, since the scheduler may yield between
 * this check and `effect`.
 */
export const deadOr = (register: Deaths) => <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  Effect.suspend(() => {
    const dies = register.all()
    return Arr.isReadonlyArrayNonEmpty(dies) ? Effect.failCause(Cause.fromReasons<never>(dies)) : effect
  })

/** What the engine is given by the stage, before it is made: what the thunk tells, and what a command's fiber runs. */
export type Staging<State, Message, Command, Event, CommandServices, Key, S, W> = Readonly<{
  told: Readonly<{
    stepped: (step: Engine.Stepped<State, Command, Key, Event>) => void
    answering: (command: Command) => Effect.Effect<void>
    halted: () => void
  }>
  /** The stage over the engine made with `told`. Called once, before the engine's effects start. */
  on: (
    engine: Engine.Engine<State, Message, never, Key>
  ) => Stage<State, Message, Command, Event, CommandServices, Key, S, W>
}>

/** The program on the engine, as a tool plays it. */
export interface Stage<State, Message, Command, Event, CommandServices, Key, S, W> {
  readonly engine: Engine.Engine<State, Message, never, Key>
  /** Written by every fiber of the test's, and by the engine's thunk and its fiber of effects, by one transition. */
  ledger: StageLedger<Message, Command, CommandServices, S, W>
  /** The events `update` raised, in order. */
  readonly events: () => ReadonlyArray<Event>
  /** The answers and the subscriptions' messages that `update` rejected, in order. */
  readonly ignored: () => ReadonlyArray<Message>
  readonly deadOr: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  /**
   * The commands of the steps applied whose job has not started them, oldest first, each newer than those pending: once
   * the engine has ended, those that no job will start.
   */
  readonly decided: () => ReadonlyArray<Command>
  /**
   * A wait of a call's, made in a thunk. Once the end has cut the others, it is cut as it is made. What tells it
   * removes it from those the end cuts, and a wait that nothing will tell is told by the call that leaves it.
   */
  readonly wait: <A>() => Wait<A>
  /**
   * Runs `decide` in one thunk with the check of the end: once the end is marked, `decide` is not called, and what is
   * asked is `refused`, called in that thunk. For what a fiber of the engine asks, a command's answer or a
   * subscription's message: a call of the test's is decided by `call`.
   */
  readonly submit: <A, E, R>(
    decide: () => Effect.Effect<A, E, R>,
    refused: () => Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E, R>
  /**
   * A call of the test's, decided in one thunk with the check of the end (`submit`): once the end is marked, `decide`
   * is not called, and the call fails with the defects, where the engine died, and is interrupted otherwise, as the
   * scenario has ended.
   */
  readonly call: <A, E, R>(decide: () => Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  /**
   * Offers, at once, a job that only tells, after every job offered so far: `then`, then its completion, which the
   * effect returned waits for (`Wait`).
   */
  readonly afterJobs: (then: () => void) => Effect.Effect<void>
  /**
   * In a thunk that has checked the end: a message of a subscription given to the engine, and how its call waits once
   * it is applied, for the job of its step and those before, or for the end of the engine that cuts them; or for the
   * defects, where the step died. A message `update` rejects is listed in `ignored`.
   */
  readonly apply: (source: Source<Key>, message: Message) => Effect.Effect<void>
  /**
   * Applies a message of the test's as a dispatch: in a thunk that has checked the end (`call`), `decide` is called and
   * gives the call's effect, through `applying` where it applies `message`, which waits as `apply` waits. A message
   * `update` rejects ends the call with `rejected`.
   */
  readonly dispatch: (
    decide: (
      applying: (message: Message, rejected: () => Effect.Effect<void>) => Effect.Effect<void>
    ) => Effect.Effect<void>
  ) => Effect.Effect<void>
  /** Runs the oldest pending command `select` matches, and waits for the job of its answer; or finds none. */
  readonly runFirst: (
    select: (command: Command) => boolean
  ) => Effect.Effect<Ran<Command>, never, Exclude<CommandServices, Scope.Scope>>
  /** Runs the oldest pending command until none is left. */
  readonly runAll: Effect.Effect<void, never, Exclude<CommandServices, Scope.Scope>>
  /**
   * Runs the engine in a fiber of its own, plays `scenario` once the effects of the first state have started, and
   * stops that run as the scenario ends: what the scenario ended with, or the defects first, with the ledger as the
   * scenario ended.
   */
  readonly play: <A, E, R>(
    scenario: Effect.Effect<A, E, R>
  ) => Effect.Effect<readonly [A, StageLedger<Message, Command, CommandServices, S, W>], E, R>
}

/**
 * Makes what a stage gives the engine, with the register the engine records its deaths in. `listened` is how the
 * ledger takes the starts that came and went, as the keys of each new state, the first one's included, are told;
 * `accepted` is told of each message `update` accepted, in the thunk that applied it.
 */
export const make = <State, Message, Command, Event, CommandServices, Key, S = never, W = never>(
  config: Readonly<{
    register: Deaths
    runCommand: RunCommand<Command, Message, CommandServices>
    listened?: (
      ledger: StageLedger<Message, Command, CommandServices, S, W>,
      gone: ReadonlyArray<readonly [Key, Generation]>,
      fresh: ReadonlyArray<readonly [Key, Generation]>
    ) => StageLedger<Message, Command, CommandServices, S, W>
    accepted?: (message: Message, arrived: Extract<Arrived<State, Command, Event>, { _tag: "Applied" }>) => void
  }>
): Staging<State, Message, Command, Event, CommandServices, Key, S, W> => {
  const { register, runCommand, listened: listenedTo = (ledger) => ledger, accepted = () => undefined } = config
  const { all: deaths, dead } = register
  const failedOr = deadOr(register)
  type CommandNeeds = Exclude<CommandServices, Scope.Scope>
  // Given once, by `on`, before anything below that reads it runs: the engine's thunk and its jobs run only once the
  // engine is made, and a call only once the stage is.
  let engine: Engine.Engine<State, Message, never, Key>
  // A death fails the wait of a `run` for its command's fiber, once no step is under way: the end that the death begins
  // waits for that fiber's release, which may wait for what the test holds.
  const orDead = <A, E, R>(wait: Effect.Effect<A, E, R>) =>
    Effect.raceFirst(wait, Effect.andThen(engine.died, failedOr(Effect.never)))
  const submit = <A, E, R>(decide: () => Effect.Effect<A, E, R>, refused: () => Effect.Effect<A, E, R>) =>
    Effect.suspend(() => engine.ended() ? refused() : decide())
  // What a call ends with where the engine does nothing more for it: the defects, where the engine died, and an
  // interruption otherwise, since the scenario has ended.
  const cutting = (): Exit.Exit<never> => {
    const dies = deaths()
    return Arr.isReadonlyArrayNonEmpty(dies) ? Exit.failCause(Cause.fromReasons<never>(dies)) : Exit.interrupt()
  }
  // A death ends the engine by itself, while the scenario goes on: a call that finds the end marked reads the register
  // in the same thunk. No check of the register stands in front of this one: a call made between a death and the mark
  // of the end that it begins is decided, and what it then gives the engine is dead (`applying`), as what it waits for
  // (`Wait`).
  const call = <A, E, R>(decide: () => Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => submit(decide, cutting)
  // Added to in place, and copied as they are read: a copy at each message would make a long test quadratic.
  const events: Array<Event> = []
  const ignored: Array<Message> = []
  // The waits of the calls that nothing has told yet, each by what cuts it, and whether the end of the engine has cut
  // them (`halted`): a job it stops before it is done does not tell, nor does a subscription it stops, or a command's
  // fiber it stops before it began. The one set of them, so that no call waits on what the end does not know.
  const untold = new Set<() => void>()
  let cut = false
  // The check and the add are one thunk. A wait made once the end has cut the others is cut as it is made: a death
  // that a step records may end the engine as the call that applied it returns, on that stack, before the call makes
  // its wait.
  const wait = <A>(): Wait<A> => {
    const deferred = Deferred.makeUnsafe<A>()
    const cutIt = () => void Deferred.doneUnsafe(deferred, cutting())
    if (cut) cutIt()
    else untold.add(cutIt)
    return {
      tell: (exit) => {
        untold.delete(cutIt)
        Deferred.doneUnsafe(deferred, exit)
      },
      told: Deferred.await(deferred)
    }
  }
  // The commands of the steps told so far, in the order the fiber of effects starts them in, and how many of them it
  // has started (`answering`): the rest no job has reached yet, and they fail a rehearsal whose end comes first, as
  // those pending do. Emptied whenever the fiber of effects has caught up, so that it holds what waits, and never
  // every command of a long test.
  const decided: Array<Command> = []
  let reached = 0
  // What the engine's thunk tells of the message `apply` gives it, read by `apply` as `send` returns: what it came to,
  // told only once its state is current, with its keys. Written only by `stepped`, on this stack. A message applied on
  // this stack before `send` returns, as a command's answer that the wake of a death resumes as the call returns,
  // leaves what it came to in its place: the run has died then, and whether the call fails with the defect or returns
  // is unspecified.
  let arrival: Opt.Option<Arrived<State, Command, Event>> = Opt.none()
  const stepped = (step: Engine.Stepped<State, Command, Key, Event>) => {
    switch (step._tag) {
      case "First":
        decided.push(...step.commands)
        return
      case "Arrived":
        arrival = Opt.some(step.arrived)
        if (step.arrived._tag !== "Applied") return
        events.push(...step.arrived.events)
        decided.push(...step.arrived.commands)
        return
      case "Listened":
        stage.ledger = listenedTo(stage.ledger, step.gone, step.fresh)
    }
  }
  // Told by the end of the engine once its fiber of effects is stopped, before the other fibers are, whose releases
  // may wait for what a call holds: every call that waits is told that nothing more comes, a job, a message or a
  // command's fiber.
  const halted = () => {
    cut = true
    const cuts = Arr.fromIterable(untold)
    untold.clear()
    for (const cutIt of cuts) cutIt()
  }
  // A job that only tells, after every job offered so far, and the wait for it. A job asked for once the end has cut
  // the others is not asked for: its wait is cut already.
  const told = (then: () => void = () => undefined): Wait<void> => {
    const done = wait<void>()
    if (!cut) {
      engine.after(() => {
        then()
        done.tell(Exit.void)
      })
    }
    return done
  }
  // The pure half of a step is the engine's, called in a thunk that has checked the end: what it came to decides what
  // the call waits for, the job of its step and those before. A step that a defect stopped leaves the call to the
  // defect: `update` or `subscriptions` threw, which the engine recorded where it happened, or the run had died. A
  // defect of a later model is recorded by the engine where its listener reads it, and the step goes on whole.
  const applying = (
    source: Source<Key>,
    message: Message,
    rejected: Opt.Option<() => Effect.Effect<void>>
  ): Effect.Effect<void> => {
    arrival = Opt.none()
    engine.send(message, source)
    const arrived = arrival
    // A call gives the engine its message in a thunk of its own, never during a step, so the thunk always tells what
    // it came to, but where the run had died as the call returned.
    if (Opt.isNone(arrived)) {
      return failedOr(Effect.die(new Error("A message a tool gave the engine came to nothing: a bug of effect-tea")))
    }
    const step = arrived.value
    switch (step._tag) {
      case "Dead":
        return failedOr(Effect.never)
      // No call gives the engine a message whose start is no longer active: `hear` fails on a key gone from the
      // current state, and the ledger forgets a start in the thunk that stops it, so that `hearNext` hears nothing
      // more of it.
      case "Dropped":
        return Effect.void
      case "Ignored":
        if (Opt.isSome(rejected)) return rejected.value()
        ignored.push(message)
        break
      case "Applied":
        accepted(message, step)
    }
    return told().told
  }
  const apply = (source: Source<Key>, message: Message) => applying(source, message, Opt.none())
  const dispatch = (
    decide: (
      applying: (message: Message, rejected: () => Effect.Effect<void>) => Effect.Effect<void>
    ) => Effect.Effect<void>
  ) => call(() => decide((message, rejected) => applying(fromDispatch, message, Opt.some(rejected))))
  // Calls the program where the call is decided, in the thunk that checks the register: what it throws is a defect of
  // the effect it would have returned, in the site and the scope that effect gets.
  const calling = <A, E, R>(call: () => Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => {
    try {
      return call()
    } catch (defect) {
      return Effect.die(defect)
    }
  }
  // What the fiber of a command runs, called by the job of its step, where the engine forks the fiber, and so once what
  // the step stops has released what it held: the command is pending from here on. Its fiber says what it is in its
  // first step, for a `run` interrupted to stop it, waits until a `run` gives it the effect of the command, and runs it
  // as the engine's fiber does (`commandFiber`), interruptible throughout: an interruption that lands before the thunk
  // of the answer leaves it unapplied, and the root makes one without the run's mark a defect. The thunk applies the
  // answer, and leaves what its `run` does last, the wait for the job of the answer. Nobody awaits `answer` before the
  // fiber has ended. The command is no longer under way from that thunk on. Refused, as the stage has ended, or as its
  // run was interrupted before it and cancelled it (`Ledger.settle`), the answer is applied by nobody: its fiber ends
  // with nothing to do, since one that interrupts itself is a defect. However the fiber ends, the command is no longer
  // under way.
  const answering = (command: Command): Effect.Effect<void> => {
    const parked: Parked<Message, CommandServices> = { fiber: wait(), given: Deferred.makeUnsafe() }
    stage.ledger = Ledger.owe(stage.ledger, [{ command, handle: parked }])
    reached += 1
    if (reached === decided.length) {
      decided.length = 0
      reached = 0
    }
    return Effect.flatMap(Effect.fiber, (own) => {
      // The engine forks it to run what this function returns, which succeeds with nothing and cannot fail.
      parked.fiber.tell(Exit.succeed(own as Fiber.Fiber<void>))
      return Effect.flatMap(Deferred.await(parked.given), ({ answer, context, effect, ticket }) => {
        // What the `run` does last is the wait for the job of the answer, once it is applied, and nothing otherwise:
        // with no answer, or one refused. The completion that follows the fiber's body leaves an earlier one as it is.
        return commandFiber(
          register,
          effect,
          (message: Message) =>
            submit(() => {
              const settled = Ledger.settle(stage.ledger, ticket)
              if (Opt.isNone(settled)) return Effect.void
              stage.ledger = settled.value
              Deferred.doneUnsafe(answer, Exit.succeed(apply(fromCommand, message)))
              return Effect.void
            }, () => Effect.void)
        ).pipe(
          Effect.provideContext(context),
          Effect.andThen(Deferred.succeed(answer, Effect.void)),
          Effect.ensuring(Effect.sync(() => {
            stage.ledger = Opt.getOrElse(Ledger.settle(stage.ledger, ticket), () => stage.ledger)
          })),
          Effect.asVoid
        )
      })
    })
  }
  // What a `run` waits for once it has given its command, raced with a death: the fiber's end, its root and its record
  // included. It returns what the fiber left to do last, the wait for the job of its answer, which `runFirst` awaits.
  // A fiber that did not answer died, or was stopped: by the end of the engine, which a death begins at once, or by its
  // interrupted `run`. The call ends as one that the end cuts: with the defects, where there are any, and never with
  // the stop of the fiber, which the cause of a fiber that died may hold too. A fiber that the end stopped before it
  // began cuts the wait for it (`halted`).
  const answered = (
    { parked, answer }: Readonly<
      { parked: Parked<Message, CommandServices>; answer: Deferred.Deferred<Effect.Effect<void>> }
    >
  ) =>
    parked.fiber.told.pipe(
      Effect.flatMap(Fiber.await),
      Effect.flatMap((exit) => Exit.isSuccess(exit) ? Deferred.await(answer) : cutting())
    )
  // Checks the register and that the stage has not ended, takes the oldest pending command `select` matches, or finds
  // none (`Ledger.take`), calls `runCommand`, and gives the effect it returned to the command's fiber, which the engine
  // started and keeps, all in one thunk, with no check in front of it. The command given and how an interrupted call
  // stops it are one primitive: the call cancels the command and stops its fiber, once it has begun, which may have
  // applied its answer already.
  const runFirst = (select: (command: Command) => boolean): Effect.Effect<Ran<Command>, never, CommandNeeds> =>
    Effect.flatMap(Effect.map(Effect.context<CommandNeeds>(), withExternalSpan), (context) =>
      Effect.acquireUseRelease(
        Effect.suspend(() => {
          if (dead()) return failedOr(Effect.never)
          if (engine.ended()) return Effect.interrupt
          const taking = Ledger.take(stage.ledger, select)
          if (Opt.isNone(taking)) {
            return Effect.succeed<Taking<Message, Command, CommandServices>>({
              _tag: "None",
              pending: Ledger.pendingOf(stage.ledger)
            })
          }
          const [{ ticket, command, handle: parked }, taken] = taking.value
          stage.ledger = taken
          const answer = Deferred.makeUnsafe<Effect.Effect<void>>()
          const effect = calling(() => runCommand(command))
          Deferred.doneUnsafe(parked.given, Exit.succeed({ ticket, effect, context, answer }))
          return Effect.succeed<Taking<Message, Command, CommandServices>>({
            _tag: "Running",
            ticket,
            command,
            parked,
            answer
          })
        }),
        (taking): Effect.Effect<Ran<Command>> =>
          taking._tag === "None"
            ? Effect.succeed(taking)
            : Effect.map(orDead(answered(taking)), (answer) => ({
              _tag: "Ran",
              command: taking.command,
              answer
            })),
        (taking, exit) =>
          taking._tag === "Running" && Exit.hasInterrupts(exit)
            ? Effect.andThen(
              Effect.sync(() => {
                stage.ledger = Ledger.cancel(stage.ledger, taking.ticket)
              }),
              Effect.flatMap(taking.parked.fiber.told, stopping)
            )
            : Effect.void
      ).pipe(Effect.tap((ran) => ran._tag === "Ran" ? ran.answer : Effect.void)))
  // Ends on a take that finds nothing, never on a count of `pending` made before it: another call may take the last
  // command in between.
  const runAll: Effect.Effect<void, never, CommandNeeds> = Effect.flatMap(
    runFirst(() => true),
    (ran) => ran._tag === "None" ? Effect.void : runAll
  )
  // The engine runs in a fiber of its own, forked as `drive` forks the run, and ends as it ends in the run
  // (`Engine.run`): by itself at a death, at once, while the scenario goes on, its calls failing with the defect; and
  // where the stage interrupts that fiber, once its scenario has ended, as whoever runs a program stops its run. So the
  // stage writes no end of its own, and waits for no job before it: a job that only the end would cut is cut. The fork,
  // and the stop that awaits it, are one region nothing interrupts but in its scenario, so that an interruption from
  // outside as it sets up meets the end too.
  const play = <A, E, R>(
    scenario: Effect.Effect<A, E, R>
  ): Effect.Effect<readonly [A, StageLedger<Message, Command, CommandServices, S, W>], E, R> =>
    Effect.uninterruptibleMask(Effect.fnUntraced(function*(restore) {
      // Completed once the engine has started the effects of the first state: its subscriptions have begun, and its
      // commands are pending. They always start, unless the stage is interrupted first: the first jobs run nothing of
      // the program, since the fiber of a start waits for an ask, and that of a command for a `run`.
      const begun = Deferred.makeUnsafe<void>()
      // Forked, the run is interruptible though the stage is not, as `drive`'s is.
      const running = yield* Effect.forkChild(
        Effect.uninterruptibleMask((restore) => engine.run(restore, () => void Deferred.doneUnsafe(begun, Exit.void)))
      )
      let owed = stage.ledger
      // Suspended, so that a scenario that throws before it returns its effect still meets the end.
      const result = yield* Effect.exit(
        restore(Effect.andThen(Deferred.await(begun), Effect.suspend(() => scenario)))
      ).pipe(
        // The commands under way and those cancelled are read as the end is marked, before anything else of the end:
        // what happens while the end waits changes nothing of them.
        Effect.tap(() =>
          engine.end(() => {
            owed = stage.ledger
          })
        ),
        // However the scenario ended, the engine is stopped at once, and awaited: its fiber of effects first, in the
        // job under way, then every fiber of a command and of a subscription, all at once, and their releases. What
        // they die of is in the register, read below with what the scenario ended with.
        Effect.tap(() => Fiber.interrupt(running)),
        // A defect of the program comes first, as the run keeps first what ended it, then what the scenario ended
        // with, but for the defects already among them, by their identity.
        Effect.flatMap((exit) => endedWith(deaths(), exit))
      )
      return [result, owed] as const
    }))
  const stage: Stage<State, Message, Command, Event, CommandServices, Key, S, W> = {
    get engine() {
      return engine
    },
    ledger: Ledger.start(),
    events: () => [...events],
    ignored: () => [...ignored],
    deadOr: failedOr,
    decided: () => decided.slice(reached),
    wait,
    submit,
    call,
    afterJobs: (then) => told(then).told,
    apply,
    dispatch,
    runFirst,
    runAll,
    play
  }
  return {
    told: { stepped, answering, halted },
    on: (made) => {
      engine = made
      return stage
    }
  }
}
