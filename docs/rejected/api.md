# The API, rejected

An entry is written, kept and reopened as [`rejected.md`](../rejected.md) says.

- **A check of the names in `program<{ … }>()` and `Program<{ … }>`.** Added and removed on 17 November 2026
  (`738f49c`): a misspelled name is a name not given, and the check kept none of the three rules of the types, for two
  twin markers. _Reopen if_ a misspelled name can make a broken program compile.
- **Checks of the names of the children of `withChildren`**: a name written as a number, a symbol or `__proto__`, a
  union of objects of children, and an optional child, each refused by the types. Added by three reviews
  (`73aeb05`, `a9c9747`, `c074855`) and removed on 27 November 2026, reasoned, by the owner's rule of that day
  ("What the library owes, and to whom" in `AGENTS.md`): no page shows any of the five, and none was met by use. Of
  the five, the optional child spread in by a condition, `{ ...(flag ? { b: … } : {}) }`, is the one a user is
  likeliest to write: it compiles, and its `makeViewModel` throws where the flag is off. A child that is there by a
  condition is declared with `childWhen`. _Reopen if_ a user reports one of the five.
- **Checks of a program that `make` does not make, and of a wide tag**: a child written as an object, checked as a
  program of the types read back from it (`CheckedChild`); an own message, command or key whose tag is `string`, a
  template or `unknown`, refused beside a child; and the sentences that said that the types refuse a `new`,
  an `extends` or an object written as a `Child`, a `ChildById` or a defect. Removed on 27 November 2026 by the same
  rule: a program is made by `make`, and each check served only a form that no page shows. The classes stay opaque, as
  their shape makes them. Nor is the first step of `child({ ...program, init })` checked, though `start` checks it, and
  since 25 December 2026 the parent's types do not show a wrong one: they are those of the program. A child starts from
  its flags. _Reopen if_ a user reports one of these forms.
- **Checks that hold for a type parameter**, so that a function over any program declares it a child. Probed with
  `tsc`, 17 November 2026: a rule "exactly when" over a deferred conditional accepts nothing, and making it hold would
  rework every reader of `Program`. Such a function is an overload over erased types ("Composition"). _Reopen if_ a
  library of components over this one needs such functions often.
- **`attempt`**, an effect that may fail as an execution with a message for each outcome. Removed in 0.7.0
  (`775f140`) by "A function earns its place" (`AGENTS.md`): it named `Effect.match` and `Effect.asSome`. _Reopen if_
  it does what they cannot.
- **`write`, `isRejected` and `raise`.** Removed in 0.8.0 by the same rule: names over the literal of a write, over
  `=== reject` and over the step `{ state, events: [event] }`, which `tsc` narrows and checks as they did. _Reopen if_
  one comes to do what the literal or the operator cannot.
- **An export that reports the crash of a run**, as `onCrash(run, report)`. Reasoned in step 162, 23 December 2026, on a
  bug: the examples, "Running" and the tutorial reported with `Effect.tapCause`, which does not run for a defect that
  the run meets as it is stopped. The export would be a name over `Effect.onErrorIf`, given `Cause.hasInterruptsOnly`:
  that a cause of interruptions alone is no crash is Effect's rule, and an application writes it once. `Host` could not
  use it, since it reads the exit of the fiber that `fork` returns. The examples share one function, `logCrash` of
  `examples/crash.ts`, which "Running" shows. _Reopen if_ a user loses a crash with a report of their own, or a run's
  cause comes to say a stop otherwise than Effect does. (In full: `98c9168`.)
- **A dispatch as an `Effect` that completes synchronously.** Reasoned, refused by the owner on 20 November 2026
  ([`synchronous-dispatch.md`](../records/synchronous-dispatch.md), E2): an `Effect.runSync` and a fiber for each event
  from a plain callback, and a type that reads as a step that may wait. _Reopen if_ a dispatch may wait.
- **`onClick` and `onPress` in the bridges.** Removed on 20 November 2026 by "A function earns its place"
  ([`synchronous-dispatch.md`](../records/synchronous-dispatch.md), B2): names over a call a handler writes as it is.
  _Reopen if_ one does what a handler that calls `dispatch` cannot.
- **`subscriptions` optional on a program's type, with a public `subscriptionsOf`**, as from 0.4.0 to 0.7. Decided on
  18 November 2026: `make` is the one place where a config without them means listening to nothing; the `?` taken off
  broke only the library's own tests. _Reopen if_ a program cannot be written with `subscriptions`, or a test has no
  other way to read what it listens to.
- **An error at `make` for a `runCommand` that returns `any`.** Reasoned, 17 November 2026: services read as `unknown`
  close it for `any` and `unknown` alike; an `any` given by hand is TypeScript's own escape. _Reopen if_ one can be told
  from a program that needs no services.
- **`satisfies Program<…>` as the way to write a program without children.** Reasoned, 17 November 2026: `satisfies`
  leaves the literal its own type, which loses what its pieces do not show, and a second way to write a program
  confuses. _Reopen if_ a program that `make` cannot express is written that way.
