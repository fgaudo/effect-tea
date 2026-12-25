# Invariants the bridges keep

What the package's bridges keep of what the guide promises in "What an element gives" and "Bridges". A change of a
bridge reads this page, beside "A step, and who may enter it" of [`invariants.md`](../invariants.md), and one of the
engine does not.

- **What a screen shows of a controlled element is the bridges', and the library keeps no rule of an element.** The
  guide promises it in "What an element gives" and "Bridges", and `bridges/bridge.test_suite.ts` checks it in
  a DOM. A message that an element fills carries the value the element holds, and names no value it replaces, so a
  key typed on a view older than the state would send that view's text over the state: so a bridge draws each new
  state before the browser handles the next event.
  - The bridge to React reads the model with `useSyncExternalStore` ([`premises.md`](../premises.md), of a controlled
    input and of a store updated outside its events). React subscribes in an effect, which may come after the browser
    has painted: a key typed before it would be lost with the next. So `Draw` sets a state in a layout effect for each
    `App` (`Subscribed`), and React then runs every effect left at once (react.dev, "useLayoutEffect", "Caveats").
  - The bridge to snabbdom gives an element drawn with a `value` or a `checked` in `props` that prop back in the draw
    after it has reported, where the element differs (`giveBack`), since snabbdom sets a prop only where the vnode
    changed. It draws in a microtask after each notice, and after each message its view's `dispatch` sends, whether it
    made a state or not (`notice`): the HTML Standard runs the microtasks after each task and each listener the browser
    calls. It draws so after the `input` of an element that has no handler of `input` or of `change` too (`isLocked`):
    one that the state locks sends no message that would ask for the draw. After `input` and not `change`, which a
    browser sends for a text field only as the user leaves it. The notices of one task are drawn once; a message a
    listener sends during a patch is drawn after it, in a microtask of its own; a draw asked for before the bridge stops
    is not made after it. The check that asks one microtask for a task's notices (`if (queued) return`) has no mutation:
    a second one draws the model drawn last, which patches nothing.
  - A browser changes an element for the user first, and reports it with `input` or `change` later, so a draw may come
    between the two: a click on a checkbox toggles it, is heard by its row, and only then is reported; WebKit drops a
    text dragged from a field into another in both, then reports one after the other; and Firefox reports a choice in
    the list of a select in a later task. A prop given back there would lose what the user did, whose report would then
    carry the old value. So the bridge to snabbdom gives back only what it owes (`owed`, of `controlling`), and a draw
    leaves any other element as it is. An element is owed its props:
    - While it holds what it last reported (`known`), as a handler of its own is about to hear its `input` or its
      `change`, or, where it has neither handler, at either: so one that the state locks is given its prop back though a
      draw gives it a handler during that event, and one that the user has changed again since is left as it is, though
      the handler that heard the first report has yet to send. One that hears `change` alone has not reported with its
      `input`. One that hears `input` alone has with its `change`, which is all that Chromium and WebKit send for a
      letter that chooses in a list box.
    - Once it is drawn for the first time, or with another prop: the program has set it since.
    - Once a draw has locked it: no handler would hear its report.
    - Where it is a radio, as any radio reports, or once a draw has removed one that the user had checked, or drawn it
      anew (`drop`): one that the browser unchecks for another is never reported.
    - While it holds what it held in the place of props that it could not hold (`known` too): a select whose options a
      command is yet to load, or a range whose bounds leave its value out.

    A patch may change what any other element holds, with no other prop: snabbdom makes the options of a select into
    others, or changes the bounds of a range, or gives a radio the name of another, or checks one of its group, and the
    browser unchecks it. So each is given again what it held before the patch (`before`), after those that are owed
    their props: the radio that the user has clicked stays checked until it reports. One that cannot hold that any more,
    as a select whose option has gone, is given its prop. A change that is never reported, as that of a form's reset, a
    value that a script writes and a choice of WebKit's select ("Bridges", "What is left out"), stays until the
    element reports or the view draws another value.
  - So may the bridge to snabbdom draw between two listeners of one event. A draw there changes nothing of an event
    under way. The bridge calls the handlers itself, by one listener of its own (`hear`, of `hearing`) in the place of
    snabbdom's module, and keeps, as an element of the view first hears an event, the vnode of each element on its path
    (`heard`): each runs the handlers of that vnode, or none where it had none. So the click that opens a panel does not
    reach the handler that the panel's draw gives the page. The bridge takes no listener off an element, so a handler
    that such a draw takes away is still called: one left on an element drawn with no handler finds none to call.
    - With that listener an element runs the handlers of the vnode drawn last, through a `thunk` that skipped its view
      too: snabbdom's own module leaves such an element with the listener of an older draw.
    - React needs none of this: one listener of its own, on its root, runs every handler of an event but one of its
      capture phase before it renders, and it sends the `onChange` of a checkbox and of a radio at their click. It keeps
      no other element that has yet to report ("Bridges", "What is left out").
  - The bridge to snabbdom never moves an element that holds the focus, since a browser takes the focus from an element
    moved with `insertBefore`, and the user's next keys go nowhere. It gives snabbdom a DOM of its own (`moving`), whose
    `insertBefore`, asked to move such an element among its siblings, moves those between it and its new place to its
    other side, in their order: the page ends in the order that snabbdom asked for. They move from the last to the
    first, since the other way costs WebKit the square of a list of `li`, from one end of it to the other. A row that a
    patch has removed, and that the style module keeps on screen while it fades, is not among them (`removed`): moved
    with `insertBefore`, it would never go. One that the same patch removes after the move, from the list or from inside
    a row that moved, goes, since the bridge has the page laid out before its fade starts (`isReset`). It does so only
    after such moves around the focus, once at most for each list that the focus is in, and never for a row without the
    focus that snabbdom asks to move: laid out after each of those, a patch would cost the square of its rows. Every
    element that is moved, around the focus or not, is moved with `moveBefore` where the browser has it, which keeps
    what it holds, as its scroll, and with `insertBefore` in WebKit, which has none. That choice, the order of the moves
    and the layout itself have no mutation, since happy-dom has no `moveBefore`, no fade and no such cost:
    `bridges/browser.test.ts` holds them. How few layouts it asks for has one. React gives the focus and the selection
    back itself, after it has moved an element. In WebKit a sibling so moved loses the rest of what the browser keeps
    for it, as a drag that it has captured, or the fade of a child, which then never goes: so does any element that
    snabbdom moves there, and the guide leaves it out.
  - No check holds an event that the program's own code dispatches before a draw (`element.click()`, `focus()`), whose
    handler runs on the view of before the notice: `bridges/browser.test.ts` shows it in real browsers.
