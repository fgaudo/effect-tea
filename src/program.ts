// A program: its pieces, its types named rather than in a row, and the types read back from one.
import { absurd } from "effect/Function"
import type { RunCommand } from "./command.ts"
import type { Listen, Subscriptions } from "./subscription.ts"
import type { InputArgs, Step, Update } from "./update.ts"

/**
 * A program's `runCommand`, required exactly when `Command` has values, so that none goes uninterpreted.
 *
 * @example
 * ```ts
 * type Saving = WithRunCommand<'Save', Message, never> // { readonly runCommand: RunCommand<'Save', Message> }
 * ```
 *
 * @group Types of the signatures
 * @see The guide, "Anatomy of a program".
 */
export type WithRunCommand<Command, Message, R> = [Command] extends [never] ? object
  : { readonly runCommand: RunCommand<Command, Message, R> }

// `runCommand` is missing only when `Command` is `never`, so that `absurd` is never called.
export const runCommandOf = <Command, Message, R>(
  program: WithRunCommand<Command, Message, R>
): RunCommand<Command, Message, R> =>
  (program as Partial<Readonly<{ runCommand: RunCommand<Command, Message, R> }>>).runCommand
    ?? (absurd as RunCommand<Command, Message, R>)

/**
 * A program's `listen`, required exactly when `Key` has values, so that no key goes without its subscription.
 *
 * @example
 * ```ts
 * type Ticking = WithListen<'ticks', Message, never> // { readonly listen: Listen<'ticks', Message> }
 * ```
 *
 * @group Types of the signatures
 * @see The guide, "Anatomy of a program".
 */
export type WithListen<Key, Message, R> = [Key] extends [never] ? object
  : { readonly listen: Listen<Key, Message, R> }

// `listen` is missing only when `Key` is `never`, so that `absurd` is never called.
export const listenOf = <Key, Message, R>(program: WithListen<Key, Message, R>): Listen<Key, Message, R> =>
  (program as Partial<Readonly<{ listen: Listen<Key, Message, R> }>>).listen ?? (absurd as Listen<Key, Message, R>)

// `external` is missing only when `External` is `never`, so that `absurd` is never called.
export const externalOf = <State, External, Command, Event>(
  program: WithExternal<External, State, Command, Event>
): Update<State, External, Command, Event> =>
  (program as Partial<Readonly<{ external: Update<State, External, Command, Event> }>>).external
    ?? (absurd as Update<State, External, Command, Event>)

/** The types of a program, by name: `state`, `viewModel` and `message` always, the others only when it has them. */
type ProgramTypes = Readonly<{
  /** Its state. */
  state: unknown
  /** What its view draws. */
  viewModel: unknown
  /** The messages its `update` takes. */
  message: unknown
  /** What its `update` asks done, for `runCommand`. */
  command?: unknown
  /** What its commands need. */
  commandServices?: unknown
  /** What it listens to, as data: the keys of its subscriptions, which `listen` takes. */
  key?: unknown
  /** What its subscriptions need. */
  subscriptionServices?: unknown
  /** What it tells its parent. */
  event?: unknown
  /** The messages its parent may send it, e.g. a back button: what its `external` takes. */
  external?: unknown
  /** What it starts from, given by whoever starts it. */
  flags?: unknown
  /** What its parent reads of it: what its `output` returns. */
  output?: unknown
  /** What it reads of its parent: the value that its functions of a state take last. */
  input?: unknown
}>

/**
 * A type that `T` names, or `never` when it does not name it.
 *
 * @example
 * ```ts
 * type Command = Field<{ state: State; command: 'Save' }, 'command'> // 'Save'
 * ```
 *
 * @group Types of the signatures
 */
export type Field<T, K extends string> = T extends { readonly [P in K]: infer V } ? V : never