- **`make` as `program` itself**, a call that names the types and takes the pieces. Reasoned, 17 November 2026:
  TypeScript infers no type arguments once one is given, so `make<T>()(config)` would come back under another name.
  The same reasoning kept `child` and `childById` in what `program<T>()` returns, so that their options knew the
  parent's state; step 115 probed it, found that in the call of `withChildren` they read that state from the type that
  `withChildren` expects, and made them functions of the package. _Reopen if_ TypeScript infers the type arguments a
  call does not give (microsoft/TypeScript#26242).
- **A second function beside `program` for a parent, `parent<T>()` or `parentProgram<T>()`**, while `child`,
  `childWhen` and `childById` are functions of the package. Weighed with the owner in the review of 27 November 2026,
  and decided in step 115: it would take the same types by the same signature. A program and a parent differ by their
  children, and the API forks there, at `withChildren`. _Reopen if_ a parent must name a type that a program without
  children cannot.
- **The functions that declare children given to a callback, `withChildren(({ child }) => ({ … }))`.** Probed in the
  review of 27 November 2026, with TypeScript 5.9, 6.0 and 7.0: it holds, with the state, the messages and the view
  model of `examples/pages` the very same and the tags of a `tell` kept, and children declared apart are read from
  `ParentMaker<T, infer C>`. Decided in step 115: it is a callback for what an import does. _Reopen if_ the state no
  longer reaches the options of a child declared in the call of `withChildren`.
- **The children in the call that names the types, `program<T>(children)`.** Reasoned in the review of 27 November
  2026: TypeScript infers no type argument once one is given (microsoft/TypeScript#26242), so the children fall to
  their constraint, and lose their names. _Reopen if_ TypeScript infers the type arguments a call does not give.
- **The children and the pieces in one call, as two arguments.** Probed in the review of 27 November 2026: the children
  fall to their constraint there too, as in `program<T>(children)`. _Reopen if_ TypeScript infers one argument's type
  before it types the other's functions.
- **`program` as the name of `withChildren`, and `children` as another.** Weighed in the review of 27 November 2026:
  `program` would be one word for two signatures, which a module that imports `program` cannot destructure; and
  `children` is the word of what a parent's pieces take last. _Reopen if_ another word is found that says what takes
  the children and names no other concept.
- **A parent's children declared in the call of `make`.** Spiked, 22 November 2026 (`spike/tell-matrix.ts` on
  `spike/kept-children`), with TypeScript 5.9, 6.0 and 7.0: the literals of a `tell` lose their tags, and each needs
  `as const`. The owner chose `withChildren(children).make(config)` ([`kept-children.md`](../records/kept-children.md),
  "Decided, under the store"). _Reopen if_ TypeScript keeps the literal types of a return inferred against a contextual
  type that holds a type parameter being inferred.
- **A child alone, always there or not, declared by one function, and children by id by overloads.** Spiked in steps 111
  and 114, 27 November 2026, and the overloads again in step 200, 26 December 2026, with TypeScript 5.9, 6.0 and 7.0.
  One `child`, whose form is read from what `there` returns, types options of either form as a child that may not be
  there, and runs it as one always there. Its overloads print the error of the last one, at the option of the other
  form, and with 5.9 and 6.0 those of the others too. So each form has a function, `child` and `childWhen`, and the run
  reads the form from the function called. _Reopen if_ the run can tell the form of a child from the types of its
  declaration, or TypeScript reports a failed overloaded call against the overload meant. (In full: `98c9168`.)
- **A piece or an option that a program does not take, typed by the rule that refuses it**, as `update?:` typed `{ "a
  program has an update only where its types name messages": never }`, for 14 members and the `flags` of
  `FlagsOption<never>`. Chosen in step 114, and removed in step 131, 2 December 2026, after the owner's report as a
  user: an editor offered each member, and each was an error once written. A type holds only what can be given (value
  2): the compiler refuses such a member as a property that does not exist, in an object written in place, and the doc
  comment says what to write. The cost: the error does not name the `message` that is missing, and options that are no
  literal are not refused. _Reopen if_ a user writes a piece or an option that the compiler's error and the doc comment
  did not tell them how to fix, or TypeScript stops refusing a property too many in an object written in place. (In
  full: `98c9168`.)
- **A `listening` of children by id that takes the id, `(state, id) => boolean`, or one boolean for all of them.** The
  first was the form until step 130, 2 December 2026: TypeScript fixes a type parameter at the first function of an
  object that takes it, so a `listening` written before `ids` or `flags` did not compile, which the owner met as a user.
  The second loses a row that listens alone. Taken: `listening` lists the ids that listen, `(state) => Iterable<Id>`,
  probed with TypeScript 5.9, 6.0 and 7.0 in both orders, and measured at about the same cost (10,000 rows, half of them
  listening: 354 µs a state, where the id cost 401 µs). Ids listed told apart by `Equal`, in a set, cost some six times
  as much. _Reopen if_ TypeScript infers a type parameter from a later function of an object before it types an earlier
  one that takes it. (In full: `98c9168`.)
- **One form for what `child`, `childWhen` and `childById` take, other than `flags` in the shape in which the parent
  reads the child**: a value, an `Option`, a list by id. Each was probed in step 200, 26 December 2026, with TypeScript
  5.9, 6.0 and 7.0, which agree:
  - **Who is there apart from the flags**: `there` a boolean, or `ids`, with `flags: (state) => F`, or `(state, id) =>
    F`, beside it. A state that holds the flags in an `Option`, or in a row, must unwrap them with a defect that no
    state reaches. And a `flags` that takes the id, curried or not, does not compile where it is written before `ids`,
    unless its id is annotated. The cost that refused it for `childById` on 27 November 2026, a search of the rows at
    each step, is gone (reasoned): it would be called only for a child that starts. (In full: `98c9168`.)
  - **What is there as any value, from which `flags`, `key` and the id are read**: it does not compile where one of
    these is written before what gives the value.
  - **Who the child is and its flags, as a pair, in each form**. It holds, but a child without flags has a `key` still,
    so one thing would be said in two ways, and a pair says less than two names.
  - **`there` giving an `Option` of the flags**, the form until that day: the flags of a child had two names, and
    `there` two meanings, whether a child is there and what it starts from.

  _Reopen if_ TypeScript infers a type parameter from a later function of an object before it types an earlier one that
  takes it, or a user takes one shape of `flags` for another, and the compiler's error does not say which is meant.
- **External messages answered by `update`**, so that a program has one function of its messages. Reasoned, 20 November
  2026 ([`external-handler.md`](../records/external-handler.md)), and weighed again in step 61, by the values: a `tell`
  that `update` may reject ends in silence, or `reject` comes to mean a defect there (values 1 and 2), where `external`
  costs a second function for the message that a view and a parent both send. _Reopen if_ a program must refuse what its
  parent tells it, and neither its state nor an event can say so.
- **A message that a declaration routes down a chain of children, and an external message that a child refuses**, by a
  `reject` in `external` or a defect of the library's. Asked by an application on 27 November 2026
  ([`application-report-0.10.md`](../records/application-report-0.10.md), point 6), whose back button goes down two
  levels. Reasoned: which child takes a message, and before which other, is the logic of each parent, in one line of its
  `external` and one of its `output`. A `reject` would take back the step of the parent that told, as the entry above
  says, and would make silent what only a bug brings, where the child's `defect` is loud. _Reopen if_ a child must
  refuse what it is told in a state that its parent could not read from its output. (In full: `98c9168`.)
- **A list of ids that refuses a string.** A string is an `Iterable<string>`, so `listening: (state) => state.focused`,
  meant for one row, compiles, and lists the rows whose ids are the characters of that id. Reasoned, 2 December 2026:
  what the run does is defined, so value 2 owes the mistake no refusal, and it shows as the program is first tried. The
  types could refuse it only by a member that no program gives (a `charAt?: never`), whose error names no rule. _Reopen
  if_ a user gives one id where a list is taken, and finds the cause late. (In full: `98c9168`.)
- **A child's subscriptions paused by an external message, in place of `listening`.** Reasoned, 24 November 2026, in
  step 61: the two would do one job, but a parent says from its own state when a child listens, as it says when the
  child is there, and each child that can be hidden would keep a state and an external message for it. _Reopen if_ a
  child must know that it does not listen.
- **A condition that a declaration, or `Host`, tells a program**, by a `tell` that gives an external message from the
  parent's state, or from the props, which its `external` copies. Shipped in 0.9.0 and 0.13.0, and taken out on 26
  December 2026 ([`child-input.md`](../records/child-input.md)), once a child that reads the value was tried: a `tell`
  left out compiled, each child kept a copy of its parent's state, and the order of telling was one more thing to keep.
  _Reopen if_ a program shows a child that must answer a change in the step that makes it, where what it stored cannot
  say the answer, and its parent's step cannot tell it.
  - **A piece that hears the change**, `(input, was) => (state) => step`, for two programs under `Host`. Reasoned, 26
    December 2026: it is that `tell` again, with its order. The state can keep the value last acted on, and the view
    send a message in a layout effect, in the commit that gives the value (run: `bridges/review-react-order.test.ts` of
    `2e28e16`). It keeps a copy too, and may loop through React, there alone. _Reopen if_ a program written so goes
    wrong.
- **`forEach`**, the n-ary `andThen`. Removed with the store, 22 November 2026: a parent lists what it tells in one
  `tell`, which `Arr.map` makes. `andThen` stays, the one place where two steps combine. _Reopen if_ a program must
  fold steps over items that each read the state before, and `andThen` in a reduce does not read well.
- **`andThen` over a `Transition`**, which would pass `reject` through, so that a program's `update` could chain the
  `update`s of two concerns. Weighed in step 68, 25 November 2026, on a copy of `stocktake` split into modules by
  concern, not kept: no chain was needed, since the concern that owns a message decides once whether it applies, and
  asks the others for a `Step` ("Structuring a program", "Splitting a program"). A second step that may reject would
  decide the same message twice, and `own === reject ? reject : andThen(own, next)` writes it where it is meant.
  _Reopen if_ a program shows a message that two concerns must each be able to reject.
- **A child's `key` that says whether the child is there**, beside `there`. Weighed in step 34, 22 November 2026: two
  functions would say one thing. _Reopen if_ a child there and one not need a key from one function, in a way `there`
  cannot say.
- **Handlers of `update` by the case of the state.** Reasoned, 22 November 2026: `update` would no longer be one
  function a test calls with any message in any state, and the number of an instance and the state machine hold what it
  was for ([`kept-children.md`](../records/kept-children.md), "What was not taken from the second opinion"). _Reopen if_
  an answer reaches, inside one program, a state its `update` cannot tell from the one that asked.
- **`renderToString`, a first frame for server-side rendering.** Reasoned, 16 November 2026, with a second opinion: the
  first view model is data a program gives (`program.makeViewModel(program.init.state)`), and a server now calls `start`
  and reads the handle. _Reopen if_ a server needs the state after the commands of `init` have answered.
- **Offers as tokens, checked against `update`.** Shipped in 0.3.0 (`ae4661b`), removed in 0.6.0 (`3c3fdf9`): every
  page carried rules for a bug that leaves the state unchanged and the property tests find. _Reopen if_ such a bug is
  found in an application, and neither the property tests nor `dispatchViolations` find it.
- **An offer that asks `update`, and is an `Option`.** Reasoned, 22 November 2026: a view model has cases and an
  `Option` two, it holds nothing by construction, it hides a rejection by mistake that `Rejected` finds today, it costs
  a call of `update` per message of each view model, it can die in `makeViewModel`, and it is three lines over `update`
  and `reject`. A condition is a case of the state, or one function of it that `update` and `makeViewModel` both call.
  _Reopen if_ a control is shown in a state where `update` rejects its message, and no test with `dispatchViolations`
  finds it.
- **`describeKey`, an option for how a key appears in the logs and in a `ProgramDefect`.** Reasoned, 13 and 14 November
  2026, with a second opinion: a key is the identity its author chose, and reporting is the job of whoever runs the
  program. The guide says that what must stay private goes in a service. _Reopen if_ a program needs a key that must
  hold private data.
- **Input through a subscription**, a keystroke sent through a key in place of a dispatch. Reasoned, November 2026
  ([`declared-inputs.md`](../records/declared-inputs.md), "What was proposed"): typed-then-Save would rest on
  scheduling, a typed message would be checked by nothing, a key that goes away drops what it sent, and the renderer
  would feed the run by a service. _Reopen if_ a renderer cannot call a dispatch from the callback where the user types.
- **What reaches `update`, declared as data.** Spiked three times on 14 November 2026, suspended, and rejected by the
  owner on 23 November 2026 ([`declared-inputs.md`](../records/declared-inputs.md), "Weighed again"): its aims were
  reached otherwise, and the rest would rewrite every program. _Reopen if_ a key's message or a command's answer that
  `update` rejects is found in an application, and no test the tools allow finds it.
- **A subscription that declares what it sends.** Parked on 15 November 2026, rejected by the owner on 23 November: a
  type of the library's own where `Subscription` is Effect's. A test lists what each key sends, a function of the type
  of the keys ([`bounce`](../../examples/bounce/bounce.test.ts)). _Reopen if_ a key's message that `update` rejects, or
  that does nothing, is found in an application, and such a test does not find it.
- **A value that an element reports, declared in `make` with the message made of it.** Reasoned, 23 November 2026: it
  holds nothing the held message does not, for a third way to send. _Reopen if_ a view model cannot hold such a message
  as data, or a view cannot fill it without building the rest.
- **An input declared in `make`, whose writes the library stores**. Shipped in 0.8.0, and removed
  on 25 November 2026, as step 61 decided ([`decisions-weighed.md`](../records/decisions-weighed.md), point 4;
  [`registers.md`](../records/registers.md); [`stored-form.md`](../records/stored-form.md);
  [`application-report.md`](../records/application-report.md)): it did by a second concept what a message that the view
  model holds without its value does, with a place declared in `make`, a write that no view model held, a rule of `set`
  that nothing checked, and a tool for that rule. With it went a write followed by a message, for a fact that comes with
  a value ([`value-in-message.md`](../records/value-in-message.md), "Decided"). An entry of each input in the view model
  ([`input-in-the-model.md`](../records/input-in-the-model.md)) had been spiked, and refused by the owner: a type of
  the library's in every view model. _Reopen if_ a value of an element is found that a held message cannot carry, or
  programs lose what is typed, or send a value that their view model does not hold, where their tests with
  `dispatchViolations` pass. (In full: `98c9168`.)
- **A parent's `update` given its children's view models**, or what a user writes in a child. Reasoned, 16 November
  2026, and weighed again on 22 November when `output` was taken ([`kept-children.md`](../records/kept-children.md), "A
  value that a parent reads"): a parent gets no child's state, a view model has one reader, and a parent keeps no copy.
  A value the user writes belongs to the program whose rules use it ("Structuring a program"); what a parent must read
  of a child is its `output`. _Reopen if_ a value the parent must read can be neither a message of its own, by id or
  not, that `update` stores in its state, nor a child's `output`. (In full: `98c9168`.)
- **The wrapping of a child's message as a public, or an internal, function.** Reasoned with a probe of `tsc`, 15
  November 2026 ([`boundary.md`](../records/boundary.md), "A question"): the compiler already refuses a wrong name, id
  or message in a literal; the one check it adds is a stray `id` on a literal that is not fresh. Asked again on 27
  November 2026, for a test's messages that name an instance
  ([`application-report-0.10.md`](../records/application-report-0.10.md), point 7), with no new fact: the literal is
  `{ _tag, instance, message }`, and a message for a child that is not there names no instance. _Reopen if_ a tool must
  lift a child's message with no type to lean on, or the stray `id` is found in an application's tests.
- **The number of an instance as a parameter of `forwardTo`**, after the id or in an object of options; **an address
  that `makeViewModel` reads whole**, `children.X.address()`; and **the number read in `update`, `external`, `onEvent`
  and `output`**. Reasoned in step 92, 26 November 2026. `forwardTo` is given no program, so at run time it cannot tell
  an instance from an id, where an object in the place of the name, `{ _tag, id, instance }`, says which it is. An
  address would be a new word, where a view needs the number alone as a key. A step that read the number would make two
  states that differ in their numbers alone behave apart. _Reopen if_ a view is found to pair a child's view model with
  another child's name, which an address would refuse, or a step must tell one start from another. (In full: `98c9168`.)
- **A reading of a child that may not be there which throws where it is not**, as for an id that is not listed, **and
  one reading of its view model, its output and its instance**. Asked by an application on 27 November 2026
  ([`application-report-0.10.md`](../records/application-report-0.10.md), point 5). Reasoned. The first would take from
  a parent the defect that it writes where a case of its state goes with the child. But it would compile and then die
  where the `Option` refuses, against the second rule of the types of a program (`AGENTS.md`, "What belongs here"): a
  child by id throws only because no type lists its ids. The second is `Opt.all`, a name over Effect's combinator.
  _Reopen if_ TypeScript comes to narrow what `children` gives by the case of the state that `there` reads, or parents
  are found to write that defect at most of their readings. (In full: `98c9168`.)
- **Following a string in a child's wrapping, in the default description of a message.** Reasoned, 15 November 2026:
  `describeByTag` meets a program's own values, and would name its text, where only tags are named. _Reopen if_ a
  wrapping the describer can tell from a program's own value comes for another reason.
- **`forwardTo` dual.** Spiked, 16 November 2026, uncommitted: the overloads made the errors of the common form worse,
  for one nesting. _Reopen if_ `dual`, or TypeScript, reports a failed overloaded call against the overload meant.
- **Other names for `forwardTo`** (`dispatchTo`, `dispatchOf`, `dispatchFor`, `childDispatch`, `tagged`, `wrapAs`).
  Reasoned, 16 November 2026, with a second opinion: `forwardTo` reads as it works, as Elm's `Signal.forwardTo` did.
  _Reopen if_ a reader of the guide finds it misleading.
- **Other names for `childById` and `inputById`** (`each`, `eachInput`, `eachChild`, one `each` for both). Reasoned,
  17 November 2026: the four names make a grid, the noun what and the suffix how. _Reopen if_ a reader finds `ById`
  misleading.
- **Other names for `rehearse` and `drive`**, and one form for `Driver` and `Rehearsal`. Reasoned, 24 November 2026, in
  step 59 ([`api-review.md`](../records/api-review.md)): `perform` beside `rehearse` trades one metaphor for another, at
  some 300 calls, and `drive` is the word of testing tools for acting on a running application as its user. `Drive`, for
  `Driver`, would hide the tool in a scenario that names its parameter so. _Reopen if_ a reader of the guide takes one
  tool for another by its name.
- **`onRejected`, for `onIgnored`.** Reasoned, in the same step: `update` rejects, and the run ignores what it
  rejects, as it applies what `update` accepts, so each option is named by what the run did. In a testing tool the two
  words part: a rejected message is ignored, or fails the test. And `Rejected` is the type of `reject`. _Reopen if_ a
  reader looks for the option under `reject`, and the glossary's line on what is ignored does not lead there.
- **`viewModel` for `makeViewModel`, and `keys` for `subscriptions`**, so that each piece reads as `output` and `listen`
  do. Reasoned, in the same step: a view model is made, and kept by the identity of its state, where an output is read;
  and `subscriptions` is Elm's word for what a state listens to, and its keys are how it says it. _Reopen if_ a reader
  takes either piece for something else.
- **`model`, the word for what a view reads until 0.14.0, and other words for it.** Reasoned in step 201, 26 December
  2026. In The Elm Architecture, and in MVC, the model is the state: one word named two things to a reader who knows
  either (value 3), and the README, the tutorial and the guide each had to warn of it. "View model" is in use for what a
  view shows and what its controls send. `props` is what both renderers give a node; `view` is the function that draws,
  as in Elm; and a row has no `screen`. The cost is a second word in each sentence, close to "view". _Reopen if_ readers
  take a view model for an object that changes, as some frameworks have it, or for the view.
- **A second entry of the package for the types that only signatures name** (`ProgramMaker`, `DeclareChild` and their
  kin). Spiked, 24 November 2026, with TypeScript 7.0.2, on a package of two entries, outside git: a declaration that
  needs such a type, in a file that imports the first entry alone, fails under `bundler` (TS2883), and names a path
  inside the package under `nodenext`. They stay in `.`, last in the reference, in a group of their own. _Reopen if_
  TypeScript names a type through an entry that the file does not import.
- **The types of the functions of `program` written in place**, with no name for `MakeProgram`, `MakeParent` and the
  five `Declare…`, to leave two exports of nine. Spiked, in the same step and the same way, on a copy of `src/`: a
  module that exports `child` or `make` then spells out the types of `compose.ts` in its declarations, and the smoke
  test counted its consumer's state spelled out 80 times with `make` written in place, where it counts 14. _Reopen
  if_ a declaration comes to print such a function without spelling out its types.
- **A group of the reference for each concept**, as the comments of `src/index.ts` sort the exports. Reasoned, in the
  same step: a tag on each of 84 exports, kept by hand with nothing to check it, for a page that a reader reaches after
  the guide, which sorts the concepts already. _Reopen if_ a reader cannot find an export in the reference by its kind,
  or a tool reads the groups from the index.
- **Another name for `Field`**, the type that reads one name of `program<{ … }>`, since a state has fields too.
  Reasoned, in the same step: both are the field of an object type, so it is one concept; no program writes it, and the
  reference lists it among the types of the signatures. _Reopen if_ a user comes to write it, or the guide names a
  concept of its own a field.
- **Other names for `run` and `runAll` of a `Rehearsal`**, since the run of the glossary is what `start` gives.
  Reasoned, in the same step, within value 3 of "Deciding": "one word for each concept" won over "one concept for each
  word". A command is run, in the guide and in `runCommand`, so `execute` or `perform` would give that concept a second
  word, and `rehearsal.runCommand` would give the name of the piece to a function of another shape. The glossary's row
  **Rehearsal** says which `run` it is. _Reopen if_ a reader takes `rehearsal.run` for the run of the program, or one
  tool comes to give both.
- **Another name for the `key` of an `Instance`** (`given`, `startedFrom`). Reasoned, in the same step, when it was the
  flags of a child with flags, and again on 26 December 2026, when it came to hold what `key` gives alone: the member
  has the name of the option that fills it. _Reopen if_ a test that reads `instance.key` takes it for a subscription's
  key.
- **What `child` and `childById` take, mirrored in what they make** (`ids` and `flags` in a `ChildById`, `there` as a
  function in a `Child`), **and another name for the `flags` of `childById`**. Reasoned, 25 November 2026, in step 86
  ([`names.md`](../records/names.md)), and again in step 105
  ([`child-declarations.md`](../records/child-declarations.md)): each is a class whose constructor is private, and whose
  one member, the declaration, no program writes or reads, so a mirror has nothing to mirror. `flags` says in
  `childById` what it says in `child`: the flags of each child that is there. _Reopen if_ a user comes to need what a
  declaration holds, outside the library. (In full: `98c9168`.)
- **A private constructor for `InvariantDefect`, `ProgramDefect` and `CompositionDefect`**, and a public one that takes
  their fields. The first was taken on 18 November 2026 (`41ba879`), and dropped on 27 November by a test of the types:
  `expect(…).toThrow(InvariantDefect)`, which "Testing" teaches, did not compile under jest's types, nor did
  `Match.instanceOf` and `Schema.instanceOf` of Effect. Each constructor is public, and takes a member typed `never`,
  named by the rule, which only a program that goes out of its way gives. The second, reasoned, would make a defect two
  ways, `defect` and `new`, and a `ProgramDefect` that no run died with. _Reopen if_ TypeScript takes a class whose
  constructor is private where a construct signature is asked for, or a program is found to build one by mistake. (In
  full: `98c9168`.)
- **One word for the state in `Applied` and in `Ignored`**: `state` for `after`, or `before` for the `state` of an
  `Ignored`. Reasoned, in the same step: an applied message has two states and an ignored one has one. `state` beside
  `before` would not say which of the two it is, and `before` alone would promise an `after`. _Reopen if_ a third
  report of the run comes to hold a state.
- **`'runCommand'` and `'listen'`, for the sites `'command'` and `'subscription'` of `DefectSite`; `'makeViewModel'`,
  apart from `'render'`; and `site`, for `where`.** Reasoned, in the same step: a site is a moment of the run, not a
  function of the program. `'update'` holds `onEvent` and a child's `external` too, `'render'` holds `makeViewModel`
  because a view model is made as it is read, and what dies in `'command'` is most often the effect that a command
  became. `where` is the question that the field answers, as `on` is. _Reopen if_ a crash report or a test is found to
  take `'subscription'` for `'subscriptions'`, or a user must tell a defect of `makeViewModel` from one of the renderer
  where the `cause` does not say which it is. (In full: `98c9168`.)
- **Other names in a `Rehearsal` and a `Driver`**: `dispatch`, for `send`; and `viewModel` as a function, as an `App`
  has it. Reasoned, in the same step: `send` goes through the view model, as a user does, and `dispatch` is a
  `Dispatch<Message>` wherever it appears, so a `Driver` has both. `viewModel` is the view model of the current state in
  each: a function for plain code, which a renderer calls, and an effect in a scenario, where it fails with the
  program's defect, as `state` and `pending` are effects. _Reopen if_ one object comes to give a view model both ways.
- **`timeout`, for the `patience` of `drive`.** Reasoned, in the same step: beside a scenario, a timeout reads as the
  limit of the whole scenario, which the test runner has, and `patience` is that of each wait. _Reopen if_ a reader sets
  `patience` to bound a scenario, or looks for it under `timeout`.
- **Another name for the `subscribe` of an `App`** (`watch`, `onChange`), since a subscription, in the glossary, is a
  program's. Reasoned, in the same step: it is the word of the contract that it fills, and a bridge gives it as it is to
  React's `useSyncExternalStore`. _Reopen if_ a reader takes `app.subscribe` for a way to start a subscription of the
  program.
- **`onExternal`, for `external`, beside `onEvent`; and a plural noun for the `tell` of a step**, beside `commands` and
  `events`. Reasoned, in the same step, where the owner's choice of `external`
  ([`external-handler.md`](../records/external-handler.md), "Decided") was weighed by the values: `external` has the
  name of its type in `program<{ … }>`, as `output` has, and is one function of a message, as `update` is, where
  `onEvent` is a record of handlers by child. `tell` is the guide's verb for what a parent does: a step lists the
  commands and the events that it made, and tells its children. _Reopen if_ a reader looks for `external` under `on…`,
  or takes the `tell` of a step for something else than a list.
- **A link from a doc comment to the site.** Spiked, 16 November 2026: the site keeps no older release, so a hover would
  show the next release's promises; `tools/comments.ts` refuses one. _Reopen if_ the site keeps each release.
- **A site that keeps each release.** Reasoned: infrastructure the owner declined for a rule of the documentation.
  _Reopen if_ the site is versioned for a reason of its own.
- **Links to the guide on GitHub, at the tag.** Reasoned: hosting outside the package, and GitHub shows TypeDoc's
  syntax as written. _Reopen if_ the guide no longer needs TypeDoc to read.
- **The guide in the package, linked from the comments by a relative path.** Reasoned: the hover never shows the rule,
  and whether an editor follows such a link was not checked. _Reopen if_ both are checked, and a hover that names a rule
  is enough.
- **Doc comments for the users apart from those of the implementation.** Spiked on scratch projects, with TypeScript 6
  and TypeDoc 0.28.20: a comment on a re-export is ignored, a declaration again writes each signature twice, an alias
  loses its fields, and `@privateRemarks` shows in the hover. A note on the implementation is a `//` comment instead.
  _Reopen if_ TypeScript and TypeDoc hide alike a part of a doc comment from a package's users.
- **Doc comments that quote the guide**, a section or every line of it (`tools/quotes.ts` and `tools/unquoted.ts`, now
  `tools/comments.ts`). Spiked, `bb7ee37` and `0e1738d` to `ca9b91b`: a section copied alone is no hover, and 481 lines
  came into the comments. Written only in what the build makes, reasoned: the `src/` that the package ships would miss
  them. _Reopen if_ a hover can show a short form of a section that the guide itself writes.
- **A subscription made from its key alone, in other forms**
  ([`subscription-from-key.md`](../records/subscription-from-key.md), "For the owner"): the keys in a `HashSet`
  (spiked, `40d9400`: three times slower, and `as const` on a string key); the key known to `make` alone (a program's
  type would not change with a subscription); `hear` taking a key of the program's type (14 errors in the tests, to
  move an error); a defect that names its key by its tags (as `describeKey`); and the name `runSubscription` (nothing
  is run). _Reopen if_ a key listed twice hides a mistake a set would have
  refused, or a test that gives `hear` a wrong key passes.
- **An optional member that takes `undefined`, as one not given**, under `exactOptionalPropertyTypes`, so that
  `listening: paused ? undefined : (state) => …` compiles. Spiked in step 117, 27 November 2026: the types took it with
  no other change. Undone by the owner the same day: `undefined` is not a value of an option where it means nothing of
  its own, and only says that the option is not given, which leaving it out says. Without the compiler's option a
  consumer may still write it, and the run reads it as a member left out, which stays unspecified. _Reopen if_ an option
  comes to have a meaning for `undefined` of its own, or a user's program cannot be written without it. (In full:
  `98c9168`.)
