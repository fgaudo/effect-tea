# The documentation and the examples, rejected

An entry is written, kept and reopened as [`rejected.md`](../rejected.md) says.

- **The scanner of `stocktake` bound to the `App`**, or named by the advice of "Subscriptions" as a source that a moment
  late harms. A lead of the reading of the examples before 0.13.0, 23 December 2026: a scan given to the stream, and a
  click on Submit in the same task, leave the scan rejected, since the counts are locked by then. The click submits the
  counts that the page shows, and the scan that is lost is not among them: the page and the server agree, where a drag
  or a back that comes late leaves two things that do not. And the subscription is what starts the scanner, says that
  it is gone and starts it again, all from the state. _Reopen if_ a user loses a scan so.
- **A drag of `volume` that Firefox ends out of its window.** A lead of the review of step 161, and no fault.
  Playwright's Firefox makes a move out of the window by itself, at the corner and with no button. Firefox with a mouse
  of the system (`xdotool`, on X11, 23 December 2026, on the local branch `leads-2026-12-23-browsers`) sends each move
  with the button held, and the release too, and the slider follows. Not tried on Windows, on macOS or on Wayland.
  _Reopen if_ a user sees the drag end.
- **A scheduler of the example's own, for the bell of `timer` in a hidden tab.** Found and tried in the hunt of 24
  December 2026: with Effect 4.1.6, which resumes a fiber by `setTimeout` in a browser, the bell of a hidden tab of
  Chromium rang at the wake after the one that showed "Done", a minute later. With Effect 4.2.2, which a user installs
  today, it rang 38 ms after it, in one run (Effect-TS/effect#11051, #11344). No promise rests on it ("Guarantees"
  leaves unspecified when a command starts), so the peer range stays. _Reopen if_ it is so with the newest Effect.
- **A `timer`, or a stopwatch, that keeps the part of a second under way as it is paused.** Tried on 23 December 2026
  (`trial/pause.ts` of the local branch `leads-2026-12-23-2`): each pause drops what the wait under way has lasted, less
  than a second unless the browser wakes the page late, and the number on the screen never jumps. To keep that part
  takes a command that reads the clock at the pause, and a phase that waits for its answer, in the step of the tutorial
  that shows a first command and a first subscription. A shorter wait loses less, and is one word for whoever wants it.
  _Reopen if_ a user counts on that part, or a page comes to show less than a second. (In full: `98c9168`.)
- **Naming Foldkit in the README**, for a reader who weighs the two, as the adoption record
  ([`adoption.md`](../records/adoption.md)) and step 67 asked. Written in step 67, in Foldkit's own words and with no
  comparison, since none may decide what this library does (`AGENTS.md`, "What belongs here"), and taken out by the
  owner on 25 November 2026: a paragraph that offers to help weigh the two and then compares nothing is of no use to
  the reader. Reasoned. _Reopen if_ the README can say something of the two that helps a reader choose, true of each,
  with no reading of Foldkit deciding anything here.
- **The compiler's error beside each `Upgrade:` of the changelog**, so that an upgrade finds its entry by the error.
  Asked by an application on 27 November 2026 ([`application-report-0.10.md`](../records/application-report-0.10.md),
  point 11). Reasoned: the code and the text of an error are TypeScript's, and change with its version and with how the
  call is written, as a literal or a variable. The one error that did not say its fix is for the types to say (step
  111), and an entry says where the old spelling still compiles (step 113). _Reopen if_ an upgrade is found to miss its
  entry where the error names what is wrong.
- **A page on a piece that outlives the defect of another**, an "Advice" of "Running" or an example of a program run
  beside another. Tried on 2 December 2026: an agent wrote, from the package alone (`guide-reader`), a garage's terminal
  whose advertising panel, with a bug in its `update`, must fail alone. It gave the panel a run of its own, from
  "Running" ("A defect anywhere in the program ends the run"), and passed its 17 tests at the first full run. No
  reader's program went wrong, so no sentence is owed it (`AGENTS.md`, "What the library owes, and to whom"). _Reopen
  if_ a user, or a reader's program, gets such a piece wrong: a child where a run of its own was needed, or a run whose
  death goes unseen. (In full: `98c9168`.)
- **A sentence on a connection that drops and is opened again**, in "Split in three", of "Subscriptions": the service
  keeps the last value it was told, for the next connection. Spiked on 20 December 2026: a service that forgets the
  filter loses it at each new connection, and one that keeps it tells each connection once. So the fault and its cure
  are both inside the service, which is the application's. The reader who met it wrote the service that keeps it, with
  no page to say so: no sentence is owed it (as the entry above). _Reopen if_ a user, or a reader's program, loses the
  value so. (In full: `98c9168`.)
