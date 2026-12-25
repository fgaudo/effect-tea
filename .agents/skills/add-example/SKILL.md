---
name: add-example
description: How to add or change an example of @fgaudo/effect-tea under examples/: the files one has, the bridges and the helpers they share, how the examples are checked, tested and run in the browser, and their row in the README. Use when adding an example, changing one, or changing the bridge or the helpers the examples share.
---

# Add an example

The examples are complete programs, checked like the library, that show its concepts and its testing tools; the site
runs them in the browser. The ones to copy are [`examples/counter`](../../../examples/counter) (one program, the
cheapest tests, a view for each renderer) and [`examples/pages`](../../../examples/pages) (a parent, children there
by its state and started from flags, events, `forwardTo`).

## The folder

```
examples/<name>/
├─ <name>.ts        the program; a parent's children in a module each (pages/about.ts, pages/clock.ts)
├─ view.tsx         its view, with React (view-react.tsx and view-snabbdom.ts in counter and form)
├─ main.tsx         starts it in the browser
├─ index.html       the page that runs it
└─ <name>.test.ts   its tests, showing the testing tools on it
```

The bridges are entries of the package, in [`bridges/`](../../../bridges):

```
bridges/
├─ snabbdom.ts               View, and drawInto for a program started
├─ snabbdom-testing.ts       messagesSentBy, to check that a view draws what its model holds
├─ snabbdom-preload.ts       what bun test loads first (bunfig.toml), so that snabbdom loads without a DOM
├─ react.ts                  View, Host, HostProps, Fork, and Draw for a program started apart
├─ snabbdom.test.ts          the snabbdom bridge's tests, in a DOM
├─ snabbdom.test_views.ts    the views of the shared tests, drawn with snabbdom
├─ example.test.ts           the shared tests, on the bridge that the guide shows (examples/bridge.ts)
├─ snabbdom-testing.test.ts  the tests of messagesSentBy, without a DOM, and against snabbdom, in a DOM
├─ react.test.ts             the React bridge's tests, beside snabbdom over one run, in a DOM
├─ react-kept.test.ts        what Host lets go of: bun test alone
├─ browser.test.ts           what only a real browser shows: bun run test:browsers alone
├─ fast-refresh.test.ts      React under Fast Refresh, in a page of its own: bun run test:browsers alone
├─ fast-refresh.test_hook.ts React's refresh runtime, hooked into React DOM before React DOM loads
└─ bridge.test_suite.ts      the tests every bridge passes, given each renderer's Bridge
```

A change of a bridge reads first what the bridges keep,
[`docs/invariants/bridges.md`](../../../docs/invariants/bridges.md), with "A step, and who may enter it" of
[`docs/invariants.md`](../../../docs/invariants.md), and what was rejected of them,
[`docs/rejected/bridges.md`](../../../docs/rejected/bridges.md).

What a bridge gives a user's tests (`snabbdom-testing.ts`, `snabbdom-preload.ts`) is code of the bridge, not a file of
the repository's tests. Every example is drawn with React, and [`counter`](../../../examples/counter) and
[`form`](../../../examples/form) alone with snabbdom too, to show that a program does not change with its renderer: each
has a `view-snabbdom.ts` and a `view-react.tsx`, and its `main.tsx` draws one run with both, into the `#snabbdom` and
`#react` of its page. Its test checks the snabbdom view; the React view is checked by the bridge's tests. The bridges'
tests in a DOM (happy-dom) run in Chromium, Firefox and WebKit too (`bun run test:browsers`).

[`examples/react-native`](../../../examples/react-native) draws `counter` and `form` on React Native, and `notes.ts`,
a parent of its own whose page comes and goes, with the device's back button: `views.tsx`, an `App.tsx` that draws
`counter` and `form` with `Host`, and starts `notes` itself, answering the back button from its `App`, and
`views.test_jest.tsx`, their tests under React Native's jest preset. The program of the notes is tested in
`notes.test.ts`, by `bun test`.
`bun run test:react-native` (`tools/react-native/check.ts`) copies the folder, and those of `counter` and `form`, from
the packed package into a project of its own with React Native, where it typechecks them, bundles the application with
Metro and Hermes, and runs the tests of the views. `tsc -p examples` and oxlint leave its `.tsx` files out, each by
one glob, and `bun test` takes no `.test_jest.tsx`. Under jest, `TextInput` is a mock that draws the props the view
wrote: a test there checks nothing of what the native view holds, and none is written as if it did.

In `examples/` itself are [`README.md`](../../../examples/README.md),
[`bridge.ts`](../../../examples/bridge.ts), the small bridge that "Writing a bridge" shows and no example draws with,
[`page.test_dom.ts`](../../../examples/page.test_dom.ts), the DOM of the tests of the views, and the shared
[`style.css`](../../../examples/style.css) and [`tsconfig.json`](../../../examples/tsconfig.json).

## The rules

- **An example is a consumer.** It imports the package by its name, never by a relative path. `tsc -p examples` checks
  it with the `bun` condition and the `DOM` lib, and `bun run smoke` with `strict` alone, as a project that copies it
  may have no other option on. The examples are published, for the documents that link them, but nothing of the package
  imports them; snabbdom and React are optional peers, for the bridges alone.
