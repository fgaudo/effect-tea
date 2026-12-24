---
name: guide-reader
description: How a reader's check of the documentation of @fgaudo/effect-tea is done: a subagent that has never seen the code builds a program for a requirement of its own, in a project of its own where the package is installed, from what the package ships alone (in a package check all of it, found as an agent at work finds it, with nothing that names it; in a closed check the guide, the tutorial and the declarations, with only the bridges of the examples), and reports every gap, with where it found each answer; where the check calls for them, acceptance tests the reader never sees, written before it starts by an examiner that never sees the library, are run on its program; a check of an upgrade, where an agent brings an application that exists to the new version from the package and its changelog alone; then what becomes of its report. Use when the author asks for a reader's check of the guide, or of pages of it, of the tutorial, of the skill, of the package, or of an upgrade.
---

# A reader's check of the documentation

A reader who has not seen the code builds a program from what the package ships at its version (`files` in
[`package.json`](../../../package.json)): the guide, the tutorial, the examples, the skill for coding agents
([`skills/effect-tea/SKILL.md`](../../../skills/effect-tea/SKILL.md)), the declarations with their doc comments, the
README and the changelog. What the reader gets wrong is what they lack. The reader never opens `docs/` nor the
package's `src/`. Since the library promises only what the guide's rules, the doc comments and "Guarantees" say, a
rule the reader could learn only from an example is a gap too, so the report says where each answer was found.

The reader works in a project of its own outside the repository. A check that builds a program is of one of two
modes, which differ in what of `examples/` and `bridges/` it reads:

- **Package**: all of it, found as a user's agent finds it: the brief names no file of the documentation, so the
  reader's path shows whether the README's "For coding agents" and the declarations lead to the skill and the guide.
  It is the mode for the tutorial, whose pages are built on `examples/timer/`, and for the skill.
- **Closed**: of `examples/` and `bridges/`, only what a user imports (`bridges/snabbdom.ts`, `bridges/react.ts`,
  `bridges/snabbdom-testing.ts` and `bridges/snabbdom-preload.ts`), and, where "Writing a bridge" is checked, the files
  that this page names. It checks what the guide teaches and the doc
  comments specify: a rule a reader of the package would copy from an example shows here as a guess. It is the mode
  for pages of the guide.

