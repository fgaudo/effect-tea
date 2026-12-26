# @fgaudo/effect-tea — guide for coding agents

The guide, [`site/guide/`](site/guide), teaches the library to a user, and the doc comments of the API specify it
("What belongs here"). This file holds the rules of every change. [`docs/invariants.md`](docs/invariants.md) says how
the engine keeps its invariants, [`docs/premises.md`](docs/premises.md) what they rest on, and
[`docs/rejected.md`](docs/rejected.md) what was weighed and rejected: the three are kept true of the code. The records
of [`docs/records/`](docs/records) are history. Each rule has one place, and other places link to it.

Read the skill of the task first, in `.agents/skills/`: [`change-api`](.agents/skills/change-api/SKILL.md) for an
export; [`change-engine`](.agents/skills/change-engine/SKILL.md) for the engine (`src/core.ts`, `shell.ts`, `engine.ts`,
`run.ts`, `compose.ts`, `standalone.ts`, `dispatch.ts`, `log.ts`, `recording.ts`), a testing tool (`src/testing/`),
their tests, `tools/mutations/` or `test/scheduled.test_scheduler.ts`;
[`add-example`](.agents/skills/add-example/SKILL.md) for an example or a bridge;
[`upgrade-effect`](.agents/skills/upgrade-effect/SKILL.md) for a newer Effect or a dependency;
[`release`](.agents/skills/release/SKILL.md) for the changelog, the version, a release or the site; and for an audit,
[`premise-review`](.agents/skills/premise-review/SKILL.md) of the premises,
[`promise-reading`](.agents/skills/promise-reading/SKILL.md) of the promises and of the examples, or
[`guide-reader`](.agents/skills/guide-reader/SKILL.md), a trial by an agent that never saw the library.

## Deciding

The owner leaves the decisions of the project to the agent that does the work, and keeps the few listed below. A
decision is not put to the owner because it is hard, or because it breaks something: the agent takes it by the values
of this section, and the owner may undo it. An audit decides nothing (below).

### What the library owes, and to whom

The library is written for a program written as the guide teaches: one made of the forms that the guide, the tutorial,
the examples and the `@example` of a doc comment show as the way to write something, with a user's own types, values
and names in them. A sentence that says what does not compile, or what is unspecified, shows no form.

- **To such a program the library owes everything**: each value below, each promise and each invariant, under every
  order in which its events may come.
- **A mistake is such a program with one thing wrong**, as a user writes it while meaning a form of the guide: a wrong
  value or type, a piece left out or added, pieces that do not go together, a name given to two things. Value 2 says
  what it is owed.
- **The rest is unspecified, as a cast is**: a form that no page shows, an `any`, a value that only a function of the
  library makes, written by hand, and a corner of JavaScript or of TypeScript under a form that a page shows (a key
  that is `__proto__`, a number or a symbol, a getter, a union where the guide writes one object). So is what a page
  says that an example of its own does not do. It gets no check, no test, no sentence and no changelog entry. A review
  reports nothing of it, and it is no lead.
- **A form becomes the library's business by use, never by search.** Use is a user's report, or a program that an
  agent wrote from the documentation alone and that went wrong (`guide-reader`, `add-example`). The form is then shown
  by a page and owed everything, or refused. A review searches what a program of the guide may do as it runs, its
  orders, its interruptions and its costs, and never the ways in which one could be written. In doubt, a form is not
  one of the guide's.

### The values, in order

When two of them pull apart, the higher one wins. When the lower one would lose much, look first for a third design,
changing an invariant, a premise or the API if that is what it takes.

1. **Correct.** Every behaviour of a program written as the guide teaches is defined, and nothing fails in silence.
2. **A mistake that would leave the library's behaviour undefined is refused.** One that only exposes users to their
   own bugs is allowed. A refusal comes from the shape of the API first: what a program cannot give is not there to
   write, and a type holds only what can be given. Then from the types, by the compiler's own error; where they cannot
   give one, from a defect as the program is made (`make`); last, from a rule that nothing checks, listed in
   "Guarantees", under "What is left to you". A defect says what to write instead. For a refusal by the types, the doc
   comment of the export says it: a type names a rule, in a member that no program gives, only where the mistake would
   compile without it. No refusal depends on the order in which a program writes the keys of an object. Three things
   are axioms, never checked: the functions of a program are pure, a user's values are immutable (none that a user
   gives the library, or takes from it, is mutated once made, nested objects included), and a view model holds no
   function.
