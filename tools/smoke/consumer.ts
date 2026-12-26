// A consumer of the packed package, run with Node and typechecked by `smoke.ts` under several TypeScript versions
// and module resolutions. It instantiates the types of `program` (a child, children by id, with a key, flags and
// `listening`, events and external messages told in a step or declared, an output its parent reads, a parent of
// parents, subscriptions made from their keys, a function over programs), checks that what they reject does not
// compile, and that the declarations of what it exports can be emitted.
import {
  andThen,
  child,
  childById,
  childWhen,
  type CommandServicesOf,
  CompositionDefect,
  type Dispatch,
  forwardTo,
  type Instance,
  InvariantDefect,
  type Kept,
  type KeyOf,
  type MessageOf,
  type OutputsOf,
  type Program,
  program,
  ProgramDefect,
  reject,
  standalone,
  start,
  type SubscriptionServicesOf,
  type TellOf,
  type Transition,
  type Update,
  type ViewModelOf
} from "@fgaudo/effect-tea"
import * as Library from "@fgaudo/effect-tea"
import { record, replay, type Session, sessionCodec, shrink } from "@fgaudo/effect-tea/recorder"
import * as Recorder from "@fgaudo/effect-tea/recorder"
import { applyAll, rehearse, stateOf } from "@fgaudo/effect-tea/testing"
import * as Testing from "@fgaudo/effect-tea/testing"
import * as Arr from "effect/Array"
import * as Channel from "effect/Channel"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Match from "effect/Match"
import * as Opt from "effect/Option"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"

type CounterState = Readonly<{ count: number }>

type Reset = Readonly<{ _tag: "Reset" }>

type CounterMessage = Readonly<{ _tag: "Increment" }>

type Full = Readonly<{ _tag: "Full" }>

const counterUpdate: Update<CounterState, CounterMessage, never, Full> = () => ({ count }) => {
  if (count === 3) return reject
  return count === 2 ? { state: { count: 3 }, events: [{ _tag: "Full" }] } : { state: { count: count + 1 } }
}

export const counter = program<{
  state: CounterState
  viewModel: CounterState
  message: CounterMessage
  event: Full
  external: Reset
}>().make({
  init: { state: { count: 0 } },
  update: counterUpdate,
  external: () => () => ({ state: { count: 0 } }),
  makeViewModel: (state) => state
})

// A child with flags, which starts from them.
type Greeting = Readonly<{ since: number }>

export const greeter = program<{ state: Greeting; viewModel: number; flags: number }>().make({
  init: (since) => ({ state: { since } }),
  makeViewModel: (state) => state.since
})

// `fulls` is a field of this state alone: `smoke.ts` counts it in the declarations, to see how often they spell it out.
type State = Readonly<{
  ids: ReadonlyArray<number>
  fulls: number
  opened: Opt.Option<number>
}>

type ResetAll = Readonly<{ _tag: "ResetAll" }>

// Exported, as a module that declares a program for others: its declarations name the types of `program`.
export const { make, withChildren } = program<{ state: State; message: ResetAll }>()

// A child that names no external message, which `nodenext` checks without `exactOptionalPropertyTypes`.
export const quiet = program<
  { state: CounterState; viewModel: CounterState; message: Readonly<{ _tag: "Increment" }> }
>()
  .make({
    init: { state: { count: 0 } },
    update: () => ({ count }) => ({ state: { count: count + 1 } }),
    makeViewModel: (state) => state
  })

// Exported, as a package that publishes a program would: its declarations name what `child`, `childWhen` and
// `childById` give. A child always there, children by id, some of which listen, a child started again on another key,
// one there in some states, one with flags there in some states, and one with flags always there.
// Declared apart from `withChildren`, the first option of each names the parent's state.
export const children = {
  Main: child(counter),
  Row: childById(counter, {
    ids: (state: State) => state.ids,
    listening: (state) => state.ids.filter((id) => id > 0)
  }),
  Keyed: child(quiet, { key: (state: State) => state.fulls }),
  Shown: childWhen(quiet, { there: (state: State) => state.fulls > 0, listening: (state) => state.fulls < 10 }),
  Greeter: childWhen(greeter, { flags: (state: State) => state.opened, key: (state) => state.opened }),
  Started: child(greeter, { flags: (state: State) => state.fulls, key: (state) => state.fulls })
}