The two may run on one requirement: the difference of their reports is what the guide leaves to the examples. A third
mode builds nothing new: [a check of an upgrade](#a-check-of-an-upgrade) brings an application that exists to the new
version.

## Before it starts

1. The reader is a subagent, unless the author asks for a session of its own.
2. Choose the pages the check is for, or all of the guide and the tutorial, and the mode: closed for pages of the
   guide, package where the tutorial or the skill is among them, unless the author says otherwise.
3. Choose a requirement that needs every page the check is for, where no simpler design meets it: a reader rightly
   takes the smallest design, as the reader of the loading dock kept its trucks in the parent's state. A design the
   guide allows and does not require, as children by id, is checked by a closed check whose brief names its pages. In
   a check of the package no example may hold the requirement, since a reader would copy it, and in either mode no
   earlier check's requirement, listed here, may be taken again. A requirement varies along these, and takes at least
   one value that no check below took, which its entry names:
   - the renderer: snabbdom in a DOM; React, the program being a part of an application in React that keeps state of
     its own beside it; React Native, under jest; or none, with a node type of the reader's own and no DOM, as the
     lines of a terminal;
   - the start: from flags, or from nothing;
   - the shape: one program, children by id, children in fixed places, or a program split into modules;
   - the values that the user gives: a text typed and checked by the program, a value that an element reports (a
     checkbox, a range), or a choice among fixed values (a select, radio buttons);
   - the outside: a call that may fail, a feed that ends, a timer;
   - the reader's tests: messages written as literals, or built with constructors.

   The first seven below were drawn with snabbdom or with no renderer, and their users gave typed texts; their entries
   do not say the shape or the tests they took. A requirement that has no DOM has no acceptance tests through the page:
   the reader's own tests are all it has.
   - a chat room: a connection status from a server feed that ends, a draft refused when blank or offline, sends that
     may fail and are retried, a log and a composer as children, and a reconnect under a new key (2026-11-16, open).
   - a warehouse stock-take: items loaded by a command that may fail and is retried, an item per id with a typed
     count, a barcode scanner feed that ends and is listened to again, a submit refused while a count is invalid or a
     submit is in flight, and a summary once it succeeds (2026-11-16, open).
   - an auction panel: lots as children by id, each with a price feed that ends when the lot closes, a typed bid
     refused when invalid, not above the price, closed or in flight, sends that may fail and are retried, an event the
     parent counts, and a region whose switch listens to each feed anew under a new key (2026-11-17, package).
   - a courier dispatch board: started from flags, couriers as children by id, each with a position feed that ends with
     the shift and is listened to anew, a typed note whose assignment is refused when blank, off shift, in flight or
     paused, sends that may fail and are retried, an event the parent counts, a pause the parent tells every child,
     and a run under snabbdom in a DOM (2026-11-17, package).
   - a greenhouse panel: beds watched by hand, each with a moisture feed listened to anew on each watch and ending
     offline, a typed target sent to a controller, refused when invalid or in flight, sends that may fail, a count of
     dry beds in the page's title, and a key anywhere that stops every watch (2026-11-20, package and closed; 27 of 27
     acceptance tests passed for each reader, once 7 failures, all of the tests, were fixed).
   - a kitchen order board: a station given at start, orders as children by id from a feed that ends and is listened
     to anew on a reopen, a typed preparation time, a ready sent to the floor that may fail and is retried, refused
     when invalid, in flight or paused, an event the parent counts, a pause the parent tells every order, a count in
     the page's title, and a run under snabbdom in a DOM (2026-11-21, package; 47 of 47 acceptance tests passed at the
     first run).
   - a loading dock console: trucks docked by plate, as children by id, each with a scale feed that ends and is
     listened to anew on a reconnect, a typed cargo that the truck's own rules check against its weight, read by the
     parent through its output, a dispatch of every truck that may fail and is retried, and a truck that leaves and is
     docked again as a new one, under snabbdom in a DOM (2026-11-22, package and closed; 30 of 30 acceptance tests
     passed for each reader at the first run; the reader of the package kept the trucks in the parent's state).
   - a meeting-room booking panel: a part of an application in React whose header keeps a site, a note and a count of
     bookings of its own, the panel started from the site as flags and anew under a new key when it changes, rooms
     loaded by a call that may fail and is retried, a room and a duration chosen in selects, a checkbox that narrows
     the rooms, a typed title, and a booking that may fail, which the application counts (2026-11-25, package, one
     program; 35 of 35 acceptance tests passed, once 2 failures, both of the tests, were fixed; the project is kept at
     `D:/Project/effect-tea-readers/booking-react`, with its acceptance tests; brought to the package of step 87 on
     2026-11-26, it used none of the names that step changed, and passed its 21 tests and the 35 acceptance tests as
     it was; so again at 0.11.0 on 2026-11-28, with `effect` raised to 4.1.6, each test file run alone).
   - a locker pickup screen: a part of an application in React Native whose header counts the pickups, a code typed
     and checked, a `Switch`, an unlock that may fail, a door feed that ends and is listened to anew on a reconnect,
     and a next pickup that starts over, under React Native's jest preset (2026-11-26, package, one program; 41 of 41
     acceptance tests passed at the first run; the project is kept at
     `D:/Project/effect-tea-readers/locker-react-native`, with its acceptance tests; upgraded from 0.9.0 to 0.10.0 on
     2026-11-27 from the changelog alone, the one entry it used, of `hear`, applied from its text, it passed its 34
     tests and the 41 acceptance tests; the agent left `effect` below the new peer range, whose entry was then marked
     breaking; brought to 0.11.0 on 2026-11-28, it used none of the names that release changed, and passed its 34
     tests and the 41 acceptance tests as it was).
   - a school's console: twenty pages chosen by the address bar and its back button, pages as children, a course's
     assignments as children by id, each with a feed of submissions that closes, a typed grade saved three levels
     down and counted in a header beside the unread messages of a feed, and a search whose older answers are not
     shown, under snabbdom, compiled and not run in a DOM (2026-12-02, package, children in fixed places and by id;
     no acceptance tests, as it was written for what composition costs a large program; 12 of 12 of its own tests
     passed at the first run; not kept).
   - a garage's terminal: lines of text and no DOM, started from flags, an entry sensor whose feed ends and is listened
     to anew by a key, and an advertising panel given as another team's program with a bug in its `update`, which must
     fail alone, be reported once and start again by a key, in a program split into modules (2026-12-02, package; no
     acceptance tests, as it was written for how a piece outlives the defect of another; 17 of 17 of its own tests
     passed; the panel ran in a run of its own, started in a subscription; not kept).
   - a support desk's inbox: a part of an application in React whose header keeps a name and a count of its own, the
     program started from nothing with `start` and drawn with `Draw` in a component, a filter chosen with radio
     buttons and told to the open connection, a feed that ends and is opened again by hand, older tickets loaded at
     the end of a scroll, a shadow while the list is scrolled, a leave that the world asks of the page and reads in the
     call, the end of a slide told for another panel, and an audit of every message, in a program split into modules
     (2026-12-08, closed, for the pages changed since the readings of steps 140 to 142; no acceptance tests; 37 of 37
     of its own tests passed; not kept).
   - a band's set list: songs given as flags, in rows sorted by a title or a length that the user changes in them, a
     range, a checkbox in a row that hears the click, a title refused when too long, and a lock while the show is on
     (2026-12-24, closed and without "Writing a bridge", for "Bridges"; one program, under snabbdom in a DOM; no
     acceptance tests; 13 of 13 of its own tests passed; not kept).
   - a bridge to Preact, and no program (2026-12-24, closed, for "Writing a bridge", with the files that it names; it
     passed the 32 shared tests at the first run, and 26 of its own; not kept).
