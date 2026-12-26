import * as Effect from "effect/Effect"
import type * as HashMap from "effect/HashMap"
import type * as Opt from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Schema from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaParser from "effect/SchemaParser"
import type { Instance, Kept } from "../compose.ts"
import type { AnyProgram, ExternalOf, FlagsOf, InputOf, MessageOf, StateOf } from "../program.ts"
import { childrenOf } from "./origin.ts"
import type { Session } from "./session.ts"

// The state and the messages of a program, taken apart: what is its own, and what is of each child, by its name.
type OwnState<State> = State extends Kept<infer Own, any> ? Own : State
type Children<State> = State extends Kept<any, infer Slots> ? Slots : object
type OwnMessage<State, Message> = Exclude<Message, { readonly _tag: keyof Children<State> }>
type MessageAt<Message, Name> = Extract<Message, { readonly _tag: Name }> extends { readonly message: infer M } ? M
  : never
type StateAt<Slot> = Slot extends HashMap.HashMap<any, Instance<infer State>> | Opt.Option<Instance<infer State>>
  ? State
  : never
type IdAt<Slot> = Slot extends HashMap.HashMap<infer Id, any> ? Id : never

type Schemas<State, Message> =
  & {
    /** The program's own state: of a parent, without its children's. */
    readonly state: Schema.Codec<OwnState<State>, any>
  }
  & ([OwnMessage<State, Message>] extends [never] ? object : {
    /** The program's own messages: of a parent, without its children's. */
    readonly message: Schema.Codec<OwnMessage<State, Message>, any>
  })
  & ([keyof Children<State>] extends [never] ? object : {
    /** The schemas of each child, by its name. */
    readonly children: {
      readonly [Name in keyof Children<State>]:
        & Schemas<StateAt<Children<State>[Name]>, MessageAt<Message, Name>>
        & ([IdAt<Children<State>[Name]>] extends [never] ? object : {
          /** The ids of the children. */
          readonly id: Schema.Codec<IdAt<Children<State>[Name]>, any>
        })
    }
  })

/** The program whose own pieces the schemas are of: the one that `standalone` was given, of one that it made. */
type InsideOf<P> = P extends { readonly "~@fgaudo/effect-tea/Program/inside": infer Inside } ? Inside : P

/** The schemas of a program that is no child: of its pieces, and of the value that it reads. */
type ProgramSchemas<P> =
  & Schemas<StateOf<P>, MessageOf<P>>
  & ([ExternalOf<P>] extends [never] ? object : {
    /** The messages that `external` takes. */
    readonly external: Schema.Codec<ExternalOf<P>, any>
  })
  & ([FlagsOf<P>] extends [never] ? object : {
    /** The flags. */
    readonly flags: Schema.Codec<FlagsOf<P>, any>
  })
  & ([InputOf<P>] extends [never] ? object : {
    /** The value that the program reads, its `input`. */
    readonly input: Schema.Codec<InputOf<P>, any>
  })

// A schema gives what the program takes, and takes all that the program gives, its optional fields too. A `Codec` is
// covariant, so the second is asked apart, of the schemas `S` as they are given: one that leaves out a case would throw
// as the session of a crash is written.
type Whole<T, S> = [T] extends [never] ? { readonly "leave it out: the program has none": never }
  : S extends { readonly Type: infer Type }
    ? [T] extends [Type] ? [Full<Type>] extends [Full<T>] ? unknown : Partly<T> : Partly<T>
  : unknown
type Full<T> = T extends object ? { [K in keyof T]-?: T[K] } : T
type Partly<T> = { readonly "a schema of every value, with its optional fields": T }
type WholeSchemas<S, State, Message, Others> = {
  readonly [K in keyof S]: K extends "state" ? Whole<OwnState<State>, S[K]>
    : K extends "message" ? Whole<OwnMessage<State, Message>, S[K]>
    : K extends "children" ? {
        readonly [Name in keyof S[K]]: Name extends keyof Children<State> ? WholeSchemas<
            S[K][Name],
            StateAt<Children<State>[Name]>,
            MessageAt<Message, Name>,
            { readonly id: IdAt<Children<State>[Name]> }
          >
          : unknown
      }
    : K extends keyof Others ? Whole<Others[K], S[K]>
    : unknown
}

type WholeProgramSchemas<S, P> = WholeSchemas<S, StateOf<P>, MessageOf<P>, {
  readonly external: ExternalOf<P>
  readonly flags: FlagsOf<P>
  readonly input: InputOf<P>
}>

type AnyCodec = Schema.Codec<any, any>
type AnySchemas = Readonly<{
  message?: AnyCodec
  state: AnyCodec
  id?: AnyCodec
  children?: Readonly<Record<string, AnySchemas>>
}>
type AnyProgramSchemas = AnySchemas & Readonly<{ external?: AnyCodec; flags?: AnyCodec; input?: AnyCodec }>

// What a parent keeps of a child, less its `key`, which a replay finds in the parent's own state (`keyed`). Its schema
// would be one more to write, and a wrong one would throw as the session of a crash is written.
const instanceOf = (state: AnyCodec): AnyCodec =>
  Schema.Struct({ instance: Schema.Int, state }).pipe(Schema.decodeTo(Schema.Any, {
    decode: SchemaGetter.transform(({ instance, state }) => ({ instance, key: undefined, state })),
    encode: SchemaGetter.transform(({ instance, state }) => ({ instance, state }))
  }))

