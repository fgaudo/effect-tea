# A second trial before 0.14.0: the delivery slot again

A trial of the library ([`guide-reader`](../../.agents/skills/guide-reader/SKILL.md)), of 26 December 2026, asked for by
the owner. It collects, and decides nothing ([`README.md`](README.md)): one step of [`ROADMAP.md`](../../ROADMAP.md)
analyses it.

## What was tried

**The package** was packed from `74b955e`. No premise and no promise was read, and no upgrade was checked.

**The need**, a part of an application in React: the delivery slot in a shop's checkout, with the requirement of the
trial of 24 December 2026 to the letter. It was chosen again on purpose. An application written for it was served worst
by the entry that turned `tell` into `input` (U1 of the audits before 0.14.0, `7d43ff1`), and step 211 has since given
the guide a recipe for a program that acts as its `input` changes. The question was whether an agent that knows only
that guide writes a program that goes wrong there.

**What makes it easier than another need**: the package holds no delivery slot, but its recipes hold a seat reserved, a
seat given up as a part leaves, and a checkout that must know of it. The agent says that they are very close to this
requirement, and that a reader who misses them would struggle.

**The builder** was a `general-purpose` agent on Opus 5.6, `medium`, with the brief of the skill. It took 12 minutes.

**The branch** is `trials-2026-12-26`, commit `e7dbf50`, `trials/delivery-slot-0.14.0`. Its `probes/` are the session's.

## The answer

**The program does not go wrong where the `input` changes.** It took the recipe of the quiz as it is: the state keeps
what the page last gave, the view model holds a message while the `input` is another, and a component sends it in a
layout effect (`tea/program.ts:507`, `tea/part.tsx:11`).

Checked by the session, with a page drawn by `flushSync` and without `act` (`probes/session.test.tsx`), on both
versions. As the commit ends, before anything else runs:

- another address: the page has heard that nothing is reserved, and the screen shows neither the old slots nor the old
  reservation;
- another cart: the page has heard that the part is busy, and so cannot take the payment.

And, once what follows has run:

- another address and the payment in one draw: the reservation stays until the payment fails, and is then given up;
- another address, and the page leaves in the same task: the reservation is given up, once;
- another address and back in one task: it is given up once, and the last address is loaded;
- the part hidden by `<Activity>`, another address, and shown again: only the new address is loaded.

The random histories of the builder pass from three other seeds too, 1,000 for each on each version
(`probes/histories.test.tsx`). No browser was run: that this comes before the paint rests on the tests of the bridge.

## The verdict

**Do not adopt it for this part.** The agent wrote that it works, and costs more than it returns.

Checked: 109 tests pass, 52 of the page on each version and 5 of the program, and both compile. The lines are as it
counts them, 641 against 504, without blanks and comments, so 27 more in a hundred. So are the sizes, 36.9 kB against
3.7 kB. The session read both versions. Not run again, since the agent deleted them: the 4,000 histories that compared
the two, and the 15 lines broken on purpose. Not measured again: the 33.4 kB of Effect's modules alone.

## Findings

- **D1. What a part must know as its run ends cannot be told to it by a command.** The page pays, and leaves in the same
  task: the command that says so to the service of the run never starts, and the seat just bought is given up. A payment
  that fails, and a page that leaves, keeps one that nobody wants.
  - The recipe "What a part holds is given up as it leaves" ends with "Where a seat is bought, take it out of `held`
    first", and does not say how. "Running", "How the run ends", says that what a step had not started is not started.
    The recipe does not link it.
  - Checked: the session wrote the command back into a copy, and the two tests that the agent names fail
    (`shared/requirement.tsx:533`, `:540`), and no other. The agent went round it with a ref of React, which the service
    reads as the run ends (`tea/part.tsx:91`).
  - No bug: the library does what its page says. U1 and V2 of the audits before 0.14.0 met the same end of a run.