// In the call of `withChildren`, the options take the parent's state with no annotation.
withChildren({
  Row: childById(counter, { listening: (state) => state.ids.filter((id) => id > 0), ids: (state) => state.ids }),
  Shown: childWhen(quiet, { there: (state) => state.fulls > 0 }),
  Started: child(greeter, { flags: (state) => state.fulls, key: (state) => state.fulls })
})
// The id is the one `ids` gives: `listening`, written before or after them, lists no other.
withChildren({
  // @ts-expect-error
  Row: childById(counter, { listening: () => ["1"], ids: (state) => state.ids })
})
// Apart from it, the state is `unknown`.
// @ts-expect-error
child(quiet, { key: (state) => state.fulls })

// A child with flags always there is given them, not an `Option` of them.
// @ts-expect-error
child(greeter, { flags: (state: State) => state.opened, key: () => 0 })
// A child alone with flags says who it is, always there or not.
// @ts-expect-error
child(greeter, { flags: (state: State) => state.fulls })
// @ts-expect-error
childWhen(greeter, { flags: (state: State) => state.opened })
// Its flags say where it is there, and `there` says it of a child without flags alone.
// @ts-expect-error
childWhen(greeter, { there: (state: State) => state.opened, key: () => 0 })
// @ts-expect-error
childWhen(quiet, { flags: (state: State) => state.opened })
// A child that may not be there is declared with `childWhen`, not with `child`.
// @ts-expect-error
child(quiet, { there: (state: State) => state.fulls > 0 })
// Children by id are listed by a function, which is not missing where optional properties take `undefined`.
// @ts-expect-error
childById(counter, { ids: undefined })

// A child is what `child` makes: an object written as one is none, with the member that `child` writes or without it.
const written = { _tag: "Child", program: counter, there: "always", key: () => Opt.some(undefined) } as const
// @ts-expect-error
withChildren({ Written: written })
// @ts-expect-error
withChildren({ Written: { "~@fgaudo/effect-tea/Child/declaration": written } })

// A child is typed as what it is: one always there is not one that may not be, and children by id keep their ids.
// @ts-expect-error
export const widened: Library.Child<State, typeof counter, "always" | "sometimes"> = child(counter)
// @ts-expect-error
export const narrowed: Library.ChildById<State, 1, typeof counter> = childById(counter, {
  ids: (state: State) => state.ids
})

const first: State = { ids: [1], fulls: 0, opened: Opt.none() }

// What a parent tells its children is data of its step, typed by their external messages.
export const app = withChildren(children).make({
  init: { state: first },
  update: () => (state) =>
    andThen(
      { state, tell: [{ _tag: "Main", message: { _tag: "Reset" } }] },
      (state) => ({ state, tell: Arr.map(state.ids, (id) => ({ _tag: "Row", id, message: { _tag: "Reset" } })) })
    ),
  onEvent: {
    Main: () => (state) => ({ state: { ...state, fulls: state.fulls + 1, opened: Opt.some(state.fulls + 1) } }),
    Row: () => (state) => ({ state: { ...state, fulls: state.fulls + 1 } })
  },
  makeViewModel: (state, children) => ({
    main: children.Main(),
    rows: Arr.map(state.ids, (id) => ({ id, viewModel: children.Row(id) })),
    keyed: children.Keyed(),
    shown: children.Shown(),
    greeter: children.Greeter(),
    started: children.Started(),
    fulls: state.fulls
  })
})

type Message = MessageOf<typeof app>

// `onEvent` is required exactly when a child has events.
// @ts-expect-error
withChildren(children).make({ init: { state: first }, update: () => (state) => ({ state }), makeViewModel: () => null })

const handled = {
  Main: () => (state: State) => ({ state }),
  Row: () => (state: State) => ({ state })
}

// A parent tells a child only its external messages, and only a child it has.
withChildren(children).make({
  init: { state: first },
  onEvent: handled,
  // @ts-expect-error
  update: () => (state) => ({ state, tell: [{ _tag: "Main", message: { _tag: "Increment" } }] }),
  makeViewModel: () => null
})

withChildren(children).make({
  init: { state: first },
  onEvent: handled,
  // @ts-expect-error
  update: () => (state) => ({ state, tell: [{ _tag: "Absent", message: { _tag: "Reset" } }] }),
  makeViewModel: () => null
})

