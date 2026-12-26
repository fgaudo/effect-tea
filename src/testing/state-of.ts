import type * as HashMap from "effect/HashMap"
import type * as Opt from "effect/Option"
import { type Instance, type Kept, type Placer, statesKey } from "../compose.ts"
import type { InputOf } from "../program.ts"
import type { Step } from "../update.ts"

/**
 * What a test gives `stateOf` for a parent's children, by name: the state of a child alone, and the ids and states of
 * children by id. A child that is given no state is as it starts.
 */
type StatesOf<Children> = {
  readonly [K in keyof Children]?: Children[K] extends HashMap.HashMap<infer Id, Instance<infer State>>
    ? Iterable<readonly [Id, State]>
    : Children[K] extends Opt.Option<Instance<infer State>> ? State
    : never
}

/**
 * A state of a parent, for a test: the parent's own state, with the children it lists, each in the state given for it.
 *
 * - Each child that the own state lists is started as the parent's `init` starts it, with the state given for it in
 *   place of its first state. A child that is given no state is as it starts. The commands of these starts are not
 *   run, and not given.
 * - Its instances are numbered as a start numbers them, from 1 in the order of the starts, whatever run would have
 *   reached that state.
 * - A state given for a child that the own state does not list is an error.
 * - A state given under a name that is no child's is an error, and so is a program without children, whose state is
 *   its own.
 * - For a parent of parents, the state of a child that is a parent is itself made with `stateOf`.
 * - A parent that names an `input` is given as `standalone` makes it, with its value beside its own state:
 *   `stateOf(standalone(course), { input, state })`. For a child, give the `state` of the result. The children that
 *   such a child has are then those that it lists under the value that this state gives it.
 *
 * @param program - The parent, made with `withChildren`.
 * @param own - The parent's own state.
 * @param states - The states of its children, by name.
 * @returns The parent's whole state, for its `update`, its `makeViewModel` and the testing tools.
 *
 * @example
 * ```ts
 * const state = stateOf(app, { about: Opt.none() }, { Clock: { maybeNow: Opt.none(), format: 'Iso' } })
 * ```
 *
 * @see The guide, "Testing".
 */
export const stateOf: {
  <Own, Children, Input>(
    program: Readonly<
      { init: (flags: any) => Step<Readonly<{ input: Input; state: Kept<Own, Children> }>, any> }
    >,
    own: Readonly<{ input: NoInfer<Input>; state: NoInfer<Own> }>,
    states?: StatesOf<Children>
  ): Readonly<{ input: Input; state: Kept<Own, Children> }>
  <P, Own, Children>(
    program:
      & P
      & Readonly<{ init: Step<Kept<Own, Children>, any> | ((flags: any) => Step<Kept<Own, Children>, any>) }>
      & ([InputOf<P>] extends [never] ? unknown : never),
    own: Own,
    states?: StatesOf<Children>
  ): Kept<Own, Children>
} = (program: unknown, own: unknown, states: unknown = {}): never => {
  const place = (program as Readonly<{ [statesKey]?: Placer }>)[statesKey]
  if (place === undefined) throw new Error("stateOf: a program without children, whose state is its own")
  return place(own, states as Readonly<Record<string, unknown>>) as never
}
