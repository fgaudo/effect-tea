import { InvariantDefect, reject } from "@fgaudo/effect-tea"
import { applyAll, dispatchViolations, drive, rehearse } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Channel from "effect/Channel"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as Stream from "effect/Stream"
import * as fc from "fast-check"
import { inPage, over } from "../page.test_dom.ts"
import {
  Command,
  type Counted,
  Counts,
  type ItemLine,
  Key,
  Listening,
  Load,
  type Message,
  Scanner,
  Server,
  ServerError,
  type ServerItem,
  Sheet,
  type State,
  stocktake,
  type ViewModel
} from "./stocktake.ts"
import { view } from "./view.tsx"

const flags = { aisle: "A3" }

const items: ReadonlyArray<ServerItem> = [
  { id: "i1", code: "C-BOLT", name: "Bolts", expected: 10 },
  { id: "i2", code: "C-NUT", name: "Nuts", expected: 4 }
]

const update = stocktake.update

const start = stocktake.init(flags)

const loaded = applyAll(update, [{ _tag: "Loaded", items }], start.state).state

/** What the counter types into the field of an item, where the view model shows one. */
const typing = (viewModel: ViewModel, id: string, value: string): Opt.Option<Message> => {
  if (viewModel._tag !== "Counting") return Opt.none()
  return Opt.flatMap(
    Opt.fromNullishOr(viewModel.items.find((line) => line.id === id)),
    ({ viewModel: item }) =>
      item.entry._tag === "Editable" ? Opt.some<Message>({ ...item.entry.typed, value }) : Opt.none()
  )
}

/** The Submit the view model holds, once every count is a whole number. */
const submitOf = (viewModel: ViewModel): Opt.Option<Message> =>
  viewModel._tag === "Counting" && viewModel.submit._tag === "Ready" ? Opt.some(viewModel.submit.submit) : Opt.none()

const typedAt = (state: State, id: string, value: string): Message =>
  Opt.getOrThrow(typing(stocktake.makeViewModel(state), id, value))

const counting = (viewModel: ViewModel) => {
  if (viewModel._tag !== "Counting") throw new Error(`Not counting: ${viewModel._tag}`)
  return viewModel
}

const textOf = (viewModel: ViewModel, id: string) =>
  viewModel._tag === "Loading" || viewModel._tag === "LoadFailed"
    ? undefined
    : viewModel.items.find((line) => line.id === id)?.viewModel.entry.text

/** The state after messages that start no command, which it checks. */
const stored = (messages: ReadonlyArray<Message>, from: State): State => {
  const { state, commands } = applyAll(update, messages, from)
  expect(commands).toEqual([])
  return state
}

const typed = (state: State, texts: Readonly<Record<string, string>>): State =>
  Object.entries(texts).reduce((state, [id, value]) => stored([typedAt(state, id, value)], state), state)