withChildren(children).make({
  init: { state: first },
  onEvent: handled,
  // @ts-expect-error
  update: () => (state) => ({ state, tell: [{ _tag: "Keyed", message: { _tag: "Reset" } }] }),
  makeViewModel: () => null
})

// A program that reads a value of its parent, a parent that reads one and hands it down, and that one standing alone.
export type Lock = Readonly<{ _tag: "Locked" }> | Readonly<{ _tag: "Unlocked" }>

export const door = program<{ state: Readonly<{ open: boolean }>; message: "Pushed"; input: Lock }>().make({
  init: { state: { open: false } },
  update: (_, lock) => (state) => lock._tag === "Locked" ? reject : { state: { open: !state.open } },
  makeViewModel: (state, lock) => ({ open: state.open, isLocked: lock._tag === "Locked" })
})

const hallOf = program<{ state: Readonly<{ ids: ReadonlyArray<number> }>; input: Lock }>()

export const hall = hallOf.withChildren({
  // There while the hall is unlocked: the options of a parent that reads take the value too.
  Door: childById(door, { ids: (state, lock) => lock._tag === "Locked" ? [] : state.ids, input: (_, lock) => lock })
}).make({
  init: () => ({ state: { ids: [1, 2] } }),
  makeViewModel: (state, children, lock) => lock._tag === "Locked" ? [] : state.ids.map((id) => children.Door(id))
})

export const hallAlone = standalone(hall)

// A child that reads is given a value, of its type, and one that reads nothing is given none.
// @ts-expect-error
child(door)
// @ts-expect-error
child(door, { input: () => ({ _tag: "Ajar" }) })
// @ts-expect-error
child(quiet, { input: () => ({ _tag: "Locked" }) })
// @ts-expect-error
export const unread = () => start(hall)

// A program with external messages and none of its own passes them on to its child, in its `external`.
const relaying = program<{ state: Readonly<{ relayed: number }>; event: Full; external: Reset }>()

export const relay = relaying.withChildren({ Inner: child(counter) }).make({
  init: { state: { relayed: 0 } },
  external: (reset) => (state) => ({
    state: { relayed: state.relayed + 1 },
    tell: [{ _tag: "Inner", message: reset }]
  }),
  onEvent: { Inner: (full) => (state) => ({ state, events: [full] }) },
  makeViewModel: (_, children) => children.Inner()
})

// A parent of parents, which tells its child, a parent, what that child passes on.
const outerOf = program<{ state: Readonly<{ heard: number }>; message: ResetAll }>()

export const outer = outerOf.withChildren({ Relay: child(relay) }).make({
  init: { state: { heard: 0 } },
  update: () => (state) => ({ state, tell: [{ _tag: "Relay", message: { _tag: "Reset" } }] }),
  onEvent: { Relay: () => (state) => ({ state: { heard: state.heard + 1 } }) },
  makeViewModel: (state, children) => ({ heard: state.heard, inner: children.Relay() })
})

// A child's output, which its parent reads in its steps and its view model, and a parent's own output made of it.
type Lamp = Readonly<{ on: boolean }>

export const lamp = program<{ state: Lamp; viewModel: boolean; message: "Pressed"; output: boolean }>().make({
  init: { state: { on: false } },
  update: () => (state) => ({ state: { on: !state.on } }),
  output: (state) => state.on,
  makeViewModel: (state) => state.on
})

type Lighting = Readonly<{ ids: ReadonlyArray<number>; lit: number }>

const lighting = program<{ state: Lighting; message: ResetAll; output: number }>()

// Children declared apart, and a handler written apart that reads and tells them by their types.
const lit = { Lamp: childById(lamp, { ids: (state: Lighting) => state.ids }), Main: child(counter) }

export const relight =
  (_: ResetAll, children: OutputsOf<typeof lit>) =>
  (state: Lighting): Transition<Lighting, never, never, TellOf<typeof lit>> => ({
    state: { ...state, lit: Arr.filter(state.ids, children.Lamp.output).length },
    tell: [{ _tag: "Main", message: { _tag: "Reset" } }]
  })

// A step tells a child only its external messages: a lamp has none.
// @ts-expect-error
const untold: TellOf<typeof lit> = { _tag: "Lamp", message: "Pressed" }
void untold