4. Make the project, from the repository's root, with the versions the repository is developed with:

   ```bash
   bun run build
   dir=$(mktemp -d)
   bun pm pack --quiet --destination "$dir"
   version() { bun -e "console.log(require('./node_modules/$1/package.json').version)"; }
   cat > "$dir/package.json" <<EOF
   { "name": "reader", "private": true, "type": "module",
     "dependencies": { "@fgaudo/effect-tea": "file:./$(cd "$dir" && ls *.tgz)", "effect": "$(version effect)" },
     "devDependencies": { "typescript": "$(version typescript)", "@types/bun": "$(version @types/bun)" } }
   EOF
   cat > "$dir/tsconfig.json" <<'EOF'
   { "compilerOptions": { "target": "ES2022", "lib": ["ES2022"], "module": "preserve",
       "moduleResolution": "bundler", "strict": true, "exactOptionalPropertyTypes": true, "noEmit": true,
       "types": ["bun"] },
     "include": ["**/*.ts"] }
   EOF
   (cd "$dir" && bun install)
   ```

   `bun run build` comes first, since the package is packed from `dist/`. The tsconfig includes `**/*.ts`, not `.`:
   the compiler finds no input under `.` in a directory whose name has a dot, as `mktemp` names it. Where a page
   checked needs a run under a renderer, add `@happy-dom/global-registrator` and the renderer (`snabbdom`, or
   `react` and `react-dom` with their types) to the devDependencies at the repository's versions, and `"DOM"` to
   `lib`, before `bun install`: the reader installs nothing.
