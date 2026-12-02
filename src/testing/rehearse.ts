// `rehearse` runs the program on the engine itself (`engine.ts`), through the handle the run makes (`partsOf` in
// `run.ts`), built with what the fiber of a command and that of a start run: a command waits until a `run` gives it the
// effect `runCommand` returned, and a start runs nothing, as in `simulate`, its messages being those the test hears.
// `init`, the models, the thunk, the jobs and their order, the fibers, their roots and records, and the end that stops
// them are the run's; what is left here is what the test decides (`docs/records/one-engine.md`).
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import type * as Scope from "effect/Scope"
import type { Generation } from "../core.ts"
import { type AnyProgram, type FlagsOption, type Program, runCommandOf } from "../program.ts"
import { partsOf, readEach } from "../run.ts"
import { makeDeaths } from "../shell.ts"
import { failure, type Names } from "./failure.ts"
import * as Ledger from "./ledger.ts"
import * as Stage from "./stage.ts"

/**
 * A rehearsal of a program, which its scenario plays step by step.
 *
 * Nothing reaches `update` by itself: each message comes through one of these calls.
 *
 * A program without commands or events leaves `Command` or `Event` as `never`. `run` and `runAll` ask for
 * `CommandServices`, the services that its commands need.
 *
 * - A call applies its message at once. It returns once the commands of its message are pending. A message sent
 *   meanwhile, from another fiber of the test's, applies at once too.
 * - A message applies whole, even when the fiber that sent it is interrupted meanwhile. Its state, its model and its
 *   events show at once.
 * - A call that fails the test fails the fiber that made it. Join a call forked from the scenario, or its failure is
 *   lost.
 * - A fiber detached from the scenario (`Effect.forkDetach`) is beyond the rehearsal's reach. A call of it that still
 *   waits as the rehearsal ends, or that it makes after, fails with the defect where the program died, and is
 *   interrupted otherwise. A defect it meets then is lost.
 * - A defect of the program stops the program at once, as it ends the run, and the scenario goes on. From then on
 *   `send`, `run`, `runAll`, `hear` and `model` fail with the defect, and so does a `run` that was waiting for its
 *   command. Whether a call that had applied its message, or its command's answer, as the defect came fails with it or
 *   returns is unspecified, and so is whether the commands of that message are pending: the rehearsal fails with the
 *   defect. `state`, `pending`, `events` and `ignored` stay readable.
 *
 * @example
 * ```ts
 * yield* rehearsal.runAll
 * expect(yield* rehearsal.ignored).toEqual([])
 * ```
 *
 * @see The guide, "Testing tools".
 */
export type Rehearsal<
  State,
  Model,
  Message,
  Command = never,
  Event = never,
  CommandServices = never