/**
 * A program, of the types `T` names.
 *
 * `init` says where the program starts. `update` says how each message changes the state. `makeViewModel` says what the
 * view draws. `subscriptions` says what it listens to in each state, as keys, and `listen` makes the subscription of a
 * key. `runCommand` is there when the program has commands, `external` when its parent may send it messages, and
 * `output` when its parent may read a value of it. A program is made with `program`. `make` returns this type, and a
 * function that takes a program names this type.
 *
 * - The view is not part of it: `start` gives the renderer an `App`, `{ viewModel, subscribe, dispatch, die }`.
 * - `runCommand` is required exactly when the program has commands, `listen` exactly when it has keys, and `external`
 *   exactly when it has external messages.
 * - The run makes the view model of a state with `makeViewModel(state)`. A test can call `makeViewModel` the same way,
 *   on any state, and `output(state)` for its output: no tool reads the output of a program that has no parent.
 * - A program that names an `input` reads a value of its parent: `update`, `external`, `makeViewModel`, `subscriptions`
 *   and `output` take it last. Such a program is started, or given to a testing tool, only as `standalone` makes it,
 *   and its first state is read from that: `standalone(p).init({ input }).state`.
 * - Every program has `subscriptions`: one that `make` makes without them listens to nothing. A test calls
 *   `subscriptions(state)` as the run does, on any state, and `listen(key)` for the subscription of a key.
 * - `update`, `external`, `makeViewModel`, `subscriptions` and `output` are pure, and so is an `init` that takes flags.
 *   No value given to the library, or taken from it, is mutated once made, nested objects included. The library
 *   reuses a child's view model, and the keys of its subscriptions, while the child keeps the very same state and reads
 *   an equal value: a child started again makes its own.
 *
 * @example
 * ```ts
 * const counter = program<{ state: State; viewModel: ViewModel; message: Message }>().make({
 *   init: { state: { count: 0 } },
 *   update: (_: Message) => (state) => ({ state: { count: state.count + 1 } }),
 *   makeViewModel: (state) => ({ count: state.count, increment: 'Increment' }),
 * })
 *
 * const started = (counter: Program<{ state: State; viewModel: ViewModel; message: Message }>) => start(counter)
 * ```
 *
 * @see The guide, "Anatomy of a program".
 * @see The guide, "Events and external messages".
 * @see The guide, "Guarantees".
 */
export type Program<T extends ProgramTypes> = Shape<
  Field<T, "state">,
  Field<T, "viewModel">,
  Field<T, "message">,
  Field<T, "command">,
  Field<T, "commandServices">,
  Field<T, "subscriptionServices">,
  Field<T, "event">,
  Field<T, "external">,
  Field<T, "flags">,
  Field<T, "output">,
  Field<T, "key">,
  Field<T, "input">
>

/** A program's `output`, required exactly when `Output` has values: what its parent reads of it. */
type WithOutput<Output, State, Input> = [Output] extends [never] ? object
  : { readonly output: (state: State, ...input: InputArgs<Input>) => Output }

/**
 * A program's `external`, required exactly when `External` has values: how the program answers each message its parent
 * may send it, in every state.
 *
 * It returns a `Step`, never `reject`: an external message applies in every state.
 *
 * @example
 * ```ts
 * type Halting = WithExternal<Halted, State, never, never>
 * // { readonly external: (message: Halted) => (state: State) => Step<State, never, never> }
 * ```
 *
 * @see The guide, "Events and external messages".
 */
type WithExternal<External, State, Command, Event, Input = never> = [External] extends [never] ? object
  : {
    readonly external: (message: External, ...input: InputArgs<Input>) => (state: State) => Step<State, Command, Event>
  }

/**
 * How a program starts: its first step, or, for a program with flags, a function that makes the first step from the
 * flags.
 *
 * @example
 * ```ts
 * const init: Init<State, never, number> = (start) => ({ state: { count: start } })
 * ```
 *
 * @see The guide, "Anatomy of a program".
 */
export type Init<State, Command, Flags> = [Flags] extends [never] ? Step<State, Command>
  : (flags: Flags) => Step<State, Command>

/**
 * What a program starts from, among the options of whoever starts the program: required exactly when the program has
 * flags, and absent when it has none.
 *
 * @example
 * ```ts
 * const options: FlagsOption<number> = { flags: 1 }
 * ```
 *
 * @group Types of the signatures
 * @see The guide, "Anatomy of a program".
 */
// `object`, not the `unknown` of `compose.ts`: `rehearse` passes it on where an object of options is taken.
export type FlagsOption<Flags> = [Flags] extends [never] ? object : { readonly flags: Flags }

/**
 * What hears the events of a program, among the options of whoever starts the program: required exactly when the
 * program has events, and absent when it has none.
 *
 * @example
 * ```ts
 * const options: EventsOption<Closed> = { onEvent: ({ id }) => close(id) }
 * ```
 *
 * @group Types of the signatures
 * @see The guide, "Running".
 */
