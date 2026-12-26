// The stock-take of one aisle, as one program: the items are loaded from the server, a scanner feed adds to the item
// it scans, and the counts are submitted once every item holds a whole number. The load and the feed, which the program
// wants only in some states, are subscriptions, and the submit, which must end, a command. What is typed into the count
// of an item is a message of the sheet's, with the item's id: the view model holds it without the text, where the count
// can be typed into, and the view fills the text. An item is no child: the sheet adds to its count on a scan, and locks
// and submits it.
import { defect, type MessageOf, program, reject, type ViewModelOf } from "@fgaudo/effect-tea"
import * as Arr from "effect/Array"
import * as Channel from "effect/Channel"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Optic from "effect/Optic"
import * as Opt from "effect/Option"
import * as Result from "effect/Result"
import * as Stream from "effect/Stream"

/** An item as the server lists it. */
export type ServerItem = Readonly<{ id: string; code: string; name: string; expected: number }>

/** A counted quantity, as the server takes it. */
export type Counted = Readonly<{ id: string; counted: number }>

export class ServerError extends Data.TaggedError("ServerError")<{ readonly message: string }> {}

/** The server of the warehouse. */
export class Server extends Context.Service<Server, {
  readonly load: (aisle: string) => Effect.Effect<ReadonlyArray<ServerItem>, ServerError>
  readonly submit: (aisle: string, counts: ReadonlyArray<Counted>) => Effect.Effect<void, ServerError>
}>()("stocktake/Server") {}

/** The barcode scanner: a feed of scanned item codes, which ends when the scanner is unplugged. */
export class Scanner extends Context.Service<Scanner, {
  readonly scans: Stream.Stream<string>
}>()("stocktake/Scanner") {}

/** An item of the sheet: what the server says of it, and the count as typed or scanned. */
export type Line = Readonly<{ id: string; code: string; name: string; expected: number; text: string }>

export type Listening = Data.TaggedEnum<{ Listening: object; Disconnected: object }>

export const Listening = Data.taggedEnum<Listening>()

/** The counts of the aisle. Only open counts can be typed into: locked ones are another case. */
export type Counts = Data.TaggedEnum<{
  /** Typed and scanned. `error` is why the last submit failed, when one did. */
  Open: { lines: ReadonlyArray<Line>; error: Opt.Option<string> }
  /** Being submitted. */
  Locked: { lines: ReadonlyArray<Line> }
}>

export const Counts = Data.taggedEnum<Counts>()

type Open = Data.TaggedEnum.Value<Counts, "Open">

export type Sheet = Data.TaggedEnum<{
  /** The aisle is counted: the scanner, the codes it read that are no item's, and the counts. */
  Counting: { scanner: Listening; unknown: ReadonlyArray<string>; counts: Counts }
  /** The counts were submitted: nothing is scanned any more. */
  Closed: { lines: ReadonlyArray<Line> }
}>

export const Sheet = Data.taggedEnum<Sheet>()

export type Load = Data.TaggedEnum<{
  Loading: object
  Failed: { error: string }
  Loaded: { sheet: Sheet }
}>

export const Load = Data.taggedEnum<Load>()

export type State = Readonly<{ aisle: string; load: Load }>

export type Flags = Readonly<{ aisle: string }>

export type Own = Data.TaggedEnum<{
  /** What is typed into the count of the item `id`, with the text that its field holds. */
  CountTyped: { id: string; value: string }
  RetryClicked: object
  Loaded: { items: ReadonlyArray<ServerItem> }
  LoadFailed: { error: string }
  Scanned: { code: string }
  ScannerDisconnected: object
  ReconnectClicked: object
  SubmitClicked: object
  SubmitSucceeded: object
  SubmitFailed: { error: string }
}>

const Own = Data.taggedEnum<Own>()

export type Command = Data.TaggedEnum<{ Submit: { aisle: string; counts: ReadonlyArray<Counted> } }>

export const Command = Data.taggedEnum<Command>()

/** What the program listens to: the load of the items of an aisle, and the scanner. */
export type Key = Data.TaggedEnum<{
  Items: { aisle: string }
  Scanner: object
}>