- **A declaration of the composition of a large program**: an event of a child passed on with no handler, one child
  among several read as a tagged union of its name and view model, or a tool of the tests that wraps a message of a
  grandchild by a path. Weighed on 2 December 2026, on a program that an agent wrote from the package alone, a school's
  console of twenty pages: what repeats costs one line for each child at each level, and a page added takes about seven
  edits in two files, as Elm's pages do. Each design would save those lines with a second way to do what `onEvent`,
  `makeViewModel` or a literal does (value 3). A message to one of 10,000 rows cost 73 µs of
  `subscriptions` that day under 100 sections, and 440 µs in one list; each level above a list of 1000 adds some 50 µs
  to 142 (25 December 2026). _Reopen if_ a user's program pays more than a line for each child at each level, or meets
  the cost of a level. (In full: `98c9168`.)
- **The command in the `Origin` of its answer**, as the key is in that of a subscription's message, so that a log of
  `onApplied` says which command answered. Tried on 23 December 2026 (`trial/log.ts` and `trial/tie.ts` of the local
  branch `leads-2026-12-23-2`): a program started with its `runCommand` wrapped logs each command beside its answer,
  since the answer that the wrap sees is the very message that `onApplied` hears. The field would be a second way to
  that line (value 3). A message that is a string is not told apart so: the recorder reads the command from the engine.
  _Reopen if_ a user's log, or a reader's, cannot be written so. (In full: `98c9168`.)