- **D2. A second record of what is held goes out of step with the state.** As the recipe does, the service keeps its own
  set of what it holds. A reservation whose time ends leaves the state, and not the set, so it is given up as the page
  leaves, though it is over. The agent did not see it, nor did its tests.
  - Checked: `probes/session.test.tsx`, "a reservation that has ended is not given up as the page leaves", fails on the
    version with the library, and passes on the other. For this service, it is a call too many, and does no harm.
  - The seat of the recipe never ends by itself, so its set is right there. The slip is the program's.
  - It seems to have one cause with D1: the end of the run reads neither the state nor the page.
- **D3. The guide does not say that one value may be both `flags` and `input`.** The quiz starts empty, and takes the
  first `input` as a change. A part that must draw its first value at once gives it as `flags` too, as the agent
  guessed.
  - Checked: no page shows the two with one value. "Bridges" says that `Host` makes the first view model from both, and
    the recipe that `init` is given no `input`. The guess holds, under StrictMode and `<Activity>` too.
- **D4. In the package, a page of the guide shows a marker where the site shows code**, and nothing there says what it
  stands for.
  - Checked: the skill explains `{@includeCode …}` in its line on the tutorial alone. 13 pages of the guide have one.
    The agent opened the files, and lost nothing but time.
- **D5. What it missed**: a last step or a last command as the run ends; an `output` that `Host` gives the page; and an
  `update` that acts on another `input` with no component that sends a message. The first is D1, the third U1 and V1.
- **What it would not have had**: answers of a dropped key that never arrive, timers that are keys, `reject`,
  `dispatchViolations`, and a state that random tests reach without a page.
- **It found no bug of the library**, and the session found none.

The session also found a slip of the version without the library: shown again by `<Activity>` with another address, it
asks for the slots of the old one first (`probes/session.test.tsx`).

## The ways out that the session sees

None is chosen.

- For D1 and D2: the recipe says how a bought seat is kept, with its reason, and that what ends by itself leaves `held`
  too; or an example shows it; or the API gives a run a last word, which `docs/rejected.md` is to be read for first.
- For D3: a sentence of the recipe, or of the doc comment of `Host`; or nothing, since the types allow it and it works.
- For D4: the line of the skill says it of the guide too.

## Ruled out

- **"The compiler never contradicted the documentation", and the breach of the rules** (its own `tea/program.ts` copied
  outside the project for one command): neither touches what was found.
- **Version 0.x as a reason against**: it is so, and is no finding.
- **Focus, a real browser and a screen reader** were checked by nobody.

Nothing was mended in the documents by this audit.

## The trial's report, whole

The words of the agent, whose files are in `trials/delivery-slot-0.14.0` of the branch.

Paths are relative to the trial's directory. "Lines" means non-blank, non-comment.

### 1. THE VERDICT

**Do not adopt it for this part.** It works and I found no bug in it, but here it costs more than it returns.

1. **Same behaviour, more code.** Tea is 641 lines, plain 504. Both pass the same 52 shared tests. In a throwaway
   comparison (since deleted), 4,000 random histories gave the same text, buttons, page callbacks and calls in both.
   That was before my last tea fix.
2. **The hard rules are the same code in both.**
   - A late reservation that has already ended the old one: `tea/program.ts:210`, `plain/picker.ts:370`.
   - Changes held back while paying: `tea/program.ts:167`, `plain/picker.ts:129`.
3. **The run's end is outside the program.** No message can release the reservation on leaving. So a service keeps a
   second record of what is held (`tea/delivery.ts:25`) and reads `paying` through a React ref (`tea/part.tsx:91`).
   Plain does it in `leave()` (`plain/picker.ts:117`).
4. **The React boundary needs three hand-written adapters**: `Changed`, `Told` and that ref (`tea/part.tsx:11`, `:17`,
   `:91`).
5. **In its favour:** cancellation and timers. Plain has three request tokens and five timers to stop by hand
   (`plain/picker.ts:80`). Tea lists keys (`tea/program.ts:364`).
6. **In its favour:** one pure `update`, checked against the view model in random states (`tea/program.test.ts:88`).

I would reconsider for several such parts, or a team already committed to Elm style. Version 0.x, with breaking minors
announced, also weighs against it.

Minified and gzipped, React excluded: tea 36.9 kB, plain 3.6 kB. Five Effect modules alone are 33.4 kB, so the
difference is small if the page already ships Effect.