export const lamps = lighting.withChildren(lit).make({
  init: { state: { ids: [1, 2], lit: 0 } },
  update: relight,
  onEvent: { Main: () => (state) => ({ state }) },
  output: (state, children) => Arr.filter(state.ids, children.Lamp.output).length,
  makeViewModel: (state, children) =>
    Arr.map(state.ids, (id) => ({
      id,
      instance: children.Lamp.instance(id),
      viewModel: children.Lamp(id),
      on: children.Lamp.output(id)
    }))
})

// A view's dispatch names the instance that its view model holds, with the id of a child by id, and only there.
export const pressing = (dispatch: Dispatch<MessageOf<typeof lamps>>, viewModel: ViewModelOf<typeof lamps>) =>
  Arr.map(viewModel, ({ id, instance }) => forwardTo(dispatch, { _tag: "Lamp", id, instance }))
const toLamps: Dispatch<MessageOf<typeof lamps>> = () => {}
const pressed: ReadonlyArray<Dispatch<"Pressed">> = pressing(toLamps, lamps.makeViewModel(lamps.init.state))
void pressed
// @ts-expect-error
forwardTo(toLamps, { _tag: "Lamp", instance: 1 })("Pressed")
// @ts-expect-error
forwardTo(toLamps, { _tag: "Main", id: 1, instance: 1 })(null as never)

// A parent lists its own keys from its children's outputs too.
const watching = program<{ state: Readonly<{ ids: ReadonlyArray<number> }>; key: "dark" }>()
const watched = watching.withChildren({ Lamp: childById(lamp, { ids: (state) => state.ids }) }).make({
  init: { state: { ids: [1] } },
  subscriptions: (state, children) => (Arr.some(state.ids, children.Lamp.output) ? [] : ["dark"]),
  listen: () => Channel.never,
  makeViewModel: () => null
})

// A parent reads only the output of a child that declares one.
lighting.withChildren({ Main: child(counter) }).make({
  init: { state: { ids: [], lit: 0 } },
  // @ts-expect-error
  update: (_, children) => (state) => ({ state: { ...state, lit: children.Main.output() } }),
  onEvent: { Main: () => (state) => ({ state }) },
  output: (state) => state.lit,
  makeViewModel: () => null
})

// A parent's own command answers with the parent's own messages, never with a child's: an external message is none.
export const loading = program<{ state: State; command: "Load"; message: ResetAll }>()

const loadingChildren = { Main: child(counter) }

loading.withChildren(loadingChildren).make({
  init: { state: first },
  onEvent: { Main: () => (state) => ({ state }) },
  update: () => (state) => ({ state, commands: ["Load" as const] }),
  // @ts-expect-error
  runCommand: () => Effect.succeedSome({ _tag: "Main" as const, message: { _tag: "Increment" as const } }),
  makeViewModel: () => null
})

loading.withChildren(loadingChildren).make({
  init: { state: first },
  onEvent: { Main: () => (state) => ({ state }) },
  update: () => (state) => ({ state, commands: ["Load" as const] }),
  // @ts-expect-error
  runCommand: () => Effect.succeedSome({ _tag: "Main" as const, message: { _tag: "Reset" as const } }),
  makeViewModel: () => null
})

loading.withChildren(loadingChildren).make({
  init: { state: first },
  onEvent: { Main: () => (state) => ({ state }) },
  update: () => (state) => ({ state, tell: [{ _tag: "Main", message: { _tag: "Reset" } }] }),
  runCommand: () => Effect.succeedSome<ResetAll>({ _tag: "ResetAll" }),
  makeViewModel: () => null
})

// A program's services are those its `runCommand` needs, and those its `listen` needs, with no annotation.
class Server extends Context.Service<Server, { readonly load: Effect.Effect<void> }>()("Server") {}
class Backup extends Context.Service<Backup, { readonly load: Effect.Effect<void> }>()("Backup") {}
class Feed extends Context.Service<Feed, { readonly resets: Stream.Stream<ResetAll> }>()("Feed") {}

const listening = program<{ state: State; command: "Load"; message: ResetAll; key: "resets" }>()