- **The recorder of a run, in other forms** ([`recorder.md`](../records/recorder.md)). Weighed on 25 December 2026,
  on the local branch `spike/recorder-0.13`:
  - **Made over the public API alone**, by wrapping `update`, `runCommand` and `listen`. Run
    (`recorder/old-senders.test.ts`): a message that is a string is said to come from another sender. _Reopen if_ a
    message comes to carry its origin.
  - **Options for `start`**, with a third that hears the message that `update` dies on. Reasoned: `rehearse` takes the
    flags alone, a user's own `onApplied` written after the recorder's would take its place in silence, and the third is
    a concept more. _Reopen if_ a user's devtools must hear that message.
  - **No session past the limit**, so that none needs a schema of the state. Undone by the owner: `bounce` passes it in
    a minute and a half. _Reopen if_ users cannot write the schema of their state.
  - **A schema of a parent's whole state, written by the user, and a codec that may go without one.** Run: the shape of
    `Kept` became a promise, a wrong schema of what a child started from compiled, to throw as a long session was
    written, and a codec without one took nothing of `record`'s. _Reopen if_ a child's schemas cannot be given apart.
  - **A map over a session, to hide what users typed.** It goes through the shape of `Kept` too: a schema hides a text
    in one place. _Reopen if_ a schema cannot tell what to hide.
  - **A session with no step that did nothing**, or with no stretch that came back to an earlier state. Run
    (`recorder/compact.ts`): it keeps 197 of 11,421 messages of `bounce`, and all of `list`.
    _Reopen if_ sessions are too large.
  - **A function that writes the source of a test.** Run (`recorder/write-test.ts`): a template, tied to a runner
    and to a project's paths. _Reopen if_ users get the guide's test wrong.
  - **`shrink` that keeps the command of a later answer from the others.** Run (step 190): a program that dies while one
    load of two is under way keeps four steps for two. Nor does it try each way to share equal commands out among their
    answers. _Reopen if_ users get parts too long to read.
  - **A `session()` that takes nothing**, or a callback at a death: the record. _Reopen if_ a crash comes without its
    defect.
  - **A log that goes on, with times.** Asked by the trial of 26 December 2026, whose log holds each request to a
    service and its answer too, which are no messages. `onApplied` hears the messages, and a queue sends them
    ("Running", "Advice"). _Reopen if_ a log needs of a run what `onApplied` cannot hear.
