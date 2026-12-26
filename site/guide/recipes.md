---
title: Recipes
---

# Recipes

## In short

This page answers questions that many programs ask, such as how a search waits for the last key. A recipe puts together
what the other pages teach, and adds no rule. Most of the code is that of [`examples/recipes`](../../examples/recipes),
with its tests.

## Recipes

### A subscription that is one effect

A timer, or a request that must stop when nobody wants it, sends one message and ends. Write it as an effect that
succeeds with that message, and make it a subscription with Effect's `Channel.fromEffectDone`: the message is
the subscription's last one. An effect that can fail makes a message of its failure first, as a command does.

```ts
const listen = () => Channel.fromEffectDone(Effect.as(Effect.sleep("3 seconds"), Message.NoticeEnded()))
```

`Channel.fromEffect` is for a message that is not the last: a channel made with it alone ends with no message, and does
not compile as a subscription.

### A request that is asked again and again

A list is asked for now, and again 15 seconds after each answer. The wait is a channel that sends nothing:

```ts
const listen = () =>
  Channel.forever(
    Channel.fromEffect(ask).pipe(Channel.concatWith(() => Channel.fromEffectDrain(Effect.sleep("15 seconds"))))
  )
```

`ask` makes a message of its failure too. Where a failure has nothing to say, retry it after the same wait, and no
message is sent. That schedule has no end, so no failure is left for `Effect.orDie`:

```ts
const ask = request.pipe(Effect.retry(Schedule.spaced("15 seconds")), Effect.orDie)
```

### A search that waits for the last key

The program searches for what the user types, once no key has come for 300 ms. The wait and the request are one
subscription, whose key holds the text:

