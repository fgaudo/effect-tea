// A parent declares its children, and the library generates how their messages, commands, subscriptions and models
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
  type KeyOf,
  type MessageOf,
  type ModelOf,
  type OutputOf,
  type Program,
  startOf,
  type StateOf,
  type SubscriptionServicesOf
} from "./program.ts"
import { madeKey } from "./recording.ts"
import type { Listen, Subscription, Subscriptions } from "./subscription.ts"
import { reject, type Rejected, type Step, type Transition, type Update } from "./update.ts"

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
 * - A child declared with `childWhen` is there in the states its declaration says, and its model is an `Option`.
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
export class Child<State, P, in out There extends "always" | "sometimes"> {
  /** The declaration, as the library reads it. */
  protected readonly "~@fgaudo/effect-tea/Child/declaration": ChildDeclaration<State, P, There>
  private constructor(declared: ChildDeclaration<State, P, There>) {
    this[declaration] = declared
  }
}

type ChildDeclaration<State, P, There> = {
  readonly _tag: "Child"
  readonly program: P
  readonly there: There
  // What the child starts from, its flags where it has them, and `None` where it is not there.
  readonly from: (state: State) => Opt.Option<unknown>
  // Who the child is, where its declaration says it.
  readonly key?: (state: State) => unknown
  readonly listening?: (state: State) => boolean
  readonly tell?: (state: State) => ExternalOf<P>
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
export class ChildById<State, in out Id, P> {
  /** The declaration, as the library reads it. */
  protected readonly "~@fgaudo/effect-tea/Child/declaration": ChildByIdDeclaration<State, Id, P>
  private constructor(declared: ChildByIdDeclaration<State, Id, P>) {
    this[declaration] = declared
  }
}

type ChildByIdDeclaration<State, Id, P> = {
  readonly _tag: "ChildById"
  readonly program: P
  // The ids, or, where `flagged`, each id with its flags.
  readonly listed: (state: State) => Iterable<unknown>
  readonly flagged: boolean
  readonly listening?: (state: State) => Iterable<Id>
  readonly tell?: (state: State) => ExternalOf<P>
}

// How `child`, `childWhen` and `childById` make one: the constructor is the class's own.
const declare = (made: typeof Child | typeof ChildById, declared: unknown): unknown =>
  new (made as unknown as new(declared: unknown) => object)(declared)

// Any program, which `child`, `childWhen` and `childById` checked, and only they make a child. `never` ids apart:
// `any`, invariant, fits every id but `never`.
type Children<State> = Readonly<
  Record<string, Child<State, any, any> | ChildById<State, any, any> | ChildById<State, never, any>>
>

type ProgramOf<C> = C extends Child<any, infer P, any> | ChildById<any, infer _, infer P> ? P : never

// Told by its id, which the type declares whether or not the child has a `listening` that lists it.
type ChildByIdOf<Id, P> = ChildById<any, Id, P>

/**
 * Where a child's messages and commands, and the keys of its subscriptions, carry its id: only for children by id.
 */
type At<C> = C extends ChildByIdOf<infer Id, any> ? Readonly<{ id: Id }> : unknown

/** Whether a child alone is there in every state of its parent. */
type IsAlways<C> = C extends Child<any, any, "always"> ? true : false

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
 * The children's models, by name: `children` in `makeModel`.
 *
 * - A child that is always there gives its model, `children.Clock()`.
 * - A child alone that may not be there gives an `Option` of its model, `children.About()`.
 * - A child by id gives its model, `children.Row(id)`. Asking for an id that the parent's state does not list is a
 *   defect, a `CompositionDefect`.
 * - A child that declares an `output` gives it beside its model, read in the same way: `children.Row.output(id)`.
 * - Each child gives the number of its instance, read in the same way: `children.Row.instance(id)`. A view may give
 *   it to `forwardTo`, so that its messages name the instance, and to its renderer, as the key of what it draws.
 *
 * A child's model is the same object while the child keeps the very same state. A child started again is another
 * instance, with a model and a number of its own.
 *
 * @example
 * ```ts
 * makeModel: (state, children) => ({ clock: children.Clock() }),
 * ```
 *
 * @see The guide, "Composition".
 */
type Models<C> = {
  readonly [K in keyof C & string]:
    & (C[K] extends ChildByIdOf<infer Id, infer P> ? (id: Id) => ModelOf<P>
      : IsAlways<C[K]> extends true ? () => ModelOf<ProgramOf<C[K]>>
      : () => Opt.Option<ModelOf<ProgramOf<C[K]>>>)
    & Readonly<{ instance: ReadInstance<C[K]> }>
    & ([OutputOf<ProgramOf<C[K]>>] extends [never] ? unknown : Readonly<{ output: ReadOutput<C[K]> }>)
}

/** How a parent reads the number of a child's instance: as its model, a value or an `Option`, by id. */
type ReadInstance<C> = C extends ChildByIdOf<infer Id, any> ? (id: Id) => number
  : IsAlways<C> extends true ? () => number
  : () => Opt.Option<number>

/** How a parent reads a child's output: as its model, a value or an `Option`, by id for children by id. */
type ReadOutput<C> = C extends ChildByIdOf<infer Id, infer P> ? (id: Id) => OutputOf<P>
  : IsAlways<C> extends true ? () => OutputOf<ProgramOf<C>>
  : () => Opt.Option<OutputOf<ProgramOf<C>>>

/**
 * The outputs of the children `C` that declare one, by name: the `children` that a parent's `update`, `external`,
 * `onEvent`, `output` and `subscriptions` take last, for a function written apart from `make`.
 *
 * `C` is the type of the children that `withChildren` takes, declared apart from it. It holds no model, and no child
 * without `output`. What `makeModel` is given has the outputs too, so a function of `OutputsOf` serves it as well.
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

type OnEvents<State, C, Command, Event> = {
  readonly [K in keyof C & string as [EventOf<ProgramOf<C[K]>>] extends [never] ? never : K]: C[K] extends
    ChildByIdOf<infer Id, infer P> ?
    (id: Id, event: EventOf<P>, children: OutputsOf<C>) => (state: State) => Step<State, Command, Event, TellOf<C>>
    : (
      event: EventOf<ProgramOf<C[K]>>,
      children: OutputsOf<C>
    ) => (state: State) => Step<State, Command, Event, TellOf<C>>
}

/** `onEvent` is required exactly when a child emits events, so that none goes unhandled, and absent when none does. */
type OnEventOf<State, C, Command, Event> = [keyof OnEvents<State, C, Command, Event>] extends [never] ? unknown
  : Readonly<{
    /**
     * What the parent does with each child's events, by child: one handler for each child that has events.
     *
     * It is there exactly when a child has events: required then, and refused by the compiler otherwise. A handler
     * takes the event, and returns the parent's step as a function of its own state. For children by id, it takes the
     * id first. It takes the children's outputs last, as the child's step and the handlers of its earlier events left
     * them. A handler is pure, as `update` is: it runs in the parent's `update`.
     *
     * Its step has no `reject`, which would take back the child's step: a handler that does not apply answers
     * `{ state }`, and adds nothing to the child's step. Where that step kept the child's state too, the parent's
     * state is the very same.
     *
     * @see The guide, "Events and external messages".
     * @see The guide, "Guarantees".
     */
    onEvent: OnEvents<State, C, Command, Event>
  }>

// Each piece below is required exactly when its type is named, and absent when it is not, so that the compiler refuses
// it as a property that does not exist: the rule is written once, for a program without children and for a parent,
// which give it the function it is. A parent's functions take its children's outputs last, and a program without
// children's take nothing more.

/** `update` is required exactly when the program names messages of its own, and absent when it names none. */
type UpdateOf<Own, Piece> = [Own] extends [never] ? unknown
  : Readonly<{
    /**
     * What the program's own messages do: the step, as a function of its own state, or `reject`.
     *
     * It is required exactly when the program names messages of its own, in `program`. A parent's step tells its
     * children what to do in `tell`. A parent takes its children's outputs last, as they were before the step.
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
     * message on to a child in the `tell` of its step, and takes its children's outputs last, as they were before the
     * step.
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
     * `children.Row.output(id)`, in its `update`, `external`, `onEvent`, `makeModel`, `output` and `subscriptions`. An
     * event says that something happened, and an output says what holds in a state. A parent's own `output` takes its
     * children's outputs last.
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
     * The keys of the program's own subscriptions in a state, as data, from its own state. A parent takes its
     * children's outputs last, as they are in that state.
     */
    subscriptions: Piece
    /**
     * Makes the subscription of one of the program's own keys, from the key alone. It sends messages of the program's
     * own, as a command answers with one: to tell a child something, a step lists it in `tell`.
     */
    listen: (key: OwnKey) => Heard & Subscription<Message, any>
  }>

/** The pieces of a program without children: those of `Program`, of its own types alone. */
type ProgramConfig<State, Message, Command, Event, Model, Ran, Heard, Key, External, Flags, Output> =
  & ListenOf<Key, Subscriptions<State, Key>, Message, Heard>
  & RunCommandOf<Command, Message, Ran>
  & UpdateOf<Message, Update<State, Message, Command, Event>>
  & ExternalHandlerOf<External, (message: External) => (state: State) => Step<State, Command, Event>>
  & OutputHandlerOf<Output, (state: State) => Output>
  & Readonly<{
    /**
     * The first state and commands: a step, or, for a program with flags, the function that makes one from them. The
     * program's flags are declared with its other types, in `program`.
     *
     * @see The guide, "Anatomy of a program".
     */
    init: Init<State, Command, Flags>
    /** What the program draws, from its state. */
    makeModel: (state: State) => Model
  }>

/** The pieces of a parent: its own, which read its children's outputs, and `onEvent`, for its children's events. */
type ParentConfig<State, C, Own, OwnCommand, Event, Model, Ran, Heard, OwnKey, External, Flags, Output> =
  & OnEventOf<State, C, OwnCommand, Event>
  & ListenOf<OwnKey, (state: State, children: OutputsOf<C>) => ReadonlyArray<OwnKey>, Own, Heard>
  & NoKeyClash<OwnKey, C>
  // A command's answer is an own message, as a subscription's is: a parent tells a child only in a step's `tell`.
  & RunCommandOf<OwnCommand, Own, Ran>
  & UpdateOf<
    Own,
    (message: Own, children: OutputsOf<C>) => (state: State) => Transition<State, OwnCommand, Event, TellOf<C>>
  >
  & ExternalHandlerOf<
    External,
    (message: External, children: OutputsOf<C>) => (state: State) => Step<State, OwnCommand, Event, TellOf<C>>
  >
  & OutputHandlerOf<Output, (state: State, children: OutputsOf<C>) => Output>
  & NoClash<Own, OwnCommand, C>
  & Readonly<{
    /**
     * The first state and commands: a step, or, for a program with flags, the function that makes one from them.
     *
     * A parent's first step is of its own state. The library starts the children that this state lists, each with
     * its first commands. The step raises no events and lists no `tell`: a child is given what it starts from by its
     * flags, and is told what the `tell` of its declaration gives, once every child has its first commands. A
     * handler of `onEvent` that runs then raises no event of the parent's own: one is a `CompositionDefect`, which
     * names the child it answers. The program's own flags are declared with its other types, in `program`.
     *
     * A parent without flags starts its children as `make` makes it. So what a child's `init`, or a function of its
     * declaration, throws there, `make` throws. An id listed twice is one such case.
     *
     * @see The guide, "Composition".
     */
    init: Init<State, OwnCommand, Flags>
    /** What the program draws, from its own state and its children's models. */
    makeModel: (state: State, children: Models<C>) => Model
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
  own: unknown
  starts: number
  children: Slots
  readonly commands: Array<unknown>
  readonly events: Array<unknown>
  // Whether it is a start, `init` or `stateOf`, where no step takes events.
  readonly starting: boolean
  // The instances whose turn, in a `sync` under way, is still to come, each with what its step tells it: the only
  // children that may not have been told what the own state gives.
  readonly waiting: Map<number, Turn>
}

// What a step tells the children of one name from its declared `tell`: `was` is the value of the own state before the
// step, `None` where no child that is there was there then, and `starts` the count of starts before it. `value` is the
// one of `own`, the own state read last, and `same` says whether it is equal to `was`.
type Turn = {
  readonly tell: (own: unknown) => unknown
  readonly was: Opt.Option<unknown>
  readonly starts: number
  own: unknown
  value: unknown
  same: boolean
}

type UntypedStep = Step<unknown, unknown, unknown, unknown>

type UntypedChild = Readonly<{
  _tag: "Child" | "ChildById"
  program: AnyProgram
  there?: "always" | "sometimes"
  from?: (own: unknown) => Opt.Option<unknown>
  key?: (own: unknown) => unknown
  listed?: (own: unknown) => Iterable<unknown>
  flagged?: boolean
  // A boolean for a child alone, the ids that listen for children by id.
  listening?: (own: unknown) => boolean | Iterable<unknown>
  tell?: (own: unknown) => unknown
}>

type UntypedProgramConfig = Readonly<{
  init: Step<unknown, unknown> | ((flags: unknown) => Step<unknown, unknown>)
  update?: (message: unknown) => (state: unknown) => UntypedStep | Rejected
  external?: (message: unknown) => (state: unknown) => UntypedStep
  runCommand?: (command: unknown) => Execution<unknown, unknown>
  subscriptions?: (state: unknown) => ReadonlyArray<unknown>
  listen?: Listen<unknown, unknown, unknown>
  makeModel: (state: unknown) => unknown
  output?: (state: unknown) => unknown
}>

type UntypedConfig = Readonly<{
  init: Step<unknown, unknown> | ((flags: unknown) => Step<unknown, unknown>)
  update?: (message: unknown, children: unknown) => (state: unknown) => UntypedStep | Rejected
  external?: (message: unknown, children: unknown) => (state: unknown) => UntypedStep
  onEvent?: Readonly<Record<string, (...args: ReadonlyArray<unknown>) => (state: unknown) => UntypedStep>>
  runCommand?: (command: unknown) => Execution<unknown, unknown>
  subscriptions?: (state: unknown, children: unknown) => ReadonlyArray<unknown>
  listen?: Listen<unknown, unknown, unknown>
  makeModel: (state: unknown, children: unknown) => unknown
  output?: (state: unknown, children: unknown) => unknown
}>

/** How `stateOf`, of the testing tools, reaches what `make` keeps to itself. */
export const statesKey = "~@fgaudo/effect-tea/Kept/place"

/** How the recorder reads the children of a parent, each by its name (`ChildSaid`). */
export const childrenKey = "~@fgaudo/effect-tea/Kept/children"

/** What a parent says to the recorder of its children of one name. */
export type ChildSaid = Readonly<{
  /** The child's program, which says its own children where it is a parent too. */
  program: AnyProgram
  /**
   * The children that an own state lists, each as its id, `undefined` for a child alone, and its key. In a state that the
   * program made, they are those that are there, and each key is equal to the one kept.
   */
  listed: (own: unknown) => ReadonlyArray<readonly [id: unknown, key: unknown]>
}>

/** What a parent gives `stateOf`: the whole state made from an own state and the states given for its children. */
export type Placer = (own: unknown, states: Readonly<Record<string, unknown>>) => unknown

// What a child that has no flags starts from, where it is there.
const present = Opt.some(undefined)

// What a program without subscriptions of its own listens to, and a step tells where it lists nothing.
const none: ReadonlyArray<unknown> = []

// The names that started no child.
const nothing: ReadonlySet<string> = new Set()

// What a program without messages of its own answers.
const rejectAll = () => () => reject

// What a program without children leaves out, filled in as `Program` asks: an `update` that rejects every message,
// and `subscriptions` that list nothing. `runCommand`, `listen`, `external` and `output` are there where it has them.
const makeProgram = (config: UntypedProgramConfig): unknown => ({
  init: config.init,
  [madeKey]: config.init,
  update: config.update ?? rejectAll,
  subscriptions: config.subscriptions ?? (() => none),
  makeModel: config.makeModel,
  ...(config.runCommand === undefined ? {} : { runCommand: config.runCommand }),
  ...(config.listen === undefined ? {} : { listen: config.listen }),
  ...(config.external === undefined ? {} : { external: config.external }),
  ...(config.output === undefined ? {} : { output: config.output })
})

// What is made of a child's entry, kept for as long as the entry lives: an entry is at one place, and is replaced with
// the child's state, and what a program makes of a state is pure, so the very same state gives the very same value. In
// an object, since the value may be `undefined`.
const keptByEntry = <A>(make: (place: Place, entry: Entry) => A) => {
  const kept = new WeakMap<Entry, Readonly<{ made: A }>>()
  return (place: Place, entry: Entry): A => {
    const found = kept.get(entry)
    if (found !== undefined) return found.made
    const made = make(place, entry)
    kept.set(entry, { made })
    return made
  }
}

// The `init` of a parent with flags. Here, since a closure of `makeParent` that read what its `init` was given would keep
// it for all of them, where it is a first step too.
const fromFlags = (
  given: (flags: unknown) => Step<unknown, unknown>,
  begin: (first: Step<unknown, unknown>) => Step<unknown, unknown>
) =>
(flags: unknown) => begin(given(flags))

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
  const open = (state: unknown): Gathered => {
    const whole = state as Kept<unknown, Slots>
    return {
      own: whole.own,
      starts: whole.starts,
      children: whole.children,
      commands: [],
      events: [],
      starting: false,
      waiting: new Map()
    }
  }
  // What a start gathers: no child is there yet.
  const opening = (own: unknown, commands: Array<unknown>): Gathered => ({
    own,
    starts: 0,
    children: empty,
    commands,
    events: [],
    starting: true,
    waiting: new Map()
  })
  // The very same state where nothing of it was replaced, so that it makes no new model.
  const close = (gathered: Gathered, before: unknown): Step<unknown, unknown, unknown> => {
    const was = before as Kept<unknown, Slots>
    // A start counts one more, and replaces the children too.
    const same = Object.is(gathered.own, was.own) && gathered.children === was.children
    return {
      state: same ? before : { own: gathered.own, starts: gathered.starts, children: gathered.children },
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
    const { state, commands = [] } = startOf(childOf(place.name).program.init, from)
    const instance = ++gathered.starts
    for (const command of commands) gathered.commands.push(wrapCommand(place, instance)(command))
    return { instance, key, state }
  }
  // The children that the parent's own state lists are there, each under the key it gives, and no other: one that it
  // no longer lists is dropped, one that it lists anew is started, and one alone whose key is another is another child.
  // Children by id whose `listed` gives the same listing for the own state of before are as they were (`sameListing`):
  // `listed` is pure, so it lists there the children that the last reconciliation left. It gives the names that started
  // a child.
  const reconcile = (gathered: Gathered, before: Opt.Option<unknown>): ReadonlySet<string> => {
    let started: Set<string> | undefined
    for (const name of names) {
      const child = childOf(name)
      if (child._tag === "Child") {
        const wanted = (child.from as (own: unknown) => Opt.Option<unknown>)(gathered.own)
        const current = gathered.children[name] as Opt.Option<Entry>
        if (Opt.isNone(wanted)) {
          if (Opt.isSome(current)) gathered.children = { ...gathered.children, [name]: Opt.none() }
          continue
        }
        const key = child.key?.(gathered.own)
        if (Opt.isNone(current) || !Equal.equals(current.value.key, key)) {
          gathered.children = {
            ...gathered.children,
            [name]: Opt.some(startAt(gathered, { name, id: undefined }, wanted.value, key))
          }
          started = (started ?? new Set()).add(name)
        }
        continue
      }
      const listed = child.listed as (own: unknown) => Iterable<unknown>
      const now = listed(gathered.own)
      if (Opt.isSome(before) && sameListing(now, listed(before.value), child.flagged === true)) continue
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
          started = (started ?? new Set()).add(name)
        }
      }
      const next = HashMap.endMutation(kept)
      if (!same || HashMap.size(next) !== HashMap.size(current)) {
        gathered.children = { ...gathered.children, [name]: next }
      }
    }
    return started ?? nothing
  }
  const onEventAt = (place: Place, event: unknown, slots: Slots): (state: unknown) => UntypedStep => {
    const handle = onEvents[place.name]
    if (handle === undefined) {
      const on = describeByTag(event)
      throw defectAt(place, `The child "${place.name}" emitted the event ${String(on)}, which nothing handles`, on)
    }
    return isById(place.name) ? handle(place.id, event, outputsOf(slots)) : handle(event, outputsOf(slots))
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
      const handled = onEventAt(place, event, gathered.children)(gathered.own)
      // A start has no events: one that a handler raises there, in answer to what a child was told, has nowhere to go.
      if (gathered.starting && handled.events !== undefined && handled.events.length > 0) {
        const on = describeByTag(handled.events[0])
        throw defectAt(
          place,
          `The parent raised the event ${
            String(on)
          } for "${place.name}" as the program starts, where no step takes events`,
          on
        )
      }
      ownStep(gathered, handled)
    }
  }
  // A step of the parent's own code: its state, then the children that state lists, then what the declared `tell`
  // gives them, then what the step tells them, in order, each to its end. What the step tells is bound to the
  // children that are there once the step is reconciled: a child that is not there then is the step's own mistake, a
  // defect, and one that the declared `tell`, or an earlier item of the same `tell`, dropped or started again is told
  // nothing.
  const ownStep = (gathered: Gathered, step: UntypedStep) => {
    const before = gathered.own
    gathered.own = step.state
    for (const command of step.commands ?? []) gathered.commands.push(command)
    for (const event of step.events ?? []) gathered.events.push(event)
    const changed = !Object.is(step.state, before)
    const starts = gathered.starts
    const started = changed ? reconcile(gathered, Opt.some(before)) : nothing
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
    if (changed && tellers.length > 0) sync(gathered, Opt.some(before), started, starts)
    for (const [place, instance, message] of bound) {
      // A handler's step may tell a child that waits for its turn in an enclosing one: its turn comes now, so that what
      // the declaration gives it comes first there too.
      takeTurn(gathered, place, instance)
      const entry = entryAt(gathered.children, place)
      if (Opt.isNone(entry) || entry.value.instance !== instance) continue
      tellAt(gathered, place, entry.value, message)
    }
  }
  // Unreachable through the types: a child is told only what its `external` takes, `never` for one without.
  const tellAt = (gathered: Gathered, place: Place, entry: Entry, message: unknown) => {
    const answer = (childOf(place.name).program as Readonly<{
      external?: (message: unknown) => (state: unknown) => Step<unknown, unknown, unknown>
    }>).external
    if (answer === undefined) {
      const on = describeByTag(message)
      throw defectAt(place, `The external message ${String(on)} to "${place.name}", which has no external`, on)
    }
    childStep(gathered, place, entry, answer(message)(entry.state))
  }
  // What the declared `tell` gives the children: a child is told it as it starts, and again where it is another, by
  // `Equal`, than the last it was told, in the order of the names, then of the ids as the own state lists them, each to
  // its end, the value read from the own state as it is at the child's turn. No field of the state says what a child
  // was told: as a step is taken, every child was told what the own state before it gives, where this program made the
  // state, and `tell` is pure, but for those that wait for their turn in a step that this one is taken in. These are
  // left to it, so that each child is taken to its end before the next. So a step tells the children that it started,
  // and the others of a name only where the value changes: any other name is skipped, for two calls of `tell`. It is
  // asked only of an own state where a child of the name is there, as `key` and `listening` are.
  const tellers = Arr.filter(names, (name) => childOf(name).tell !== undefined)
  const isAnyThere = (gathered: Gathered, name: string): boolean => {
    const slot = gathered.children[name] as Slot
    return HashMap.isHashMap(slot) ? !HashMap.isEmpty(slot) : Opt.isSome(slot)
  }
  // The children of a name that are there, in the order the own state lists them.
  const listedOf = (gathered: Gathered, name: string): ReadonlyArray<readonly [Place, number]> => {
    const child = childOf(name)
    const ids: ReadonlyArray<unknown> = child._tag === "Child"
      ? [undefined]
      : Array.from(
        (child.listed as (own: unknown) => Iterable<unknown>)(gathered.own),
        (item) => child.flagged === true ? (item as readonly [unknown, unknown])[0] : item
      )
    return ids.flatMap((id) => {
      const place = { name, id }
      const entry = entryAt(gathered.children, place)
      return Opt.isSome(entry) ? [[place, entry.value.instance] as const] : []
    })
  }
  // `started` are the names that the step started a child of.
  const sync = (
    gathered: Gathered,
    before: Opt.Option<unknown>,
    started: ReadonlySet<string>,
    starts: number
  ) => {
    const turns: Array<readonly [Place, number]> = []
    for (const name of tellers) {
      // Listed at once only where the step started one: the others of a name were all there before it.
      const listed = started.has(name) ? listedOf(gathered, name) : undefined
      const kept = listed === undefined
        ? isAnyThere(gathered, name)
        : listed.some(([, instance]) => instance <= starts)
      if (listed === undefined && !kept) continue
      const tell = childOf(name).tell as (own: unknown) => unknown
      // Not `Opt.map`: `tell` may throw, and no callback given to Effect may (`docs/premises.md`, "Open").
      const was = kept && Opt.isSome(before) ? Opt.some(tell(before.value)) : Opt.none()
      const turn: Turn = { tell, was, starts, own: gathered.own, value: tell(gathered.own), same: false }
      turn.same = Opt.isSome(was) && Equal.equals(was.value, turn.value)
      if (turn.same && listed === undefined) continue
      for (const [place, instance] of listed ?? listedOf(gathered, name)) {
        if ((turn.same && instance <= starts) || gathered.waiting.has(instance)) continue
        gathered.waiting.set(instance, turn)
        turns.push([place, instance])
      }
    }
    for (const [place, instance] of turns) takeTurn(gathered, place, instance)
  }
  // A turn comes once, here or just before the first thing that a handler's step lists for the child (`ownStep`), and
  // the child waits no more before it is told: a step that its answer makes the parent take tells it again, where that
  // step gives another value. The children of a name share what is read of an own state.
  const takeTurn = (gathered: Gathered, place: Place, instance: number) => {
    const turn = gathered.waiting.get(instance)
    if (turn === undefined) return
    gathered.waiting.delete(instance)
    const entry = entryAt(gathered.children, place)
    if (Opt.isNone(entry) || entry.value.instance !== instance) return
    if (!Object.is(turn.own, gathered.own)) {
      turn.own = gathered.own
      turn.value = turn.tell(gathered.own)
      turn.same = Opt.isSome(turn.was) && Equal.equals(turn.was.value, turn.value)
    }
    if (turn.same && instance <= turn.starts) return
    tellAt(gathered, place, entry.value, turn.value)
  }
  const update = (message: unknown) => (state: unknown) => {
    const place = placeOf(message)
    if (isChildName(place.name)) {
      const gathered = open(state)
      const entry = entryAt(gathered.children, place)
      if (Opt.isNone(entry)) return reject
      // An answer names the instance that asked: one for another instance at the same place does not apply.
      const instance = field(message, "instance")
      if (instance !== undefined && instance !== entry.value.instance) return reject
      const result = childOf(place.name).program.update(field(message, "message"))(entry.value.state) as
        | Step<unknown, unknown, unknown>
        | Rejected
      if (result === reject) return reject
      childStep(gathered, place, entry.value, result)
      return close(gathered, state)
    }
    if (config.update === undefined) return reject
    const gathered = open(state)
    const result = config.update(message, outputsOf(gathered.children))(gathered.own)
    if (result === reject) return reject
    ownStep(gathered, result)
    return close(gathered, state)
  }
  const empty: Slots = mapOwn(
    programs,
    (child): Slot => child._tag === "ChildById" ? HashMap.empty<unknown, Entry>() : Opt.none()
  )
  // A start tells each child it starts, once every child of the first state has its first commands.
  const begin = (step: Step<unknown, unknown>): Step<unknown, unknown> => {
    const gathered = opening(step.state, [...(step.commands ?? [])])
    const started = reconcile(gathered, Opt.none())
    if (tellers.length > 0) sync(gathered, Opt.none(), started, 0)
    return {
      state: { own: gathered.own, starts: gathered.starts, children: gathered.children },
      commands: gathered.commands
    }
  }
  // A child's keys, lifted under its instance. Only keys: a child's subscription is lifted where it starts.
  const liftedAt = keptByEntry((place, entry): ReadonlyArray<WrappedKey> =>
    Arr.map(
      childOf(place.name).program.subscriptions(entry.state) as ReadonlyArray<unknown>,
      wrapKey(place, entry.instance)
    )
  )
  const modelOf = keptByEntry((place, entry) => childOf(place.name).program.makeModel(entry.state))
  const outputOf = keptByEntry((place, entry) =>
    (childOf(place.name).program as unknown as Readonly<{ output: (state: unknown) => unknown }>).output(entry.state)
  )
  const there = (place: Place, entry: Opt.Option<Entry>, what: "model" | "output" | "instance"): Entry =>
    Opt.getOrThrowWith(entry, () => defectAt(place, `The ${what} of "${place.name}", which is not in this state`))
  // A child's model or output, or the number of its instance, read from the children of `slots`: a value for a child
  // that is always there, and for a listed id, an `Option` for a child alone that may not be there.
  const readAt = (
    slots: Slots,
    name: string,
    what: "model" | "output" | "instance",
    read: (place: Place, entry: Entry) => unknown
  ) =>
    childOf(name)._tag === "ChildById"
      ? (id: unknown) => read({ name, id }, there({ name, id }, entryAt(slots, { name, id }), what))
      : childOf(name).there === "always"
      ? () =>
        read({ name, id: undefined }, there({ name, id: undefined }, entryAt(slots, { name, id: undefined }), what))
      : () => {
        const entry = entryAt(slots, { name, id: undefined })
        return Opt.isSome(entry) ? Opt.some(read({ name, id: undefined }, entry.value)) : Opt.none()
      }
  const instanceOf = (_: Place, entry: Entry) => entry.instance
  const readable = Arr.filter(
    names,
    (name) => typeof (childOf(name).program as Readonly<{ output?: unknown }>).output === "function"
  )
  // The outputs of the children of `slots`, which are replaced and never changed: a read is of the children as they
  // were when the parent's function was called, whenever it reads.
  const outputsOf = (slots: Slots): unknown =>
    Object.fromEntries(Arr.map(readable, (name) => [name, { output: readAt(slots, name, "output", outputOf) }]))
  const modelsFor = (state: unknown): unknown => {
    const slots = (state as Kept<unknown, Slots>).children
    return mapOwn(programs, (_, name) =>
      Object.assign(readAt(slots, name, "model", modelOf), {
        instance: readAt(slots, name, "instance", instanceOf),
        ...(Arr.contains(readable, name) ? { output: readAt(slots, name, "output", outputOf) } : {})
      }))
  }
  const ownOf = (state: unknown) => (state as Kept<unknown, unknown>).own
  const ownExternal = config.external
  const ownOutput = config.output
  // The state that a start makes, where each state given stands in place of its child's first state: the children are
  // told only once they are in place, so that each was last told what the own state gives, as in a state the program
  // made.
  const placer: Placer = (own, states) => {
    const gathered = opening(own, [])
    const started = reconcile(gathered, Opt.none())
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
    if (tellers.length > 0) sync(gathered, Opt.none(), started, 0)
    if (!Object.is(gathered.own, own)) {
      throw new Error("stateOf: a handler of onEvent gives another own state, in answer to what a child is told")
    }
    return { own: gathered.own, starts: gathered.starts, children: gathered.children }
  }
  const init = typeof given === "function" ? fromFlags(given, begin) : begin(given)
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
    subscriptions: (state: unknown) => {
      const whole = state as Kept<unknown, Slots>
      const own = config.subscriptions?.(whole.own, outputsOf(whole.children)) ?? none
      // The own keys first, then each child's, in the order the children are declared: a thousand children list a
      // thousand keys on every change of state, each made once for each state of its child.
      const keys: Array<unknown> = [...own]
      const listen = (place: Place, entry: Entry) => {
        for (const key of liftedAt(place, entry)) keys.push(key)
      }
      for (const name of names) {
        const slot = whole.children[name] as Slot
        const { listening } = childOf(name)
        if (!isById(name)) {
          if (Opt.isSome(slot as Opt.Option<Entry>) && (listening === undefined || listening(whole.own) === true)) {
            listen({ name, id: undefined }, (slot as Opt.Some<Entry>).value)
          }
        } else if (listening === undefined) {
          for (const [id, entry] of slot as HashMap.HashMap<unknown, Entry>) listen({ name, id }, entry)
        } else {
          // One lookup for each id listed: a child that is not listed is not visited. An id listed twice lists its keys
          // twice, which the run counts once.
          for (const id of listening(whole.own) as Iterable<unknown>) {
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
    makeModel: (state: unknown) => config.makeModel(ownOf(state), modelsFor(state)),
    // Only where the program has external messages, as `Program` writes it.
    ...(ownExternal === undefined ? {} : {
      external: (message: unknown) => (state: unknown) => {
        const gathered = open(state)
        ownStep(gathered, ownExternal(message, outputsOf(gathered.children))(gathered.own))
        return close(gathered, state)
      }
    }),
    // Only where the program names an output, as `Program` writes it.
    ...(ownOutput === undefined ? {} : {
      output: (state: unknown) => ownOutput(ownOf(state), outputsOf((state as Kept<unknown, Slots>).children))
    }),
    [statesKey]: placer,
    [childrenKey]: mapOwn(programs, (child): ChildSaid => ({
      program: child.program,
      listed: (own) => {
        if (child._tag === "ChildById") {
          return Array.from(
            (child.listed as (own: unknown) => Iterable<unknown>)(own),
            (item) => [child.flagged === true ? (item as readonly [unknown, unknown])[0] : item, undefined] as const
          )
        }
        const from = (child.from as (own: unknown) => Opt.Option<unknown>)(own)
        return Opt.isSome(from) ? [[undefined, child.key?.(own)]] : []
      }
    }))
  }
}

/**
 * What a program declares of itself, by name, for `program`: its state, and its own messages, commands, events,
 * external messages, flags, output and keys. Its model may be named too: a model named is checked, and one not named is
 * inferred.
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
  /** What its view draws. Inferred from `makeModel` when it is not named. */
  model?: unknown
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
 * Naming the types first lets `update`, `makeModel` and the rest be typed without annotations. The types also say
 * the program's own messages, commands, events, external messages, flags and keys. A type that the program does not
 * name is a type that the program does not have: a program that names no messages has no `update`, and a step that
 * raises an event that the program does not name does not compile. The model may be named too. A model that is named
 * is checked, and a model that is not named is inferred. The services are never named: they are inferred.
 *
 * A child is any program. A parent declares its children with `child`, `childWhen` and `childById`, in the call of
 * `withChildren`, before `make`, and their options take the parent's own state from it. The parent's own state
 * says which children are there, and the library keeps them. A parent and its children talk only through events,
 * external messages and outputs: a parent is given no child's state. The parent's messages, commands and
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
 * const counter = program<{ state: State; model: Model; message: Message }>().make({
 *   init: { state: { count: 0 } },
 *   update,
 *   makeModel: (state) => ({ count: state.count, increment: 'Increment' }),
 * })
 * ```
 *
 * @example
 * ```ts
 * const app = program<{ state: State }>().withChildren({ Clock: child(clock) }).make({
 *   init: { state: {} },
 *   makeModel: (state, children) => ({ clock: children.Clock() }),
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
type Named<T, K extends "model", Inferred> = T extends { readonly [P in K]: infer V } ? V : Inferred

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
   *   makeModel: (state, children) => ({ clock: children.Clock() }),
   * })
   * ```
   *
   * @see The guide, "Composition".
   */
  readonly withChildren: DeclareChildren<T>
  /**
   * Makes a program without children from its pieces.
   *
   * A model named in `program` is checked against `makeModel`, and a model not named is inferred from it. `update`
   * may reject the program's own messages, as any `update` does. `external` never rejects. The program's commands need
   * the services of its `runCommand`, and its subscriptions the services of its `listen`. Nothing names these
   * services: they are inferred.
   *
   * `update`, `external`, `output`, `runCommand`, and `subscriptions` with `listen`, are each there exactly where
   * `program` names their type: `message`, `external`, `output`, `command` and `key`. Where it names none, the
   * compiler says that the piece does not exist: name the type in `program`, or leave the piece out.
   *
   * @param config - Its `init` and `makeModel`, and its `update`, `external`, `output`, `runCommand`, `subscriptions`
   * and `listen` where it has them.
   * @returns The program, which runs alone or as a child of another.
   *
   * @example
   * ```ts
   * const form = make({
   *   init: { state: { name: '' } },
   *   update: (message) => () => ({ state: { name: message.value } }),
   *   makeModel: (state) => ({ name: state.name, typed: { _tag: 'NameTyped' } as const }),
   * })
   * ```
   *
   * @see The guide, "Anatomy of a program".
   */
  readonly make: MakeProgram<T>
}

/** When a child's subscriptions run, among the states where it is there. Without it, in all of them. */
type Listening<State> = Readonly<{ listening?: (state: State) => boolean }>

// What a child is told in a state: an external message of its own, and nothing for a child that has none. A
// conditional type, which the compiler resolves before it types the function: as a function type alone, a literal
// that the function returns loses its tag (`_tag: string`), and needs `as const`.
/**
 * What a child is told from its parent's state, for a child with external messages. Without it, only what a step lists
 * in `tell`.
 */
type Telling<State, P> = [ExternalOf<P>] extends [never] ? unknown : Readonly<{
  /**
   * What the child is told in a state where it is there, an external message of its own: as it starts, and again only
   * where it gives another value, by `Equal`, than the one it last told the child, apart from what a step lists in
   * `tell`. One value for all the children of the declaration.
   */
  tell?: (state: State) => ExternalOf<P>
}>

// A child with flags is declared with them. In the options, and not on the program: inferred from `P & …`, `P` would
// be the program less the members TypeScript matches, which loses the name `Program<…>` in a consumer's declarations.
// Their flags are given by an option of its own in each form, and not by the type of what one option returns: flags
// may be an `Option` themselves.
type AlwaysOptions<State, P> = [FlagsOf<P>] extends [never] ? [
    options?:
      & Readonly<{
        /** A value from the parent's state: another value, by `Equal`, starts the child again. */
        key?: (state: State) => unknown
      }>
      & Listening<State>
      & Telling<State, P>
  ]
  : [
    options:
      & Readonly<{
        /** The child's flags in each state where it is there: it starts from those of the state that it starts in. */
        flags: (state: State) => FlagsOf<P>
        /** Who the child is, from the parent's state: another value, by `Equal`, starts it again. */
        key: (state: State) => unknown
      }>
      & Listening<State>
      & Telling<State, P>
  ]

/** The states where a child that may not be there is there, and what it starts from. */
type WhenOptions<State, P> =
  & ([FlagsOf<P>] extends [never] ? Readonly<{
      /** Whether the child is there in a state. */
      there: (state: State) => boolean
      /**
       * A value from the parent's state, in a state where the child is there: another value, by `Equal`, starts the
       * child again.
       */
      key?: (state: State) => unknown
    }>
    : Readonly<{
      /**
       * The child's flags in each state where it is there, and `None` in the others: it starts from those of the state
       * that it starts in.
       */
      there: (state: State) => Opt.Option<FlagsOf<P>>
      /**
       * Who the child is, from the parent's state, in a state where the child is there: another value, by `Equal`,
       * starts it again, from its flags then.
       */
      key: (state: State) => unknown
    }>)
  & Listening<State>
  & Telling<State, P>

// `Id` is inferred from `ids` or `flags` alone, in whatever order the options are written: no option takes it as a
// parameter, which would fix it at the first one that the compiler types.
/** The ids of the children that are there, and those that listen. */
type ByIdOptions<State, Id, P> = [FlagsOf<P>] extends [never] ? Readonly<{
    /** The ids of the children that are there. */
    ids: (state: State) => Iterable<Id>
    /** The ids of the children that listen, among those that are there. Without it, every child does. */
    listening?: (state: State) => Iterable<NoInfer<Id>>
  }>
  : Readonly<{
    /** The ids of the children that are there, each with its flags: it starts from those of the state it starts in. */
    flags: (state: State) => Iterable<readonly [Id, FlagsOf<P>]>
    /** The ids of the children that listen, among those that are there. Without it, every child does. */
    listening?: (state: State) => Iterable<NoInfer<Id>>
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
export type DeclareChild = <State, P extends AnyProgram>(
  program: P,
  ...options: AlwaysOptions<State, P>
) => Child<State, P, "always">

/**
 * The type of `childWhen`.
 *
 * @group Types of the signatures
 * @see The guide, "Composition".
 */
export type DeclareChildWhen = <State, P extends AnyProgram>(
  program: P,
  options: WhenOptions<State, P>
) => Child<State, P, "sometimes">

// `Id` is inferred from the options alone, never from the type a child is expected to have: in the call of
// `withChildren`, that is the `any` of `Children`. An annotation of a child declared apart gives no `Id` either:
// literals that it would have kept are widened, and refused against it.
/**
 * The type of `childById`.
 *
 * @group Types of the signatures
 * @see The guide, "Composition".
 */
export type DeclareChildById = <State, P extends AnyProgram, Id>(
  program: P,
  options: ByIdOptions<State, Id, P> & Telling<State, P>
) => ChildById<State, NoInfer<Id>, P>

/**
 * Declares a child alone that is always there, for `withChildren`.
 *
 * - `child(program)` is there in every state of its parent, and so is `child(program, { key })`, which starts again
 *   where `key` gives another value, compared with `Equal`.
 * - A child with flags starts from them: `child(program, { flags, key })`, where `flags` gives its flags in each state,
 *   and `key` says who it is. Other flags alone leave it as it is, and another key starts it again, from the flags of
 *   that state. It does not compile without its `key`. One that never starts again gives a constant.
 * - `listening` says in which states its subscriptions run. Without it, they run in every state.
 * - `tell` gives, from a state of the parent where the child is there, an external message that the child is told: as
 *   it starts, in the first state too, and after a step of the parent's own only where it gives another value, by
 *   `Equal`, than the one it last told the child, apart from what a step lists in `tell`. It does not compile for a
 *   child without external messages, nor for a message that is not one of the child's.
 *
 * Its options are functions of the parent's own state, which they take from `withChildren` where the child is declared
 * in its call. A child declared apart from it annotates that state, `(state: Own) => …`: without it, the state is
 * `unknown`, and an option that reads it does not compile. `withChildren` refuses a child declared for another state.
 *
 * A program with flags is declared with `flags`, and one without flags is declared without them: `child` does not
 * compile otherwise. A child that may not be there is declared with `childWhen`: `child` does not compile with
 * `there`. Nor does it compile for a type parameter, as `P` in `<P extends AnyProgram>(p: P) => …`: a function over
 * any program is an overload, whose body declares a program of `unknown` types.
 *
 * @param program - The child.
 * @param options - What it starts from, when it listens and what it is told: functions of the parent's own state.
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
    flags?: (state: unknown) => unknown
    key?: (state: unknown) => unknown
    listening?: (state: unknown) => boolean
    tell?: (state: unknown) => unknown
  }> = {}
) => {
  const { flags, key, listening, tell } = options
  return declare(Child, {
    _tag: "Child",
    program,
    there: "always",
    from: flags === undefined ? () => present : (state: unknown) => Opt.some(flags(state)),
    ...(key === undefined ? {} : { key }),
    ...(listening === undefined ? {} : { listening }),
    ...(tell === undefined ? {} : { tell })
  })
}) as never

/**
 * Declares a child alone that may not be there, for `withChildren`: its model, its instance and its output are an
 * `Option`.
 *
 * - `childWhen(program, { there })` is there in the states where `there` holds, and `key` may be given beside it,
 *   as `child` takes it.
 * - A child with flags is there where `there` gives `Some` of its flags, and `key` says who it is, as `child` takes it:
 *   the page of the course that a route names has the route for its key.
 * - `listening` says in which states its subscriptions run. Without it, they run whenever the child is there.
 * - `tell` is that of `child`.
 *
 * It takes `there`, and does not compile without it, nor with `flags`. Its options take the parent's state as those
 * of `child` do, and the program is checked as `child` checks it.
 *
 * @param program - The child.
 * @param options - When the child is there, what it starts from, when it listens and what it is told: functions of
 * the parent's own state.
 * @returns The child, for `withChildren`.
 *
 * @example
 * ```ts
 * About: childWhen(about, { there: (state) => state.aboutIsOpen }),
 * Course: childWhen(course, { there: (state) => state.course, key: (state) => state.course }),
 * ```
 *
 * @see The guide, "Composition".
 */
export const childWhen: DeclareChildWhen = ((
  program: AnyProgram,
  options: Readonly<{
    there: (state: unknown) => boolean | Opt.Option<unknown>
    key?: (state: unknown) => unknown
    listening?: (state: unknown) => boolean
    tell?: (state: unknown) => unknown
  }>
) => {
  const { key, listening, tell, there } = options
  return declare(Child, {
    _tag: "Child",
    program,
    there: "sometimes",
    from: (state: unknown) => {
      // A program with flags gives them in `there`, an `Option`; one without gives a boolean.
      const given = there(state)
      return Opt.isOption(given) ? given : given ? present : Opt.none()
    },
    ...(key === undefined ? {} : { key }),
    ...(listening === undefined ? {} : { listening }),
    ...(tell === undefined ? {} : { tell })
  })
}) as never

/**
 * Declares children told apart by an id, such as the rows of a list, each with a state of its own, for
 * `withChildren`.
 *
 * - `ids` lists the ids of the children that are there. For a program with flags, `flags` lists each id with its
 *   flags. The id says who the child is, so it is no place in the list: other flags leave the child as it is, and it
 *   takes no `key`. What must change while it is there, its parent tells it.
 * - `listening` lists the ids of the children whose subscriptions run, among those that are there. Without it, they
 *   all run. An id that it lists and that is not there, or that it lists twice, is no defect.
 * - `children.Row(id)` is a row's model, and `forwardTo(dispatch, 'Row', id)` is the row's dispatch.
 * - Ids are compared by value, with `Equal`. An id that `ids` or `flags` lists twice is a defect, a
 *   `CompositionDefect`.
 * - A row removed, and listed again at the same id in a later step, is another instance, which starts again.
 * - `tell` gives one external message for all the children, which each is told as `child` says, in the order of
 *   the ids as `ids`, or `flags`, lists them. It takes no id.
 *
 * It takes `ids`, or `flags` for a program with flags, and does not compile without one, or with the other. The id
 * is the one they give, and `listening` lists no other, whatever the order of the options. Its options take the
 * parent's state as those of `child` do. The program is checked as `child` checks it, and `tell` too. Nor does it
 * compile for a type parameter, as `child` does not.
 *
 * @param program - The program of each child.
 * @param options - The ids of the children in a state, `listening`, the ids of those that listen, and `tell`, what
 * every child is told.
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
    ids?: (state: unknown) => Iterable<unknown>
    flags?: (state: unknown) => Iterable<readonly [unknown, unknown]>
    listening?: (state: unknown) => Iterable<unknown>
    tell?: (state: unknown) => unknown
  }>
) =>
  declare(ChildById, {
    _tag: "ChildById",
    program,
    listed: options.flags ?? options.ids,
    flagged: options.flags !== undefined,
    ...(options.listening === undefined ? {} : { listening: options.listening }),
    ...(options.tell === undefined ? {} : { tell: options.tell })
  })) as never

/**
 * The function of `program` that takes a parent's children, and gives its `make`.
 *
 * @group Types of the signatures
 * @see The guide, "Composition".
 */
export type DeclareChildren<T extends DeclaredTypes> = <C extends Children<Field<T, "state">>>(
  children: C
) => ParentMaker<T, C>

/**
 * What `withChildren` returns: the `make` of a parent of these children.
 *
 * @group Types of the signatures
 * @see The guide, "Composition".
 */
export interface ParentMaker<T extends DeclaredTypes, C extends Children<Field<T, "state">>> {
  /**
   * Makes the parent from its pieces, and from its children.
   *
   * - The parent's functions are given its own state alone. Its state is that state, and the children that the library
   *   keeps. `makeModel` is given the children's models too, and it alone: `update`, `external`, `onEvent`, `output`
   *   and `subscriptions` are given what each child declares as its `output`.
   * - A step of the parent's own lists in `tell` the external messages it gives its children, each by the child's name,
   *   with its id for children by id: another child, message or id does not compile. Each is given once the step is
   *   taken and its children are there, in order, to the instance that is there then: one that an earlier item of the
   *   same `tell` dropped or started again, through what its parent did with an event, is told nothing, and it is no
   *   defect.
   * - What the `tell` of a declaration gives is told before what the step lists, in the order of the names in
   *   `withChildren`, then of the ids, each child to its end, from the parent's state as it is at the child's turn. A
   *   child that an answer to it dropped or started again is told nothing of what the step lists. A child that a
   *   handler's step tells before its turn is first told what its declaration gives.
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
   * @param config - Its `init` and `makeModel`, and its `update`, `external`, `output`, `runCommand`,
   * `subscriptions`, `listen` and `onEvent` where it has them.
   * @returns The parent, which runs alone or as a child of another.
   *
   * @example
   * ```ts
   * withChildren({ Row: childById(row, { ids: (state) => state.ids }) }).make({
   *   init: { state: { ids: [] } },
   *   update: () => (state) => ({ state, tell: state.ids.map((id) => ({ _tag: 'Row', id, message: Cleared() })) }),
   *   makeModel: (state, children) => ({ rows: state.ids.map((id) => children.Row(id)) }),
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
 * `update`, `external`, `output`, `subscriptions` and `makeModel` take no `children`.
 *
 * @group Types of the signatures
 * @see The guide, "Anatomy of a program".
 */
export type MakeProgram<T extends DeclaredTypes> = <Model, Ran = never, Heard = never>(
  config: ProgramConfig<
    Field<T, "state">,
    Field<T, "message">,
    Field<T, "command">,
    Field<T, "event">,
    Named<T, "model", Model>,
    Ran,
    Heard,
    Field<T, "key">,
    Field<T, "external">,
    Field<T, "flags">,
    Field<T, "output">
  >
) => Program<
  Present<{
    state: Field<T, "state">
    model: Named<T, "model", Model>
    message: Field<T, "message">
    command: Field<T, "command">
    commandServices: RanServices<Ran>
    subscriptionServices: HeardServices<Heard>
    event: Field<T, "event">
    external: Field<T, "external">
    flags: Field<T, "flags">
    output: Field<T, "output">
    key: Field<T, "key">
  }>
>

/**
 * The function of `withChildren` that makes a parent from its pieces.
 *
 * @group Types of the signatures
 * @see The guide, "Composition".
 */
export type MakeParent<T extends DeclaredTypes, C extends Children<Field<T, "state">>> = <
  Model,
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
    Named<T, "model", Model>,
    Ran,
    Heard,
    Field<T, "key">,
    Field<T, "external">,
    Field<T, "flags">,
    Field<T, "output">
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
    model: Named<T, "model", Model>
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
// declaration of the program. `state`, `model` and `message` stay, `never` too (a program with no messages); `Extract`
// shows `Program` the fields it asks for, which a mapped type with `as` hides from it. Without it, the smoke test's
// consumer names 39 types of its programs as `never`.
type Present<T> = Extract<
  { [K in keyof T as K extends "state" | "model" | "message" ? K : [T[K]] extends [never] ? never : K]: T[K] },
  { state: unknown; model: unknown; message: unknown }
>