5. Decide, by what the check is for, whether it has acceptance tests, and prepare them before the reader starts, as
   [acceptance tests the reader never sees](#acceptance-tests-the-reader-never-sees) says: they need a run under a
   renderer and a second subagent, so the check costs more.

## The reader's brief

Start a `general-purpose` subagent with this brief, with the project's path, the requirement, the tests and the rule of
the mode filled in:

```text
You are a reader checking a library's documentation by building a program from it alone, as a new user would who has
just installed it. Your project is <the project's path>, where @fgaudo/effect-tea, an Elm-style architecture over
Effect v4, is installed with effect, typescript and @types/bun.

RULES, strict:
- You may read, list and write only inside your project. Open nothing outside it, by any tool: no other directory of
  this machine, no web page, no repository of the library. The README's links lead outside: do not follow them.
- <the rule of the mode, below>
- You may not open the package's src/ nor the .js files of its dist/: that is the implementation. A path of them in a
  stack trace may be read as a user reads a stack trace, not the file it names.
- You may read node_modules/effect, Effect's own sources and JSDoc, and the compiler's messages, as a user would.
- Write your files in the project's root. Import the library only as a user does: @fgaudo/effect-tea,
  @fgaudo/effect-tea/testing, and the bridges @fgaudo/effect-tea/snabbdom, @fgaudo/effect-tea/snabbdom/testing and
  @fgaudo/effect-tea/react, whose renderer the project has when it needs one. Run `bun test` and `bunx tsc -p .` there.
  Do not change tsconfig.json or package.json, and install nothing. You may copy bridges/snabbdom-preload.ts into the
  project, as a user would.

THE REQUIREMENT: <the requirement, as numbered points a business would write>

WHAT TO WRITE: the program, and tests of its main scenarios with the library's testing tools <say which: simulate,
rehearse, drive, and a run under a renderer where a page checked needs one>. Where it needs a view and has no
renderer, give it a node type of your own. Make it compile and pass. Where the documentation does not say enough,
guess as a user would, then let the compiler and the tests tell you.

YOUR REPORT, the deliverable: first, every file of the package you read, in the order you first read it, each with
what led you to it (a file and its line, a listing, or a guess of yours). Then every thing you needed to know, with
where you found it: (1) in the guide or the
tutorial, with the page and section; (2) only in the code of an example, with the file; (3) only in a declaration's
doc comment, with the export; (4) only in the skill, the README or the changelog; (5) nowhere, so that you guessed.
For each of (2) to (5), say what you needed, what you guessed, and what the compiler or a test told you. If you read a
skill of the package, say where it led you to what you needed, and where it did not. Then the gaps, each with the
page, the file or the export you were reading: (a) what was wrong in the documentation, (b) what was missing, (c) what
was unclear and you resolved.
Say whether the program compiles and how many tests pass, list the files you wrote, and list any behaviour of the
library that surprised you, as possible bugs. Say too if you read anything the rules forbid.
```

The rule of a check of the package, which names no file of the documentation:

```text
The package is installed in node_modules/@fgaudo/effect-tea. Find out how to use it as an agent at work in a
  user's project would: nothing here tells you where its documentation is. You may read all of the package but what
  the next rule forbids.
```

The rule of a closed check, with the pages checked filled in:

```text
The package documents itself in node_modules/@fgaudo/effect-tea. Start with its site/guide/index.md, the index of
  its guide, then <the pages checked>. You may read its README.md, CHANGELOG.md, package.json, everything under
  skills/, site/guide/ and site/tutorial/, and everything under dist/ that ends in .d.ts: the doc comments of the
  declarations are the API reference a user reads in a hover. A `@see` line of a doc comment names a page of
  site/guide/ by its title. Of examples/ and bridges/, you may read only the bridges and what they give a user's tests:
  bridges/snabbdom.ts, bridges/react.ts, bridges/snabbdom-testing.ts and
  bridges/snabbdom-preload.ts. Use them as a user who imports them does, by what they export, and count what
  you learn from their code under (2), with the file. Every other file of examples/ and bridges/ is forbidden, though
  the skill, the guide and the tutorial link to it: where one sends you to such a file, say in the report which page,
  what you needed from the file, and how you did without it.
```

## Acceptance tests the reader never sees

The reader writes the program and its tests, so it judges itself: a requirement misread, or a rule of the guide, passes
the tests of whoever misread it. Where the check has them, tests of the requirement are written before the reader
starts, by an examiner that never sees the library, and run on the reader's program once it has reported. They pass
through the page and the world alone, so they hold for a program written in any way, and name nothing of the library.

### What the requirement fixes

The tests and the program meet only in what the requirement fixes, so it fixes all of it:

- **The world, as plain TypeScript**, in a `world.ts` written with the requirement: an interface `World` of promises
  and callbacks, with no type of Effect or of the library. A call that may fail returns a promise that may reject. A
  feed takes what hears its messages and its end, and returns what stops it:
  `listen: (onMessage: (message: Price) => void, onEnd: () => void) => () => void`.
- **Where the program starts**: `main.ts` exports `mount: (root: Element, world: World) => () => Promise<void>`. It
  starts the program in `root`, and returns what stops the program and waits for it.
- **A selector for each control and each thing shown**, made of ids and classes alone: `#submit`, `#lot-<id> .bid`.
  The requirement says the text each thing shows, to the letter.
- **What cannot be done is a control that is not there, or is disabled.** The requirement does not say which: that is
  the model's business, and the tests take both alike.

Add the renderer and `@happy-dom/global-registrator` to the project (step 4), and `world.ts`. The reader's brief gets
the requirement with its selectors, and these lines:

```text
THE CONTRACT: world.ts, in your project, is the world your program talks to. Do not change it. Write a main.ts that
exports `mount: (root: Element, world: World) => () => Promise<void>`: it starts the program in `root`, drawn with a
bridge of the package's examples, and returns what stops the program and waits for it. Each control and each thing
shown has the selector and the text the requirement gives it. A control the requirement says cannot be used is not
there, or is disabled. Tests you will not see are run on main.ts afterwards.
```

### The examiner

Start a second `general-purpose` subagent before the reader, in a directory of its own, outside the reader's project
and the repository. Give it `world.ts`, the harness below as `acceptance-harness.ts`, a `package.json` with
`@happy-dom/global-registrator`, `typescript` and `@types/bun` at the repository's versions, and the project's
`tsconfig.json` with `"DOM"` and `"DOM.Iterable"` in `lib`. It gets no package, and no name of the library.

```text
You write acceptance tests for a web program that someone else is writing, from its requirement alone. You will not
see the program. Your directory is <the examiner's path>.

RULES, strict:
- Read and write only inside your directory. Change neither world.ts nor acceptance-harness.ts.
- The program is reached only through acceptance-harness.ts: `start(world)` starts it in the page, with a World you
  write for the test (world.ts). Then `click`, `type` and `choose` act as a user does (`click` also ticks a
  checkbox), and `texts`, `available`, `valueOf` and `ticked` read the page. A test also reads what its World was asked.
- Wait with `until` for what you expect, after each thing you do: the page is drawn later. Never sleep for an order.
  Where a point says that nothing happens, wait first for something the same step does show, then check.
- Hold a call of the World with a promise your test settles, so that a test says what the user does meanwhile.
- A control the requirement says cannot be used may be absent or disabled: check it with `available` alone.

THE REQUIREMENT: <the requirement, with its selectors and texts>

WHAT TO WRITE: acceptance.test.ts, with `bun:test`. At least one test for each numbered point, its number first in its
name. Make it compile: `bunx tsc -p .` (main.ts is missing, which the harness imports only as a test runs). List the
points you could not test through the page and the world, and every place where the requirement let you choose.
```

The harness, which registers a DOM, starts the program, and reads the page:

```ts
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, afterEach, beforeAll } from "bun:test"
// Without the extension, as the project's tsconfig.json resolves it.
import type { World } from "./world"

beforeAll(() => GlobalRegistrator.register())

// React's scheduler runs the work of the last unmount in a task of its own, which reads the DOM. Nothing can await
// it: a task of the clock later, it had run in each probe with React 19.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await GlobalRegistrator.unregister()
})

let stop: (() => Promise<void>) | undefined

afterEach(async () => {
  await stop?.()
  stop = undefined
  document.body.replaceChildren()
})

/** Starts the program in a new element of the page. */
export const start = async (world: World): Promise<void> => {
  // Imported here, once a DOM is registered: a renderer may read the DOM as it is loaded.
  const path = "./main.ts"
  const { mount } = await import(path)
  const root = document.createElement("div")
  document.body.append(root)
  stop = mount(root, world)
}

/** Waits until `read` gives something. Only a failing test reaches the bound. */
export const until = async <A>(what: string, read: () => A | undefined | null | false): Promise<A> => {
  const end = Date.now() + 2000
  for (;;) {
    const found = read()
    if (found !== undefined && found !== null && found !== false) return found
    if (Date.now() > end) throw new Error(`Never happened: ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

/** The text of each element the selector finds, in the page's order. */
export const texts = (selector: string): ReadonlyArray<string> =>
  [...document.querySelectorAll(selector)].map((found) => (found.textContent ?? "").trim())

/** Whether the user can act on the control: it is there, and not disabled. */
export const available = (selector: string): boolean => {
  const found = document.querySelector(selector)
  return found !== null && !("disabled" in found && found.disabled === true)
}

const control = (selector: string): Element => {
  const found = document.querySelector(selector)
  if (found === null || !available(selector)) throw new Error(`The user cannot act on ${selector}`)
  return found
}

export const click = (selector: string): void => {
  control(selector).dispatchEvent(new MouseEvent("click", { bubbles: true }))
}

// Through the prototype's setter, as typing does: React keeps the value it gave an element in the element's own
// `value`, so a write there is no change to React, and calls no `onChange`.
const setValue = (found: HTMLInputElement | HTMLSelectElement, value: string): void => {
  const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(found), "value")?.set
  if (set === undefined) throw new Error("The DOM has no setter of value")
  set.call(found, value)
}