export const served = listening.make({
  init: { state: first },
  update: () => (state) => ({ state, commands: ["Load" as const] }),
  runCommand: () =>
    Math.random() < 0.5
      ? Effect.as(Effect.service(Server), Opt.none<ResetAll>())
      : Effect.as(Effect.service(Backup), Opt.none<ResetAll>()),
  subscriptions: () => ["resets"],
  listen: () =>
    Channel.unwrap(Effect.map(Effect.service(Feed), (feed) =>
      feed.resets.pipe(
        Stream.toChannel,
        Channel.flattenArray,
        Channel.mapDone((): ResetAll => ({ _tag: "ResetAll" }))
      ))),
  makeViewModel: () => null
})

export const keyed: [KeyOf<typeof served>] extends ["resets"] ? ["resets"] extends [KeyOf<typeof served>] ? true
  : false
  : false = true

// A program that names keys has a `listen`, which makes their subscriptions.
// @ts-expect-error
listening.make({
  init: { state: first },
  update: () => (state) => ({ state }),
  runCommand: () => Effect.succeedNone,
  subscriptions: () => ["resets"],
  makeViewModel: () => null
})

// One that names none lists none.
loading.make({
  init: { state: first },
  update: () => (state) => ({ state }),
  runCommand: () => Effect.succeedNone,
  // @ts-expect-error
  subscriptions: () => ["resets"],
  makeViewModel: () => null
})

// An own key that takes a child's name does not compile, as an own command that takes it does not.
// @ts-expect-error
program<{ state: State; message: ResetAll; key: Readonly<{ _tag: "Main" }> }>().withChildren(children).make({
  init: { state: first },
  update: () => (state) => ({ state }),
  onEvent: handled,
  subscriptions: () => [{ _tag: "Main" }],
  listen: () => Channel.never,
  makeViewModel: () => null
})

// A copy spells its type out.
export const copied = { ...served, makeViewModel: () => 0 }

type Ran = CommandServicesOf<typeof served>

type Heard = SubscriptionServicesOf<typeof served>

export const ranBoth: [Ran] extends [Server | Backup] ? [Server | Backup] extends [Ran] ? true : false : false = true

export const heardFeed: [Heard] extends [Feed] ? [Feed] extends [Heard] ? true : false : false = true

// A scenario made with `Effect.fnUntraced`, of a program without commands: it keeps its errors and services, and the
// declarations name the rehearsal it returns.
export const rehearsed = rehearse(
  quiet,
  Effect.fnUntraced(function*(rehearsal) {
    yield* rehearsal.send(() => Opt.some({ _tag: "Increment" }))
    return rehearsal
  })
)
export const rehearsedChecked: Effect.Effect<unknown, never, never> = rehearsed
// A rehearsal asks only for what the commands it runs need, a child's too: the subscriptions do not run.
export const rehearsedServed: Effect.Effect<void, never, Server | Backup> = rehearse(
  served,
  (rehearsal) => rehearsal.runAll
)
// A program without flags is rehearsed with no options.
// @ts-expect-error
rehearse(quiet, () => Effect.void, {})

// A piece of a type that the program does not name does not exist: one that names no messages has no `update`.
program<{ state: State }>().make({
  init: { state: first },
  // @ts-expect-error
  update: () => (state: State) => ({ state }),
  makeViewModel: () => null
})

// An own message that takes a child's name does not compile.
// @ts-expect-error
program<{ state: State; message: Readonly<{ _tag: "Main" }> }>().withChildren(children).make({
  init: { state: first },
  update: () => (state) => ({ state }),
  onEvent: handled,
  makeViewModel: () => null
})

// A program may be typed with fewer external messages than it takes, never with more.
export const sealed: Program<{ state: CounterState; viewModel: CounterState; message: CounterMessage; event: Full }> =
  counter

// @ts-expect-error
const opened: Program<{
  state: CounterState
  viewModel: CounterState
  message: CounterMessage
  event: Full
  external: CounterMessage
}> = counter

// `start` starts a program a parent could hold: whoever starts it is its parent, which tells it and hears its events, and
// its `output` is never called.
const steady = {
  init: { state: { count: 0 } },
  update: (_: "Pressed") => (state: CounterState) => ({ state }),
  subscriptions: () => [],
  makeViewModel: () => null
}
export const steadyStarted = start({ ...steady, external: (_: Reset) => () => ({ state: { count: 0 } }) })
steadyStarted.tell({ _tag: "Reset" })
export const counterStarted = start(sealed, { onEvent: ({ _tag }) => console.log(_tag) })
// @ts-expect-error
start(sealed)
// @ts-expect-error
counterStarted.tell({ _tag: "Reset" })
export const lampStarted = start(lamp)

