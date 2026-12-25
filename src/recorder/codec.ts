import * as Effect from "effect/Effect"
import type * as HashMap from "effect/HashMap"
import type * as Opt from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Schema from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaParser from "effect/SchemaParser"
import type { Instance, Kept } from "../compose.ts"
import type { AnyProgram, ExternalOf, FlagsOf, MessageOf, StateOf } from "../program.ts"
import type { Session } from "./session.ts"

// A schema gives what the program takes, and takes all that the program gives, its optional fields too, down to the
// message of each child. A `Codec` is covariant, so the second is asked apart: a message left out would throw as the
// session of a crash is written, and the `instance` of a child's message, which is optional, would be lost.
type Whole<T, S> = [T] extends [S] ? [Full<S>] extends [Full<T>] ? unknown : Partly<T> : Partly<T>
type Full<T> = T extends { readonly _tag: unknown } ? { [K in keyof T]-?: K extends "message" ? Full<T[K]> : T[K] } : T
type Partly<T> = { readonly "a schema of every value, with its optional fields": T }

// The same of a state. That of a parent is asked piece by piece, its own state and that of each child, since the `key`
// of an instance is `unknown`, which no schema but `Schema.Unknown` takes whole. That one is refused: it writes only what
// is JSON already, and so throws on the `undefined` of a child with no flags as the session of a crash is written.
type WholeState<T, S> = [Covers<T, S>] extends [true] ? unknown
  : { readonly "a schema of every value of the state, and of the `key` of each child": T }
type Covers<T, S> = T extends Kept<infer Own, infer Children>
  ? S extends { readonly own: infer SOwn; readonly children: infer SChildren } ? false extends
      | Covered<Own, SOwn>
      | { [K in keyof Children]: K extends keyof SChildren ? CoversChild<Children[K], SChildren[K]> : false }[
        keyof Children
      ] ? false
    : true
  : false
  : Covered<T, S>
type Covered<T, S> = [T] extends [S] ? true : false
type CoversChild<T, S> = T extends HashMap.HashMap<any, Instance<infer State>>
  ? S extends HashMap.HashMap<any, infer SInstance> ? CoversInstance<State, SInstance> : false
  : T extends Opt.Option<Instance<infer State>>
    ? S extends Opt.Option<infer SInstance> ? CoversInstance<State, SInstance> : false
  : false
type CoversInstance<T, S> = S extends { readonly key: infer SKey; readonly state: infer SState }
  ? unknown extends SKey ? false : Covers<T, SState>
  : false

type Schemas<P, Message, External, Flags> =
  & {
    /** The messages that `update` takes, a child's as its parent wraps them, with their `instance`. */
    readonly message: Schema.Codec<Message, any> & Whole<MessageOf<P>, Message>
  }
  & ([ExternalOf<P>] extends [never] ? object : {
    /** The messages that `external` takes. */
    readonly external: Schema.Codec<External, any> & Whole<ExternalOf<P>, External>
  })
  & ([FlagsOf<P>] extends [never] ? object : {
    /** The flags. */
    readonly flags: Schema.Codec<Flags, any> & Whole<FlagsOf<P>, Flags>
  })

type AnySchemas = Readonly<{ message: AnyCodec; external?: AnyCodec; flags?: AnyCodec; state?: AnyCodec }>
type AnyCodec = Schema.Codec<unknown, unknown>

// The format of the JSON that this version writes. A change of what a session says raises it.
const format = 1

