// A program that reads a value of its parent, made into one that reads none, for whoever starts it with no parent of the
// library's: the value is kept beside its state, and another is an external message. So a run, and a tool, know nothing
// of a value, and a state is still made only from a message.
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import { childrenKey, type Placer, type Settle, settleKey, startUnder, statesKey } from "./compose.ts"
import type {
  AnyProgram,
  CommandOf,
  CommandServicesOf,
  EventOf,
  ExternalOf,
  FlagsOf,
  InputOf,
  KeyOf,
  MessageOf,
  OutputOf,
  Program,
  StateOf,
  SubscriptionServicesOf,
  ViewModelOf
} from "./program.ts"
import { insideKey, madeKey, type Recorder, recorderKey } from "./recording.ts"
import { reject, type Rejected, type Step } from "./update.ts"

/**
 * The type of what `standalone` gives: the program `P`, with the value that it reads in its state, in its flags and in
 * an external message.
 *
 * @example
 * ```ts
 * type State = StateOf<Standalone<typeof stopwatch>> // { input: Lock, state: … }
 * ```
 *
 * @see The guide, "Running".
 */
export type Standalone<P> =
  & {
    /** The program that it was made of, for the types of the recorder alone: no program is there to read. */
    readonly "~@fgaudo/effect-tea/Program/inside": P
  }
  & Program<{
    state: Readonly<{ input: InputOf<P>; state: StateOf<P> }>
    viewModel: ViewModelOf<P>
    message: MessageOf<P>
    command: CommandOf<P>
    commandServices: CommandServicesOf<P>
    subscriptionServices: SubscriptionServicesOf<P>
    event: EventOf<P>
    external: ExternalOf<P> | Readonly<{ _tag: "InputChanged"; input: InputOf<P> }>
    flags: Readonly<{ input: InputOf<P> }> & ([FlagsOf<P>] extends [never] ? unknown : Readonly<{ flags: FlagsOf<P> }>)
    output: OutputOf<P>
    key: KeyOf<P>
  }>

// The constraint of `P`, and not `P & Readable<P>` as the type of the parameter: inferred from an intersection, `P` loses
// the name `Program<…>` in a consumer's declarations. The smoke test's `hallAlone` holds it.
/** A program that reads, whose own external messages leave the name of the library's. */
type Readable<P> =
  & ([InputOf<P>] extends [never] ? never : unknown)
  & ([Extract<ExternalOf<P>, { readonly _tag: "InputChanged" }>] extends [never] ? unknown
    : { readonly "an external message takes the name of the library's": "InputChanged" })

type AnyStep = Step<unknown, unknown, unknown>
type Whole = Readonly<{ input: unknown; state: unknown }>
type Reading = Readonly<{
  update: (message: unknown, input: unknown) => (state: unknown) => AnyStep | Rejected
  external?: (message: unknown, input: unknown) => (state: unknown) => AnyStep
  subscriptions: (state: unknown, input: unknown) => ReadonlyArray<unknown>
  makeViewModel: (state: unknown, input: unknown) => unknown
  output?: (state: unknown, input: unknown) => unknown
  runCommand?: unknown
  listen?: unknown
  [settleKey]?: Settle
  [statesKey]?: Placer
  [childrenKey]?: unknown
  [madeKey]?: unknown
  [recorderKey]?: Recorder
}>

const isInput = (message: unknown): message is Readonly<{ input: unknown }> =>
  typeof message === "object" && message !== null && "_tag" in message && message._tag === "InputChanged"

// The `init` of a program that stands alone. Apart from `standalone`, whose other closures live as long as a run, and
// would keep the program with it, and so a first step that a program starts elsewhere from.
const startsOf = (program: AnyProgram) => ({ flags, input }: Readonly<{ input: unknown; flags?: unknown }>) => {
  const { commands = [], state } = startUnder(program, flags, input)
  return { state: { input, state }, commands }
}

/**
 * Makes a program that reads a value of its parent into one that reads nothing, to start it, or to give it to a testing
 * tool, where no parent gives it that value.
 *
 * - Its flags are `{ input }`, the first value, and `{ input, flags }` where the program has flags.
 * - Its state is `{ input, state }`: the value, and the state of the program.
 * - Another value is an external message, `{ _tag: 'InputChanged', input }`. It is told by the `tell` of what `start`
 *   gives, or of a tool, and `external` answers it. One equal to the value of the state, by `Equal`, leaves the very
 *   same state.
 * - Its view model, messages, commands, events, output and keys are those of the program.
 * - It is recorded where the program given is one that `record` gave.
 *
 * It does not compile for a program that names no `input`, which is started as it is, nor for one with an external
 * message of its own named `InputChanged`.
 *
 * @param program - A program that names an `input`.
 * @returns The program to start, or to give to a tool.
 *
 * @example
 * ```ts
 * const { app, run, tell } = start(standalone(stopwatch), { flags: { input: Lock.Unlocked() }, onEvent: remove })
 * tell({ _tag: 'InputChanged', input: Lock.Locked() })
 * ```
 *
 * @see The guide, "Running".
 * @see The guide, "Testing".
 */
export const standalone = <P extends AnyProgram & Readable<P>>(program: P): Standalone<P> => {
  const {
    [childrenKey]: children,
    external,
    listen,
    [madeKey]: made,
    makeViewModel,
    output,
    [recorderKey]: recorder,
    runCommand,
    [settleKey]: settle,
    [statesKey]: place,
    subscriptions,
    update
  } = program as unknown as Reading
  // The very same state where the program's own is.
  const after = (whole: Whole, step: AnyStep): AnyStep => ({
    ...step,
    state: Object.is(step.state, whole.state) ? whole : { input: whole.input, state: step.state }
  })
  const init = startsOf(program)
  return {
    init,
    // Not of a program started elsewhere, `{ ...program, init }`: a recorder then begins at the state that it gave.
    ...(program.init === made ? { [madeKey]: init } : {}),
    // Whoever starts it, `start`, a bridge or a tool, then records it, whichever of the two was asked for first.
    ...(recorder === undefined ? {} : { [recorderKey]: recorder }),
    // Its children alone: its `init` may hold a first step that nothing else holds.
    [insideKey]: children === undefined ? {} : { [childrenKey]: children },
    update: (message: unknown) => (whole: Whole) => {
      const step = update(message, whole.input)(whole.state)
      return step === reject ? reject : after(whole, step)
    },
    external: (message: unknown) => (whole: Whole): AnyStep => {
      if (!isInput(message)) {
        // There through the types: a program without external messages of its own is told the library's alone.
        return after(whole, (external as NonNullable<typeof external>)(message, whole.input)(whole.state))
      }
      const { input } = message
      if (Equal.equals(input, whole.input)) return { state: whole }
      const step: AnyStep = settle === undefined
        ? { state: whole.state }
        : settle(Opt.some(whole.input), input)(whole.state)
      return { ...step, state: { input, state: step.state } }
    },
    subscriptions: ({ input, state }: Whole) => subscriptions(state, input),
    makeViewModel: ({ input, state }: Whole) => makeViewModel(state, input),
    ...(output === undefined ? {} : { output: ({ input, state }: Whole) => output(state, input) }),
    ...(runCommand === undefined ? {} : { runCommand }),
    ...(listen === undefined ? {} : { listen }),
    ...(place === undefined ? {} : {
      [statesKey]: ({ input, state }: Whole, states: Parameters<Placer>[1]) => ({
        input,
        state: place(state, states, input)
      })
    })
  } as never
}