export const Key = Data.taggedEnum<Key>()

/** What the text of a count says. */
export type Count = Data.TaggedEnum<{
  Empty: object
  Invalid: object
  Valid: { count: number }
}>

export const Count = Data.taggedEnum<Count>()

/** A whole number of zero or more, or nothing typed, or anything else. */
export const countOf = (text: string): Count => {
  if (text === "") return Count.Empty()
  if (!/^[0-9]+$/.test(text)) return Count.Invalid()
  const count = Number(text)
  return Number.isSafeInteger(count) ? Count.Valid({ count }) : Count.Invalid()
}

// A scan adds one to a whole number; over nothing typed, or over a text that is no number, it starts the count at one.
const scanned = (text: string): string => {
  const count = countOf(text)
  return String(count._tag === "Valid" ? count.count + 1 : 1)
}

const runCommand = ({ aisle, counts }: Command) =>
  Effect.flatMap(Effect.service(Server), (server) => server.submit(aisle, counts)).pipe(
    Effect.match({
      onSuccess: (): Own => Own.SubmitSucceeded(),
      onFailure: (error): Own => Own.SubmitFailed({ error: error.message })
    }),
    Effect.asSome
  )

// The load, one effect, as a subscription whose end is its answer.
const items = (aisle: string) =>
  Effect.flatMap(Effect.service(Server), (server) => server.load(aisle)).pipe(
    Effect.match({
      onSuccess: (items): Own => Own.Loaded({ items }),
      onFailure: (error): Own => Own.LoadFailed({ error: error.message })
    }),
    Channel.fromEffectDone
  )

// The feed, a stream, as a subscription whose end says that the scanner is gone.
const scans = Channel.unwrap(Effect.map(Effect.service(Scanner), (scanner) =>
  scanner.scans.pipe(
    Stream.map((code): Own => Own.Scanned({ code })),
    Stream.toChannel,
    Channel.flattenArray,
    Channel.mapDone((): Own => Own.ScannerDisconnected())
  )))

// Where each part of a sheet is, through the cases of the state that hold it. A state in another case has no such
// place: nothing is read there, and a change leaves the state as it is.
const atCounting = Optic.id<State>().key("load").tag("Loaded").key("sheet").tag("Counting")

const atScanner = atCounting.key("scanner")

const atCounts = atCounting.key("counts")

/** The counts while they are open: no place while they are submitted, nor once the sheet is closed. */
const atOpen = atCounts.tag("Open")

const atLocked = atCounts.tag("Locked")

/** What a place holds, or `None` in a state that has no such place. */
const read = <A>(at: Optic.Optional<State, A>) => (state: State): Opt.Option<A> =>
  Result.getSuccess(at.getResult(state))

// The conditions that `update` and `makeViewModel` both ask, each written once.

/** The scanner is listened to while the aisle is counted and the scanner plugged. */
const listens = (state: State): boolean => Opt.exists(read(atScanner)(state), ({ _tag }) => _tag === "Listening")

/** The scanner can be listened to again while the aisle is counted and the scanner unplugged. */
const unplugged = (state: State): boolean => Opt.exists(read(atScanner)(state), ({ _tag }) => _tag === "Disconnected")

/** Each item's whole number, or `None` when any is empty or invalid. */
const countsOf = (lines: ReadonlyArray<Line>): Opt.Option<ReadonlyArray<Counted>> =>
  Opt.all(Arr.map(lines, ({ id, text }) => {
    const count = countOf(text)
    return count._tag === "Valid" ? Opt.some({ id, counted: count.count }) : Opt.none()
  }))

/** The counts can be submitted while they are open and each is a whole number: the lines, and what is submitted. */
const submittable = (
  state: State
): Opt.Option<Readonly<{ lines: ReadonlyArray<Line>; counts: ReadonlyArray<Counted> }>> =>
  Opt.flatMap(read(atOpen)(state), ({ lines }) => Opt.map(countsOf(lines), (counts) => ({ lines, counts })))