// A defect is read, never built: only the library makes one.
export const crashed = (error: unknown) =>
  error instanceof InvariantDefect
    ? error.reason
    : error instanceof ProgramDefect
    ? error.where
    : error instanceof CompositionDefect
    ? error.child
    : undefined
// Each is taken where a class is asked for, as `Match.instanceOf` and the `toThrow` of jest's types ask.
export const classes: ReadonlyArray<new(...args: Array<any>) => unknown> = [
  InvariantDefect,
  ProgramDefect,
  CompositionDefect
]
export const where = Match.type<unknown>().pipe(
  Match.when(Match.instanceOf(ProgramDefect), (died) => died.where),
  Match.orElse(() => undefined)
)

// A state is any value: a number, alone, as a child and by id, a state without fields, and a type parameter.
export const numbered = program<{ state: number; message: "Increment" }>().make({
  init: { state: 0 },
  update: () => (count) => ({ state: count + 1 }),
  makeViewModel: (count) => count
})
const counters = program<{ state: Readonly<{ ids: ReadonlyArray<number> }> }>()
export const numberedParent = counters.withChildren({
  Count: child(numbered),
  Counts: childById(numbered, { ids: (state) => state.ids })
}).make({ init: { state: { ids: [] } }, makeViewModel: (_, children) => children.Count() })

export const fieldless = program<{ state: {} }>().make({ init: { state: {} }, makeViewModel: () => null })

export const generic = <S>(state: S) => program<{ state: S }>().make({ init: { state }, makeViewModel: () => null })

// A function over any program: its signature names the types, its body makes the parent of a program of erased types.
type DialogOwn = Readonly<{ open: boolean }>
type DialogViewModel<M> = Readonly<{ open: boolean; content: M }>
type Toggle = Readonly<{ _tag: "Opened" }> | Readonly<{ _tag: "Closed" }>
type InDialog<Msg> = Toggle | Readonly<{ _tag: "Content"; message: Msg; instance?: number }>

export function inDialog<S, M, Msg>(
  content: Program<{ state: S; viewModel: M; message: Msg }>
): Program<{
  state: Kept<DialogOwn, { readonly Content: Opt.Option<Instance<S>> }>
  viewModel: DialogViewModel<M>
  message: InDialog<Msg>
}>
export function inDialog(content: Program<{ state: unknown; viewModel: unknown; message: unknown }>) {
  const dialog = program<{ state: DialogOwn; message: Toggle }>()
  return dialog.withChildren({ Content: child(content) }).make({
    init: { state: { open: false } },
    update: (message) => () => ({ state: { open: message._tag === "Opened" } }),
    makeViewModel: (state, children) => ({ open: state.open, content: children.Content() })
  })
}

export const dialogOfQuiet = inDialog(quiet)

const assert = (condition: boolean, what: string) => {
  if (!condition) throw new Error(`smoke: ${what}`)
}

const increment = (id?: number): Message =>
  id === undefined
    ? { _tag: "Main", message: { _tag: "Increment" } }
    : { _tag: "Row", id, message: { _tag: "Increment" } }

const countOf = (kept: Opt.Option<Instance<CounterState>>) => Opt.getOrThrow(kept).state.count

const folded = applyAll(app.update, [increment(), increment(), increment(), increment(1)], app.init.state)
assert(countOf(folded.state.children.Main) === 3 && folded.state.own.fulls === 1, "applyAll routes to the children")
const foldedViewModel = app.makeViewModel(folded.state)
assert(foldedViewModel.rows[0]?.viewModel.count === 1, "makeViewModel reads the children by id")
assert(
  Opt.getOrThrow(foldedViewModel.greeter) === 1 && Opt.isSome(foldedViewModel.shown) && foldedViewModel.started === 1,
  "a child is there where its state says"
)

// A whole state for a test, from the own state and the states of the children it lists.
const placed = stateOf(app, { ...first, ids: [1, 2] }, {
  Main: { count: 2 },
  Keyed: { count: 3 },
  Row: [[2, { count: 1 }]]
})
const placedViewModel = app.makeViewModel(placed)
assert(
  placedViewModel.main.count === 2 && placedViewModel.keyed.count === 3 &&
    placedViewModel.rows[1]?.viewModel.count === 1,
  "stateOf puts the children in place"
)
// @ts-expect-error
stateOf(app, first, { Main: { count: "2" } })

