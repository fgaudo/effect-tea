// What every generated case shares: the types a case may name, the child it declares, and the services they need.
import * as Channel from "effect/Channel"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import { type MessageOf, program, type ProgramDefect, reject, type Subscription } from "../../src/index.ts"
import type { Replay } from "../../src/recorder/index.ts"
import type { Driver, Rehearsal } from "../../src/testing/index.ts"

// Unlike two `extends`, it tells `any` and `unknown` apart, and a union from one of its members.
export type Exactly<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false

export type Inc = Readonly<{ _tag: "Inc" }>
export type Reset = Readonly<{ _tag: "Reset" }>
export type Own = Inc | Reset
export type Ext = Reset
export type Cmd = Readonly<{ _tag: "Save" }>
export type Ev = Readonly<{ _tag: "Saved" }>
/** What a program reads of its parent. */
export type Rd = Readonly<{ locked: boolean }>

// A program written as an object names its commands, events and answers by these: two literals of one tag `as const`
// are two types, whose union is not the type a program names.
export const inc: Inc = { _tag: "Inc" }
export const save: Cmd = { _tag: "Save" }
export const saved: Ev = { _tag: "Saved" }

// A state saved before, as `onApplied` gives it or a reload keeps it, of the type the program names: what a program is
// started from elsewhere, `{ ...program, init: { state: savedState<StateOf<typeof program>>() } }`. Only checked, never
// run.
export declare const savedState: <S>() => S

// What the run of the matrix plays (step 16, point 4): a program, the step it starts from, and the messages it is
// given, written as values of the type it names, which `tsc` checks.
export type Played = Readonly<{ id: string; program: unknown; from: unknown; messages: ReadonlyArray<unknown> }>
export const played = <P>(id: string, program: P, from: unknown, messages: ReadonlyArray<MessageOf<P>>): Played => ({
  id,
  program,
  from,
  messages
})

export class Db extends Context.Service<Db, { readonly ok: boolean }>()("Db") {}
export class Feed extends Context.Service<Feed, { readonly ticks: Subscription<Inc> }>()("Feed") {}
export class KidDb extends Context.Service<KidDb, { readonly ok: boolean }>()("KidDb") {}
export class KidFeed extends Context.Service<KidFeed, { readonly ticks: Subscription<KInc> }>()("KidFeed") {}

export const feed = Channel.unwrap(Effect.map(Effect.service(Feed), (feed) => feed.ticks))

// The subscriptions of a program whose own pieces need no service: one that answers an own message, and one that
// answers none.
export const ticked = Channel.end(inc)
export const idle = Channel.never

// A subscription that answers nothing: it holds something (a sound, a wake lock) until its key goes.
export class Lock extends Context.Service<Lock, { readonly held: Subscription<never> }>()("Lock") {}
export const held = Channel.unwrap(Effect.map(Effect.service(Lock), (lock) => lock.held))

// A message that no program of the matrix takes, and a subscription that answers it.
export type Other = Readonly<{ _tag: "Other" }>
export const other: Other = { _tag: "Other" }
export class Stray extends Context.Service<Stray, { readonly ticks: Subscription<Other> }>()("Stray") {}
export const stray = Channel.unwrap(Effect.map(Effect.service(Stray), (stray) => stray.ticks))

// The types each function that takes a program gives back, read from what it returns.
export type StartRead<S> = S extends {
  readonly app: { readonly viewModel: () => infer M; readonly dispatch: (message: infer Message) => unknown }
  readonly run: Effect.Effect<never, never, infer R>
} ? {
    viewModel: M
    message: Message
    services: R
    external: S extends { readonly tell: (_: infer X) => void } ? X : never
  }
  : never
export type DriveRead<D> = D extends
  Effect.Effect<Driver<infer M, infer Message, infer External, infer Event>, infer _E, infer R>
  ? { viewModel: M; message: Message; services: R; external: External; event: Event }
  : never
export type RehearseRead<X> = X extends Effect.Effect<
  Rehearsal<infer S, infer M, infer Message, infer C, infer E, infer CommandServices, infer External>,
  infer _E,
  infer _R
> ? {
    state: S
    viewModel: M
    message: Message
    command: C
    event: E
    commandServices: CommandServices
    external: External
  }
  : never

