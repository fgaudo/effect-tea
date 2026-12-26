// A parent declares its children, and the library generates how their messages, commands, subscriptions and view models
// reach them. The parent's state says which children are there, and the library keeps them, in the state of the
// composed program, beside the parent's own: it starts and drops them after each step of the parent's own code.
import * as Arr from "effect/Array"
import * as Channel from "effect/Channel"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as Opt from "effect/Option"
import * as Predicate from "effect/Predicate"
import type { Execution, RunCommand } from "./command.ts"
import { compositionDefect } from "./defect.ts"
import { describeByTag } from "./log.ts"
import {
  type AnyProgram,
  type CommandOf,
  type CommandServicesOf,
  type EventOf,
  type ExternalOf,
  type Field,
  type FlagsOf,
  type Init,
  type InputOf,
  type KeyOf,
  type MessageOf,
  type OutputOf,
  type Program,
  startOf,
  type StateOf,
  type SubscriptionServicesOf,
  type ViewModelOf
} from "./program.ts"
import { madeKey } from "./recording.ts"
import type { Listen, Subscription } from "./subscription.ts"
import { type InputArgs, reject, type Rejected, type Step, type Transition } from "./update.ts"

/**
 * A child that the library keeps: the number of its start, its key, and its state.
 *
 * @see The guide, "Composition".
 */
export type Instance<State> = {
  /** The number of this start, among the starts of the parent's children: no other instance of the parent has it. */
  readonly instance: number
  /**
   * What the `key` of its declaration gave as the child started: another one starts another child. It is `undefined`
   * for a declaration without `key`, as for each child by id.
   */
  readonly key: unknown
  /** The child's state. */
  readonly state: State
}

/**
 * The state of a parent: its own state, and the children that the library keeps for it.
 *
 * The parent's functions are given its own state alone. A test makes a whole state with `stateOf`, of
 * `@fgaudo/effect-tea/testing`, or by folding messages from `init`. What a parent does with another, written by hand
 * or made by a program of other declarations, is unspecified.
 *
 * @see The guide, "Composition".
 */
export type Kept<Own, Children> = {
  /** The parent's own state: all that its functions are given. */
  readonly own: Own
  /** How many children the parent has started so far: the number of the last start. */
  readonly starts: number
  /** The children that are there, by name: an `Option` for a child alone, a `HashMap` by id for children by id. */
  readonly children: Children
}

// A `Child` and a `ChildById` are classes whose constructor is private, and whose one member is `protected`: the types
// refuse an object written as one, with the member or without it, so that none lies to the library, as a child said to
// be always there whose `key` gives `None` would. A copy, which `Object.assign` makes and its types take, holds the
// declaration that `child`, `childWhen` or `childById` made, so it cannot lie either. `There` and `Id` are invariant: a
// child typed as another would read back what it is not.
const declaration = "~@fgaudo/effect-tea/Child/declaration"

type Declared = { readonly [declaration]: UntypedChild }

/**
 * A child alone: what `child` and `childWhen` return, for `withChildren`.
 *
 * - A child that is always there is there in every state of its parent.
 * - A child declared with `childWhen` is there in the states its declaration says, and its view model is an `Option`.
 * - Another value of `key` starts the child again, as another instance. Other flags alone do not.
 *
 * Only `child` and `childWhen` make one. The types refuse a child always there typed as one that may not be, or the
 * reverse.
 *
 * @example
 * ```ts
 * export const clock: Child<State, typeof Clock.clock, 'always'> = child(Clock.clock)
 * ```
 *
 * @see The guide, "Composition".
 */
export class Child<State, P, in out There extends "always" | "sometimes", Input = unknown> {
  /** The declaration, as the library reads it. */
  protected readonly "~@fgaudo/effect-tea/Child/declaration": ChildDeclaration<State, P, There, Input>
  private constructor(declared: ChildDeclaration<State, P, There, Input>) {
    this[declaration] = declared
  }
}

type ChildDeclaration<State, P, There, Input> = {
  readonly _tag: "Child"
  readonly program: P
  readonly there: There
  // What the child starts from, its flags where it has them, and `None` where it is not there.
  readonly from: (state: State, input: Input) => Opt.Option<unknown>
  // Who the child is, where its declaration says it.
  readonly key?: (state: State, input: Input) => unknown
  readonly listening?: (state: State, input: Input) => boolean
  readonly input?: (state: State, input: Input) => InputOf<P>
}

/**
 * Children told apart by an id, such as the rows of a list: what `childById` returns, for `withChildren`.
 *
 * - The children that are there are those whose ids the parent's state lists.
 * - Ids are compared by value, with `Equal`.
 *
 * Only `childById` makes one. The types refuse children typed with another id than theirs.
 *
 * @example
 * ```ts
 * export const rows: ChildById<State, number, typeof Row.row> = childById(Row.row, {
 *   ids: (state: State) => state.ids
 * })
 * ```
 *
 * @see The guide, "Composition".
 */
export class ChildById<State, in out Id, P, Input = unknown> {
  /** The declaration, as the library reads it. */
  protected readonly "~@fgaudo/effect-tea/Child/declaration": ChildByIdDeclaration<State, Id, P, Input>
  private constructor(declared: ChildByIdDeclaration<State, Id, P, Input>) {
    this[declaration] = declared
  }
}

type ChildByIdDeclaration<State, Id, P, Input> = {
  readonly _tag: "ChildById"
  readonly program: P
  // The ids, or, where `flagged`, each id with its flags.
  readonly listed: (state: State, input: Input) => Iterable<unknown>
  readonly flagged: boolean
  readonly listening?: (state: State, input: Input) => Iterable<Id>
  readonly input?: (state: State, input: Input) => InputOf<P>
}

// How `child`, `childWhen` and `childById` make one: the constructor is the class's own.
const declare = (made: typeof Child | typeof ChildById, declared: unknown): unknown =>
  new (made as unknown as new(declared: unknown) => object)(declared)

// Any program, which `child`, `childWhen` and `childById` checked, and only they make a child. `never` ids apart:
// `any`, invariant, fits every id but `never`.
type Children<State, Input> = Readonly<
  Record<
    string,
    Child<State, any, any, Input> | ChildById<State, any, any, Input> | ChildById<State, never, any, Input>
  >
>

// What an option of a declaration may read of the parent's own parent: `unknown` where the parent reads nothing, so that
// an option that asks for a value there does not compile. `never` would let it ask for any.
type InputFor<T> = [Field<T, "input">] extends [never] ? unknown : Field<T, "input">

type ProgramOf<C> = C extends Child<any, infer P, any, never> | ChildById<any, infer _, infer P, never> ? P : never

// Told by its id, which the type declares whether or not the child has a `listening` that lists it.
type ChildByIdOf<Id, P> = ChildById<any, Id, P, never>

/**
 * Where a child's messages and commands, and the keys of its subscriptions, carry its id: only for children by id.
 */
type At<C> = C extends ChildByIdOf<infer Id, any> ? Readonly<{ id: Id }> : unknown

/** Whether a child alone is there in every state of its parent. */
type IsAlways<C> = C extends Child<any, any, "always", never> ? true : false

/**
 * What a step of a parent may tell its children `C`: an external message of one, by its name, with its id for children
 * by id. It is the `Tell` of the parent's `Step`, for a function written apart from `make` that returns one.
 *
 * `C` is the type of the children that `withChildren` takes, declared apart from it. It is `never` for children that
 * have no external messages.
 *
 * @example
 * ```ts
 * export const stopwatches = { Stopwatch: childById(Stopwatch.stopwatch, { ids: (state: Own) => state.ids }) }
 *
 * const halt = (state: Own, ids: ReadonlyArray<number>): Step<Own, never, never, TellOf<typeof stopwatches>> => ({
 *   state,
 *   tell: ids.map((id) => ({ _tag: 'Stopwatch', id, message: { _tag: 'Halted' } })),
 * })
 * ```
 *
 * @see The guide, "Structuring a program".
 */
// A conditional, which TypeScript resolves where `C` is known, and prints as what it resolves to. An alias of another
// kind prints by its name, with `C` spelled out, each child with its whole program, in every error and hover that names
// it. The smoke test's `misprint.ts` bounds it.
export type TellOf<C> = C extends unknown ? {
    [K in keyof C & string]: [ExternalOf<ProgramOf<C[K]>>] extends [never] ? never
      : Readonly<{ _tag: K; message: ExternalOf<ProgramOf<C[K]>> }> & At<C[K]>
  }[keyof C & string]
  : never

// The services of a parent's own `runCommand` and `subscriptions`, read from all that each returns, `Ran` and `Heard`:
// one parameter for the services, inferred from the branches of a `runCommand` or from the subscriptions of a map,
// would be one of the candidates and not their union.
type RanServices<Ran> = Ran extends Execution<any, infer R> ? R : never
type HeardServices<Heard> = Heard extends Subscription<any, infer R> ? R : never

/**
 * The children's view models, by name: `children` in `makeViewModel`.
 *
 * - A child that is always there gives its view model, `children.Clock()`.
 * - A child alone that may not be there gives an `Option` of its view model, `children.About()`.
 * - A child by id gives its view model, `children.Row(id)`. Asking for an id that the parent's state does not list is a
 *   defect, a `CompositionDefect`.
 * - A child that declares an `output` gives it beside its view model, read in the same way: `children.Row.output(id)`.
 * - Each child gives the number of its instance, read in the same way: `children.Row.instance(id)`. A view may give
 *   it to `forwardTo`, so that its messages name the instance, and to its renderer, as the key of what it draws.
 *
 * A child's view model is the very same object while the child keeps the very same state and reads an equal value.
 * Where two parents started from one first state, as two rows without flags, and give the child other values, each may
 * have it made anew. A child started again is another instance, with a view model and a number of its own.
 *
 * @example
 * ```ts
 * makeViewModel: (state, children) => ({ clock: children.Clock() }),
 * ```
 *
 * @see The guide, "Composition".
 */
type ViewModels<C> = {
  readonly [K in keyof C & string]:
    & (C[K] extends ChildByIdOf<infer Id, infer P> ? (id: Id) => ViewModelOf<P>
      : IsAlways<C[K]> extends true ? () => ViewModelOf<ProgramOf<C[K]>>
      : () => Opt.Option<ViewModelOf<ProgramOf<C[K]>>>)
    & Readonly<{ instance: ReadInstance<C[K]> }>
    & ([OutputOf<ProgramOf<C[K]>>] extends [never] ? unknown : Readonly<{ output: ReadOutput<C[K]> }>)
}