3. **The public API is small, clear and symmetric.** Few concepts. Small is counted in concepts, not in exports: two
   functions of one plain signature each are smaller than one whose signature a conditional type chooses. One word for
   each concept, and one concept for each word: the guide's glossary is the dictionary. A name says what the thing is
   to a user, the same role has the same form, and a thing is done one way. Users judge the library by its API first.
4. **The design is coherent and pure.** A concept is treated alike wherever it appears, and has a module of its own.
5. **The implementation is simple.** Fewer mechanisms, less code, fewer premises (`docs/premises.md`).
6. **It is fast enough.** A cost in memory or in time that grows with no need is a bug, and counts as 1. Anything else
   is optimized only once it is measured, and never at the cost of 3.
7. **It is cheap to keep.** Documents, tests, tools and procedures serve the values above. One that costs more than it
   protects is cut, and a rule added removes or merges another, or says why it cannot.

### What may change

Everything but this section may change when the change ranks higher by its values: an invariant, a premise, a promise
of the guide, a rule of this file or of a skill, a name or a shape of the API, with a breaking change where it takes
one (`release`). Before 1.0 a break costs little: the API is made right now, and its breaking changes go out together,
so that users upgrade once. The owner's own decisions are no exception: one of a record or of `docs/rejected.md`
binds an agent as an agent's would, and is changed with no consent asked. What does not change is the model of the
library, The Elm Architecture: a state made anew only by a pure `update`, from a message, with the commands it returns;
a view of the state; subscriptions read from the state; and effects run by the engine alone, never by the program's
functions. A change that leaves it makes another library.

### What the owner decides

- Whatever leaves this machine: a push of commits or tags; an issue, a pull request, a release or a comment, on GitHub
  or anywhere else; a message to anyone; and publishing to npm. Commits and tags stay local, and the owner pushes them.
- The model and the effort of the step that analyses the report of an audit.
- What the project is: its purpose and its users, its model ("What may change"), a dependency or a peer added or
  removed, a new bridge, its licence, and 1.0.
- What is done of a bug of a dependency, but a workaround that adds no premise and changes no promise
  ([`docs/premises.md`](docs/premises.md), "Reviews and fixes").
- This section: the values, their order, the audits, and this list.

### How a decision is taken and kept

- Read the precedents first: the files of `docs/rejected.md` for what the change touches, and its records. A decision
  that rests on what was run is reopened by a new fact alone: a bug that a test shows, a user's report, or a change of
  Effect. One that rests on reasoning is reopened by an argument that its entry does not answer, too. The proposal names
  the fact, as the "Reopen if" of an entry asks, or the argument.
- What a task or a review finds that is neither is a lead: a more elegant design, a better name, a suspect in a
  program of the guide that no test reaches yet. A lead is a line of `ROADMAP.md`, under "Leads", and no step of its
  own: the leads are weighed together before a release (`release`).
- **An audit collects, and decides nothing.** Whoever runs one checks what it finds and writes it all in a report, in
  [`docs/reports/`](docs/reports), whose README says how. By itself it mends only a typo, a broken link or a wrong name
  in a document. Another step then decides, once the owner has named its level.
- Write the decision where the next agent will look: one line in the report of the step and in its commit, and an
  entry of `docs/rejected.md` for a design weighed and rejected. A record, in `docs/records/`, is for a decision whose
  reasons do not fit the body of a commit, and is a page at most: most decisions need none.
- A decision that the owner undoes goes in `docs/rejected.md`, with the owner's reason: it is a precedent too.

## Language and commits

All code, comments, identifiers, commit messages and `.md` files are in **English**. Commits go on `main`, linear, and
stay local ("Deciding"). One made with an AI agent ends with an `Assisted-by: <model>` trailer, never
`Co-Authored-By`. A body says only why, or what the diff and the docs do not.

## What belongs here