type SessionIn<R> = R extends { readonly session: (died: ProgramDefect) => Opt.Option<infer S> } ? S : never
type Steps<S> = S extends { readonly steps: ReadonlyArray<infer Step> } ? Step : never
type Told = { readonly origin: { readonly _tag: "Parent" } }
type MessageIn<Step> = Step extends { readonly message: infer Message } ? Message : never
type FlagsIn<S> = S extends { readonly flags: infer F } ? F : never
export type RecordRead<R extends { readonly program: unknown }> = {
  state: Replay<R["program"]> extends { readonly state: Opt.Option<infer S> } ? S : never
  command: Replay<R["program"]>["pending"][number]
  message: MessageIn<Exclude<Steps<SessionIn<R>>, Told>>
  external: MessageIn<Extract<Steps<SessionIn<R>>, Told>>
  flags: FlagsIn<SessionIn<R>>
}

export type KidState = Readonly<{ k: number }>
export type KInc = Readonly<{ _tag: "KInc" }>
export type KReset = Readonly<{ _tag: "KReset" }>
// What only its parent sends it, through `external`: none of its messages.
export type KidMessage = KInc
export type KidCommand = Readonly<{ _tag: "KSave" }>
export type KidEvent = Readonly<{ _tag: "KDone" }>

const kidPieces = {
  update: (_: KidMessage) => (state: KidState) => ({ state: { k: state.k + 1 }, events: [{ _tag: "KDone" } as const] }),
  external: (_: KReset) => () => ({ state: { k: 0 } }),
  runCommand: () => Effect.as(Effect.service(KidDb), Opt.none()),
  subscriptions: (): ReadonlyArray<"kid"> => ["kid"],
  listen: () => Channel.unwrap(Effect.map(Effect.service(KidFeed), (feed) => feed.ticks)),
  makeViewModel: (state: KidState) => state.k,
  output: (state: KidState) => state.k > 0
}

// The child: it has commands, events, an external message, an output and services, so that each is lifted into its
// parent, and its output read by it.
export const kid = program<{
  state: KidState
  viewModel: number
  message: KidMessage
  command: KidCommand
  event: KidEvent
  external: KReset
  output: boolean
  key: "kid"
}>().make({ init: { state: { k: 0 }, commands: [{ _tag: "KSave" }] }, ...kidPieces })

// The same child, started from flags.
export const kidF = program<{
  state: KidState
  viewModel: number
  message: KidMessage
  command: KidCommand
  event: KidEvent
  external: KReset
  flags: number
  output: boolean
  key: "kid"
}>().make({ init: (k) => ({ state: { k }, commands: [{ _tag: "KSave" }] }), ...kidPieces })

export type PalState = Readonly<{ text: string }>
export type PSet = Readonly<{ _tag: "PSet"; text: string }>
export type PalMessage = PSet
export type PalEvent = Readonly<{ _tag: "PChanged" }>
export type PClear = Readonly<{ _tag: "PClear" }>

// A second child, beside `kid` in one parent, by id: of types that are all its own, a message with a field, and none
// of `kid`'s commands, keys and services.
export const pal = program<{
  state: PalState
  viewModel: string
  message: PalMessage
  event: PalEvent
  external: PClear
  output: number
}>().make({
  init: { state: { text: "" } },
  update: (message) => (state) =>
    message.text === state.text ? reject : { state: { text: message.text }, events: [{ _tag: "PChanged" }] },
  external: () => () => ({ state: { text: "" } }),
  makeViewModel: (state) => state.text,
  output: (state) => state.text.length
})

export type SNone = Readonly<{ n: number }>
// A parent's own state: whether its child alone is there, or the ids of its children by id. The library keeps the
// children's states beside it.
export type SChild = Readonly<{ n: number; open: boolean }>
export type SChildById = Readonly<{ n: number; ids: ReadonlyArray<number> }>
// A parent of `kid` alone and of `pal` by id.
export type SPair = Readonly<{ n: number; open: boolean; ids: ReadonlyArray<number> }>

// The message a parent sends to make its child receive an external one.
export type Go = Readonly<{ _tag: "Go" }>

export type MNone = Readonly<{ count: number }>
export type MChild = Readonly<{ count: number; kid: number }>
export type MChildById = Readonly<{ count: number; kids: ReadonlyArray<number> }>
export type MPair = Readonly<{ count: number; kid: number; pals: ReadonlyArray<string> }>

// The own state of a parent that declares each generated program as its child: where a wrong `external` is refused.
export type OuterOwn = Readonly<{ m: number }>