describe("update", () => {
  test("starts loading the aisle", () => {
    expect(start.commands ?? []).toEqual([])
    expect(stocktake.subscriptions(start.state)).toEqual([Key.Items({ aisle: "A3" })])
    expect(stocktake.makeViewModel(start.state)._tag).toBe("Loading")
  })

  test("a failed load shows the error, and Retry loads again", () => {
    const failed = stored([{ _tag: "LoadFailed", error: "offline" }], start.state)
    expect(stocktake.makeViewModel(failed)).toMatchObject({ _tag: "LoadFailed", error: "offline" })
    expect(stocktake.subscriptions(failed)).toEqual([])
    const state = stored([{ _tag: "RetryClicked" }], failed)
    expect(state.load).toEqual(Load.Loading())
    expect(stocktake.subscriptions(state)).toEqual([Key.Items({ aisle: "A3" })])
    expect(update({ _tag: "RetryClicked" })(state)).toBe(reject)
  })

  test("the loaded items start empty, and the count cannot be submitted", () => {
    const viewModel = counting(stocktake.makeViewModel(loaded))
    expect(viewModel.items.map(({ id, viewModel }) => [id, viewModel.name, viewModel.expected, viewModel.entry]))
      .toEqual([
        ["i1", "Bolts", 10, { _tag: "Editable", text: "", typed: { _tag: "CountTyped", id: "i1" } }],
        ["i2", "Nuts", 4, { _tag: "Editable", text: "", typed: { _tag: "CountTyped", id: "i2" } }]
      ])
    expect(viewModel.total).toBe(0)
    expect(viewModel.submit._tag).toBe("Blocked")
    expect(update({ _tag: "SubmitClicked" })(loaded)).toBe(reject)
  })

  test("a typed whole number is counted in the total; anything else stays as typed and is invalid", () => {
    const state = typed(loaded, { i1: "7", i2: "3x" })
    const viewModel = counting(stocktake.makeViewModel(state))
    expect(textOf(viewModel, "i2")).toBe("3x")
    expect(viewModel.items.map(({ viewModel }) => viewModel.count._tag)).toEqual(["Valid", "Invalid"])
    expect(viewModel.total).toBe(7)
    expect(viewModel.submit._tag).toBe("Blocked")
    expect(update({ _tag: "SubmitClicked" })(state)).toBe(reject)
    expect(counting(stocktake.makeViewModel(typed(state, { i2: "-1" }))).submit._tag).toBe("Blocked")
    expect(counting(stocktake.makeViewModel(typed(state, { i2: "2" }))).total).toBe(9)
  })

  test("a scan adds one to its item, replacing the text", () => {
    const scan: Message = { _tag: "Scanned", code: "C-BOLT" }
    const once = stored([scan], loaded)
    expect(textOf(stocktake.makeViewModel(once), "i1")).toBe("1")
    const twice = stored([scan], typed(once, { i1: "41" }))
    expect(textOf(stocktake.makeViewModel(twice), "i1")).toBe("42")
    // A scan over a text that is no whole number starts the count at one.
    const over = stored([scan], typed(loaded, { i1: "abc" }))
    expect(textOf(stocktake.makeViewModel(over), "i1")).toBe("1")
    expect(counting(stocktake.makeViewModel(twice)).total).toBe(42)
  })

  test("unknown scans are listed newest first, at most five", () => {
    const codes = ["u1", "u2", "u3", "u4", "u5", "u6"]
    const state = stored(codes.map((code): Message => ({ _tag: "Scanned", code })), loaded)
    expect(counting(stocktake.makeViewModel(state)).unknown).toEqual(Opt.some(["u6", "u5", "u4", "u3", "u2"]))
    expect(counting(stocktake.makeViewModel(loaded)).unknown).toEqual(Opt.none())
  })

  test("the scanner is listened to while open, and its end shows Reconnect, which listens again", () => {
    expect(stocktake.subscriptions(loaded)).toEqual([Key.Scanner()])
    const ended = stored([{ _tag: "ScannerDisconnected" }], loaded)
    expect(stocktake.subscriptions(ended)).toEqual([])
    expect(counting(stocktake.makeViewModel(ended)).scanner._tag).toBe("Disconnected")
    const again = stored([{ _tag: "ReconnectClicked" }], ended)
    expect(stocktake.subscriptions(again)).toEqual([Key.Scanner()])
    expect(update({ _tag: "ReconnectClicked" })(again)).toBe(reject)
  })

  test("submit sends every count and locks the fields; a second submit and a scan meanwhile are rejected", () => {
    const ready = typed(loaded, { i1: "10", i2: "5" })
    const { state, commands } = applyAll(update, [{ _tag: "SubmitClicked" }], ready)
    expect(commands).toEqual([
      Command.Submit({ aisle: "A3", counts: [{ id: "i1", counted: 10 }, { id: "i2", counted: 5 }] })
    ])
    const viewModel = counting(stocktake.makeViewModel(state))
    expect(viewModel.submit._tag).toBe("Submitting")
    expect(viewModel.items.map(({ viewModel }) => viewModel.entry._tag)).toEqual(["ReadOnly", "ReadOnly"])
    expect(update({ _tag: "SubmitClicked" })(state)).toBe(reject)
    expect(update({ _tag: "Scanned", code: "C-BOLT" })(state)).toBe(reject)
    // A key typed into the field drawn before the lock is rejected.
    expect(update(typedAt(ready, "i1", "11"))(state)).toBe(reject)
  })

  test("a failed submit shows the error and gives the fields back", () => {
    const ready = typed(loaded, { i1: "10", i2: "5" })
    const submitting = applyAll(update, [{ _tag: "SubmitClicked" }], ready).state
    const state = stored([{ _tag: "SubmitFailed", error: "refused" }], submitting)
    const viewModel = counting(stocktake.makeViewModel(state))
    expect(viewModel.error).toEqual(Opt.some("refused"))
    expect(viewModel.items.map(({ viewModel }) => viewModel.entry._tag)).toEqual(["Editable", "Editable"])
    expect(viewModel.submit._tag).toBe("Ready")
    expect(textOf(stocktake.makeViewModel(typed(state, { i1: "9" })), "i1")).toBe("9")
  })

  test("a successful submit closes the stock-take, stops the scanner, and counts the items that differ", () => {
    // Two items differ and one agrees, so that neither those that agree nor all of them make the same count.
    const three = [...items, { id: "i3", code: "C-WASHER", name: "Washers", expected: 7 }]
    const ready = typed(stored([{ _tag: "Loaded", items: three }], start.state), {
      i1: "10",
      i2: "5",
      i3: "6"
    })
    const submitting = applyAll(update, [{ _tag: "SubmitClicked" }], ready).state
    const state = stored([{ _tag: "SubmitSucceeded" }], submitting)
    const viewModel = stocktake.makeViewModel(state)
    expect(viewModel).toMatchObject({ _tag: "Closed", total: 21, differing: 2 })
    expect(stocktake.subscriptions(state)).toEqual([])
    expect(update(typedAt(ready, "i1", "11"))(state)).toBe(reject)
  })

  test("dies on an answer or a scan that cannot arrive", () => {
    const closed =
      applyAll(update, [{ _tag: "SubmitClicked" }, { _tag: "SubmitSucceeded" }], typed(loaded, { i1: "1", i2: "1" }))
        .state
    expect(() => update({ _tag: "Scanned", code: "C-BOLT" })(closed)).toThrow(InvariantDefect)
    expect(() => update({ _tag: "ScannerDisconnected" })(closed)).toThrow(InvariantDefect)
    expect(() => update({ _tag: "Loaded", items })(loaded)).toThrow(InvariantDefect)
    expect(() => update({ _tag: "LoadFailed", error: "offline" })(loaded)).toThrow(InvariantDefect)
    expect(() => update({ _tag: "SubmitSucceeded" })(loaded)).toThrow(InvariantDefect)
    expect(() => update({ _tag: "SubmitFailed", error: "refused" })(loaded)).toThrow(InvariantDefect)
    const ended = applyAll(update, [{ _tag: "ScannerDisconnected" }], loaded).state
    expect(() => update({ _tag: "Scanned", code: "C-BOLT" })(ended)).toThrow(InvariantDefect)
    expect(() => update({ _tag: "ScannerDisconnected" })(ended)).toThrow(InvariantDefect)
  })

  test("rejects what is typed for an item that is not there", () => {
    expect(update({ _tag: "CountTyped", id: "missing", value: "1" })(loaded)).toBe(reject)
  })
})