> = {
  /** The current state. */
  readonly state: Effect.Effect<State>
  /** The model of the current state. */
  readonly model: Effect.Effect<Model>
  /**
   * Applies the message `select` finds on the current model, as a control drawn from it would send it.
   *
   * It sends only what the current model shows. It fails the test when `select` finds nothing, or when `update`
   * rejects the message.
   *
   * @see The guide, "Testing tools".
   */
  readonly send: (select: (model: Model) => Opt.Option<Message>) => Effect.Effect<void>
  /**
   * The commands `update` started that have not run yet, oldest first. A step's commands are pending once the call
   * that applied its message returns, but where its message was applied as a defect of the program came: those may not
   * be.
   *
   * @see The guide, "Testing tools".
   */
  readonly pending: Effect.Effect<ReadonlyArray<Command>>
  /**
   * Runs a pending command that `select` matches, applies its message, and returns the command.
   *
   * - It runs the oldest pending command that `select` matches. It fails the test when `select` matches nothing.
   * - The command runs through the program's `runCommand`, with the services provided, in a scope of its own.
   * - An answer that `update` rejects is listed in `ignored`.
   * - The test fails when this `run` is interrupted before the command answers: a command cannot be cancelled.
   *
   * @see The guide, "Testing tools".
   */
  readonly run: (
    select: (command: Command) => boolean
  ) => Effect.Effect<Command, never, Exclude<CommandServices, Scope.Scope>>
  /**
   * Runs the pending commands, and those they start, until none is left.
   *
   * It runs the oldest pending command again and again, as `run` does, until none is left. An answer that `update`
   * rejects is listed in `ignored`.
   *
   * @see The guide, "Testing tools".
   */
  readonly runAll: Effect.Effect<void, never, Exclude<CommandServices, Scope.Scope>>
  /**
   * Applies a message as the subscription under the key `select` matches would send it. The rehearsal runs no
   * subscription.
   *
   * - `select` is given each key of the current state, as the listing that started its subscription gave it. A key of a
   *   child's subscriptions names the child and its instance, as its parent lists it:
   *   `{ _tag: 'Row', id, instance, key: 'ticks' }`.
   * - It fails the test when `select` matches no key, or more than one, and with what `select` throws.
   * - The test answers for what it says was heard, and for whether the subscription had ended.
   * - A message that `update` rejects is listed in `ignored`.
   *
   * @param select - Whether a key is the one the test hears, as `(key) => key === 'ticks'`, or
   * `(key) => Equal.equals(key, { _tag: 'Clock', instance: 1, key: 'ticks' })` to compare by value, as the run does.
   * @param message - What the subscription sends, as a message of the program.
   *
   * @see The guide, "Testing tools".
   */
  readonly hear: (select: (key: unknown) => boolean, message: Message) => Effect.Effect<void>
  /** The events `update` raised for the program's parent, in order. */
  readonly events: Effect.Effect<ReadonlyArray<Event>>
  /**
   * The messages of commands and subscriptions that `update` rejected, in order: an answer that came when the state
   * had moved on, a subscription's message about something no longer there.
   */
  readonly ignored: Effect.Effect<ReadonlyArray<Message>>
}