### 2. THE LIBRARY

**Missing**

- A last step, or last command, when the run ends.
- `Host` telling the page what holds. An `output` exists, but `Host` does not read it.
- A way for `update` to act on a changed `input` without a component sending a message from a layout effect.

**Too narrow, went around**

- `input`: I copy it into the state and use it only to detect changes (`tea/program.ts:507`).
- Commands for facts needed at the end of the run (bug 2 below).

**Never needed**

- Children, events, external messages, outputs, the recorder, snabbdom, `rehearse`, `drive`.

**What it gave me**

- A changed key drops the old answer, so slot loads need no token.
- `reject`, and `dispatchViolations`. Making the view model always offer "Keep my slot" made that test fail at once.
- A state that random tests can reach without a DOM.

**Lines**

| Tea           |     | Plain       |     |
| ------------- | --- | ----------- | --- |
| `program.ts`  | 497 | `picker.ts` | 353 |
| `part.tsx`    | 96  | `part.tsx`  | 151 |
| `delivery.ts` | 48  |             |     |

**Bugs the shared tests found**

1. _Both versions:_ a cart change during the first load restarted the 5-second "taking longer" wait
   (`shared/requirement.tsx:588`).
2. _Tea only:_ I told the service "paying" by a command. If the customer left in the same task, it never started. A paid
   reservation was released, and after a failed payment one was kept (`shared/requirement.tsx:533`, `:540`). I replaced
   the command with the ref.

The random-history test (`:681`) also failed once through a wrong assumption of its own about what was paid.

I broke 15 lines on purpose. Seven went unnoticed at first, so I added six tests, and then all 15 were caught.

### 3. THE DOCUMENTATION

- **Keeping what was bought.** Recipes, "What a part holds is given up as it leaves", says only to take a bought seat
  out of `held` "first", not how. I guessed a command; a test showed bug 2. The reason is on another page: Running, "How
  the run ends", says effects not yet started are not started. The recipe should warn of it.
- **The same value as `flags` and `input`.** I wanted the first draw to be right. The quiz recipe starts empty and
  treats the first input as a change. I found nothing on giving both, guessed it was fine, and the tests agree.
- **Code missing from the installed guide.** Its pages show `{@includeCode …}` where the code should be. The skill
  explains that marker only for the tutorial. I opened the example files by hand.
- **What helped most:** the reservation, booking, checkout and quiz recipes, which are very close to this requirement. A
  reader who misses them would struggle.

The compiler never contradicted the documentation.

### 4. SURPRISES

No library bug found. Two behaviours to know:

- A command of the last step may never start (`shared/requirement.tsx:533`). This is documented.
- After a page change, React first commits the old view model, then the layout effect corrects it. By the documentation
  this is before paint. I checked only that the DOM is right when the render returns, not in a browser.

### 5. CHECKS

`bun test`: **109 pass, 0 fail** (52 shared tests on each version, 5 of tea's own), three runs in a row.
`bunx tsc -p .`: no errors.

**Not verified:** a real browser, a real screen reader, or focus. Focus is probably lost when "Try again" or "Remove
slot" disappears, in both versions.

**Choices where the requirement was open**

- Days are shown as the service gives them, and times are read as written, in the shop's offset.
- If the recheck after a cart change fails, the part stays busy, so the page cannot take payment.
- Days can still be browsed while paying. Loads stop, and address or cart changes wait for the payment to end.
- Renewing also times out after 15 seconds.
- A late reservation is released, unless it already replaced the one held; then it is adopted.
- The refresh runs 60 seconds after the last answer.
- "Your address changed" also waits through a cleared address.

**Rules**

- I opened neither `src/` nor any `.js` of `dist/`. Bun's export condition runs `src/` when the tests run.
- **One breach:** I copied my own `tea/program.ts` to `/dev/shm/x`, outside the project, and deleted it in the same
  command.
- Two long outputs were saved by the tool outside the project. I did not open them.
- `package.json`, `tsconfig.json` and `REQUIREMENT.md` are unchanged. Nothing was installed and no web page opened.