/**
 * The codec that writes the sessions of a program as JSON, and reads them, made of the schemas of its messages, of its
 * external messages, of its flags and of its state.
 *
 * It is a `Schema.Codec`: write with `Schema.encodeSync`, and read with `Schema.decodeUnknownSync`.
 *
 * - `state` may be left out. The codec then takes no session that begins at a state, as one past the `limit` of
 *   `record` does.
 * - The state of a parent is of the shape of `Kept` and `Instance`: `Schema.Struct({ own, starts, children })`, where a
 *   child alone is a `Schema.Option`, and children by id a `Schema.HashMap`, of
 *   `Schema.Struct({ instance, key, state })`. The `key` is `Schema.Undefined` for a child with neither flags nor a
 *   `key`, and the schema of its flags, or of its `key`, for another.
 * - The types refuse a schema that leaves out a message, a field of a message, or a case of the state, and
 *   `Schema.Unknown` for a `key`.
 * - A field that no schema names is an error, as a session is written and as it is read, and so is a session that
 *   another version of the package wrote in another format.
 *
 * What users typed is in the messages, the flags and the state: hide it in the session, before it is written.
 *
 * @param program - The program, which gives the types alone.
 * @param schemas - `message`, with `external` and `flags` where the program has them, and `state`.
 * @returns The codec between a session and its JSON.
 *
 * @example
 * ```ts
 * const codec = sessionCodec(counter, {
 *   message: Schema.Literals(['Increment', 'Decrement']),
 *   state: Schema.Struct({ count: Schema.Int })
 * })
 * const json = JSON.stringify(Schema.encodeSync(codec)(session))
 * const read = Schema.decodeUnknownSync(codec)(JSON.parse(json))
 * ```
 *
 * @see The guide, "Recording a run".
 */
export function sessionCodec<
  P extends AnyProgram,
  Message extends MessageOf<P>,
  State extends StateOf<P>,
  External extends ExternalOf<P> = never,
  Flags extends FlagsOf<P> = never
>(
  program: P,
  schemas: Schemas<P, Message, External, Flags> & {
    /** The state: the whole one of a parent, its children's included. */
    readonly state: Schema.Codec<State, any> & WholeState<StateOf<P>, State>
  }
): Schema.Codec<Session<P>, Schema.Json>
export function sessionCodec<
  P extends AnyProgram,
  Message extends MessageOf<P>,
  External extends ExternalOf<P> = never,
  Flags extends FlagsOf<P> = never
>(
  program: P,
  schemas: Schemas<P, Message, External, Flags>
): Schema.Codec<Extract<Session<P>, { readonly state?: never }>, Schema.Json>
export function sessionCodec(
  _program: unknown,
  { external, flags, message, state }: AnySchemas
): Schema.Codec<any, Schema.Json> {
  const step = (message: AnyCodec, origin: AnyCodec) =>
    Schema.Struct({ message, origin, outcome: Schema.Literals(["Applied", "Ignored", "Died"]) })
  const steps = Schema.Array(Schema.Union([
    step(
      message,
      Schema.Union([
        Schema.TaggedStruct("Dispatch", {}),
        Schema.TaggedStruct("Command", { step: Schema.Int, at: Schema.Int, tags: Schema.String }),
        Schema.TaggedStruct("Subscription", { at: Schema.Int, tags: Schema.String })
      ])
    ),
    ...(external === undefined ? [] : [step(external, Schema.TaggedStruct("Parent", {}))])
  ]))
  const jsonOf = (fields: Readonly<Record<string, AnyCodec>>): AnyCodec => Schema.toCodecJson(Schema.Struct(fields))
  const fromStart = jsonOf(flags === undefined ? { steps } : { flags, steps })
  const fromState = state === undefined ? fromStart : jsonOf({ state, steps })
  // One of the two, by what the session says, and not a union, whose error would not say what is wrong in a state.
  const codecOf = (session: unknown): AnyCodec => Predicate.hasProperty(session, "state") ? fromState : fromStart
  // A field left out in silence would make another history. Given here, since no annotation of a schema says it.
  const strict = { onExcessProperty: "error" } as const
  return Schema.Json.pipe(Schema.decodeTo(Schema.Unknown, {
    encode: SchemaGetter.transformEffect((session, options) =>
      Effect.map(
        SchemaParser.encodeEffect(codecOf(session))(session, { ...options, ...strict }),
        (json) => ({ format, ...(json as Readonly<Record<string, Schema.Json>>) })
      )
    ),
    decode: SchemaGetter.transformEffect((json, options) => {
      const { format: written, ...session } = Predicate.isObject(json) ? json as Schema.JsonObject : {}
      return written === format
        ? SchemaParser.decodeEffect(codecOf(session))(session, { ...options, ...strict })
        : Effect.fail(
          new SchemaIssue.InvalidValue(
            {
              message: `a session of format ${
                JSON.stringify(written)
              }, where this version of effect-tea reads ${format}: play it with the version that wrote it`
            },
            json,
            options
          )
        )
    })
  }))
}