{@includeCode ../../examples/recipes/search.ts#listen}

Another text is another key. So what the user types next stops the wait, or the request, of the text before, whose
answer never arrives. No message needs to say which text it answers:

{@includeCode ../../examples/recipes/search.ts#program}

### A notice that goes by itself

A notice is shown for three seconds, or until the user closes it. Its time is a subscription, listed while the notice is
shown. Its key holds a number that each notice has of its own: with the same key, a second notice shown in the place of
the first would go when the time of the first ends.

{@includeCode ../../examples/recipes/notice.ts#program}

### A change shown before its answer

A star is shown as soon as the user clicks it, and the save follows. The state keeps apart what the user wants,
which the screen shows, and what the server holds:

{@includeCode ../../examples/recipes/star.ts#state}

Commands run at the same time, so two saves could reach the server in the wrong order. Here one save runs at a time. The
clicks that come meanwhile change what the user wants, and the end of the save starts another where the two still
differ. A save that fails may have reached the server, its answer lost. So the star goes back to the value that the
server confirmed last, and the screen says that the save failed. What the user has changed since is saved:

{@includeCode ../../examples/recipes/star.ts#update}

### The pages of a list

A list loads its next page when the user asks for more. What comes after the rows shown is a case of the state, so a
page cannot be asked for twice, and a page that failed is asked for again from the same place:

{@includeCode ../../examples/recipes/orders.ts#state}

The request is a subscription, whose key holds the filter and where the page starts. When the user picks another filter,
the page under way is stopped, and its rows never come under the new filter:

{@includeCode ../../examples/recipes/orders.ts#program}

### A key pressed anywhere

In a program under `Host`, Escape closes a menu, wherever the focus is. No element of the view hears it, and `Host`
gives no `App` to bind a listener to. React calls the view as it renders, so the view may draw a component that has a
hook of its own. This one draws nothing, and listens while the view model holds the message:

{@includeCode ../../examples/recipes/menu.tsx#view}

Use `useLayoutEffect`: React runs it as it draws the new state, before the user's next event. A subscription may start
too late here. In Chromium, its source is listened to some 15 ms after the click that opens the menu, and an Escape
pressed before that is lost. In Firefox and in WebKit it is listened to at once.

### A program started again after a crash

A run that died is over, and `onDied` hears the step to start the program again from: its last state, and the commands
that have no answer in it, those of its children too:

{@includeCode ../../examples/recipes/restart.ts#start}

The program asks again for what was under way, the command that it died in included, and asking twice must do no harm
(see [running](./running.md#rules)). What its state says of anything that ended with the run, as a seat that a layer
held, is [made anew in the step](./running.md#rules) first. To see how a run died,
[play its session again](./recording-a-run.md).

Under `Host`, `onDied` is among the `options`: give `Host` the program `{ ...program, init: step }`, or, where it names
an `input`, `init: { ...step, state: step.state.state }`. Give the error boundary around it another `key`, or it keeps
its page.

Start again when the user asks for it, with a button of the crash screen: the last state may be the very one that the
program dies on, as where `makeViewModel` throws, and it would die for ever. Beside it, offer to start from the
program's own `init`.

Where nobody is there to ask, as at a ticket machine, start again by yourself, after a wait. Count the runs in a row
that died with the same value saved: after a few, start from nothing saved. Put that value aside first, since it may say
what a customer has paid.

### A payment that starts once it is saved

A program that dies during a payment must know of it when it starts again. So the payment may start only once its order
is saved. The save is a command, and its answer starts the payment. Where the save fails, nothing is paid, and the user
is told. An order found saved may be paid already, so the program asks, and does not pay again. After a crash too, start
it again from its `init`: the step of `onDied` would pay again, while the first payment may still be under way.

{@includeCode ../../examples/recipes/payment.ts#program}

The command of the payment asks too, where its answer is lost. The rest is for the service to keep:

{@includeCode ../../examples/recipes/payment.ts#till}

### A command that takes too long, and whose late answer still matters

A request reserves a seat, and the user waits for it 15 seconds at most. `Effect.timeout` would interrupt the command,
and drop its answer: the server may still reserve the seat, and nobody would know its id. So the command goes on, and
the wait is a subscription beside it. Both hold the number of the attempt. An answer that no longer has the number
awaited is late, and `update` gives its seat up:

{@includeCode ../../examples/recipes/reservation.ts#program}

### What a part holds is given up as it leaves

The seat above must be given up too when React unmounts `Host`. The run ends there, so no message can ask for it any
more. What must happen at the end of a run is the release of a service that lives as long as the run: a layer, given
around the run in `fork`.

{@includeCode ../../examples/recipes/booking.tsx#component}

The service notes each seat that it reserves, and its release gives up those still held. The end of the run interrupts a
command whose request is under way, and the server may still answer it. So the request is plain code, which goes on,
and gives the seat up where the run has ended:

{@includeCode ../../examples/recipes/booking.tsx#seats}

So a part [started again after a crash](./running.md#rules) holds no seat, and has none to give up, though the step of
`onDied` may say so:

{@includeCode ../../examples/recipes/booking.tsx#again}

The release runs whatever ends the run: a new `key`, an `<Activity>` that hides the part, a crash. A page that the user
closes runs nothing, and a request whose answer is lost gives no id: for these, the server must let the seat go by
itself.

The release reads neither the state nor the page, only `held`. Where a seat is held for a time, the service takes it
out as that ends. A seat that the page buys must be kept, even where the part leaves as the user pays. No command can
tell the service of a payment: as the run ends, [it may never start](./running.md#how-the-run-ends). So the client that
pays, which the part is given too, notes each payment, and gives up a seat being paid for only once that has failed:

{@includeCode ../../examples/recipes/checkout.tsx#client}

### A page that must know what a part holds

The page around that part lets the user pay only while it holds a seat. `Host` reads no `output`: what the part holds is
in its view model, and a component of its view gives it to the page, as it changes and as the part leaves.

{@includeCode ../../examples/recipes/checkout.tsx#part}

The page keeps it in a state, `<Part client={client} onSeat={setSeat} />`, drawn in the same paint as the part. Give
what suspends on the seat, as its price, a `<Suspense>` of its own. One around the part would hide it, and so take the
seat back, again and again, until React throws. What the page must do once is still an event.

### A part that acts as its input changes

A page gives the question of a quiz to a part under `Host`. As another question comes, the page must get what the user
has written, which a new `key` would lose. So the state keeps the question that the part last acted on. While the
`input` is another, the view model holds a message:

{@includeCode ../../examples/recipes/quiz.tsx#program}

A component of the view sends it in a layout effect. So the page hears the event of the change before the browser
paints the new question:

{@includeCode ../../examples/recipes/quiz.tsx#view}

- The message carries the value, so that a second question in the same draw is another message.
- `update` rejects it once it has acted on it: StrictMode sends it twice.
- Draw the component outside each `<Suspense>` of the view: inside one that suspends, it sends nothing until that is
  shown.
- `init` is given no `input`, so the first value is a change too, and comes again each time `<Activity>` shows the part.
  Here it raises no event, since nothing is written yet.
- A page that gives another value at each event never ends, and React stops it with an error.