// Any valid state: any text in an open sheet, whole numbers in one that is submitted or closed.
const text = fc.oneof(fc.constant(""), fc.nat(30).map(String), fc.constantFrom("3x", " 2", "-1"))
const whole = fc.nat(30).map(String)

const lines = (texts: ReadonlyArray<string>) => items.map((item, index) => ({ ...item, text: texts[index] ?? "" }))

const states = (): fc.Arbitrary<State> => {
  const scanner = fc.constantFrom("Listening", "Disconnected").map((tag) =>
    tag === "Listening" ? Listening.Listening() : Listening.Disconnected()
  )
  const unknown = fc.array(fc.constantFrom("u1", "u2", "u3"), { maxLength: 5 })
  const wholes = fc.array(whole, { minLength: 2, maxLength: 2 })
  const open = fc.record({ texts: fc.array(text, { minLength: 2, maxLength: 2 }), error: fc.option(fc.string()) })
    .map(({ texts, error }) => Counts.Open({ lines: lines(texts), error: Opt.fromNullishOr(error) }))
  const locked = wholes.map((texts) => Counts.Locked({ lines: lines(texts) }))
  const counting = fc.record({ scanner, unknown, counts: fc.oneof(open, locked) }).map(Sheet.Counting)
  const closed = wholes.map((texts) => Sheet.Closed({ lines: lines(texts) }))
  return fc.oneof(
    fc.constant(null).map(() => Load.Loading()),
    fc.string().map((error) => Load.Failed({ error })),
    fc.oneof(counting, closed).map((sheet) => Load.Loaded({ sheet }))
  ).map((load) => ({ aisle: "A3", load }))
}

