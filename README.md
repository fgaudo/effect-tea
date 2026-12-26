# @fgaudo/effect-tea

[![CI](https://github.com/fgaudo/effect-tea/actions/workflows/ci.yml/badge.svg)](https://github.com/fgaudo/effect-tea/actions/workflows/ci.yml)

The Elm architecture on [Effect](https://effect.website) v4, for any renderer.

Your interface is one pure program. Its state, the messages that change it and the effects it asks for are all data.
So most of its tests are plain function calls: no runtime, no DOM, nothing to mock.

**[Try the timer](https://fgaudo.github.io/effect-tea/examples/timer/)** in the browser,
**[build it](https://fgaudo.github.io/effect-tea/documents/Tutorial.html)** in five short steps, or read the
**[documentation](https://fgaudo.github.io/effect-tea/)**: the guide, the API in full and every example running.

## What it is for

**The library is made for whole applications.** The interface is one program, and a bridge draws it: the library itself
draws nothing. The package has two bridges, `@fgaudo/effect-tea/react` for React, React Native among its renderers, and
`@fgaudo/effect-tea/snabbdom` for snabbdom. The
[tutorial](https://fgaudo.github.io/effect-tea/documents/Tutorial.html) builds an application, a step at a time.

**A program can also be one part of a page in React**, in an application that you do not want to rewrite. That is a
help, and not what the library is made for: a part alone seldom repays it (see [is it for you?](#is-it-for-you)).
`<Host program={program} view={view} />`, of `@fgaudo/effect-tea/react`, runs the program while it is mounted. The
component around it gives the program what its props say, with `input`, and hears its events, with `onEvent`. The
application's components may keep state and effects of their own beside the program
([view](https://fgaudo.github.io/effect-tea/documents/Guide.View.html#rules);
[coming from Elm or React](https://fgaudo.github.io/effect-tea/documents/Guide.Coming_from_Elm_or_React.html) maps the
rest).

## A taste

A form saves a name. The user taps "Save" twice, before the screen shows the first tap, as a quick double tap does on
React Native. Here is a test that the second tap does nothing, adapted from the tests of
[`examples/form`](examples/form):

```ts
test("a second tap while saving does nothing", () => {
  const { state, commands } = applyAll(update, [{ _tag: "SaveClicked" }], editing(" Ada "))
  expect(commands).toEqual([Command.Save({ name: "Ada" })])
  expect(update({ _tag: "SaveClicked" })(state)).toBe(reject)
})
```

Nothing ran, and nothing was mocked. The first tap moved the form to "saving". It also decided a command, which is a
value the test compares. Once the screen shows the saving state, the view model holds no save to send. But a second tap
can still arrive before that. The second tap makes no sense while the form is saving. So `update` rejects it, and the
running program ignores it. The rule lives in `update` alone: the view has no `isSaving` flag to remember.

## Why

The Elm architecture keeps the state in one place and changes it only through messages. This library adds:

- **Stale taps and late answers do no harm.** `update` may **reject** a message that makes no sense in the current
  state, and the run ignores it. Such a message is a second tap from a screen the state has moved past, or an answer
  that arrives when nothing waits for it any longer.
- **Effects are data you can assert.** Elm's `Cmd` is opaque: a test cannot see what `update` decided. Here a command
  is a value of your own type. `runCommand` turns it into an Effect, and a test asserts it by value.
- **A test checks the screen against the rules.** For any state a test generates, the testing tools check two things:
  that each control the view model holds is accepted and does something, and that the view model leaves out only what
  the test says it withholds. So no button does nothing, and none is missing.
- **A bug is loud.** A message that cannot arrive is a bug. `update` throws `defect` on it, and the run dies instead of
  hiding the bug. The app around the run decides what the user sees next: a crash screen, or the program started
  again (see [running](https://fgaudo.github.io/effect-tea/documents/Guide.Running.html)).
- **Composition is declared, not wired.** A parent says, from its own state, when each child is there, what it starts
  from and what it reads. The library keeps the children, and routes their messages, commands, subscriptions and view
  models.
- **Any renderer.** The library draws nothing, and a view is a function of its view model. The examples draw the same
  programs with React and with [snabbdom](https://github.com/snabbdom/snabbdom).

## How it works

You keep one **state**. A pure **`update`** changes it in response to messages. Effects never run inside `update`:
they are described as data (**commands**), or listened to (**subscriptions**). The view draws a **view model**, which is
made from the state, and sends the messages the view model holds. The guide draws the loop in
[anatomy of a program](https://fgaudo.github.io/effect-tea/documents/Guide.Anatomy_of_a_program.html).

Coming from Elm? Its `Model` is the **state** here, and it has no view model. The guide maps the rest, for Elm and
for React, in
[coming from Elm or React](https://fgaudo.github.io/effect-tea/documents/Guide.Coming_from_Elm_or_React.html),
and lists its words in a [glossary](https://fgaudo.github.io/effect-tea/documents/Guide.Glossary.html).

## Is it for you?

It fits when:

- you write a whole application with Effect, and want its interface held to the same standard;
- you like the Elm architecture, and miss it in TypeScript;
- the rules of a screen are worth testing: what can be tapped when, and what happens to an answer that comes late.

It probably does not when:

- you want the state your screens decide by in your components. Here it is the program's, and a view draws it from its
  view model ([view](https://fgaudo.github.io/effect-tea/documents/Guide.View.html)). What the platform keeps by itself,
  such as a hover, the focus, a scroll or an animation, is fine, and so is, with React, what the application's
  components keep beside the program;
- you want it for one part of a page in React alone. In five trials, such a part took from 27% to 76% more lines of
  code than with components and hooks, and one trial of the five advised the library. It cost the most where the facts
  of the part were mostly those of the page around it;
- you need more of a renderer than the package's bridges give. The bridges to snabbdom and to React draw the view model,
  send messages from any event of a native element, and draw native controlled elements: a text field, a select, a
  checkbox. What they leave out is in [bridges](https://fgaudo.github.io/effect-tea/documents/Guide.Bridges.html), and
  is left to a bridge of your own
  ([writing a bridge](https://fgaudo.github.io/effect-tea/documents/Guide.Writing_a_bridge.html));
- you are not on Effect 4.

It is at version 0.x, so the API still changes. [`CHANGELOG.md`](CHANGELOG.md) says how to upgrade over each breaking
change. The rules of the [Guide](https://fgaudo.github.io/effect-tea/documents/Guide.html) and the doc comments of the
API say what the library promises, at the version installed, and it promises nothing else.

## Installation

```sh
bun add @fgaudo/effect-tea effect
```

```sh
npm install @fgaudo/effect-tea effect
```

`effect` is a peer dependency: 4.1.6, or a newer Effect 4. The package ships JavaScript with declarations. Its
JavaScript is ES2022, without the class `static {}` blocks that some toolchains need a plugin for.
Use `moduleResolution` `nodenext` or `bundler`, and TypeScript 5.9 or newer, as Effect 4 does. Keep the compiler option
`strict` on: the library's types are checked under it alone. Under Bun, the `bun` export condition loads the TypeScript
sources instead.

The bridges, `@fgaudo/effect-tea/snabbdom` and `@fgaudo/effect-tea/react`, need their renderer, which you install
beside the package: `snabbdom` 3.6.4 or a newer 3.x, or `react` 19.3.0 or a newer 19.x. The bridge to React imports
`react` alone, and no renderer of React; what it says of a controlled element is checked with `react-dom`.
The package installs no renderer, and the rest of it needs none.

The bridge to React draws with React Native too, and the package needs nothing under Metro and Hermes. Under jest, with
React Native's preset, `effect` and `@fgaudo/effect-tea` are ES modules: let both through `transformIgnorePatterns`,
beside `react-native` in its negative lookahead, so that Babel transforms them, or the tests fail to parse.

## Quick start

A counter that cannot go below zero, in one file you can run as it is. There is no screen yet: the "renderer" here
only logs each view model, and clicks "increment" until the count reaches 3. `start` starts the program by plain code,
and gives `app`, the handle the renderer reads, and `run`, the effect that runs the program's effects. This one has no
effects, and is run all the same, as every program is. A click is applied when `dispatch` returns, so the next view
model can be read at once.

```ts
import { program, reject, start, type Update } from "@fgaudo/effect-tea"
import * as Effect from "effect/Effect"

type State = Readonly<{ count: number }>

type Message = "Increment" | "Decrement"

// The rule, asked by `update` and by `makeViewModel` alike.
const canDecrement = ({ count }: State) => count > 0

const update: Update<State, Message> = (message) => (state) => {
  if (message === "Increment") return { state: { count: state.count + 1 } }
  if (!canDecrement(state)) return reject // nothing to decrement
  return { state: { count: state.count - 1 } }
}

// At zero there is no `decrement`: the view model's shape says so.
type ViewModel =
  | Readonly<{ _tag: "AtZero"; count: number; increment: Message }>
  | Readonly<{
    _tag: "Counting"
    count: number
    increment: Message
    decrement: Message
  }>

const counter = program<{ state: State; viewModel: ViewModel; message: Message }>().make({
  init: { state: { count: 0 } },
  update,
  makeViewModel: (state) =>
    canDecrement(state)
      ? {
        _tag: "Counting",
        count: state.count,
        increment: "Increment",
        decrement: "Decrement"
      }
      : { _tag: "AtZero", count: state.count, increment: "Increment" }
})

const { app, run } = start(counter)
Effect.runPromise(run) // rejects if the program dies of a bug
for (let viewModel = app.viewModel(); viewModel.count < 3; viewModel = app.viewModel()) {
  console.log(viewModel.count)
  app.dispatch(viewModel.increment)
}
console.log(app.viewModel().count) // logs 0, 1, 2, 3
```

### With a view

The same program on a screen, in React ([`examples/counter`](examples/counter)). The view gets the view model,
draws it, and sends the messages the view model holds. It decides nothing: at zero the view model has no `decrement`, so
there is nothing to send.

```tsx
const view: View<ViewModel, Message> = (viewModel, dispatch) => (
  <main className="counter">
    {viewModel._tag === "Counting"
      ? <button type="button" onClick={() => dispatch(viewModel.decrement)}>−</button>
      : <button type="button" disabled>−</button>}
    <output>{viewModel.count}</output>
    <button type="button" onClick={() => dispatch(viewModel.increment)}>+</button>
  </main>
)

createRoot(root).render(<Host program={counter} view={view} />)
```

`View` and `Host` are the package's bridge to React, `@fgaudo/effect-tea/react`
([`bridges/react.ts`](bridges/react.ts)). `Host` starts the program, and runs it while it is mounted. A handler calls
`dispatch` itself: when it returns, `update` has seen the message. [`examples/counter`](examples/counter) draws the same
program with snabbdom.

### With its tests

The tests need neither the view nor a runtime ([`examples/counter`](examples/counter)). The second one checks, for
any count, that every message the view model holds is accepted, and that nothing `update` accepts is missing from it:

```ts
test("rejects going below zero", () => {
  expect(update("Decrement")({ count: 0 })).toBe(reject)
})

// What the view model holds: the messages of its controls, a case at a time.
const messagesOf = (viewModel: ViewModel): ReadonlyArray<Message> =>
  viewModel._tag === "Counting" ? [viewModel.decrement, viewModel.increment] : [viewModel.increment]

test("the view model holds what update accepts, all of it", async () => {
  await fc.assert(fc.property(fc.nat(1_000), (count) => {
    const state = { count }
    expect(dispatchViolations(update, {
      state,
      held: messagesOf(counter.makeViewModel(state)),
      candidates: ["Increment", "Decrement"],
      repeatable: () => true
    })).toEqual([])
  }))
})
```

A run that dies can become a test: `@fgaudo/effect-tea/recorder` keeps the messages of a run as data, plays them again
with no effect, and cuts them down to the few that it dies of
([recording a run](https://fgaudo.github.io/effect-tea/documents/Guide.Recording_a_run.html)).

What each piece is, and what else a program may have, is in the
[Guide](https://fgaudo.github.io/effect-tea/documents/Guide.html). The
[tutorial](https://fgaudo.github.io/effect-tea/documents/Tutorial.html)
builds a larger application the same way, a step at a time.

## Examples

[`examples/`](examples) holds complete programs, each with its tests. Each but [`recipes`](examples/recipes), the small
programs that the guide shows, is drawn with React, and two of them, `counter` and `form`, with
[snabbdom](https://github.com/snabbdom/snabbdom) too, in the same run, and with React Native in
[`examples/react-native`](examples/react-native). Try one in the browser, or run it: `bun run build`, then
`bun examples/<name>/index.html`. They are drawn with the package's bridges, `@fgaudo/effect-tea/snabbdom` and
`@fgaudo/effect-tea/react`, whose sources are in [`bridges/`](bridges). [`examples/README.md`](examples/README.md) says
where to start.

| Example                                 | What it is                                  | What it shows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Try it                                                          |
| --------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| [`counter`](examples/counter)           | the quick start, with a view                | The smallest program, tested with `applyAll`, `dispatchViolations` and `drive`. One run, drawn by snabbdom and by React, one under the other. A click in either is drawn by both                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | [live](https://fgaudo.github.io/effect-tea/examples/counter/)   |
| [`form`](examples/form)                 | a form that saves a name                    | What is typed, a message that the view model holds without its text, rejected by the shape of the state while it saves. A save through a service, its failure as a message, and a saving state that only the save's answer leaves. Tested with `rehearse`, and drawn by both renderers, each as a controlled `<input>`. Its run is recorded: a crash is reported with its session, without what was typed, and such a session becomes a test                                                                                                                                                                                                                                                                                                                                                                                                               | [live](https://fgaudo.github.io/effect-tea/examples/form/)      |
| [`volume`](examples/volume)             | two sliders, side by side                   | Sliders the program draws itself, because their bounds narrow. The press and the moves of a drag are messages held without the pointer and its point, which the view fills from the event and the track. The track captures the pointer that presses it, so no move is lost, and a second finger does not disturb the drag. Tested with `drive`, with `dispatchViolations` and the view given what the track and the pointer report, and with the bridge in a DOM                                                                                                                                                                                                                                                                                                                                                                                          | [live](https://fgaudo.github.io/effect-tea/examples/volume/)    |
| [`bounce`](examples/bounce)             | a ball that bounces to rest                 | An animation moved by equal steps of the state. A subscription sends a step for each `dt` of the screen's refreshes, then the part of the next step, which the state keeps to draw between two steps. Tested with `applyAll`, `dispatchViolations` and `drive`, and with `record` and `shrink` for a crash past the limit of a session                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | [live](https://fgaudo.github.io/effect-tea/examples/bounce/)    |
| [`pages`](examples/pages)               | a clock and an About page                   | Two pages under a parent, kept by the library, with `withChildren`, `forwardTo`, events and `listening`. A page there while its flags are, declared with `childWhen`. Tested with `rehearse`, `stateOf` and `drive`, and with `record`: the schemas of each page make those of a session of the app                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | [live](https://fgaudo.github.io/effect-tea/examples/pages/)     |
| [`school`](examples/school)             | a school's grades, a page at each address   | The route as the state: the address the page is opened at is its flags, and the address bar is bound to the `App`, which pushes the address of a link and hears back and forward in the call of each. A page that loads what it shows is a child, there while the route names it, its load a subscription that stops as the page is left, and a piece of work a child of its course, by its student. A link two levels down reaches the program by an event that each level passes on, and so does a grade to save: the program saves it, since a save outlives its page, and the pages read how it goes. Real links, which the view leaves to the browser when they open a tab. Tested with fast-check, `applyAll`, `stateOf`, `dispatchViolations` and `drive`                                                                                           | [live](https://fgaudo.github.io/effect-tea/examples/school/)    |
| [`list`](examples/list)                 | stopwatches by id, with a lock              | Children by id with `childById`, each listening to the clock only while it runs, and an `output` that says whether each runs. The list halts them with the `tell` of a step, in a module of its own typed with `OutputsOf` and `TellOf`. Its lock is the `input` of the stopwatches, given once from its state, which each reads, one added while locked too. A test with a `TestClock`                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | [live](https://fgaudo.github.io/effect-tea/examples/list/)      |
| [`stocktake`](examples/stocktake)       | the count of an aisle                       | What is typed into each count, a message with the item's id, which `update` stores while the counts are open. A load and a scanner as subscriptions whose end is a message, tested apart through `listen`. The view model of an item is kept while its line is the same, so a key draws one item. Tested with `rehearse` and `drive`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | [live](https://fgaudo.github.io/effect-tea/examples/stocktake/) |
| [`timer`](examples/timer)               | the tutorial's application                  | Named timers by id. Each name is typed, a message that the view fills, each timer ticks only while it runs, and the bell is a command. Tested with `rehearse`: `hear`, and what is typed with `send`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | [live](https://fgaudo.github.io/effect-tea/examples/timer/)     |
| [`recipes`](examples/recipes)           | the code of the guide's "Recipes"           | A small program for each need: a search that waits for the last key, a notice that goes by itself, a star shown before its answer, the pages of a list, a menu that Escape closes under `Host`, notes that go on after a crash, a payment that starts once it is saved, a seat whose late answer is given up, as is one held when its part leaves the page, which knows what the part holds and may buy it, the panel of a customer that the application saves, one whose crash is reported with its session, and a quiz that gives its answer to the page as the question changes. Tested with `applyAll`, `dispatchViolations`, `rehearse` and `drive`, with a `TestClock`, and in a DOM                                                                                                                                                                 | none: the guide shows the code                                  |
| [`react-native`](examples/react-native) | `counter`, `form` and notes on React Native | The views of `counter` and `form`, drawn with `Host` by `Pressable`, `Text` and a controlled `TextInput`: the programs and their tests do not change. A list of notes, whose page is a child there by its state and started again at each visit, read once with `Opt.all` of its instance, its view model and its output; a dispatch that names the instance, and the number as the page's key; started by the application with `start` and drawn with `Draw`; and the device's back button, answered by a listener over the `App`, which sends the press that the current view model holds, and refuses it where the view model holds none. The notes are tested with `applyAll`, and with `dispatchViolations` and `stateOf` on states drawn by fast-check, and the views with React Native's testing library under jest, by `bun run test:react-native` | none: it runs on a device                                       |

## Documentation

- The [tutorial](https://fgaudo.github.io/effect-tea/documents/Tutorial.html) builds an application step by step.
  Start here.
- The [Guide](https://fgaudo.github.io/effect-tea/documents/Guide.html) says what the library does and promises, one
  concept a page:
  - the pieces of a program:
    [anatomy](https://fgaudo.github.io/effect-tea/documents/Guide.Anatomy_of_a_program.html),
    [update](https://fgaudo.github.io/effect-tea/documents/Guide.Update.html),
    [view model](https://fgaudo.github.io/effect-tea/documents/Guide.View_model.html),
    [view](https://fgaudo.github.io/effect-tea/documents/Guide.View.html);
  - its effects:
    [commands](https://fgaudo.github.io/effect-tea/documents/Guide.Commands.html),
    [subscriptions](https://fgaudo.github.io/effect-tea/documents/Guide.Subscriptions.html),
    [rejections and defects](https://fgaudo.github.io/effect-tea/documents/Guide.Rejections_and_defects.html);
  - a larger program: [composition](https://fgaudo.github.io/effect-tea/documents/Guide.Composition.html), [events and external messages](https://fgaudo.github.io/effect-tea/documents/Guide.Events_and_external_messages.html),
    [structuring](https://fgaudo.github.io/effect-tea/documents/Guide.Structuring_a_program.html), [what an element gives](https://fgaudo.github.io/effect-tea/documents/Guide.What_an_element_gives.html);
  - running and testing it:
    [running](https://fgaudo.github.io/effect-tea/documents/Guide.Running.html),
    [recording a run](https://fgaudo.github.io/effect-tea/documents/Guide.Recording_a_run.html),
    [bridges](https://fgaudo.github.io/effect-tea/documents/Guide.Bridges.html),
    [testing](https://fgaudo.github.io/effect-tea/documents/Guide.Testing.html),
    [testing tools](https://fgaudo.github.io/effect-tea/documents/Guide.Testing_tools.html),
    [guarantees](https://fgaudo.github.io/effect-tea/documents/Guide.Guarantees.html),
    [writing a bridge](https://fgaudo.github.io/effect-tea/documents/Guide.Writing_a_bridge.html);
  - finding your way:
    [coming from Elm or React](https://fgaudo.github.io/effect-tea/documents/Guide.Coming_from_Elm_or_React.html),
    [glossary](https://fgaudo.github.io/effect-tea/documents/Guide.Glossary.html).
- The [API](https://fgaudo.github.io/effect-tea/modules.html) documents each export in full.

## How it is checked

What the library promises about a running program is written down, in the guide's
[guarantees](https://fgaudo.github.io/effect-tea/documents/Guide.Guarantees.html), and checked:

- **Under random histories.** A property test draws clicks, command answers, subscription messages and ends, releases
  and defects, among others, in random orders, and checks the guarantees on each. The guarantees list all that it
  draws. It runs every day in the CI, from a new seed.
- **By mutation.** Each check a guarantee rests on is taken out of the engine, one at a time, and a test must fail
  without it.
- **On two engines.** The library's tests run on JavaScriptCore, under Bun, and on V8, under Node.
- **As a consumer gets it.** A smoke test checks the packed package as Node and TypeScript consumers get it, and the
  report of the public API is committed, so no export changes unnoticed.

## Related

[effect-tea-persistent](https://fgaudo.github.io/effect-tea-persistent/) brings the same architecture to long-lived
entities on a server, whose state a database keeps. It is experimental, and not published yet.

## Development

- `bun run typecheck`, `bun run lint` and `bun run test` check the package and the examples, each test file with
  globals of its own. `bun run format` formats the code with dprint and applies Oxlint's fixes.
- `git config blame.ignoreRevsFile .git-blame-ignore-revs` makes `git blame` skip the commits that only format or
  rename, as GitHub does.
- `bun run build` compiles the package into `dist/`.
- `bun run smoke` checks the packed package as Node and TypeScript consumers get it. It typechecks the examples with
  `strict` alone too, and runs the tests of this page under Vitest and Node, on its program and on a broken one.
- `bun run test:react-native` checks the bridge to React on React Native. It installs the packed package beside React
  Native in a project of its own, typechecks [`examples/react-native`](examples/react-native) and runs the tests of its
  views with jest, bundles its application with Metro for iOS and Android, and compiles the bundles with Hermes.
  `--react-native <version>` installs another React Native.
- `bun run api` writes the report of the public API into `api/`, from `dist/`. The report is committed, and the CI
  fails when it differs from the declarations.
- `bun run test:node` runs the library's tests on Node, whose engine is V8. `bun run test` runs them on
  JavaScriptCore.
- `bun run test:browsers` runs the bridges' tests, those of the quiz of `examples/recipes`, and that of the bell of
  `examples/timer`, in Chromium, Firefox and WebKit, with Vitest and Playwright, after
  `bunx playwright install chromium firefox webkit`. `bun run test` runs those of the bridges and of the quiz on
  happy-dom.
- `bun run mutations` takes out each check that the engine's invariants rest on, one at a time. It fails when a test
  that must catch the missing check passes.
- `bun run interleavings` runs `src/interleaving.test.ts`, which `bun run test` leaves out. It searches random
  histories from a seed drawn on each run, under the scheduler of the tests, and the CI runs it every day.
  `INTERLEAVINGS_SEED` and `INTERLEAVINGS_RUNS` give it a seed and more runs.
- `bun run comments` checks the doc comments of `src/`, that each page of the guide that they name exists, that each
  section that the skill names exists, once, that the skill indexes the titles of the rules and the advice of each
  page, all of them and no others, and that a page of the guide stays under its ceiling of words, as does what is read
  before a change, by what it touches. It also checks that each item
  of "What you can rely on", in the guide's "Guarantees", is named by a mutation, and that each `describe` of
  `src/interleaving.test.ts` is named by an item. `bun run guarantees` prints each item with the properties of the
  search that check it, and with its mutations and the tests that kill them.
- `bun run inference` checks the types of programs written in each way they can be, with each supported TypeScript.
  It runs by hand, after a change of the types of `src/program.ts` or `src/compose.ts`. `bun run inference --run`
  plays the programs that compile with random messages, and fails on one that dies of a defect.

Changes are in [`CHANGELOG.md`](CHANGELOG.md). Open problems and possible improvements are in
[`ROADMAP.md`](ROADMAP.md). The rules for contributors and coding agents are in [`AGENTS.md`](AGENTS.md). The
procedures are in [`.agents/skills/`](.agents/skills): changing the API, adding an example, upgrading Effect, releasing,
and building the documentation site.

## License

[MIT](LICENSE) © Francesco Gaudenzi

## For coding agents

The package holds its documentation, at the version installed: the guide, the tutorial and the examples. Read
`skills/effect-tea/SKILL.md` in the package (`node_modules/@fgaudo/effect-tea/skills/effect-tea/SKILL.md`) first: it
says where each thing is. The rules for changing the library itself are in [`AGENTS.md`](AGENTS.md).