// The rehearsal itself: `rehearse`, below, gives it its types (`Commanded`).
const rehearsing = Effect.fnUntraced(function*<
  State,
  Model,
  Message,
  Command = never,
  Event = never,
  CommandServices = never,
  SubscriptionServices = never,
  A = unknown,
  E = never,
  R = never,
  Flags = never,
  Key = never
>(
  program: Program<{
    state: State
    model: Model
    message: Message
    command: Command
    commandServices: CommandServices
    subscriptionServices: SubscriptionServices
    event: Event
    flags: Flags
    key: Key
  }>,
  scenario: (
    rehearsal: Rehearsal<State, Model, Message, Command, Event, CommandServices>
  ) => Effect.Effect<A, E, R>,
  // `rehearse` gives the options of a program with flags alone.
  { flags }: Readonly<{ flags?: Flags }> = {}
): Effect.fn.Return<A, E, R> {
  // The register of the run: what the engine's thunk and its fibers die of, the program's defects and what is thrown
  // outside every function of the program alike, as the run keeps them. The tool's own failures of a call (nothing to
  // send, a control that does nothing) are returned to the fiber that made the call, and never die in a fiber of the
  // engine's. The rehearsal fails with what is recorded at its end, and what the test asks for after the first defect
  // fails with it, as nothing happens in a run that died.
  const register = makeDeaths(() => true)
  const deadOr = Stage.deadOr(register)
  const staging = Stage.make<State, Message, Command, Event, CommandServices, Key>({
    register,
    runCommand: runCommandOf(program)
  })
  // What the test sends fails with, where `update` rejected it.
  const doesNothing = (message: Message) => () =>
    Effect.die(
      failure(({ tags }) =>
        `update rejected ${
          tags(message)
        }, which the model of the same state shows: a control that does nothing. A tap on a model drawn before is `
        + "a message applied to a later state: test it with applyAll, or with update itself."
      )
    )
  // The handle the run makes, `init` called with the flags and a defect of it recorded in `'init'`, over the engine
  // with the rehearsal's fibers. An `init` that threw leaves no engine: the rehearsal fails with the register.
  const { app, engine, first } = partsOf(program, { flags }, register, staging.told)
  if (engine === undefined) return yield* deadOr(Effect.never)
  const stage = staging.on(engine, first)
  // There is no renderer: the rehearsal reads the model of each state through the handle, as `drive` does, so that
  // the model of each new state is made in the thunk that makes the state, and the first whatever the first keys did,
  // and a defect of `makeModel` is recorded where it is read, in `'render'`, the step going on whole.
  readEach(app, () => undefined)
  yield* deadOr(Effect.void)
  // Selected on the model of the state it applies to, in the thunk that applies it.
  const send = (select: (model: Model) => Opt.Option<Message>) =>
    stage.dispatch((applying) => {
      const model = app.model()
      return Opt.match(select(model), {
        onNone: () => Effect.die(new Error("The model does not show what the test sends", { cause: model })),
        onSome: (message) => applying(message, doesNothing(message))
      })
    })
  // In a thunk: the one key of the current state that `select` matches, as the program listed it, with its start, or
  // the effect the call ends with. What `select` throws is the test's, and fails the call.
  const startOf = (select: (key: unknown) => boolean): readonly [Key, Generation] | Effect.Effect<never> => {
    const keys = Arr.fromIterable(engine.active().keys)
    const matched = keys.filter(([key]) => select(key))
    if (matched.length === 1) return matched[0]!
    return Effect.die(
      matched.length === 0 ? noKeyMatches(Arr.map(keys, ([key]) => key)) : keysMatch(Arr.map(matched, ([key]) => key))
    )
  }
  // In one thunk: the key `select` matches in the current state, and the message applied as its start sends it. The
  // start's fiber runs nothing, so nothing waits for it to begin.
  const hear = (select: (key: unknown) => boolean, message: Message): Effect.Effect<void> =>
    stage.call(() => {
      const found = startOf(select)
      if (Effect.isEffect(found)) return found
      const [key, generation] = found
      return stage.apply({ _tag: "Subscription", key, generation }, message)
    })
  const run = (select: (command: Command) => boolean) =>
    Effect.flatMap(stage.runFirst(select), (ran) =>
      ran._tag === "Ran"
        ? Effect.succeed(ran.command)
        : Effect.die(failure(({ tags }) => `No pending command matches (pending: ${describeAll(tags, ran.pending)})`)))
  // What the test reads of the state stays readable once the rehearsal died; what it asks of the program, its model
  // included, fails.
  const rehearsal: Rehearsal<State, Model, Message, Command, Event, CommandServices> = {
    state: Effect.sync(() => engine.current()),
    model: deadOr(Effect.sync(() => app.model())),
    send,
    pending: Effect.sync(() => Ledger.pendingOf(stage.ledger)),
    run,
    runAll: stage.runAll,
    hear,
    events: Effect.sync(stage.events),
    ignored: Effect.sync(stage.ignored)
  }
  // A rehearsal that died checks nothing more: its commands are the run's, which died with it.
  const [result, owed] = yield* stage.play(Effect.suspend(() => scenario(rehearsal)))
  // Pending once the engine has ended, with the commands that no job had started: a command of a message applied
  // before the end fails the rehearsal, though the end came before the job that would have started its fiber.
  const { cancelled, underWay } = owed
  const pending = [...Ledger.pendingOf(stage.ledger), ...stage.decided()]
  if (cancelled.length > 0) {
    const interrupted = Arr.map(cancelled, ({ command }) => command)
    return yield* Effect.die(
      failure(({ tags }) =>
        `Commands whose run was interrupted before they answered: ${
          describeAll(tags, interrupted)
        }. A command cannot be `
        + "cancelled: its answer would still arrive"
      )
    )
  }
  if (underWay.size > 0) {
    const running = Arr.map(Arr.fromIterable(underWay.values()), ({ command }) => command)
    return yield* Effect.die(
      failure(({ tags }) => `Commands still under way when the scenario ended: ${describeAll(tags, running)}`)
    )
  }
  if (pending.length > 0) {
    return yield* Effect.die(
      failure(({ tags }) => `Commands still pending when the scenario ended: ${describeAll(tags, pending)}`)
    )
  }
  return result
})

// The errors of a call that name its key, each made in the call's fiber.
const noKeyMatches = (keys: ReadonlyArray<unknown>) =>
  failure((names) =>
    `No key of the current state matches what the test selects: its keys are ${
      keys.length === 0 ? "none" : Arr.map(keys, names.key).join(", ")
    }`
  )

const keysMatch = (keys: ReadonlyArray<unknown>) =>
  failure((names) =>
    `More than one key of the current state matches what the test selects: ${Arr.map(keys, names.key).join(", ")}`
  )