const withSheet = (state: State, sheet: Sheet): State => ({ ...state, load: Load.Loaded({ sheet }) })

const withText = (id: string, text: (was: string) => string) => (counts: Open): Open => ({
  ...counts,
  lines: Arr.map(counts.lines, (line) => line.id === id ? { ...line, text: text(line.text) } : line)
})

/** `make`, with what it made of each object kept for as long as that object is: no value is mutated once made. */
const kept = <K extends object, V>(make: (key: K) => V): (key: K) => V => {
  const made = new WeakMap<K, V>()
  return (key) => {
    const known = made.get(key)
    if (known !== undefined) return known
    const value = make(key)
    made.set(key, value)
    return value
  }
}

const itemOf = ({ id, name, expected, text }: Line, entry: ItemViewModel["entry"]): ItemLine => ({
  id,
  viewModel: { name, expected, count: countOf(text), entry }
})

// The view model of a line is the same object while the line is, so a view made with `memo` draws again only the line
// that changed. What else the view model of a line reads is whether the counts are open: each answer keeps view models
// of its own.
const editable = kept((line: Line) =>
  itemOf(line, { _tag: "Editable", text: line.text, typed: { _tag: "CountTyped", id: line.id } })
)

const readOnly = kept((line: Line) => itemOf(line, { _tag: "ReadOnly", text: line.text }))

const { make } = program<{ state: State; command: Command; flags: Flags; message: Own; key: Key }>()

export const stocktake = make({
  init: ({ aisle }) => ({ state: { aisle, load: Load.Loading() } }),
  update: (message) => (state) => {
    switch (message._tag) {
      // Only an open count can be typed into: what is typed over a locked one, or for an item that is not there, is
      // rejected. The text is stored as it is typed, whatever it is: the field on screen already shows it.
      case "CountTyped":
        return Opt.match(read(atOpen)(state), {
          onNone: () => reject,
          onSome: ({ lines }) =>
            Arr.some(lines, (line) => line.id === message.id)
              ? { state: atOpen.modify(withText(message.id, () => message.value))(state) }
              : reject
        })
      case "RetryClicked":
        return state.load._tag === "Failed"
          ? { state: { ...state, load: Load.Loading() } }
          : reject
      case "Loaded":
        return state.load._tag === "Loading"
          ? {
            state: withSheet(
              state,
              Sheet.Counting({
                scanner: Listening.Listening(),
                unknown: [],
                counts: Counts.Open({
                  lines: Arr.map(message.items, (item) => ({ ...item, text: "" })),
                  error: Opt.none()
                })
              })
            )
          }
          : defect("A load completed while nothing was loading")
      case "LoadFailed":
        return state.load._tag === "Loading"
          ? { state: { ...state, load: Load.Failed({ error: message.error }) } }
          : defect("A load failed while nothing was loading")
      case "Scanned":
        if (!listens(state)) return defect("A scan while the scanner was not listened to")
        return Opt.match(read(atOpen)(state), {
          // A scan while the counts are being submitted does not apply: the counts are locked.
          onNone: () => reject,
          onSome: ({ lines }) =>
            Opt.match(Arr.findFirst(lines, (line) => line.code === message.code), {
              onSome: ({ id }) => ({ state: atOpen.modify(withText(id, scanned))(state) }),
              onNone: () => ({
                state: atCounting.key("unknown").modify((codes) => Arr.take([message.code, ...codes], 5))(state)
              })
            })
        })
      case "ScannerDisconnected":
        return listens(state)
          ? { state: atScanner.replace(Listening.Disconnected(), state) }
          : defect("The scanner ended while it was not listened to")
      case "ReconnectClicked":
        return unplugged(state)
          ? { state: atScanner.replace(Listening.Listening(), state) }
          : reject
      case "SubmitClicked":
        return Opt.match(submittable(state), {
          onNone: () => reject,
          onSome: ({ counts, lines }) => ({
            state: atCounts.replace(Counts.Locked({ lines }), state),
            commands: [Command.Submit({ aisle: state.aisle, counts })]
          })
        })
      case "SubmitSucceeded":
        return Opt.match(read(atLocked)(state), {
          onNone: () => defect("A submit completed while nothing was submitted"),
          onSome: ({ lines }) => ({ state: withSheet(state, Sheet.Closed({ lines })) })
        })
      case "SubmitFailed":
        return Opt.match(read(atLocked)(state), {
          onNone: () => defect("A submit failed while nothing was submitted"),
          onSome: ({ lines }) => ({
            state: atCounts.replace(Counts.Open({ lines, error: Opt.some(message.error) }), state)
          })
        })
    }
  },
  runCommand,
  subscriptions: (state) =>
    state.load._tag === "Loading"
      ? [Key.Items({ aisle: state.aisle })]
      : listens(state)
      ? [Key.Scanner()]
      : [],
  listen: (key) => key._tag === "Items" ? items(key.aisle) : scans,
  makeViewModel: (state): ViewModel => {
    switch (state.load._tag) {
      case "Loading":
        return { _tag: "Loading" }
      case "Failed":
        return { _tag: "LoadFailed", error: state.load.error, retry: Own.RetryClicked() }
      case "Loaded": {
        const sheet = state.load.sheet
        const lines = sheet._tag === "Closed" ? sheet.lines : sheet.counts.lines
        // A count is drawn editable exactly where `update` stores what is typed into it: while the counts are open.
        const open = Opt.isSome(read(atOpen)(state))
        const items = Arr.map(lines, open ? editable : readOnly)
        const total = Arr.reduce(
          items,
          0,
          (sum, { viewModel }) => sum + (viewModel.count._tag === "Valid" ? viewModel.count.count : 0)
        )
        if (sheet._tag === "Closed") {
          const differing = Arr.filter(items, ({ viewModel }) =>
            viewModel.count._tag !== "Valid" || viewModel.count.count !== viewModel.expected).length
          return { _tag: "Closed", items, total, differing }
        }
        return {
          _tag: "Counting",
          unknown: Arr.isReadonlyArrayNonEmpty(sheet.unknown) ? Opt.some(sheet.unknown) : Opt.none(),
          scanner: unplugged(state)
            ? { _tag: "Disconnected", reconnect: Own.ReconnectClicked() }
            : { _tag: "Listening" },
          items,
          total,
          submit: sheet.counts._tag === "Locked"
            ? { _tag: "Submitting" }
            : Opt.isSome(submittable(state))
            ? { _tag: "Ready", submit: Own.SubmitClicked() }
            : { _tag: "Blocked" },
          error: sheet.counts._tag === "Open" ? sheet.counts.error : Opt.none()
        }
      }
    }
  }
})