- **`Host` tells its program what React shows, and hears it as React shows it** (`bridges/react.ts`). React may render
  `Host` and throw the render away, so nothing of a render reaches the application or a program on the page before React
  keeps it. React runs the effects of a render that it keeps alone. An insertion effect, which comes before any layout
  effect, keeps the props (`kept`), which a start and `onEvent` read. A layout effect, which comes before the browser
  paints, and again as React shows what `<Suspense>` hid, gives the events of the first step (`early`), and tells the
  value of `tell` that is another by `Equal` (`give`): react.dev, "useInsertionEffect", "useLayoutEffect", "<Suspense>".
  - The first `tell` is part of the first step (`begin`), as what a declaration tells a child as it starts: a program
    that React throws away has told no option. `begin` is apart, so that no closure of the run keeps that step.
    `toldKey` tells a recorder what that step holds.
  - The events of the first step are heard before any other. A component of the view may send in a layout effect, or as
    an element takes the focus, before `Host`'s own effect: so each event has those that wait heard first.
  - A program that `<Activity>` starts anew is started outside a render: what it throws is told as a death, and its
    first events are heard before its run.
- **`Host` keeps one run under StrictMode** (`bridges/react.ts`): a microtask after its effect, and after its cleanup,
  it starts the run or interrupts it, by which came last (`follow`). A program whose effect ended before is run all the
  same, and interrupted by the microtask of its cleanup: only a run tells its defects. So `Host` ends a program whose
  run it interrupted before it began, as while `fork` built a layer (`settle`): given a defect of `Host`'s own, by
  `die`, it is run with no `fork`, and ends of its first defect, which needs no service. `die` throws where the run has
  ended. Until then such a program still answers, and `<Activity>` may show it again: so one that `Host` has ended is
  told nothing, and sent nothing by its view (`leave`). The effect is a function apart (`running`), since React keeps
  its cleanup, and all that it closes over, while `Host` is mounted. StrictMode runs both in one task: as `Host` mounts,
  so the commands of `init` start once ([`store-and-effects.md`](../records/store-and-effects.md), "Decided", 4), and as
  `<Suspense>` shows it again, so the run goes on. The guide leaves StrictMode unspecified, as a premise of React.
- **`Host` reports a death once, where the run ends** (`bridges/react.ts`): the fiber that awaits the one `fork`
  returned gives it to `reportError`, whatever React does with a render. `Host` throws it too, in each render, for an
  error boundary to draw its page, while its effect lasts: the cleanup takes the death out of the state, since
  `<Activity>` keeps the state of a `Host` that it hides, and React may render it before any microtask
  ([`premises.md`](../premises.md)). The setup gives back the death of a run that goes on, as under StrictMode, which
  the run keeps. Nothing marks whether a boundary got what a render threw: each mark that `Host` kept lost a death
  ([`rejected/bridges.md`](../rejected/bridges.md), "A death of `Host`'s run told once"). A defect of `makeModel` is
  told as the run ends, by that death alone: the model that `Draw` reads never throws past the first, which is read
  before the run is forked, so `Draw` throws nothing of a run that has ended.