const lampsLit = stateOf(lamps, { ids: [1, 2], lit: 0 }, { Lamp: [[2, { on: true }]] })
const read = lamps.update({ _tag: "ResetAll" })(lampsLit)
assert(
  read !== reject && read.state.own.lit === 1 && lamps.output(lampsLit) === 1 &&
    lamps.makeViewModel(lampsLit)[1]?.on === true,
  "a parent reads its children's outputs"
)
const pressedLamp = watched.update({ _tag: "Lamp", id: 1, message: "Pressed" })(watched.init.state)
assert(
  watched.subscriptions(watched.init.state)[0] === "dark" && pressedLamp !== reject &&
    watched.subscriptions(pressedLamp.state).length === 0,
  "a parent's subscriptions read its children's outputs"
)

const hallStarted = start(hallAlone, { flags: { input: { _tag: "Locked" } } })
assert(hallStarted.app.viewModel().length === 0, "a parent starts the children that it lists under its first value")
hallStarted.tell({ _tag: "InputChanged", input: { _tag: "Unlocked" } })
assert(hallStarted.app.viewModel().length === 2, "another value starts the children that it lists")

const relayed = applyAll(outer.update, [{ _tag: "ResetAll" }], outer.init.state)
assert(relayed.state.own.heard === 0, "a parent of parents tells its child, which tells its own")
const told = dialogOfQuiet.update({ _tag: "Content", message: { _tag: "Increment" } })(dialogOfQuiet.init.state)
assert(told !== reject && countOf(told.state.children.Content) === 1, "a parent made over any program routes to it")

assert(opened === sealed, "a program typed with other external messages is the same program")

// An option of the run is a function that returns nothing: an effect it returned would never run.
// @ts-expect-error
export const unheard = start(app, { onApplied: () => Effect.log("heard") }).run
// @ts-expect-error
export const unignored = start(app, { onIgnored: () => Effect.log("ignored") }).run
// @ts-expect-error
export const undied = start(app, { onDied: () => Effect.log("died") }).run
// The step that a run gives as it dies is one that the program starts from.
export const again = start(app, { onDied: (step) => void start({ ...app, init: step }) }).run

// Every value of the package, as a module that wraps the library would export it: its declarations name every type
// of their signatures.
export const library = { ...Library }
export const testing = { ...Testing }
export const recorder = { ...Recorder }

// What a run is given, written as JSON and played again.
export const recordedCounter = record(counter, { limit: 2 })
export const counterCodec = sessionCodec(counter, {
  message: Schema.TaggedStruct("Increment", {}),
  external: Schema.TaggedStruct("Reset", {}),
  state: Schema.Struct({ count: Schema.Int })
})
// @ts-expect-error
sessionCodec(counter, { message: Schema.TaggedStruct("Increment", {}), state: Schema.Struct({ count: Schema.Int }) })

// A parent gives the schemas of each of its children, of every kind: one with no messages, as the greeter, gives none.
const recordedApp = record(app, { limit: 1 })
const count = { message: Schema.TaggedStruct("Increment", {}), state: Schema.Struct({ count: Schema.Int }) }
const greeting = { state: Schema.Struct({ since: Schema.Int }) }
const appSchemas = {
  message: Schema.TaggedStruct("ResetAll", {}),
  state: Schema.Struct({ ids: Schema.Array(Schema.Int), fulls: Schema.Int, opened: Schema.Option(Schema.Int) })
}
const greeters = { Greeter: greeting, Started: greeting }
const appCodec = sessionCodec(app, {
  ...appSchemas,
  children: { Main: count, Row: { ...count, id: Schema.Int }, Keyed: count, Shown: count, ...greeters }
})
// @ts-expect-error
sessionCodec(app, { ...appSchemas, children: { Main: count, Row: count, Keyed: count, Shown: count, ...greeters } })

