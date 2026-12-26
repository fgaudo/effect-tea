import type { ExternalOf, FlagsOf, FlagsOption, InputOf, MessageOf, StateOf } from "../program.ts"
import type { Standalone } from "../standalone.ts"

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

/** A session that holds every message of the run. */
type FromStart<P> = { readonly _tag: "FromStart" } & FlagsOption<FlagsOf<P>> & Steps<P>

/** A session that begins at a later state of the run, or at the first one that another `init` gave. */
type FromState<P> = { readonly _tag: "FromState"; readonly state: StateOf<P> } & Steps<P>

/** The program that is started of `P`: one that reads a value is started as `standalone` makes it. */
type Alone<P> = [InputOf<P>] extends [never] ? P : Standalone<P>

/**
 * What a run was given, as data: the messages of the program `P`, in order, each with who sent it and what it came to.
 *
 * It is one of two:
 *
 * - `{ _tag: 'FromStart', steps }`, with the `flags` of a program that has them, where it holds every message of the
 *   run;
 * - `{ _tag: 'FromState', state, steps }`, where it begins at a later state, since the run passed the `limit` of
 *   `record`, or where the program was started from another `init` than its own.
 *
 * Each step has the `message`, its `origin` and its `outcome`. An origin is `Dispatch`, `Parent` for what the program
 * was told, `Command` for an answer, or `Subscription`. It names a command or a key by its place and its tags, never by
 * its data. An answer to a command decided before the `state` that a session begins at has the `step` 0 and the `at` 0.
 * An outcome is `Applied`, `Ignored`, or `Died` for the message that `update`, or `external`, threw on.
 *
 * A program that names an `input` is started as `standalone` makes it, and its sessions are of that program: the value
 * that a session begins with is in its `flags` or in its `state`, and another is a message that it was told,
 * `InputChanged`.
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
export type Session<P> = FromStart<Alone<P>> | FromState<Alone<P>>

/** What a session of any program begins with. */
export type AnyBeginning =
  | Readonly<{ _tag: "FromStart"; flags?: unknown }>
  | Readonly<{ _tag: "FromState"; state: unknown }>

/** A session of any program, as the recorder and the replay read it. */
export type AnySession = AnyBeginning & Readonly<{ steps: ReadonlyArray<AnyStep> }>

export type AnyStep = Readonly<{
  message: unknown
  origin: Sender | Readonly<{ _tag: "Parent" }>
  outcome: Outcome
}>