// The text that a test fills into what is typed, from the text that the count shows.
type Fill = (shown: string) => string

// What a view model holds, a case at a time, in the order the view draws it: the scanner's control, what is typed into
// each count that can be typed into, filled with a text, and the submit.
const typedInto = (lines: ReadonlyArray<ItemLine>, fill: Fill): ReadonlyArray<Message> =>
  lines.flatMap(({ viewModel: { entry } }): ReadonlyArray<Message> =>
    entry._tag === "Editable" ? [{ ...entry.typed, value: fill(entry.text) }] : []
  )

const messagesOf = (viewModel: ViewModel, fill: Fill): ReadonlyArray<Message> => {
  switch (viewModel._tag) {
    case "Loading":
      return []
    case "LoadFailed":
      return [viewModel.retry]
    case "Counting":
      return [
        ...(viewModel.scanner._tag === "Disconnected" ? [viewModel.scanner.reconnect] : []),
        ...typedInto(viewModel.items, fill),
        ...(viewModel.submit._tag === "Ready" ? [viewModel.submit.submit] : [])
      ]
    case "Closed":
      return typedInto(viewModel.items, fill)
  }
}

// What a user could ask, a tag at a time. What is typed is the text given, at every item the view model lists, so that
// a count that takes it where it is drawn read-only is missing.
const candidatesOf = (viewModel: ViewModel, text: string): ReadonlyArray<Message> =>
  Object.values(
    {
      CountTyped: viewModel._tag === "Counting" || viewModel._tag === "Closed"
        ? viewModel.items.map(({ id }) => ({ _tag: "CountTyped", id, value: text }) as const)
        : [],
      RetryClicked: [{ _tag: "RetryClicked" }],
      // The answers of the server, to the load and, below, to the submit.
      Loaded: [],
      LoadFailed: [],
      // The scanner's feed, a subscription.
      Scanned: [],
      ScannerDisconnected: [],
      ReconnectClicked: [{ _tag: "ReconnectClicked" }],
      SubmitClicked: [{ _tag: "SubmitClicked" }],
      SubmitSucceeded: [],
      SubmitFailed: []
    } satisfies { [Tag in Message["_tag"]]: ReadonlyArray<Extract<Message, { _tag: Tag }>> }
  ).flat()

/** The texts that the counts of a view model show. */
const shownTexts = (viewModel: ViewModel): ReadonlyArray<string> =>
  viewModel._tag === "Counting" || viewModel._tag === "Closed"
    ? viewModel.items.map(({ viewModel }) => viewModel.entry.text)
    : []

describe("the view model", () => {
  // What is typed is filled with a text drawn, other than any that a count shows: typing the text that a count holds
  // changes nothing.
  test("holds what update accepts, all of it, and each acts once when sent twice", async () => {
    await fc.assert(fc.property(states(), text, (state, typed) => {
      const viewModel = stocktake.makeViewModel(state)
      fc.pre(!shownTexts(viewModel).includes(typed))
      expect(dispatchViolations(update, {
        state,
        held: messagesOf(viewModel, () => typed),
        candidates: candidatesOf(viewModel, typed)
      })).toEqual([])
    }))
  })

  // The view, drawn with React in a DOM: the test uses each control of the page once, types into each count a text other
  // than the one it shows, and compares what they sent with what the reader returns.
  describe("the view", () => {
    const sentBy = inPage()

    test("sends what its view model holds", async () => {
      await fc.assert(fc.property(states(), (state) => {
        const viewModel = stocktake.makeViewModel(state)
        expect(sentBy(view, viewModel)).toEqual(messagesOf(viewModel, over))
      }))
    })
  })

  test("is data: equal states, built apart, have equal view models", async () => {
    await fc.assert(fc.property(fc.clone(states(), 2), ([one, other]) => {
      expect(one).not.toBe(other)
      expect(Equal.equals(stocktake.makeViewModel(one), stocktake.makeViewModel(other))).toBe(true)
    }))
  })

  test("the load and the scanner are listened to exactly where the view model shows them", async () => {
    await fc.assert(fc.property(states(), (state) => {
      const viewModel = stocktake.makeViewModel(state)
      const connected = viewModel._tag === "Counting" && viewModel.scanner._tag === "Listening"
      expect(stocktake.subscriptions(state)).toEqual(
        viewModel._tag === "Loading" ? [Key.Items({ aisle: state.aisle })] : connected ? [Key.Scanner()] : []
      )
    }))
  })
})

