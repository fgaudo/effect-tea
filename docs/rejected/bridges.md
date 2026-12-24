# The bridges, rejected

An entry is written, kept and reopened as [`rejected.md`](../rejected.md) says.

- **Work on the bridge to snabbdom that no user asked for**: a hunt, a review of the premises, a reading of the
  promises, a simplification, a feature. Decided by the owner on 24 December 2026: in three days it grew from 104 lines
  of code to 249, five of its first nine fixes mended an earlier one, and none came from a user. It changes for a user's
  report, or for a snabbdom 3 of its range that fails its tests, and for nothing else, but to follow a change of the
  library's API. _Reopen if_ users' reports come so often that a search would cost less.
- **The bridge to snabbdom made an example**, with no entry. Weighed by the owner the same day, and reasoned: it has
  taken about as many commits as the bridge to React, so it is no cheaper to keep as an example, and a copy in a user's
  project gets no fix. _Reopen if_ users' reports go on finding bugs in it.
- **Modules of snabbdom that a user gives to `drawInto`.** Weighed the same day, and reasoned: the bridge's own modules
  rest on their order and on what the others do to an element (`controlling`, `hearing` and `moving`), so each module of
  a user's would widen what `drawInto` promises. _Reopen if_ a user asks for one.
- **Bridges that support what a renderer does beyond drawing.** Decided by the owner on 16 November 2026, after a review
  found four gaps (a reset the user begins, a root in a shadow tree, Suspense in React, a field that strips line
  breaks): each fix brought more premises on the DOM and the renderer, outside the library's concern. The bridges are
  products to install, each with a narrow contract (the guide's "Bridges"), as the owner decided on 24 December 2026,
  and the example to start from is `examples/bridge.ts`. What they leave out is a form's reset, a value written past
  React's setter, and a value the element changes by itself. Reopened once, by a test of 23 December 2026 that failed
  what `drawInto` says of the focus. _Reopen if_ a user of an entry needs a feature of its renderer that it leaves out.
  (In full: `98c9168`.)
- **The four rules that the guide's example of a bridge breaks, kept by it** (`examples/bridge.ts`): a draw in the
  middle of an event, a change yet to be reported, a locked element, and the focus of an element that moves. Decided in
  step 175, 24 December 2026: mended one by one, they make it the package's bridge again, which is not read as an
  example. The page names them beside it, and calls what a program meets by them unspecified,
  with the older handler that snabbdom leaves to a `thunk`. _Reopen if_ a reader
  writes a bridge from the page and does not learn of one of the four.
- **`Host` running its program in its effect, with no microtask**, so that the premise of StrictMode goes
  ([`premises.md`](../premises.md)). Accepted on 20 November 2026 ([`hosted-react.md`](../records/hosted-react.md),
  "Decided", 6), reversed the same day ([`store-and-effects.md`](../records/store-and-effects.md), "Decided", 4), and
  weighed again in step 61: the premise holds no promise, and its fall costs what the microtask saves each day, the
  commands of `init` twice in development and a program started anew. _Reopen if_ a first effect must start in the
  task of `Host`'s effect, or React says when StrictMode runs a cleanup.
- **`Host` starting its program anew before `<Activity>` shows it again**, so that the frame that shows it draws the new
  run's first model. Reasoned, 27 November 2026. Shown again, `Host` draws the ended run's last model until React
  renders the program that its effect starts anew, and a click meanwhile applies nothing and throws nothing, as an
  outdated click. A program begun in the cleanup that hides `Host` would rest on a premise of when React renders a
  hidden tree, and one begun in a layout effect is a second place where `Host` begins its program, for a behaviour that
  is defined and that no user has met. _Reopen if_ a user reports a click lost, or the last state shown again, as
  `<Activity>` shows `Host`, or a test of that frame fails. (In full: `98c9168`.)
- **`Host` wrapping its program in a parent of the library's own**, with the flags and the `tell` of `child`. Spiked in
  step 176, 24 December 2026 (the first commit of the local branch `spike/react-as-a-parent`;
  [`react-as-a-parent.md`](../records/react-as-a-parent.md), 2). Such a parent gives its events to the application by a
  command, and a command that has not started as the run ends is not started: a click that chooses in a menu, and closes
  it, raised an event that nobody heard. The wrapper shows in a defect's `on` and `key`, and the options hear it unless
  the bridge takes it off. `start` tells a program and hears its events instead. _Reopen if_ `Host` needs of `child`
  what `start` cannot give.
- **Flags of `Host` that are live**, so that other flags start the program again, as a child's do, and a save under way
  ends. Spiked in the same step: what the user had typed was lost as the application rendered again with a customer from
  a list fetched again, a time read in the render, or a function made in it, since a render makes its values anew where
  a parent's state keeps them. A new `key` of `Host` starts the program again, as React teaches. The save is lost there
  as when `Host` is unmounted, and has one answer for both: the application saves, or the command is
  `Effect.uninterruptible`. _Reopen if_ users leave out the `key`, and find the cause late.
- **`Host` letting the commands under way end as its effect does**, so that no save is cut by an unmount or a new `key`.
  Reasoned in the same step: a command that never ends would outlive its page, with nobody to stop it, and whoever
  waits for the fiber that `fork` returned would wait for it. `Effect.uninterruptible` says which command must end, and
  the run waits for that one alone. _Reopen if_ a user's save is cut so, where the guide says how it is not.
- **A handle of `Host`, by a `ref`, to tell a program a moment**, as a press of back; **and a prop that hears its
  `output`**, as `onEvent` hears its events. Reasoned in the same step. Whoever has a moment to tell starts the program,
  and draws it with `Draw`. What holds in a state is in the model, which the application's own `view` reads. No program
  has asked for the first, and added later it breaks nothing. The second is reopened by a trial of 24 December 2026, and
  is a lead of [`ROADMAP.md`](../../ROADMAP.md). _Reopen if_ a user's application needs the first.
- **A death of `Host`'s run told once**, thrown to the nearest error boundary or given to `reportError`, never both. So
  it was until step 157, 23 December 2026, by a mark of what React had done with a render, and each mark lost a death,
  by a test of `bridges/react.test.ts`:
  - a mark set by the render that threw: React held that render's commit back while `<Suspense>` hid `Host`;
  - a throw in a layout effect: React keeps it as an update of the boundary, which another effect of the same commit may
    remove;
  - a layout effect that asked for the render that throws: React rendered at once again, without `Host`.

  React tells a component of none of these. So a death is reported where the run ends, and thrown too. The cost: an
  application hears it twice where it has a boundary and listens to the reports, or has no boundary. _Reopen if_ React
  tells a component that a render of its own was dropped, or a user's crash reports count a death twice and cannot tell
  it for one. (In full: `98c9168`.)
- **A `Host` that sets no state while React renders**, so that React does not warn, in development, that it "cannot
  update a component while rendering a different component". A lead of the review of the bridges before 0.13.0, 23
  December 2026: `<Activity>` shows `Host` again, the first command of the new start answers before React has drawn it,
  and its model throws, so the first read of it, in the render of `Draw`, ends the run on that stack. The death is
  reported once and thrown once. A wait before `Host` sets it would put a moment between the end of a run and its page
  of error in every program, for a warning in one whose crash is reported anyway. _Reopen if_ React does more than warn,
  or a user meets it.
- **`Host` giving React the model as the program makes it**, with no last model kept, so that a `makeModel` that throws
  is thrown as `Draw` renders, as for a program that the application starts. Written and dropped in step 157, 23
  December 2026, once each death was reported: `<Activity>` keeps the program of a `Host` that it hides, and a program
  that died of its model is drawn as `Host` is shown again, before the effect starts it anew. `Draw` threw there the
  defect of a run that had ended, and the program never started again ("a makeModel that throws as Activity hides
  Host", `bridges/react.test.ts`). _Reopen if_ `Host` starts its program anew before `<Activity>` shows it, which the
  entry above weighs.
- **A view of the library's own, as data over snabbdom.** Rejected by the owner on 23 November 2026
  ([`adoption.md`](../records/adoption.md), "A wider form";
  [`architecture-review.md`](../records/architecture-review.md), "Smaller points"): what it was for is done otherwise (a
  dispatch that applies at once, a write of the element's value alone, `messagesSentBy`), for a second product to keep
  that knows a renderer. _Reopen if_ a view shows a message that `messagesSentBy` cannot find, or the same dispatch in
  every draw costs users what `forwardTo` does not answer.
- **The bridges under `src/`**, since they are entries of the package. Proposed by the owner on 25 November 2026, who
  left the choice to the agent. Reasoned: `src/` is what is generic and only Effect, and four globs say so with no
  exception: the root `tsconfig.json`, whose `lib` has no `DOM`; oxlint's refusal of a renderer; `test:node`; and
  `files` in `package.json`, which packs no test of `src/` and every test of the bridges, for a bridge of a user's own
  to start from. The move changes no entry
  and nothing that a user imports, for an exception in each of the four. _Reopen if_ a bridge needs a module that
  `src/` keeps to itself, or the package stops shipping the bridges' tests.
- **An entry `./react-native`.** Decided against in step 82, 25 November 2026
  ([`react-native.md`](../records/react-native.md), 1): the bridge to React imports `react` alone, and `Host` and `Draw`
  draw with React Native as they are, run under its jest preset. An entry that exports again what `./react` exports
  is a second name for one thing. _Reopen if_ React Native needs code that `./react` cannot hold, as a testing tool
  that imports `react-native`.
- **A dead run reported through React Native's `ErrorUtils`**, so that it reaches a handler which an application sets
  with `ErrorUtils.setGlobalHandler`. Decided against in step 82, 25 November 2026
  ([`react-native.md`](../records/react-native.md), 4): it is a global of one renderer in the bridge, for a report that
  React itself gives to `console.error` there, and an application that wants the cause wraps the run in the `fork` it
  gives `Host`. _Reopen if_ a user's crash reports miss a dead run that `fork` cannot give them.
- **A premise on what a `TextInput` of React Native shows.** Decided against in step 82, 25 November 2026
  ([`react-native.md`](../records/react-native.md), 2): no test without a device reaches the native view, and a premise
  has a test that fails without it. What it shows until the native view takes the model's value is left out. _Reopen
  if_ a test can run React Native's own renderer with no device.
- **A draw of the bridge to snabbdom after the event, in a task of its own**, so that none comes between two listeners
  of an event. Rejected in step 148, 22 December 2026. A browser may handle the next event before that task: a key is
  then typed over a value that the program has replaced, which the draw in a microtask rules out ("Bridges", "What both
  do"). And nothing tells the last listener of an act of the user from inside it: the microtasks run after each. So the
  draw stays where it is, and changes nothing of an event under way (`hearing`). _Reopen if_ a browser gives a callback
  as a task ends, before the next event.
- **A handler that a draw takes away stopping at once**, where one that it adds or changes waits for the event to end.
  Weighed in the same step: the event would then run that handler or not by when the draw comes, so a click that a
  script dispatches, as in a user's test, would run what a user's click does not, and React would send a message that
  snabbdom does not. _Reopen if_ a test shows a handler that must not hear the rest of an event that its own view heard.
- **Each controlled element compared at each draw with what it last reported**, in the place of a prop given back to
  those that are owed it (`owed`, of `controlling`). So the bridge did for some days before 0.13.0. It took back a
  change that no browser reports, as that of a form's reset, at the first draw after the user's next key or press
  elsewhere, and rested on a premise on when a browser reports, which a text field with a handler of `change` alone
  breaks: it lost what was typed. Replaced on 24 December 2026, once the two were compared in the three browsers (the
  local branch `step-174-review`). _Reopen if_ a user meets a change that stays on the screen since no browser reports
  it. (In full: `98c9168`.)
- **Other ways to keep what the user did until the browser reports it** (`controlling`), weighed on 24 December 2026:
  - Waiting for the report for a time: none is right for a list box, which reports once the button is let go of.
  - Asking for a draw as the user begins another act: in WebKit a choice rejected would go back just before the key that
    makes it again, which WebKit does not report.
  - No change, with the limit in "What is left out", or the prop given back to a select whose options the patch has
    changed: a text or a choice would be lost in silence (value 1).
  - What a select holds read as snabbdom updates it: tried, and a premise on an order, where the bridge reads what every
    element holds before it patches (`read`).
  - What a select alone holds kept through a patch: tried, and a patch changes a radio and a range too.
  - A prop owed from a report until the next draw, whatever the element holds by then: tried, and the next click on that
    control was taken back before its report.

  With React nothing is done: its bridge does not reach the element. _Reopen if_ a user's change is lost before its
  report. (In full: `98c9168`.)
- **More for a row that fades in the bridge to snabbdom** (`removed`, `isReset` and its module, in `moving`). Without
  the 24 lines that serve a fade alone, a row that fades may never go, in WebKit and in Firefox, once rows have moved
  around the focus: tried on 24 December 2026 (`bridges/nofade.ts` of the local branch `spike/smaller-snabbdom-bridge`).
  They stay, but no page shows a fade: where another bug is found in that part, it is taken out, and not mended. _Reopen
  if_ a page comes to show one, or a user meets it.
- **Four other ways to keep the focus of an element that snabbdom moves**, in the place of moving its siblings around it
  (`moving`). The first three were tried in the three browsers on 23 December 2026 (the local branch
  `trials-2026-12-23`):
  - The element itself moved with `moveBefore`: in Playwright's Firefox the keys typed next were lost, 13 of 24, and in
    Chromium a range stopped following the mouse that drags it.
  - The focus given back after the patch, as React does: a `blur` and a `focus` that nobody made reach the program, and
    an IME doubled a character.
  - The siblings moved with `insertBefore` in every browser: they lose their scroll where `moveBefore` would keep it.
  - The sentence of `drawInto` made narrower (reasoned): the user's keys would be lost in silence (value 1).

  What the choice costs, tried the same day: in WebKit a drag in another row ends where that row is moved, and the
  focused row sent from the middle of a list of 2000 to its start takes 0.4 s; and a row whose own `pointerdown` changes
  the order of the rows gives the control pressed no focus, in Chromium and Firefox. _Reopen if_ every browser of the
  tests has a `moveBefore` that keeps the keys and the drag, snabbdom moves no element that holds the focus, or a user
  meets that cost. (In full: `98c9168`.)
- **A draw of the bridge to snabbdom after each `change`**, for an element that the state locks, in the place of one
  after the `input` of an element with no handler that reports. Tried in the three browsers in step 165, 23 December
  2026. A text field sends its `change` after the browser has changed the range or the list box pressed next, and before
  that one reports: the draw there lost the user's choice, which it would no more, since the bridge waits for that
  report (`47a7588`). Asked for only by an element with no handler, it left a locked text field as typed until the user
  left it. What the draw after `input` costs: a view that reports a control by a `change` handler of an element around
  it alone reads the old value, and a text field whose only handler is of another event takes no key, as with React. No
  page shows either. _Reopen if_ a user's view reports so. (In full: `98c9168`.)
- **Removing the listener of `examples/react-native/App.tsx` as Fast Refresh evaluates it again.** A lead of the review
  of a187bd1, and no fault. Read in Metro's source on 23 December 2026: a module is evaluated again in place only up to
  one whose exports are all components. `App.tsx` exports `pressBack`, and `index.js` exports nothing, so a change that
  reaches either reloads the whole application, with no older listener. _Reopen if_ a second `notes` is seen.
- **A `messagesSentBy` for a view of React**, in an entry `./react/testing`, as snabbdom has one. Removed on 14 November
  2026 ([`boundary.md`](../records/boundary.md), item 1), and decided against again in step 84, 25 November, after a
  spike ([`react-view-tests.md`](../records/react-view-tests.md)). A walk that calls no component misses in silence what
  a component sends by a function it was given. A render by `test-renderer` finds what the view wrote with React DOM
  alone: on React Native a host element holds what `Pressable` made of `onPress`. A view of snabbdom returns its whole
  tree as data, and React alone calls a component. A test draws `view(model, record)` with its renderer's testing
  library instead, or in a DOM, where it uses every button, field and link of the page (`examples/page.test_dom.ts`).
  _Reopen if_ React gives a stable way to read the props of the components it has rendered, or keeps a renderer of
  tests of its own. (In full: `98c9168`.)
- **A list box, `<select size="3">`, kept while the row around it hears `pointerup` or `mouseup`.** Tried in the three
  browsers on 23 December 2026, on the local branch `leads-2026-12-23-browsers` (`bridges/leads-controls.test.ts`): the
  browser selects the option before `pointerup`, and reports it after `mouseup`, so a draw between the two gives the
  select its old value back, and the choice is lost. With snabbdom it is lost no more since 24 December 2026, as the
  bridge waits for the report. React alone, with no program of the library, loses it. No page shows a list box, nor a
  control in a row that hears either event. _Reopen if_ a user's view does, or a page comes to show one.
- **A range that reports with `change` alone, or a list box, clicked while the focus is in a field whose `blur` sends a
  message.** Tried in the three browsers in step 165, 23 December 2026. The browser changes the range, then takes the
  focus from the field, and only then has the range report: the draw of the message gives the range its old value back,
  and the click is lost, with snabbdom in Chromium and in WebKit. So is that of a list box in Firefox, with React too.
  With snabbdom neither is lost since 24 December 2026, as the bridge waits for the report.
  No page shows a handler of `blur`, nor either control. _Reopen if_ a user's view does, or a page comes to show one.
- **Holding a `change` for the page that its click left.** A click on a checkbox, in a row whose click opens another
  page with a checkbox in the same place, checks the one of the new page: snabbdom keeps the element, and its `change`
  runs the handler drawn last. Tried again the same day, on the same branch (`bridges/leads-reuse.test.ts`): so in the
  three browsers with snabbdom, and not with React, nor with a `key` on the row. No page shows a control inside what a
  click opens another page by: their clicks are on buttons and links. The advice of "Composition" that the package's
  bridges need no `key` is of a click on an older draw, and stays right. _Reopen if_ a user's program meets it, or a
  page comes to show such a row.
- **A drag of `volume` that Firefox ends out of its window.** A lead of the review of step 161, and no fault.
  Playwright's Firefox makes a move out of the window by itself, at the corner and with no button. Firefox with a mouse
  of the system (`xdotool`, on X11, 23 December 2026, on the same branch) sends each move with the button held, and the
  release too, and the slider follows. Not tried on Windows, on macOS or on Wayland. _Reopen if_ a user sees the drag
  end.
- **Leaving unsent a report to WebKit of a select that sends no `change`.** Decided by the owner on 22 December 2026,
  since the tracker asks for more than the bug is worth to the library, and undone by the owner the same day: the report
  is [bug 337316](https://bugs.webkit.org/show_bug.cgi?id=337316), with its test case, in plain DOM code. With the keys,
  WebKit sends neither `input` nor `change` for a choice that it reported last, though a script has changed the value
  since. It is seen in no Safari.
- **The bridge to snabbdom working around that select of WebKit.** Left by the owner on 24 December 2026, as the bridge
  is kept as it is. A prototype sends the `change` itself as a key is released, where the select shows neither the value
  drawn last nor the one reported last (`bridges/review-decisions/snabbdom-reporting.ts` of the local branch
  `worktree-agent-ac1dc767d0ef6613a`), and passed the reviewer's five cases in the three browsers. It costs a mechanism
  for the bug of one browser, events whose `isTrusted` is false, a wrong value shown while a key is held, and a premise
  on what WebKit sends as a key is released. The guide names the limit ("Bridges", "What is left out"). _Reopen if_ a
  user loses a choice so.
