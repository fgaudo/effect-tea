---
title: Recording a run
---

# Recording a run

## In short

A run that dies says what it died of, and where. It does not say how it came there. `@fgaudo/effect-tea/recorder` keeps
that as data: a **session**, the messages that the program was given, in order. A developer plays it again on the
program, with no effect, cuts it down to a few messages, and makes a test of them.

| Function                         | What it is for                                                                                |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| `record(program)`                | gives the program to start in the place of yours, and `session(died)`, what its run was given |
| `sessionCodec(program, schemas)` | writes a session as JSON, and reads it                                                        |
| `replay(program, session)`       | plays a session on a program, and says what each message came to and what it died of          |
| `shrink(program, session)`       | finds a few messages of a session that die of the same defect                                 |

## An example

The form (`examples/form/main.tsx`) starts the program that `record` gives, and logs a report of the session as its run
dies:

{@includeCode ../../examples/form/main.tsx#run}

The codec is made of the schemas of the form's messages and of its state, and hides what the user typed
(`examples/form/session.ts`):

{@includeCode ../../examples/form/session.ts#codec}

A user clicked twice on Save, on a form with a bug. The developer takes the program that died, and reads, shrinks and
prints the session of the report:

```ts
const { session } = JSON.parse(readFileSync("report.json", "utf8"))
const died = Schema.decodeUnknownSync(codec)(session)
const part = Opt.getOrThrow(shrink(form, died))
console.log(JSON.stringify(Schema.encodeSync(codec)(part), null, 2))
```

What it prints is the data of a test, which fails until the form is mended (`examples/form/session.test.ts`):

{@includeCode ../../examples/form/session.test.ts#pinned}

## Rules

**Hide what users typed before a session leaves the device.** It is in the messages, in the flags and in the state, and
nothing hides it for you. Give each such text a schema that writes it hidden, as `Typed` above.

What you hide may be what the run died of. So play what you send on the device too: it still serves where it is `alike`,
and dies of the same defect as the session itself. Where neither dies, as after a defect of a command, nothing says that
it serves. Send whether it does beside it:

{@includeCode ../../examples/form/session.ts#report}

**A parent's codec takes the schemas of each child**, in `children`, by its name: the child's own messages and state,
its `children`, and the `id` for children by id, as in [`pages`](../../examples/pages/app.test.ts):

{@includeCode ../../examples/pages/app.test.ts#codec}

**A program that reads a value is played as [`standalone`](./running.md#rules) makes it**: `record(panel)` keeps
sessions of `standalone(panel)`, which `replay`, `shrink` and `sessionCodec` take. The codec takes the schema of the
value too, `input`.

**Ask for a session with what the run died of**: the cause that it ended with, or the `ProgramDefect` that an error
boundary is given. It is that very run's, whatever has started since. Under `Host`, ask in `fork`, around the run, and
in the error boundary, which alone hears of a first step that throws. Both may hear of a run that dies, of one defect
(`examples/recipes/recorded.tsx`):

{@includeCode ../../examples/recipes/recorded.tsx#panel}

What a view throws under React has no session: `latest()`, which is for a test, may give that of another run.

**A session keeps the last messages of a run**, at most 10,000 unless `record` is given another `limit`. That of a
longer run is `FromState`: it begins at a state, as does that of a program started from another `init`.

**Shrink a session on the program that died, and test it on the mended one.** The mended program may make another
history of the same messages. A message that nobody sends in it, as the second answer above, is `Impossible`, and does
nothing.

- **A test pins the outcomes too**, not only that nothing died. A later change may make the history impossible: nothing
  dies then, and the test checks nothing. Let the first run that passes write them, and read them.
- **The mended program may still die** where the session is `FromState`, and the cause came before its state. Record
  with a greater `limit`.

**Some defects are met by no replay**: those of a command, of a subscription, of an option of `start`, or of a renderer.
`replay` then dies of nothing, and `shrink` gives `None`: the `ProgramDefect` says where the run died. The command that
died, where a step of the session decided it, is in the replay's `pending`, among those with no answer: run it by hand,
with `program.runCommand(command)`. For a renderer, draw the view model of the last `state`.