/** How a parent reads the number of a child's instance: as its view model, a value or an `Option`, by id. */
type ReadInstance<C> = C extends ChildByIdOf<infer Id, any> ? (id: Id) => number
  : IsAlways<C> extends true ? () => number
  : () => Opt.Option<number>

/** How a parent reads a child's output: as its view model, a value or an `Option`, by id for children by id. */
type ReadOutput<C> = C extends ChildByIdOf<infer Id, infer P> ? (id: Id) => OutputOf<P>
  : IsAlways<C> extends true ? () => OutputOf<ProgramOf<C>>
  : () => Opt.Option<OutputOf<ProgramOf<C>>>

/**
 * The outputs of the children `C` that declare one, by name: the `children` that a parent's `update`, `external`,
 * `onEvent`, `output` and `subscriptions` take, for a function written apart from `make`.
 *
 * `C` is the type of the children that `withChildren` takes, declared apart from it. It holds no view model, and no
 * child without `output`. What `makeViewModel` is given has the outputs too, so a function of `OutputsOf` serves it as
 * well.
 *
 * @example
 * ```ts
 * export const stopwatches = { Stopwatch: childById(Stopwatch.stopwatch, { ids: (state: Own) => state.ids }) }
 *
 * const running = (state: Own, children: OutputsOf<typeof stopwatches>) =>
 *   state.ids.filter((id) => children.Stopwatch.output(id).running)
 * ```
 *
 * @see The guide, "Structuring a program".
 */
// A conditional, as `TellOf` is, and for the same reason.
export type OutputsOf<C> = C extends unknown ? {
    readonly [K in keyof C & string as [OutputOf<ProgramOf<C[K]>>] extends [never] ? never : K]: Readonly<{
      output: ReadOutput<C[K]>
    }>
  }
  : never

type OnEvents<State, C, Command, Event, Input> = {
  readonly [K in keyof C & string as [EventOf<ProgramOf<C[K]>>] extends [never] ? never : K]: C[K] extends
    ChildByIdOf<infer Id, infer P> ? (
      id: Id,
      event: EventOf<P>,
      children: OutputsOf<C>,
      ...input: InputArgs<Input>
    ) => (state: State) => Step<State, Command, Event, TellOf<C>>
    : (
      event: EventOf<ProgramOf<C[K]>>,
      children: OutputsOf<C>,
      ...input: InputArgs<Input>
    ) => (state: State) => Step<State, Command, Event, TellOf<C>>
}

/** `onEvent` is required exactly when a child emits events, so that none goes unhandled, and absent when none does. */
type OnEventOf<State, C, Command, Event, Input> = [keyof OnEvents<State, C, Command, Event, Input>] extends [never]
  ? unknown
  : Readonly<{
    /**
     * What the parent does with each child's events, by child: one handler for each child that has events.
     *
     * It is there exactly when a child has events: required then, and refused by the compiler otherwise. A handler
     * takes the event, and returns the parent's step as a function of its own state. For children by id, it takes the
     * id first. After the event, it takes the children's outputs, as the child's step and the handlers of its earlier
     * events left them. A handler is pure, as `update` is: it runs in the parent's `update`.
     *
     * Its step has no `reject`, which would take back the child's step: a handler that does not apply answers
     * `{ state }`, and adds nothing to the child's step. Where that step kept the child's state too, the parent's
     * state is the very same.
     *
     * @see The guide, "Events and external messages".
     * @see The guide, "Guarantees".
     */
    onEvent: OnEvents<State, C, Command, Event, Input>
  }>

// Each piece below is required exactly when its type is named, and absent when it is not, so that the compiler refuses
// it as a property that does not exist: the rule is written once, for a program without children and for a parent,
// which give it the function it is. A parent's functions take its children's outputs, and a program without children's
// do not. The value that a program reads comes last in both.

/** `update` is required exactly when the program names messages of its own, and absent when it names none. */
type UpdateOf<Own, Piece> = [Own] extends [never] ? unknown
  : Readonly<{
    /**
     * What the program's own messages do: the step, as a function of its own state, or `reject`.
     *
     * It is required exactly when the program names messages of its own, in `program`. A parent's step tells its
     * children what to do in `tell`. After the message, a parent takes its children's outputs, as they were before the
     * step.
     *
     * @see The guide, "Anatomy of a program".
     */
    update: Piece
  }>

/**
 * `external` is required exactly when the program names external messages, and absent when it names none: what its
 * parent sends it is answered in every state.
 */
type ExternalHandlerOf<External, Piece> = [External] extends [never] ? unknown
  : Readonly<{
    /**
     * What each external message does: the step, as a function of the state.
     *
     * It is required exactly when the program names external messages, in `program`. It returns a step, never
     * `reject`: the program answers in every state, with its state or with an event. A parent passes an external
     * message on to a child in the `tell` of its step. After the message, it takes its children's outputs, as they were
     * before the step.
     *
     * @see The guide, "Events and external messages".
     */
    external: Piece
  }>

/** `output` is required exactly when the program names an output, and absent when it names none. */
type OutputHandlerOf<Output, Piece> = [Output] extends [never] ? unknown
  : Readonly<{
    /**
     * What the program's parent reads of it: a value of its state, as whether a stopwatch runs.
     *
     * It is required exactly when the program names an `output`, in `program`. A parent reads it as
     * `children.Row.output(id)`, in its `update`, `external`, `onEvent`, `makeViewModel`, `output` and `subscriptions`.
     * An event says that something happened, and an output says what holds in a state. A parent's own `output` takes
     * its children's outputs after its state.
     *
     * @see The guide, "Anatomy of a program".
     * @see The guide, "Events and external messages".
     */
    output: Piece
  }>

/**
 * `runCommand` is required exactly when the program has commands of its own, so that none goes uninterpreted, and
 * absent when it has none.
 */
type RunCommandOf<OwnCommand, Message, Ran> = [OwnCommand] extends [never] ? unknown
  : Readonly<{
    /**
     * Runs one of the program's own commands.
     *
     * - It is required exactly when the program has commands of its own.
     * - It answers with a message of the program's own. To tell a child something, a step of the parent's `update`,
     *   `external` or `onEvent` lists it in `tell`.
     *
     * @see The guide, "Composition".
     */
    runCommand: (command: OwnCommand) => Ran & Execution<Message, any>
  }>

/** The names among `Names` that a message or command of type `M` carries as its tag, by which `make` routes it. */
type TagsTaken<M, Names> = M extends unknown ? "_tag" extends keyof M ? Extract<M[keyof M & "_tag"], Names> : never
  : never

/** An own message or command whose tag is the name of a child would be routed to it: it does not compile. */
type NoClash<Own, OwnCommand, C> =
  & ([TagsTaken<Own, keyof C & string>] extends [never] ? unknown
    : { readonly "an own message takes the name of a child": TagsTaken<Own, keyof C & string> })
  & ([TagsTaken<OwnCommand, keyof C & string>] extends [never] ? unknown
    : { readonly "an own command takes the name of a child": TagsTaken<OwnCommand, keyof C & string> })

/** An own key whose tag is the name of a child would be listened to as the child's: it does not compile. */
type NoKeyClash<OwnKey, C> = [TagsTaken<OwnKey, keyof C & string>] extends [never] ? unknown
  : { readonly "an own key takes the name of a child": TagsTaken<OwnKey, keyof C & string> }

/** `subscriptions` and `listen` are required exactly when the program names keys of its own, and absent otherwise. */
type ListenOf<OwnKey, Piece, Message, Heard> = [OwnKey] extends [never] ? unknown
  : Readonly<{
    /**
     * The keys of the program's own subscriptions in a state, as data, from its own state. After the state, a parent
     * takes its children's outputs, as they are in that state.
     */
    subscriptions: Piece
    /**
     * Makes the subscription of one of the program's own keys, from the key alone. It sends messages of the program's
     * own, as a command answers with one: to tell a child something, a step lists it in `tell`.
     */
    listen: (key: OwnKey) => Heard & Subscription<Message, any>
  }>

/** The pieces of a program without children: those of `Program`, of its own types alone. */
// The shapes of `update` and of `subscriptions` are written out, never as `Update` and `Subscriptions`: the reason is at
// `Update`.
type ProgramConfig<State, Message, Command, Event, ViewModel, Ran, Heard, Key, External, Flags, Output, Input> =
  & ListenOf<Key, (state: State, ...input: InputArgs<Input>) => ReadonlyArray<Key>, Message, Heard>
  & RunCommandOf<Command, Message, Ran>
  & UpdateOf<
    Message,
    (message: Message, ...input: InputArgs<Input>) => (state: State) => Transition<State, Command, Event>
  >
  & ExternalHandlerOf<
    External,
    (message: External, ...input: InputArgs<Input>) => (state: State) => Step<State, Command, Event>
  >
  & OutputHandlerOf<Output, (state: State, ...input: InputArgs<Input>) => Output>
  & Readonly<{
    /**
     * The first state and commands: a step, or, for a program with flags, the function that makes one from them. The
     * program's flags are declared with its other types, in `program`.
     *
     * @see The guide, "Anatomy of a program".
     */
    init: Init<State, Command, Flags>
    /** What the program draws, from its state. */
    makeViewModel: (state: State, ...input: InputArgs<Input>) => ViewModel
  }>

/** The pieces of a parent: its own, which read its children's outputs, and `onEvent`, for its children's events. */
type ParentConfig<State, C, Own, OwnCommand, Event, ViewModel, Ran, Heard, OwnKey, External, Flags, Output, Input> =
  & OnEventOf<State, C, OwnCommand, Event, Input>
  & ListenOf<
    OwnKey,
    (state: State, children: OutputsOf<C>, ...input: InputArgs<Input>) => ReadonlyArray<OwnKey>,
    Own,
    Heard
  >
  & NoKeyClash<OwnKey, C>
  // A command's answer is an own message, as a subscription's is: a parent tells a child only in a step's `tell`.
  & RunCommandOf<OwnCommand, Own, Ran>
  & UpdateOf<
    Own,
    (
      message: Own,
      children: OutputsOf<C>,
      ...input: InputArgs<Input>
    ) => (state: State) => Transition<State, OwnCommand, Event, TellOf<C>>
  >
  & ExternalHandlerOf<
    External,
    (
      message: External,
      children: OutputsOf<C>,
      ...input: InputArgs<Input>
    ) => (state: State) => Step<State, OwnCommand, Event, TellOf<C>>
  >
  & OutputHandlerOf<Output, (state: State, children: OutputsOf<C>, ...input: InputArgs<Input>) => Output>
  & NoClash<Own, OwnCommand, C>
  & Readonly<{
    /**
     * The first state and commands: a step, or, for a program with flags, the function that makes one from them.
     *
     * A parent's first step is of its own state. The library starts the children that this state lists, each with
     * its first commands. The step raises no events and lists no `tell`: a child is given what it starts from by its
     * flags, and reads the rest by its `input`. The program's own flags are declared with its other types, in
     * `program`.
     *
     * A parent with neither flags nor an `input` starts its children as `make` makes it. So what a child's `init`, or a
     * function of its declaration, throws there, `make` throws. An id listed twice is one such case.
     *
     * The `init` of a parent that names an `input` is a function, `() => ({ state: … })` where it has no flags: its
     * children start as it does, under the value that it reads then. `init` is not given that value.
     *
     * @see The guide, "Composition".
     */
    // A parent that reads a value starts its children under it, so it waits for one: as nothing at run time says that it
    // reads, its `init` is a function, of no flags where it has none.
    init: [Input] extends [never] ? Init<State, OwnCommand, Flags>
      : [Flags] extends [never] ? () => Step<State, OwnCommand>
      : Init<State, OwnCommand, Flags>
    /** What the program draws, from its own state and its children's view models. */
    makeViewModel: (state: State, children: ViewModels<C>, ...input: InputArgs<Input>) => ViewModel
  }>