- **What a run that died leaves, given otherwise than by `onDied`**, which gives no session. Reasoned, 26 December 2026.
  In the `ProgramDefect`, a report would take the state off the device. By the `App`, `Host` would need a second way. By
  the recorder, a session past its `limit` lacks the older commands. And a run that was stopped is not heard: a page
  that is left would show a crash. _Reopen if_ a program must go on after a stop, as a reload of its module.
- **`every(period, effect)`**, a subscription that asks again and again. Asked by the same trial. Run
  (`trial/time.test.ts` of the local branch `step-196-prototypes`): `Channel.forever` over the request and a sleep does
  it: a recipe. _Reopen if_ users get it wrong.
- **A function that keeps what `makeViewModel` makes of a row**, as `kept(make)`. Measured on 24 December 2026
  (`trials/probes/rows.test.tsx` of the local branch `trials-2026-12-24`): 1000 rows are drawn at a key without it, and
  one with it. It is a `WeakMap` of JavaScript, and knows nothing of a program, so it is a recipe of the guide
  ("Structuring a program"), which `stocktake` shows. _Reopen if_ users get its key wrong, as a lock left out of it.
- **A child given later, `child(() => comment)`**, for a program that is its own child. Probed with `tsc` on 24 December
  2026: a program whose types are inferred stays circular (TS7022), and one compiles only where the user writes by hand
  the whole state, `Kept` and `Instance` included, the messages and the view model that the library derives. A message
  would be wrapped once for each level too. A flat list with the id of each parent needs none of it. _Reopen if_
  TypeScript comes to infer such a program, or a user's tree cannot be kept flat.