export const type = (selector: string, value: string): void => {
  const found = control(selector)
  if (!(found instanceof HTMLInputElement)) throw new Error(`${selector} is no input`)
  setValue(found, value)
  found.dispatchEvent(new Event("input", { bubbles: true }))
}

/** Chooses the option of a select whose value is given. */
export const choose = (selector: string, value: string): void => {
  const found = control(selector)
  if (!(found instanceof HTMLSelectElement)) throw new Error(`${selector} is no select`)
  if (![...found.options].some((option) => option.value === value)) throw new Error(`${selector} has no ${value}`)
  setValue(found, value)
  found.dispatchEvent(new Event("input", { bubbles: true }))
  found.dispatchEvent(new Event("change", { bubbles: true }))
}

/** What an input or a select holds. */
export const valueOf = (selector: string): string | undefined => {
  const found = document.querySelector(selector)
  return found instanceof HTMLInputElement || found instanceof HTMLSelectElement ? found.value : undefined
}

/** Whether a checkbox or a radio button is ticked. */
export const ticked = (selector: string): boolean | undefined => {
  const found = document.querySelector(selector)
  return found instanceof HTMLInputElement ? found.checked : undefined
}
```

On React Native there is no DOM, nor Bun. The reader's project is made as `tools/react-native/check.ts` makes its
own, with npm, the package's `.tgz` and `effect`, and a `jest.config.js` whose `transformIgnorePatterns` lets jest
transform `effect` and `@fgaudo/effect-tea`; the examiner's has React Native, its jest preset and React Native's
testing library, with no package of the library. The requirement gives `testID`s in place of selectors, and `main.tsx`
exports `App: (props: { readonly world: World }) => ReactNode` in place of `mount`. The briefs say `npm test` and
`npm run typecheck`, and `acceptance.test.tsx` with jest's globals; "Running them" copies the two `.tsx` files and
runs `npx jest acceptance`. The harness, `acceptance-harness.tsx`, draws `<App world={world} />` with `render` and
unmounts it after each test, requires `./main` as a test runs (jest refuses an `import()` without a flag), and acts
with `fireEvent`: `press`, `type` by `changeText`, `toggle` by `valueChange`. `available` reads `disabled`,
`accessibilityState.disabled`, `aria-disabled` and `editable={false}`, `valueOf` and `switchedOn` read `props.value`,
and `until` waits inside `act`. The check of 2026-11-26 kept both projects in `D:/Project/effect-tea-readers/`:
`locker-react-native`, the reader's, and `locker-examiner`, with the harness.

### Running them

1. Read the examiner's tests before the reader starts. A place where the requirement let the examiner choose is a
   place where it would let the reader choose otherwise: say it in the requirement, and have the test follow.
2. Once the reader has reported, copy `acceptance-harness.ts` and `acceptance.test.ts` into its project, and run them
   alone: `bun test ./acceptance.test.ts`. The reader is not told what failed, and fixes nothing.
3. Weigh each failure before it counts. It is a lead, not a finding:
   - **The test is wrong, or the requirement can be read both ways.** The requirement is fixed, in step 3's list too.
     It says nothing of the documentation.
   - **The program does not meet the contract**: no `mount`, another selector, another text. It says nothing of the
     documentation either, unless the reader could not tell how to start or stop a run.
   - **The program breaks the requirement, and its own tests passed.** Read where the reader's report says it found
     the rule in question. One it guessed, or read in the documentation and took otherwise, is a gap, of (a), (b) or
     (c), and is handled as any other. One the documentation says plainly is the reader's slip: no gap, but it counts.

## A check of an upgrade

An agent at work upgrades an application that exists to the new version, from the package and its changelog alone.
What it cannot do from them is a gap of the changelog, or of the doc comments it was led to. It is the check of the
changelog's entries, a breaking one first ("The changelog entry" in [`release`](../release/SKILL.md)).

1. The application is the owner's, where they give one and its path, or the project of an earlier check of this skill,
   kept with its acceptance tests. It was written for a version before the one checked, and compiles and passes its
   tests there: note the counts. It uses what the entries checked change, as a search of its code for their names
   shows. One that uses none of them checks no entry: run its tests and the acceptance tests on the new version, for a
   change that no entry announced, and start no agent.
2. Copy it into a new directory outside the repository, never into the owner's own tree, without
   `acceptance-harness.ts` and `acceptance.test.ts`: the agent never sees them. Pack the version checked into it (step
   4 of "Before it starts") and point the dependency on `@fgaudo/effect-tea` at the new `.tgz`. Leave `effect` and the
   renderer as they are: raising them, where the new range asks for it, is the agent's work, and the changelog's to
   say. Then `bun install`.
3. Start a `general-purpose` subagent with this brief, the paths and the versions filled in:

   ```text
   You are checking a library's changelog and documentation by upgrading an application to its new version from them
   alone, as an agent at work would. Your project is <the copy's path>: an application written for @fgaudo/effect-tea
   <the old version>, an Elm-style architecture over Effect v4, with its tests. The version <the new version> is
   installed now, and nothing else has changed.

   RULES, strict:
   - You may read, list and write only inside your project. Open nothing outside it, by any tool: no other directory of
     this machine, no web page, no repository of the library.
   - The package is installed in node_modules/@fgaudo/effect-tea. You may read all of it but its src/ and the .js
     files of its dist/, which are the implementation.
   - You may read node_modules/effect and the compiler's messages, as a user would.
   - You may change the application's code, and its tests only where a change of the library calls for it. You may
     raise a dependency in package.json, then run `bun install`, where the package asks for it: say where it said so.
     Check the application with the commands its package.json gives, or `bun test` and `bunx tsc -p .`.

   THE TASK: upgrade the application, so that it compiles, passes its tests and behaves as it did.

   YOUR REPORT, the deliverable: every file of the package you read, in order, each with what led you to it. Then each
   change you made, with the entry of CHANGELOG.md, or the doc comment, that called for it, or "none" where the
   compiler or a test alone showed it. Then each entry you could not apply from its text alone, what you guessed, and
   what the compiler or a test told you. Say whether the application compiles and how many tests pass, list the files
   you changed, and list any behaviour that changed and that no entry names, as possible bugs. Say too if you read
   anything the rules forbid.
   ```

4. Once it has reported, copy the earlier check's acceptance tests back in, where there are some, and run them as
   "Running them" says. A failure that no entry announced is a change a consumer noticed: a regression, or an entry
   missing from the changelog. Weigh it with the report, as the next section says.

## What becomes of the report

- In a check of the package, read the reader's path first. A reader that never reached the skill or the guide, or
  reached them late, says what it read instead: where a user's agent looks, and what there could send it on, is a gap
  of the README and of the doc comments, which are what it reads.
- Check each possible bug against `src/`, `docs/invariants.md` and the guide before acting on it. A defect of the code
  is fixed as any other, with its test (`change-engine`, `change-api`). A choice of the API that the reader found
  awkward is weighed by "Deciding" in [`AGENTS.md`](../../../AGENTS.md), after
  [`docs/rejected.md`](../../../docs/rejected.md) is read for it, and a change it calls for is a step of
  [`ROADMAP.md`](../../../ROADMAP.md).
- Put each gap of (a) and (b), and each rule of (2) to (5) a user relies on, where `AGENTS.md` says a finding of a
  review goes: a type, the message of a defect or a doc comment first, as `change-api` says, and a sentence of the
  guide last, only where a user who has read it would write their program otherwise, and under the page's ceiling of
  words. The skill takes a pointer or a rule in short, the README what is the README's. A sentence added promises only
  what the code and the tests keep, checked against `src/`, its tests or the compiler before it is committed, since a
  guess may have passed by luck; a promise no test keeps gets its test first. Then `bun run comments`,
  `bun run typecheck`, `bun run lint`, `bun run test`, and a changelog entry where `release` asks for one.
- Commit the documents alone. Ask the author before deleting the reader's project, or the copy of an upgrade.
- Name the requirement in step 3's list of requirements taken, with its date and its mode, in the same commit. Where
  acceptance tests ran, add how many passed of how many, and how many failures were the program's. A check of an
  upgrade adds to the entry of the application it upgraded, or says in its commit which application of the owner's,
  the two versions, and how many entries the agent applied from their text alone.
