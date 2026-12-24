---
title: Bridges
---

# Bridges

## In short

The library draws nothing: a bridge connects it to a renderer. The package has two, which you import:

- **With snabbdom**, `@fgaudo/effect-tea/snabbdom`: `drawInto` draws a program that you start. For the tests of its
  views, `@fgaudo/effect-tea/snabbdom/testing` has `messagesSentBy` (see [testing](./testing.md#the-view)).
- **With React**, on a page or on React Native, `@fgaudo/effect-tea/react`: `Host` starts a program, and runs it while
  it is mounted. `Draw` draws a program that you start yourself.

For another renderer, see [writing a bridge](./writing-a-bridge.md).

## An example

A program drawn with snabbdom, then with React:

```ts
const { app, run } = start(counter)
drawInto(root, { app, view })
Effect.runPromise(run)
```

```tsx
createRoot(root).render(<Host program={counter} view={view} />)
```

[`counter`](../../examples/counter) and [`form`](../../examples/form) draw their programs with both bridges, and
[`react-native`](../../examples/react-native) draws them on React Native.

### A controlled element

A text field, a textarea, a select, a checkbox and a range are each drawn as a controlled element. The view gives the
element the value its model holds, and its handler sends the message that its model holds for it, filled with what the
element holds (see [what an element gives](./what-an-element-gives.md)). With snabbdom, the value is in `props`:

```ts
h("input", {
  props: { value: model.name },
  on: {
    input: (event) => dispatch({ ...model.typed, value: (event.target as HTMLInputElement).value })
  }
})
```

A checkbox has its `checked` there, and is heard by `change`. With React:

```tsx
<input value={model.name} onChange={(event) => dispatch({ ...model.typed, value: event.target.value })} />
```

### A part of an application in React

An application has a panel for one customer. What the user types, and whether the panel may be edited or saved, is the
panel's: a program. Whether the user may edit at all, and the save, are the application's. So the component that draws
`Host` is the parent of the program (see [events and external messages](./events-and-external-messages.md)): it tells
the program what holds, with `tell`, and hears its events, with `onEvent`.

```ts
type PanelChanged = Readonly<{ _tag: "PanelChanged"; canEdit: boolean; isSaving: boolean }>
type SaveRequested = Readonly<{ _tag: "SaveRequested"; id: string; name: string }>

const panel = program<
  { state: State; message: Message; external: PanelChanged; event: SaveRequested; flags: Customer }
>().make({
  init: ({ id, name }) => ({ state: { id, name, canEdit: false, isSaving: false } }),
  external: ({ canEdit, isSaving }) => (state) => ({ state: { ...state, canEdit, isSaving } }),
  update: (message) => (state) => {
    if (!state.canEdit || state.isSaving) return reject
    return message._tag === "NameTyped"
      ? { state: { ...state, name: message.value } }
      : { state, events: [{ _tag: "SaveRequested", id: state.id, name: state.name }] }
  },
  makeModel: ({ canEdit, isSaving, name }) =>
    canEdit && !isSaving
      ? { _tag: "Open", name, typed: { _tag: "NameTyped" }, save: { _tag: "SaveClicked" } } as const
      : { _tag: "Locked", name } as const
})
```

```tsx
const CustomerPage = ({ canEdit, customer }: Readonly<{ canEdit: boolean; customer: Customer }>) => {
  const [saving, setSaving] = useState<ReadonlyArray<string>>([])
  const save = async ({ id, name }: SaveRequested) => {
    setSaving((ids) => [...ids, id])
    await store(id, name) // it says a failure itself, and never rejects
    setSaving((ids) => ids.filter((other) => other !== id))
  }
  return (
    <Host
      key={customer.id}
      program={panel}
      options={{ flags: customer }}
      tell={{ _tag: "PanelChanged", canEdit, isSaving: saving.includes(customer.id) }}
      onEvent={save}
      view={view}
    />
  )
}
```

A `canEdit` that changes locks the panel, which keeps what the user has typed. Another customer has another `key`, and
so a program of its own.

## Rules

### What both do

Both keep the rules of [what a bridge does](./writing-a-bridge.md#what-a-bridge-does), but for
[what is left out](#what-is-left-out). For a view, that is:

- **Each draws with its renderer, which you install beside the package**: `snabbdom` 3.6.4 or a newer 3.x, or `react`
  19.3.0 or a newer 19.x. The bridge to React imports `react` alone, and no renderer of React.
- **A view is a `View<Model, Message>`**, a type that each bridge names. A handler of any event of a native element may
  call `dispatch`, and any native controlled element is drawn as its renderer's own documentation draws it, a
  `TextInput` of React Native too.
- **After each draw, a controlled element shows the value of its model.** What the user typed and the state rejected is
  taken back, also where the state locks the element and the view draws it with no handler. What the user has changed,
  and the browser has yet to report, is left as it is.
- **Each new state is drawn before the browser handles the next event**, and so is each message that a handler sends.
  Otherwise a handler would run on a view older than the state. React Native, whose elements live in another thread,
  draws it later. There, lock by the shape of the state: it rejects a late key, as any message that does not apply (see
  [what an element gives](./what-an-element-gives.md#rules)). For a child that has started again since, see
  [composition](./composition.md#advice).
- **A draw in the middle of an event changes nothing of that event**, once an element of the view has heard it. A
  handler that the draw adds does not hear the event.
- **An element drawn in the same place from one draw to the next is kept**, with its focus, its caret and its selection.
  It keeps its focus where it moves among its siblings too. snabbdom needs [a `key`](#with-snabbdom) for it at times.

### With snabbdom

This bridge is kept as it is. It changes for a bug that a user reports, or for a newer snabbdom 3 that breaks it, and
gets no new feature. Know it as you choose a renderer.

- **snabbdom never removes a prop.** So a view gives a prop it changes in every state: `disabled: false` where a button
  is enabled, as the view of [`form`](../../examples/form/view-snabbdom.ts) does. Without it, a button once disabled
  stays disabled. A class, an attribute or a data entry that a later vnode leaves out is removed.
- **snabbdom may make a field with no `key` anew, or take it for another**, where siblings before it come, go or change,
  as an error or another field. The user's next keys are lost, or go to the other field. So a view gives a `key` to
  each field there, `h("input", { key: "name", … })`, or to the label around it.

### With React

- **`tell` gives what holds, in each render**, as a role or a price: an external message of the program. The program is
  told it as it starts, before its first model is drawn, and again only where a render gives another value, by `Equal`:
  then before the browser paints that render, and before the user's next act. A moment, as a press of back, is no
  `tell`: whoever has one starts the program, tells it (see [running](./running.md#rules)), and draws it with `Draw`.
- **`onEvent` hears each event of the program** as the `onEvent` of `start` does (see [running](./running.md#options)).
  It is that of the last render. What holds in the program goes up from its model (see
  [recipes](./recipes.md#a-page-that-must-know-what-a-part-holds)).
- **A new `key` starts the program again, and other `flags` do not.** So give `Host` a `key` made of what the program is
  about, as the id of a customer. What must change while the program goes on is told.
- **The run lives as long as the effect that starts it.** That is the effect of `Host`. React ends it, and `Host`
  interrupts the run, when it unmounts `Host`, and when `<Activity>` hides it. An effect in a later task starts the
  program again from `init`, with the props of the last render. For a state that outlives a component, start the program
  yourself, and draw it with `Draw`.
- **A run that dies is reported, and thrown to the nearest error boundary.** It is reported as it ends: with the
  browser's `reportError`, where there is one. While that effect lasts, `Host` throws it too as it renders, for a
  boundary to draw its page. Both get `Cause.squash` of what the run ended with, which keeps one defect. For the whole
  cause, wrap the run in the `fork` you give `Host`.
- **`Host` and `Draw` draw the first model on a server**, where no effect runs, and nothing of `init` starts.
  `hydrateRoot` keeps the elements the server drew, where the client draws the same model. `Host` makes its first model
  as the server did, from `init` and the flags of its first render, and forks its run once React has hydrated it. With
  `Draw`, the program you started must still have the state the server drew.
- **A new state is drawn at once, in a transition too.** React renders a store's change in no transition, even inside
  `startTransition`.

## What is left out

The package's bridges promise nothing of what follows:

- **A value the element changes by itself**, as when a text field strips the line breaks from the value it is given,
  or when a range narrows its bounds below its value. The element shows the value it made until the user types again,
  and `update` stores what the element sends then.
- **With React Native, what a `TextInput` shows until its native view takes the value of its model.** A key that the
  state rejects may show until then.
- **An element that is not controlled**, as a text field drawn with no value. It shows what it holds, not the model,
  so a key that the state rejects stays on the screen.
- **What an element holds beside its focus, its caret and its selection, where it moves among its siblings**, as its
  scroll, an animation, or a drag that it has captured. A browser may reset it: WebKit does with both bridges.
- **A form's reset**, by a reset button or `form.reset()`, which no element reports. A program may empty a field by
  leaving `''` in its state.
- **With React, a value typed into what a server drew, before React hydrates it.** React gives the element the value
  of the first model, and sends no `onChange`.
- **With React, a value that a script writes into a text field with `element.value = …`**, and announces with an
  input event. React's setter on the element takes it for a value React gave, and sends no `onChange`, so it is lost.
- **With React, a change that the browser has yet to report as a draw comes**, as of a select in a form with `onInput`,
  or, in WebKit, of a field that a text is dragged into. React may give the element its old value back, which `onChange`
  then sends. React does so with no program of the library.
- **In WebKit, a choice made with the keys in a drop-down select, where it is what the select last sent**, or what it
  held as it last got focus or its list was last opened, if later. The browser sends no `change`, though the program
  has rejected that choice or set another since, and the choice stays on the screen.
- **An event that the program's own code dispatches before a new state is drawn**: a call of `element.click()`,
  `dispatchEvent` or `focus()` in the task that made the new state. Its handler runs on the view of before that state.
  With snabbdom, the message it sends carries what the element held, and `update` stores it over what the program put
  there in that task. With React, the program's value stays, and is drawn.
- **Other widgets.** A widget of a component library with `value` and `onChange` props is drawn as a controlled
  element. Where connecting a widget is too complex, prefer a widget that the program draws: its press and the moves of
  its drag are messages. The sliders of [`examples/volume`](../../examples/volume) are drawn this way.

Any other feature of a renderer is left to a bridge of your own.

## Advice

**A save that must end is the application's.** `Host` interrupts the commands of its program as React unmounts it, and
as its `key` changes. So the program raises an event that asks for the save, and is told how it goes, as in
[the example](#a-part-of-an-application-in-react). The application keeps the save going, in a component that outlives
`Host`, and hears its end whatever is on the page. A command serves where a save that is cut does no harm.

**On Android, start a program that must outlive a change of configuration yourself.** Android makes an activity anew
at a change of configuration that `android:configChanges`, in its manifest, does not list, as a change of the theme
where `uiMode` is not listed. React Native then mounts its root again, and each `Host` starts again from `init`. List
the change in the manifest, or start the program outside the component that React Native mounts, and draw it with
`Draw`. Neither keeps a state where Android ends the process.