// The schemas of all that a program is sent, and of its whole state, from those of its own pieces and of its
// children's. What a parent wraps a message of a child in, and what it keeps of each child, are the library's to write.
const wholeOf = (
  program: AnyProgram,
  { children: given = {}, message = Schema.Never, state }: AnySchemas
): Readonly<{ message: AnyCodec; state: AnyCodec }> => {
  const said = childrenOf(program)
  if (said === undefined) return { message, state }
  const messages = [message]
  const slots: Record<string, AnyCodec> = {}
  for (const [name, { program: child }] of Object.entries(said)) {
    const { id, ...schemas } = given[name] as AnySchemas
    const whole = wholeOf(child, schemas)
    const wrapped = { instance: Schema.optionalKey(Schema.Int), message: whole.message }
    messages.push(Schema.TaggedStruct(name, id === undefined ? wrapped : { id, ...wrapped }))
    const instance = instanceOf(whole.state)
    slots[name] = id === undefined ? Schema.Option(instance) : Schema.HashMap(id, instance)
  }
  return {
    message: Schema.Union(messages),
    state: Schema.Struct({ own: state, starts: Schema.Int, children: Schema.Struct(slots) })
  }
}

// The schemas of what a session has of a program that is started. What `standalone` keeps the value in, beside the
// state, the flags and the external messages of a program that reads, is the library's to write.
const startedOf = (
  program: AnyProgram,
  { external, flags, input, ...own }: AnyProgramSchemas
): Readonly<{ message: AnyCodec; state: AnyCodec; external?: AnyCodec; flags?: AnyCodec }> => {
  const { message, state } = wholeOf(program, own)
  if (input === undefined) {
    return { message, state, ...(external && { external }), ...(flags && { flags }) }
  }
  const changed = Schema.TaggedStruct("InputChanged", { input })
  return {
    message,
    state: Schema.Struct({ input, state }),
    external: external === undefined ? changed : Schema.Union([changed, external]),
    flags: flags === undefined ? Schema.Struct({ input }) : Schema.Struct({ input, flags })
  }
}

// The format of the JSON that this version writes. A change of what a session says raises it.
const format = 1

/**
 * The codec that writes the sessions of a program as JSON, and reads them, made of the schemas of its messages and of
 * its state, and of its external messages, its flags and its `input` where it has them.
 *
 * It is a `Schema.Codec`: write with `Schema.encodeSync`, and read with `Schema.decodeUnknownSync`.
 *
 * - Give a parent the schemas of its own messages and of its own state, and those of each child in `children`, by its
 *   name: its own messages, its own state, and its `children`, with the `id` for children by id. What the parent wraps
 *   them in is the library's to write, and the flags or the `key` of each child take no schema.
 * - Of a program that names an `input`, give what `standalone` makes of it, with the schemas of the program's own
 *   pieces and that of its value, as `input`. What `standalone` wraps them in is the library's to write. It does not
 *   compile for the program itself.
 * - The types refuse a schema that leaves out a case or a field. An optional field left out deeper, inside a field, is
 *   an error as a session that has it is written, and so is a value that the schema refuses and the types do not see, as
 *   `1.5` for `Schema.Int`.
 * - A session with a field that no schema names is an error as it is read too, and so is one that another version of the
 *   package wrote in another format.
 *
 * What users typed is in the messages, the flags and the state: give each such text a schema that writes it hidden.
 *
 * @param program - The program. A mended one reads the sessions of the one that was recorded.
 * @param schemas - `state`, with `message`, `external`, `flags`, `input` and `children` where the program has them.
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
 * @example
 * ```ts
 * const codec = sessionCodec(app, {
 *   message: AppMessage,
 *   state: AppState,
 *   children: {
 *     Page: { message: PageMessage, state: PageState },
 *     Row: { id: Schema.Int, message: RowMessage, state: RowState }
 *   }
 * })
 * ```
 *
 * @see The guide, "Recording a run".
 */
// Declared, and not a constant as the other functions: the declarations of a module that exports it in an object then name
// it. They would spell out a constant with the types of its schemas, which hold themselves: TypeScript 5.9 and 6.0 refuse
// it (TS7056), and 7.0 fills the memory of the machine. The smoke test's `recorder` holds it.
export function sessionCodec<
  P extends AnyProgram & ([InputOf<P>] extends [never] ? unknown : never),
  S extends ProgramSchemas<InsideOf<P>>
>(
  program: P,
  schemas:
    & S
    & WholeProgramSchemas<S, InsideOf<P>>
): Schema.Codec<Session<P>, Schema.Json> {
  const { external, flags, message, state } = startedOf(program, schemas as unknown as AnyProgramSchemas)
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
  const fromStart: Schema.Struct.Fields = flags === undefined ? { steps } : { flags, steps }
  const said = Schema.toCodecJson(Schema.Union([
    Schema.TaggedStruct("FromStart", fromStart),
    Schema.TaggedStruct("FromState", { state, steps })
  ])) as unknown as AnyCodec
  // A field left out in silence would make another history. Given here, since no annotation of a schema says it.
  const strict = { onExcessProperty: "error" } as const
  return Schema.Json.pipe(Schema.decodeTo(Schema.Unknown, {
    encode: SchemaGetter.transformEffect((session, options) =>
      Effect.map(
        SchemaParser.encodeEffect(said)(session, { ...options, ...strict }),
        (json) => ({ format, ...(json as Readonly<Record<string, Schema.Json>>) })
      )
    ),
    decode: SchemaGetter.transformEffect((json, options) => {
      const { format: written, ...session } = Predicate.isObject(json) ? json as Schema.JsonObject : {}
      return written === format
        ? SchemaParser.decodeEffect(said)(session, { ...options, ...strict })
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
  })) as unknown as Schema.Codec<Session<P>, Schema.Json>
}
