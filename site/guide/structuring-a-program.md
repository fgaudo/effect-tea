---
title: Structuring a program
---

# Structuring a program

## In short

The pages before this one say what the library does. This page is advice on how to shape a program: its state, its
messages, its view model and its children. It binds nothing, and the library enforces none of it. Each piece of advice
gives its reason, and the case where it does not hold, where there is one. The examples follow it.

## What kind of thing is it

A design answers this question for each part of a program. The table is a summary: the page that each row links says
the rest.

| The thing                                                                                  | What it is                                                                | Where                                                                                                  |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Something happened: a click, an answer, a tick                                             | A message. `update` decides what it means                                 | [update](./update.md)                                                                                  |
| A value that an element of the view holds or reports: a text, a size, the point of a press | A message that the view model holds without the value, and the view fills | [what an element gives](./what-an-element-gives.md)                                                    |
| Work whose answer must arrive, even if the state has moved on                              | A command                                                                 | [commands](./commands.md)                                                                              |
| Listening, or work that stops when the state no longer wants it                            | A subscription, under a key                                               | [subscriptions](./subscriptions.md)                                                                    |
| A source whose events must not be heard late                                               | The view, where an element hears it, or code bound to the `App`           | [subscriptions](./subscriptions.md#advice)                                                             |
| What stays open while a value it uses changes, such as a connection                        | A service, from a layer provided to `run`                                 | [subscriptions](./subscriptions.md)                                                                    |
| What follows from the state                                                                | Computed in `makeViewModel`, not kept in the state                        | [state and messages](#state-and-messages)                                                              |
| What the platform keeps by itself: a hover, the focus, a scroll                            | Not a state of the program                                                | [view model and view](#view-model-and-view), [view](./view.md)                                         |
| A message that may arrive, and does not apply in the state                                 | `reject`                                                                  | [rejections and defects](./rejections-and-defects.md)                                                  |
| A message that only a bug can bring                                                        | `defect`                                                                  | [rejections and defects](./rejections-and-defects.md)                                                  |
| An expected failure of a command                                                           | A message, as the success is                                              | [commands](./commands.md)                                                                              |
| A part of a large program that its other parts read                                        | A module of the same program: functions of the whole state                | [splitting a program](#splitting-a-program)                                                            |
| A part whose controls the parent enables from its own state                                | Most often not a child: the parent's own state and messages               | [splitting a program](#splitting-a-program)                                                            |
| A value that the user types, and a parent reads                                            | A message of the program whose rules use it                               | [splitting a program](#splitting-a-program)                                                            |
| A tree, as the replies of a comment                                                        | A flat list, each item with the id of its parent                          | [splitting a program](#splitting-a-program)                                                            |
| What holds in a child, that its parent reads                                               | The child's output                                                        | [outputs](./events-and-external-messages.md#outputs)                                                   |
| What a child asks of its parent                                                            | An event                                                                  | [events and external messages](./events-and-external-messages.md)                                      |
| A fact that several children must see as one                                               | A value of the parent's state, which each reads as its `input`            | [splitting a program](#splitting-a-program), [what a child reads](./composition.md#what-a-child-reads) |

## Advice

### State and messages

- **Decide a condition once, from the state.** A question such as "Can the user save now?" has one answer: `update`
  rejects by it, and `makeViewModel` holds the message by it. A condition written twice comes to give two answers.
- **Let a message sent twice from one view model act once.** A screen can send a message twice before it is drawn again,
  as a double click does on React Native. So name intents, not toggles: an intent sent twice does what it did once, and
  a toggle undoes itself. Let a one-shot action move to a state that rejects it: a form that is saving rejects a second
  `SaveClicked`.

  ```ts
  // A toggle, which undoes itself when it is sent twice
  type Toggle = "MenuToggled"
  const toggling: Update<Menu, Toggle> = () => ({ open }) => ({ state: { open: !open } })

  // Intents, which do what they did once when they are sent twice
  type Intent = "MenuOpened" | "MenuClosed"
  const opening: Update<Menu, Intent> = (message) => () => ({ state: { open: message === "MenuOpened" } })
  ```

  It does not hold for an action meant to repeat, such as a "+1". A test marks that one `repeatable`, and
  `dispatchViolations` checks the others (see [testing tools](./testing-tools.md#dispatchviolations)).
- **Prefer one union for each concern to flags that combine.** The save, the selection and the data being loaded are
  concerns. Flags allow combinations that cannot be. A union with a case for each state, each case holding only what
  exists in it, makes those combinations fail to compile.

  ```ts
  // Flags that combine, and allow a save that is saving and has failed at once
  type SaveStatus = Readonly<{ isSaving: boolean; hasFailed: boolean; failedName: string }>

  // One union, with a case per state, and in each case only what exists in it
  type Save = Data.TaggedEnum<{
    Idle: object
    Saving: object
    Failed: { name: string }
  }>
  ```

  It does not hold for facts that do not depend on each other: two booleans whose four combinations all exist are two
  fields.
- **Compute what follows from the state, and do not keep it.** A copy kept in the state must change at each change of
  what it follows from, so `makeViewModel` computes it. A value that depends on time is computed there too, from a `now`
  that a subscription keeps in the state, as the clock of [`pages`](../../examples/pages/clock.ts) does. It does not
  hold for a value fixed at a moment, such as the total that the user confirmed: that is a fact of its own.
- **Load with a subscription, and save with a command.** A load whose key the state lists while it waits stops when the
  page is left, and starts by itself in a program [started from that state](./running.md#rules), as in
  [`school`](../../examples/school/course.ts). A save must end, even once nobody waits for it. It does not hold for a
  load whose answer still matters once the state has moved on, nor for a save under `Host`, which cuts it: that one is
  [the application's](./bridges.md#advice).
- **Make a wait of what the program does once a time has gone by**: a subscription, as that of
  [a notice that goes by itself](./recipes.md#a-notice-that-goes-by-itself). A `now` in the state is for what the screen
  shows. It is the time of day, and a system clock that is set moves it: a deadline compared with it comes early, or
  late. It does not hold for what happens at a time of day, as the start of a sale.

### View model and view

- **Do not reject a message by its value.** A view model holds a message without its value wherever the view fills it
  (see [what an element gives](./what-an-element-gives.md#rules)). If `update` rejected some values, the view model
  would hold a message that `update` rejects, against a rule (see
  [what is left to you](./guarantees.md#what-is-left-to-you)). So the state decides whether the message applies, and the
  value decides what it means. It does not hold for a message held whole, as a link of
  [`school`](../../examples/school/route.ts) holds its target.
  - A value that means nothing is a step that does nothing, which a test lists as `inert`.
  - What the user types is such a value. Put the validity of the text in the view model, as data: show "Save" only for a
    name that is not blank.
  - A value out of the bounds that the state holds is put within them by `update`, as the move of a slider is.
- **Let the view draw, and `makeViewModel` decide.** A view matches the view model's tags and formats the view model's
  values. What it would decide, `makeViewModel` decides: a condition on data, fields to combine, a rule or a fallback.
  It decides it as a case named for what the screen tells apart, and as an `Option` only when "missing" is all that the
  screen tells apart. Then a test of the view model sees the decision, with no renderer.

  ```ts
  // The view computes a condition from data
  const listView = (viewModel: { items: ReadonlyArray<string> }) =>
    viewModel.items.length === 0 ? "Nothing yet" : viewModel.items.join(", ")

  // makeViewModel decides, as a case named for what the screen tells apart
  type Listing = Data.TaggedEnum<{
    Empty: object
    Listed: { items: Arr.NonEmptyReadonlyArray<string> }
  }>

  const makeListing = (items: ReadonlyArray<string>): Listing =>
    Arr.isReadonlyArrayNonEmpty(items) ? { _tag: "Listed", items } : { _tag: "Empty" }

  const listingView = (listing: Listing) => listing._tag === "Empty" ? "Nothing yet" : listing.items.join(", ")
  ```

  It does not hold for how a value is written, or where it is laid out: those are the view's. Nor for what the
  platform does with its own event, which only the handler can decide, from the event alone: the links of
  [`school`](../../examples/school/view.tsx) call `preventDefault` on a plain click.
- **Keep the view model of a row while the row is the same, where a list is long.** The view model of a child is kept by
  the library, but `makeViewModel` makes the rest anew at each step. So with 1000 rows in the program's own state, each
  key typed in one draws them all, even where the view of a row is [memoized](./glossary.md#what-the-user-sees). A state
  is never mutated, so the row itself can be the key of its view model, in a `WeakMap`. With both, one row is drawn:

  ```ts
  const made = new WeakMap<Row, RowViewModel>()

  const rowViewModel = (row: Row): RowViewModel => {
    const known = made.get(row)
    if (known !== undefined) return known
    const viewModel: RowViewModel = { text: row.text, typed: { _tag: "Typed", id: row.id } }
    made.set(row, viewModel)
    return viewModel
  }
  ```

  It holds where the view model is made of the row alone. What else it reads, as a lock, is part of the key:
  [`stocktake`](../../examples/stocktake/stocktake.ts) has a `WeakMap` for the open counts and one for the locked.
- **Leave to the platform what it keeps by itself**: a hover, the focus, a scroll, an animation that the platform
  runs. What the program decides by is state, and so is what the platform cannot keep. For the rest, either is right
  where the view draws it from the view model, as a menu that is open, and in the state a test sees it. For what the
  state could only copy from an element, as a scroll, see [what an element gives](./what-an-element-gives.md#advice).
  What a renderer may keep beside the program is a rule of [view](./view.md#rules).
- **Move by equal steps an animation that the program decides by.** Where a bouncing ball is changes what the program
  does, so it is state. A subscription sends one message for each step, only while something moves, and the message
  carries no time: each step moves the state on by the same length. So `update` stays deterministic, and a test
  replays a motion as a list of steps (see [`bounce`](../../examples/bounce/bounce.ts)). It does not hold for an
  animation that decides nothing, which the platform keeps, nor for the part of a step that only the view reads, to
  draw between two steps, as the `alpha` of `bounce`'s `Advanced`.

### Splitting a program

A program lives in one module until it is too large. Then it splits by concern, into modules of one program or into
children (see [composition](./composition.md)).

- **Split by concern, not by kind.** Modules named `messages`, `state` and `update` spread each concern over three
  files, and each change touches the three.
- **Give a child that has outgrown a module a folder of the same shape as its parent's.** A child is a program, so it
  splits as its parent did. A program that two parents use lives under neither, where it reads as the part of neither.
  It does not hold for a small child, which stays a module beside its parent, as
  [`about`](../../examples/pages/about.ts) of `pages`.
- **Split the parts that read each other into modules of one program.** The module of a concern holds its messages,
  its commands, its `update` and the parts of the view model that it makes, as functions of the whole state. It exports
  what the other concerns read, such as `isOpen(state)`. The program's `update` gives each message, by a `switch`, to
  the one concern that owns it, and that concern alone decides whether the message applies. What it asks of another
  concern is a function of that concern that returns a `Step`, which it returns as it is, or after a step of its own
  with `andThen` (see [combining steps](./events-and-external-messages.md#combining-steps)). Its `update` is typed with
  the program's `Command`, so that the other concern's step may carry commands of its own. So the parts read one
  state, with no copy and no message between them, which children cannot do. It does not hold for a part with a state
  of its own, which the others read only as a value that it declares: that part may be a child, and the value its
  `output`. A parent's concern types what it reads of its children with `OutputsOf`, and what it tells them with
  `TellOf`, of children declared apart, whose options annotate the parent's state (see
  [`list`](../../examples/list/halting.ts)).

  ```ts
  // The scanner owns a scan: it decides from what the counts export, and asks them for a step of theirs
  export const update: Update<State, Message, Command> = (message) => (state) => {
    switch (message._tag) {
      case "Scanned":
        if (!Counts.isOpen(state)) return reject
        return Opt.match(Counts.itemOf(state, message.code), {
          onSome: (id) => Counts.scanned(id)(state),
          onNone: () => ({ state: withUnknown(state, message.code) })
        })
        // …
    }
  }
  ```
- **Keep in the parent what spans the children**, such as a menu or the back button. What concerns one child stays in
  that child, even how the user learns that the child failed. It does not hold for a save that goes on after its page is
  left: its answer would be rejected, and the page opened again would show the old value. The parent runs it, and the
  child reads how it goes, as in [`school`](../../examples/school/school.ts).
- **Give a child what it needs, not its parent's state.** A child starts from its flags, which may be a fact that the
  parent keeps for that child alone, as `about` in [`pages`](../../examples/pages/app.ts). It gets the rest from its
  own services and subscriptions. A fact that changes while the child is there, or that several children must see as one
  truth, is the parent's, and the child reads it as its `input`. The other way, a parent is given no child's state:
  its `update` reads only what the child declares as its `output`, and its `makeViewModel` the child's view model too
  (see [composition](./composition.md#the-parents-own-pieces)).
- **Make one child of children that read each other's state**, and split it into modules as above where it is large.
  Logic that grows in a parent between two siblings is a sign of it.
- **Not every part is a child.** A part whose controls the parent would enable from its own state, or whose state the
  parent would copy down and back up, is simpler as the parent's own state and messages. It does not hold for a part
  with commands or subscriptions of its own: that part may be a child, which reads when to wait (see
  [a child that must wait for its parent](./events-and-external-messages.md#a-child-that-must-wait-for-its-parent)).
- **A value that the user writes belongs to the program whose rules use it**: the program that says what the text
  means, changes it, or locks it.
  - In [`stocktake`](../../examples/stocktake/stocktake.ts), that program is the parent: a scan adds to a count, and
    the sheet locks the counts and submits them. So what is typed into each count is a message of the parent, with the
    row's id (see [in each row](./what-an-element-gives.md#in-each-row)), and a row is no child.
  - Where only a child's own rules use the value, what is typed is a message of the child's own. The parent reads what
    the child concludes from it, through the child's `output`: of a count, the valid number and not the text; of a
    free note, the text itself.
  - A row that is a child is an instance, which starts again when its id goes away and comes back in a later step (see
    [children by id](./composition.md#children-by-id)). A row kept in the parent's state has none: the parent's
    `update` tells an old row from a new one by what its state keeps.
- **Keep a tree flat.** A program cannot be its own child, as a comment that holds its replies: it does not compile.
  Keep the comments in one list, or as children by id, each with the id of its parent. `makeViewModel` makes the tree
  from them, and a message names one id at any depth. Where the tree is large, keep the view model of each comment apart
  from its replies, as `{ comment, replies }`, and memoize the view of the comment alone. A kept view model that held
  the replies would still show the old ones once a reply changed.