export type EventsOption<Event> = [Event] extends [never] ? object
  : {
    /**
     * Hears each event of the program, in order, in the call that raised it, once the state of its step is the current
     * one and the listeners are told.
     *
     * - It returns nothing, or a promise, which is the application's: one that fails is no defect. The types refuse an
     *   effect, which nothing would run.
     * - A message that it sends or tells is applied once the step is done.
     * - A defect in it ends the run, and the other events of the step are still heard.
     *
     * @see The guide, "Running".
     */
    readonly onEvent: (event: Event) => void | Promise<unknown>
  }

// A program's pieces, of the types given in a row. Kept to this module: the API and the rest of the library name a
// program by `Program<{ … }>`, which gives these types by name.
type Shape<
  State,
  ViewModel,
  Message,
  Command,
  CommandServices,
  SubscriptionServices,
  Event,
  External,
  Flags = never,
  Output = never,
  Key = never,
  Input = never
> =
  & {
    readonly init: Init<State, Command, Flags> | Waiting<State, Command, Flags, Input>
    readonly update: Update<State, Message, Command, Event, Input>
    readonly subscriptions: Subscriptions<State, Key, Input>
    readonly makeViewModel: (state: State, ...input: InputArgs<Input>) => ViewModel
  }
  // Inferred from `update` alone: an answer of `runCommand` or a message of `listen` names one message, which would
  // otherwise narrow the messages of a program inferred by the function that takes it.
  & WithRunCommand<Command, NoInfer<Message>, CommandServices>
  & WithListen<Key, NoInfer<Message>, SubscriptionServices>
  // A parameter: a program may be given a type that names fewer external messages than it takes, never more.
  & WithExternal<External, State, Command, Event, Input>
  & WithOutput<Output, State, Input>

// The `init` of a parent that reads and has no flags waits for the value, as a function, and no type tells a parent from
// another program: so the `init` of a program that reads is not read as a step. `standalone` starts it.
type Waiting<State, Command, Flags, Input> = [Input] extends [never] ? never
  : [Flags] extends [never] ? () => Step<State, Command>
  : never

// Only what every program has: `Shape<any, …>` would demand a `runCommand` (`[any] extends [never]` is false).
/**
 * Any program: only what every program has, for a type parameter that takes one.
 *
 * @example
 * ```ts
 * type Messages<P extends AnyProgram> = MessageOf<P>
 * ```
 */
export type AnyProgram = {
  readonly init: Step<any, any> | ((flags: any) => Step<any, any>)
  readonly update: any
  readonly subscriptions: any
  readonly makeViewModel: any
}

/** The step a program's `init` starts with, given its flags when it has them. */
export const startOf = <State, Command>(
  init: Step<State, Command> | ((flags: any) => Step<State, Command>),
  flags: unknown
): Step<State, Command> =>
  // A step is never a function, so `typeof` tells the two forms of `init` apart.
  typeof init === "function" ? init(flags) : init

// `StateOf` and `CommandOf` read the type that a function of the program takes, never what its `init` gives: a program
// started elsewhere, `{ ...program, init }`, has another `init`, whose literals the compiler widens (`_tag: string`).
/**
 * A program's state, read back from what its `makeViewModel` takes.
 *
 * @example
 * ```ts
 * type State = StateOf<typeof app>
 * ```
 *
 * @see The guide, "Anatomy of a program".
 */
export type StateOf<P> = P extends { readonly makeViewModel: (state: infer S, input: any) => any } ? S : never
/**
 * A program's view model, read back from what its `makeViewModel` returns.
 *
 * @example
 * ```ts
 * type ViewModel = ViewModelOf<typeof app>
 * ```
 *
 * @see The guide, "Anatomy of a program".
 */
export type ViewModelOf<P> = P extends { readonly makeViewModel: (state: any, input: any) => infer M } ? M : never
/**
 * The messages a program's `update` takes.
 *
 * @example
 * ```ts
 * type Message = MessageOf<typeof app>
 * ```
 *
 * @see The guide, "Anatomy of a program".
 * @see The guide, "Composition".
 */
export type MessageOf<P> = P extends { readonly update: (message: infer M, input: any) => any } ? M : never
/**
 * The commands of a program: those its `runCommand` takes.
 *
 * It is `never` for a program without commands.
 *
 * @example
 * ```ts
 * type Command = CommandOf<typeof app>
 * ```
 *
 * @see The guide, "Anatomy of a program".
 */