const serverOf = (options: Readonly<{ loadFailures?: number; submitFailures?: number }> = {}) => {
  let loadFailures = options.loadFailures ?? 0
  let submitFailures = options.submitFailures ?? 0
  const submitted: Array<ReadonlyArray<Counted>> = []
  const server = Server.of({
    load: () =>
      Effect.suspend(() => {
        if (loadFailures === 0) return Effect.succeed(items)
        loadFailures -= 1
        return Effect.fail(new ServerError({ message: "the server is unreachable" }))
      }),
    submit: (_, counts) =>
      Effect.suspend(() => {
        submitted.push(counts)
        if (submitFailures === 0) return Effect.void
        submitFailures -= 1
        return Effect.fail(new ServerError({ message: "the count was refused" }))
      })
  })
  return { server, submitted }
}

// What the scanner sends for the scans C-BOLT, nope and C-BOLT, then its end, as the scanner is unplugged.
const fed = [
  { _tag: "Scanned", code: "C-BOLT" },
  { _tag: "Scanned", code: "nope" },
  { _tag: "Scanned", code: "C-BOLT" },
  { _tag: "ScannerDisconnected" }
] satisfies ReadonlyArray<Message>

const idle = Scanner.of({ scans: Stream.never })

// What a subscription sends: a channel of Effect, which the test runs, with its end value as the last message.
const heardOf = (key: Key, { scanner = idle, server = serverOf().server }: Readonly<{
  scanner?: Scanner["Service"]
  server?: Server["Service"]
}>) =>
  Effect.runPromise(
    Channel.runCollect(stocktake.listen(key).pipe(Channel.concatWith(Channel.succeed))).pipe(
      Effect.provideService(Scanner, scanner),
      Effect.provideService(Server, server)
    )
  )

describe("the subscriptions", () => {
  test("the scanner sends each scan, then its end", async () => {
    const scanner = Scanner.of({ scans: Stream.make("C-BOLT", "nope", "C-BOLT") })
    expect(await heardOf(Key.Scanner(), { scanner })).toEqual(fed)
  })

  test("the load sends the items, or why it failed", async () => {
    const { server } = serverOf({ loadFailures: 1 })
    const load = Key.Items({ aisle: "A3" })
    expect(await heardOf(load, { server })).toEqual([{ _tag: "LoadFailed", error: "the server is unreachable" }])
    expect(await heardOf(load, { server })).toEqual([{ _tag: "Loaded", items }])
  })
})

const isItems = (key: unknown): boolean => Equal.equals(key, Key.Items({ aisle: "A3" }))

const isScanner = (key: unknown): boolean => Equal.equals(key, Key.Scanner())