export type ItemViewModel = Readonly<{
  name: string
  expected: number
  count: Count
  /** The count as typed, and, where it can be typed into, what is typed, held without the text: the view fills it. */
  entry:
    | Readonly<{ _tag: "Editable"; text: string; typed: Readonly<{ _tag: "CountTyped"; id: string }> }>
    | Readonly<{ _tag: "ReadOnly"; text: string }>
}>

export type ItemLine = Readonly<{ id: string; viewModel: ItemViewModel }>

export type ViewModel =
  | Readonly<{ _tag: "Loading" }>
  | Readonly<{ _tag: "LoadFailed"; error: string; retry: Own }>
  | Readonly<{
    _tag: "Counting"
    /** The codes read that are no item's, newest first, when there are any. */
    unknown: Opt.Option<Arr.NonEmptyReadonlyArray<string>>
    scanner: Readonly<{ _tag: "Listening" }> | Readonly<{ _tag: "Disconnected"; reconnect: Own }>
    items: ReadonlyArray<ItemLine>
    total: number
    submit: Readonly<{ _tag: "Ready"; submit: Own }> | Readonly<{ _tag: "Blocked" }> | Readonly<{ _tag: "Submitting" }>
    error: Opt.Option<string>
  }>
  | Readonly<{ _tag: "Closed"; items: ReadonlyArray<ItemLine>; total: number; differing: number }>

export type Message = MessageOf<typeof stocktake>

export type StocktakeViewModel = ViewModelOf<typeof stocktake>