- **Generic, and only Effect.** The library knows no application and no renderer: views are generic over their node
  type, and `effect` (v4) is the one dependency of `.`, `./testing` and `./recorder`, a peer. The bridges (`./snabbdom`,
  `./snabbdom/testing`, `./react`) alone know a renderer, an optional peer. Oxlint and `lib` (`ES2022`, no `DOM`) refuse
  renderers and browser APIs but in `examples/` and `bridges/`; the bridge to React declares each global it reads.
- **An API of its own**: what each `src/**/index.ts` and the bridges export, judged by the library's concepts, its
  examples and its users in general, never by one application. Another project may be named, never as read or compared
  to decide what this library does.
- **A type is Effect's or the library's, never half of each.** Effect's is a named alias (`Subscription` is a
  `Channel`), with no function of the library's over it. The library's has a shape it documents, public where written
  by hand (a `Step`), hidden where not (`Rejected`), with the functions over it (`andThen`). A type is the library's
  only where the library must do what Effect cannot: inspect it in tests without running it, keep it the same across
  draws (`forwardTo`), or enforce what its type cannot.
- **The types of a program keep three rules, for a program written as the guide teaches ("Deciding"), and only
  these.** Every correct program can be written (a concrete one: a function over any program is an overload over
  erased types). No mistake compiles that the types can refuse: pieces that cannot work together, and what compiles and
  then dies. And what a program names is what its types give back. A program is made by `make`, started elsewhere as
  `{ ...program, init }`, and named `Program<…>` where a function takes one: the rules are owed to these forms. A
  check is not made wider for a form that no page shows, and one that serves only such a form is removed. A misspelled
  name, a form that repeats another and a type empty but true are no gaps (`docs/rejected/api.md`).
- **A function earns its place by doing what Effect alone cannot**, or by being the one place where a rule of the
  library is applied (`reject`, `program`): never a name over Effect's combinators, a documented literal or an operator
  (`docs/rejected/api.md`). A declaration that takes a standard type of Effect (the `flags` of a child, an
  `Option`) may stay.
- **Only stable APIs**: nothing `@stability unstable` of Effect, nor `unstable_` or `experimental_` of React, but what
  `tsconfig.json` lists for `tools/`, outside its files that stand for a user's code; and **nothing deprecated**, of
  any dependency, in the library, its tests or its examples. The typecheck and the lint fail on one.
