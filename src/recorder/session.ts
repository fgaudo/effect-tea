import type { ExternalOf, FlagsOf, FlagsOption, MessageOf, StateOf } from "../program.ts"

/** What a message came to in the run: `Died` is the one that `update`, or `external`, threw on. */
type Outcome = "Applied" | "Ignored" | "Died"

/** Who sent a message to `update`, by a place and a name, never by a value. */
type Sender =
  | { readonly _tag: "Dispatch" }
  | {
    readonly _tag: "Command"
    /** The step that decided the command: 0 is the first step of the program, and n the step of the nth message. */
    readonly step: number
    /** Its place among the commands of that step. */
    readonly at: number
    /** Its tags, as `Save`, or `Page › Load` for the command of a child. */
    readonly tags: string
  }
  | {
    readonly _tag: "Subscription"
    /** The place of its key in what `subscriptions` gives for the state. */
    readonly at: number
    /** The tags of its key. */
    readonly tags: string
  }

type SessionStep<Message, External> =
  | { readonly message: Message; readonly origin: Sender; readonly outcome: Outcome }
  | ([External] extends [never] ? never
    : { readonly message: External; readonly origin: { readonly _tag: "Parent" }; readonly outcome: Outcome })

type Steps<P> = { readonly steps: ReadonlyArray<SessionStep<MessageOf<P>, ExternalOf<P>>> }

/** A session that holds every message of the run. `state` tells it from the other, which would pass for it without. */
type FromStart<P> = Steps<P> & FlagsOption<FlagsOf<P>> & { readonly state?: never }

/** A session that begins at a later state of the run, or at the first one that another `init` gave. */
type FromState<P> = Steps<P> & { readonly state: StateOf<P> }

/**
 * What a run was given, as data: the messages of the program `P`, in order, each with who sent it and what it came to.
 *
 * It is one of two:
 *
 * - `{ steps }`, with the `flags` of a program that has them, where it holds every message of the run;
 * - `{ state, steps }`, where it begins at a later state, since the run passed the `limit` of `record`, or where the
 *   program was started from another `init` than its own.
 *
 * Each step has the `message`, its `origin` and its `outcome`. An origin is `Dispatch`, `Parent` for what the program
 * was told, `Command` for an answer, or `Subscription`. It names a command or a key by its place and its tags, never by
 * its data. An answer to a command decided before the `state` that a session begins at has the `step` 0. An outcome is
 * `Applied`, `Ignored`, or `Died` for the message that `update`, or `external`, threw on.
 *
 * A session holds what users typed, in its messages, its flags and its state.
 *
 * @example
 * ```ts
 * const clicks = (session: Session<typeof app>) =>
 *   session.steps.filter(({ origin }) => origin._tag === 'Dispatch').length
 * ```
 *
 * @see The guide, "Recording a run".
 */
export type Session<P> = FromStart<P> | FromState<P>

/** A session of any program, as the recorder, the replay and the codec read it. */
export type AnySession = Readonly<{
  flags?: unknown
  state?: unknown
  steps: ReadonlyArray<AnyStep>
}>

export type AnyStep = Readonly<{
  message: unknown
  origin: Sender | Readonly<{ _tag: "Parent" }>
  outcome: Outcome
}>
