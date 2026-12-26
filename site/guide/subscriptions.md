---
title: Subscriptions
---

# Subscriptions

## In short

This page shows how a program listens to the world for as long as its state wants: a clock that ticks while a timer
runs, or a download that stops when the user leaves the page.

A subscription is what the program listens to, or work it keeps going, while its state wants it: a clock, the size of
the window, a download. The program's `subscriptions(state)` lists the keys of its subscriptions, as data, in an array.
Its `listen(key)` makes the subscription of a key: an Effect `Channel` of messages.

## An example

The timer ticks only while it runs (`examples/timer/timer.ts`). The subscription is a `Channel` that sends `Ticked` after
each wait of a second, forever. The timer does not count its ticks. Each one says how long its wait lasted, since a
browser may wake a hidden tab once a minute.

{@includeCode ../../examples/timer/timer.ts#subscriptions}

The program names the type of its keys, `key: 'ticks'`. It lists the key while the timer runs, and its `listen`
makes the subscription of that key:

```ts
subscriptions: (state) => state.phase._tag === 'Running' ? ['ticks'] : [],
listen: () => ticks,
```

## Rules

**Keys are compared by value, after every change of state:**

- a new key starts its subscription;
- a kept key leaves it running;
- a missing key stops it, and what it sent from then on is dropped (see
  [guarantees](./guarantees.md#what-you-can-rely-on));
- a key listed twice is listed once.

**A subscription is made from its key alone.** `listen` takes the key, and does not see the state. So the key carries
everything that its subscription needs, as a command carries everything that `runCommand` needs. A string does for a
subscription that needs nothing, as the timer's `'ticks'`, and a key that carries data is an object, as a
case of a `Data.TaggedEnum`. The ball of [`bounce`](../../examples/bounce/bounce.ts) moves by steps whose length its
flags give, and its key carries it:

```ts
type Key = Data.TaggedEnum<{ Steps: { dt: number } }>
const Key = Data.taggedEnum<Key>()

subscriptions: (state) => flying(state) ? [Key.Steps({ dt: state.dt })] : [],
listen: ({ dt }) => steps(dt),
```

A new value of the key starts the subscription anew.

**A parent lists its own keys from its own state and its children's outputs**, those of the children of that state
(see [outputs](./events-and-external-messages.md#outputs)). A clock ticks while a page says it shows the time:

```ts
subscriptions: (state, children) => (children.Page.output().showsTime ? ['clock'] : []),
```

**A subscription never ends in silence.** Either it never ends, as a clock, or it ends with **one last message**, its
end value, as a download that says it is done ([how](./recipes.md#a-subscription-that-is-one-effect)). An ended
subscription is not restarted until its key goes away and comes back.

**Work that should stop is a subscription.** A download, or a search while the user types, can be a subscription. Keep
its key in the state while the work is wanted. When the key goes away, because the user cancels or leaves the page,
the subscription is interrupted, and what it holds is released. A command, which cannot be cancelled, is for work
whose answer must arrive even if the state has moved on (see [commands](./commands.md)).

## Advice

**Split in three a connection that stays open while a value it uses changes**, such as a feed whose filter the user
picks. A filter in the key would start the subscription anew at each change, and open the connection again.

- The connection is a **service**: a layer provided to `run` opens it when the run starts, and closes it when the
  run ends.
- A **subscription**, under a key that stays the same, listens to what the service receives.
- A **command** sends the service the new value, when `update` decides that the value changed.

An item of the filter before may arrive after the new one is picked. So each item says its filter, and `update` rejects
one of another.

```ts
// The service: one connection for the whole run.
class Feed extends Context.Service<Feed, {
  readonly items: Channel.Channel<{ filter: string; item: Item }, never, never>
  // Waits for nothing: commands run at the same time, so a slow one could leave an older filter in force.
  readonly filter: (filter: string) => Effect.Effect<void>
}>()('Feed') {}

// While the feed is open, one subscription listens, whatever the filter.
subscriptions: (state) => state.feed._tag === 'Open' ? ['feed'] : [],
listen: () =>
  Channel.unwrap(Effect.map(Effect.service(Feed), (feed) =>
    Channel.map(feed.items, ({ filter, item }) => Message.Received({ filter, item }))
  )),

// In `update`:
case 'Received':
  return message.filter === state.filter ? { state: { ...state, items: [...state.items, message.item] } } : reject

// A new filter is a command: the connection stays open.
runCommand: (command) =>
  Effect.flatMap(Effect.service(Feed), (feed) => feed.filter(command.filter)).pipe(
    Effect.as(Opt.none()),
  ),
```

**Make a source a subscription only where a moment late does no harm**, as for a clock, a feed or the size of the
window. A subscription starts and stops after the state that lists or drops its key, and a value that its `Stream` is
given may reach the program after the next event. Where an event must not be lost, nor come after the user's next click,
hear it in its own call:

- In the view, where an element hears it, as the drag of a slider, whose track captures the pointer in
  [`volume`](../../examples/volume/view.tsx), or a click that closes a menu, heard by the element that holds the page. In
  a browser, a bridge draws each state before the next event, and changes nothing of an event that the view has heard
  (see [what both bridges do](./bridges.md#what-both-do)). So the handlers of the moves are there before
  the first move, and the click that opens the menu does not close it.
- In code bound to the `App`, where no element does, as a device's back button, or a key pressed anywhere on the page.
  The code that starts the program reads `app.viewModel()`, and sends with `app.dispatch`, which applies the message at
  once. An event that the view has heard first finds the state that the view's handler made. Where the platform must
  follow the state, a listener of `app.subscribe` tells it each new one.

Android's back button asks, at each press, whether the app takes it: an answer of an older state would be a press lost,
or the app left. The notes of [`react-native`](../../examples/react-native/App.tsx) take the press while a note is open:

{@includeCode ../../examples/react-native/App.tsx#back}

The address bar must stay in step with the user's clicks: a back heard late, or an address pushed late, would leave the
page and the bar at two addresses. In [`school`](../../examples/school/address.ts), a listener of `app.subscribe` pushes
the address of each new page:

{@includeCode ../../examples/school/address.ts#bind}

Under `Host`, which gives no `App`, a component of the view
[hears a key pressed anywhere](./recipes.md#a-key-pressed-anywhere). For another source, use `start`.

## More examples

This section explains, and adds no rule. A subscription is written with Effect's own combinators.

**A `Stream` as a subscription.** A `Stream` becomes a subscription with `Stream.toChannel`, `Channel.flattenArray` and
`Channel.mapDone`. `Channel.mapDone` is where you say what the end of the stream means. A scanner sends each code that
it reads, then one last message when it is unplugged:

```ts
const scans: Subscription<Message, Scanner> = Channel.unwrap(
  Effect.map(Effect.service(Scanner), (scanner) =>
    Stream.toChannel(scanner.codes).pipe(
      Channel.flattenArray,
      Channel.map((code) => Message.Scanned({ code })),
      Channel.mapDone(() => Message.ScannerGone())
    ))
)
```

The whole program is [`stocktake`](../../examples/stocktake/stocktake.ts).

**A source of callbacks as a `Stream`.** A source that calls back with each value, and returns what stops it, becomes a
`Stream` with `Stream.callback`. Give the source's stop as the release of an `Effect.acquireRelease`: it runs when the
stream ends, by the end of the source, because its key went away, or because the run ended. `Queue.endUnsafe` ends the
stream:

```ts
const codes: Stream.Stream<string> = Stream.callback<string>((queue) =>
  Effect.acquireRelease(
    Effect.sync(() => reader.listen((code) => Queue.offerUnsafe(queue, code), () => Queue.endUnsafe(queue))),
    (stop) => Effect.sync(stop)
  )
)
```

[`bounce`](../../examples/bounce/main.tsx) makes its stream this way.