- **`main.tsx`** finds `#app`, and renders `<Host program={program} view={view} />` in a React root, with a `fork` that
  provides the services. A program whose handle something else needs (`school`), or drawn twice (`counter`, `form`), is
  started with `start`, drawn with `<Draw app={app} view={view} />`, and run with `Effect.runFork(logCrash(run))`:
  `logCrash`, of `examples/crash.ts`, is the one place that says how such a crash is reported (`test/guide.test.ts`).
  `list` does so too, for the guide's "Running".
- **`index.html`** has the title `<Name> · effect-tea`, the shared `../style.css`, a header with the name, one sentence
  on what it shows and a "Source" link to `https://github.com/fgaudo/effect-tea/tree/main/examples/<name>`, the `#app`
  element and `<script type="module" src="./main.tsx">`.
- **The program** follows the guide: one state machine per concern, as a tagged union, never flags; `reject` for a
  message that may arrive and does not apply, and a thrown error for one that cannot arrive, which the test checks as
  a defect.
- **The view** follows the guide. With snabbdom, whose props module never removes a prop, it sets a prop such as
  `disabled` in every case (`counter/view-snabbdom.ts`). A value
  that an element holds is drawn as the guide's "What an element gives" says: a native controlled element with the
  value its model holds, no key, and a handler that sends the message that its model holds for it, filled
  with what the element holds.
  What the bridges leave out ("Bridges", "What is left out") is used by no example. A control drawn by the
  program, as a slider, has its press and the moves of its drag messages of the model, heard by the element, which
  captures the pointer (`volume`). A child's view is a component made with `memo`, given `model` and
  `dispatch` (`pages/view.tsx`). dprint takes the comma out of `<A,>`, which a `.tsx` needs: a generic function is no
  arrow there.
- **An example that needs more than the guide gives is a change of design**, decided first ("Deciding" in
  `AGENTS.md`): a renderer other than those of the bridges; a view that takes more than its model and its dispatch;
  something on screen kept outside the program's state; a rule of the guide the example needs in order to be allowed.
- **Messages live in the model**: a test reads them with a reader of its own, `messagesOf(model)`. A parent's reader
  calls its children's and wraps what they return; a child's reader that two tests need lies in a module of its own
  (`timer/timer.test_reader.ts`).
- **A bridge owes no `messagesSentBy`.** The snabbdom bridge has one, and `counter` and `form` check that
  `messagesSentBy(view, model)` equals `messagesOf(model)`. Every view of React is checked the same with
  `sentBy(view, model)`, which `inPage` gives (`page.test_dom.ts`): React draws the view alone in a DOM, with a
  dispatch that records, and each button, field and link of the page is used in turn. One that sends nothing must be
  drawn locked. A control of another kind names its selector and its use (`volume.test.ts`). So the reader lists the
  messages in the order the view draws them. On React Native, a test acts on each control (`views.test_jest.tsx`). A
  change of what both bridges draw is made to both: the shared suite checks it.
- **The test** shows the testing tools, from the cheapest that proves the point: `applyAll` and `dispatchViolations`
  always, then `rehearse` or `drive`. The program as it runs is tested with `drive`, which fails on a defect
  that the run meets as it stops; a test that needs an option of `start` forks the run, interrupts it and reads its exit
  (`bounce`), never `Effect.raceFirst(run, …)`, which drops that exit. Its world answers late, and out of order, as a
  real one does: a wait that lasts longer than it asks, by a clock of the test's own, since a `TestClock` is never late
  (`waits.test.ts`), and two answers that come in the other order. The candidates of tagged messages are a record
  with an entry for each tag, checked with
  `satisfies { [Tag in Message['_tag']]: ReadonlyArray<Extract<Message, { _tag: Tag }>> }` and flattened, a parent's
  from its children's (`pages/app.test.ts`): a tag no user sends has `[]`, and a comment says who sends it. A new check
  of this kind is seen to fail on a model that shows what `update` rejects, and
  on a reader that forgets a field. Another check that needs a DOM goes into the bridges' tests:
  `bridge.test_suite.ts` for every bridge, the bridge's own test for one renderer, `browser.test.ts` for what only a
  real browser shows. A view whose handlers follow several events of one act (`volume/view.test.ts`), or that draws only
  what changed (`stocktake/view.test.tsx`), is tested in a DOM beside it, and the act itself, made by a mouse, in
  `browser.test.ts`. What `main.tsx` alone does, and only a real browser shows, is tested beside it in
  `main.test_browser.ts` (`timer`), listed in `tools/browser/vitest.config.ts`. An element is compared with `toBe`, never inside `toEqual`, which walks what React
  puts on an element, and the program through it.

## Run it

```sh
bun run build
bun examples/<name>/index.html
```

Bun bundles the page, where the package resolves to `dist/`: hence the build first.

## Register it

- A row in the README's "Examples" table: what it shows, naming the concepts and the testing tools its test uses, and
  the live link `https://fgaudo.github.io/effect-tea/examples/<name>/`, which works after the next release.
- Nothing to add to the site: `site/build.ts` bundles every `examples/*/index.html`.

[`examples/timer`](../../../examples/timer) is the tutorial's application, one module per step (and `named.ts` and
`named-timers.ts` for its fourth step, "What the user types"), so that each step's code stays as its page shows it; its
`// #region` comments are the blocks the tutorial includes, as is that of
[`examples/bridge.ts`](../../../examples/bridge.ts) for the guide. A change to either keeps them, and the pages' prose,
true ([`release`](../release/SKILL.md)).