// The own enumerable string keys of a record alone, in the order of `Object.keys`, as the spread and `Object.hasOwn`
// of `make` read them: `Record.map` and `Record.keys` do not say which keys they visit.
const mapOwn = <A, B>(record: Readonly<Record<string, A>>, f: (value: A, name: string) => B): Record<string, B> =>
  Object.fromEntries(Object.entries(record).map(([name, value]) => [name, f(value, name)]))

// Whether two listings of children by id list the same children, read without `Equal`: the very same object, or two
// arrays that hold the very same ids in one order, whatever their flags, which start a child and keep none. A list made
// anew at each call, as `state.rows.map(…)`, is then read, and no map of the children is built. Ids made anew are left
// to the reconciliation, which compares them with those it keeps: on V8, `Equal` of two structs made anew costs more
// than the map (`docs/rejected/composition.md`, "The last listing of children by id kept in the state"). Arrays alone
// are read: another iterable may be one that is read once, and the reconciliation reads it.
const sameListing = (now: Iterable<unknown>, was: Iterable<unknown>, flagged: boolean): boolean => {
  if (Object.is(now, was)) return true
  if (!Array.isArray(now) || !Array.isArray(was) || now.length !== was.length) return false
  for (let i = 0; i < now.length; i++) {
    const one: unknown = flagged ? (now[i] as readonly [unknown, unknown])[0] : now[i]
    const other: unknown = flagged ? (was[i] as readonly [unknown, unknown])[0] : was[i]
    if (!Object.is(one, other)) return false
  }
  return true
}

/** Who receives what a child at `id` sends: `undefined` for a child that is alone. */
type Place = Readonly<{ name: string; id: unknown }>

type Entry = Instance<unknown>
type Slot = Opt.Option<Entry> | HashMap.HashMap<unknown, Entry>
type Slots = Readonly<Record<string, Slot>>

/** A key of a child's subscription as its parent lists it, with its `id` for a child by id. */
type WrappedKey = Readonly<{ _tag: string; id?: unknown; instance: number; key: unknown }>

// What one call of `update`, `external`, `init` or `stateOf` gathers: the parts of the state as they are replaced, and
// the commands and the events of every step taken in it. It never leaves the call.
type Gathered = {
  // The own state, and what the program reads of its own parent, one value for the whole call.
  under: Under
  starts: number
  children: Slots
  readonly commands: Array<unknown>
  readonly events: Array<unknown>
}

type UntypedStep = Step<unknown, unknown, unknown, unknown>

type UntypedChild = Readonly<{
  _tag: "Child" | "ChildById"
  program: AnyProgram
  there?: "always" | "sometimes"
  from?: (own: unknown, input: unknown) => Opt.Option<unknown>
  key?: (own: unknown, input: unknown) => unknown
  listed?: (own: unknown, input: unknown) => Iterable<unknown>
  flagged?: boolean
  // A boolean for a child alone, the ids that listen for children by id.
  listening?: (own: unknown, input: unknown) => boolean | Iterable<unknown>
  input?: (own: unknown, input: unknown) => unknown
}>

/**
 * What a parent's declarations are functions of: its own state, and what it reads of its own parent. Beside them, what
 * each `input` gave of the two, by the name of the declaration: another own state is another `Under`, with nothing in it.
 */
type Under = Readonly<{ own: unknown; input: unknown; given: Map<string, unknown> }>
const underOf = (own: unknown, input: unknown): Under => ({ own, input, given: new Map() })

/**
 * Settles a parent whose value is another: the children that its own state lists under it are there, at every level
 * below. `None` for the value of before settles it whatever that was.
 */
export type Settle = (was: Opt.Option<unknown>, now: unknown) => (state: unknown) => Step<unknown, unknown, unknown>

type UntypedProgramConfig = Readonly<{
  init: Step<unknown, unknown> | ((flags: unknown) => Step<unknown, unknown>)
  update?: (message: unknown) => (state: unknown) => UntypedStep | Rejected
  external?: (message: unknown) => (state: unknown) => UntypedStep
  runCommand?: (command: unknown) => Execution<unknown, unknown>
  subscriptions?: (state: unknown) => ReadonlyArray<unknown>
  listen?: Listen<unknown, unknown, unknown>
  makeViewModel: (state: unknown) => unknown
  output?: (state: unknown) => unknown
}>

type UntypedConfig = Readonly<{
  init: Step<unknown, unknown> | ((flags: unknown) => Step<unknown, unknown>)
  update?: (message: unknown, children: unknown, input: unknown) => (state: unknown) => UntypedStep | Rejected
  external?: (message: unknown, children: unknown, input: unknown) => (state: unknown) => UntypedStep
  onEvent?: Readonly<Record<string, (...args: ReadonlyArray<unknown>) => (state: unknown) => UntypedStep>>
  runCommand?: (command: unknown) => Execution<unknown, unknown>
  subscriptions?: (state: unknown, children: unknown, input: unknown) => ReadonlyArray<unknown>
  listen?: Listen<unknown, unknown, unknown>
  makeViewModel: (state: unknown, children: unknown, input: unknown) => unknown
  output?: (state: unknown, children: unknown, input: unknown) => unknown
}>

/** The `init` of a parent, as `make` makes it: the value that the parent reads comes after its flags. */
type Begins = (flags: unknown, input: unknown) => Step<unknown, unknown>

/** How `stateOf`, of the testing tools, reaches what `make` keeps to itself. */
export const statesKey = "~@fgaudo/effect-tea/Kept/place"

/** How a parent settles a child that is a parent too, once what it reads is another. */
export const settleKey = "~@fgaudo/effect-tea/Kept/settle"

/** How the recorder reads the children of a parent, each by its name (`ChildSaid`). */
export const childrenKey = "~@fgaudo/effect-tea/Kept/children"

/**
 * The first step of a program under a value. A state that another `init` gives, `{ ...program, init }`, may have been
 * kept under another value, so it is settled under this one.
 */
export const startUnder = (program: AnyProgram, flags: unknown, input: unknown): Step<unknown, unknown> => {
  const { [madeKey]: made, [settleKey]: settle } = program as unknown as Readonly<
    { [madeKey]?: unknown; [settleKey]?: Settle }
  >
  // The `init` that `make` made of a parent that reads: a function, by the types, and the only one that takes the value.
  if (settle !== undefined && program.init === made) return (made as Begins)(flags, input)
  const first = startOf(program.init, flags) as Step<unknown, unknown>
  if (settle === undefined) return first
  const { commands = [], state } = settle(Opt.none(), input)(first.state)
  return { state, commands: [...(first.commands ?? []), ...commands] }
}

/** What a parent says to the recorder of its children of one name. */
export type ChildSaid = Readonly<{
  /** The child's program, which says its own children where it is a parent too. */
  program: AnyProgram
  /**
   * The children that an own state lists, each as its id, `undefined` for a child alone, and its key. In a state that the
   * program made, they are those that are there, and each key is equal to the one kept.
   */
  listed: (own: unknown, input?: unknown) => ReadonlyArray<readonly [id: unknown, key: unknown]>
  /** What the children read of the parent, of an own state and of what it reads itself. */
  given: (own: unknown, input?: unknown) => unknown
}>

/** What a parent gives `stateOf`: the whole state made from an own state and the states given for its children. */
export type Placer = (own: unknown, states: Readonly<Record<string, unknown>>, input?: unknown) => unknown

// What a child that has no flags starts from, where it is there.
const present = Opt.some(undefined)

// What a program without subscriptions of its own listens to, and a step tells where it lists nothing.
const none: ReadonlyArray<unknown> = []

// What a program without messages of its own answers.
const rejectAll = () => () => reject

// What a program without children leaves out, filled in as `Program` asks: an `update` that rejects every message,
// and `subscriptions` that list nothing. `runCommand`, `listen`, `external` and `output` are there where it has them.
const makeProgram = (config: UntypedProgramConfig): unknown => ({
  init: config.init,
  [madeKey]: config.init,
  update: config.update ?? rejectAll,
  subscriptions: config.subscriptions ?? (() => none),
  makeViewModel: config.makeViewModel,
  ...(config.runCommand === undefined ? {} : { runCommand: config.runCommand }),
  ...(config.listen === undefined ? {} : { listen: config.listen }),
  ...(config.external === undefined ? {} : { external: config.external }),
  ...(config.output === undefined ? {} : { output: config.output })
})

// What is made of a child's entry, kept for as long as the entry lives: an entry is replaced with the child's state, and
// what a program makes of a state is pure, so the very same state gives the very same value under equal values of what
// the child reads. An entry is at one place, but for those of a first state that several parents started from.
const keptByEntry = <A>(make: (place: Place, entry: Entry, input: unknown) => A) => {
  const kept = new WeakMap<Entry, Readonly<{ made: A; input: unknown }>>()
  return (place: Place, entry: Entry, input: unknown): A => {
    const found = kept.get(entry)
    if (found !== undefined && Equal.equals(found.input, input)) {
      // The value read last, so that one made anew at each call is compared once for all of the children: `Equal` keeps
      // what it found of two objects.
      if (!Object.is(found.input, input)) kept.set(entry, { made: found.made, input })
      return found.made
    }
    const again = make(place, entry, input)
    // Another value leaves what is made of most children as it was: the very same object, where it is equal, so that a
    // view draws the others no more (`docs/records/child-input.md`, 5).
    const made = found !== undefined && Equal.equals(found.made, again) ? found.made : again
    kept.set(entry, { made, input })
    return made
  }
}