const describeAll = (tags: Names["tags"], values: ReadonlyArray<unknown>) =>
  values.length === 0 ? "none" : values.map(tags).join(", ")

/**
 * Rehearses a program without running it, step by step: the test decides when each message arrives.
 *
 * - It starts from the program's `init`. To start elsewhere, give it the program with another `init`.
 * - It acts through what the current model shows. Commands wait until the test runs them. It runs no subscription: a
 *   subscription's message is one the test hears.
 * - The test fails when a command is left at the end: under way as the scenario ends, or not run, the commands of
 *   every message sent before the end included. A command's answer would still arrive, since a command cannot be
 *   cancelled.
 * - Each message applies at once, whole, one at a time, whichever fiber of the test's sends it.
 * - Once the scenario ends, however it ends, the rehearsal stops the program at once, as whoever runs a program stops
 *   its run: everything still held is released then.
 * - It reads the subscriptions and makes the model of each new state, as the run and a renderer told of each state
 *   do, and makes the first model even when the first subscriptions die. So a defect there fails it, as the run dies
 *   of one, and so does a command that the program interrupts, itself or by another fiber.
 * - A defect of the program stops the program at once, as it ends the run, and fails the rehearsal with the
 *   `ProgramDefect` the run dies with, whichever fiber of the test's it reached, even when the scenario catches it,
 *   once the scenario has ended and what the program held is released. The defect comes first in the cause, and the
 *   rehearsal checks nothing more of its commands. A test that expects a defect wraps `rehearse` itself.
 *
 * @param program - The program to rehearse.
 * @param scenario - What the test does, through the {@link Rehearsal} it is given.
 * @param options - `{ flags }`, for a program with flags alone: a program without flags is rehearsed with no options.
 * @returns What `scenario` returns.
 *
 * @example
 * ```ts
 * rehearse(
 *   form,
 *   Effect.fnUntraced(function*(rehearsal) {
 *     yield* rehearsal.send(({ editor }) =>
 *       editor._tag === 'Saving' ? Opt.none() : Opt.some({ ...editor.typed, value: 'Ada' })
 *     )
 *     yield* rehearsal.send(({ editor }) => (editor._tag === 'Named' ? Opt.some(editor.save) : Opt.none()))
 *     expect((yield* rehearsal.model).editor._tag).toBe('Saving')
 *     yield* rehearsal.run((command) => command._tag === 'Save')
 *   }),
 * )
 * ```
 *
 * @see The guide, "Testing tools".
 * @see The guide, "Running".
 */
export const rehearse = <
  P extends AnyProgram,
  State,
  Model,
  Message,
  Command = never,
  Event = never,
  CommandServices = never,
  SubscriptionServices = never,
  A = unknown,
  E = never,
  R = never,
  Flags = never,
  Key = never
>(
  program:
    & P
    & Program<{
      state: State
      model: Model
      message: Message
      command: Commanded<P, Command>
      commandServices: Commanded<P, CommandServices>
      subscriptionServices: Listened<P, SubscriptionServices>
      event: Event
      flags: Flags
      key: Listened<P, Key>
    }>,
  scenario: (
    rehearsal: Rehearsal<
      State,
      Model,
      Message,
      Commanded<P, Command>,
      Event,
      Commanded<P, CommandServices>
    >
  ) => Effect.Effect<A, E, R>,
  ...options: [Flags] extends [never] ? [] : [options: FlagsOption<NoInfer<Flags>>]
): Effect.Effect<A, E, R> => rehearsing(program, scenario, ...options)

// A program without commands gives `Command` and `CommandServices` nothing to be inferred from, and an alias that
// carries one still unfixed leaves the errors and the services of a scenario written
// `Effect.fnUntraced(function*(rehearsal) { … })` `unknown` wherever it reads `rehearsal`. So each is read through
// the program, whose type is always inferred: `never` when it has no `runCommand`, and otherwise inferred as any type,
// from every piece that names it.
type Commanded<P, T> = P extends { readonly runCommand: unknown } ? T : never
// The same for a program without keys, which gives `Key` and `SubscriptionServices` nothing to be inferred from.
type Listened<P, T> = P extends { readonly listen: unknown } ? T : never