describe("rehearse", () => {
  test("loads, takes the typed counts and submits them", async () => {
    const { server, submitted } = serverOf()
    const { viewModel, ignored } = await Effect.runPromise(
      rehearse(
        stocktake,
        Effect.fnUntraced(function*(rehearsal) {
          yield* rehearsal.hear(isItems, { _tag: "Loaded", items })
          yield* rehearsal.send((viewModel) => typing(viewModel, "i1", "10"))
          yield* rehearsal.send((viewModel) => typing(viewModel, "i2", "3"))
          yield* rehearsal.send(submitOf)
          yield* rehearsal.run((command) => command._tag === "Submit")
          return { viewModel: yield* rehearsal.viewModel, ignored: yield* rehearsal.ignored }
        }),
        { flags }
      ).pipe(Effect.provideService(Server, server))
    )
    expect(viewModel).toMatchObject({ _tag: "Closed", total: 13, differing: 1 })
    expect(submitted).toEqual([[{ id: "i1", counted: 10 }, { id: "i2", counted: 3 }]])
    expect(ignored).toEqual([])
  })

  test("a failed load, Retry, scans heard, an unplugged scanner, a failed submit, a closed stock-take", async () => {
    const { server, submitted } = serverOf({ submitFailures: 1 })
    const result = await Effect.runPromise(
      rehearse(
        stocktake,
        Effect.fnUntraced(function*(rehearsal) {
          expect((yield* rehearsal.viewModel)._tag).toBe("Loading")
          yield* rehearsal.hear(isItems, { _tag: "LoadFailed", error: "the server is unreachable" })
          const failed = yield* rehearsal.viewModel
          expect(failed).toMatchObject({ _tag: "LoadFailed", error: "the server is unreachable" })
          yield* rehearsal.send((viewModel) => viewModel._tag === "LoadFailed" ? Opt.some(viewModel.retry) : Opt.none())
          yield* rehearsal.hear(isItems, { _tag: "Loaded", items })
          // The feed, as the test of the scanner shows it sends it, then its end.
          for (const message of fed) yield* rehearsal.hear(isScanner, message)
          const unplugged = counting(yield* rehearsal.viewModel)
          expect(textOf(unplugged, "i1")).toBe("2")
          expect(unplugged.unknown).toEqual(Opt.some(["nope"]))
          expect(unplugged.scanner._tag).toBe("Disconnected")
          yield* rehearsal.send((viewModel) =>
            viewModel._tag === "Counting" && viewModel.scanner._tag === "Disconnected"
              ? Opt.some(viewModel.scanner.reconnect)
              : Opt.none()
          )
          // Plugged in again, the scanner reads one more code.
          yield* rehearsal.hear(isScanner, { _tag: "Scanned", code: "C-NUT" })
          yield* rehearsal.send((viewModel) => typing(viewModel, "i1", "10"))
          yield* rehearsal.send((viewModel) => typing(viewModel, "i2", "4"))
          yield* rehearsal.send(submitOf)
          const submitting = counting(yield* rehearsal.viewModel)
          expect(submitting.submit._tag).toBe("Submitting")
          // Nothing to type into while the counts are submitted.
          expect(Opt.isNone(typing(submitting, "i1", "11"))).toBe(true)
          yield* rehearsal.run((command) => command._tag === "Submit")
          const refused = counting(yield* rehearsal.viewModel)
          expect(refused.error).toEqual(Opt.some("the count was refused"))
          yield* rehearsal.send((viewModel) => typing(viewModel, "i2", "5"))
          yield* rehearsal.send(submitOf)
          yield* rehearsal.runAll
          return { viewModel: yield* rehearsal.viewModel, ignored: yield* rehearsal.ignored }
        }),
        { flags }
      ).pipe(Effect.provideService(Server, server))
    )
    expect(result.viewModel).toMatchObject({ _tag: "Closed", total: 15, differing: 1 })
    expect(result.ignored).toEqual([])
    expect(submitted).toEqual([
      [{ id: "i1", counted: 10 }, { id: "i2", counted: 4 }],
      [{ id: "i1", counted: 10 }, { id: "i2", counted: 5 }]
    ])
  })
})

describe("drive", () => {
  // As a run that died is started again: nothing of `init` runs, and the state says what it waits for.
  test("a stock-take started from a state that is loading loads by itself", async () => {
    const { server } = serverOf()
    const shown = await Effect.runPromise(
      drive(
        { ...stocktake, init: { state: { aisle: "A3", load: Load.Loading() } } },
        (driver) =>
          driver.waitFor((viewModel) => viewModel._tag === "Counting" ? Opt.some(viewModel.items) : Opt.none())
      ).pipe(Effect.provideService(Server, server), Effect.provideService(Scanner, idle))
    )
    expect(shown.map(({ id }) => id)).toEqual(["i1", "i2"])
  })

  test("a counter scans, types, submits, and sees the summary", async () => {
    const { server } = serverOf()
    const summary = await Effect.runPromise(
      drive(
        stocktake,
        Effect.fnUntraced(function*(driver) {
          // The scanner's feed is three scans, then it is unplugged.
          yield* driver.waitFor((viewModel) =>
            viewModel._tag === "Counting" && viewModel.scanner._tag === "Disconnected"
              ? Opt.some(viewModel)
              : Opt.none()
          )
          const scanned = yield* driver.waitFor((viewModel) => Opt.fromNullishOr(textOf(viewModel, "i1")))
          expect(scanned).toBe("2")
          yield* driver.send((viewModel) => typing(viewModel, "i2", "4"))
          yield* driver.send(submitOf)
          return yield* driver.waitFor((viewModel) => viewModel._tag === "Closed" ? Opt.some(viewModel) : Opt.none())
        }),
        { flags }
      ).pipe(
        Effect.provideService(Server, server),
        Effect.provideService(Scanner, Scanner.of({ scans: Stream.make("C-BOLT", "C-BOLT", "mystery") }))
      )
    )
    expect(summary.total).toBe(6)
    expect(summary.differing).toBe(1)
  })
})