// The `init` of a parent with flags. Here, since a closure of `makeParent` that read what its `init` was given would keep
// it for all of them, where it is a first step too.
const fromFlags = (
  given: (flags: unknown) => Step<unknown, unknown>,
  begin: (first: Step<unknown, unknown>, input: unknown) => Step<unknown, unknown>
): Begins =>
(flags, input) => begin(given(flags), input)

// A parent: its state is its own, and the children that the library keeps for it. Its functions live as long as a run,
// and read its `config` without the `init`, which may hold a first step that nothing else holds.
const makeParent = (
  children: Readonly<Record<string, Declared>>,
  { init: given, ...config }: UntypedConfig
): unknown => {
  const programs = mapOwn(children, (child) => child[declaration])
  const names = Object.keys(programs)
  const childOf = (name: string) => programs[name] as UntypedChild
  // `Object.hasOwn`, not `Record.has`, which does not say whether a key a record inherits (`toString`) counts.
  const isChildName = (tag: unknown): tag is string => typeof tag === "string" && Object.hasOwn(programs, tag)
  const field = (value: unknown, key: string): unknown => Predicate.hasProperty(value, key) ? value[key] : undefined
  const placeOf = (value: unknown): Place => ({ name: field(value, "_tag") as string, id: field(value, "id") })
  const isById = (name: string) => childOf(name)._tag === "ChildById"
  const at = ({ name, id }: Place) => isById(name) ? { id } : {}
  const wrapMessage = (place: Place, instance: number) => (message: unknown) => ({
    _tag: place.name,
    ...at(place),
    instance,
    message
  })
  // For each key of a child, the wrapped key that this parent last made of it. A child whose state changed lists again
  // the very same keys of its own children that did not, and each is then wrapped in the very same key, at every level
  // above. Children that start from one state share its keys, so a wrapped key is taken only at the place and the
  // instance it was made for. Held weakly: a key of a first state lives as long as the program, and would keep the id
  // of a child that has gone.
  const wrapped = new WeakMap<object, WeakRef<WrappedKey>>()
  const wrapKey = (place: Place, instance: number) => (key: unknown): WrappedKey => {
    const found = Predicate.isObject(key) ? wrapped.get(key)?.deref() : undefined
    if (
      found !== undefined && found._tag === place.name && found.instance === instance &&
      Equal.equals(found.id, place.id)
    ) return found
    const made: WrappedKey = { _tag: place.name, ...at(place), instance, key }
    if (Predicate.isObject(key)) wrapped.set(key, new WeakRef(made))
    return made
  }
  const wrapCommand = (place: Place, instance: number) => (command: unknown) => ({
    _tag: place.name,
    ...at(place),
    instance,
    command
  })
  const onEvents = config.onEvent ?? {}
  const defectAt = (place: Place, message: string, on?: unknown) =>
    compositionDefect({
      message,
      child: place.name,
      ...(isById(place.name) ? { id: place.id } : {}),
      ...(on === undefined ? {} : { on })
    })
  // What a child reads, of the parent's own state as it is: `input` is asked once for all the children of the name, since
  // it may cost as much as they are. Called only where one is there: `input` may read what the own state holds only then.
  const givenTo = (name: string, { given, input, own }: Under): unknown => {
    if (!given.has(name)) given.set(name, childOf(name).input?.(own, input))
    return given.get(name)
  }
  const open = (state: unknown, input: unknown): Gathered => {
    const whole = state as Kept<unknown, Slots>
    return {
      under: underOf(whole.own, input),
      starts: whole.starts,
      children: whole.children,
      commands: [],
      events: []
    }
  }
  // What a start gathers: no child is there yet.
  const opening = (own: unknown, commands: Array<unknown>, input: unknown): Gathered => ({
    under: underOf(own, input),
    starts: 0,
    children: empty,
    commands,
    events: []
  })
  // The very same state where nothing of it was replaced, so that it makes no new view model.
  const close = (gathered: Gathered, before: unknown): Step<unknown, unknown, unknown> => {
    const was = before as Kept<unknown, Slots>
    const { own } = gathered.under
    // A start counts one more, and replaces the children too.
    const same = Object.is(own, was.own) && gathered.children === was.children
    return {
      state: same ? before : { own, starts: gathered.starts, children: gathered.children },
      commands: gathered.commands,
      events: gathered.events
    }
  }
  const entryAt = (slots: Slots, { name, id }: Place): Opt.Option<Entry> => {
    const slot = slots[name]
    return isById(name) ? HashMap.get(slot as HashMap.HashMap<unknown, Entry>, id) : slot as Opt.Option<Entry>
  }
  const putAt = (gathered: Gathered, { name, id }: Place, entry: Entry) => {
    gathered.children = {
      ...gathered.children,
      [name]: isById(name)
        ? HashMap.set(gathered.children[name] as HashMap.HashMap<unknown, Entry>, id, entry)
        : Opt.some(entry)
    }
  }
  // A child starts with the next number, which its commands carry, and so their answers.
  const startAt = (gathered: Gathered, place: Place, from: unknown, key: unknown): Entry => {
    const { input, program } = childOf(place.name)
    const { state, commands = [] } = input === undefined
      ? startOf(program.init, from)
      : startUnder(program, from, givenTo(place.name, gathered.under))
    const instance = ++gathered.starts
    for (const command of commands) gathered.commands.push(wrapCommand(place, instance)(command))
    return { instance, key, state }
  }
  // The children that the parent's own state lists are there, each under the key it gives, and no other: one that it
  // no longer lists is dropped, one that it lists anew is started, and one alone whose key is another is another child.
  // Children by id whose `listed` gives the same listing for the own state of before are as they were (`sameListing`):
  // `listed` is pure, so it lists there, under the value of before, the children that the last reconciliation left.
  const reconcile = (gathered: Gathered, before: Opt.Option<Under>) => {
    const { input, own } = gathered.under
    for (const name of names) {
      const child = childOf(name)
      if (child._tag === "Child") {
        const wanted = (child.from as (own: unknown, input: unknown) => Opt.Option<unknown>)(own, input)
        const current = gathered.children[name] as Opt.Option<Entry>
        if (Opt.isNone(wanted)) {
          if (Opt.isSome(current)) gathered.children = { ...gathered.children, [name]: Opt.none() }
          continue
        }
        const key = child.key?.(own, input)
        if (Opt.isNone(current) || !Equal.equals(current.value.key, key)) {
          gathered.children = {
            ...gathered.children,
            [name]: Opt.some(startAt(gathered, { name, id: undefined }, wanted.value, key))
          }
        }
        continue
      }
      const listed = child.listed as (own: unknown, input: unknown) => Iterable<unknown>
      const now = listed(own, input)
      if (
        Opt.isSome(before) &&
        sameListing(now, listed(before.value.own, before.value.input), child.flagged === true)
      ) continue
      const current = gathered.children[name] as HashMap.HashMap<unknown, Entry>
      let same = true
      // Not `HashMap.mutate`: this loop throws, and no callback given to Effect may (`docs/premises.md`, "Open").
      const kept = HashMap.beginMutation(HashMap.empty<unknown, Entry>())
      for (const item of now) {
        const [id, from] = child.flagged === true ? item as readonly [unknown, unknown] : [item, undefined]
        if (HashMap.has(kept, id)) throw defectAt({ name, id }, `The children "${name}" list the same id twice`)
        const found = HashMap.get(current, id)
        if (Opt.isSome(found)) {
          HashMap.set(kept, id, found.value)
        } else {
          same = false
          HashMap.set(kept, id, startAt(gathered, { name, id }, from, undefined))
        }
      }
      const next = HashMap.endMutation(kept)
      if (!same || HashMap.size(next) !== HashMap.size(current)) {
        gathered.children = { ...gathered.children, [name]: next }
      }
    }
  }
  // The children of a name that are there, in the order the own state lists them.
  const listedOf = (gathered: Gathered, name: string): ReadonlyArray<readonly [Place, Entry]> => {
    const child = childOf(name)
    const { input, own } = gathered.under
    const ids: ReadonlyArray<unknown> = child._tag === "Child"
      ? [undefined]
      : Array.from(
        (child.listed as (own: unknown, input: unknown) => Iterable<unknown>)(own, input),
        (item) => child.flagged === true ? (item as readonly [unknown, unknown])[0] : item
      )
    return ids.flatMap((id) => {
      const place = { name, id }
      const entry = entryAt(gathered.children, place)
      return Opt.isSome(entry) ? [[place, entry.value] as const] : []
    })
  }
  // Whether a child of a name that is there was started before the count of starts passed `starts`.
  const wasThere = (slot: Slot, starts: number): boolean =>
    HashMap.isHashMap(slot)
      ? HashMap.some(slot, ({ instance }) => instance <= starts)
      : Opt.isSome(slot) && slot.value.instance <= starts
  // The children that are parents too, and read a value: another one may list other children of theirs.
  const settling = Arr.filter(
    names,
    (name) => childOf(name).input !== undefined && Object.hasOwn(childOf(name).program, settleKey)
  )
  // Settles, at every level below, the children that read another value than the one that the state of `before` gives.
  // A child settled takes no message, so it raises no event: only the commands of the children that it starts come of it.
  const settleBelow = (gathered: Gathered, before: Opt.Option<Under>, starts: number) => {
    for (const name of settling) {
      // `input` is asked only of an own state where a child of the name is there, as `key` and `listening` are.
      if (!wasThere(gathered.children[name] as Slot, starts)) continue
      const now = givenTo(name, gathered.under)
      const was = Opt.isSome(before) ? Opt.some(givenTo(name, before.value)) : Opt.none()
      if (Opt.isSome(was) && Equal.equals(was.value, now)) continue
      const settleChild = (childOf(name).program as unknown as Readonly<{ [settleKey]: Settle }>)[settleKey]
      for (const [place, entry] of listedOf(gathered, name)) {
        // One started since, numbered after `starts`, began under the value of now: its own state may give no child under
        // the one before, which it never had.
        if (entry.instance > starts) continue
        childStep(gathered, place, entry, settleChild(was, now)(entry.state))
      }
    }
  }
  const settle: Settle = (was, now) => (state) => {
    const gathered = open(state, now)
    const { starts, under } = gathered
    const before = Opt.isSome(was) ? Opt.some(underOf(under.own, was.value)) : Opt.none()
    reconcile(gathered, before)
    settleBelow(gathered, before, starts)
    return close(gathered, state)
  }
  const onEventAt = (place: Place, event: unknown, gathered: Gathered): (state: unknown) => UntypedStep => {
    const handle = onEvents[place.name]
    if (handle === undefined) {
      const on = describeByTag(event)
      throw defectAt(place, `The child "${place.name}" emitted the event ${String(on)}, which nothing handles`, on)
    }
    const { children, under } = gathered
    const outputs = outputsOf(children, under)
    return isById(place.name)
      ? handle(place.id, event, outputs, under.input)
      : handle(event, outputs, under.input)
  }
  // A child's step: its state replaces the one kept, its commands are lifted, and each of its events is a step of the
  // parent's own, taken to its end before the next, whose handler reads the outputs of the children as they are then.
  // An unchanged child leaves its instance the very same object.
  const childStep = (gathered: Gathered, place: Place, entry: Entry, result: Step<unknown, unknown, unknown>) => {
    if (!Object.is(result.state, entry.state)) {
      putAt(gathered, place, { instance: entry.instance, key: entry.key, state: result.state })
    }
    for (const command of result.commands ?? []) gathered.commands.push(wrapCommand(place, entry.instance)(command))
    for (const event of result.events ?? []) {
      const handled = onEventAt(place, event, gathered)(gathered.under.own)
      ownStep(gathered, handled)
    }
  }
  // A step of the parent's own code: its state, then the children that state lists, then those of the children that
  // read another value, then what the step tells them, in order, each to its end. What the step tells is bound to the
  // children that are there once the step is reconciled: a child that is not there then is the step's own mistake, a
  // defect, and one that an earlier item of the same `tell` dropped or started again is told nothing.
  const ownStep = (gathered: Gathered, step: UntypedStep) => {
    const before = gathered.under
    const changed = !Object.is(step.state, before.own)
    if (changed) gathered.under = underOf(step.state, before.input)
    for (const command of step.commands ?? []) gathered.commands.push(command)
    for (const event of step.events ?? []) gathered.events.push(event)
    if (changed) {
      const { starts } = gathered
      reconcile(gathered, Opt.some(before))
      settleBelow(gathered, Opt.some(before), starts)
    }
    const tells = step.tell ?? none
    const bound = tells.map((tell) => {
      const place = placeOf(tell)
      const message = field(tell, "message")
      // Unreachable through the types: a step tells only the children that the parent declares.
      if (!isChildName(place.name)) throw new Error(`make: a step tells "${String(place.name)}", which is no child`)
      const entry = entryAt(gathered.children, place)
      if (Opt.isNone(entry)) {
        const on = describeByTag(message)
        throw defectAt(place, `The external message ${String(on)} to "${place.name}", which is not in this state`, on)
      }
      return [place, entry.value.instance, message] as const
    })
    for (const [place, instance, message] of bound) {
      const entry = entryAt(gathered.children, place)
      if (Opt.isNone(entry) || entry.value.instance !== instance) continue
      tellAt(gathered, place, entry.value, message)
    }
  }
  // Unreachable through the types: a child is told only what its `external` takes, `never` for one without.
  const tellAt = (gathered: Gathered, place: Place, entry: Entry, message: unknown) => {
    const answer = (childOf(place.name).program as Readonly<{
      external?: (message: unknown, input: unknown) => (state: unknown) => Step<unknown, unknown, unknown>
    }>).external
    if (answer === undefined) {
      const on = describeByTag(message)
      throw defectAt(place, `The external message ${String(on)} to "${place.name}", which has no external`, on)
    }
    childStep(gathered, place, entry, answer(message, givenTo(place.name, gathered.under))(entry.state))
  }
  const update = (message: unknown, input: unknown) => (state: unknown) => {
    const place = placeOf(message)
    if (isChildName(place.name)) {
      const gathered = open(state, input)
      const entry = entryAt(gathered.children, place)
      if (Opt.isNone(entry)) return reject
      // An answer names the instance that asked: one for another instance at the same place does not apply.
      const instance = field(message, "instance")
      if (instance !== undefined && instance !== entry.value.instance) return reject
      const result = childOf(place.name).program.update(field(message, "message"), givenTo(place.name, gathered.under))(
        entry.value.state
      ) as Step<unknown, unknown, unknown> | Rejected
      if (result === reject) return reject
      childStep(gathered, place, entry.value, result)
      return close(gathered, state)
    }
    if (config.update === undefined) return reject
    const gathered = open(state, input)
    const result = config.update(message, outputsOf(gathered.children, gathered.under), input)(gathered.under.own)
    if (result === reject) return reject
    ownStep(gathered, result)
    return close(gathered, state)
  }
  const empty: Slots = mapOwn(
    programs,
    (child): Slot => child._tag === "ChildById" ? HashMap.empty<unknown, Entry>() : Opt.none()
  )
  const begin = (step: Step<unknown, unknown>, input: unknown): Step<unknown, unknown> => {
    const gathered = opening(step.state, [...(step.commands ?? [])], input)
    reconcile(gathered, Opt.none())
    return {
      state: { own: step.state, starts: gathered.starts, children: gathered.children },
      commands: gathered.commands
    }
  }
  // A child's keys, lifted under its instance. Only keys: a child's subscription is lifted where it starts.
  const liftedAt = keptByEntry((place, entry, input): ReadonlyArray<WrappedKey> =>
    Arr.map(
      childOf(place.name).program.subscriptions(entry.state, input) as ReadonlyArray<unknown>,
      wrapKey(place, entry.instance)
    )
  )
  const viewModelOf = keptByEntry((place, entry, input) =>
    childOf(place.name).program.makeViewModel(entry.state, input)
  )
  const outputOf = keptByEntry((place, entry, input) =>
    (childOf(place.name).program as unknown as Readonly<{ output: (state: unknown, input: unknown) => unknown }>)
      .output(entry.state, input)
  )
  const there = (place: Place, entry: Opt.Option<Entry>, what: "view model" | "output" | "instance"): Entry =>
    Opt.getOrThrowWith(entry, () => defectAt(place, `The ${what} of "${place.name}", which is not in this state`))
  // A child's view model or output, or the number of its instance, read from the children of `slots`: a value for a
  // child that is always there, and for a listed id, an `Option` for a child alone that may not be there.
  const readAt = (
    slots: Slots,
    under: Under,
    name: string,
    what: "view model" | "output" | "instance",
    make: (place: Place, entry: Entry, input: unknown) => unknown
  ) => {
    const read = (place: Place, entry: Entry) => make(place, entry, givenTo(name, under))
    return childOf(name)._tag === "ChildById"
      ? (id: unknown) => read({ name, id }, there({ name, id }, entryAt(slots, { name, id }), what))
      : childOf(name).there === "always"
      ? () =>
        read({ name, id: undefined }, there({ name, id: undefined }, entryAt(slots, { name, id: undefined }), what))
      : () => {
        const entry = entryAt(slots, { name, id: undefined })
        return Opt.isSome(entry) ? Opt.some(read({ name, id: undefined }, entry.value)) : Opt.none()
      }
  }
  const instanceOf = (_: Place, entry: Entry) => entry.instance
  const readable = Arr.filter(
    names,
    (name) => typeof (childOf(name).program as Readonly<{ output?: unknown }>).output === "function"
  )
  // The outputs of the children of `slots`, which are replaced and never changed: a read is of the children as they
  // were when the parent's function was called, whenever it reads.
  const outputsOf = (slots: Slots, under: Under): unknown =>
    Object.fromEntries(Arr.map(readable, (name) => [name, { output: readAt(slots, under, name, "output", outputOf) }]))
  const viewModelsFor = (state: unknown, input: unknown): unknown => {
    const { children: slots, own } = state as Kept<unknown, Slots>
    const under = underOf(own, input)
    return mapOwn(programs, (_, name) =>
      Object.assign(readAt(slots, under, name, "view model", viewModelOf), {
        instance: readAt(slots, under, name, "instance", instanceOf),
        ...(Arr.contains(readable, name) ? { output: readAt(slots, under, name, "output", outputOf) } : {})
      }))
  }
  const ownOf = (state: unknown) => (state as Kept<unknown, unknown>).own
  const ownExternal = config.external
  const ownOutput = config.output
  // The state that a start makes, where each state given stands in place of its child's first state.
  const placer: Placer = (own, states, input) => {
    const gathered = opening(own, [], input)
    reconcile(gathered, Opt.none())
    for (const name of Object.keys(states)) {
      if (!Object.hasOwn(programs, name)) throw new Error(`stateOf: "${name}" is no child`)
      const given = states[name]
      const places: ReadonlyArray<readonly [Place, unknown]> = isById(name)
        ? Array.from(
          given as Iterable<readonly [unknown, unknown]>,
          ([id, childState]) => [{ name, id }, childState] as const
        )
        : [[{ name, id: undefined }, given]]
      for (const [place, childState] of places) {
        const entry = Opt.getOrThrowWith(
          entryAt(gathered.children, place),
          () => new Error(`stateOf: a state for "${name}", which the parent's state does not list`)
        )
        putAt(gathered, place, { ...entry, state: childState })
      }
    }
    // A state given for a child that is a parent too may be of another value than the one that this state gives it.
    settleBelow(gathered, Opt.none(), gathered.starts)
    return { own, starts: gathered.starts, children: gathered.children }
  }
  const init = typeof given === "function" ? fromFlags(given, begin) : begin(given, undefined)
  return {
    init,
    [madeKey]: init,
    update,
    runCommand: (command: unknown): Execution<unknown, unknown> => {
      const place = placeOf(command)
      if (isChildName(place.name)) {
        const childCommand = field(command, "command")
        // Unreachable for a child made by `make`, which asks for a `runCommand` whenever the program has commands.
        // `child`, `childWhen` and `childById` check no other. Read as it is, not through `runCommandOf`, whose
        // stand-in, `absurd`, would die of an error of its own: a child that has none is a `CompositionDefect` that
        // names it.
        const run = (childOf(place.name).program as Readonly<{ runCommand?: RunCommand<unknown, unknown, unknown> }>)
          .runCommand
        if (run === undefined) {
          const on = describeByTag(childCommand)
          throw defectAt(place, `The command ${String(on)} of "${place.name}", which has no runCommand`, on)
        }
        return Effect.map(run(childCommand), Opt.map(wrapMessage(place, field(command, "instance") as number)))
      }
      // Unreachable through the types: `runCommand` is required whenever the program has commands of its own.
      if (config.runCommand === undefined) throw new Error("make: a command of its own, and no runCommand")
      return config.runCommand(command)
    },
    // A child's keys are under its name, its id and its instance, so two children never clash, and the types refuse an
    // own key that could take a child's name, as they refuse such a command.
    subscriptions: (state: unknown, input: unknown) => {
      const whole = state as Kept<unknown, Slots>
      const under = underOf(whole.own, input)
      const own = config.subscriptions?.(whole.own, outputsOf(whole.children, under), input) ?? none
      // The own keys first, then each child's, in the order the children are declared: a thousand children list a
      // thousand keys on every change of state, each made once for each state of its child.
      const keys: Array<unknown> = [...own]
      for (const name of names) {
        const listen = (place: Place, entry: Entry) => {
          for (const key of liftedAt(place, entry, givenTo(name, under))) keys.push(key)
        }
        const slot = whole.children[name] as Slot
        const { listening } = childOf(name)
        if (!isById(name)) {
          if (
            Opt.isSome(slot as Opt.Option<Entry>) && (listening === undefined || listening(whole.own, input) === true)
          ) {
            listen({ name, id: undefined }, (slot as Opt.Some<Entry>).value)
          }
        } else if (listening === undefined) {
          for (const [id, entry] of slot as HashMap.HashMap<unknown, Entry>) listen({ name, id }, entry)
        } else {
          // One lookup for each id listed: a child that is not listed is not visited. An id listed twice lists its keys
          // twice, which the run counts once.
          for (const id of listening(whole.own, input) as Iterable<unknown>) {
            const entry = HashMap.get(slot as HashMap.HashMap<unknown, Entry>, id)
            if (Opt.isSome(entry)) listen({ name, id }, entry.value)
          }
        }
      }
      return keys
    },
    // A child's subscription is made from its own key, and lifted here, where it starts: once for each start, never
    // for each state.
    listen: (key: unknown): Subscription<unknown, unknown> => {
      const place = placeOf(key)
      if (isChildName(place.name)) {
        const childKey = field(key, "key")
        // Unreachable through the types: `child`, `childWhen` and `childById` ask for a `listen` whenever the child
        // lists keys.
        const listen = (childOf(place.name).program as Readonly<{ listen?: Listen<unknown, unknown, unknown> }>).listen
        if (listen === undefined) {
          throw defectAt(place, `A key of "${place.name}", which has no listen`)
        }
        const wrap = wrapMessage(place, field(key, "instance") as number)
        return listen(childKey).pipe(Channel.map(wrap), Channel.mapDone(wrap))
      }
      // Unreachable through the types: `listen` is required whenever the program has keys of its own.
      if (config.listen === undefined) throw new Error("make: a key of its own, and no listen")
      return config.listen(key)
    },
    makeViewModel: (state: unknown, input: unknown) =>
      config.makeViewModel(ownOf(state), viewModelsFor(state, input), input),
    // Only where the program has external messages, as `Program` writes it.
    ...(ownExternal === undefined ? {} : {
      external: (message: unknown, input: unknown) => (state: unknown) => {
        const gathered = open(state, input)
        ownStep(gathered, ownExternal(message, outputsOf(gathered.children, gathered.under), input)(gathered.under.own))
        return close(gathered, state)
      }
    }),
    // Only where the program names an output, as `Program` writes it.
    ...(ownOutput === undefined ? {} : {
      output: (state: unknown, input: unknown) => {
        const { children: slots, own } = state as Kept<unknown, Slots>
        return ownOutput(own, outputsOf(slots, underOf(own, input)), input)
      }
    }),
    [statesKey]: placer,
    [settleKey]: settle,
    [childrenKey]: mapOwn(programs, (child): ChildSaid => ({
      program: child.program,
      given: (own, input) => child.input?.(own, input),
      listed: (own, input) => {
        if (child._tag === "ChildById") {
          return Array.from(
            (child.listed as (own: unknown, input: unknown) => Iterable<unknown>)(own, input),
            (item) => [child.flagged === true ? (item as readonly [unknown, unknown])[0] : item, undefined] as const
          )
        }
        const from = (child.from as (own: unknown, input: unknown) => Opt.Option<unknown>)(own, input)
        return Opt.isSome(from) ? [[undefined, child.key?.(own, input)]] : []
      }
    }))
  }
}