- **A sentence on an event that comes after its child was dropped, or started again**, by the handler of an earlier
  event of the same step. Tried on 23 December 2026 (`trial/dropped.test.ts` of the local branch `leads-2026-12-23`):
  the event is handled, with its id, and a handler that then tells that place reaches the new child, or is a
  `CompositionDefect` where there is none. Two sentences already give it: "The events of a step are handled in order,
  each to its end", and the doc comment of `make`, by which a step tells the instance that is there once it is taken. No
  page shows a child that raises another event after the one that closes it. _Reopen if_ a user's program, or a
  reader's, goes wrong so.
- **A word of its own for all that the run does with one message**, since "step" names both what `update` returns for a
  message it accepts (the glossary) and the whole of applying a message, a rejected one too ("Guarantees", "Running").
  Reasoned, 2 December 2026: value 3 pulls both ways, and the senses part only for a rejected message, where each
  sentence names `onIgnored` or the rejection, so no reader writes a program otherwise. The glossary's row **Step** says
  the second sense instead. _Reopen if_ a reader's program (`guide-reader`) goes wrong on which step is meant. (In full:
  `98c9168`.)
- **A reader's check of the pages alone**, as `guide-reader` had it until 24 December 2026, in three pieces. The check
  _closed_ to the examples, which counted a rule found in an example alone as a gap: a user's agent reads them all, and
  `promise-reading` reads the guide's rules against them. The requirement written by whoever knows the library, which
  held the answer: the booking panel, whose site changes, was told to start again under a new key, so no check found
  that a prop could not reach a program. And the acceptance tests that the reader never saw, by an examiner of their
  own with a harness of 130 lines: 180 of them were run on seven programs, and failed nine times, each time by a
  fault of the test. A trial has one agent write its tests before its versions, and run them on each. _Reopen if_ a
  trial's own tests are found to pass a program that breaks its requirement. (In full:
  `git show 2aa42ed:.agents/skills/guide-reader/SKILL.md`.)
- **An example of saving each state before its commands start**, by a queue that `onApplied` offers to, a fiber that
  saves, and a wrapped `runCommand` that waits, as "Running" advised until step 197. Weighed in step 196, 26 December
  2026, on a trial whose program saved in `onApplied` and caught the failure: the card was charged for a purchase that
  no store held. Reasoned: a wrap must learn which state a command came from, and answer in its place where the save
  fails. A save that is a command, whose answer starts the payment, needs neither, and `rehearse` tests it
  (`examples/recipes/payment.ts`). _Reopen if_ a program must save every state, and not the few that a command waits
  for.
- **The code of each `{@includeCode}` written out in the guide that the package ships**, asked by the same trial, since
  whoever reads a page as a file opens a second one. Reasoned: the page of the package would no longer be that of the
  repository, for a step of the build to keep, and the example is in the package, whole and with its tests. _Reopen if_
  a reader's program goes wrong for a region that they did not open.
- **A sentence on one value given to `Host` as `flags` and as `input` both**, for a program whose first state is made of
  it. Missed by the trial of 26 December 2026 of the branch `trials-2026-12-26` (`e7dbf50`): its agent guessed it, and
  it holds, under StrictMode and `<Activity>` too. No reader's program went wrong, so no sentence is owed it. _Reopen
  if_ one starts empty, and shows it.
- **The library presented alike to whoever starts an application and to whoever has one in React**, as the README did
  since 20 November 2026 ([`adoption.md`](../records/adoption.md)). Decided by the owner on 26 December 2026: it is
  presented for whole applications, with `Host` as a help for a part of a page. Seven trials by agents that knew nothing
  of it advised it for two whole applications of two, and for one part in React of five, where the same behaviour took
  from 27% to 76% more lines (`9a4001c`, which has two, `8efdc1e`, `10a9266`, `31d5f65`, `90d2036`, `e7dbf50`). _Reopen
  if_ trials or users come to advise it for most parts.
- **A message that a view writes by itself, where `update` accepts it in every state**, as `dispatch("Increment")` for
  the "+" of `counter`, so that "Messages live in the view model" would bind only the controls that come and go. Asked
  by the review of the API of 26 December 2026, and tried the same day on `counter`, in both forms. As the program is,
  nothing is missed: the reader lists the message in every state, `dispatchViolations` checks it, and a test of the view
  compares it. Then `update` came to reject it from 10 up. `dispatchViolations` found it in both forms. With the view
  model and the reader mended and the views forgotten, the compiler refused both views where the message is held, and
  neither where the view writes it: there a dead "+" is found by a test of the view alone, which a program may not have.
  The gain is a field each for some ten messages of all the examples, and the tutorial's `More`, always accepted in its
  first step, is rejected in some phases in its second. And the rule as it is can be checked by reading a view, where
  the other sends its reader to `update` (value 3: a thing is done one way). _Reopen if_ a user's report, or a reader's
  program (`guide-reader`), shows the fields of such messages in the way of writing a program.
