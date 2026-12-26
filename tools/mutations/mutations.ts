// One mutation for each check an invariant rests on (docs/invariants.md), each with the tests that must fail under it.
// `mutate.ts` applies them one at a time.

export type Mutation = Readonly<{
  /** The check the mutation takes out. */
  name: string
  /**
   * The items of "What you can rely on", in the guide's "Guarantees", that the check holds a part of, each by its bold
   * title without its final period. Left out for a check that holds none of them, as those of the testing tools and of
   * the bridges. `bun run comments` fails on a title the list does not have, and on an item no mutation names.
   */
  guarantees?: ReadonlyArray<string>
  /** The file it changes, from the root of the repository. */
  file: string
  /** What it replaces, which the file must hold exactly once, and with what. */
  from: string
  to: string
  /** The tests that must fail under it, by file and by name. */
  killedBy: ReadonlyArray<readonly [file: string, test: string]>
}>

export const mutations: ReadonlyArray<Mutation> = [
  {
    name: "the thunk calls update after the first defect",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "!dead() && pending.length > 0",
    to: "pending.length > 0",
    killedBy: [
      ["src/engine.test.ts", "from the first defect on, no update is called, on a subscription's message either"],
      [
        "src/engine.test.ts",
        "send returns nothing for a message whose step a defect stopped, and applies nothing once the engine has died or ended"
      ],
      [
        "src/run.test.ts",
        "a message the run does not apply after a defect starts no command and no subscription, and onApplied does not hear it"
      ]
    ]
  },
  {
    name: "what the parent tells is given to update",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "source._tag === \"Parent\" ? external : update",
    to: "update",
    killedBy: [
      [
        "src/start.test.ts",
        "tells it a message that external answers, before tell returns, and that onApplied hears of Parent, before the listeners"
      ],
      [
        "src/testing/contract.test.ts",
        "the run, drive and rehearse, told alike, end in the same state and raise the same events"
      ]
    ]
  },
  {
    name: "start's tell applies its message as a dispatch",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/run.ts",
    from: "Core.fromParent",
    to: "Core.fromDispatch",
    killedBy: [
      [
        "src/start.test.ts",
        "tells it a message that external answers, before tell returns, and that onApplied hears of Parent, before the listeners"
      ]
    ]
  },
  {
    name: "the events of a step are heard before its listeners are told",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "        tell()\n        raise(events)\n",
    to: "        raise(events)\n        tell()\n",
    killedBy: [
      [
        "src/start.test.ts",
        "hears each event in the call that raised it, in order, once its state is current and the listeners are told"
      ]
    ]
  },
  {
    name: "the events of a step that makes a new state are heard by nobody",
    guarantees: ["One message at a time, in the order they were sent", "Nothing ends in silence"],
    file: "src/engine.ts",
    from: "        tell()\n        raise(events)\n",
    to: "        tell()\n",
    killedBy: [
      [
        "src/start.test.ts",
        "hears each event in the call that raised it, in order, once its state is current and the listeners are told"
      ]
    ]
  },
  {
    name: "the events of a step that leaves the very same state are heard by nobody",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "          raise(events)\n          return arrived\n",
    to: "          return arrived\n",
    killedBy: [
      [
        "src/start.test.ts",
        "hears an event of a step that leaves the very same state, and none of a message rejected"
      ]
    ]
  },
  {
    name: "an onEvent that throws leaves the other events of the step unheard",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "    for (const event of events) attempt(\"onEvent\", () => onEvent(event))\n",
    to: "    attempt(\"onEvent\", () => {\n      for (const event of events) onEvent(event)\n    })\n",
    killedBy: [
      [
        "src/start.test.ts",
        "throwing as it hears an event, ends the run, in onEvent: the step's other events are heard, and nothing after"
      ]
    ]
  },
  {
    name: "a defect in onEvent is said to be in render",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "attempt(\"onEvent\", ",
    to: "attempt(\"render\", ",
    killedBy: [
      [
        "src/start.test.ts",
        "throwing as it hears an event, ends the run, in onEvent: the step's other events are heard, and nothing after"
      ]
    ]
  },
  {
    name: "a message of a stopped start reaches update",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/core.ts",
    from: "source._tag === \"Subscription\" && !active.starts.has(source.generation)",
    to: "false",
    killedBy: [
      [
        "src/engine.test.ts",
        "a start whose key went away before the fiber of effects started it sends nothing that reaches update"
      ],
      [
        "src/core.test.ts",
        "a message of an earlier start of a key that came back is dropped, calling nothing"
      ],
      [
        "src/run.test.ts",
        "what a subscription sends once its key went away, before it is stopped, does not reach update"
      ]
    ]
  },
  {
    name: "a message applies by its key, not by its start",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/core.ts",
    from: "source._tag === \"Subscription\" && !active.starts.has(source.generation)",
    to: "source._tag === \"Subscription\" && !HashMap.has(active.keys, source.key)",
    killedBy: [
      [
        "src/core.test.ts",
        "a message of an earlier start of a key that came back is dropped, calling nothing"
      ],
      [
        "src/engine.test.ts",
        "a start whose key went away before the fiber of effects started it sends nothing that reaches update"
      ]
    ]
  },
  {
    name: "as many keys are taken for the same keys",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/core.ts",
    from: "appeared.length === 0 && kept.size === HashMap.size(active.keys)",
    to: "kept.size === HashMap.size(active.keys)",
    killedBy: [
      ["src/core.test.ts", "a kept key keeps its start, and a gone key stops with its start"],
      [
        "src/engine.test.ts",
        "the stops of a state are awaited before any subscription or command of that state or a later one starts, and a key that comes back finds its old one released"
      ]
    ]
  },
  {
    name: "keys all active are taken for the same keys, though one went away",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/core.ts",
    from: "appeared.length === 0 && kept.size === HashMap.size(active.keys)",
    to: "appeared.length === 0",
    killedBy: [
      ["src/core.test.ts", "a key that comes back gets a new start"]
    ]
  },
  {
    name: "a key listed twice hides a key that went away",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/core.ts",
    from: "appeared.length === 0 && kept.size === HashMap.size(active.keys)",
    to: "appeared.length === 0 && listed.length === HashMap.size(active.keys)",
    killedBy: [
      ["src/core.test.ts", "a key listed twice is listed once, and hides no key that went away"]
    ]
  },
  {
    name: "a key listed twice starts twice",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/core.ts",
    from: "      if (HashMap.has(keys, key)) continue\n",
    to: "",
    killedBy: [
      ["src/core.test.ts", "a key listed twice is listed once, and hides no key that went away"]
    ]
  },
  {
    name: "a rejected message is applied as a step that keeps the state",
    guarantees: ["Outdated clicks are harmless"],
    file: "src/core.ts",
    from: "  if (result === reject) return ignored\n",
    to:
      "  if (result === reject) return { _tag: \"Applied\", next: current, changed: false, commands: [], events: [] }\n",
    killedBy: [
      ["src/core.test.ts", "a message update rejects is ignored"],
      [
        "src/engine.test.ts",
        "a rejected message leaves the very same state, onIgnored hears it at once, and no listener is told"
      ],
      [
        "src/run.test.ts",
        "hears every message update rejects, with where it came from and the state it did not apply in"
      ],
      ["src/testing/rehearse.test.ts", "a command's answer that no longer applies is ignored, and listed"]
    ]
  },
  {
    name: "the very same state is taken for a new one",
    guarantees: ["A view model is made only when it is read"],
    file: "src/core.ts",
    from: "const changed = !Object.is(result.state, current)",
    to: "const changed = true",
    killedBy: [
      [
        "src/engine.test.ts",
        "a listener is told of each new state, once it is current, never of the very same one, until it stops"
      ],
      ["src/core.test.ts", "the very same state is no new state, and its commands still run"],
      ["src/engine.test.ts", "a message that keeps the same state leaves it current, and its keys are not asked again"],
      [
        "src/run.test.ts",
        "a message that leaves the very same state is heard too, with after as before, and tells no listener"
      ]
    ]
  },
  {
    name: "the very same state is told by ===, which takes NaN for a new state",
    guarantees: ["A view model is made only when it is read"],
    file: "src/core.ts",
    from: "!Object.is(result.state, current)",
    to: "result.state !== current",
    killedBy: [["src/core.test.ts", "a state that is NaN, given back, is the very same state"]]
  },
  {
    name: "scopedIn wraps again what it wrapped",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "(defect) => own.reasons.some((reason) => Cause.isDieReason(reason) && reason.defect === defect)",
    to: "() => false",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "the run dies of one defect on a release that fails with the cause of its command"
      ],
      [
        "src/testing/contract.test.ts",
        "rehearse fails, as the run dies, of one defect on a release that fails with the cause of its command"
      ]
    ]
  },
  {
    name: "scopedIn tells what it wrapped by the register",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "(defect) => own.reasons.some((reason) => Cause.isDieReason(reason) && reason.defect === defect)",
    to: "(defect) => deaths.has(defect)",
    killedBy: [
      ["src/run.test.ts", "a release that dies with a defect already recorded elsewhere is a second defect"]
    ]
  },
  {
    name: "what a fiber with a scope of its own ends with tells defects apart by value",
    guarantees: ["Nothing ends in silence"],
    file: "src/core.ts",
    from: "(Cause.isDieReason(one) && Cause.isDieReason(other) && one.defect === other.defect)",
    to: "(Cause.isDieReason(one) && Cause.isDieReason(other)"
      + " && JSON.stringify(one.defect) === JSON.stringify(other.defect))",
    killedBy: [
      ["src/core.test.ts", "two defects equal by Equal stay two, told apart by identity"]
    ]
  },
  {
    name: "what a fiber with a scope of its own ends with tells interruptions apart by their fiber alone",
    guarantees: ["Nothing ends in silence"],
    file: "src/core.ts",
    from: "&& markOf(one) === markOf(other))",
    to: ")",
    killedBy: [
      [
        "src/core.test.ts",
        "an interruption of the release is left out when the effect has one by the same fiber, with its mark"
      ]
    ]
  },
  {
    name: "a defect is recorded after the release of its scope",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "self.pipe(diesIn(where, details), deaths.recorded, Scope.provide(scope))",
    to: "self.pipe(diesIn(where, details), Scope.provide(scope))",
    killedBy: [
      [
        "src/run.test.ts",
        "a command that dies before another, which its release lets die, is the first defect of the cause"
      ],
      ["src/run.test.ts", "a subscription that dies before another, which its release lets die, is the first defect"],
      [
        "src/run.test.ts",
        "a subscription dying in a scope of its channel, before one its release lets die, is the first defect"
      ],
      [
        "src/run.test.ts",
        "a subscription dying in a scope of its channel lets no message apply as the channel releases"
      ]
    ]
  },
  {
    name: "a fiber of the run acquires into the scope of the run",
    guarantees: ["Nothing outlives what acquired it"],
    file: "src/shell.ts",
    from: "self.pipe(diesIn(where, details), deaths.recorded, Scope.provide(scope))",
    to: "self.pipe(diesIn(where, details), deaths.recorded)",
    killedBy: [
      ["src/engine.test.ts", "a command's scope closes once it has ended, and before its answer is applied"],
      [
        "src/run.test.ts",
        "what a subscription acquires is released when its key goes away, apart from the next message"
      ],
      ["src/engine.test.ts", "a fiber that a command forks in its scope is interrupted when the command ends"],
      ["src/engine.test.ts", "what a subscription acquires (Channel.fromEffect) is released when its key goes away"],
      [
        "src/run.test.ts",
        "what a command acquires is its own: no scope to provide, released after it stops"
      ],
      ["src/testing/drive.test.ts", "a program whose commands acquire needs no scope: each command has its own"]
    ]
  },
  {
    name: "a subscription's channel releases its scopes before its defect is recorded",
    guarantees: ["Nothing outlives what acquired it"],
    file: "src/shell.ts",
    from: "Channel.toPull(subscription).pipe(\n"
      + "    // No yield of its own after each message, which made a pull of messages taken one by one three times slower: the\n"
      + "    // budget of operations of the runtime still yields the fiber (`Scheduler.MaxOpsBeforeYield`), and no invariant\n"
      + "    // rests on either.\n"
      + "    Effect.flatMap((pull) => Effect.forever(Effect.flatMap(pull, send), { disableYield: true })),\n"
      + "    Pull.catchDone(Effect.succeed)\n"
      + "  )",
    to: "Channel.runForEach(subscription, send)",
    killedBy: [
      [
        "src/run.test.ts",
        "a subscription dying in a scope of its channel, before one its release lets die, is the first defect"
      ],
      [
        "src/run.test.ts",
        "a subscription dying in a scope of its channel lets no message apply as the channel releases"
      ]
    ]
  },
  {
    name: "a fiber the run forks takes an interruption without the run's mark for the run's",
    guarantees: ["Nothing ends in silence"],
    file: "src/core.ts",
    from: "Cause.isInterruptReason(reason) && mark !== undefined && mark.fiber === fiber",
    to: "Cause.isInterruptReason(reason)",
    killedBy: [
      ["src/core.test.ts", "a self-interruption is a defect, holding the interruption"],
      ["src/run.test.ts", "of a command, as its scope releases what it holds, is a defect in the command"],
      ["src/run.test.ts", "of a subscription, as its scope releases what it holds, is a defect in the subscription"],
      [
        "src/testing/contract.test.ts",
        "the run, on a command that another fiber of the program interrupts while it runs, ends with one, its own"
      ]
    ]
  },
  {
    name: "a self-interruption is no defect",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "const own = Core.otherwiseDefect(cause, fiber)",
    to: "const own = cause as Cause.Cause<never>",
    killedBy: [
      [
        "src/run.test.ts",
        "a command that joins an interrupted fiber that interrupts itself is a defect, where it happened"
      ],
      ["src/run.test.ts", "a subscription that interrupts itself is a defect, where it happened"],
      [
        "src/run.test.ts",
        "a command that fails without a defect, which its type rules out, is a defect in the command"
      ],
      ["src/run.test.ts", "after the command died, is a second defect of the command, after the first"],
      ["src/testing/contract.test.ts", "rehearse, on a command that interrupts itself, ends with one, its own"],
      ["src/testing/contract.test.ts", "the run, on a command that interrupts itself, ends with one, its own"],
      [
        "src/testing/rehearse.test.ts",
        "rehearse fails on a release that interrupts itself after its command died, with two defects"
      ],
      ["src/run.test.ts", "a command that interrupts itself is a defect in the command"]
    ]
  },
  {
    name: "the run's stop of a fiber is taken for the program's",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "const own = Core.otherwiseDefect(cause, fiber)",
    to: "const own = Core.otherwiseDefect(cause, {})",
    killedBy: [
      ["src/run.test.ts", "a run interrupted by whoever runs it is no defect"],
      ["src/run.test.ts", "a subscription stopped inside an uninterruptible region is no defect"]
    ]
  },
  {
    name: "a defect is recorded once for each fiber it ends",
    guarantees: ["Nothing ends in silence"],
    file: "src/core.ts",
    from: "keeps(reason.defect) && !hasDied(deaths, reason.defect)",
    to: "keeps(reason.defect)",
    // The rest of the suite: `rehearse.test.ts` hangs under it.
    killedBy: [
      ["src/core.test.ts", "keeps each defect once, by its identity, in the order the fibers died"],
      ["src/core.test.ts", "is the same register when nothing new died, so that the shell signals only a new death"],
      ["src/run.test.ts", "every defect of the cause is kept, each with where it happened"],
      ["src/run.test.ts", "a Logger that throws on what a command logs is a defect in the command"],
      [
        "src/testing/contract.test.ts",
        "in the run, a defect of what a stopped subscription releases is all the cause holds"
      ]
    ]
  },
  {
    name: "a command or a subscription logs into the span of whoever runs it",
    guarantees: ["Logs do not pile up in a span"],
    file: "src/shell.ts",
    from: "if (span === undefined || span._tag === \"ExternalSpan\") return context",
    to: "return context",
    killedBy: [
      [
        "src/run.test.ts",
        "what runs in a run logs nothing into the span of whoever runs it, which stays the parent of their spans"
      ],
      [
        "src/testing/contract.test.ts",
        "the run keeps none of it in that span, which is the parent of the spans they open"
      ],
      [
        "src/testing/contract.test.ts",
        "rehearse keeps none of it in that span, which is the parent of the spans they open, as in the run"
      ]
    ]
  },
  {
    name: "the run ends with what it ended with, not with its defects first",
    guarantees: ["Nothing ends in silence"],
    file: "src/core.ts",
    from: "deaths.length === 0 ? exit :",
    to: "true ? exit :",
    killedBy: [
      ["src/core.test.ts", "a run that died ends with its defects first, then the rest of what it ended with"],
      [
        "src/run.test.ts",
        "an interrupted run whose command dies as it releases has the defect first, then the interruption"
      ],
      [
        "src/testing/contract.test.ts",
        "rehearse fails, as the run dies, in a command, on a command that dies"
      ],
      [
        "src/testing/contract.test.ts",
        "drive fails, as rehearse does, with the defect first, then with what the scenario ended with"
      ],
      [
        "src/testing/drive.test.ts",
        "a defect of what the program releases as it stops comes first, before what the scenario failed with"
      ]
    ]
  },
  {
    name: "a defect the run died of is in its cause again, among the rest of what it ended with",
    guarantees: ["Nothing ends in silence"],
    file: "src/core.ts",
    from: "!(Cause.isDieReason(reason) && hasDied(deaths, reason.defect))",
    to: "true",
    killedBy: [
      ["src/core.test.ts", "a run that died ends with its defects first, then the rest of what it ended with"],
      ["src/core.test.ts", "a defect is left out of the rest by its identity, never by Equal"],
      ["src/testing/rehearse.test.ts", "a defect the scenario catches fails it all the same, first, and once"]
    ]
  },
  {
    name: "a description follows a wrapping that comes back to a value on its way",
    file: "src/log.ts",
    from: "on.includes(wrapped) ? \"…\" :",
    to: "false ? \"…\" :",
    killedBy: [
      ["src/log.test.ts", "one whose wrapping comes back to a value on its way, by the tags on its way until then"]
    ]
  },
  {
    name: "the run's stop of another fiber is taken for the fiber's own",
    guarantees: ["Nothing ends in silence"],
    file: "src/core.ts",
    from: " && mark.fiber === fiber",
    to: "",
    killedBy: [
      ["src/core.test.ts", "the run's stop of another fiber is a defect"],
      ["src/run.test.ts", "a command that joins a subscription the run stopped is a defect in the command"],
      [
        "src/run.test.ts",
        "a command that a subscription interrupts with the annotations of its own stop is a defect in the command"
      ]
    ]
  },
  {
    name: "the run stops its fibers with no mark of its own",
    guarantees: ["Nothing outlives what acquired it"],
    file: "src/shell.ts",
    from: "Fiber.interruptAs(fiber, id, Context.make(Core.Stopped, { fiber }))",
    to: "Fiber.interruptAs(fiber, id)",
    killedBy: [
      ["src/run.test.ts", "a run interrupted by whoever runs it is no defect"],
      ["src/engine.test.ts", "the next message does not wait for a release, which the effects of the next state do"]
    ]
  },
  {
    name: "a child's view model, its keys and its output are made anew for a state they were made for",
    guarantees: ["A view model is made only when it is read", "Subscriptions follow their keys"],
    file: "src/compose.ts",
    from: "    if (found !== undefined && Equal.equals(found.input, input)) {\n",
    to: "    if (false) {\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "a child's makeViewModel is called once for each state of the child, however many times its view model is read"
      ]
    ]
  },
  {
    name: "a child's output is computed at each read",
    file: "src/compose.ts",
    from: "const outputOf = keptByEntry((place, entry, input) =>",
    to: "const outputOf = ((place: Place, entry: Entry, input: unknown) =>",
    killedBy: [
      [
        "src/compose.test.ts",
        "a message of one child asks again for no output of the rows of its sibling, which is the very same"
      ],
      [
        "src/compose.test.ts",
        "an output that each level of a tree reads twice is not asked of the leaf twice as often at each level"
      ]
    ]
  },
  {
    name: "a child's key is wrapped anew at each state of the child",
    file: "src/compose.ts",
    from: "    if (Predicate.isObject(key)) wrapped.set(key, new WeakRef(made))\n",
    to: "",
    killedBy: [
      [
        "src/compose.test.ts",
        "a message of one row makes anew the key of that row alone, in a list that is the child of a page"
      ],
      [
        "src/compose.test.ts",
        "are the very same for the rows that a message leaves as they were, where listening makes each id anew"
      ]
    ]
  },
  {
    name: "a key wrapped for one child is taken for a child of another name",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/compose.ts",
    from: "found._tag === place.name && found.instance",
    to: "found.instance",
    killedBy: [
      [
        "src/compose.test.ts",
        "are each under the name of its own list, in two states where another of two children is there"
      ]
    ]
  },
  {
    name: "a key wrapped for one instance is taken for another",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/compose.ts",
    from: "found._tag === place.name && found.instance === instance &&",
    to: "found._tag === place.name &&",
    killedBy: [
      [
        "src/compose.test.ts",
        "are each under the instance of its own list, as a page is closed and opened again"
      ]
    ]
  },
  {
    name: "a key wrapped for one id is taken for another",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/compose.ts",
    from: "found.instance === instance &&\n      Equal.equals(found.id, place.id)\n",
    to: "found.instance === instance\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "are each under the id of its own list, in two runs of one program that open another page first"
      ]
    ]
  },
  {
    name: "a parent holds the keys that it wrapped strongly",
    file: "src/compose.ts",
    from: "wrapped.set(key, new WeakRef(made))",
    to: "wrapped.set(key, { deref: () => made } as never)",
    killedBy: [
      [
        "src/compose.test.ts",
        "keep no id of a page that has gone, though the program, and so the keys of a first state, go on"
      ]
    ]
  },
  {
    name: "a tag that the children inherit is routed to a child",
    file: "src/compose.ts",
    from: "typeof tag === \"string\" && Object.hasOwn(programs, tag)",
    to: "typeof tag === \"string\" && tag in programs",
    killedBy: [
      [
        "src/compose.test.ts",
        "an own message or command whose tag a plain object inherits is the parent's own, not a child's"
      ]
    ]
  },
  {
    name: "a child that the children inherit is kept and gets a view model",
    file: "src/compose.ts",
    from: "  Object.fromEntries(Object.entries(record).map(([name, value]) => [name, f(value, name)]))",
    to:
      "  Object.fromEntries([...(function*() { for (const name in record) yield [name, f(record[name] as A, name)] })()])",
    killedBy: [
      [
        "src/compose.test.ts",
        "a child that the children object inherits is no child: it is not kept, and has no view model and no subscriptions"
      ]
    ]
  },
  {
    name: "a child that the children inherit is reconciled and has its subscriptions lifted",
    file: "src/compose.ts",
    from: "  Object.fromEntries(Object.entries(record).map(([name, value]) => [name, f(value, name)]))",
    to: "  Object.fromEntries([...(function*() { for (const name in record) yield name })()]"
      + ".map((name) => [name, f(record[name] as A, name)]))",
    killedBy: [
      [
        "src/compose.test.ts",
        "a child that the children object inherits is no child: it is not kept, and has no view model and no subscriptions"
      ]
    ]
  },
  {
    name: "an id listed twice is no defect",
    guarantees: ["Nothing ends in silence"],
    file: "src/compose.ts",
    from: "if (HashMap.has(kept, id)) throw defectAt(",
    to: "if (false) throw defectAt(",
    killedBy: [
      ["src/compose.test.ts", "an id listed twice is a CompositionDefect, in update and in init"]
    ]
  },
  {
    name: "a child's event that nothing handles dies of a TypeError",
    guarantees: ["Nothing ends in silence"],
    file: "src/compose.ts",
    from: "    if (handle === undefined) {\n",
    to: "    if (false) {\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "a CompositionDefect names the child, its id for a child by id, and the tags of what it happened on"
      ]
    ]
  },
  {
    name: "a message for a child that is not there is applied as a step that keeps the state",
    guarantees: ["Outdated clicks are harmless", "A parent's children are those its own state lists"],
    file: "src/compose.ts",
    from: "      if (Opt.isNone(entry)) return reject\n",
    to: "      if (Opt.isNone(entry)) return { state }\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "a message for a child that is not there is rejected, from its view or as the answer of a command"
      ],
      ["src/compose.test.ts", "the late message of a removed child is rejected"]
    ]
  },
  {
    name: "a child's rejection is applied by its parent as a step that keeps the state",
    guarantees: ["Outdated clicks are harmless"],
    file: "src/compose.ts",
    from: "      if (result === reject) return reject\n      childStep(",
    to: "      if (result === reject) return { state }\n      childStep(",
    killedBy: [
      ["src/compose.test.ts", "a message its child rejects is rejected by the parent"]
    ]
  },
  {
    name: "the last message of a child's subscription names no instance",
    guarantees: ["An answer reaches the instance that asked for it, or is rejected"],
    file: "src/compose.ts",
    from: "Channel.mapDone(wrap)",
    to: "Channel.mapDone(wrapMessage(place, undefined as never))",
    killedBy: [
      [
        "src/compose.test.ts",
        "the message that a child's subscription ends with carries its name, its id and its instance, as the others do"
      ]
    ]
  },
  {
    name: "an answer for another instance at the place reaches the instance there",
    guarantees: ["An answer reaches the instance that asked for it, or is rejected"],
    file: "src/compose.ts",
    from: "      if (instance !== undefined && instance !== entry.value.instance) return reject\n",
    to: "",
    killedBy: [
      [
        "src/compose.test.ts",
        "an answer for a child alone closed and opened again is rejected, and one for the instance there applies"
      ],
      ["src/compose.test.ts", "an answer for a child alone started again in one step by a new key is rejected"],
      ["src/compose.test.ts", "an answer for a child by id removed and listed again at its id is rejected"],
      [
        "src/compose.test.ts",
        "a message of a view that names its instance is rejected once the child has started again"
      ],
      ["src/compose.test.ts", "in a run, a message of a view drawn for an instance that is gone is ignored"],
      [
        "src/compose.test.ts",
        "closed, then opened again: the answer of the form before is rejected, and the run goes on"
      ],
      ["src/compose.test.ts", "started again in one step, by its key: the answer of the form before is rejected"]
    ]
  },
  {
    name: "every start has the same number",
    guarantees: ["An answer reaches the instance that asked for it, or is rejected"],
    file: "src/compose.ts",
    from: "    const instance = ++gathered.starts\n",
    to: "    const instance = gathered.starts\n",
    killedBy: [
      ["src/compose.test.ts", "a child's commands carry the number of its start, and so do their answers"],
      [
        "src/compose.test.ts",
        "closed, then opened again: the answer of the form before is rejected, and the run goes on"
      ]
    ]
  },
  {
    name: "a tell to a child that is not there is answered from no state",
    guarantees: ["Nothing ends in silence"],
    file: "src/compose.ts",
    from: "      if (Opt.isNone(entry)) {\n",
    to: "      if (false) {\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "telling a child that is not there once the step is reconciled is a CompositionDefect naming it and the message"
      ],
      ["src/compose.test.ts", "telling a child that is not there is a defect"]
    ]
  },
  {
    name: "a handler of onEvent reads the outputs of before the child's step",
    file: "src/compose.ts",
    from: "    if (!Object.is(result.state, entry.state)) {\n"
      + "      putAt(gathered, place, { instance: entry.instance, key: entry.key, state: result.state })\n"
      + "    }\n"
      + "    for (const command of result.commands ?? []) gathered.commands.push(wrapCommand(place, entry.instance)(command))\n"
      + "    for (const event of result.events ?? []) {\n"
      + "      const handled = onEventAt(place, event, gathered)(gathered.under.own)\n",
    to: "    const read = gathered.children\n"
      + "    if (!Object.is(result.state, entry.state)) {\n"
      + "      putAt(gathered, place, { instance: entry.instance, key: entry.key, state: result.state })\n"
      + "    }\n"
      + "    for (const command of result.commands ?? []) gathered.commands.push(wrapCommand(place, entry.instance)(command))\n"
      + "    for (const event of result.events ?? []) {\n"
      + "      const handled = onEventAt(place, event, { ...gathered, children: read })(gathered.under.own)\n",
    killedBy: [["src/compose.test.ts", "a handler of onEvent reads the outputs as the child's step left them"]]
  },
  {
    name: "a handler of onEvent reads the outputs of before the earlier handlers of the child's step",
    file: "src/compose.ts",
    from: "    for (const event of result.events ?? []) {\n"
      + "      const handled = onEventAt(place, event, gathered)(gathered.under.own)\n",
    to: "    const read = gathered.children\n"
      + "    for (const event of result.events ?? []) {\n"
      + "      const handled = onEventAt(place, event, { ...gathered, children: read })(gathered.under.own)\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "a handler of onEvent reads the outputs as the earlier handlers of the step, with what they told, left them"
      ]
    ]
  },
  {
    name: "a child that an earlier item of the same step started again is told",
    file: "src/compose.ts",
    from: "      if (Opt.isNone(entry) || entry.value.instance !== instance) continue\n",
    to: "      if (Opt.isNone(entry)) continue\n",
    killedBy: [
      ["src/compose.test.ts", "a child that an earlier answer of the same step started again is told nothing"]
    ]
  },
  {
    name: "a child that an earlier item of the same step dropped is told, from no state",
    file: "src/compose.ts",
    from: "      if (Opt.isNone(entry) || entry.value.instance !== instance) continue\n",
    to: "      if (entry.value.instance !== instance) continue\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "a child that an earlier answer of the same step dropped is told nothing, and it is no defect"
      ]
    ]
  },
  {
    name: "what a step tells is given in the reverse order",
    file: "src/compose.ts",
    from: "    for (const [place, instance, message] of bound) {\n",
    to: "    for (const [place, instance, message] of [...bound].reverse()) {\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "children are told in order, each to its end: the events of one are handled before the next is told"
      ]
    ]
  },
  {
    name: "a step of the parent's own is not reconciled",
    guarantees: ["A parent's children are those its own state lists"],
    file: "src/compose.ts",
    from: "      reconcile(gathered, Opt.some(before))\n",
    to: "",
    killedBy: [
      ["src/compose.test.ts", "a child that the step lists anew is started before it is told"],
      [
        "src/compose.test.ts",
        "a child that a step lists anew is started, with its first commands lifted with its number"
      ]
    ]
  },
  {
    name: "init starts no child",
    guarantees: ["A parent's children are those its own state lists"],
    file: "src/compose.ts",
    from:
      "    const gathered = opening(step.state, [...(step.commands ?? [])], input)\n    reconcile(gathered, Opt.none())\n",
    to: "    const gathered = opening(step.state, [...(step.commands ?? [])], input)\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "init starts each child its first state lists, with its first commands, by the order of the names as JavaScript gives the keys, then of the ids as listed"
      ]
    ]
  },
  {
    name: "a step settles no child that reads another value",
    guarantees: ["A parent's children are those its own state lists", "A child reads its parent's state as it is"],
    file: "src/compose.ts",
    from: "      settleBelow(gathered, Opt.some(before), starts)\n",
    to: "",
    killedBy: [[
      "src/compose.test.ts",
      "another value starts and drops the children of a parent that takes no step, two levels down"
    ], ["src/composition.test.ts", "a parent of parents does what its model does, over random histories"]]
  },
  {
    name: "another value settles no child of a child",
    guarantees: ["A parent's children are those its own state lists", "A child reads its parent's state as it is"],
    file: "src/compose.ts",
    from: "    settleBelow(gathered, before, starts)\n"
      + "    return close(gathered, state)\n",
    to: "    return close(gathered, state)\n",
    killedBy: [[
      "src/compose.test.ts",
      "another value starts and drops the children of a parent that takes no step, two levels down"
    ]]
  },
  {
    name: "another value is reconciled as the value of before",
    guarantees: ["A parent's children are those its own state lists"],
    file: "src/compose.ts",
    from: "    const before = Opt.isSome(was) ? Opt.some(underOf(under.own, was.value)) : Opt.none()\n",
    to: "    const before = Opt.some(underOf(under.own, now))\n",
    killedBy: [[
      "src/compose.test.ts",
      "another value starts and drops the children of a parent that takes no step, two levels down"
    ], ["src/composition.test.ts", "a parent of parents does what its model does, over random histories"]]
  },
  {
    name: "an equal value settles the children that read it",
    file: "src/compose.ts",
    from: "      if (Opt.isSome(was) && Equal.equals(was.value, now)) continue\n",
    to: "",
    killedBy: [[
      "src/compose.test.ts",
      "an equal value, made anew, settles nothing, and leaves the very same children and view model"
    ]]
  },
  {
    name: "a value made anew is another",
    file: "src/compose.ts",
    from: "Opt.isSome(was) && Equal.equals(was.value, now)",
    to: "Opt.isSome(was) && was.value === now",
    killedBy: [[
      "src/compose.test.ts",
      "an equal value, made anew, settles nothing, and leaves the very same children and view model"
    ]]
  },
  {
    name: "an input is asked of a state where no child of its declaration is there",
    file: "src/compose.ts",
    from: "      if (!wasThere(gathered.children[name] as Slot, starts)) continue\n",
    to: "",
    killedBy: [[
      "src/compose.test.ts",
      "the input of a declaration, and its key, are asked only of a state where a child of it is there, alone or by id"
    ]]
  },
  {
    name: "an input is asked of the state before the step that starts the only child of its declaration",
    file: "src/compose.ts",
    from: "instance <= starts)\n"
      + "      : Opt.isSome(slot) && slot.value.instance <= starts",
    to: "instance > 0)\n"
      + "      : Opt.isSome(slot)",
    killedBy: [[
      "src/compose.test.ts",
      "the input of a declaration, and its key, are asked only of a state where a child of it is there, alone or by id"
    ]]
  },
  {
    name: "a parent that reads, started from another init, is not settled",
    guarantees: ["A parent's children are those its own state lists"],
    file: "src/compose.ts",
    from: "  if (settle === undefined) return first\n",
    to: "  if (first.state !== undefined) return first\n",
    killedBy: [[
      "src/compose.test.ts",
      "a parent that a declaration starts from a state kept under another value is settled as it starts"
    ], ["src/standalone.test.ts", "a parent started from a state kept under another value is settled as it starts"]]
  },
  {
    name: "a program started from another init keeps the commands of the children settled to itself",
    file: "src/compose.ts",
    from: "  return { state, commands: [...(first.commands ?? []), ...commands] }\n",
    to: "  return { state, commands: first.commands ?? [] }\n",
    killedBy: [[
      "src/compose.test.ts",
      "a parent that a declaration starts from a state kept under another value is settled as it starts"
    ]]
  },
  {
    name: "the init of a program is given the value that the program reads",
    file: "src/compose.ts",
    from: "  const first = startOf(program.init, flags) as Step<unknown, unknown>\n",
    to: "  const first = (typeof program.init === \"function\"\n"
      + "    ? (program.init as unknown as Begins)(flags, input)\n"
      + "    : program.init) as Step<unknown, unknown>\n",
    killedBy: [[
      "src/compose.test.ts",
      "a function that starts a program is given its flags alone, whatever the program reads"
    ]]
  },
  {
    name: "stateOf leaves a child in a state kept under another value",
    file: "src/compose.ts",
    from: "    settleBelow(gathered, Opt.none(), gathered.starts)\n",
    to: "",
    killedBy: [["src/compose.test.ts", "stateOf settles a parent given in a state kept under another value"]]
  },
  {
    name: "what is made of a child is kept under another value",
    guarantees: ["A child reads its parent's state as it is"],
    file: "src/compose.ts",
    from: "found !== undefined && Equal.equals(found.input, input)",
    to: "found !== undefined",
    killedBy: [["src/composition.test.ts", "a parent of children does what its model does, over random histories"]]
  },
  {
    name: "what is made of a child under another value is another object, though equal",
    file: "src/compose.ts",
    from: "found !== undefined && Equal.equals(found.made, again) ? found.made : again",
    to: "again",
    killedBy: [[
      "src/compose.test.ts",
      "a child's view model is the very same object under another value that leaves it equal"
    ]]
  },
  {
    name: "an input is asked for once for each child",
    file: "src/compose.ts",
    from: "    if (!given.has(name)) given.set(name, childOf(name).input?.(own, input))\n",
    to: "    given.set(name, childOf(name).input?.(own, input))\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "a value made anew at each call is asked for and compared once for all the children, once each was drawn"
      ],
      [
        "src/compose.test.ts",
        "an input is asked once for each own state, for all the children that a step starts, settles and tells"
      ]
    ]
  },
  {
    name: "what an input gave of an own state is given to the children of the next",
    guarantees: ["A child reads its parent's state as it is"],
    file: "src/compose.ts",
    from: "    if (changed) gathered.under = underOf(step.state, before.input)\n",
    to: "    if (changed) gathered.under = { ...before, own: step.state }\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "an input is asked once for each own state, for all the children that a step starts, settles and tells"
      ],
      ["src/composition.test.ts", "a parent of children does what its model does, over random histories"]
    ]
  },
  {
    name: "a parent that a step starts beside another is settled as if it had been under the value before",
    guarantees: ["A parent's children are those its own state lists"],
    file: "src/compose.ts",
    from: "        if (entry.instance > starts) continue\n",
    to: "",
    killedBy: [
      [
        "src/compose.test.ts",
        "a parent that a step starts beside another of its declaration is asked for its children only under the value that it starts under"
      ],
      [
        "src/compose.test.ts",
        "nor, where a step gives another value and lists one more parent that reads it, of the value before"
      ],
      ["src/composition.test.ts", "and at four levels"]
    ]
  },
  {
    name: "the value that a child read last is not kept",
    file: "src/compose.ts",
    from: "      if (!Object.is(found.input, input)) kept.set(entry, { made: found.made, input })\n",
    to: "",
    killedBy: [[
      "src/compose.test.ts",
      "a value made anew at each call is asked for and compared once for all the children, once each was drawn"
    ]]
  },
  {
    name: "a value equal to the last makes a new state of a program that stands alone",
    file: "src/standalone.ts",
    from: "      if (Equal.equals(input, whole.input)) return { state: whole }\n",
    to: "",
    killedBy: [[
      "src/standalone.test.ts",
      "start gives it the first value, and tells it another, a step that the options hear, an equal one too"
    ]]
  },
  {
    name: "a step that keeps the state of a program that stands alone makes a new one",
    file: "src/standalone.ts",
    from: "Object.is(step.state, whole.state) ? whole : { input: whole.input, state: step.state }",
    to: "{ input: whole.input, state: step.state }",
    killedBy: [[
      "src/standalone.test.ts",
      "a test folds it, and finds what its view model wrongly shows, with the value in its state"
    ]]
  },
  {
    name: "an input is asked of the value before the one that starts the only child of its declaration",
    file: "src/compose.ts",
    from: "    settleBelow(gathered, before, starts)\n"
      + "    return close",
    to: "    settleBelow(gathered, before, gathered.starts)\n"
      + "    return close",
    killedBy: [[
      "src/compose.test.ts",
      "nor, where a value starts that child with no step of its parent's, of the value before"
    ]]
  },
  {
    name: "another value reconciles the children that it lists as the one before did",
    file: "src/compose.ts",
    from: "Opt.isSome(was) ? Opt.some(underOf(under.own, was.value)) : Opt.none()",
    to: "Opt.none()",
    killedBy: [["src/compose.test.ts", "another value that lists the very same ids reconciles none of them"]]
  },
  {
    name: "a program that stands alone settles as under no value before",
    file: "src/standalone.ts",
    from: "settle(Opt.some(whole.input), input)",
    to: "settle(Opt.none(), input)",
    killedBy: [["src/compose.test.ts", "another value that lists the very same ids reconciles none of them"]]
  },
  {
    name: "a step tells a child before it settles it",
    guarantees: ["A child reads its parent's state as it is"],
    file: "src/compose.ts",
    from: "      settleBelow(gathered, Opt.some(before), starts)\n"
      + "    }\n"
      + "    const tells = step.tell ?? none\n"
      + "    const bound = tells.map((tell) => {\n"
      + "      const place = placeOf(tell)\n"
      + "      const message = field(tell, \"message\")\n"
      + "      // Unreachable through the types: a step tells only the children that the parent declares.\n"
      + "      if (!isChildName(place.name)) throw new Error(`make: a step tells \"${String(place.name)}\", which is no child`)\n"
      + "      const entry = entryAt(gathered.children, place)\n"
      + "      if (Opt.isNone(entry)) {\n"
      + "        const on = describeByTag(message)\n"
      + "        throw defectAt(place, `The external message ${String(on)} to \"${place.name}\", which is not in this state`, on)\n"
      + "      }\n"
      + "      return [place, entry.value.instance, message] as const\n"
      + "    })\n"
      + "    for (const [place, instance, message] of bound) {\n"
      + "      const entry = entryAt(gathered.children, place)\n"
      + "      if (Opt.isNone(entry) || entry.value.instance !== instance) continue\n"
      + "      tellAt(gathered, place, entry.value, message)\n"
      + "    }\n",
    to: "    }\n"
      + "    const tells = step.tell ?? none\n"
      + "    const bound = tells.map((tell) => {\n"
      + "      const place = placeOf(tell)\n"
      + "      const message = field(tell, \"message\")\n"
      + "      // Unreachable through the types: a step tells only the children that the parent declares.\n"
      + "      if (!isChildName(place.name)) throw new Error(`make: a step tells \"${String(place.name)}\", which is no child`)\n"
      + "      const entry = entryAt(gathered.children, place)\n"
      + "      if (Opt.isNone(entry)) {\n"
      + "        const on = describeByTag(message)\n"
      + "        throw defectAt(place, `The external message ${String(on)} to \"${place.name}\", which is not in this state`, on)\n"
      + "      }\n"
      + "      return [place, entry.value.instance, message] as const\n"
      + "    })\n"
      + "    for (const [place, instance, message] of bound) {\n"
      + "      const entry = entryAt(gathered.children, place)\n"
      + "      if (Opt.isNone(entry) || entry.value.instance !== instance) continue\n"
      + "      tellAt(gathered, place, entry.value, message)\n"
      + "    }\n"
      + "    if (changed) settleBelow(gathered, Opt.some(before), gathered.starts)\n",
    killedBy: [[
      "src/compose.test.ts",
      "a step that gives another value settles the child before it tells it something"
    ]]
  },
  {
    name: "another value settles nothing of a program that stands alone",
    guarantees: ["A child reads its parent's state as it is"],
    file: "src/standalone.ts",
    from: "const step: AnyStep = settle === undefined\n",
    to: "const step: AnyStep = settle !== null\n",
    killedBy: [[
      "src/standalone.test.ts",
      "start gives it the first value, and tells it another, a step that the options hear, an equal one too"
    ]]
  },
  {
    name: "a program that stands alone loses the commands of the children that another value starts",
    file: "src/standalone.ts",
    from: "return { ...step, state: { input, state: step.state } }",
    to: "return { state: { input, state: step.state } }",
    killedBy: [[
      "src/standalone.test.ts",
      "start gives it the first value, and tells it another, a step that the options hear, an equal one too"
    ]]
  },
  {
    name: "a program that stands alone keeps its first step for the whole run",
    file: "src/standalone.ts",
    from: "const init = startsOf(program)\n",
    to: "const init = (given: Readonly<{ input: unknown; flags?: unknown }>) => startsOf(program)(given)\n",
    killedBy: [["src/run.test.ts", "so is one of a program that reads, standing alone"]]
  },
  {
    name: "stateOf forgets the key that a child started under",
    file: "src/compose.ts",
    from: "putAt(gathered, place, { ...entry, state: childState })",
    to: "putAt(gathered, place, { ...entry, key: undefined, state: childState })",
    killedBy: [
      [
        "src/compose.test.ts",
        "a child put in the state given is the one of its id, or of its key, which a step that gives it again keeps"
      ]
    ]
  },
  {
    name: "a child alone that the state no longer lists is kept",
    guarantees: [
      "A parent's children are those its own state lists",
      "An answer reaches the instance that asked for it, or is rejected"
    ],
    file: "src/compose.ts",
    from: "          if (Opt.isSome(current)) gathered.children = { ...gathered.children, [name]: Opt.none() }\n",
    to: "",
    killedBy: [
      [
        "src/compose.test.ts",
        "an answer for a child alone closed and opened again is rejected, and one for the instance there applies"
      ]
    ]
  },
  {
    name: "a child by id that the state no longer lists is kept",
    guarantees: ["A parent's children are those its own state lists"],
    file: "src/compose.ts",
    from: "      if (!same || HashMap.size(next) !== HashMap.size(current)) {\n",
    to: "      if (!same) {\n",
    killedBy: [
      ["src/compose.test.ts", "a child that the state no longer lists is dropped, and a message for it is rejected"]
    ]
  },
  {
    name: "a child alone is started again for other flags",
    guarantees: ["A parent's children are those its own state lists"],
    file: "src/compose.ts",
    from: "        const key = child.key?.(own, input)\n",
    to: "        const key = wanted.value\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "other flags leave a child alone as it is, and another key starts it again, from the flags of that step"
      ]
    ]
  },
  {
    name: "a child alone is started again for a key equal by Equal",
    guarantees: ["A parent's children are those its own state lists"],
    file: "src/compose.ts",
    from: "!Equal.equals(current.value.key, key)",
    to: "current.value.key !== key",
    killedBy: [
      [
        "src/compose.test.ts",
        "another key starts a child alone again, and a key equal by Equal, a struct made anew, keeps it"
      ]
    ]
  },
  {
    name: "children by id are reconciled when their ids are the very same object",
    file: "src/compose.ts",
    from: "        Opt.isSome(before) &&\n        sameListing(",
    to: "        false && Opt.isSome(before) &&\n        sameListing(",
    killedBy: [
      [
        "src/compose.test.ts",
        "children by id whose ids give the very same object, or an array of the same ids made anew, are left as they are, and others are reconciled"
      ]
    ]
  },
  {
    name: "children by id are reconciled when their ids are an array of the same ids made anew",
    file: "src/compose.ts",
    from: "  if (!Array.isArray(now) || !Array.isArray(was) || now.length !== was.length) return false\n",
    to: "  if (now !== was) return false\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "children by id whose ids give the very same object, or an array of the same ids made anew, are left as they are, and others are reconciled"
      ]
    ]
  },
  {
    name: "children by id are reconciled when their ids are the very same set",
    file: "src/compose.ts",
    from: "  if (Object.is(now, was)) return true\n",
    to: "",
    killedBy: [
      ["src/compose.test.ts", "children by id whose ids are the very same set are left as they are"]
    ]
  },
  {
    name: "children by id whose flags give an array made anew are reconciled",
    file: "src/compose.ts",
    from: "    const one: unknown = flagged ? (now[i] as readonly [unknown, unknown])[0] : now[i]\n",
    to: "    const one: unknown = now[i]\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "children by id whose flags give an array made anew, of the same ids, are left as they are, whatever the flags"
      ]
    ]
  },
  {
    name: "children by id are left as they are when their ids are another set of as many",
    guarantees: ["A parent's children are those its own state lists"],
    file: "src/compose.ts",
    from: "  if (!Array.isArray(now) || !Array.isArray(was) || now.length !== was.length) return false\n",
    to: "  if ((now as ReadonlyArray<unknown>).length !== (was as ReadonlyArray<unknown>).length) return false\n",
    killedBy: [
      ["src/compose.test.ts", "children by id whose ids are a set made anew, of as many ids, are reconciled"]
    ]
  },
  {
    name: "children by id are left as they are when their ids are fewer",
    guarantees: ["A parent's children are those its own state lists"],
    file: "src/compose.ts",
    from: "now.length !== was.length",
    to: "now.length > was.length",
    killedBy: [
      ["src/compose.test.ts", "a child that the state no longer lists is dropped, and a message for it is rejected"]
    ]
  },
  {
    name: "children by id are left as they are when another id is listed in the place of one",
    guarantees: ["A parent's children are those its own state lists"],
    file: "src/compose.ts",
    from: "    if (!Object.is(one, other)) return false\n",
    to: "",
    killedBy: [
      [
        "src/compose.test.ts",
        "a step that lists another id in the place of one, with the same flags, drops the one and starts the other"
      ],
      [
        "src/compose.test.ts",
        "children by id whose ids give the very same object, or an array of the same ids made anew, are left as they are, and others are reconciled"
      ]
    ]
  },
  {
    name: "a step that changes nothing makes a new state",
    guarantees: ["A view model is made only when it is read"],
    file: "src/compose.ts",
    from: "    const same = Object.is(own, was.own) && gathered.children === was.children\n",
    to: "    const same = false\n",
    killedBy: [
      ["src/compose.test.ts", "a step that changes nothing leaves the very same state"]
    ]
  },
  {
    name: "an external message that changes nothing makes a new state of the parent told",
    guarantees: ["A view model is made only when it is read"],
    file: "src/compose.ts",
    from: "        return close(gathered, state)\n      }\n    }),\n",
    to:
      "        return { ...close(gathered, state), state: { ...close(gathered, state).state as object } }\n      }\n    }),\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "an external message that changes nothing leaves the very same state, of the parent told and of the one that told it"
      ]
    ]
  },
  {
    name: "a child's step that keeps its state replaces its instance",
    guarantees: ["A view model is made only when it is read"],
    file: "src/compose.ts",
    from: "    if (!Object.is(result.state, entry.state)) {\n",
    to: "    if (true) {\n",
    killedBy: [
      [
        "src/compose.test.ts",
        "a child's message that keeps its state keeps the parent's, its commands and events still going"
      ]
    ]
  },
  {
    name: "a child alone listens where listening does not hold",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/compose.ts",
    from: "(listening === undefined || listening(whole.own, input) === true)",
    to: "true",
    killedBy: [
      ["src/compose.test.ts", "a child listens under its name and its instance, and only where listening holds"],
      [
        "src/compose.test.ts",
        "a child that may not be there listens where it is there and listening holds, and keeps its state where it does not listen"
      ]
    ]
  },
  {
    name: "a row listens that listening does not list",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/compose.ts",
    from: "        } else if (listening === undefined) {\n",
    to: "        } else if (true) {\n",
    killedBy: [
      ["src/compose.test.ts", "every child listens that listening lists"],
      ["src/compose.test.ts", "a row that listening does not list runs no subscription, and still takes its messages"]
    ]
  },
  {
    name: "a row that listening lists and that is not there is read",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/compose.ts",
    from: "            if (Opt.isSome(entry)) listen(",
    to: "            if (true) listen(",
    killedBy: [
      [
        "src/compose.test.ts",
        "an id that listening lists and that is not there listens to nothing, and one listed twice gives one key"
      ]
    ]
  },
  {
    name: "an external message to a child without external dies of a TypeError",
    guarantees: ["Nothing ends in silence"],
    file: "src/compose.ts",
    from: "    if (answer === undefined) {\n",
    to: "    if (false) {\n",
    killedBy: [
      ["src/compose.test.ts", "a child without external takes no external message from its parent"]
    ]
  },
  {
    name: "a child's key with no listen dies of a TypeError",
    guarantees: ["Nothing ends in silence"],
    file: "src/compose.ts",
    from: "        if (listen === undefined) {\n",
    to: "        if (false) {\n",
    killedBy: [
      ["src/compose.test.ts", "a child's key that nothing listens to is a CompositionDefect naming the child"]
    ]
  },
  {
    name: "a child's command with no runCommand dies of a TypeError",
    guarantees: ["Nothing ends in silence"],
    file: "src/compose.ts",
    from: "        if (run === undefined) {\n",
    to: "        if (false) {\n",
    killedBy: [
      ["src/compose.test.ts", "a child's command that nothing interprets is a CompositionDefect naming the child"]
    ]
  },
  {
    name: "stateOf leaves each child as it starts",
    file: "src/compose.ts",
    from: "        putAt(gathered, place, { ...entry, state: childState })\n",
    to: "",
    killedBy: [
      [
        "src/compose.test.ts",
        "it puts each child in the state given, the others as they start, and numbers them from 1 as a start does"
      ]
    ]
  },
  {
    name: "the run takes no interruption a command gets once its scope has closed for a defect",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "    rootedIn(\"command\"),\n",
    to: "",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "the run dies with a defect of a command a fiber of the program interrupts as it releases"
      ],
      [
        "src/testing/contract.test.ts",
        "rehearse fails with a defect, as the run dies, of a command a fiber of the program interrupts as it releases, and applies no answer, as the run applies none"
      ]
    ]
  },
  {
    name: "the run does not record what the root of a command dies of",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "    rootedIn(\"command\"),\n    deaths.recorded,\n",
    to: "    rootedIn(\"command\"),\n",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "the run dies with a defect of a command a fiber of the program interrupts as it releases"
      ]
    ]
  },
  {
    name: "the run takes no interruption a subscription gets once its scope has closed for a defect",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "    rootedIn(\"subscription\", { key }),\n",
    to: "",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "the run dies with a defect of a subscription a fiber of the program interrupts as it releases"
      ]
    ]
  },
  {
    name: "the run does not record what the root of a subscription dies of",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "    rootedIn(\"subscription\", { key }),\n    deaths.recorded,\n",
    to: "    rootedIn(\"subscription\", { key }),\n",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "the run dies with a defect of a subscription a fiber of the program interrupts as it releases"
      ]
    ]
  },
  {
    name: "die takes the defect of init a dead handle threw for a defect of its own",
    guarantees: ["Nothing ends in silence"],
    file: "src/run.ts",
    from: "    thrownToReaders.add(defect)\n    const dead",
    to: "    const dead",
    killedBy: [
      [
        "src/run.test.ts",
        "by a handle whose init threw, takes the defect viewModel() threw as it is, and the run dies of it alone"
      ],
      [
        "bridges/snabbdom.test.ts",
        "by an init that threw, ends the run with the one defect of init"
      ]
    ]
  },
  {
    name: "die keeps in silence what it is given once the run has ended",
    guarantees: ["Nothing ends in silence"],
    file: "src/run.ts",
    from: "    if (ended !== undefined && !ended.some((death) => death.defect === defect)) throw defect\n",
    to: "",
    killedBy: [
      [
        "src/run.test.ts",
        "once the run has ended, throws back what it is given, a defect in render that no cause holds"
      ],
      [
        "src/run.test.ts",
        "a view model's defect a renderer gives to die once the run has ended is thrown back as it is"
      ]
    ]
  },
  {
    name: "die throws back what the run's cause holds",
    guarantees: ["Nothing ends in silence"],
    file: "src/run.ts",
    from: "ended !== undefined && !ended.some((death) => death.defect === defect)",
    to: "ended !== undefined",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "by makeViewModel, ends the run at once, with one defect, in render, and the handler gets nothing"
      ]
    ]
  },
  {
    name: "the run ends without telling die",
    guarantees: ["Nothing ends in silence"],
    file: "src/run.ts",
    from: "        end(read)\n",
    to: "",
    killedBy: [
      [
        "src/run.test.ts",
        "once the run has ended, throws back what it is given, a defect in render that no cause holds"
      ]
    ]
  },
  {
    name: "Host reports only the death of a run whose effect has ended",
    file: "bridges/react.ts",
    from: "      report(error)\n",
    to: "      if (lasting.run !== run) report(error)\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "gives its ProgramDefect to reportError, and throws it as Host renders, for the nearest error boundary"
      ],
      [
        "bridges/react.test.ts",
        "a run that dies is reported once, though the next page is without Host"
      ]
    ]
  },
  {
    name: "Host throws the death of a run whose effect has ended, over the run on the page",
    file: "bridges/react.ts",
    from: "      if (lasting.run === run) {\n",
    to: "      {\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "the death of a run that Activity ended, which comes after the death of the run on the page, leaves that one thrown"
      ],
      [
        "bridges/recorder.test.ts",
        "where <Activity> has started the program again before the first run dies of its release"
      ]
    ]
  },
  {
    name: "Host throws to React the defect of a view model after the first",
    file: "bridges/react.ts",
    from: "    } catch {\n      // Recorded where it was read: the run dies of it.\n    }\n",
    to: "    } catch (thrown) {\n      throw thrown\n    }\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "a makeViewModel that throws reaches the nearest error boundary once the run has ended, and is reported once"
      ],
      [
        "bridges/react.test.ts",
        "a makeViewModel that throws as Activity hides Host, in one batch, is reported once, and shown again starts anew"
      ]
    ]
  },
  {
    name: "Host draws nothing for a first view model that throws",
    file: "bridges/react.ts",
    from: "  let last = app.viewModel()\n",
    to: "  let last = undefined as ViewModel\n  try {\n    last = app.viewModel()\n  } catch {}\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "a first view model that throws reaches the nearest error boundary, and the run never starts, nor is heard by onDied"
      ]
    ]
  },
  {
    name: "Host reads the first view model of a program only as React draws it",
    file: "bridges/react.ts",
    from:
      "  let last = app.viewModel()\n  const viewModel = () => {\n    try {\n      last = app.viewModel()\n    } catch {\n",
    to:
      "  let last: ViewModel | undefined\n  const viewModel = () => {\n    try {\n      last = app.viewModel()\n    } catch (thrown) {\n"
      + "      if (last === undefined) throw thrown\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "a makeViewModel that throws before Host, shown again by Activity, has drawn the new start, is thrown once the run has ended"
      ]
    ]
  },
  {
    name: "Host gives React the view model as the program makes it",
    file: "bridges/react.ts",
    from: "{ app: shown.drawn, view: props.view }",
    to: "{ app: shown.started.app, view: props.view }",
    killedBy: [
      [
        "bridges/react.test.ts",
        "a makeViewModel that throws reaches the nearest error boundary once the run has ended, and is reported once"
      ],
      [
        "bridges/react.test.ts",
        "a makeViewModel that throws as Activity hides Host, in one batch, is reported once, and shown again starts anew"
      ]
    ]
  },
  {
    name: "rehearse's take leaves its command pending",
    file: "src/testing/ledger.ts",
    from: "return Opt.some([front.head, { front: rest, back }])",
    to: "return Opt.some([front.head, ledger])",
    killedBy: [
      ["src/testing/ledger.test.ts", "a take takes the oldest pending command the selection matches, pending no more"]
    ]
  },
  {
    name: "a kept key starts again",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/core.ts",
    from: "    if (Opt.isSome(found)) kept.add(found.value)\n    else appeared.push(key)\n",
    to: "    appeared.push(key)\n",
    // The rest of the suite hangs under it.
    killedBy: [
      ["src/core.test.ts", "a kept key keeps its start, and a gone key stops with its start"],
      ["src/core.test.ts", "a key equal by value, made anew, keeps its start"],
      ["src/engine.test.ts", "a key equal by value keeps its subscription running, untouched"],
      ["src/engine.test.ts", "it does not start again while its key stays"],
      ["src/compose.test.ts", "a child whose state changes, under the same key, keeps its subscription running"]
    ]
  },
  {
    name: "a gone key keeps running",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/core.ts",
    from: "([, generation]) => !kept.has(generation))",
    to: "() => false)",
    killedBy: [
      ["src/core.test.ts", "a kept key keeps its start, and a gone key stops with its start"],
      ["src/testing/contract.test.ts", "in the run, the subscription whose key went away is interrupted"],
      [
        "src/engine.test.ts",
        "the stops of a state are awaited before any subscription or command of that state or a later one starts, and a key that comes back finds its old one released"
      ],
      ["src/engine.test.ts", "the next message does not wait for a release, which the effects of the next state do"]
    ]
  },
  {
    name: "dispatchViolations takes a step that changes the state for one that does nothing",
    file: "src/testing/dispatch-violations.ts",
    from: "Equal.equals(step.state, state)\n  && ",
    to: "",
    killedBy: [
      ["src/testing/dispatch-violations.test.ts", "reports a message that changes the state again when sent twice"],
      ["src/testing/dispatch-violations.test.ts", "reports what update accepts and the view model does not hold"]
    ]
  },
  {
    name: "dispatchViolations takes a step that starts a command for one that does nothing",
    file: "src/testing/dispatch-violations.ts",
    from: "\n  && (step.commands?.length ?? 0) === 0",
    to: "",
    killedBy: [
      [
        "src/testing/dispatch-violations.test.ts",
        "reports a message that starts a command again when sent twice, though the state stays the same"
      ],
      [
        "src/testing/dispatch-violations.test.ts",
        "reports a candidate that starts a command or raises an event, though the state stays the same"
      ]
    ]
  },
  {
    name: "dispatchViolations takes a step that raises an event for one that does nothing",
    file: "src/testing/dispatch-violations.ts",
    from: "\n  && (step.events?.length ?? 0) === 0",
    to: "",
    killedBy: [
      [
        "src/testing/dispatch-violations.test.ts",
        "reports a message that raises an event again when sent twice, unless it repeats on purpose"
      ],
      [
        "src/testing/dispatch-violations.test.ts",
        "reports a candidate that starts a command or raises an event, though the state stays the same"
      ]
    ]
  },
  {
    name: "dispatchViolations lets a message held whose step does nothing pass",
    file: "src/testing/dispatch-violations.ts",
    from: "    if (doesNothing(first, state)) return inert(message, state) ? [] : [{ _tag: \"Inert\", message }]\n",
    to: "",
    killedBy: [
      [
        "src/testing/dispatch-violations.test.ts",
        "reports a message whose step does nothing: the same state by Equal, a copy included, repeatable or not"
      ]
    ]
  },
  {
    name: "dispatchViolations reports a message inert on purpose",
    file: "src/testing/dispatch-violations.ts",
    from: "return inert(message, state) ? [] : [",
    to: "return [",
    killedBy: [
      [
        "src/testing/dispatch-violations.test.ts",
        "spares a message inert on purpose in the state, and only a step that does nothing"
      ],
      [
        "examples/volume/volume.test.ts",
        "the view model holds what update accepts, all of it, and each acts once when sent twice"
      ]
    ]
  },
  {
    name: "dispatchViolations takes a candidate whose step does nothing for a control missing",
    file: "src/testing/dispatch-violations.ts",
    from: " && !doesNothing(step, state) && ",
    to: " && ",
    killedBy: [
      [
        "src/testing/dispatch-violations.test.ts",
        "leaves out a candidate whose step does nothing: the same state by Equal, a copy included"
      ],
      [
        "examples/pages/app.test.ts",
        "the view model holds what update accepts, all of it, and each acts once when sent twice"
      ]
    ]
  },
  {
    name: "dispatchViolations asks withheld by the state that the candidate leads to",
    file: "src/testing/dispatch-violations.ts",
    from: "!withheld(message, state)",
    to: "!withheld(message, step.state)",
    killedBy: [
      [
        "src/testing/dispatch-violations.test.ts",
        "asks withheld by the message and the state it checks in"
      ]
    ]
  },
  {
    name: "dispatchViolations compares a candidate with what the view model holds by reference",
    file: "src/testing/dispatch-violations.ts",
    from: "HashSet.has(shownSet, message)",
    to: "shown.includes(message)",
    killedBy: [
      [
        "src/testing/dispatch-violations.test.ts",
        "ignores what update rejects, and what the view model holds, compared by value"
      ]
    ]
  },
  {
    name: "scopedIn leaves what its effect dies of without a site",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "self.pipe(diesIn(where, details), deaths.recorded, Scope.provide(scope))",
    to: "self.pipe(deaths.recorded, Scope.provide(scope))",
    killedBy: [
      [
        "src/engine.test.ts",
        "what a command dies of as the end of the engine interrupts it is what the engine ends with"
      ],
      [
        "src/engine.test.ts",
        "no update is called on a message sent as a subscription the program interrupted releases"
      ],
      ["src/run.test.ts", "a defect in a subscription ends the run, which dies with it and with where it happened"],
      ["src/run.test.ts", "a defect in a command ends the run, which dies with it and with where it happened"]
    ]
  },
  {
    name: "scopedIn leaves what the release dies of without a site",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "return Scope.close(scope, exit).pipe(\n"
      + "              diesIn(\n"
      + "                where,\n"
      + "                details,\n"
      + "                (defect) => own.reasons.some((reason) => Cause.isDieReason(reason) && reason.defect === defect)\n"
      + "              ),\n",
    to: "return Scope.close(scope, exit).pipe(\n",
    killedBy: [
      ["src/run.test.ts", "a subscription whose release dies applies messages until its scope has released all"],
      ["src/run.test.ts", "a command whose release dies as an interrupted run stops it is in the cause, in command"],
      ["src/run.test.ts", "a command whose release dies as a run that died elsewhere stops it is in the cause"]
    ]
  },
  {
    name: "a death recorded signals nobody",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "    Deferred.doneUnsafe(died, Exit.void)\n",
    to: "",
    killedBy: [
      ["src/run.test.ts", "a defect in a command ends the run, which dies with it and with where it happened"],
      [
        "src/run.test.ts",
        "a view model read outside any fiber is recorded in render, and the reader gets the defect recorded"
      ]
    ]
  },
  {
    name: "a death recorded while a call applies signals nobody",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "  const outside: Effect.Effect<void> = Effect.callback<void>((resume) => owe(() => resume(Effect.void)))\n",
    to:
      "  const outside: Effect.Effect<void> = Effect.callback<void>((resume) => applying ? undefined : resume(Effect.void))\n",
    killedBy: [
      [
        "src/run.test.ts",
        "a defect of update in a dispatch is never thrown to the caller, and the run dies of it in update"
      ]
    ]
  },
  {
    name: "a description follows a wrapped message that is not tagged",
    file: "src/log.ts",
    from: "Predicate.hasProperty(value, \"message\") && tagOf(value.message) !== undefined",
    to: "Predicate.hasProperty(value, \"message\")",
    killedBy: [
      ["src/log.test.ts", "never by a field named message that holds data"]
    ]
  },
  {
    name: "a description follows a wrapped command that is not tagged",
    file: "src/log.ts",
    from: "Predicate.hasProperty(value, \"command\") && tagOf(value.command) !== undefined",
    to: "Predicate.hasProperty(value, \"command\")",
    killedBy: [
      ["src/log.test.ts", "never by a field named command that holds data"]
    ]
  },
  // The engine and the run (`docs/records/synchronous-dispatch.md`, stage 1): each check of the spike's table ("Each
  // check taken out by hand"), and each place a defect is told where it happened (`diesIn`, and `scopedIn`, which calls
  // it), which has a mutation that takes its site out, or gives it another, in each testing tool too
  // (`docs/invariants.md`).
  {
    name: "the thunk drops a message against the starts the fiber of effects made, not the keys of the current state",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/engine.ts",
    from: "external : update, before, active, source, message),",
    to: "external : update, before, { ...active, starts: new Set(Array.from(subscriptionFibers, ([generation]) => "
      + "generation)) }, source, message),",
    killedBy: [
      [
        "src/engine.test.ts",
        "a start whose key went away before the fiber of effects started it sends nothing that reaches update"
      ]
    ]
  },
  {
    name: "a message sent while another is applied is applied inside it",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "    if (applying) return Opt.none()\n",
    to: "",
    killedBy: [
      [
        "src/engine.test.ts",
        "a message a listener sends is applied after every listener has been told of the step, before the dispatch returns"
      ]
    ]
  },
  {
    name: "the thunk goes on applying once the end has stopped the engine",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "for (let first = true; !stopped && ",
    to: "for (let first = true; ",
    killedBy: [
      [
        "src/run.test.ts",
        "a dispatch from a plain callback after the run has ended applies nothing, and throws nothing"
      ],
      ["src/engine.test.ts", "once the end has stopped the engine, nothing sent is applied"],
      ["src/run.test.ts", "a message a command sends as the run releases it does not reach update"]
    ]
  },
  {
    name: "a throw of the program in the thunk reaches whoever sent the message",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "      recordThrown(deaths, where, thrown, details, rendered)\n      return Opt.none()\n",
    to: "      throw thrown\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of update in a dispatch is recorded in update, never thrown to the caller, leaves the state as it was, and no update follows"
      ],
      [
        "src/engine.test.ts",
        "a defect of onApplied in a dispatch is recorded in onApplied, never thrown to the caller, leaves the state as it was, and no update follows"
      ],
      [
        "src/run.test.ts",
        "a defect of update in a dispatch is never thrown to the caller, and the run dies of it in update"
      ]
    ]
  },
  {
    name: "what the thunk records of a throw has no site",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "const cause = Core.wrapDefects(Cause.die(thrown), where, said, wrapped)",
    to: "const cause = Cause.die(thrown)",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of update in a dispatch is recorded in update, never thrown to the caller, leaves the state as it was, and no update follows"
      ],
      [
        "src/run.test.ts",
        "a view model read outside any fiber is recorded in render, and the reader gets the defect recorded"
      ]
    ]
  },
  {
    name: "a defect of update in the thunk is one of subscriptions",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "      \"update\",\n",
    to: "      \"subscriptions\",\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of update in a dispatch is recorded in update, never thrown to the caller, leaves the state as it was, and no update follows"
      ],
      ["src/engine.test.ts", "a defect of update in a subscription's message is in update, never in the subscription"],
      ["src/run.test.ts", "defect in update dies in update, on its message, with the InvariantDefect as its cause"],
      [
        "src/testing/contract.test.ts",
        "rehearse fails, as the run dies, in update, with its message, on an update that throws"
      ]
    ]
  },
  {
    name: "a defect of update in the thunk does not say its message",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "      () => ({ on: describeByTag(message) })\n",
    to: "",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of update in a command's answer is in update, with the message, never in the command"
      ],
      ["src/run.test.ts", "a defect in update says which message it was given, by its tags, in its message too"],
      [
        "src/testing/contract.test.ts",
        "rehearse fails, as the run dies, in update, with its message, on an update that throws"
      ]
    ]
  },
  {
    name: "a defect of onApplied in the thunk is one of onIgnored",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "attempt(\"onApplied\", () => onApplied(applied))",
    to: "attempt(\"onIgnored\", () => onApplied(applied))",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of onApplied in a dispatch is recorded in onApplied, never thrown to the caller, leaves the state as it was, and no update follows"
      ]
    ]
  },
  {
    name: "a defect of onIgnored in the thunk is one of onApplied",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "attempt(\"onIgnored\", () => onIgnored(ignored))",
    to: "attempt(\"onApplied\", () => onIgnored(ignored))",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of onIgnored in a dispatch is recorded in onIgnored, never thrown to the caller, leaves the state as it was, and no update follows"
      ]
    ]
  },
  {
    name: "the options hear a message dropped before update",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/engine.ts",
    from: "      case \"Dropped\":\n        return arrived\n      case \"Ignored\": {\n",
    to: "      case \"Dropped\":\n      case \"Ignored\": {\n",
    killedBy: [
      ["src/run.test.ts", "neither onApplied nor onIgnored hears what a subscription sends once its key went away"]
    ]
  },
  {
    name: "a defect of subscriptions in the thunk is one of update",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "attempt(\"subscriptions\", () => Core.reconcile(active, subscriptions(next)))",
    to: "attempt(\"update\", () => Core.reconcile(active, subscriptions(next)))",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of subscriptions in a dispatch is recorded in subscriptions, never thrown to the caller, leaves the state as it was, and no update follows"
      ],
      [
        "src/testing/contract.test.ts",
        "rehearse fails, as the run dies, in subscriptions, on the subscriptions of a later state"
      ]
    ]
  },
  {
    name: "a defect of subscriptions on the first state is one of update",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "attempt(\"subscriptions\", () => Core.reconcile(Core.noneActive",
    to: "attempt(\"update\", () => Core.reconcile(Core.noneActive",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of subscriptions on the first state dies in subscriptions, as the engine is made"
      ],
      [
        "src/testing/contract.test.ts",
        "rehearse fails, as the run dies, in subscriptions, on the subscriptions of the state it starts from"
      ]
    ]
  },
  {
    name: "a defect of a listener is a command's",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "attempt(\"render\", listener)",
    to: "attempt(\"command\", listener)",
    killedBy: [
      [
        "src/engine.test.ts",
        "a listener that throws on a command's answer dies in render, and the command ends as it should"
      ],
      [
        "src/run.test.ts",
        "a listener that throws on a command's answer dies in render, and the command ends as it should"
      ]
    ]
  },
  {
    name: "the step goes on past a defect of onApplied",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "if (Opt.isNone(attempt(\"onApplied\", () => onApplied(applied)))) return Opt.none()",
    to: "attempt(\"onApplied\", () => onApplied(applied))",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of onApplied in a dispatch is recorded in onApplied, never thrown to the caller, leaves the state as it was, and no update follows"
      ]
    ]
  },
  {
    name: "the step goes on past a defect of subscriptions",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "        if (Opt.isNone(reconciled)) return Opt.none()\n",
    to: "",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of subscriptions in a dispatch is recorded in subscriptions, never thrown to the caller, leaves the state as it was, and no update follows"
      ]
    ]
  },
  {
    name: "a state whose keys are a defect is current",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "        if (Opt.isNone(reconciled)) return Opt.none()\n",
    to: "        if (Opt.isNone(reconciled)) {\n          current = next\n          return Opt.none()\n        }\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of subscriptions in a dispatch is recorded in subscriptions, never thrown to the caller, leaves the state as it was, and no update follows"
      ]
    ]
  },
  {
    name: "the listeners are told before the new state is current",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "        current = next\n",
    to: "        if (changed) tell()\n        current = next\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "a listener is told of each new state, once it is current, never of the very same one, until it stops"
      ],
      ["src/run.test.ts", "a listener is told of each new state, and a view model read in it is of the latest state"]
    ]
  },
  {
    name: "a listener stopped is kept",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "        listeners.delete(entry)\n",
    to: "",
    killedBy: [
      [
        "src/engine.test.ts",
        "a listener is told of each new state, once it is current, never of the very same one, until it stops"
      ],
      ["src/run.test.ts", "of what a thousand rounds used, a collection leaves a few at most while the run goes on"]
    ]
  },
  {
    name: "the very same state tells the listeners",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "        if (!changed) {\n",
    to: "        if (!changed && false) {\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "a listener is told of each new state, once it is current, never of the very same one, until it stops"
      ]
    ]
  },
  {
    name: "the fiber of effects starts the keys of a job before its gone keys are released",
    guarantees: ["Subscriptions follow their keys", "Nothing outlives what acquired it"],
    file: "src/engine.ts",
    // The stops begin at once, and are awaited before the commands: only what starts meanwhile tells it.
    from: "          { concurrency: \"unbounded\", discard: true }\n        )\n"
      + "        for (const [key, generation] of fresh) {\n"
      + "          yield* startFiber(deaths, key, () => listen(key), sending({ _tag: \"Subscription\", key, generation })).pipe(\n"
      + "            Effect.provideContext(context),\n"
      + "            FiberMap.run(subscriptionFibers, generation)\n"
      + "          )\n"
      + "        }\n",
    to: "          { concurrency: \"unbounded\", discard: true }\n"
      + "        ).pipe(Effect.forkChild({ startImmediately: true }), Effect.flatMap((stops) => Effect.gen(function*() {\n"
      + "        for (const [key, generation] of fresh) {\n"
      + "          yield* startFiber(deaths, key, () => listen(key), sending({ _tag: \"Subscription\", key, generation })).pipe(\n"
      + "            Effect.provideContext(context),\n"
      + "            FiberMap.run(subscriptionFibers, generation)\n"
      + "          )\n"
      + "        }\n"
      + "          yield* Effect.callback<void>((resume) => void stops.addObserver(() => resume(Effect.void)))\n"
      + "        })))\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "the stops of a state are awaited before any subscription or command of that state or a later one starts, and a key that comes back finds its old one released"
      ],
      [
        "src/testing/contract.test.ts",
        "in the run, a subscription whose key appears meanwhile sends only once the release has ended"
      ]
    ]
  },
  {
    name: "the fiber of effects awaits no release of the gone keys of a job",
    guarantees: ["Subscriptions follow their keys", "Nothing outlives what acquired it"],
    file: "src/engine.ts",
    from: "onSome: stopping }))",
    to: "onSome: (fiber) => Effect.forkDetach(stopping(fiber), { startImmediately: true }) }))",
    killedBy: [
      [
        "src/engine.test.ts",
        "the stops of a state are awaited before any subscription or command of that state or a later one starts, and a key that comes back finds its old one released"
      ],
      ["src/engine.test.ts", "the next message does not wait for a release, which the effects of the next state do"],
      [
        "src/testing/contract.test.ts",
        "in the run, it is applied at once, and its commands start once the release has ended"
      ]
    ]
  },
  {
    name: "the fiber of effects releases the gone keys of a job one after the other",
    file: "src/engine.ts",
    from: "      { concurrency: \"unbounded\", discard: true }\n",
    to: "      { discard: true }\n",
    killedBy: [
      ["src/engine.test.ts", "keys that go away together are stopped together, not one after the other"]
    ]
  },
  {
    name: "each job runs in a fiber of its own",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "while (true) yield* perform(yield* Queue.take(queued))",
    to: "while (true) yield* Effect.forkChild(perform(yield* Queue.take(queued)))",
    killedBy: [
      [
        "src/engine.test.ts",
        "takes the jobs one at a time, in the order of the states: none starts while the job before is held"
      ]
    ]
  },
  {
    name: "the queue of the jobs is bounded",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "Queue.unbounded<Job<Command, K>>()",
    to: "Queue.bounded<Job<Command, K>>(1)",
    killedBy: [
      [
        "src/engine.test.ts",
        "takes the jobs one at a time, in the order of the states: none starts while the job before is held"
      ]
    ]
  },
  {
    name: "a job starts its commands before it stops its gone keys",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "  const perform = Effect.fnUntraced(function*({ gone, fresh, decided, done }: Job<Command, K>) {\n",
    to: "  const perform = Effect.fnUntraced(function*({ gone, fresh, decided, done }: Job<Command, K>) {\n"
      + "    yield* Effect.forEach(decided, ({ command }) => runCommand(command), { discard: true })\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "the end stops the fiber of effects held by a release, which starts nothing after, nor any job it had not taken"
      ]
    ]
  },
  {
    name: "a step that only stops subscriptions offers no job",
    guarantees: ["Subscriptions follow their keys"],
    file: "src/engine.ts",
    from: "job.gone.length > 0 || job.fresh.length > 0",
    to: "job.fresh.length > 0",
    killedBy: [
      ["src/engine.test.ts", "keys that go away together are stopped together, not one after the other"],
      ["src/engine.test.ts", "what a subscription acquires (Channel.fromEffect) is released when its key goes away"]
    ]
  },
  {
    name: "a step that only starts commands offers no job",
    guarantees: ["Nothing outlives what acquired it"],
    file: "src/engine.ts",
    from: "job.fresh.length > 0 || job.decided.length > 0",
    to: "job.fresh.length > 0",
    killedBy: [
      ["src/engine.test.ts", "its commands still run"],
      ["src/engine.test.ts", "a command's scope closes once it has ended, and before its answer is applied"]
    ]
  },
  {
    name: "a defect of the fiber of a command is a subscription's",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "    scopedIn(deaths, \"command\"),\n",
    to: "    scopedIn(deaths, \"subscription\"),\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of a command dies in the command, and one of a subscription in the subscription, with its key"
      ],
      ["src/run.test.ts", "a command that interrupts itself is a defect in the command"],
      ["src/testing/contract.test.ts", "rehearse, on a command that interrupts itself, ends with one, its own"]
    ]
  },
  {
    name: "a defect of the fiber of a start is a command's",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "scopedIn(deaths, \"subscription\", { key }),",
    to: "scopedIn(deaths, \"command\", { key }),",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of a command dies in the command, and one of a subscription in the subscription, with its key"
      ]
    ]
  },
  {
    name: "a listen that throws is no defect of its subscription",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "Effect.suspend(() => runSubscription(listen(), send)).pipe(",
    to: "runSubscription(listen(), send).pipe(",
    killedBy: [
      ["src/testing/contract.test.ts", "the run dies in the subscription, with its key, of what listen throws"]
    ]
  },
  {
    name: "a defect of the fiber of a start does not say its key",
    guarantees: ["Nothing ends in silence"],
    file: "src/shell.ts",
    from: "scopedIn(deaths, \"subscription\", { key }),",
    to: "scopedIn(deaths, \"subscription\"),",
    killedBy: [
      [
        "src/engine.test.ts",
        "a defect of a command dies in the command, and one of a subscription in the subscription, with its key"
      ],
      ["src/run.test.ts", "a defect in a subscription carries its key"]
    ]
  },
  {
    name: "the end of the engine leaves its fibers to the close of their sets",
    guarantees: ["Nothing outlives what acquired it"],
    file: "src/engine.ts",
    from: "return Effect.forEach(running, stopping, { concurrency: \"unbounded\", discard: true })",
    to: "return Effect.void",
    killedBy: [
      ["src/run.test.ts", "a run interrupted by whoever runs it is no defect"]
    ]
  },
  {
    name: "the end of the engine stops its fibers one after the other",
    file: "src/engine.ts",
    from: "Effect.forEach(running, stopping, { concurrency: \"unbounded\", discard: true })",
    to: "Effect.forEach(running, stopping, { discard: true })",
    killedBy: [
      ["src/engine.test.ts", "the end of the engine interrupts its commands and its subscriptions at once"]
    ]
  },
  {
    name: "a view model is made again for the state it was made for",
    guarantees: ["A view model is made only when it is read"],
    file: "src/run.ts",
    from: "const read = last ?? engine.enter(",
    to: "const read = engine.enter(",
    killedBy: [
      ["src/run.test.ts", "a view model is made only when read, once for each state"],
      ["src/run.test.ts", "a second read of the same state throws the same defect, recorded once"]
    ]
  },
  {
    name: "a new state keeps the view model of the state before",
    guarantees: ["A view model is made only when it is read"],
    file: "src/run.ts",
    from: "    last = undefined\n",
    to: "",
    killedBy: [
      ["src/run.test.ts", "a listener is told of each new state, and a view model read in it is of the latest state"],
      [
        "src/run.test.ts",
        "a state replaced and its view model are let go of in a program without children, though no view model is read after it"
      ]
    ]
  },
  {
    name: "a view model's defect is not recorded where the view model is read",
    guarantees: ["Nothing ends in silence", "A view model is made only when it is read"],
    file: "src/run.ts",
    from: "const defect = Engine.recordThrown(deaths, \"render\", thrown)",
    to: "const defect = thrown",
    killedBy: [
      [
        "src/run.test.ts",
        "a view model read outside any fiber is recorded in render, and the reader gets the defect recorded"
      ]
    ]
  },
  {
    name:
      "a view model is made outside a call of the engine, so that its defect ends the run before the read has kept it",
    guarantees: ["A view model is made only when it is read"],
    file: "src/run.ts",
    from: "engine.enter(() => (last = viewModelOf(engine.current())))",
    to: "(last = viewModelOf(engine.current()))",
    killedBy: [
      [
        "src/run.test.ts",
        "a view model that throws is made once, and is one defect, though whoever runs the program reads it as that defect ends the run"
      ]
    ]
  },
  {
    name: "a view model made in a notice ends the call of the step",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "    if (applying) return call()\n",
    to: "",
    killedBy: [
      [
        "src/run.test.ts",
        "a listener that makes the view model is still in the step: what it sends next waits until the others are told"
      ]
    ]
  },
  {
    name: "a view model's defect is recorded in another site than render",
    guarantees: ["Nothing ends in silence", "A view model is made only when it is read"],
    file: "src/run.ts",
    from: "const defect = Engine.recordThrown(deaths, \"render\", thrown)",
    to: "const defect = Engine.recordThrown(deaths, \"update\", thrown)",
    killedBy: [
      [
        "src/run.test.ts",
        "a view model read outside any fiber is recorded in render, and the reader gets the defect recorded"
      ],
      ["src/run.test.ts", "a view model read before the run starts is one defect, in render, and the run dies of it"],
      ["src/testing/contract.test.ts", "rehearse fails in render, as the run dies"],
      [
        "src/testing/contract.test.ts",
        "rehearse fails, as the run dies, in render, on a makeViewModel that throws on a later state"
      ]
    ]
  },
  {
    name: "die wraps again the defect a view model recorded",
    guarantees: ["Nothing ends in silence"],
    file: "src/run.ts",
    from: "Engine.recordThrown(deaths, \"render\", thrown, undefined, isThrown)",
    to: "Engine.recordThrown(deaths, \"render\", thrown)",
    killedBy: [
      ["src/run.test.ts", "a view model's defect a renderer gives to die is one defect, in render"]
    ]
  },
  {
    name: "what a renderer gives to die is a defect of a command",
    guarantees: ["Nothing ends in silence"],
    file: "src/run.ts",
    from: "Engine.recordThrown(deaths, \"render\", thrown, undefined, isThrown)",
    to: "Engine.recordThrown(deaths, \"command\", thrown, undefined, isThrown)",
    killedBy: [
      [
        "src/run.test.ts",
        "what a renderer gives to die is a defect in render: the program applies nothing after, and its run dies of it"
      ]
    ]
  },
  {
    name: "a site of the thunk wraps again the defect a view model recorded",
    guarantees: ["Nothing ends in silence", "A view model is made only when it is read"],
    file: "src/run.ts",
    from: "    rendered: isThrown,\n",
    to: "",
    killedBy: [
      ["src/run.test.ts", "a listener that reads a view model that throws, and throws it, is one defect, in render"],
      ["src/start.test.ts", "in onEvent, is one defect, in render"],
      ["src/start.test.ts", "in onApplied, is one defect, in render"],
      ["src/start.test.ts", "in onIgnored, is one defect, in render"]
    ]
  },
  {
    name: "a defect of init is one of update",
    guarantees: ["Nothing ends in silence"],
    file: "src/run.ts",
    from: "Engine.recordThrown(deaths, \"init\", thrown)",
    to: "Engine.recordThrown(deaths, \"update\", thrown)",
    killedBy: [
      [
        "src/start.test.ts",
        "in init: the handle is made, viewModel() throws the defect in init, nothing is applied, and run dies of it"
      ],
      ["src/testing/contract.test.ts", "rehearse fails, as the run dies, in init, on an init that throws on its flags"]
    ]
  },
  {
    name: "a testing tool reads no first view model",
    file: "src/run.ts",
    from: "return { first: Opt.some(app.viewModel()), unsubscribe }",
    to: "return { first: Opt.none(), unsubscribe }",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "the run dies in subscriptions, then in render, on a first state whose view model is a defect too, read"
      ],
      [
        "src/testing/contract.test.ts",
        "rehearse fails in subscriptions, then in render, as the run dies, on a first state whose view model is a defect too"
      ]
    ]
  },
  {
    name: "forwardTo holds a child's dispatch strongly",
    file: "src/dispatch.ts",
    from: "const entry: Entry = { key, instance, ref: new WeakRef(wrapping) }",
    to: "const entry: Entry = { key, instance, ref: { deref: () => wrapping } as never }",
    killedBy: [
      ["src/dispatch.test.ts", "keeps ten entries at most for the ids nobody holds, frame after frame"],
      ["src/dispatch.test.ts", "keeps ten entries at most for the instances nobody holds, frame after frame"],
      ["src/dispatch.test.ts", "lets go of what a long list held once the list is no longer drawn"],
      ["src/dispatch.test.ts", "lets go of collected dispatches whose ids collide"]
    ]
  },
  {
    name: "forwardTo lets go of an entry whose dispatch is alive",
    file: "src/dispatch.ts",
    from: "const at = bucket?.indexOf(entry) ?? -1",
    to: "const at = bucket === undefined ? -1 : 0",
    killedBy: [
      ["src/dispatch.test.ts", "keeps the entry of a new dispatch made for the id of a collected one"]
    ]
  },
  {
    name: "forwardTo makes a child's dispatch anew each time",
    file: "src/dispatch.ts",
    from: "  if (found !== undefined) return found as ChildDispatch<Message, To>\n",
    to: "",
    killedBy: [
      [
        "src/dispatch.test.ts",
        "gives a function someone holds every time it is asked for, through collections and new ids"
      ],
      [
        "src/dispatch.test.ts",
        "gives one function for an instance every time it is asked for, and another for another instance or for none"
      ],
      ["src/dispatch.test.ts", "keeps the entry of a new dispatch made for the id of a collected one"],
      ["src/dispatch.test.ts", "tells ids apart by value, as subscription keys are"],
      ["src/compose.test.ts", "one dispatch for the whole run, and the same dispatch for a child each time it is drawn"]
    ]
  },
  {
    name: "forwardTo leaves the entry of a collected dispatch before the new one",
    file: "src/dispatch.ts",
    from: "  if (old !== undefined) drop(byId, hash, old)\n",
    to: "",
    killedBy: [
      [
        "src/dispatch.test.ts",
        "gives the same dispatch for the id of a collected one each time, before the collected one's entry has gone"
      ]
    ]
  },
  {
    name: "forwardTo gives the dispatch of one child for another",
    file: "src/dispatch.ts",
    from: "  let byId = byName.get(name)\n",
    to: "  let byId = byName.values().next().value\n",
    killedBy: [
      [
        "src/dispatch.test.ts",
        "gives each of two children a dispatch of its own, alone, at one id, and at one number of an instance"
      ]
    ]
  },
  {
    name: "forwardTo gives the dispatch of one instance for another, or for none",
    file: "src/dispatch.ts",
    from: "find((entry) => entry.instance === instance && Equal.equals(key, entry.key))",
    to: "find((entry) => Equal.equals(key, entry.key))",
    killedBy: [
      [
        "src/dispatch.test.ts",
        "gives one function for an instance every time it is asked for, and another for another instance or for none"
      ]
    ]
  },
  {
    name: "forwardTo leaves out the instance that it was given",
    guarantees: ["An answer reaches the instance that asked for it, or is rejected"],
    file: "src/dispatch.ts",
    from: "...(hasId ? { id: key } : {}), ...(instance === undefined ? {} : { instance }) }",
    to: "...(hasId ? { id: key } : {}) }",
    killedBy: [
      [
        "src/dispatch.test.ts",
        "given an instance, wraps each message with its number, and with nothing else of what named it"
      ],
      [
        "src/dispatch.test.ts",
        "gives one function for an instance every time it is asked for, and another for another instance or for none"
      ],
      [
        "src/dispatch.test.ts",
        "a grandchild's dispatch is made from its parent's, each by its name or by its instance"
      ],
      [
        "src/compose.test.ts",
        "a message of a view that names its instance is rejected once the child has started again"
      ],
      ["src/compose.test.ts", "in a run, a message of a view drawn for an instance that is gone is ignored"]
    ]
  },
  {
    name: "forwardTo wraps a message in all that names its instance",
    file: "src/dispatch.ts",
    from:
      "  const wrap = { _tag: name, ...(hasId ? { id: key } : {}), ...(instance === undefined ? {} : { instance }) }",
    to: "  const wrap = named ?? { _tag: name, ...(hasId ? { id: key } : {}) }",
    killedBy: [
      [
        "src/dispatch.test.ts",
        "given an instance, wraps each message with its number, and with nothing else of what named it"
      ]
    ]
  },
  {
    name: "a dispatch applies its message after it returns",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "    dispatch: (message) => void apply(message, Core.fromDispatch),",
    to: "    dispatch: (message) => void queueMicrotask(() => void apply(message, Core.fromDispatch)),",
    killedBy: [
      ["src/engine.test.ts", "the next message does not wait for a release, which the effects of the next state do"],
      [
        "src/engine.test.ts",
        "when it returns, update and onApplied have heard it, and the current state is the one it made"
      ],
      [
        "src/run.test.ts",
        "viewModel() is the view model of the current state, at once after a dispatch, and a rejected message leaves it"
      ],
      [
        "src/run.test.ts",
        "hears every accepted message in order, with the states around it, before the dispatch returns"
      ],
      ["src/run.test.ts", "a message that update rejects is ignored, and the program goes on"]
    ]
  },
  {
    name: "a command's answer and a subscription's message are applied after the call that sends them",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "(message: Message) => Effect.sync(() => void apply(message, source))",
    to: "(message: Message) => Effect.sync(() => void queueMicrotask(() => void apply(message, source)))",
    killedBy: [
      [
        "src/engine.test.ts",
        "a subscription's message is applied before what the subscription does next, and a command's answer is applied too"
      ],
      [
        "src/run.test.ts",
        "update, subscriptions and the options run where the message was sent: a command's fiber, a subscription's, a fiber that dispatches, or none"
      ]
    ]
  },
  {
    name: "a listener that throws keeps the others from being told",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "if (listeners.has(listener)) attempt(\"render\", listener)",
    to: "if (listeners.has(listener) && Opt.isNone(attempt(\"render\", listener))) return",
    killedBy: [
      [
        "src/engine.test.ts",
        "defects are recorded in the order they happened, and a listener that throws leaves the others told"
      ]
    ]
  },
  {
    name: "a listener stopped during a notice is still told of it",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "if (listeners.has(listener)) attempt(",
    to: "attempt(",
    killedBy: [
      [
        "src/engine.test.ts",
        "a listener stopped during a notice is not told of it, and one added during a notice is told from the next"
      ]
    ]
  },
  {
    name: "a listener added during a notice is told of it",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "for (const listener of Array.from(listeners)) {",
    to: "for (const listener of listeners) {",
    killedBy: [
      [
        "src/engine.test.ts",
        "a listener stopped during a notice is not told of it, and one added during a notice is told from the next"
      ]
    ]
  },
  // The engine in two halves (`docs/records/store-and-effects.md`): what the outermost call owes as it returns, each
  // entry that owes it, the `catch` of its loop, and a program started that is run once.
  {
    name: "what is owed during a step is done inside it",
    guarantees: ["One message at a time, in the order they were sent", "Nothing ends in silence"],
    file: "src/engine.ts",
    from: "    if (applying) owed.push(thunk)\n    else thunk()\n",
    to: "    thunk()\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "owe calls what it is given at once outside a step, and in one once its call has applied every message and told every listener"
      ],
      [
        "src/engine.test.ts",
        "died wakes no fiber inside a step: a defect a listener throws completes it once every listener is told"
      ],
      [
        "src/start.test.ts",
        "never begins inside a step that whoever runs stops it in: a later listener's defect is in its cause"
      ],
      ["src/testing/drive.test.ts", "returns once update has seen its message, as it promises"]
    ]
  },
  {
    name: "the outermost call does nothing of what it owes as it returns",
    guarantees: ["One message at a time, in the order they were sent", "Nothing ends in silence"],
    file: "src/engine.ts",
    from: "      for (const thunk of due) thunk()\n",
    to: "",
    killedBy: [
      [
        "src/engine.test.ts",
        "owe calls what it is given at once outside a step, and in one once its call has applied every message and told every listener"
      ],
      ["src/engine.test.ts", "a step applied before the first defect goes on whole: its commands still start"],
      [
        "src/engine.test.ts",
        "died wakes no fiber inside a step: a defect a listener throws completes it once every listener is told"
      ],
      ["src/testing/drive.test.ts", "returns once update has seen its message, as it promises"]
    ]
  },
  {
    name: "what a call owes is still owed while it is done",
    file: "src/engine.ts",
    from: "      owed = []\n      for (const thunk of due) thunk()\n",
    to: "      for (const thunk of due) thunk()\n      owed = []\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "a thunk owed that applies a message makes a call of its own: each thunk is called once, in the order owed"
      ]
    ]
  },
  {
    name: "died wakes a fiber inside a step",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "  const dying = Effect.andThen(died, outside)\n",
    to: "  const dying = died\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "died wakes no fiber inside a step: a defect a listener throws completes it once every listener is told"
      ]
    ]
  },
  {
    name: "an end that whoever runs the program makes during a step begins inside it",
    guarantees: ["One message at a time, in the order they were sent", "Nothing ends in silence"],
    file: "src/engine.ts",
    from: "    owe(() => {\n      stopped = true\n",
    to: "    ((thunk: () => void) => thunk())(() => {\n      stopped = true\n",
    killedBy: [
      [
        "src/start.test.ts",
        "never begins inside a step that whoever runs stops it in: a later listener's defect is in its cause"
      ],
      [
        "src/start.test.ts",
        "never begins inside a step that whoever runs stops it in: a message a listener sent in it is applied"
      ],
      [
        "src/start.test.ts",
        "never begins inside a step that whoever runs stops it in from onApplied: a listener's defect is in its cause"
      ]
    ]
  },
  {
    name: "the jobs of a call are not offered as it returns",
    guarantees: ["One message at a time, in the order they were sent"],
    file: "src/engine.ts",
    from: "      owed.push(offer)\n",
    to: "",
    killedBy: [
      ["src/engine.test.ts", "a step applied before the first defect goes on whole: its commands still start"],
      [
        "src/run.test.ts",
        "what a subscription acquires is released when its key goes away, apart from the next message"
      ]
    ]
  },
  {
    name: "what the loop of apply meets thrown outside the program reaches whoever sent the message",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "        deaths.record(Cause.die(thrown))\n      }\n      pending.length = 0\n",
    to: "        throw thrown\n      }\n      pending.length = 0\n",
    killedBy: [
      [
        "src/start.test.ts",
        "what the thunk throws outside every site is recorded as it is, after the defect it was saying, never thrown to the sender, and ends the run"
      ]
    ]
  },
  {
    name: "a defect whose details throw is lost",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "    deaths.record(Core.wrapDefects(Cause.die(thrown), where, {}, wrapped))\n    throw failed\n",
    to: "    throw failed\n",
    killedBy: [
      [
        "src/start.test.ts",
        "what the thunk throws outside every site is recorded as it is, after the defect it was saying, never thrown to the sender, and ends the run"
      ]
    ]
  },
  // What the engine gives a testing tool, which the run uses only through their defaults (`docs/records/one-engine.md`,
  // "What the engine gets"): where each is told or called, and what each does.
  {
    name: "send tells a message ignored that onIgnored died of",
    file: "src/engine.ts",
    from: "        if (Opt.isNone(attempt(\"onIgnored\", () => onIgnored(ignored)))) return Opt.none()\n",
    to: "        attempt(\"onIgnored\", () => onIgnored(ignored))\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "send returns nothing for a message whose step a defect stopped, and applies nothing once the engine has died or ended"
      ]
    ]
  },
  {
    name: "send returns what the last message of its call came to",
    file: "src/engine.ts",
    from: "        if (first) arrived = came\n",
    to: "        arrived = came\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "send returns what its message came to, its state current unless a listener sent another, and nothing for one sent during a step"
      ]
    ]
  },
  {
    name: "a job that only tells, asked in a step, is done before the job of that step",
    file: "src/engine.ts",
    from: "        waiting.push({ gone: [], fresh: [], decided: [], done })\n",
    to: "        waiting.unshift({ gone: [], fresh: [], decided: [], done })\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "after calls done once every job before it is done, their commands started: outside a step, and in one after its job"
      ]
    ]
  },
  {
    name: "a job that only tells, asked outside a step, waits for the next call",
    file: "src/engine.ts",
    from: "        owe(offer)\n      },\n      owe\n",
    to: "      },\n      owe\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "after calls done once every job before it is done, their commands started: outside a step, and in one after its job"
      ]
    ]
  },
  {
    name: "a job that only tells never tells",
    file: "src/engine.ts",
    from: "      if (done !== undefined) done()\n",
    to: "",
    killedBy: [
      [
        "src/engine.test.ts",
        "after calls done once every job before it is done, their commands started: outside a step, and in one after its job"
      ]
    ]
  },
  {
    name: "a store keeps a job for each step, which nothing does",
    file: "src/engine.ts",
    from: "performed && (job.gone.length > 0 || job.fresh.length > 0 || job.decided.length > 0)",
    to: "(job.gone.length > 0 || job.fresh.length > 0 || job.decided.length > 0)",
    killedBy: [
      [
        "src/engine.test.ts",
        "a store keeps nothing of the steps it has applied: a hundred thousand grow its objects by less than 1 MB"
      ]
    ]
  },
  {
    name: "an engine keeps no job for its fiber of effects",
    file: "src/engine.ts",
    from: "assemble(config, true)",
    to: "assemble(config, false)",
    killedBy: [
      [
        "src/engine.test.ts",
        "after calls done once every job before it is done, their commands started: outside a step, and in one after its job"
      ],
      ["src/run.test.ts", "a defect in a command ends the run, which dies with it and with where it happened"]
    ]
  },
  {
    name: "send applies a message as a dispatch's",
    file: "src/engine.ts",
    from: "    send: apply,\n",
    to: "    send: (message) => apply(message, Core.fromDispatch),\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "send applies a message at once as its source sends it, and active gives the keys of the current state, each with its start"
      ]
    ]
  },
  {
    name: "active gives the keys of no state",
    file: "src/engine.ts",
    from: "    active: () => active,\n",
    to: "    active: () => Core.noneActive,\n",
    killedBy: [
      [
        "src/engine.test.ts",
        "send applies a message at once as its source sends it, and active gives the keys of the current state, each with its start"
      ]
    ]
  },
  {
    name: "the end of the engine marks nothing",
    file: "src/engine.ts",
    from: "      stopped = true\n      resume(Effect.void)\n",
    to: "      resume(Effect.void)\n",
    killedBy: [
      ["src/engine.test.ts", "once the end has stopped the engine, nothing sent is applied"],
      [
        "src/engine.test.ts",
        "send returns nothing for a message whose step a defect stopped, and applies nothing once the engine has died or ended"
      ]
    ]
  },
  {
    name: "the end of the engine goes on before it is marked",
    file: "src/engine.ts",
    from: "      stopped = true\n      resume(Effect.void)\n",
    to: "      resume(Effect.void)\n      stopped = true\n",
    killedBy: [
      [
        "src/start.test.ts",
        "applies nothing from its first moment on, begun in a step too: not what a command sends as the end stops it"
      ]
    ]
  },
  {
    name: "a message that nobody applies is kept",
    file: "src/engine.ts",
    from: "      pending.length = 0\n",
    to: "",
    killedBy: [
      ["src/engine.test.ts", "a message sent once the engine applies nothing is let go of"]
    ]
  },
  {
    name: "a program started is run twice",
    file: "src/run.ts",
    from: "      if (begun) return Effect.die(",
    to: "      if (begun && false) return Effect.die(",
    killedBy: [
      ["src/start.test.ts", "is run once: a second run dies, and the first goes on"]
    ]
  },
  {
    name: "the run marks its start, and ends, outside a region nothing interrupts",
    guarantees: ["Nothing ends in silence"],
    file: "src/run.ts",
    from: "  const run = Effect.uninterruptibleMask((restore) =>\n",
    to: "  const run = ((region) => Effect.suspend(() => region((effect) => effect)))("
      + "(restore: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>) =>\n",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "run: never begun, or stopped, with no fiber left and nothing held, wherever the interruption reaches it"
      ]
    ]
  },
  {
    name: "the engine's run ends without the mark of the end, though its scope closed without its stop",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "        Effect.tap(() => end)\n",
    to: "",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "run: never begun, or stopped, with no fiber left and nothing held, wherever the interruption reaches it"
      ]
    ]
  },
  {
    name: "a command that was answered is still without an answer",
    file: "src/engine.ts",
    from: "    unanswered.delete(source)\n",
    to: "",
    killedBy: [
      [
        "src/start.test.ts",
        "with its last state and the commands that have no answer in it, in order: none that answered, or that ended with no message"
      ],
      ["src/start.test.ts", "without a command whose answer update rejected"]
    ]
  },
  {
    name: "a command that ended with no message is still without an answer",
    file: "src/engine.ts",
    from: "Effect.sync(() => void unanswered.delete(decided))",
    to: "Effect.void",
    killedBy: [
      [
        "src/start.test.ts",
        "with its last state and the commands that have no answer in it, in order: none that answered, or that ended with no message"
      ]
    ]
  },
  {
    name: "a command whose answer was rejected is still without an answer",
    file: "src/engine.ts",
    from: "        answered(source)\n",
    to: "",
    killedBy: [
      ["src/start.test.ts", "without a command whose answer update rejected"]
    ]
  },
  {
    name: "the commands of a step that leaves the very same state are not among those without an answer",
    file: "src/engine.ts",
    from: "          answered(source, decided)\n          queue(",
    to: "          queue(",
    killedBy: [
      [
        "src/start.test.ts",
        "with its last state and the commands that have no answer in it, in order: none that answered, or that ended with no message"
      ]
    ]
  },
  {
    name: "the commands of a step that makes a new state are not among those without an answer",
    file: "src/engine.ts",
    from: "        active = keys\n        answered(source, decided)\n",
    to: "        active = keys\n",
    killedBy: [
      [
        "src/start.test.ts",
        "with its last state and the commands that have no answer in it, in order: none that answered, or that ended with no message"
      ]
    ]
  },
  {
    name: "the commands of the first step are not among those without an answer",
    file: "src/engine.ts",
    from: "  answered(Core.fromDispatch, started.decided)\n",
    to: "",
    killedBy: [
      [
        "src/start.test.ts",
        "with its last state and the commands that have no answer in it, in order: none that answered, or that ended with no message"
      ],
      ["src/start.test.ts", "from which it goes on, and gives the commands of that step again if it dies again"]
    ]
  },
  {
    name: "a command is answered before onApplied hears its answer",
    file: "src/engine.ts",
    from: "        if (Opt.isNone(attempt(\"onApplied\"",
    to: "        answered(source, decided)\n        if (Opt.isNone(attempt(\"onApplied\"",
    killedBy: [
      ["src/start.test.ts", "with the command whose answer onApplied dies of, and none of the step that it made"]
    ]
  },
  {
    name: "a command is answered before the keys of the state that its answer makes are known",
    file: "src/engine.ts",
    from: "        const reconciled = attempt(\"subscriptions\"",
    to: "        answered(source, decided)\n        const reconciled = attempt(\"subscriptions\"",
    killedBy: [
      [
        "src/start.test.ts",
        "with the command whose answer subscriptions dies of the state of, and none of the step that it made"
      ]
    ]
  },
  {
    name: "a store keeps each command that nothing answers",
    file: "src/engine.ts",
    from: "    if (!performed) return\n",
    to: "",
    killedBy: [
      [
        "src/engine.test.ts",
        "a store keeps nothing of the steps it has applied: a hundred thousand grow its objects by less than 1 MB"
      ]
    ]
  },
  {
    name: "onDied hears the end of a run that met no defect",
    file: "src/engine.ts",
    from: "      if (!dead()) return\n",
    to: "",
    killedBy: [
      [
        "src/start.test.ts",
        "and nothing of a run interrupted that met no defect, where one that dies as it is stopped is heard"
      ]
    ]
  },
  {
    name: "onDied hears a death before the end of the run",
    file: "src/engine.ts",
    from: "Effect.andThen(dying), Effect.scoped))).pipe(\n        Effect.tap(() => end)\n      )\n"
      + "    return {\n      effects: effectsIn,\n      died: dying,\n      run,\n      tellDeath,\n",
    to: "Effect.andThen(dying), Effect.tap(() => Effect.sync(tellDeath)), Effect.scoped))).pipe(\n"
      + "        Effect.tap(() => end)\n      )\n"
      + "    return {\n      effects: effectsIn,\n      died: dying,\n      run,\n      tellDeath: () => undefined,\n",
    killedBy: [
      [
        "src/start.test.ts",
        "once every command and every subscription has ended, and has released what it held, before whoever runs the program is told of the end"
      ]
    ]
  },
  {
    name: "onDied is told of a death before the thunk that reads what the run died of",
    file: "src/run.ts",
    from: "        Effect.flatMap((exit) => {\n"
      + "          // Once every fiber has ended, so that a program started again finds released what this one held, and in the\n"
      + "          // thunk of the read: a defect that a renderer gives `die` at a yield before it is told, and one after is in no\n"
      + "          // cause.\n"
      + "          engine?.tellDeath()\n",
    to: "        Effect.tap(() => Effect.sync(() => engine?.tellDeath())),\n        Effect.flatMap((exit) => {\n",
    killedBy: [
      [
        "src/start.test.ts",
        "wherever the scheduler yields as a run is stopped: a run that dies of what a renderer gives then is heard"
      ]
    ]
  },
  {
    name: "the end reads the fibers to stop before it has stopped the fiber of effects",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "effects === undefined ? Effect.void : stopping(effects)",
    to: "Effect.void",
    killedBy: [
      [
        "src/engine.test.ts",
        "a command whose runCommand begins the end of the engine as it is called is interrupted by that end"
      ],
      ["src/engine.test.ts", "a subscription that begins the end of the engine as it starts is interrupted by that end"]
    ]
  },
  {
    name: "a defect in onDied is said to be in render",
    guarantees: ["Nothing ends in silence"],
    file: "src/engine.ts",
    from: "attempt(\"onDied\", ",
    to: "attempt(\"render\", ",
    killedBy: [
      ["src/start.test.ts", "and what onDied throws is a defect of the run beside the others, in onDied"]
    ]
  },
  {
    name: "Host tells onDied of a program that it ended itself, and that died of nothing",
    file: "bridges/react.ts",
    from: "      if (!over) onDied?.(step)\n",
    to: "      onDied?.(step)\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "onDied hears nothing of a program that Host ended before its run began, which died of nothing"
      ]
    ]
  },
  {
    name: "a started program says that its effects began before the fiber of effects has done the first jobs",
    file: "src/run.ts",
    from: "      if (engine !== undefined && began !== undefined) engine.after(began)\n",
    to: "      if (engine !== undefined && began !== undefined) began()\n",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "drive fails, as the run dies, on a defect of what a subscription releases when the scenario ends"
      ],
      [
        "src/testing/contract.test.ts",
        "drive fails, as rehearse does, with the defect first, then with what the scenario ended with"
      ]
    ]
  },
  // The testing tools (`docs/records/synchronous-dispatch.md`, stage 2).
  {
    name: "rehearse forks the fiber of a command, and stops it, outside a region nothing interrupts",
    file: "src/testing/rehearse.ts",
    from: "    Effect.uninterruptibleMask((restore) =>\n      call(() => {\n",
    to: "    ((region: any) => region((effect: any) => effect))((restore: any) =>\n      call(() => {\n",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "rehearse: never begun, or stopped, with no fiber left and nothing held, wherever the interruption reaches it"
      ],
      ["src/testing/contract.test.ts", "begins its effect in rehearse"],
      [
        "src/testing/rehearse.test.ts",
        "a defect of what the command it was running releases fails it, once, before the interruption"
      ]
    ]
  },
  {
    name: "a call of rehearse waits for its command where nothing may interrupt it",
    file: "src/testing/rehearse.ts",
    from: "Effect.ensuring(restore(Fiber.await(fiber)), stopping(fiber))",
    to: "Effect.ensuring(Fiber.await(fiber), stopping(fiber))",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "rehearse: never begun, or stopped, with no fiber left and nothing held, wherever the interruption reaches it"
      ],
      ["src/testing/contract.test.ts", "begins its effect in rehearse"],
      [
        "src/testing/rehearse.test.ts",
        "while a command runs, it ends interrupted, with no defect, once the command has released what it held"
      ],
      [
        "src/testing/rehearse.test.ts",
        "a defect of what the command it was running releases fails it, once, before the interruption"
      ]
    ]
  },
  {
    name: "rehearse forks the fiber of a command to begin at a later turn",
    file: "src/testing/rehearse.ts",
    from: "Effect.forkChild(running, { startImmediately: true })",
    to: "Effect.forkChild(running)",
    killedBy: [
      ["src/testing/contract.test.ts", "begins its effect in rehearse"]
    ]
  },
  {
    name: "rehearse plays its scenario where nothing may interrupt it",
    file: "src/testing/rehearse.ts",
    from: "Effect.exit(restore(scenario(rehearsal)))",
    to: "Effect.exit(scenario(rehearsal))",
    killedBy: [
      ["src/testing/contract.test.ts", "begins its effect in rehearse"],
      [
        "src/testing/contract.test.ts",
        "rehearse: never begun, or stopped, with no fiber left and nothing held, wherever the interruption reaches it"
      ],
      [
        "src/testing/rehearse.test.ts",
        "while a command runs, it ends interrupted, with no defect, once the command has released what it held"
      ],
      [
        "src/testing/rehearse.test.ts",
        "a defect of what the command it was running releases fails it, once, before the interruption"
      ]
    ]
  },
  {
    name: "rehearse reads the register as it ends outside a region nothing interrupts",
    file: "src/testing/rehearse.ts",
    from: "Effect.uninterruptibleMask((restore) =>\n"
      + "    Effect.flatMap(Effect.exit(restore(scenario(rehearsal))), (ended) => endedWith(register.all(), ended))\n  )\n",
    to: "Effect.flatMap(Effect.exit(scenario(rehearsal)), (ended) => endedWith(register.all(), ended))\n",
    killedBy: [
      [
        "src/testing/rehearse.test.ts",
        "a defect of what the command it was running releases fails it, once, before the interruption"
      ]
    ]
  },
  {
    name: "drive forks its run, and stops it, outside a region nothing interrupts",
    file: "src/testing/drive.ts",
    from: "  return yield* Effect.uninterruptibleMask(Effect.fnUntraced(function*(restore) {\n",
    to: "  return yield* ((region) => Effect.suspend(() => region((effect) => effect)))(Effect.fnUntraced(function*("
      + "restore: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>) {\n",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "drive: never begun, or stopped, with no fiber left and nothing held, wherever the interruption reaches it"
      ],
      ["src/testing/drive.test.ts", "fails on a defect of what a subscription releases"]
    ]
  },
  {
    name: "rehearse keeps only the program's defects",
    file: "src/testing/rehearse.ts",
    from: "const register = makeDeaths(() => true)",
    to:
      "const register = makeDeaths((defect) => (defect as { readonly _tag?: unknown } | null)?._tag === \"ProgramDefect\")",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "rehearse fails, as the run dies, of both, the defect of update first, on a message the test sends"
      ],
      [
        "src/testing/contract.test.ts",
        "rehearse fails, as the run dies, of both, the defect of update first, on a command's answer"
      ],
      [
        "src/testing/contract.test.ts",
        "rehearse fails, as the run dies, of both, the defect of update first, on a subscription's message"
      ]
    ]
  },
  {
    name: "rehearse plays its scenario though the first state died",
    file: "src/testing/rehearse.ts",
    from: "  readEach(app, () => undefined)\n  yield* call(() => Effect.void)\n",
    to: "  readEach(app, () => undefined)\n",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "rehearse fails in subscriptions, then in render, as the run dies, on a first state whose view model is a defect too"
      ],
      [
        "src/testing/contract.test.ts",
        "drive fails, as rehearse does, on a first state that dies, alone: the scenario that would catch it never begins"
      ]
    ]
  },
  {
    name: "hear takes the first of the keys select matches",
    file: "src/testing/rehearse.ts",
    from: "if (matched.length === 1) return matched[0]!",
    to: "if (matched.length >= 1) return matched[0]!",
    killedBy: [
      [
        "src/testing/rehearse.test.ts",
        "hear fails the test when select matches more than one key, naming each"
      ]
    ]
  },
  {
    name: "a program's interruption beside the run's stop of the fiber is no defect",
    guarantees: ["Nothing ends in silence"],
    file: "src/core.ts",
    from: "!Cause.isDieReason(reason) && !stops(reason, fiber)",
    to: "!Cause.isDieReason(reason)\n"
      + "    && !(Cause.isInterruptReason(reason) && cause.reasons.some((stop) => stops(stop, fiber)))",
    killedBy: [
      [
        "src/run.test.ts",
        "of a command, before the run stops it as it releases, is a defect in the command, beside the stop"
      ]
    ]
  },
  {
    name: "a runCommand that throws before its effect in the run is no defect of its command",
    file: "src/engine.ts",
    from: "          Effect.suspend(() => runCommand(decided.command)),\n",
    to: "          runCommand(decided.command),\n",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "the run dies in a command, on a runCommand that throws before it returns its effect"
      ]
    ]
  },
  {
    name: "a runCommand that throws before its effect in rehearse is no defect of its command",
    file: "src/testing/rehearse.ts",
    from: "calling(() => runCommand(command))",
    to: "runCommand(command)",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "rehearse fails, as the run dies, in a command, on a runCommand that throws before it returns its effect"
      ]
    ]
  },
  {
    name: "a call of rehearse is decided after the first defect",
    file: "src/testing/rehearse.ts",
    from: "Effect.suspend(() => Opt.getOrElse(failed(), decide))",
    to: "Effect.suspend(decide)",
    killedBy: [
      [
        "src/testing/rehearse.test.ts",
        "after a defect of the program, what the test asks for fails with it, and the state is still read"
      ],
      [
        "src/testing/rehearse.test.ts",
        "after a defect, send, run, runAll, hear and viewModel fail with it, and state, pending, events and ignored stay readable"
      ],
      ["src/testing/rehearse.test.ts", "run calls no runCommand once a command has died"]
    ]
  },
  {
    name: "rehearse reads the view model after the first defect",
    file: "src/testing/rehearse.ts",
    from: "viewModel: call(() => Effect.succeed(app.viewModel())),",
    to: "viewModel: Effect.sync(() => app.viewModel()),",
    killedBy: [
      [
        "src/testing/rehearse.test.ts",
        "after a defect of the program, what the test asks for fails with it, and the state is still read"
      ]
    ]
  },
  {
    name: "rehearse stops the fiber of a command with no mark of its own",
    file: "src/testing/rehearse.ts",
    from: "Effect.ensuring(restore(Fiber.await(fiber)), stopping(fiber))",
    to: "Effect.ensuring(restore(Fiber.await(fiber)), Fiber.interrupt(fiber))",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "rehearse: never begun, or stopped, with no fiber left and nothing held, wherever the interruption reaches it"
      ],
      [
        "src/testing/rehearse.test.ts",
        "a defect of what the command it was running releases fails it, once, before the interruption"
      ],
      [
        "src/testing/rehearse.test.ts",
        "while a command runs, it ends interrupted, with no defect, once the command has released what it held"
      ]
    ]
  },
  // A testing tool names a value in its errors by one function (`failure` in `testing/failure.ts`), in the fiber of the
  // call that fails: what a value throws as it is named is the failure's cause, never a defect, nor a fiber's death.
  {
    name: "a value that throws as a tool names it takes the place of the tool's error",
    file: "src/testing/failure.ts",
    from: "      thrown.push(threw)\n      return unnamed\n",
    to: "      throw threw\n",
    killedBy: [
      [
        "src/testing/rehearse.test.ts",
        "a hear that matches no key, of a key that throws as it is named, fails the test, and the rehearsal ends"
      ],
      [
        "src/testing/rehearse.test.ts",
        "a send that update rejects, of a message whose tag throws, fails with the tool's error"
      ],
      [
        "src/testing/rehearse.test.ts",
        "a run that matches nothing, and the commands left, whose tags throw, fail with the tool's error"
      ],
      [
        "src/testing/apply-all.test.ts",
        "a rejection of a message whose tag throws fails all the same, with what it threw as the cause"
      ]
    ]
  },
  {
    name: "a tool's error loses what a value threw as it was named",
    file: "src/testing/failure.ts",
    from:
      "new Error(said, { cause: thrown.length === 1 ? first : new AggregateError(thrown, \"What the values threw\") })",
    to: "new Error(said)",
    killedBy: [
      [
        "src/testing/rehearse.test.ts",
        "a hear that matches no key, of a key that throws as it is named, fails the test, and the rehearsal ends"
      ],
      [
        "src/testing/rehearse.test.ts",
        "a send that update rejects, of a message whose tag throws, fails with the tool's error"
      ],
      [
        "src/testing/rehearse.test.ts",
        "a run that matches nothing, and the commands left, whose tags throw, fail with the tool's error"
      ],
      [
        "src/testing/apply-all.test.ts",
        "a rejection of a message whose tag throws fails all the same, with what it threw as the cause"
      ]
    ]
  },
  {
    name: "a tool's error keeps only the first of what the values it names threw",
    file: "src/testing/failure.ts",
    from: "thrown.length === 1 ? first : new AggregateError(thrown, \"What the values threw\")",
    to: "first",
    killedBy: [
      [
        "src/testing/rehearse.test.ts",
        "a run that matches nothing, and the commands left, whose tags throw, fail with the tool's error"
      ]
    ]
  },
  {
    name: "ignored gives the list that a rehearsal adds to",
    file: "src/testing/rehearse.ts",
    from: "[...ignored] as ReadonlyArray<Message>",
    to: "ignored as ReadonlyArray<Message>",
    killedBy: [
      [
        "src/testing/rehearse.test.ts",
        "what ignored gave does not change as a later message is ignored"
      ]
    ]
  },
  {
    name: "a message that the test sends and update rejects is listed in ignored",
    file: "src/testing/rehearse.ts",
    from: "        if (rejected !== undefined) return rejected()\n        ignored.push(message)\n",
    to: "        ignored.push(message)\n        if (rejected !== undefined) return rejected()\n",
    killedBy: [
      [
        "src/testing/rehearse.test.ts",
        "a message that the test sends and update rejects is not in ignored: its send fails the test"
      ]
    ]
  },
  {
    name: "rehearse forgets the commands of a step",
    file: "src/testing/rehearse.ts",
    from: "        ledger = Ledger.owe(ledger, step.decided)\n",
    to: "",
    killedBy: [
      [
        "src/testing/rehearse.test.ts",
        "when a command is still pending at the end, since its answer would still arrive"
      ]
    ]
  },
  {
    name: "rehearse forgets the commands of the first step",
    file: "src/testing/rehearse.ts",
    from: "  let ledger = Ledger.owe(Ledger.start<Decided<Command>>(), first)\n",
    to: "  let ledger = Ledger.start<Decided<Command>>()\n",
    killedBy: [
      ["src/testing/rehearse.test.ts", "runAll runs the commands that the commands it runs start"]
    ]
  },
  {
    name: "a call whose step met a defect returns",
    file: "src/testing/rehearse.ts",
    from: "    return Opt.getOrElse(failed(), () => Effect.void)\n",
    to: "    return Effect.void\n",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "rehearse applies the message whose view model dies, as the run does, and its call and what is asked after fail with the defect"
      ],
      [
        "src/testing/rehearse.test.ts",
        "a hear that applies a message whose view model throws fails with the defect, and so does the rehearsal"
      ]
    ]
  },
  {
    name: "a call whose message came to nothing fails with a bug of the tool, not with the defect",
    file: "src/testing/rehearse.ts",
    from: "      return Opt.getOrElse(\n        failed(),\n        () =>",
    to: "      return Opt.getOrElse(\n        Opt.none<Effect.Effect<never>>(),\n        () =>",
    killedBy: [
      ["src/testing/rehearse.test.ts", "a send and a hear whose update throws fail with the defect"],
      ["src/testing/rehearse.test.ts", "a defect the scenario catches fails it all the same, first, and once"]
    ]
  },
  {
    name: "rehearse ends with what its scenario ended with, not with the defects first",
    file: "src/testing/rehearse.ts",
    from: "(ended) => endedWith(register.all(), ended)",
    to: "(ended) => ended",
    killedBy: [
      ["src/testing/rehearse.test.ts", "a defect the scenario catches fails it all the same, first, and once"]
    ]
  },
  {
    name: "rehearse lets a command still pending at the end go",
    file: "src/testing/rehearse.ts",
    from: "  if (pending.length > 0) {\n",
    to: "  if (false) {\n",
    killedBy: [
      [
        "src/testing/rehearse.test.ts",
        "when a command is still pending at the end, since its answer would still arrive"
      ]
    ]
  },
  {
    name: "rehearse interrupted leaves the fiber of a command to end by itself",
    file: "src/testing/rehearse.ts",
    from: "Effect.ensuring(restore(Fiber.await(fiber)), stopping(fiber))",
    to: "restore(Fiber.await(fiber))",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "rehearse: never begun, or stopped, with no fiber left and nothing held, wherever the interruption reaches it"
      ],
      [
        "src/testing/rehearse.test.ts",
        "a defect of what the command it was running releases fails it, once, before the interruption"
      ]
    ]
  },
  {
    name: "a run whose command died returns the command",
    file: "src/testing/rehearse.ts",
    from: "Opt.getOrElse(failed(), () => Effect.succeedSome(command))",
    to: "Effect.succeedSome(command)",
    killedBy: [
      ["src/testing/rehearse.test.ts", "run calls no runCommand once a command has died"],
      [
        "src/testing/rehearse.test.ts",
        "a run answered by a message whose view model throws fails with the defect, and so does the rehearsal"
      ]
    ]
  },
  {
    name: "drive wakes its waits inside the step",
    file: "src/testing/drive.ts",
    from: "    owe(wake)\n",
    to: "    wake()\n",
    killedBy: [
      [
        "src/testing/drive.test.ts",
        "the driver's dispatch, made by a wait that a step wakes, has applied its message when it returns"
      ]
    ]
  },
  {
    name: "a wait of drive reads the latest view model alone",
    file: "src/testing/drive.ts",
    from: "const viewModel = viewModels[held.at - oldest] as ViewModel",
    to: "const viewModel = viewModels[viewModels.length - 1] as ViewModel",
    killedBy: [
      [
        "src/testing/drive.test.ts",
        "a wait looks at the view model of the state that woke it, though another wait woken by it sent first"
      ]
    ]
  },
  {
    name: "a wait of drive begins at the oldest view model kept",
    file: "src/testing/drive.ts",
    from: "const held = { at: oldest + viewModels.length - 1 }",
    to: "const held = { at: oldest }",
    killedBy: [
      [
        "src/testing/drive.test.ts",
        "a new wait begins at the current view model, though another wait has still to read one made before it"
      ]
    ]
  },
  {
    name: "drive keeps every view model it reads",
    file: "src/testing/drive.ts",
    from: "    viewModels.push(viewModel)\n    trim()\n",
    to: "    viewModels.push(viewModel)\n",
    killedBy: [
      [
        "src/testing/drive.test.ts",
        "are let go: of two hundred states made after a wait that ran out of patience, a collection leaves a few at most"
      ]
    ]
  },
  {
    name: "a wait of drive that ends keeps its place",
    file: "src/testing/drive.ts",
    from: "(at) => Effect.sync(at.release)",
    to: "() => Effect.void",
    killedBy: [
      [
        "src/testing/drive.test.ts",
        "are let go: of two hundred states made after a wait that ran out of patience, a collection leaves a few at most"
      ]
    ]
  },
  {
    name: "drive goes on after a defect of the program until the scenario ends",
    file: "src/testing/drive.ts",
    from: "      { flags, onEvent: (event) => events.push(event) },\n      deaths,\n",
    to: "      { flags, onEvent: (event) => events.push(event) },\n      { ...deaths, died: Effect.never },\n",
    killedBy: [
      ["src/testing/drive.test.ts", "a defect of the program fails the scenario"],
      [
        "src/testing/drive.test.ts",
        "a subscription of init that dies fails a scenario waiting for a view model, before its patience"
      ]
    ]
  },
  {
    name: "drive reads a view model after the first defect",
    file: "src/testing/drive.ts",
    from: "Arr.isReadonlyArrayNonEmpty(dies)",
    to: "false",
    killedBy: [
      ["src/testing/drive.test.ts", "after a defect of the program, viewModel fails with it"]
    ]
  },
  {
    name: "drive begins its scenario before the run has started the effects of the first state",
    file: "src/testing/drive.ts",
    from: "Effect.flatMap(began, () =>",
    to: "Effect.flatMap(Effect.void, () =>",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "drive fails, as the run dies, on a defect of what a subscription releases when the scenario ends"
      ],
      [
        "src/testing/contract.test.ts",
        "drive fails, as rehearse does, on a first state that dies, alone: the scenario that would catch it never begins"
      ],
      ["src/testing/contract.test.ts", "in drive, through the run's dispatch, it reaches no update"]
    ]
  },
  {
    name: "drive begins its scenario though the first state died",
    file: "src/testing/drive.ts",
    from: "if (!deaths.dead()) Deferred.doneUnsafe(running, Effect.void)",
    to: "Deferred.doneUnsafe(running, Effect.void)",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "the scenario of drive never begins on a first state that died, though each fiber yields at each operation"
      ]
    ]
  },
  {
    name: "drive ends with what the scenario ended with, before the defects",
    file: "src/testing/drive.ts",
    from: "    return yield* endedWith(deaths.all(), Opt.getOrElse(outcome, () => stopped))\n",
    to: "    return yield* Opt.getOrElse(outcome, () => stopped)\n",
    killedBy: [
      [
        "src/testing/drive.test.ts",
        "a wait matches a view model read before a defect of a later view model, and drive ends with the defect first all the same"
      ]
    ]
  },
  // The bridges (`docs/records/synchronous-dispatch.md`, stage 3): each check of the bridges to snabbdom and to
  // React, and of `messagesSentBy`.
  {
    name: "the snabbdom bridge draws a notice at once, in the task that sent it",
    file: "bridges/snabbdom.ts",
    from: "    queueMicrotask(() => {\n",
    to: "    ;((draw: () => void) => draw())(() => {\n",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "a notice from a command is drawn in a microtask, once"
      ],
      ["bridges/snabbdom.test.ts", "is drawn once that patch is done, in a microtask of its own, and the run goes on"]
    ]
  },
  {
    name: "the snabbdom bridge draws a rejected message of its view's not at all",
    file: "bridges/snabbdom.ts",
    from: "    app.dispatch(message)\n    notice()\n",
    to: "    app.dispatch(message)\n",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "a key typed once it is locked is rejected, and the element shows the program's value again at once"
      ],
      [
        "bridges/snabbdom.test.ts",
        "once frozen, a key in the textarea and a click on the checkbox are rejected, and both show the view model again"
      ]
    ]
  },
  {
    name: "the snabbdom bridge draws once it is stopped",
    file: "bridges/snabbdom.ts",
    from: "if (!stopped) attempt()",
    to: "attempt()",
    killedBy: [
      ["bridges/snabbdom.test.ts", "a draw asked for before the bridge is stopped is not made once it is stopped"]
    ]
  },
  {
    name: "the snabbdom bridge patches again the view model it drew last",
    file: "bridges/snabbdom.ts",
    from: "if (Opt.isNone(last) || last.value !== viewModel) {",
    to: "if (true) {",
    killedBy: [
      ["bridges/snabbdom.test.ts", "a rejected click draws no tree again, and the element keeps what was typed"],
      [
        "bridges/snabbdom.test.ts",
        "a key typed once it is locked is rejected, and the element shows the program's value again at once"
      ]
    ]
  },
  {
    name: "the snabbdom bridge gives no controlled element its prop back",
    file: "bridges/snabbdom.ts",
    from: "    controlled.giveBack()\n",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "a key typed once it is locked is rejected, and the element shows the program's value again at once"
      ],
      [
        "bridges/snabbdom.test.ts",
        "once frozen, a key in the textarea and a click on the checkbox are rejected, and both show the view model again"
      ]
    ]
  },
  {
    name: "the snabbdom bridge keeps an element drawn without a value among the controlled ones",
    file: "bridges/snabbdom.ts",
    from: "\"checked\" in props)) return forget(element)",
    to: "\"checked\" in props)) return",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "drawn in the same place without a value, keeps what is typed into it through later draws"
      ]
    ]
  },
  {
    name: "the snabbdom bridge runs, for an event under way, the handlers that a draw during it gave",
    file: "bridges/snabbdom.ts",
    from: "path.get(event.currentTarget as Element)",
    to: "drawn.get(event.currentTarget as Element)",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "gives the page no handler for the event under way: a click that opens a panel does not close it"
      ],
      [
        "bridges/snabbdom.test.ts",
        "takes from the page no handler for the event under way: a click that closes a panel is heard by the page too"
      ],
      [
        "bridges/snabbdom.test.ts",
        "takes no handler from an element that it removes: a click that deletes a row is heard by the row too"
      ],
      [
        "bridges/snabbdom.test.ts",
        "changes no handler for the event under way: a click that a button and its row choose by does not undo itself"
      ],
      ["bridges/snabbdom.test.ts", "a second draw during the event changes no handler of it either"]
    ]
  },
  {
    name: "the snabbdom bridge takes change alone for an event that reports",
    file: "bridges/snabbdom.ts",
    from: "of [\"input\", \"change\"])",
    to: "of [\"change\"])",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "gives a text field that reports with input and with change its prop back once its input is rejected"
      ]
    ]
  },
  {
    name: "the snabbdom bridge takes input alone for an event that reports",
    file: "bridges/snabbdom.ts",
    from: "of [\"input\", \"change\"])",
    to: "of [\"input\"])",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "gives a checkbox its prop back once its change has reported what was clicked, and the program rejected it"
      ]
    ]
  },
  {
    name:
      "the snabbdom bridge gives an element that the user has changed its prop back, before the element has reported",
    file: "bridges/snabbdom.ts",
    from: "if (was?.value !== props.value || was?.checked !== props.checked || !isHeard(drawn)) {\n",
    to: "{\n",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "leaves a select as the user changed it, however many draws come, until it reports the choice"
      ],
      [
        "bridges/snabbdom.test.ts",
        "leaves a checkbox as its click toggled it, in a row that hears the click before the checkbox reports it"
      ]
    ]
  },
  {
    name: "the snabbdom bridge waits for the report of an element that a draw has locked",
    file: "bridges/snabbdom.ts",
    from: " || !isHeard(drawn)) {",
    to: ") {",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "gives a checkbox its prop back where its form locks it as it hears the checkbox's input"
      ]
    ]
  },
  {
    name:
      "the snabbdom bridge leaves a select that has yet to report as the user changed it, though the program has set it",
    file: "bridges/snabbdom.ts",
    from: "was?.value !== props.value || ",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "gives a select the other value that the program has set, though the select has yet to report the user's choice"
      ],
      [
        "bridges/snabbdom.test.ts",
        "gives a select that has yet to report the other value that the program has set, with an option that the same draw adds"
      ]
    ]
  },
  {
    name: "the snabbdom bridge gives a radio what it held before the patch, though the program has set it",
    file: "bridges/snabbdom.ts",
    from: "was?.checked !== props.checked || ",
    to: "",
    killedBy: [
      ["bridges/snabbdom.test.ts", "checks the radio of the size that the program has set, and unchecks the other"]
    ]
  },
  {
    name: "the snabbdom bridge leaves an element as the user changed it, though its own handler has heard it report",
    file: "bridges/snabbdom.ts",
    from: "      for (const each of isRadio(element) ? radios() : [element]) known.set(each, heldBy(each))\n",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "gives a text field that reports with input and with change its prop back once its input is rejected"
      ],
      [
        "bridges/snabbdom.test.ts",
        "gives a checkbox its prop back once its change has reported what was clicked, and the program rejected it"
      ]
    ]
  },
  {
    name: "the snabbdom bridge gives a checkbox its prop back, though the user has changed it since its last report",
    file: "bridges/snabbdom.ts",
    from: " && reported.checked === checked",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "leaves a checkbox as its click toggled it, where the row's click unlocks it after one that found it locked"
      ]
    ]
  },
  {
    name:
      "the snabbdom bridge gives a checkbox the value that it had before the patch, though the view does not control it",
    file: "bridges/snabbdom.ts",
    from: "value: props.value === undefined ? undefined : value",
    to: "value",
    killedBy: [
      ["bridges/snabbdom.test.ts", "leaves the value of a checkbox to its attribute, which a draw changes"]
    ]
  },
  {
    name: "the snabbdom bridge gives a select its prop back, as the user makes again the choice that a draw took back",
    file: "bridges/snabbdom.ts",
    from: "    else known.delete(element)\n",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "leaves a select as the user changed it again, to the choice that a draw has taken back"
      ]
    ]
  },
  {
    name: "the snabbdom bridge gives a text field its prop back, though the user has typed in it since its last report",
    file: "bridges/snabbdom.ts",
    from: "reported.value === value && ",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "leaves a text field as the user went on typing in it, after a report that sent nothing"
      ]
    ]
  },
  {
    name: "the snabbdom bridge waits for the radio that a click unchecked to report",
    file: "bridges/snabbdom.ts",
    from: "isRadio(element) ? radios() : [element]",
    to: "[element]",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "checks again the radio that a click unchecked, once the radio clicked has reported, and the program rejected it: [ \"small\", \"large\" ]"
      ],
      [
        "bridges/snabbdom.test.ts",
        "checks again the radio that a click unchecked, once the radio clicked has reported, and the program rejected it: [ \"large\", \"small\" ]"
      ]
    ]
  },
  {
    name:
      "the snabbdom bridge waits for the radio that a click unchecked to report, though the draw removes the radio clicked",
    file: "bridges/snabbdom.ts",
    from: "    drop(element)\n    controlled.delete",
    to: "    controlled.delete",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "checks again the radio that a click unchecked, where the draw removes the radio clicked"
      ]
    ]
  },
  {
    name:
      "the snabbdom bridge waits for the radio that a click unchecked to report, though the draw has unchecked the radio clicked",
    file: "bridges/snabbdom.ts",
    from: "      drop(element)\n      owed",
    to: "      owed",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "checks again the radio that a click unchecked, where the draw gives a locked radio its prop back"
      ]
    ]
  },
  {
    name: "the snabbdom bridge gives every radio its prop back as a draw removes one that the program had checked",
    file: "bridges/snabbdom.ts",
    from: "controlled.get(element)?.props.checked !== false || ",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "leaves a radio as its click checked it, where the draw removes the radios of another group"
      ]
    ]
  },
  {
    name: "the snabbdom bridge leaves a radio that has yet to report unchecked, where the patch has checked another",
    file: "bridges/snabbdom.ts",
    from: "before.set(element, { checked, value",
    to: "before.set(element, { value",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "leaves a radio as its click checked it, where the draw has the program check another of its group"
      ]
    ]
  },
  {
    name:
      "the snabbdom bridge keeps an option that a patch has chosen in the place of the user's, or of the view model's",
    file: "bridges/snabbdom.ts",
    from: "value: props.value === undefined ? undefined : value",
    to: "value: undefined",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "a select that has yet to report, as a draw lists [ \"tea\", \"water\", \"coffee\" ], reports the drink chosen where it is listed, or the view model's: coffee"
      ],
      [
        "bridges/snabbdom.test.ts",
        "gives a select its prop back where the draw itself has changed what it holds, as it lists its options anew"
      ]
    ]
  },
  {
    name: "the snabbdom bridge leaves a select whose option was missing with none, once a draw lists it",
    file: "bridges/snabbdom.ts",
    from: "if (differs(element, props)) known.set(element, heldBy(element))\n    else known",
    to: "known",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "gives a select its prop back once a draw lists the option that has it, after [ \"\" ]"
      ],
      [
        "bridges/snabbdom.test.ts",
        "gives a select its prop back once a draw lists the option that has it, after [ \"coffee\" ]"
      ]
    ]
  },
  {
    name: "the snabbdom bridge leaves a select whose chosen option has gone with none",
    file: "bridges/snabbdom.ts",
    from: "        if (differs(element, held)) giveProps(element, props)\n",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "a select that has yet to report, as a draw lists [ \"tea\", \"water\" ], reports the drink chosen where it is listed, or the view model's: tea"
      ]
    ]
  },
  {
    name: "the snabbdom bridge gives a select what it held before the patch, though it is owed its prop",
    file: "bridges/snabbdom.ts",
    from: "held === undefined || owed.has(element)",
    to: "held === undefined",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "gives a select the other value that the program has set, though the select has yet to report the user's choice"
      ]
    ]
  },
  {
    name:
      "the snabbdom bridge waits for an element with no handler to report to the handler that a draw gave it during its report",
    file: "bridges/snabbdom.ts",
    from: " === undefined && isHeard(drawn))) return",
    to: " === undefined)) return",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "gives a range that the state locks its prop back, though its form unlocks the state as it hears the range's input"
      ],
      [
        "bridges/snabbdom.test.ts",
        "gives a range that the state locks its prop back, though its form unlocks the state as it hears the range's input, sent inside a mousedown that the form hears too"
      ]
    ]
  },
  {
    name: "the snabbdom bridge takes an element that hears change alone to have reported with its input",
    file: "bridges/snabbdom.ts",
    from: " || (type === \"input\" && drawn.on?.input === undefined && isHeard(drawn))) return",
    to: ") return",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "leaves a checkbox as its click toggled it until its change, in a form that hears its input first"
      ]
    ]
  },
  {
    name: "the snabbdom bridge waits for an element that hears input alone to send one after its change",
    file: "bridges/snabbdom.ts",
    from: "type === \"input\" && drawn.on?.input === undefined",
    to: "drawn.on?.[type] === undefined",
    killedBy: [
      ["bridges/snabbdom.test.ts", "gives a select that hears input alone its prop back in the draw after its change"]
    ]
  },
  {
    name: "the snabbdom bridge keeps a removed element among the controlled ones",
    file: "bridges/snabbdom.ts",
    from: "        if (elm instanceof Element) forget(elm)\n",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "removed, though the style module keeps it on screen as it fades, is left as it is through later draws"
      ]
    ]
  },
  {
    name: "the snabbdom bridge runs the handlers of an element that a draw has removed",
    file: "bridges/snabbdom.ts",
    from: "      if (elm !== undefined) drawn.delete(elm)\n",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "runs no handler of an element that a draw has removed, for an event that begins after"
      ]
    ]
  },
  {
    name: "the snabbdom bridge draws after an input that a handler of its target has heard",
    file: "bridges/snabbdom.ts",
    from: "drawn !== undefined && !isHeard(drawn)",
    to: "drawn !== undefined",
    killedBy: [
      ["bridges/snabbdom.test.ts", "gives an element whose handler has heard its input, and sent nothing, no prop back"]
    ]
  },
  {
    name: "the snabbdom bridge takes an element to have reported once its handlers have run",
    file: "bridges/snabbdom.ts",
    from: "{ capture: true, signal }",
    to: "{ signal }",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "gives a text field that reports with input and with change its prop back once its input is rejected"
      ]
    ]
  },
  {
    name: "the snabbdom bridge lets what a draw throws out of it",
    file: "bridges/snabbdom.ts",
    from: "    try {\n"
      + "      draw()\n"
      + "    } catch (error) {\n"
      + "      stop()\n"
      + "      app.die(error)\n"
      + "    }",
    to: "    draw()",
    killedBy: [
      ["bridges/snabbdom.test.ts", "by the view, ends the run at once, in render, and the handler gets nothing"],
      [
        "bridges/snabbdom.test.ts",
        "by makeViewModel, ends the run at once, with one defect, in render, and the handler gets nothing"
      ],
      ["bridges/snabbdom.test.ts", "by the view, ends the run, in render, and drawInto throws nothing"]
    ]
  },
  {
    name: "the snabbdom bridge does not die of what a draw throws",
    file: "bridges/snabbdom.ts",
    from: "      app.die(error)\n",
    to: "",
    killedBy: [
      ["bridges/snabbdom.test.ts", "by the view, ends the run at once, in render, and the handler gets nothing"],
      ["bridges/snabbdom.test.ts", "by the view, ends the run, in render, and drawInto throws nothing"]
    ]
  },
  {
    name: "the snabbdom bridge draws on once a draw threw",
    file: "bridges/snabbdom.ts",
    from: "      stop()\n      app.die(error)\n",
    to: "      app.die(error)\n",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "by the view, stops the bridge, which draws nothing more when a button on screen is clicked"
      ]
    ]
  },
  {
    name: "the snabbdom bridge does not draw after the input of an element with no handler to report it",
    file: "bridges/snabbdom.ts",
    from: "  root.addEventListener(\"input\", locked, { signal })\n",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "a checkbox that the state locks, drawn with no handler, shows the view model again once it is clicked"
      ]
    ]
  },
  {
    name: "the snabbdom bridge hears the inputs in its root once it is stopped",
    file: "bridges/snabbdom.ts",
    from: "    listening.abort()\n",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "once it is stopped, neither a new state nor an input in its root asks for a draw"
      ]
    ]
  },
  {
    name: "the snabbdom bridge hears the new states once it is stopped",
    file: "bridges/snabbdom.ts",
    from: "    unsubscribe()\n",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "once it is stopped, neither a new state nor an input in its root asks for a draw"
      ]
    ]
  },
  {
    name: "the snabbdom bridge lets what its first draw throws out of it",
    file: "bridges/snabbdom.ts",
    from: "  attempt()\n  return stop\n",
    to: "  draw()\n  return stop\n",
    killedBy: [
      ["bridges/snabbdom.test.ts", "by the view, ends the run, in render, and drawInto throws nothing"]
    ]
  },
  {
    name: "the snabbdom bridge moves the element that holds the focus",
    file: "bridges/snabbdom.ts",
    from: "if (focused === null || !node.contains(focused)) return",
    to: "if (true) return",
    killedBy: [
      ["bridges/snabbdom.test.ts", "does not move it, and moves the others around it: b"],
      ["bridges/snabbdom.test.ts", "does not move it, and moves the others around it: c"]
    ]
  },
  {
    name: "the snabbdom bridge leaves the siblings of the focus on their side of it, where its new place is before it",
    file: "bridges/snabbdom.ts",
    from: "let place = later ? node : node.nextSibling",
    to: "let place = later ? node : before",
    killedBy: [
      ["bridges/snabbdom.test.ts", "does not move it, and moves the others around it: b"],
      ["bridges/snabbdom.test.ts", "does not move it, and moves the others around it: c"]
    ]
  },
  {
    name: "the snabbdom bridge moves the siblings of the focus in the opposite order",
    file: "bridges/snabbdom.ts",
    from: "place = each\n",
    to: "\n",
    killedBy: [
      ["bridges/snabbdom.test.ts", "does not move it, and moves the others around it: c"],
      ["bridges/snabbdom.test.ts", "does not move it, and moves the others around it: d"]
    ]
  },
  {
    name: "the snabbdom bridge moves a row that fades, as it moves the siblings of the focus",
    file: "bridges/snabbdom.ts",
    from: "if (!removed.has(each)) {",
    to: "{",
    killedBy: [
      ["bridges/snabbdom.test.ts", "does not move a row that the style module keeps on screen while it fades"]
    ]
  },
  {
    name: "the snabbdom bridge has the page laid out before a fade once snabbdom has moved any row",
    file: "bridges/snabbdom.ts",
    from: "    if (\"moveBefore\" in parent)",
    to: "    isReset = true\n    if (\"moveBefore\" in parent)",
    killedBy: [
      [
        "bridges/snabbdom.test.ts",
        "asks for two layouts at most, however many rows it moves and however many fade in them: focus nowhere"
      ]
    ]
  },
  {
    name: "the React bridge reads the view model without subscribing",
    file: "bridges/react.ts",
    from: "view(useSyncExternalStore(app.subscribe, app.viewModel, app.viewModel), app.dispatch)",
    to: "view(app.viewModel(), app.dispatch)",
    killedBy: [
      ["bridges/react.test.ts", "a click on a drawn button reaches the program, and is drawn once the handler returns"]
    ]
  },
  {
    name: "the React bridge subscribes once the browser has painted",
    file: "bridges/react.ts",
    from: "  useLayoutEffect(() => update({}), [app])\n",
    to: "",
    killedBy: [
      [
        "bridges/react.test.ts",
        "the keys typed as Draw first draws are each drawn before the next, and none is lost"
      ],
      [
        "bridges/react.test.ts",
        "a message that the view sends in a layout effect as it is mounted is drawn before the browser paints"
      ],
      [
        "bridges/react-scheduler.test.ts",
        "hidden by Activity and shown again at once with another input, a program is told it once, and goes on"
      ]
    ]
  },
  {
    name: "the React bridge subscribes before the browser paints to the first program alone",
    file: "bridges/react.ts",
    from: "  useLayoutEffect(() => update({}), [app])\n",
    to: "  useLayoutEffect(() => update({}), [])\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "the keys typed as Host draws the program that Activity started anew are each drawn before the next"
      ]
    ]
  },
  {
    name: "the React bridge draws the view in a fragment of its own",
    file: "bridges/react.ts",
    from: "  return children\n",
    to: "  return [children, null]\n",
    killedBy: [
      ["bridges/react.test.ts", "a field drawn alone, and then in a fragment beside a note, is kept, with its focus"]
    ]
  },
  {
    name: "the React bridge's Host does not throw what its run died of",
    file: "bridges/react.ts",
    from: "  if (died !== undefined) throw died.error\n",
    to: "",
    killedBy: [
      [
        "bridges/react.test.ts",
        "gives its ProgramDefect to reportError, and throws it as Host renders, for the nearest error boundary"
      ]
    ]
  },
  {
    name: "the React bridge's Host leaves its run running as it unmounts",
    file: "bridges/react.ts",
    from: "    run.end?.()\n",
    to: "",
    killedBy: [
      ["bridges/react.test.ts", "interrupts the run as it unmounts, and the run releases what it holds"],
      [
        "bridges/react.test.ts",
        "a program unmounted while a command is under way interrupts the command, and draws nothing after"
      ],
      ["bridges/react.test.ts", "hidden by Activity, the run ends; shown again, the program starts from init"],
      [
        "bridges/react.test.ts",
        "a view that throws reaches the nearest error boundary, which unmounts Host and interrupts the run"
      ]
    ]
  },
  {
    name: "the React bridge's Host does not report what its run dies of",
    file: "bridges/react.ts",
    from: "      report(error)\n",
    to: "",
    killedBy: [
      ["bridges/react.test.ts", "gives what it dies of once Host has unmounted to reportError"],
      [
        "bridges/react.test.ts",
        "gives its ProgramDefect to reportError, and throws it as Host renders, for the nearest error boundary"
      ]
    ]
  },
  {
    name: "the React bridge's Host takes a death away only once it ends the run",
    file: "bridges/react.ts",
    from: "    setDied(undefined)\n    queueMicrotask(follow)\n",
    to: "    queueMicrotask(() => {\n      if (!lasting.lasts) setDied(undefined)\n      follow()\n    })\n",
    killedBy: [
      [
        "bridges/react-scheduler.test.ts",
        "a run that dies as Activity hides Host is not thrown once the effect of Host has ended: shown again, it starts anew, with the boundary inside Activity"
      ]
    ]
  },
  {
    name: "the React bridge's Host throws a death that comes once its effect has ended",
    file: "bridges/react.ts",
    from: "        if (lasting.lasts) setDied(run.death)\n",
    to: "        setDied(run.death)\n",
    killedBy: [
      ["bridges/react-kept.test.ts", "what an ended program died of, once the next one goes on"],
      [
        "bridges/react-scheduler.test.ts",
        "a run that dies just as Activity has hidden Host is reported once; shown again later, it starts anew"
      ]
    ]
  },
  {
    name: "the React bridge's Host does not throw a death that came between a cleanup and a setup of one task",
    file: "bridges/react.ts",
    from: "  setDied(lasting.run?.death)\n",
    to: "",
    killedBy: [
      [
        "bridges/react-scheduler.test.ts",
        "a run that dies just as Activity has hidden Host is reported once; shown again in the same task, it is thrown"
      ],
      ["bridges/react-scheduler.test.ts", "a run that dies as Suspense shows Host again is thrown, under StrictMode"]
    ]
  },
  {
    name: "the React bridge's Host gives another value to a program that it has ended",
    file: "bridges/react.ts",
    from: "if (over || Equal.equals(input, read)) return",
    to: "if (Equal.equals(input, read)) return",
    killedBy: [
      [
        "bridges/react-scheduler.test.ts",
        "shown again by Activity with another input, a program whose fork was still opening starts anew under it, and none is told it"
      ]
    ]
  },
  {
    name: "the React bridge's Host sends a program that it has ended what its view sends",
    file: "bridges/react.ts",
    from: "    if (!over) app.dispatch(message)\n",
    to: "    app.dispatch(message)\n",
    killedBy: [
      [
        "bridges/react-scheduler.test.ts",
        "a view shown again by Activity sends nothing to a program that Host has ended, whose fork was still opening"
      ]
    ]
  },
  {
    name: "the React bridge's Host starts its program anew with the props of the render its effect ran after",
    file: "bridges/react.ts",
    from: "running(lasting.current, kept, setShown, setDied)",
    to: "running(lasting.current, { current: given }, setShown, setDied)",
    killedBy: [
      [
        "bridges/react.test.ts",
        "shown again by Activity, it starts from the render that React kept last, though one came after its effect"
      ]
    ]
  },
  {
    name: "the React bridge's Host starts its run in its effect, before a render that React keeps in the same task",
    file: "bridges/react.ts",
    from: "  setDied(lasting.run?.death)\n  queueMicrotask(follow)\n",
    to: "  setDied(lasting.run?.death)\n  follow()\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "shown again by Activity, it starts from the render that React kept last, though one came after its effect"
      ]
    ]
  },
  {
    name: "the React bridge's Host interrupts its run in the cleanup, which StrictMode follows with the effect",
    file: "bridges/react.ts",
    from: "    setDied(undefined)\n    queueMicrotask(follow)\n",
    to: "    setDied(undefined)\n    follow()\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "hidden by Suspense and shown again, the run goes on: what is typed stays, and a save ends, under StrictMode"
      ]
    ]
  },
  {
    name: "the React bridge's Host runs no program that it unmounted before its run",
    file: "bridges/react.ts",
    from: "(lasting.lasts || lasting.next !== undefined)",
    to: "(lasting.lasts)",
    killedBy: [
      ["bridges/react.test.ts", "mounted and unmounted in one task, it runs its program, and interrupts it at once"]
    ]
  },
  {
    name: "the React bridge's Host starts a program anew for an effect that has ended",
    file: "bridges/react.ts",
    from: "(lasting.lasts || lasting.next !== undefined)",
    to: "(true)",
    killedBy: [
      ["bridges/react.test.ts", "shown by Activity and hidden again in one task, it starts no program anew"]
    ]
  },
  {
    name: "the React bridge's Host tells no defect of a program whose run it interrupted before it began",
    file: "bridges/react.ts",
    from: "Effect.andThen(Fiber.interrupt(forked), Effect.sync(() => settle(started)))",
    to: "Fiber.interrupt(forked)",
    killedBy: [
      [
        "bridges/react.test.ts",
        "a defect met before a run that never begins is reported once, unmounted in the task that mounted it"
      ],
      [
        "bridges/react.test.ts",
        "a defect met before a run that never begins is reported once, unmounted two microtasks later"
      ],
      [
        "bridges/react.test.ts",
        "a defect met before a run that never begins is reported once, unmounted as Activity starts it again"
      ]
    ]
  },
  {
    name: "the React bridge's Host settles a run before the run has ended",
    file: "bridges/react.ts",
    from: "Effect.andThen(Fiber.interrupt(forked), Effect.sync(() => settle(started)))",
    to: "Effect.andThen(Effect.sync(() => settle(started)), Fiber.interrupt(forked))",
    killedBy: [
      ["bridges/react.test.ts", "interrupts the run as it unmounts, and the run releases what it holds"]
    ]
  },
  {
    name: "the React bridge's Host runs again a program whose run has ended, to tell its defect",
    file: "bridges/react.ts",
    from: "  } catch {\n    return\n  }\n  Effect.runFork(Effect.flatMap(Effect.exit(run)",
    to: "  } catch {}\n  Effect.runFork(Effect.flatMap(Effect.exit(run)",
    killedBy: [
      ["bridges/react.test.ts", "interrupts the run as it unmounts, and the run releases what it holds"]
    ]
  },
  {
    name: "the React bridge's Host reports the defect that it gives a program whose run never began",
    file: "bridges/react.ts",
    from: "      if (!(error instanceof ProgramDefect && error.cause === own)) report(error)\n",
    to: "      report(error)\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "unmounted before its run begins, a program that met no defect reports none, and runs nothing"
      ]
    ]
  },
  {
    name: "the React bridge's Host starts the effects of a program that it unmounted before its run began",
    file: "bridges/react.ts",
    from: "    app.die(own)\n",
    to: "",
    killedBy: [
      [
        "bridges/react.test.ts",
        "unmounted before its run begins, a program that met no defect reports none, and runs nothing"
      ]
    ]
  },
  {
    name: "the React bridge's Host forks its first run as the last render gives",
    file: "bridges/react.ts",
    from: "    const forked = program.fork(started.run)\n",
    to: "    const forked = (kept.current.fork ?? program.fork)(started.run)\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "starts the run with the fork of the render that started the program, though another came since"
      ]
    ]
  },
  {
    name: "the React bridge's Host keeps the props of its first render in its cleanup",
    file: "bridges/react.ts",
    from: "  useEffect(() => running(lasting.current, kept, setShown, setDied), [])\n",
    to: "  useEffect(() => {\n"
      + "    const end = running(lasting.current, kept, setShown, setDied)\n"
      + "    return () => {\n"
      + "      if (given !== undefined) end()\n"
      + "    }\n"
      + "  }, [])\n",
    killedBy: [
      [
        "bridges/react-kept.test.ts",
        "each value given, the one that the program started under too, once others are given"
      ]
    ]
  },
  {
    name: "the React bridge's Host starts a run at each effect, over the run there is",
    file: "bridges/react.ts",
    from: "    if (run === undefined) {\n",
    to: "    if (run === undefined || lasting.lasts) {\n",
    killedBy: [
      ["bridges/react.test.ts", "in StrictMode, the commands of init start once"]
    ]
  },
  {
    name: "the React bridge's Host runs again a program whose run has ended",
    file: "bridges/react.ts",
    from: "    lasting.next = undefined\n",
    to: "",
    killedBy: [
      ["bridges/react.test.ts", "hidden by Activity, the run ends; shown again, the program starts from init"],
      ["bridges/react.test.ts", "shown again by Activity, starts the run with the fork of the last render"]
    ]
  },
  {
    name: "the React bridge's Host throws an interruption",
    file: "bridges/react.ts",
    from: "if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) dies(",
    to: "if (Exit.isFailure(exit)) dies(",
    killedBy: [
      ["bridges/react.test.ts", "interrupts the run as it unmounts, and the run releases what it holds"]
    ]
  },
  {
    name: "the React bridge's Host hears how the run ends inside the fiber it forks",
    file: "bridges/react.ts",
    from: "    const forked = program.fork(started.run)\n",
    to: "    const forked = program.fork(Effect.onExit(started.run, (exit) =>\n"
      + "        Effect.sync(() => {\n"
      + "          if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) dies(Cause.squash(exit.cause))\n"
      + "        })))\n",
    killedBy: [
      ["bridges/react.test.ts", "what the application handles around the run is not thrown or reported again"]
    ]
  },
  {
    name: "the React bridge's Host gives an event to the onEvent of its first render",
    file: "bridges/react.ts",
    from: "  const kept = useRef(given)\n",
    to: "  const kept = { current: given }\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "onEvent is that of the last render, for an event of a command that an earlier one started"
      ]
    ]
  },
  {
    name: "the React bridge's Host gives an event to the onEvent of a render that React has not kept",
    file: "bridges/react.ts",
    from: "  useInsertionEffect(() => {\n    kept.current = given\n",
    to: "  kept.current = given\n  useInsertionEffect(() => {\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "an event raised while a transition of the application waits is heard by the onEvent of the render on the page"
      ]
    ]
  },
  {
    name: "the React bridge's Host gives its program another value once the browser has painted",
    file: "bridges/react.ts",
    from: "  useLayoutEffect(shown.give)\n",
    to: "  useEffect(shown.give)\n",
    killedBy: [
      ["bridges/react.test.ts", "an input is drawn before the browser paints the render that gives it"]
    ]
  },
  {
    name: "the React bridge's Host starts a program that reads under no value",
    file: "bridges/react.ts",
    from: "flags: flags === undefined ? { input } : { input, flags }",
    to: "flags: { flags }",
    killedBy: [
      [
        "bridges/react.test.ts",
        "the first input is drawn first, on a server too, and no option hears it"
      ]
    ]
  },
  {
    name: "the React bridge's Host keeps the props of a render only after the view's layout effects",
    file: "bridges/react.ts",
    from: "  useInsertionEffect(() => {\n    kept.current = given\n",
    to: "  useLayoutEffect(() => {\n    kept.current = given\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "an event that the view raises in a layout effect is heard by the onEvent of that render"
      ]
    ]
  },
  {
    name: "the React bridge's Host gives its program each value made anew",
    file: "bridges/react.ts",
    from: "Equal.equals(input, read)",
    to: "input === read",
    killedBy: [
      [
        "bridges/react.test.ts",
        "another input locks the program, which keeps its element, the focus and what is typed; no option hears an equal one"
      ]
    ]
  },
  {
    name: "the React bridge's Host compares the value that it gives with the first alone",
    file: "bridges/react.ts",
    from: "    read = input\n",
    to: "",
    killedBy: [
      [
        "bridges/react.test.ts",
        "another input locks the program, which keeps its element, the focus and what is typed; no option hears an equal one"
      ]
    ]
  },
  {
    name: "the React bridge's Host does not report a start anew that dies as it begins",
    file: "bridges/react.ts",
    from: "        return dies(error)\n",
    to: "        run.death = { error }\n        return setDied(run.death)\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "shown again by Activity with flags that its start dies of, it reaches the error boundary, and is reported once"
      ],
      [
        "bridges/react.test.ts",
        "shown again by Activity with an input that its start dies of, it reaches the error boundary, and is reported once"
      ]
    ]
  },
  {
    name: "the React bridge's Host does not throw a start anew that dies as it begins",
    file: "bridges/react.ts",
    from: "        return dies(error)\n",
    to: "        return report(error)\n",
    killedBy: [
      [
        "bridges/react.test.ts",
        "shown again by Activity with flags that its start dies of, it reaches the error boundary, and is reported once"
      ]
    ]
  },
  {
    name: "messagesSentBy takes a thunk of the tag of its view's root for one of its selector",
    file: "bridges/snabbdom-testing.ts",
    from: "if (inner.sel !== node.sel) {",
    to: "if (inner.sel?.split(/[.#]/)[0] !== node.sel?.split(/[.#]/)[0]) {",
    killedBy: [
      [
        "bridges/snabbdom-testing.test.ts",
        "throws for a thunk whose selector is not the one of its view's root, with what to write instead"
      ]
    ]
  },
  {
    name: "messagesSentBy gives a listener no value",
    file: "bridges/snabbdom-testing.ts",
    from: "      ...(\"value\" in props ? { value: props[\"value\"] } : {}),\n",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom-testing.test.ts",
        "finds what controlled elements send, each filled with the value its view model holds"
      ]
    ]
  },
  {
    name: "messagesSentBy gives a listener no checked",
    file: "bridges/snabbdom-testing.ts",
    from: "      ...(\"checked\" in props ? { checked: props[\"checked\"] } : {}),\n",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom-testing.test.ts",
        "finds what controlled elements send, each filled with the value its view model holds"
      ]
    ]
  },
  {
    name: "messagesSentBy gives a listener nothing its element reports",
    file: "bridges/snabbdom-testing.ts",
    from: "      ...element\n",
    to: "",
    killedBy: [
      [
        "bridges/snabbdom-testing.test.ts",
        "sends what its reader returns, for handlers that read their element and their event, with the values drawn"
      ],
      [
        "bridges/snabbdom-testing.test.ts",
        "asks what is reported for each listener, with its node and its event, and lays it over what the view drew"
      ]
    ]
  },
  {
    name: "messagesSentBy gives a listener nothing its event reports",
    file: "bridges/snabbdom-testing.ts",
    from: "    return { ...event, target, currentTarget: target } as unknown as Event\n",
    to: "    return { target, currentTarget: target } as unknown as Event\n",
    killedBy: [
      [
        "bridges/snabbdom-testing.test.ts",
        "sends what its reader returns, for handlers that read their element and their event, with the values drawn"
      ]
    ]
  },
  {
    name: "messagesSentBy gives a listener no currentTarget",
    file: "bridges/snabbdom-testing.ts",
    from: "    return { ...event, target, currentTarget: target } as unknown as Event\n",
    to: "    return { ...event, target } as unknown as Event\n",
    killedBy: [
      [
        "bridges/snabbdom-testing.test.ts",
        "sends what its reader returns, for handlers that read their element and their event, with the values drawn"
      ],
      [
        "bridges/snabbdom-testing.test.ts",
        "asks what is reported for each listener, with its node and its event, and lays it over what the view drew"
      ]
    ]
  },
  {
    name: "messagesSentBy asks what is reported without the name of the event",
    file: "bridges/snabbdom-testing.ts",
    from: "      listener.call(node, eventOf(node, type), node)\n",
    to: "      listener.call(node, eventOf(node, \"\"), node)\n",
    killedBy: [
      [
        "bridges/snabbdom-testing.test.ts",
        "asks what is reported for each listener, with its node and its event, and lays it over what the view drew"
      ]
    ]
  },
  {
    name: "messagesSentBy does not draw a thunk",
    file: "bridges/snabbdom-testing.ts",
    from: "    const node = drawn(vnode)\n",
    to: "    const node = vnode\n",
    killedBy: [
      [
        "bridges/snabbdom-testing.test.ts",
        "draws each thunk, and records the message of a child as the root of the program receives it"
      ]
    ]
  },
  {
    name: "messagesSentBy calls a listener drawn by a thunk with the node the thunk's function gave",
    file: "bridges/snabbdom-testing.ts",
    from: "    return { ...node, data: { ...inner.data, fn, args }, children: inner.children, text: inner.text }\n",
    to: "    return inner\n",
    killedBy: [
      [
        "bridges/snabbdom-testing.test.ts",
        "calls a listener drawn by a thunk as snabbdom does, with the thunk's node, its key and its data"
      ]
    ]
  },
  {
    name: "a recorder does not hear the message that update dies on",
    file: "src/engine.ts",
    from: "if (Opt.isNone(arrived) || arrived.value._tag !== \"Dropped\") hears?.(",
    to: "if (Opt.isSome(arrived) && arrived.value._tag !== \"Dropped\") hears?.(",
    killedBy: [
      ["src/engine.test.ts", "the message that update dies on, and none after it"]
    ]
  },
  {
    name: "a recorder hears a message after the options",
    file: "src/engine.ts",
    from: "hears?.({ message, source, arrived, before })",
    to: "owe(() => hears?.({ message, source, arrived, before }))",
    killedBy: [["src/engine.test.ts", "the message whose step an option stops"]]
  },
  {
    name: "a recorder hears a message that is dropped",
    file: "src/engine.ts",
    from: "if (Opt.isNone(arrived) || arrived.value._tag !== \"Dropped\") hears?.(",
    to: "hears?.(",
    killedBy: [
      ["src/engine.test.ts", "no message that is dropped, of a start that is gone"]
    ]
  },
  {
    name: "the origin of an answer says its command to the options",
    file: "src/engine.ts",
    from: "    case \"Command\":\n      return { _tag: \"Command\" }\n",
    to: "",
    killedBy: [
      ["src/engine.test.ts", "the command of an answer, which its origin does not say to the options"]
    ]
  },
  {
    name: "the engine does not say to a recorder which command an answer is of",
    file: "src/engine.ts",
    from: "          sending(decided),\n",
    to: "          sending({ ...decided }),\n",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "a recorder hears the same of the run, of drive and of rehearse, each answer with the command that asked for it"
      ]
    ]
  },
  {
    name: "rehearse does not say to a recorder which command an answer is of",
    file: "src/testing/rehearse.ts",
    from: "applying(decided, message)",
    to: "applying({ ...decided }, message)",
    killedBy: [
      [
        "src/testing/contract.test.ts",
        "a recorder hears the same of the run, of drive and of rehearse, each answer with the command that asked for it"
      ]
    ]
  },
  {
    name: "a recorder is not told of a start whose init threw",
    file: "src/run.ts",
    from: "const recording = recorder?.({ ...recorded, first: Opt.none() })",
    to: "const recording: ReturnType<Recorder> | undefined = undefined",
    killedBy: [
      ["src/run.test.ts", "a start whose init threw, with no first step"]
    ]
  },
  {
    name: "a session cut at its limit begins at the state of its start",
    file: "src/recorder/record.ts",
    from: "log.beginning = atState(log.half)",
    to: "log.beginning = atState(log.beginning.state)",
    killedBy: [["src/recorder/record.test.ts", "past the limit, the last messages, and the state that they began in"]]
  },
  {
    name: "a second cut of a session begins where the first one did",
    file: "src/recorder/record.ts",
    from:
      "        log.entries = log.entries.slice(older)\n        if (log.entries.length === older) log.half = before\n",
    to: "        log.entries = log.entries.slice(older)\n",
    killedBy: [["src/recorder/record.test.ts", "past the limit, the last messages, and the state that they began in"]]
  },
  {
    name: "a session of an odd limit is cut where its older half does not end",
    file: "src/recorder/record.ts",
    from: "      if (log.entries.length === older) log.half = before\n      if (log.entries.length === limit) {",
    to: "      if (log.entries.length === limit) {",
    killedBy: [["src/recorder/record.test.ts", "past the limit, the last messages, and the state that they began in"]]
  },
  {
    name: "a session is of the latest start, though an earlier one is sent the messages",
    file: "src/recorder/record.ts",
    from: "      current = log\n      // Where",
    to: "      // Where",
    killedBy: [[
      "src/recorder/record.test.ts",
      "the latest one, or an earlier one that was sent a message since, as under StrictMode"
    ]]
  },
  {
    name: "a recorder is told that any init is the one that the program was made with",
    file: "src/run.ts",
    from: "isOwn: own === made }",
    to: "isOwn: true }",
    killedBy: [[
      "src/run.test.ts",
      "the init of a program started from another first step, which is not the program's own"
    ]]
  },
  {
    name: "a session of a program started from another init says that it begins at the start",
    file: "src/recorder/record.ts",
    from: "  if (!isOwn) return Opt.isSome(first) ? atState(first.value.state) : undefined\n",
    to: "",
    killedBy: [[
      "src/recorder/record.test.ts",
      "one from another init begins at its state, and awaits the answers to its commands"
    ], [
      "bridges/recorder.test.ts",
      "in its state, for one started from another init, whose commands are answered"
    ]]
  },
  {
    name: "a program does not say the init that it was made with",
    file: "src/compose.ts",
    from: "  [madeKey]: config.init,\n",
    to: "",
    killedBy: [["src/recorder/record.test.ts", "past the limit, the last messages, and the state that they began in"]]
  },
  {
    name: "a parent does not say the init that it was made with",
    file: "src/compose.ts",
    from: "    [madeKey]: init,\n",
    to: "",
    killedBy: [[
      "src/recorder/codec.test.ts",
      "holds flags, what the program was told, and a child that has no message"
    ]]
  },
  {
    name: "an answer is said to be of no command that a step decided",
    file: "src/recorder/record.ts",
    from: "places.get(source)",
    to: "places.get({ ...source })",
    killedBy: [[
      "src/recorder/record.test.ts",
      "each message with who sent it, by the place and the tags of the command or of the key"
    ]]
  },
  {
    name: "a wrapped command is told by its field instance, and not by the children declared",
    file: "src/recorder/origin.ts",
    from: "Object.hasOwn(children, tag)\n    ? children[tag]?.program\n",
    to: "field(value, \"instance\") !== undefined\n    ? children[tag]?.program ?? program\n",
    killedBy: [[
      "src/recorder/record.test.ts",
      "the tags of what a parent wraps for a child, and those of its own that look wrapped"
    ]]
  },
  {
    name: "a parent does not say its children to a replay",
    file: "src/compose.ts",
    from: "    [childrenKey]: mapOwn(programs, ",
    to: "    [`${childrenKey}/none`]: mapOwn(programs, ",
    killedBy: [[
      "src/recorder/replay.test.ts",
      "a program that numbers its children otherwise is given the messages of its own instances, at each level"
    ], [
      "src/recorder/record.test.ts",
      "the tags of what a parent wraps for a child, and those of its own that look wrapped"
    ]]
  },
  {
    name: "a replay takes an origin by its place alone",
    file: "src/recorder/origin.ts",
    from: "free(place) && tagsOf(program, kind, list[place]) === tags && isOf(",
    to: "free(place) && isOf(",
    killedBy: [["src/recorder/replay.test.ts", "where it lists another command before, or no longer another key"]]
  },
  {
    name: "a replay takes a message of a child for one of another",
    file: "src/recorder/origin.ts",
    from: "=== tags && isOf(program, kind, list[place], message)",
    to: "=== tags",
    killedBy: [["src/recorder/replay.test.ts", "a row's message is never taken for another row's"]]
  },
  {
    name: "a replay looks for an origin at its place alone",
    file: "src/recorder/origin.ts",
    from: "fits(at) ? at : list.findIndex((_, place) => fits(place))",
    to: "fits(at) ? at : -1",
    killedBy: [["src/recorder/replay.test.ts", "where it lists another command before, or no longer another key"]]
  },
  {
    name: "a replay gives a message the instance that the run gave it",
    file: "src/recorder/replay.ts",
    from: "numbered(program, \"command\", message, sender)",
    to: "message",
    killedBy: [[
      "src/recorder/replay.test.ts",
      "a program that numbers its children otherwise is given the messages of its own instances, at each level"
    ]]
  },
  {
    name: "a replay answers a command twice",
    file: "src/recorder/replay.ts",
    from: "        answered.add(place.at)\n",
    to: "",
    killedBy: [[
      "src/recorder/replay.test.ts",
      "nobody sends the answer to a command that no step decided, nor a second answer to one"
    ], ["src/recorder/replay.test.ts", "where the program lists them at their places"]]
  },
  {
    name: "a replay awaits no answer in the state that a session begins at",
    file: "src/recorder/replay.ts",
    from: "if (fromState && origin.step === 0)",
    to: "if (fromState && origin.step < 0)",
    killedBy: [[
      "src/recorder/replay.test.ts",
      "a session that begins at a state awaits there the answers of before it"
    ]]
  },
  {
    name: "a replay awaits an answer to the first step of any session",
    file: "src/recorder/replay.ts",
    from: "if (fromState && origin.step === 0)",
    to: "if (origin.step === 0)",
    killedBy: [[
      "src/recorder/replay.test.ts",
      "a session that begins at a state awaits there the answers of before it"
    ]]
  },
  {
    name: "a replay does not count a step that nobody sends",
    file: "src/recorder/replay.ts",
    from: "        decide()\n        outcomes.push(\"Impossible\")\n",
    to: "        outcomes.push(\"Impossible\")\n",
    killedBy: [[
      "src/recorder/replay.test.ts",
      "the steps after an impossible one, or an ignored one, keep their numbers"
    ]]
  },
  {
    name: "a replay does not count a step that update rejects",
    file: "src/recorder/replay.ts",
    from: "        decide()\n        outcomes.push(\"Ignored\")\n",
    to: "        outcomes.push(\"Ignored\")\n",
    killedBy: [[
      "src/recorder/replay.test.ts",
      "the steps after an impossible one, or an ignored one, keep their numbers"
    ]]
  },
  {
    name: "a replay does not say the step that the program died on",
    file: "src/recorder/replay.ts",
    from: "        outcomes.push(\"Died\")\n",
    to: "",
    killedBy: [["src/recorder/record.test.ts", "a run that dies: the message that update died on, and none after it"]]
  },
  {
    name: "a replay reads no keys of a state in the middle",
    file: "src/recorder/replay.ts",
    from: "      state = result.state\n      keys = program.subscriptions(state)\n",
    to: "      state = result.state\n",
    killedBy: [[
      "src/recorder/replay.test.ts",
      "subscriptions, of the first state or of one in the middle, which ends it as it ends a run"
    ]]
  },
  {
    name: "a replay makes no view model of the last state",
    file: "src/recorder/replay.ts",
    from: "    program.makeViewModel(state)\n",
    to: "",
    killedBy: [["src/recorder/replay.test.ts", "the view model of the last state alone, which `alike` does not say"]]
  },
  {
    name: "a replay makes the view model of each state",
    file: "src/recorder/replay.ts",
    from: "      state = result.state\n",
    to: "      state = result.state\n      program.makeViewModel(state)\n",
    killedBy: [["src/recorder/replay.test.ts", "the view model of the last state alone, which `alike` does not say"]]
  },
  {
    name: "a replay is alike though it ended before the session",
    file: "src/recorder/replay.ts",
    from:
      "outcomes.length === session.steps.length &&\n      session.steps.every(({ outcome }, index) => outcome === outcomes[index])",
    to: "outcomes.every((outcome, index) => outcome === session.steps[index]?.outcome)",
    killedBy: [[
      "src/recorder/replay.test.ts",
      "subscriptions, of the first state or of one in the middle, which ends it as it ends a run"
    ]]
  },
  {
    name: "a session is written, and read, without the fields that no schema names",
    file: "src/recorder/codec.ts",
    from: "{ onExcessProperty: \"error\" } as const",
    to: "{}",
    killedBy: [[
      "src/recorder/codec.test.ts",
      "is refused with a field that no schema names, as it is written and as it is read"
    ]]
  },
  {
    name: "a session of any format is read",
    file: "src/recorder/codec.ts",
    from: "return written === format\n",
    to: "return written !== undefined\n",
    killedBy: [["src/recorder/codec.test.ts", "is refused in another format, or in none, with what to do"]]
  },
  {
    name: "a session begins at a state whose children have no key, which the next step starts again",
    file: "src/recorder/replay.ts",
    from: "    if (fromState) state = keyed(program, state)\n",
    to: "",
    killedBy: [[
      "src/recorder/codec.test.ts",
      "a parent plays on from the state that its JSON gives as from that of the run, its children's children too"
    ]]
  },
  {
    name: "a replay throws what a declaration of a child threw of the state that the session begins at",
    file: "src/recorder/replay.ts",
    from: "  try {\n    if (fromState) state = keyed(program, state)\n",
    to: "  if (fromState) state = keyed(program, state)\n  try {\n",
    killedBy: [[
      "src/recorder/replay.test.ts",
      "the declaration of a child, which cannot read the state that a session begins at"
    ]]
  },
  {
    name: "a session begins at a state where a child of a child has no key",
    file: "src/recorder/replay.ts",
    from: "state: keyed(program, state, read) }] as const",
    to: "state }] as const",
    killedBy: [[
      "src/recorder/codec.test.ts",
      "a parent plays on from the state that its JSON gives as from that of the run, its children's children too"
    ]]
  },
  {
    name: "a session begins at a state where the children of a child that reads have the keys of no value",
    file: "src/recorder/replay.ts",
    from: "keyed(program, state, read)",
    to: "keyed(program, state)",
    killedBy: [[
      "src/recorder/codec.test.ts",
      "a parent plays on from the state that its JSON gives as from that of the run, its children's children too"
    ]]
  },
  {
    name: "a session begins at a state whose children by id are in the order of their list",
    file: "src/recorder/replay.ts",
    from: "    const there = entries.filter(([id]) => HashMap.has(keys, id))\n",
    to:
      "    const there = listed(own, input).flatMap(([id]) => entries.filter(([other]) => HashMap.has(HashMap.make([id, 0]), other)))\n",
    killedBy: [[
      "src/recorder/shrink.test.ts",
      "a message of a key is of that very key where the session begins at a state whose children changed their order"
    ]]
  },
  {
    name: "a session that begins at a state asks what a child reads where no child is there",
    file: "src/recorder/replay.ts",
    from: "there.length === 0 ? undefined : given(own, input)",
    to: "given(own, input)",
    killedBy: [[
      "src/recorder/replay.test.ts",
      "what a child reads is asked once for all the children of a declaration, and only where one is there"
    ]]
  },
  {
    name: "a parent says to a replay each child by id under its id and its flags",
    file: "src/compose.ts",
    from: "(item) => [child.flagged === true ? (item as readonly [unknown, unknown])[0] : item, undefined] as const",
    to: "(item) => [item, undefined] as const",
    killedBy: [[
      "src/recorder/codec.test.ts",
      "a parent plays on from the state that its JSON gives as from that of the run, its children's children too"
    ]]
  },
  {
    name: "record takes any limit",
    file: "src/recorder/record.ts",
    from: "!Number.isInteger(limit) || limit < 1",
    to: "limit === undefined",
    killedBy: [["src/recorder/record.test.ts", "a limit that is no whole number from 1 is refused"]]
  },
  {
    name: "a replay takes the first command, or key, of the same tags",
    file: "src/recorder/origin.ts",
    from: "at < list.length && fits(at) ? at : list",
    to: "list",
    killedBy: [[
      "src/recorder/replay.test.ts",
      "two commands of the same tags in one step are told apart by their places"
    ]]
  },
  {
    name: "a replay compares the ids of children by identity",
    file: "src/recorder/origin.ts",
    from: "Equal.equals(field(message, \"id\"), field(value, \"id\"))",
    to: "field(message, \"id\") === field(value, \"id\")",
    killedBy: [["src/recorder/replay.test.ts", "a row's message is never taken for another row's"]]
  },
  {
    name: "a replay asks of a child's child nothing",
    file: "src/recorder/origin.ts",
    from: "    isOf(child, kind, field(value, kind), field(message, \"message\"))\n",
    to: "    child !== undefined\n",
    killedBy: [["src/recorder/replay.test.ts", "a row's message is never taken for another row's"]]
  },
  {
    name: "the key of a message is looked for by identity",
    file: "src/recorder/record.ts",
    from: "Equal.equals(key, source.key)",
    to: "key === source.key",
    killedBy: [["src/recorder/record.test.ts", "a key that each state makes anew is found by its value"]]
  },
  {
    name: "a replay gives a subscription's message the instance that the run gave it",
    file: "src/recorder/replay.ts",
    from: "numbered(program, \"key\", message, sender)",
    to: "message",
    killedBy: [["src/recorder/shrink.test.ts", "rows, each by its id, whose view names their instances or not"], [
      "src/recorder/shrink.test.ts",
      "a page that starts again, whose view names its instance or not"
    ]]
  },
  {
    name: "an origin of a part names the step of the session",
    file: "src/recorder/shrink.ts",
    from: "numbers.get(origin.step) as number",
    to: "origin.step",
    killedBy: [[
      "src/recorder/shrink.test.ts",
      "names the step of the part that decided its command, where a step before it did nothing"
    ]]
  },
  {
    name: "a part dies of any defect",
    file: "src/recorder/shrink.ts",
    from: " && sameDefect(played.died.value, defect)",
    to: "",
    killedBy: [["src/recorder/shrink.test.ts", "to die of nothing else, at a state in the middle too"]]
  },
  {
    name: "two errors of other names are the same defect",
    file: "src/recorder/shrink.ts",
    from: "one.name === other.name && ",
    to: "",
    killedBy: [[
      "src/recorder/shrink.test.ts",
      "to die of the same name and message, or of an equal value that is no error"
    ]]
  },
  {
    name: "two values thrown are the same defect by their text",
    file: "src/recorder/shrink.ts",
    from: ": Equal.equals(one, other)",
    to: ": String(one) === String(other)",
    killedBy: [[
      "src/recorder/shrink.test.ts",
      "to die of the same name and message, or of an equal value that is no error"
    ]]
  },
  {
    name: "an answer of a part takes the last equal command, and not its own",
    file: "src/recorder/shrink.ts",
    from: "place.step === step && place.at === origin.at",
    to: "place.step < 0 && step < 0",
    killedBy: [[
      "src/recorder/shrink.test.ts",
      "is of the very command that it was of, where its step stays, and not of an equal one"
    ]]
  },
  {
    name: "an answer of a part looks for its step by the number of before",
    file: "src/recorder/shrink.ts",
    from: "step > at + size ? step - size : -1",
    to: "step",
    killedBy: [[
      "src/recorder/shrink.test.ts",
      "is of the very command that it was of, where its step stays, and not of an equal one"
    ]]
  },
  {
    name: "an answer of a part goes with its own step",
    file: "src/recorder/shrink.ts",
    from: "return places.splice(own, 1)[0]",
    to: "return own < 0 ? undefined : places.splice(own, 1)[0]",
    killedBy: [["src/recorder/shrink.test.ts", "is of an equal command, where its own step goes"]]
  },
  {
    name: "an answer of a part takes an equal command, though a later answer needs it",
    file: "src/recorder/shrink.ts",
    from: "for (const takes of [true, false]) {",
    to: "for (const takes of [true]) {",
    killedBy: [[
      "src/recorder/shrink.test.ts",
      "a click goes though the answer to its command stays, where that command equals the one of a later answer"
    ]]
  },
  {
    name: "a part in which no answer has lost its command is played twice",
    file: "src/recorder/shrink.ts",
    from: "      if (!asked) return false\n",
    to: "",
    killedBy: [[
      "src/recorder/shrink.test.ts",
      "a long session of which one step is needed is played a few times, and not once for each step"
    ]]
  },
  {
    name: "a command of a part is answered twice",
    file: "src/recorder/shrink.ts",
    from: "return places.splice(own, 1)[0]",
    to: "return places.at(own)",
    killedBy: [["src/recorder/shrink.test.ts", "is the only one of its command"]]
  },
  {
    name: "an answer of a part is of a command of any data",
    file: "src/recorder/shrink.ts",
    from: "MutableHashMap.get(waiting, unnumbered(program, \"command\", part[index]?.sender))",
    to: "Opt.some([...MutableHashMap.values(waiting)].flat())",
    killedBy: [["src/recorder/shrink.test.ts", "is never of a command of other data"]]
  },
  {
    name: "a command, or a key, of a part is of the instance of the session alone",
    file: "src/recorder/origin.ts",
    from: "{ ...(value as object), instance: 0, [kind]",
    to: "{ ...(value as object), [kind]",
    killedBy: [["src/recorder/shrink.test.ts", "rows, each by its id, whose view names their instances or not"], [
      "src/recorder/shrink.test.ts",
      "a page that starts again, whose view names its instance or not"
    ]]
  },
  {
    name: "a click of a part names the instance of the session",
    file: "src/recorder/shrink.ts",
    from: "renumbered(program, message, state)",
    to: "message",
    killedBy: [["src/recorder/shrink.test.ts", "rows, each by its id, whose view names their instances or not"], [
      "src/recorder/shrink.test.ts",
      "a page that starts again, whose view names its instance or not"
    ], ["src/recorder/shrink.test.ts", "a page of a child, whose view names its instance at that level alone"]]
  },
  {
    name: "a click of a part names the instance of the session in a child of a child",
    file: "src/recorder/origin.ts",
    from: "message: renumbered(child, field(message, \"message\"), inner)",
    to: "message: field(message, \"message\")",
    killedBy: [["src/recorder/shrink.test.ts", "a page of a child, whose view names its instance at that level alone"]]
  },
  {
    name: "a click that names no instance is given one",
    file: "src/recorder/origin.ts",
    from: "...(field(message, \"instance\") === undefined ? {} : { instance }),",
    to: "instance,",
    killedBy: [["src/recorder/shrink.test.ts", "a page that starts again, whose view names its instance or not"], [
      "src/recorder/shrink.test.ts",
      "rows, each by its id, whose view names their instances or not"
    ]]
  },
  {
    name: "shrinking stops after one pass of single steps",
    file: "src/recorder/shrink.ts",
    from: "else if (best.length === length) break",
    to: "else break",
    killedBy: [[
      "src/recorder/shrink.test.ts",
      "to have no step that can go, though one goes only once an earlier one has"
    ]]
  },
  {
    name: "an answer of a part takes the first equal command, of an instance that has gone",
    file: "src/recorder/shrink.ts",
    from: "return places.splice(own, 1)[0]",
    to: "return places.splice(Math.max(own, 0), 1)[0]",
    killedBy: [[
      "src/recorder/shrink.test.ts",
      "is of the instance that is there, where the step of its own command goes"
    ]]
  },
  {
    name: "a recorder keeps the program that it was given, with its first step",
    file: "src/run.ts",
    from: "{ flags, pieces, init: own,",
    to: "{ flags, pieces: program, init: own,",
    killedBy: [["src/recorder/memory.test.ts", "of a program that is started elsewhere, then recorded"]]
  },
  {
    name: "a recorder keeps the init that the program was made with, with its first step",
    file: "src/run.ts",
    from: "{ flags, pieces, init: own,",
    to: "{ flags, pieces: { ...pieces, [madeKey]: made }, init: own,",
    killedBy: [[
      "src/recorder/memory.test.ts",
      "a recorded run that has passed its limit lets go of the first step of a program whose init is a step, with no children"
    ]]
  },
  {
    name: "a recorder keeps the program that was made to stand alone, with its first step",
    file: "src/standalone.ts",
    from: "[insideKey]: children === undefined ? {} :",
    to: "[insideKey]: children === undefined ? { init: program.init } :",
    killedBy: [
      [
        "src/recorder/memory.test.ts",
        "of a program that reads a value and is started elsewhere, recorded, then made to stand alone"
      ],
      [
        "src/recorder/memory.test.ts",
        "of a program that reads a value and is started elsewhere, made to stand alone, then recorded"
      ]
    ]
  },
  {
    name: "a session is of the program that was recorded, and not of the one that standalone made of it",
    file: "src/recorder/record.ts",
    from: "pieces: start.pieces,",
    to: "pieces: program,",
    killedBy: [[
      "src/recorder/record.test.ts",
      "whichever of the two is written first, with its first value and each that it was told"
    ]]
  },
  {
    name: "a program that stands alone does not say its recorder",
    file: "src/standalone.ts",
    from: "    ...(recorder === undefined ? {} : { [recorderKey]: recorder }),\n",
    to: "",
    killedBy: [[
      "src/recorder/record.test.ts",
      "whichever of the two is written first, with its first value and each that it was told"
    ]]
  },
  {
    name: "a program that stands alone does not say the init that it was made with",
    file: "src/standalone.ts",
    from: "    ...(program.init === made ? { [madeKey]: init } : {}),\n",
    to: "",
    killedBy: [[
      "src/recorder/record.test.ts",
      "whichever of the two is written first, with its first value and each that it was told"
    ]]
  },
  {
    name: "a program started elsewhere, then made to stand alone, says that its init is its own",
    file: "src/standalone.ts",
    from: "...(program.init === made ? { [madeKey]: init } : {})",
    to: "[madeKey]: init",
    killedBy: [[
      "src/recorder/record.test.ts",
      "from the state that another init gave, settled under the first value"
    ]]
  },
  {
    name: "a program that stands alone does not say its children",
    file: "src/standalone.ts",
    from: "[insideKey]: children === undefined ? {} : { [childrenKey]: children },",
    to: "[insideKey]: {},",
    killedBy: [[
      "src/recorder/codec.test.ts",
      "a program that reads plays on from the state that its JSON gives, whose children start by the value"
    ]]
  },
  {
    name: "the state of a program that stands alone is taken for its parent's",
    file: "src/recorder/replay.ts",
    from: "if (inside !== undefined) {",
    to: "if (inside !== undefined && Object.is(state, undefined)) {",
    killedBy: [[
      "src/recorder/codec.test.ts",
      "a program that reads plays on from the state that its JSON gives, whose children start by the value"
    ]]
  },
  {
    name: "a parent says to a replay what its children read, but for what it reads itself",
    file: "src/compose.ts",
    from: "given: (own, input) => child.input?.(own, input),",
    to: "given: (own) => child.input?.(own, undefined),",
    killedBy: [[
      "src/recorder/codec.test.ts",
      "a program that reads plays on from the state that its JSON gives, whose children start by the value"
    ]]
  },
  {
    name: "a view's message in a part of a program that stands alone keeps the instance of the run",
    file: "src/recorder/origin.ts",
    from: "  if (inside !== undefined) return renumbered(inside, message, field(state, \"state\"))\n",
    to: "",
    killedBy: [["src/recorder/shrink.test.ts", "a page of a program that reads, which another value started again"]]
  },
  {
    name: "the functions of a parent keep the init that it was given, with its first step",
    file: "src/compose.ts",
    from: "fromFlags(given, begin)",
    to: "(flags: unknown) => begin(given(flags))",
    killedBy: [[
      "src/recorder/memory.test.ts",
      "a recorded run that has passed its limit lets go of the first step of a program whose init is a step, with a child"
    ]]
  },
  {
    name: "a recorder keeps every message of the run",
    file: "src/recorder/record.ts",
    from: "log.entries = log.entries.slice(older)",
    to: "Object.assign(log, { gone: [(log as any).gone, log.entries] }).entries = log.entries.slice(older)",
    killedBy: [
      ["src/recorder/memory.test.ts", "of a program that is recorded"],
      ["src/recorder/memory.test.ts", "of a program that is recorded, then started elsewhere"],
      ["src/recorder/memory.test.ts", "of a program that is started elsewhere, then recorded"]
    ]
  },
  {
    name: "a part is searched from its first step to its last",
    file: "src/recorder/shrink.ts",
    from: "for (let end = best.length; end > 0; end -= size) leavesOut(Math.max(0, end - size), Math.min(size, end))",
    to: "for (let at = 0; at < best.length;) if (!leavesOut(at, size)) at += size",
    killedBy: [[
      "src/recorder/shrink.test.ts",
      "a part whose steps go one after the other, from the last, is found in a time of its square, not of its cube"
    ]]
  },
  {
    name: "a part is searched one step at a time from the start",
    file: "src/recorder/shrink.ts",
    from: "let size = Math.ceil(best.length / 2);;",
    to: "let size = 1;;",
    killedBy: [[
      "src/recorder/shrink.test.ts",
      "a long session of which one step is needed is played a few times, and not once for each step"
    ]]
  },
  {
    name: "a session holds another number of messages by default",
    file: "src/recorder/record.ts",
    from: "limit = 10_000",
    to: "limit = 9_000",
    killedBy: [[
      "src/recorder/record.test.ts",
      "with no limit given, a session holds 10,000 messages, and is cut by the one after them"
    ]]
  },
  {
    name: "a recorder is not told of a defect recorded before it hears",
    file: "src/shell.ts",
    from: "      for (const { defect } of register) dies(defect)\n",
    to: "",
    killedBy: [["src/run.test.ts", "a start whose init threw, with no first step"]]
  },
  {
    name: "a recorder is told of a defect once whoever waits for it has woken",
    file: "src/shell.ts",
    from:
      "    for (const { defect } of register.slice(before.length)) hears(defect)\n    Deferred.doneUnsafe(died, Exit.void)\n",
    to:
      "    Deferred.doneUnsafe(died, Exit.void)\n    for (const { defect } of register.slice(before.length)) hears(defect)\n",
    killedBy: [["src/recorder/record.test.ts", "by whoever its death wakes, on the stack that records it"]]
  },
  {
    name: "a recorder is told of the first defect of a cause alone",
    file: "src/shell.ts",
    from: "register.slice(before.length)",
    to: "register.slice(before.length, before.length + 1)",
    killedBy: [
      [
        "src/run.test.ts",
        "each of the two defects that one command dies of at once"
      ],
      [
        "src/testing/contract.test.ts",
        "a recorder is told of each defect that the run, drive and rehearse die of, the very ones of their cause"
      ]
    ]
  },
  {
    name: "a recorder is told again of the defects that it was told of",
    file: "src/shell.ts",
    from: "register.slice(before.length)",
    to: "register",
    killedBy: [["src/run.test.ts", "each defect that it dies of, once, and before the run has ended with it"]]
  },
  {
    name: "the session of a run that died is the latest one",
    file: "src/recorder/record.ts",
    from: "diedOf.set(defect, log)",
    to: "diedOf.set(defect, current ?? log)",
    killedBy: [[
      "src/recorder/record.test.ts",
      "by its cause, or by a defect of it, whichever start was sent a message last"
    ]]
  },
  {
    name: "an answer is of the last command of its value",
    file: "src/recorder/record.ts",
    from: "const places = new Map<unknown, Readonly<{ step: number; at: number }>>()",
    to:
      "const byValue = new Map<any, any>(); const places = { set: (one: any, place: any) => byValue.set(one.command, place), get: (one: any) => byValue.get(one.command) }",
    killedBy: [[
      "src/recorder/record.test.ts",
      "two commands that are equal, or the very same object, are told apart, though one was decided before the session"
    ]]
  },
  {
    name: "a recorder keeps the session of each run that died",
    file: "src/recorder/record.ts",
    from: "const diedOf = new WeakMap<object, Log>()",
    to: "const diedOf = new Map<object, Log>()",
    killedBy: [[
      "src/recorder/memory.test.ts",
      "a recorder lets go of the runs that are over, but of the latest, and of one whose defect someone holds"
    ]]
  }
]