/**
 * What a program declares of itself, by name, for `program`: its state, and its own messages, commands, events,
 * external messages, flags, output, input and keys. Its view model may be named too: a view model named is checked, and
 * one not named is inferred.
 *
 * - Each is the program's own: what its children bring is added to it.
 * - The services are never named: they are inferred from `runCommand`, `listen` and the children.
 *
 * @see The guide, "Anatomy of a program".
 * @see The guide, "Composition".
 */
type DeclaredTypes = Readonly<{
  /** Its own state. */
  state: unknown
  /** What its view draws. Inferred from `makeViewModel` when it is not named. */
  viewModel?: unknown
  /** Its own messages, those its `update` takes, if it has any: a program that names none has no `update`. */
  message?: unknown
  /** Its own commands, if it has any: what its `runCommand` runs. */
  command?: unknown
  /** The events it raises, if it raises any. */
  event?: unknown
  /** The messages a parent of its own may send it, if any: what its `external` takes. */
  external?: unknown
  /** What it starts from, if it has flags. */
  flags?: unknown
  /** What its parent reads of it, if anything: what its `output` returns. */
  output?: unknown
  /** What it reads of its parent, if anything: its functions of a state take it last, and a declaration gives it. */
  input?: unknown
  /** What it listens to, as data, if anything: the keys of its own subscriptions, which its `listen` takes. */
  key?: unknown
  /** Never named: inferred from `runCommand` and the children. */
  commandServices?: Inferred
  /** Never named: inferred from `listen` and the children. */
  subscriptionServices?: Inferred
}>