- **The peer range is a caret from the Effect the library is developed with** (`^4.1.6`), raised with
  `devDependencies` in one commit; an API of a newer Effect calls for an upgrade, not a workaround (`upgrade-effect`).
  Effect v4 is [`Effect-TS/effect`](https://github.com/Effect-TS/effect). A renderer's range is a caret too.
- **A change of what the package does for a program that uses it has a changelog entry** in the same commit, as
  has a change of the guide after which a user writes their program otherwise (`release`).
- **Three places say what the library does, each with one job, and a promise stands in one of them.** The guide
  teaches: a concept, an example, and under "Rules" the few rules that a user keeps or builds on. The doc comment of an
  export specifies it, with its types: what it is, how it is called, what does not compile, and the defect it throws.
  "Guarantees" alone lists what holds of a run ("What you can rely on"), and the rules that nothing checks ("What is
  left to you"), which are first in the skill. A test checks each promise, and a change of one is breaking. The rest is
  unspecified, with no test of its own but an invariant's and no changelog entry, and so is how the engine works
  inside, or what a renderer does beyond its documentation. In doubt, a behaviour stays unspecified. A promise changes
  one sentence at a time, each checked against the old one: no weaker, no stronger.
- **A sentence stays in the guide only where a user who has read it would write their program otherwise.** The test is
  a judgment of each sentence, not a cut by kind: a rule that protects a user at a corner stays. The others go one of
  four ways. What the compiler, or the message of a defect, says as it happens goes to the doc comment of its export,
  once. A behaviour at a corner that no user builds on becomes unspecified: the sentence goes, with a changelog entry
  where a program may rest on it, and its test stays only where it holds an invariant. A rule that another page states
  is cut, for a link. Advice of design stands in a section "Advice", which binds nothing: it gives its reason, has no
  absolute, and names the case where it does not hold, where there is one. Advice of one program is a comment in its
  example's code, and an example never brings the rule that allows it.
- **What a fix or a review finds becomes a type, or a defect's message, first.** A corner that no user builds on is
  only a comment, beside the check or the invariant's test that holds it. A doc comment promises too: it takes a
  sentence only where a user would call the export otherwise. The guide comes last, by the test above.
  `bun run comments` holds two word ceilings: a guide page's, raised with a reason in the commit, and that of what a
  change reads before its first line, never raised.
- **A doc comment specifies its export, in plain words**: what it is, how it is called, the mistakes it refuses and
  what it throws, in a screen at most. It names the page of the guide that teaches its concept with a line
  `@see The guide, "<page>".`, never a link to the site, and never a section. Where a comment and that page say the
  same thing, a change of one rereads the other.
- **The package ships its documentation, at its version**: the guide, the tutorial, the examples and the skill
  [`skills/effect-tea/SKILL.md`](skills/effect-tea/SKILL.md), which indexes the guide. Their links to the repository's
  files are relative, as the package holds them.
- **The guide, the doc comments and the skill are in plain English**: short sentences, common words, the guide's words.

## Invariants

[`docs/invariants.md`](docs/invariants.md) says what the engine keeps, and how: every change keeps it, an example's and
a document's too. A premise is checked before the change that rests on it, and a new one is taken only where no design
without it is as good ([`docs/premises.md`](docs/premises.md)).

## Code

- One module per concept. `core.ts` is what the run and the tools share as pure functions, `shell.ts` with effects.
- `runCommand`, `init` and `listen` are read through `runCommandOf`, `startOf` and `listenOf`. A program always has
  `subscriptions`. A program's pieces are written once, in `Shape`.
- A key is named `@fgaudo/effect-tea/<Type>[/<part>]`, a property keyed by a string `~@fgaudo/effect-tea/<Type>/<part>`.
  An exported object type writes `readonly` on each member, never `Readonly<{ … }>`, which prints in declarations.
- Effect modules are imported as namespaces, with `Arr`, `Opt` for `Array`, `Option`. A function that returns an
  `Effect.gen` is an `Effect.fnUntraced`, tests included: the library opens no spans.
- Comments say only what the code cannot: a reason, written once where its check is, an invariant the types do not
  show, a choice that would look like a mistake. A doc comment of an export holds no note on the implementation.
- No blank lines between the statements of a block. `.md` prose is wrapped at 120 columns by hand. A change of
  `dprint.json` formats the repository in a commit of its own, listed in `.git-blame-ignore-revs`.

## Tests

- `bun:test`, in a `<name>.test.ts` next to the module; a file that serves tests is `<name>.test_<kind>.ts`. A test
  goes through behaviour, never through what a module keeps to itself, and its name says what it checks.
- A test of the library is of one of five kinds: the semantics of the pure pieces; invariants under random histories
  (`bun run interleavings`, whose findings wait in `ROADMAP.md`); contracts, one program given to each tool and to the
  run (`src/testing/contract.test.ts`); the boundary of a run or of a tool, a premise's own test among them; and the
  types. A bug found is held by one of them. The tests of `src/` and `test/` run on Node too, so their TypeScript is
  erasable.
- **Each check an invariant rests on has a mutation** (`change-engine`). A check of the types has none: a test of the
  types refuses what it refuses, and fails without it.
- **A test never rests on the clock for an order**: what must come first is awaited. A clock may bound a wait that only
  a failing test reaches, be what is tested, or hold a window of absence (`docs/invariants.md`).
- **A test that loops in one call is ended by the memory guard**, which no timeout can do: a listener that sends stops
  once it has its answer, and a test that runs in one call for long, as one that drives runs by the thousand, takes
  the timeout `Infinity`, since Bun's would judge only how fast the machine ran it.

## Checks

`bun run typecheck`, `bun run lint` and `bun run test`; after a change of the engine or of a testing tool,
`bun run test:node` and `bun run interleavings`; of a bridge, a view drawn with both or `examples/timer/main.tsx`,
`bun run test:browsers`; of the bridge to React or of `examples/react-native/`, `bun run test:react-native`; of the
guide, a doc comment, or what a change reads before its first line, `bun run comments`; of the API, `change-api`. No
link checker runs on the guide: a change of a heading reads each `](…#…)` into its page, before and after. The README's
"Development" says what each runs.
