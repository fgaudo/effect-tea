// The messages of the pages are built by the test: the parent's are `{ _tag: <page>, message }`.
import { forwardTo, InvariantDefect, reject } from "@fgaudo/effect-tea"
import { record, replay, sessionCodec } from "@fgaudo/effect-tea/recorder"
import { applyAll, dispatchViolations, drive, rehearse, stateOf } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as Schema from "effect/Schema"
import * as fc from "fast-check"
import { inPage } from "../page.test_dom.ts"
import * as About from "./about.ts"
import { app, type Message, type State, type ViewModel } from "./app.ts"
import type * as Clock from "./clock.ts"
import { view } from "./view.tsx"

const aboutClicked: Message = { _tag: "Clock", message: { _tag: "AboutClicked" } }
const backClicked: Message = { _tag: "About", message: { _tag: "BackClicked" } }
const ticked = (millis: number): Message => ({
  _tag: "Clock",
  message: { _tag: "Ticked", now: DateTime.makeUnsafe(millis) }
})

const maybe = <A>(value: fc.Arbitrary<A>): fc.Arbitrary<Opt.Option<A>> =>
  fc.oneof(fc.constant(Opt.none()), value.map(Opt.some))

const time = fc.nat().map((millis) => DateTime.makeUnsafe(millis))

// Any valid state, made anew on each draw. A state of the app is made from the parent's own, which says whether About
// is there, and from the states its pages are in: `stateOf` starts each page the own state lists, and puts it in the
// state given. About opens at the time the Clock shows, and the Clock does not tick under it: both hold that time.
// About's saying, once picked, is one of its own.
const state: fc.Arbitrary<State> = fc
  .record({
    maybeNow: maybe(time),
    format: fc.constantFrom<Clock.Format>("Iso", "Unix"),
    about: maybe(maybe(fc.constantFrom(...About.sayings)))
  })
  .map(({ about, format, maybeNow }) =>
    Opt.match(about, {
      onNone: () => stateOf(app, { about: Opt.none() }, { Clock: { maybeNow, format } }),
      onSome: (maybeSaying) =>
        stateOf(app, { about: Opt.some({ openedAt: maybeNow }) }, {
          Clock: { maybeNow, format },
          About: { openedAt: maybeNow, maybeSaying }
        })
    })
  )

// #region codec
const Time = Schema.Option(Schema.DateTimeUtc)
const Format = Schema.Literals(["Iso", "Unix"])

// The schemas of the own messages and state of each page, which the app takes by their names.
const clock = {
  message: Schema.TaggedUnion({
    Ticked: { now: Schema.DateTimeUtc },
    AboutClicked: {},
    FormatPicked: { format: Format }
  }),
  state: Schema.Struct({ maybeNow: Time, format: Format })
}
const about = {
  message: Schema.TaggedUnion({ SayingPicked: { saying: Schema.String }, BackClicked: {} }),
  state: Schema.Struct({ openedAt: Time, maybeSaying: Schema.Option(Schema.String) })
}
const codec = sessionCodec(app, {
  state: Schema.Struct({ about: Schema.Option(Schema.Struct({ openedAt: Time })) }),
  children: { Clock: clock, About: about }
})
// #endregion codec

// What the view model holds: the message of the page on top, wrapped as the parent receives it, in the order the view
// draws them, for the test of the view below.
const messagesOf = ({ page }: ViewModel): ReadonlyArray<Message> =>
  page._tag === "Clock"
    ? [
      {
        _tag: "Clock",
        message: page.viewModel.format._tag === "Iso" ? page.viewModel.format.toUnix : page.viewModel.format.toIso
      },
      { _tag: "Clock", message: page.viewModel.openAbout }
    ]
    : [{ _tag: "About", message: page.viewModel.back }]

// What a user could ask of each page, a tag at a time: not the ticks, which only the clock sends, nor the saying,
// which only About's command answers with.
const clockClicks: ReadonlyArray<Clock.Message> = Object.values(
  {
    AboutClicked: [{ _tag: "AboutClicked" }],
    FormatPicked: [{ _tag: "FormatPicked", format: "Iso" }, { _tag: "FormatPicked", format: "Unix" }],
    Ticked: []
  } satisfies { [Tag in Clock.Message["_tag"]]: ReadonlyArray<Extract<Clock.Message, { _tag: Tag }>> }
).flat()

const aboutClicks: ReadonlyArray<About.Message> = Object.values(
  {
    BackClicked: [{ _tag: "BackClicked" }],
    SayingPicked: []
  } satisfies { [Tag in About.Message["_tag"]]: ReadonlyArray<Extract<About.Message, { _tag: Tag }>> }
).flat()