// Services named in `program` would be ignored, since `make` infers them: a type named there does not compile. A
// member, and not its absence: a type argument gets no check of a property too many, so it would compile without one.
type Inferred = Readonly<{ "the services are inferred, never named": never }>

/**
 * The way to make a program: its types named once, then `make`, which makes it, or `withChildren`, which takes the
 * children of a parent and gives its `make`.
 *
 * Naming the types first lets `update`, `makeViewModel` and the rest be typed without annotations. The types also say
 * the program's own messages, commands, events, external messages, flags, input and keys. A type that the program does not
 * name is a type that the program does not have: a program that names no messages has no `update`, and a step that
 * raises an event that the program does not name does not compile. The view model may be named too. A view model that
 * is named is checked, and a view model that is not named is inferred. The services are never named: they are inferred.
 *
 * A child is any program. A parent declares its children with `child`, `childWhen` and `childById`, in the call of
 * `withChildren`, before `make`, and their options take the parent's own state from it. The parent's own state
 * says which children are there, and the library keeps them. A parent and its children talk only through events,
 * external messages, outputs and inputs: a parent is given no child's state. The parent's messages, commands and
 * subscriptions are its own, plus each child's, wrapped:
 *
 * - a message as `{ _tag: <child>, message }`, with the `instance` it is for where it names one;
 * - a command as `{ _tag: <child>, instance, command }`, run by the child's `runCommand`, whose answer names the
 *   `instance` too;
 * - a key as `{ _tag: <child>, instance, key }`, whose subscription the child's `listen` makes.
 *
 * For children by id, each of these also carries the `id`. A message, a command or a key of the parent's own whose
 * tag is the name of a child does not compile.
 *
 * @returns `withChildren`, which takes the children of a parent, and `make`, which makes a program without children.
 *
 * @example
 * ```ts
 * const counter = program<{ state: State; viewModel: ViewModel; message: Message }>().make({
 *   init: { state: { count: 0 } },
 *   update,
 *   makeViewModel: (state) => ({ count: state.count, increment: 'Increment' }),
 * })
 * ```
 *
 * @example
 * ```ts
 * const app = program<{ state: State }>().withChildren({ Clock: child(clock) }).make({
 *   init: { state: {} },
 *   makeViewModel: (state, children) => ({ clock: children.Clock() }),
 * })
 * ```
 *
 * @see The guide, "Anatomy of a program".
 * @see The guide, "Composition".
 */
export const program = <T extends DeclaredTypes>(): ProgramMaker<T> =>
  ({
    make: makeProgram,
    withChildren: (children: Readonly<Record<string, Declared>>) => ({
      make: (config: UntypedConfig) => makeParent(children, config)
    })
  }) as unknown as ProgramMaker<T>

// A type `T` names is checked, `never` too; one it does not name is inferred.
type Named<T, K extends "viewModel", Inferred> = T extends { readonly [P in K]: infer V } ? V : Inferred

// What `program` returns, and each of its functions, have names of their own: the declarations of a package that
// exports one name it, where they would spell out every type of this module, for each field of the state.
/**
 * What `program<T>()` returns: the functions that take a program's children, and make it.
 *
 * @group Types of the signatures
 * @see The guide, "Anatomy of a program".
 * @see The guide, "Composition".
 */
export interface ProgramMaker<T extends DeclaredTypes> {
  /**
   * Takes the children of a parent, by name, and gives the `make` of the parent.
   *
   * They are declared before the rest, so that what a step tells them is typed by them. The children that one state
   * lists anew start in the order of their names here, as JavaScript gives the keys of an object, then in the order
   * in which `ids`, or `flags`, lists their ids. Each start takes the next number, from 1.
   *
   * The options of a child declared in this call are typed by the parent's own state. A child declared for another
   * state does not compile here, nor does the `make` it gives for a child whose program is a type parameter, as
   * `child` does not.
   *
   * @param children - The children, by name: `{ Clock: child(…), Row: childById(…) }`.
   * @returns `make`, which makes the parent.
   *
   * @example
   * ```ts
   * export const app = withChildren({ Clock: child(clock) }).make({
   *   init: { state: {} },
   *   makeViewModel: (state, children) => ({ clock: children.Clock() }),
   * })
   * ```
   *
   * @see The guide, "Composition".
   */
  readonly withChildren: DeclareChildren<T>
  /**
   * Makes a program without children from its pieces.
   *
   * A view model named in `program` is checked against `makeViewModel`, and a view model not named is inferred from it.
   * `update` may reject the program's own messages, as any `update` does. `external` never rejects. The program's
   * commands need the services of its `runCommand`, and its subscriptions the services of its `listen`. Nothing names
   * these services: they are inferred.
   *
   * A program that names an `input` takes the value that it reads last, in its `update`, `external`, `output`,
   * `subscriptions` and `makeViewModel`: `update: (message, lock) => (state) => …`. Its `init`, `runCommand` and
   * `listen` are not given it.
   *
   * `update`, `external`, `output`, `runCommand`, and `subscriptions` with `listen`, are each there exactly where
   * `program` names their type: `message`, `external`, `output`, `command` and `key`. Where it names none, the
   * compiler says that the piece does not exist: name the type in `program`, or leave the piece out.
   *
   * @param config - Its `init` and `makeViewModel`, and its `update`, `external`, `output`, `runCommand`,
   * `subscriptions` and `listen` where it has them.
   * @returns The program, which runs alone or as a child of another.
   *
   * @example
   * ```ts
   * const form = make({
   *   init: { state: { name: '' } },
   *   update: (message) => () => ({ state: { name: message.value } }),
   *   makeViewModel: (state) => ({ name: state.name, typed: { _tag: 'NameTyped' } as const }),
   * })
   * ```
   *
   * @see The guide, "Anatomy of a program".
   */
  readonly make: MakeProgram<T>
}