// A program that reads is recorded as it stands alone, and its codec takes a schema of the value.
export const recordedHall = record(hall, { limit: 1 })
export const hallCodec = sessionCodec(hallAlone, {
  input: Schema.Union([Schema.TaggedStruct("Locked", {}), Schema.TaggedStruct("Unlocked", {})]),
  state: Schema.Struct({ ids: Schema.Array(Schema.Int) }),
  children: {
    Door: { id: Schema.Int, message: Schema.Literal("Pushed"), state: Schema.Struct({ open: Schema.Boolean }) }
  }
})
// @ts-expect-error
export const playedInside = (session: Session<typeof hall>) => replay(hall, session)

const main = Effect.gen(function*() {
  const reset = yield* rehearse(
    app,
    Effect.fnUntraced(function*(rehearsal) {
      yield* rehearsal.send(() => Opt.some(increment()))
      yield* rehearsal.send(() => Opt.some({ _tag: "ResetAll" }))
      yield* rehearsal.runAll
      return yield* rehearsal.state
    })
  )
  assert(countOf(reset.children.Main) === 0, "rehearse tells the children the external messages")
  const counts: Array<number> = []
  const heard: Array<unknown> = []
  // Declared apart with no return type, so it returns `void`.
  const hear = ({ message }: { readonly message: unknown }) => {
    heard.push(message)
  }
  const { app: handle, run } = start(app, { onApplied: hear, onIgnored: hear })
  counts.push(handle.viewModel().main.count)
  handle.subscribe(() => void counts.push(handle.viewModel().main.count))
  for (const count of [1, 2, 3]) {
    handle.dispatch(increment())
    assert(handle.viewModel().main.count === count, "a program started applies a message before it returns, unrun")
  }
  assert(counts.join() === "0,1,2,3", `a listener is told of every new state: ${counts.join()}`)
  assert(heard.length === 3, `onApplied hears every accepted message: ${heard.length}`)
  yield* Fiber.interrupt(yield* Effect.forkChild(run))
  const { app: counted } = start(recordedCounter.program, { onEvent: () => {} })
  for (let sent = 0; sent < 3; sent++) counted.dispatch({ _tag: "Increment" })
  const written = JSON.stringify(Schema.encodeSync(counterCodec)(Opt.getOrThrow(recordedCounter.latest())))
  const read = Schema.decodeUnknownSync(counterCodec)(JSON.parse(written))
  const { alike, state } = replay(counter, read)
  assert(alike && Opt.getOrThrow(state).count === 3, `a session is played again from its JSON: ${written}`)
  assert(Opt.isNone(shrink(counter, read)), "a session that dies of nothing has no part that dies")
  const { app: broken, run: dying } = start(recordedCounter.program, { onEvent: () => {} })
  broken.dispatch({ _tag: "Increment" })
  broken.die(new Error("a renderer"))
  const died = recordedCounter.session(yield* Effect.flip(Effect.sandbox(dying)))
  assert(Opt.isSome(died) && died.value.steps.length === 1, "the session of a run that died is found by its cause")
  const { app: whole } = start(recordedApp.program)
  for (let sent = 0; sent < 3; sent++) whole.dispatch(increment())
  const wrote = JSON.stringify(Schema.encodeSync(appCodec)(Opt.getOrThrow(recordedApp.latest())))
  const again = replay(app, Schema.decodeUnknownSync(appCodec)(JSON.parse(wrote)))
  assert(
    again.alike && countOf(Opt.getOrThrow(again.state).children.Main) === 3,
    `a session of a parent is played again from its JSON: ${wrote}`
  )
  const { app: opened, tell } = start(standalone(recordedHall.program), { flags: { input: { _tag: "Locked" } } })
  for (const _tag of ["Unlocked", "Locked", "Unlocked"] as const) tell({ _tag: "InputChanged", input: { _tag } })
  opened.dispatch({ _tag: "Door", id: 2, message: "Pushed" })
  const kept = JSON.stringify(Schema.encodeSync(hallCodec)(Opt.getOrThrow(recordedHall.latest())))
  const { state: hallState } = replay(hallAlone, Schema.decodeUnknownSync(hallCodec)(JSON.parse(kept)))
  assert(
    JSON.stringify(hallAlone.makeViewModel(Opt.getOrThrow(hallState))) === JSON.stringify(opened.viewModel()),
    `a session of a program that reads is played again from its JSON: ${kept}`
  )
})

await Effect.runPromise(main)
// The services are inferred, never named in `program`.
// @ts-expect-error
program<{ state: number; message: "Go"; command: "Save"; commandServices: "Named" }>()
console.log("smoke: the consumer ran")