export type CommandOf<P> = P extends { readonly runCommand: (command: infer C) => any } ? C : never
/**
 * The flags a program starts from: the argument of its `init`, when `init` is a function.
 *
 * It is `never` for a program whose `init` is a step.
 *
 * @example
 * ```ts
 * type Flags = FlagsOf<typeof product>
 * ```
 *
 * @see The guide, "Anatomy of a program".
 */
export type FlagsOf<P> = P extends { readonly init: (flags: infer F) => any } ? F : never
/**
 * The external messages of a program: those its parent may send it, which its `external` takes.
 *
 * It is `never` for a program without `external`.
 *
 * @example
 * ```ts
 * type External = ExternalOf<typeof page>
 * ```
 *
 * @see The guide, "Anatomy of a program".
 */
export type ExternalOf<P> = P extends { readonly external: (message: infer E, input: any) => any } ? E : never
/**
 * What a program's parent reads of it: what its `output` returns, a value of its state.
 *
 * It is `never` for a program without `output`.
 *
 * @example
 * ```ts
 * type Output = OutputOf<typeof stopwatch>
 * ```
 *
 * @see The guide, "Anatomy of a program".
 */
export type OutputOf<P> = P extends { readonly output: (state: any, input: any) => infer O } ? O : never
/**
 * What a program reads of its parent: the value that its functions of a state take last. It is `never` for a program
 * that names no `input`.
 *
 * @example
 * ```ts
 * type Lock = InputOf<typeof stopwatch> // the lock of the list that holds it
 * ```
 *
 * @see The guide, "Anatomy of a program".
 * @see The guide, "Composition".
 */
// From how many parameters `makeViewModel` takes: `infer` alone gives `unknown` for a parameter that is not there.
export type InputOf<P> = P extends { readonly makeViewModel: (...args: infer A) => any }
  ? A extends readonly [any, infer I] ? I : never
  : never
/** The events that a step of type `T` lists, for each step of a union: none in a step without the list. */
type Listed<T> = T extends { readonly events?: infer L } ? Items<L> : never
// `L` is `undefined` where an object literal of the union lacks the list, and `unknown` where no type names it.
type Items<L> = L extends ReadonlyArray<infer I> ? I : never
// `never` for the message, which any function of a message takes: one of a program that names no messages takes
// nothing else.
/** The events that the steps of `update` list: its type names every event of the program. */
type Raised<P> = P extends { readonly update: (message: never, input: any) => (state: any) => infer T } ? Listed<T>
  : never

/**
 * The events that a program raises for its parent.
 *
 * It is `never` for a program that raises none.
 *
 * @example
 * ```ts
 * type Event = EventOf<typeof page>
 * ```
 *
 * @see The guide, "Anatomy of a program".
 */
// Inferred through a tuple: a union that is the body of an alias prints as that alias, with the whole program for its
// argument, in every error and hover that names it. The smoke test's `misprint.ts` bounds it.
export type EventOf<P> = [Raised<P>] extends [infer E] ? E : never
/**
 * The services a program's commands need: those its `runCommand` requires.
 *
 * It is `never` when they need none.
 *
 * @example
 * ```ts
 * type Services = CommandServicesOf<typeof app>
 * ```
 *
 * @see The guide, "Anatomy of a program".
 */
export type CommandServicesOf<P> = P extends { readonly runCommand: RunCommand<any, any, infer R> } ? R : never
/**
 * The services a program's subscriptions need: those its `listen` requires.
 *
 * It is `never` when they need none.
 *
 * @example
 * ```ts
 * type Services = SubscriptionServicesOf<typeof app>
 * ```
 *
 * @see The guide, "Anatomy of a program".
 */
export type SubscriptionServicesOf<P> = P extends { readonly listen: Listen<any, any, infer R> } ? R : never
/**
 * The keys a program lists: what its `subscriptions` returns, and its `listen` takes.
 *
 * It is `never` for a program that listens to nothing. A parent's keys are its own, and the keys of its children's
 * subscriptions, each of these as `{ _tag: <child>, instance, key }`, with its `id` for a child by id.
 *
 * @example
 * ```ts
 * type Key = KeyOf<typeof app>
 * ```
 *
 * @see The guide, "Anatomy of a program".
 */
export type KeyOf<P> = P extends { readonly subscriptions: (state: never, input: any) => ReadonlyArray<infer K> } ? K
  : never