/** When a child's subscriptions run, among the states where it is there. Without it, in all of them. */
type Listening<State, Input> = Readonly<{ listening?: (state: State, input: Input) => boolean }>

/** What a child reads of its parent's state: required exactly when the child names an `input`. */
type Reading<State, P, Input> = [InputOf<P>] extends [never] ? unknown : Readonly<{
  /** The value that the child reads, from the parent's state as it is. One value for the children of the declaration. */
  input: (state: State, input: Input) => InputOf<P>
}>

// A child with flags is declared with them. In the options, and not on the program: inferred from `P & …`, `P` would
// be the program less the members TypeScript matches, which loses the name `Program<…>` in a consumer's declarations.
// `flags` gives them in every form, as the parent reads the child: a value, an `Option`, or by id. The function called
// says which, and not what `flags` returns: flags may be an `Option` themselves.
type AlwaysOptions<State, P, Input> = [FlagsOf<P>] extends [never] ? [InputOf<P>] extends [never] ? [
      options?:
        & Readonly<{
          /** A value from the parent's state: another value, by `Equal`, starts the child again. */
          key?: (state: State, input: Input) => unknown
        }>
        & Listening<State, Input>
    ]
  : [
    options:
      & Readonly<{ key?: (state: State, input: Input) => unknown }>
      & Listening<State, Input>
      & Reading<State, P, Input>
  ]
  : [
    options:
      & Readonly<{
        /** The child's flags in each state where it is there: it starts from those of the state that it starts in. */
        flags: (state: State, input: Input) => FlagsOf<P>
        /** Who the child is, from the parent's state: another value, by `Equal`, starts it again. */
        key: (state: State, input: Input) => unknown
      }>
      & Listening<State, Input>
      & Reading<State, P, Input>
  ]

/** The states where a child that may not be there is there: those where `there` holds, or where `flags` gives `Some`. */
type WhenOptions<State, P, Input> =
  & ([FlagsOf<P>] extends [never] ? Readonly<{
      /** Whether the child is there in a state. */
      there: (state: State, input: Input) => boolean
      /**
       * A value from the parent's state, in a state where the child is there: another value, by `Equal`, starts the
       * child again.
       */
      key?: (state: State, input: Input) => unknown
    }>
    : Readonly<{
      /**
       * The child's flags in each state where it is there, and `None` in the others: it starts from those of the state
       * that it starts in.
       */
      flags: (state: State, input: Input) => Opt.Option<FlagsOf<P>>
      /**
       * Who the child is, from the parent's state, in a state where the child is there: another value, by `Equal`,
       * starts it again, from its flags then.
       */
      key: (state: State, input: Input) => unknown
    }>)
  & Listening<State, Input>
  & Reading<State, P, Input>

// `Id` is inferred from `ids` or `flags` alone, in whatever order the options are written: no option takes it as a
// parameter, which would fix it at the first one that the compiler types.
/** The ids of the children that are there, and those that listen. */
type ByIdOptions<State, Id, P, Input> = [FlagsOf<P>] extends [never] ? Readonly<{
    /** The ids of the children that are there. */
    ids: (state: State, input: Input) => Iterable<Id>
    /** The ids of the children that listen, among those that are there. Without it, every child does. */
    listening?: (state: State, input: Input) => Iterable<NoInfer<Id>>
  }>
  : Readonly<{
    /** The ids of the children that are there, each with its flags: it starts from those of the state it starts in. */
    flags: (state: State, input: Input) => Iterable<readonly [Id, FlagsOf<P>]>
    /** The ids of the children that listen, among those that are there. Without it, every child does. */
    listening?: (state: State, input: Input) => Iterable<NoInfer<Id>>
  }>

// The parent's state is a parameter of each function, which TypeScript infers from the children that `withChildren`
// expects, where a child is declared in its call, and from the annotation of an option, where it is declared apart.
// Each function has a type of its own: a package that exports the functions in an object names it in its declarations,
// where they would spell out the types of its options. The smoke test's `library` holds it.

/**
 * The type of `child`.
 *
 * @group Types of the signatures
 * @see The guide, "Composition".
 */
export type DeclareChild = <State, P extends AnyProgram, Input>(
  program: P,
  ...options: AlwaysOptions<State, P, Input>
) => Child<State, P, "always", Input>

/**
 * The type of `childWhen`.
 *
 * @group Types of the signatures
 * @see The guide, "Composition".
 */
export type DeclareChildWhen = <State, P extends AnyProgram, Input>(
  program: P,
  options: WhenOptions<State, P, Input>
) => Child<State, P, "sometimes", Input>

// `Id` is inferred from the options alone, never from the type a child is expected to have: in the call of
// `withChildren`, that is the `any` of `Children`. An annotation of a child declared apart gives no `Id` either:
// literals that it would have kept are widened, and refused against it.
/**
 * The type of `childById`.
 *
 * @group Types of the signatures
 * @see The guide, "Composition".
 */
export type DeclareChildById = <State, P extends AnyProgram, Id, Input>(
  program: P,
  options: ByIdOptions<State, Id, P, Input> & Reading<State, P, Input>
) => ChildById<State, NoInfer<Id>, P, Input>

/**
 * Declares a child alone that is always there, for `withChildren`.
 *
 * - `child(program)` is there in every state of its parent, and so is `child(program, { key })`, which starts again
 *   where `key` gives another value, compared with `Equal`.
 * - A child with flags starts from them: `child(program, { flags, key })`, where `flags` gives its flags in each state,
 *   and `key` says who it is. Other flags alone leave it as it is, and another key starts it again, from the flags of
 *   that state. It does not compile without its `key`. One that never starts again gives a constant.
 * - `listening` says in which states its subscriptions run. Without it, they run in every state.
 * - `input` gives the value that the child reads, from a state of the parent where the child is there. It is of the
 *   parent's state as it is whenever the child is given it: nothing tells the child of another one. It is there exactly
 *   where the child's program names an `input`: a child that reads does not compile without it, and one that reads
 *   nothing does not compile with it.
 *
 * Its options are functions of the parent's own state, which they take from `withChildren` where the child is declared
 * in its call. A child declared apart from it annotates that state, `(state: Own) => …`: without it, the state is
 * `unknown`, and an option that reads it does not compile. `withChildren` refuses a child declared for another state.
 * Where the parent names an `input` of its own, each option takes the parent's value after the state.
 *
 * A program with flags is declared with `flags`, and one without flags is declared without them: `child` does not
 * compile otherwise. A child that may not be there is declared with `childWhen`: `child` does not compile with
 * `there`. Nor does it compile for a type parameter, as `P` in `<P extends AnyProgram>(p: P) => …`: a function over
 * any program is an overload, whose body declares a program of `unknown` types.
 *
 * @param program - The child.
 * @param options - What it starts from, when it listens and what it reads: functions of the parent's own state.
 * @returns The child, for `withChildren`.
 *
 * @example
 * ```ts
 * Clock: child(clock, { listening: (state) => state.ticking }),
 * ```
 *
 * @see The guide, "Composition".
 */
export const child: DeclareChild = ((
  program: AnyProgram,
  options: Readonly<{
    flags?: (state: unknown, input: unknown) => unknown
    key?: (state: unknown, input: unknown) => unknown
    listening?: (state: unknown, input: unknown) => boolean
    input?: (state: unknown, input: unknown) => unknown
  }> = {}
) => {
  const { flags, input: reads, key, listening } = options
  return declare(Child, {
    _tag: "Child",
    program,
    there: "always",
    from: flags === undefined
      ? () => present
      : (state: unknown, input: unknown) => Opt.some(flags(state, input)),
    ...(key === undefined ? {} : { key }),
    ...(listening === undefined ? {} : { listening }),
    ...(reads === undefined ? {} : { input: reads })
  })
}) as never

/**
 * Declares a child alone that may not be there, for `withChildren`: its view model, its instance and its output are an
 * `Option`.
 *
 * - `childWhen(program, { there })` is there in the states where `there` holds, and `key` may be given beside it,
 *   as `child` takes it.
 * - A child with flags is there where `flags` gives `Some` of them: `childWhen(program, { flags, key })`. Its `key`
 *   says who it is, as `child` takes it: the page of the course that a route names has the route for its key.
 * - `listening` says in which states its subscriptions run. Without it, they run whenever the child is there.
 * - `input` is that of `child`.
 *
 * It takes `there`, or `flags` for a program with flags, and does not compile without one, or with the other. Its
 * options take the parent's state as those of `child` do, and the program is checked as `child` checks it.
 *
 * @param program - The child.
 * @param options - When the child is there, what it starts from, when it listens and what it reads: functions of the
 * parent's own state.
 * @returns The child, for `withChildren`.
 *
 * @example
 * ```ts
 * About: childWhen(about, { there: (state) => state.aboutIsOpen }),
 * Course: childWhen(course, { flags: (state) => state.course, key: (state) => state.course }),
 * ```
 *
 * @see The guide, "Composition".
 */
export const childWhen: DeclareChildWhen = ((
  program: AnyProgram,
  options: Readonly<{
    there?: (state: unknown, input: unknown) => boolean
    flags?: (state: unknown, input: unknown) => Opt.Option<unknown>
    key?: (state: unknown, input: unknown) => unknown
    listening?: (state: unknown, input: unknown) => boolean
    input?: (state: unknown, input: unknown) => unknown
  }>
) => {
  const { flags, input: reads, key, listening, there } = options
  return declare(Child, {
    _tag: "Child",
    program,
    there: "sometimes",
    // The types ask for `there` where the program has no flags.
    from: flags ?? ((state: unknown, input: unknown) => there!(state, input) ? present : Opt.none()),
    ...(key === undefined ? {} : { key }),
    ...(listening === undefined ? {} : { listening }),
    ...(reads === undefined ? {} : { input: reads })
  })
}) as never