// What a user could ask of the app: a new page, or a new message of one, does not compile here until the test
// says what a user could ask with it.
const userMessages: ReadonlyArray<Message> = Object.values(
  {
    Clock: clockClicks.map((message) => ({ _tag: "Clock", message })),
    About: aboutClicks.map((message) => ({ _tag: "About", message }))
  } satisfies { [Tag in Message["_tag"]]: ReadonlyArray<Extract<Message, { _tag: Tag }>> }
).flat()

/** The pages whose subscriptions run, from the keys the library puts under each page's name. */
const listening = (state: State) => app.subscriptions(state).map((key) => key._tag)

describe("pages", () => {
  describe("navigation", () => {
    test("the Clock asks for About, which opens over it and loads its saying", () => {
      const { state, commands } = applyAll(app.update, [aboutClicked], app.init.state)
      expect(Opt.map(state.children.About, (about) => about.state)).toEqual(
        Opt.some(About.about.init({ openedAt: Opt.none() }).state)
      )
      // The Clock was the first child started, and About is the second: its command says so, and so will its answer.
      expect(commands).toEqual([{ _tag: "About", instance: 2, command: About.Command.PickSaying() }])
    })

    test("About starts from the time the Clock showed when it was asked for", () => {
      const { state } = applyAll(app.update, [ticked(0), aboutClicked], app.init.state)
      expect(Opt.map(state.children.About, (about) => about.state.openedAt)).toEqual(
        Opt.some(Opt.some(DateTime.makeUnsafe(0)))
      )
    })

    test("About asks to be left, and the Clock is back as it was", () => {
      const opened = applyAll(app.update, [ticked(0), aboutClicked], app.init.state).state
      const { state, commands } = applyAll(app.update, [backClicked], opened)
      expect(commands).toEqual([])
      expect(state.own).toEqual({ about: Opt.none() })
      expect(state.children.About).toEqual(Opt.none())
      expect(Opt.map(state.children.Clock, (clock) => clock.state)).toEqual(
        Opt.some({ maybeNow: Opt.some(DateTime.makeUnsafe(0)), format: "Iso" })
      )
    })

    test("the Clock stops ticking while About is over it", () => {
      expect(listening(app.init.state)).toEqual(["Clock"])
      expect(listening(applyAll(app.update, [aboutClicked], app.init.state).state)).toEqual([])
    })

    test("the Clock shows the format picked, and rejects the format it shows", () => {
      const toUnix: Message = { _tag: "Clock", message: { _tag: "FormatPicked", format: "Unix" } }
      const toIso: Message = { _tag: "Clock", message: { _tag: "FormatPicked", format: "Iso" } }
      const shown = ({ page }: ViewModel) => page._tag === "Clock" ? page.viewModel.time : page._tag
      const { state: iso, commands } = applyAll(app.update, [ticked(90_000)], app.init.state)
      expect(commands).toEqual([])
      expect(shown(app.makeViewModel(iso))).toBe("1970-01-01T00:01:30.000Z")
      expect(app.update(toIso)(iso)).toBe(reject)
      const { state: unix, commands: picked } = applyAll(app.update, [toUnix], iso)
      expect(picked).toEqual([])
      expect(shown(app.makeViewModel(unix))).toBe("90")
      expect(app.update(toUnix)(unix)).toBe(reject)
    })

    test("About takes the saying it picked", () => {
      const opened = applyAll(app.update, [aboutClicked], app.init.state).state
      const picked: Message = { _tag: "About", message: { _tag: "SayingPicked", saying: About.sayings[0] } }
      const { state, commands } = applyAll(app.update, [picked], opened)
      expect(commands).toEqual([])
      expect(Opt.map(state.children.About, (about) => about.state.maybeSaying)).toEqual(
        Opt.some(Opt.some(About.sayings[0]))
      )
    })

    // About picks its saying once: a second answer cannot arrive.
    test("dies on a saying picked once About has one", () => {
      const shown = { openedAt: Opt.none(), maybeSaying: Opt.some(About.sayings[0]) }
      expect(() => About.update({ _tag: "SayingPicked", saying: About.sayings[1] })(shown)).toThrow(InvariantDefect)
    })
  })

  test("the view model holds what update accepts, all of it, and each acts once when sent twice", async () => {
    // Under About, the Clock's format would change on the page hidden below it: held back on purpose. Its About
    // would do nothing there, so it is no control missing.
    await fc.assert(fc.property(state, (before) => {
      expect(dispatchViolations(app.update, {
        state: before,
        held: messagesOf(app.makeViewModel(before)),
        candidates: userMessages,
        withheld: (message, state) =>
          message._tag === "Clock" && message.message._tag === "FormatPicked" && Opt.isSome(state.own.about)
      })).toEqual([])
    }))
  })

  // The view, drawn with React in a DOM: the test uses each control of the page once, each page's through its own
  // dispatch, and compares what they sent with what the reader returns.
  describe("the view", () => {
    const sentBy = inPage()

    test("sends what its view model holds", async () => {
      await fc.assert(fc.property(state, (before) => {
        const viewModel = app.makeViewModel(before)
        expect(sentBy(view, viewModel)).toEqual(messagesOf(viewModel))
      }))
    })
  })

  // Two equal states built apart, as `fc.clone` draws them, give two equal view models, which a function in a view
  // model would break, being made anew by each `makeViewModel`.
  test("the view model is data: equal states, built apart, have equal view models", async () => {
    await fc.assert(fc.property(fc.clone(state, 2), ([one, other]) => {
      expect(one).not.toBe(other)
      expect(Equal.equals(app.makeViewModel(one), app.makeViewModel(other))).toBe(true)
    }))
  })

  test("the app listens to the Clock exactly where the view model shows the Clock", async () => {
    await fc.assert(fc.property(state, (before) => {
      expect(listening(before)).toEqual(app.makeViewModel(before).page._tag === "Clock" ? ["Clock"] : [])
    }))
  })

  test("About receives its saying through the parent", async () => {
    const state = await Effect.runPromise(rehearse(
      app,
      Effect.fnUntraced(function*(rehearsal) {
        yield* rehearsal.send(({ page }) =>
          page._tag === "Clock" ? Opt.some({ _tag: "Clock", message: page.viewModel.openAbout }) : Opt.none()
        )
        yield* rehearsal.run((command) => command._tag === "About")
        return yield* rehearsal.state
      })
    ))
    expect(Opt.isSome(Opt.flatMap(state.children.About, (about) => about.state.maybeSaying))).toBe(true)
  })

  // As it runs: a user opens About with the Clock's own message, through the Clock's dispatch, asked for at each
  // view model, as a view asks for it each time it is drawn.
  test("a user opens About, and the Clock's dispatch is the same function every time it is asked for", async () => {
    const clockDispatches = new Set<unknown>()
    await Effect.runPromise(drive(
      app,
      Effect.fnUntraced(function*(driver) {
        const clock = () => {
          const dispatch = forwardTo(driver.dispatch, "Clock")
          clockDispatches.add(dispatch)
          return dispatch
        }
        const open = yield* driver.waitFor(({ page }) => {
          const dispatch = clock()
          return page._tag === "Clock" && page.viewModel.time !== ""
            ? Opt.some(() => dispatch(page.viewModel.openAbout))
            : Opt.none()
        })
        open()
        yield* driver.waitFor(({ page }) => {
          clock()
          return page._tag === "About" ? page.viewModel.saying : Opt.none()
        })
      }),
      { patience: "3 seconds" }
    ))
    expect(clockDispatches.size).toBe(1)
  })

  test("a run with a page opened over the other plays again from its JSON, from its start or from a later state", async () => {
    for (const limit of [2, 100]) {
      const recorder = record(app, { limit })
      const shown = await Effect.runPromise(drive(
        recorder.program,
        Effect.fnUntraced(function*({ viewModel, send, waitFor }) {
          const openAbout = ({ page }: ViewModel): Opt.Option<Message> =>
            page._tag === "Clock" ? Opt.some({ _tag: "Clock", message: page.viewModel.openAbout }) : Opt.none()
          const goBack = ({ page }: ViewModel): Opt.Option<Message> =>
            page._tag === "About" ? Opt.some({ _tag: "About", message: page.viewModel.back }) : Opt.none()
          const saying = waitFor(({ page }) => page._tag === "About" ? page.viewModel.saying : Opt.none())
          yield* waitFor(({ page }) =>
            page._tag === "Clock" && page.viewModel.time !== "" ? Opt.some(page) : Opt.none()
          )
          yield* send(openAbout)
          yield* saying
          yield* send(goBack)
          yield* send(openAbout)
          yield* saying
          return yield* viewModel
        }),
        { patience: "3 seconds" }
      ))
      const session = Opt.getOrThrow(recorder.latest())
      expect(session._tag).toBe(limit === 2 ? "FromState" : "FromStart")
      const read = Schema.decodeUnknownSync(codec)(JSON.parse(JSON.stringify(Schema.encodeSync(codec)(session))))
      const { alike, state } = replay(app, read)
      expect(alike).toBe(true)
      expect(app.makeViewModel(Opt.getOrThrow(state))).toEqual(shown)
    }
  })
})