/**
 * Declares children told apart by an id, such as the rows of a list, each with a state of its own, for
 * `withChildren`.
 *
 * - `ids` lists the ids of the children that are there. For a program with flags, `flags` lists each id with its
 *   flags. The id says who the child is, so it is no place in the list: other flags leave the child as it is, and it
 *   takes no `key`. What must change while it is there, it reads as its `input`.
 * - `listening` lists the ids of the children whose subscriptions run, among those that are there. Without it, they
 *   all run. An id that it lists and that is not there, or that it lists twice, is no defect.
 * - `children.Row(id)` is a row's view model, and `forwardTo(dispatch, 'Row', id)` is the row's dispatch.
 * - Ids are compared by value, with `Equal`. An id that `ids` or `flags` lists twice is a defect, a
 *   `CompositionDefect`.
 * - A row removed, and listed again at the same id in a later step, is another instance, which starts again.
 * - `input` is that of `child`: one value for all the children. It takes no id.
 *
 * It takes `ids`, or `flags` for a program with flags, and does not compile without one, or with the other. The id
 * is the one they give, and `listening` lists no other, whatever the order of the options. Its options take the
 * parent's state as those of `child` do. The program is checked as `child` checks it, and `input` too. Nor does it
 * compile for a type parameter, as `child` does not.
 *
 * @param program - The program of each child.
 * @param options - The ids of the children in a state, `listening`, the ids of those that listen, and `input`, what
 * every child reads.
 * @returns The children, for `withChildren`.
 *
 * @example
 * ```ts
 * Row: childById(row, { ids: (state) => state.ids }),
 * ```
 *
 * @see The guide, "Composition".
 */
export const childById: DeclareChildById = ((
  program: AnyProgram,
  options: Readonly<{
    ids?: (state: unknown, input: unknown) => Iterable<unknown>
    flags?: (state: unknown, input: unknown) => Iterable<readonly [unknown, unknown]>
    listening?: (state: unknown, input: unknown) => Iterable<unknown>
    input?: (state: unknown, input: unknown) => unknown
  }>
) =>
  declare(ChildById, {
    _tag: "ChildById",
    program,
    listed: options.flags ?? options.ids,
    flagged: options.flags !== undefined,
    ...(options.listening === undefined ? {} : { listening: options.listening }),
    ...(options.input === undefined ? {} : { input: options.input })
  })) as never

/**
 * The function of `program` that takes a parent's children, and gives its `make`.
 *
 * @group Types of the signatures
 * @see The guide, "Composition".
 */
export type DeclareChildren<T extends DeclaredTypes> = <C extends Children<Field<T, "state">, InputFor<T>>>(
  children: C
) => ParentMaker<T, C>

/**
 * What `withChildren` returns: the `make` of a parent of these children.
 *
 * @group Types of the signatures
 * @see The guide, "Composition".
 */
export interface ParentMaker<T extends DeclaredTypes, C extends Children<Field<T, "state">, InputFor<T>>> {
  /**
   * Makes the parent from its pieces, and from its children.
   *
   * - The parent's functions are given its own state alone. Its state is that state, and the children that the library
   *   keeps. `makeViewModel` is given the children's view models too, and it alone: `update`, `external`, `onEvent`,
   *   `output` and `subscriptions` are given what each child declares as its `output`.
   * - A step of the parent's own lists in `tell` the external messages it gives its children, each by the child's name,
   *   with its id for children by id: another child, message or id does not compile. Each is given once the step is
   *   taken and its children are there, in order, to the instance that is there then: one that an earlier item of the
   *   same `tell` dropped or started again, through what its parent did with an event, is told nothing, and it is no
   *   defect.
   * - A parent that names an `input` takes the value that it reads last, after its children's: in each piece, and each
   *   option of its declarations, but `init`, `runCommand` and `listen`. The step that gives it another value starts
   *   and drops the children that its own state lists under that value, as a step of its own does.
   * - The events that it raises for one message, of its own, of a child or an external one, are handled by its own
   *   parent in the order they were raised, each to its end: those that a step lists, then those that its handlers
   *   raise for the answers to what its children are told. So where a handler of a parent that has it for a child tells
   *   it something, an event that it raises in answer is handled before those of the first message that still wait.
   * - `init` is a step of the parent's own: the library starts the children that its state lists.
   * - Its own pieces are there as those of a program without children are: `update` where `program` names its own
   *   `message`, and so on. What its children bring names none of them.
   * - The parent's commands need the services of its `runCommand` and of its children's commands, and its
   *   subscriptions those of its `listen` and of its children's subscriptions. Nothing names them: they are inferred.
   *
   * @param config - Its `init` and `makeViewModel`, and its `update`, `external`, `output`, `runCommand`,
   * `subscriptions`, `listen` and `onEvent` where it has them.
   * @returns The parent, which runs alone or as a child of another.
   *
   * @example
   * ```ts
   * withChildren({ Row: childById(row, { ids: (state) => state.ids }) }).make({
   *   init: { state: { ids: [] } },
   *   update: () => (state) => ({ state, tell: state.ids.map((id) => ({ _tag: 'Row', id, message: Cleared() })) }),
   *   makeViewModel: (state, children) => ({ rows: state.ids.map((id) => children.Row(id)) }),
   * })
   * ```
   *
   * @see The guide, "Composition".
   * @see The guide, "Events and external messages".
   */
  readonly make: MakeParent<T, C>
}

/**
 * The function of `program` that makes a program without children from its pieces. With no children to read, its
 * `update`, `external`, `output`, `subscriptions` and `makeViewModel` take no `children`.
 *
 * @group Types of the signatures
 * @see The guide, "Anatomy of a program".
 */
export type MakeProgram<T extends DeclaredTypes> = <ViewModel, Ran = never, Heard = never>(
  config: ProgramConfig<
    Field<T, "state">,
    Field<T, "message">,
    Field<T, "command">,
    Field<T, "event">,
    Named<T, "viewModel", ViewModel>,
    Ran,
    Heard,
    Field<T, "key">,
    Field<T, "external">,
    Field<T, "flags">,
    Field<T, "output">,
    Field<T, "input">
  >
) => Program<
  Present<{
    state: Field<T, "state">
    viewModel: Named<T, "viewModel", ViewModel>
    message: Field<T, "message">
    command: Field<T, "command">
    commandServices: RanServices<Ran>
    subscriptionServices: HeardServices<Heard>
    event: Field<T, "event">
    external: Field<T, "external">
    flags: Field<T, "flags">
    output: Field<T, "output">
    input: Field<T, "input">
    key: Field<T, "key">
  }>
>

/**
 * The function of `withChildren` that makes a parent from its pieces.
 *
 * @group Types of the signatures
 * @see The guide, "Composition".
 */
export type MakeParent<T extends DeclaredTypes, C extends Children<Field<T, "state">, InputFor<T>>> = <
  ViewModel,
  Ran = never,
  Heard = never
>(
  // The children are fixed by `withChildren`, so that nothing of what a step tells them is inferred here: a literal
  // in a `tell` would otherwise lose its tags (`_tag: string`), and need `as const`.
  config: ParentConfig<
    Field<T, "state">,
    C,
    Field<T, "message">,
    Field<T, "command">,
    Field<T, "event">,
    Named<T, "viewModel", ViewModel>,
    Ran,
    Heard,
    Field<T, "key">,
    Field<T, "external">,
    Field<T, "flags">,
    Field<T, "output">,
    Field<T, "input">
  >
) => Program<
  // Written in place: an alias over `C` would print with the children's declarations, each holding its whole program,
  // in every error and hover of a parent's types, at each level of a tree (the smoke test's `misprint.ts` bounds it).
  Present<{
    // What the library keeps of each child, by name: an `Option` of the instance of a child alone, and the instances
    // of children by id.
    state: Kept<
      Field<T, "state">,
      {
        readonly [K in keyof C & string]: C[K] extends ChildByIdOf<infer Id, infer P> ?
          HashMap.HashMap<Id, Instance<StateOf<P>>>
          : Opt.Option<Instance<StateOf<ProgramOf<C[K]>>>>
      }
    >
    viewModel: Named<T, "viewModel", ViewModel>
    // A child's message, as its parent receives it: `{ _tag: <child>, message }`, and its `id` for children by id. The
    // answer of a child's command, and a message of its subscriptions, carry the `instance` that asked for it too: an
    // answer for an instance that is no longer there is rejected. A message of the child's view names its instance
    // where `forwardTo` is given it, and is rejected likewise: one that names none reaches the instance that is there.
    message:
      | Field<T, "message">
      | {
        [K in keyof C & string]:
          & Readonly<{ _tag: K; message: MessageOf<ProgramOf<C[K]>>; instance?: number }>
          & At<C[K]>
      }[keyof C & string]
    // A child's command, as its parent's interpreter receives it: it names the instance that asked for it.
    command:
      | Field<T, "command">
      | {
        [K in keyof C & string]: [CommandOf<ProgramOf<C[K]>>] extends [never] ? never
          : Readonly<{ _tag: K; instance: number; command: CommandOf<ProgramOf<C[K]>> }> & At<C[K]>
      }[keyof C & string]
    // A child's commands and subscriptions are lifted into its parent's, with what they need.
    commandServices: Needs<RanServices<Ran>, { [K in keyof C]: CommandServicesOf<ProgramOf<C[K]>> }[keyof C]>
    subscriptionServices: Needs<
      HeardServices<Heard>,
      { [K in keyof C]: SubscriptionServicesOf<ProgramOf<C[K]>> }[keyof C]
    >
    event: Field<T, "event">
    external: Field<T, "external">
    flags: Field<T, "flags">
    output: Field<T, "output">
    input: Field<T, "input">
    // A key of a child's subscriptions, as its parent lists it: it names the instance that listens, as a child's
    // command does.
    key:
      | Field<T, "key">
      | {
        [K in keyof C & string]: [KeyOf<ProgramOf<C[K]>>] extends [never] ? never
          : Readonly<{ _tag: K; instance: number; key: KeyOf<ProgramOf<C[K]>> }> & At<C[K]>
      }[keyof C & string]
  }>
>

// What the parent's own pieces and its children need together. As a plain union in `MakeParent`, a child that needs
// `unknown` beside own pieces that need nothing gave `never`, with TypeScript 7.0.2: `unknown` is read first, apart.
type Needs<Own, Children> = unknown extends Children ? unknown : unknown extends Own ? unknown : Own | Children

// The types the program names, and only those: one it does not name would print as `never` in every hover and
// declaration of the program. `state`, `viewModel` and `message` stay, `never` too (a program with no messages);
// `Extract` shows `Program` the fields it asks for, which a mapped type with `as` hides from it. Without it, the smoke
// test's consumer names 39 types of its programs as `never`.
type Present<T> = Extract<
  { [K in keyof T as K extends "state" | "viewModel" | "message" ? K : [T[K]] extends [never] ? never : K]: T[K] },
  { state: unknown; viewModel: unknown; message: unknown }
>
