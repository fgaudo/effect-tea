// The inference matrix: generates programs in each way they can be written, into `.inference/`, and checks with `tsc`
// that their types keep the three rules of `AGENTS.md` ("What belongs here"). Run by hand after a change of the types
// of `program.ts` or `compose.ts`; it fails when it finds a lead.
//
// A program is written in each form: made with `make`, typed `Program<…>` by hand, either of them started from another
// state (`{ ...program, init }`), and as an object not typed `Program<…>`, in a constant, in the call, or spread from a
// typed one. A program of `make` crosses what it names, its subscriptions, its output, whether its own pieces need
// services, and its children: none, a child alone or by id, a child beside one of other types, and a child that lacks
// one of its pieces. How it is written is crossed in full with what `make` infers, and the other axes meet those and
// each other in pairs (`crossings`). Each valid case asserts, with `Exactly`, the state, view model, messages,
// commands, events, external messages, flags, services, keys and output read back from the program, and is given to
// every function that takes a program:
// `Program<…>` of the expected types, `start`, `drive`, `rehearse`, `record`, `child`, `childWhen` and `childById`,
// each in a part of its own, which must take it and give back the same types, or refuse it where the table of the
// differences meant says (`checks`, `formsRefused`). A broken program of `make` must fail to compile
// where it is made; one written as an object must be refused by each function that checks the piece it breaks, and
// taken by the others. The forms are judged by the rule of `AGENTS.md`: a form may be refused, but it is never taken
// wrongly. So a lead is a part that fails where it should compile, but a valid program in a form not typed that a
// function refuses is a note;
// or a part that compiles where it should not, or that gives back other types. The run of a program that needs no
// service compiles with `Effect.runFork`, the parent's of a child too. And each message a program can have, its own,
// and a child's, is given to every function that takes one, the dispatch of a run and of a driver, `forwardTo`,
// the `send` of a driver and of a rehearsal, `hear` and `applyAll`, and each external message to the `tell`
// of a run, of a driver and of a rehearsal, in each form it is written: a literal,
// built by a constructor of `Data.taggedEnum` over the program's own messages or over its whole message, and a value
// typed `MessageOf`; each must take it, and name the program's message. A scale of parents with 1 to 64 children
// measures the time to check one, and the size of its declarations.
//
// With `--run`, the matrix writes instead the programs of its valid cases, one for each that runs differently, alone
// and as a child, each with the messages it is given as values of its own type; checks them with `tsc`; and plays
// them in `play.ts`, with lists of those messages drawn by fast-check from one seed. A program that dies of a defect,
// or whose commands answer for ever, is a lead: what compiles runs without a defect the types could prevent, the second
// rule.
//
//   bun run inference [--typescript 5.9,6.0,7.0] [--exact true,false] [--unchecked true,false] [--filter <substring>]
//     [--scale 1,2,4,8,16,32,64] [--jobs <n>] [--run [--runs <n>] [--seed <n>]]
//   bun run inference --help     the same, as the command describes itself
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Opt from "effect/Option"
import * as Path from "effect/Path"
import * as ChildProcess from "effect/process/ChildProcess"
import { exec, Failed, main, repository, step } from "../cli.ts"
import type { Death } from "./play.ts"

const out = Effect.gen(function*() {
  const path = yield* Path.Path
  return path.join(yield* repository, ".inference")
})

const write = Effect.fnUntraced(function*(file: string, text: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  yield* fs.makeDirectory(path.dirname(file), { recursive: true })
  yield* fs.writeFileString(file, text)
})

const readJson = Effect.fnUntraced(function*(file: string) {
  const fs = yield* FileSystem.FileSystem
  return JSON.parse(yield* fs.readFileString(file))
})

type Name = "viewModel" | "message" | "command" | "event" | "external" | "flags" | "output" | "input"
// `message` is named exactly when the program has an `update`: it follows from the form of `update`.
const names: ReadonlyArray<Name> = ["viewModel", "command", "event", "external", "flags"]
// What the program listens to: nothing, a key whose subscription answers an own message, or one that answers none (it
// only runs until its key goes). Spike of step 30: a program that names no key has no `subscriptions`, so the empty
// map of before is the special case that is refused.
type Subs = "none" | "emits" | "silent"
// `pair` is a child alone beside a child by id of other types, `pal`.
type Comp = "none" | "child" | "childById" | "pair"
// What the child lacks, beside the child of the prelude, which lacks nothing: its commands, its events, its external
// message, its output, its keys, the services of its commands and subscriptions, or all of them and its messages too.
// `reads` lacks nothing, and reads a value of its parent.
type KidShape = "full" | "commands" | "events" | "external" | "output" | "keys" | "services" | "bare" | "reads"
const kidShapes: ReadonlyArray<KidShape> = [
  "commands",
  "events",
  "external",
  "output",
  "keys",
  "services",
  "bare",
  "reads"
]
// `outside`: a constant given to `make` by name, typed `Update<…>`, or, for a parent, returning a `Transition<…>`
// that names what it tells.
type UpdateForm = "absent" | "annotated" | "contextual" | "outside"
// The options of a child, beside what lists it: always there, started again on another key, there in some states, or
// listening in some. A child with flags is always there where `flags` gives them, and there in some states where it
// gives an `Option` of them, to `childWhen`.
type ChildOptions = "plain" | "key" | "there" | "listening"
// How a parent's step tells its child an external message, in `update`, `external` and `onEvent`: not at all, in a
// step written inline, in a ternary beside `reject` (or, where a step is required, beside another step), in a
// `switch`, or mapped over the ids of children by id.
type Tell = "none" | "inline" | "ternary" | "switch" | "mapped"
type Violation =
  | "wrongMessage"
  | "wrongViewModel"
  | "wrongCommand"
  | "missingRunCommand"
  | "wrongEvent"
  | "missingExternal"
  | "externalUnnamed"
  | "externalRejects"
  | "wrongExternal"
  | "externalToChild"
  | "unnamedCommand"
  | "unnamedEvent"
  | "flagsStep"
  | "flagsUnnamed"
  | "wrongInitState"
  | "missingOnEvent"
  | "ownToChild"
  | "clash"
  | "commandClash"
  | "extraRunCommand"
  | "missingUpdate"
  | "updateUnnamed"
  | "tellWrongChild"
  | "tellWithoutChildren"
  | "tellInInit"
  | "tellMissingId"
  | "tellWrongId"
  | "missingInput"
  | "inputToChild"
  | "initReads"

type Case = Readonly<{
  id: string
  named: ReadonlySet<Name>
  comp: Comp
  update: UpdateForm
  subs: Subs
  kidFlags: boolean
  // The child's options: always there, started again on a key, there in some states, or listening in some.
  childOptions: ChildOptions
  // How the parent's steps tell its child an external message.
  tell: Tell
  // The pieces of `make` in the order of the guide, or the reverse.
  order: "canonical" | "reversed"
  // Every parameter that can be annotated is.
  annotate: boolean
  // Whether its own commands and subscriptions need services, as they do but where the axis says otherwise.
  services: boolean
  // What its child lacks.
  kid: KidShape
  violation?: Violation
}>

const isKid = (comp: Comp) => comp !== "none"
const S: Record<Comp, string> = {
  none: "SNone",
  child: "SChild",
  childById: "SChildById",
  pair: "SPair"
}
const M: Record<Comp, string> = {
  none: "MNone",
  child: "MChild",
  childById: "MChildById",
  pair: "MPair"
}
const inferredViewModel: Record<Comp, string> = {
  none: "{ count: number }",
  child: "{ count: number; kid: number }",
  childById: "{ count: number; kids: number[] }",
  pair: "{ count: number; kid: number; pals: string[] }"
}
const tagOf: Record<Comp, string> = {
  none: "Kid",
  child: "Kid",
  childById: "Kid",
  pair: "Kid"
}

// The child's own types, by what it lacks.
const kidTypesOf = (shape: KidShape) => {
  const lacks = (piece: KidShape) => shape === piece || shape === "bare"
  return {
    message: shape === "bare" ? "never" : "KidMessage",
    command: lacks("commands") ? "never" : "KidCommand",
    event: lacks("events") ? "never" : "KidEvent",
    external: lacks("external") ? "never" : "KReset",
    output: lacks("output") ? "never" : "boolean",
    key: lacks("keys") ? "never" : "'kid'",
    commandServices: lacks("commands") || lacks("services") ? "never" : "KidDb",
    subscriptionServices: lacks("keys") || lacks("services") ? "never" : "KidFeed"
  }
}

// The child of a shape, started from flags or not: the prelude's, which lacks nothing, or one of `kids.ts`.
const kidName = (shape: KidShape, flags: boolean) =>
  shape === "full" ? (flags ? "kidF" : "kid") : `Kids.${shape}${flags ? "F" : ""}`

// The module of the children that lack a piece, `kids.ts`, written beside the cases: each made as the prelude's child
// is, less what it lacks.
const kidsModule = () =>
  [
    "import * as Channel from 'effect/Channel'",
    "import * as Effect from 'effect/Effect'",
    "import * as Opt from 'effect/Option'",
    "import { program } from '../src/index.ts'",
    "import { KidDb, KidFeed, type KidCommand, type KidEvent, type KidMessage, type KidState, type KReset, type Rd } from"
    + " '../tools/inference/prelude.ts'",
    ...kidShapes.flatMap((shape) =>
      [false, true].map((flags) => {
        const t = kidTypesOf(shape)
        const named = (name: string, type: string) => type === "never" ? [] : [`${name}: ${type}`]
        const fields = [
          "state: KidState",
          "viewModel: number",
          ...named("message", t.message),
          ...named("command", t.command),
          ...named("event", t.event),
          ...named("external", t.external),
          ...(flags ? ["flags: number"] : []),
          ...named("output", t.output),
          ...named("key", t.key),
          ...(shape === "reads" ? ["input: Rd"] : [])
        ]
        const commands = t.command === "never" ? "" : ", commands: [{ _tag: 'KSave' }]"
        const free = shape === "services"
        const pieces = [
          flags ? `init: (k) => ({ state: { k }${commands} }),` : `init: { state: { k: 0 }${commands} },`,
          ...(t.message === "never" ? [] : [
            `update: () => (state) => ({ state: { k: state.k + 1 }${
              t.event === "never" ? "" : ", events: [{ _tag: 'KDone' }]"
            } }),`
          ]),
          ...(t.external === "never" ? [] : ["external: () => () => ({ state: { k: 0 } }),"]),
          ...(t.command === "never" ? [] : [
            free
              ? "runCommand: () => Effect.succeedNone,"
              : "runCommand: () => Effect.as(Effect.service(KidDb), Opt.none()),"
          ]),
          ...(t.key === "never" ? [] : [
            "subscriptions: () => ['kid'],",
            free
              ? "listen: () => Channel.never,"
              : "listen: () => Channel.unwrap(Effect.map(Effect.service(KidFeed), (feed) => feed.ticks)),"
          ]),
          shape === "reads"
            ? "makeViewModel: (state, input) => input.locked ? 0 : state.k,"
            : "makeViewModel: (state) => state.k,",
          ...(t.output === "never" ? [] : ["output: (state) => state.k > 0,"])
        ]
        return [
          "",
          `export const ${shape}${flags ? "F" : ""} = program<{ ${fields.join("; ")} }>().make({`,
          ...pieces.map((piece) => `  ${piece}`),
          "})"
        ].join("\n")
      })
    )
  ].join("\n") + "\n"

// The own messages the program has: those it names, or none.
const ownOf = (c: Case) => c.named.has("message") ? "Own" : "never"

const isValid = (c: Case) => c.violation === undefined

// Broken rules that would compile and still work: an `update` or an `external` that nothing calls, a `runCommand` that
// nothing runs.
const harmless: ReadonlySet<Violation> = new Set<Violation>(["updateUnnamed", "externalUnnamed", "extraRunCommand"])
const verdictOf = (c: Case): Verdict =>
  isValid(c) ? true : c.violation !== undefined && harmless.has(c.violation) ? "refused" : false

// One item of a `tell`, to the child: by its id for children by id.
const itemOf = (c: Case, tag: "KInc" | "KReset") => {
  const v = c.violation
  const name = v === "tellWrongChild" ? "Other" : "Kid"
  const id = c.comp !== "childById" || v === "tellMissingId" ? "" : v === "tellWrongId" ? "id: '1', " : "id: 1, "
  return `{ _tag: '${name}', ${id}message: { _tag: '${tag}' } }`
}

// What a step tells the child: a list written inline, or one mapped over the ids of the state. Beside `pal`, the list
// tells it too.
const tellsOf = (c: Case, tag: "KInc" | "KReset") =>
  c.tell === "mapped"
    ? `state.ids.map((id) => ({ _tag: 'Kid', id, message: { _tag: '${tag}' } }))`
    : `[${itemOf(c, tag)}${c.comp === "pair" ? ", { _tag: 'Pal', id: 1, message: { _tag: 'PClear' } }" : ""}]`

// The child's options, the second argument of `child`, `childWhen` or `childById`, as the case writes it.
const childOptionsOf = (c: Case, a: (type: string) => string) => {
  // Each option takes what the parent reads last.
  const reading = c.named.has("input")
  const s = `state${a(S[c.comp])}${reading ? `, input${a("Rd")}` : ""}`
  const holds = reading ? " && input.locked" : ""
  const given = (c.kid === "reads" && c.violation !== "missingInput") || c.violation === "inputToChild"
    ? [`input: (${s}) => ({ locked: state.n > 0${holds} })`]
    : []
  if (c.comp === "childById") {
    const listed = c.kidFlags
      ? `flags: (${s}) => state.ids.map((id) => [id, state.n] as const)`
      : `ids: (${s}) => state.ids`
    // Written before the list that gives the ids, which it lists among.
    const listening = c.childOptions === "listening"
      ? [`listening: (${s}) => state.ids.filter((id) => id > 0${holds})`]
      : []
    return `, { ${[...listening, listed, ...given].join(", ")} }`
  }
  const fields = [
    ...(c.kidFlags && c.childOptions !== "there" ? [`flags: (${s}) => state.n`] : []),
    // A child alone with flags says who it is, in each form.
    ...(c.childOptions === "key" || c.kidFlags ? [`key: (${s}) => state.open`] : []),
    ...(c.childOptions === "there"
      ? [
        c.kidFlags
          ? `flags: (${s}) => state.open${holds} ? Opt.some(state.n) : Opt.none()`
          : `there: (${s}) => state.open${holds}`
      ]
      : []),
    ...(c.childOptions === "listening" ? [`listening: (${s}) => state.n > 0${holds}`] : []),
    ...given
  ]
  return fields.length === 0 ? "" : `, { ${fields.join(", ")} }`
}

// Whether the child alone may not be there, so that its view model is an `Option`.
const sometimes = (c: Case) => c.comp !== "childById" && c.childOptions === "there"

// A part of a case, checked apart by its lines: the program, or what one function makes of it. A case of one part is
// reported by its id, and a part of a case of several by `<id>/<label>`.
type Part = Readonly<{ label: string; valid: Verdict; lines: ReadonlyArray<string> }>
type Member = Readonly<{ id: string; parts: ReadonlyArray<Part> }>

// The types of a program, as the readers of `program.ts` give them back.
type Types = Readonly<{
  state: string
  viewModel: string
  message: string
  command: string
  event: string
  external: string
  flags: string
  commandServices: string
  subscriptionServices: string
  key: string
  output: string
  input: string
}>
const readers: Readonly<Record<keyof Types, string>> = {
  state: "StateOf",
  viewModel: "ViewModelOf",
  message: "MessageOf",
  command: "CommandOf",
  event: "EventOf",
  external: "ExternalOf",
  flags: "FlagsOf",
  commandServices: "CommandServicesOf",
  subscriptionServices: "SubscriptionServicesOf",
  key: "KeyOf",
  output: "OutputOf",
  input: "InputOf"
}
const readerLines = (name: string, types: Types, prefix = "") =>
  Object.entries(readers).map(([key, reader]) =>
    `  const ${prefix}${key}: Exactly<${reader}<typeof ${name}>, ${types[key as keyof Types]}> = true`
  )
const fieldsOf = (types: Types) => Object.entries(types).map(([key, type]) => `${key}: ${type}`).join("; ")

// The functions that take a program (step 16, point 3), and `Program<…>`, the type a function that takes one names.
// Each is given the program, and must take it or refuse it as the table below says, and give back its types.
type Use = "typed" | "start" | "drive" | "rehearse" | "record" | "child" | "childWhen" | "childById" | "standalone"
const uses: ReadonlyArray<Use> = [
  "typed",
  "start",
  "drive",
  "rehearse",
  "record",
  "child",
  "childWhen",
  "childById",
  "standalone"
]

// What takes a program that reads only as `standalone` makes it: whoever has no parent's value to give it.
const alone: ReadonlySet<Use> = new Set<Use>(["start", "drive", "rehearse", "record"])

// The types of what `standalone` gives, of a program of `types`.
const aloneTypes = (types: Types): Types => {
  const changed = `Readonly<{ _tag: 'InputChanged'; input: ${types.input} }>`
  return {
    ...types,
    state: `Readonly<{ input: ${types.input}; state: ${types.state} }>`,
    external: types.external === "never" ? changed : `${types.external} | ${changed}`,
    flags: `Readonly<{ input: ${types.input} }>${
      types.flags === "never" ? "" : ` & Readonly<{ flags: ${types.flags} }>`
    }`,
    input: "never"
  }
}

// The flags that a program is given, or nothing: 3, or what a program that stands alone starts from.
const flagsGiven = ({ flags }: Types): string | undefined =>
  flags === "never"
    ? undefined
    : flags === "number"
    ? "3"
    : `{ input: { locked: true }${flags.includes("flags:") ? ", flags: 3" : ""} }`
const flagsOption = (types: Types) => flagsGiven(types) === undefined ? "" : `, { flags: ${flagsGiven(types)} }`

// The pieces of a program a function may check, with the parent's `onEvent` for a child's events.
type Piece =
  | "state"
  | "init"
  | "update"
  | "subscriptions"
  | "makeViewModel"
  | "runCommand"
  | "listen"
  | "external"
  | "output"
  | "onEvent"
const pieces: ReadonlyArray<Piece> = [
  "state",
  "init",
  "update",
  "subscriptions",
  "makeViewModel",
  "runCommand",
  "listen",
  "external",
  "output",
  "onEvent"
]
const running: ReadonlySet<Piece> = new Set<Piece>([
  "state",
  "init",
  "update",
  "subscriptions",
  "makeViewModel",
  "runCommand",
  "listen"
])
// The differences meant between the functions: the pieces each one checks. A program broken in a piece is refused by
// those that check it, and taken by the others, which never call it: only a parent calls `external` and reads `output`,
// which `start` and `drive` check all the same, as their row names them, and `rehearse` does not. And `start` refuses a
// program with events where no `onEvent` hears them (`unheard`).
const checks: Readonly<Record<Use, ReadonlySet<Piece>>> = {
  typed: new Set(pieces.filter((piece) => piece !== "onEvent")),
  start: new Set<Piece>([...running, "external", "output"]),
  drive: new Set<Piece>([...running, "external", "output"]),
  rehearse: running,
  // It takes any program, and gives it back for `start`, which checks it.
  record: new Set(),
  child: new Set(pieces),
  childWhen: new Set(pieces),
  childById: new Set(pieces),
  // It takes a program that reads, which none of the broken ones is.
  standalone: new Set(pieces)
}
// The forms of a program written as an object that a function refuses as the owner decided, each a form that repeats
// another: what such a function refuses there is a note when it compiles, never a lead.
const formsRefused: ReadonlyArray<Readonly<{ form: string; uses: ReadonlyArray<Use>; why: string }>> = [
  {
    form: "call.contextual",
    uses: ["child", "childWhen", "childById"],
    // `docs/records/program-checks.md`, finding 1: the check is needed for the name of `P`.
    why: "a child is checked by the types read back from it, which leaves a parameter of a child written in the call"
      + " that is not annotated without a type"
  },
  {
    form: "spread.contextual",
    uses: uses.filter((use) => use !== "typed"),
    // Weighed by step 38, and the rule since `Shape` infers the message from `update` alone.
    why: "the messages of a program are inferred from its `update`, whose parameter not annotated, written again over a"
      + " program spread, names none"
  }
]
// `form` is given for a program written as an object not typed `Program<…>`, alone among the forms.
const verdictFor = (use: Use, broken: Piece | undefined, form?: string): Verdict =>
  broken !== undefined && checks[use].has(broken)
    ? false
    : formsRefused.some((refused) => refused.form === form && refused.uses.includes(use))
    ? "refused"
    : form === undefined
    ? true
    : "untyped"

// The function that declares the program a child of a parent.
type Declare = "child" | "childWhen" | "childById"

// What a parent of the program reads back of it, as its child alone, always there or not, or as its children by id.
const parentTypes = (types: Types, declare: Declare): Types => {
  const byId = declare === "childById"
  const at = byId ? " & Readonly<{ id: number }>" : ""
  // A child that may not be there is read as an `Option`.
  const read = (type: string) => (declare === "childWhen" ? `Opt.Option<${type}>` : type)
  const external = types.external !== "never"
  return {
    state: `Kept<OuterOwn, { readonly Inner: ${
      byId ? `HashMap.HashMap<number, Instance<${types.state}>>` : `Opt.Option<Instance<${types.state}>>`
    } }>`,
    // Its view model beside its output, which the parent reads where the program has one.
    viewModel: types.output === "never"
      ? read(types.viewModel)
      : `readonly [${read(types.viewModel)}, ${read(types.output)}]`,
    message: `${external ? "Go | " : ""}Readonly<{ _tag: 'Inner'; message: ${types.message}; instance?: number }>${at}`,
    command: types.command === "never"
      ? "never"
      : `Readonly<{ _tag: 'Inner'; instance: number; command: ${types.command} }>${at}`,
    event: "never",
    external: external ? types.external : "never",
    flags: "never",
    commandServices: types.commandServices,
    subscriptionServices: types.subscriptionServices,
    key: types.key === "never" ? "never" : `Readonly<{ _tag: 'Inner'; instance: number; key: ${types.key} }>${at}`,
    output: "never",
    input: "never"
  }
}

// The program given to a parent that uses all it has: its flags, its external message, told from the parent's `update`
// and passed on from its `external`, and its events, unless the case leaves out `onEvent`.
const parentLines = (declare: Declare, program: string, types: Types, assert: boolean, onEvent: boolean) => {
  const byId = declare === "childById"
  const external = types.external !== "never"
  const flagged = types.flags !== "never"
  const id = byId ? ", id: 1" : ""
  const options = [
    ...(byId
      ? [
        flagged
          ? "flags: (): ReadonlyArray<readonly [number, number]> => [[1, 3]]"
          : "ids: (): ReadonlyArray<number> => [1]"
      ]
      : declare === "childWhen"
      ? flagged ? ["flags: () => Opt.some(3)", "key: () => 3"] : ["there: () => true"]
      : flagged
      ? ["flags: () => 3", "key: () => 3"]
      : []),
    ...(types.input === "never" ? [] : ["input: () => ({ locked: true })"])
  ]
  const childOptions = options.length === 0 ? "" : `, { ${options.join(", ")} }`
  const lines = [
    `  const Parent = program<{ state: OuterOwn${external ? `; message: Go; external: ${types.external}` : ""} }>()`,
    `  const parent = Parent.withChildren({ Inner: ${declare}(${program}${childOptions}) }).make({`,
    "    init: { state: { m: 0 } },"
  ]
  if (external) {
    lines.push(`    update: () => (state) => ({ state, tell: [{ _tag: 'Inner'${id}, message: { _tag: 'Reset' } }] }),`)
    lines.push(`    external: (message) => (state) => ({ state, tell: [{ _tag: 'Inner'${id}, message }] }),`)
  }
  if (types.event !== "never" && onEvent) {
    lines.push(`    onEvent: { Inner: ${byId ? "(id, event)" : "(event)"} => (state) => ({ state }) },`)
  }
  const read = (what: string) => byId ? `children.Inner${what}(1)` : `children.Inner${what}()`
  lines.push(
    `    makeViewModel: (_, children) => ${
      types.output === "never" ? read("") : `[${read("")}, ${read(".output")}] as const`
    },`
  )
  lines.push("  })")
  if (!assert) return lines
  const services = servicesOf(types)
  return [
    ...lines,
    ...readerLines("parent", parentTypes(types, declare), "parent_"),
    "  const parentStarted = start(parent)",
    `  const parent_run: Exactly<StartRead<typeof parentStarted>['services'], ${services}> = true`,
    ...forkLines("parentStarted", services)
  ]
}

const servicesOf = (types: Types) => `${types.commandServices} | ${types.subscriptionServices}`

// The run of a program that needs no service is run as it is, which api-4 broke for a parent of a child written as an
// object: its run asked for `unknown` (step 16, point 4).
const forkLines = (started: string, services: string) =>
  services.split(" | ").every((service) => service === "never")
    ? [`  const forked = () => Effect.runFork(${started}.run)`]
    : []

// The options that `start` asks for: the flags, and what hears the events, whose types it gives.
const startOptions = (types: Types, assert = false) => {
  const options = [
    ...(flagsGiven(types) === undefined ? [] : [`flags: ${flagsGiven(types)}`]),
    ...(types.event === "never"
      ? []
      : [
        assert
          ? `onEvent: (event) => { const heard: Exactly<typeof event, ${types.event}> = true; void heard }`
          : "onEvent: () => {}"
      ])
  ]
  return options.length === 0 ? "" : `, { ${options.join(", ")} }`
}

// What one function makes of `program`, an expression: a name, or the object written in the call. `assert` checks the
// types it gives back, which a broken program, taken by a function that does not check what is broken, need not keep.
const useLines = (use: Use, program: string, types: Types, assert: boolean, onEvent: boolean) => {
  const flags = flagsOption(types)
  const services = servicesOf(types)
  const read = (reader: string, name: string, fields: Readonly<Record<string, string>>) =>
    assert
      ? Object.entries(fields).map(([key, type]) =>
        `  const read_${key}: Exactly<${reader}<typeof ${name}>['${key}'], ${type}> = true`
      )
      : []
  switch (use) {
    case "typed":
      return [`  const typed: Program<{ ${fieldsOf(types)} }> = ${program}`]
    case "start":
      return [
        `  const started = start(${program}${startOptions(types, assert)})`,
        ...read("StartRead", "started", {
          viewModel: types.viewModel,
          message: types.message,
          services,
          external: types.external
        }),
        ...(assert ? forkLines("started", services) : [])
      ]
    case "drive":
      return [
        `  const driven = drive(${program}, (driver) => Effect.succeed(driver)${flags})`,
        ...read("DriveRead", "driven", {
          viewModel: types.viewModel,
          message: types.message,
          services,
          external: types.external,
          event: types.event
        })
      ]
    case "rehearse":
      return [
        `  const rehearsed = rehearse(${program}, (rehearsal) => Effect.succeed(rehearsal)${flags})`,
        ...read("RehearseRead", "rehearsed", {
          state: types.state,
          viewModel: types.viewModel,
          message: types.message,
          command: types.command,
          event: types.event,
          commandServices: types.commandServices,
          external: types.external
        })
      ]
    case "record":
      return [
        `  const recorded = record(${program})`,
        "  const replayed = () => Opt.map(recorded.latest(), (session) => replay(recorded.program, session))",
        "  const shrunk = (died: ProgramDefect) => Opt.flatMap(recorded.session(died), (session) => shrink(recorded.program, session))",
        "  const again = (died: ProgramDefect) => Opt.map(shrunk(died), (small) => replay(recorded.program, small))",
        ...read("RecordRead", "recorded", {
          state: types.state,
          message: types.message,
          command: types.command,
          external: types.external,
          flags: types.flags
        })
      ]
    case "child":
    case "childWhen":
    case "childById":
      return parentLines(use, program, types, assert, onEvent)
    case "standalone":
      return [
        `  const stands = standalone(${program})`,
        ...(assert && types.input !== "never" ? readerLines("stands", aloneTypes(types), "stands_") : [])
      ]
  }
}

// The parts of the functions given `program`, each in a block of its own, with its verdict from the table above.
const usesOf = (
  program: string,
  types: Types,
  given: ReadonlyArray<Use>,
  options: Readonly<{ broken?: Piece | undefined; onEvent?: boolean; form?: string }> = {}
): ReadonlyArray<Part> => [
  ...given.map((use): Part => {
    const reads = types.input !== "never"
    const [taken, given] = reads && alone.has(use) ? [`standalone(${program})`, aloneTypes(types)] : [program, types]
    return {
      label: use,
      // A program that reads nothing stands alone as it is.
      valid: use === "standalone" && !reads ? false : verdictFor(use, options.broken, options.form),
      lines: [
        "  {",
        ...useLines(use, taken, given, options.broken === undefined, options.onEvent ?? true).map((line) =>
          `  ${line}`
        ),
        "  }"
      ]
    }
  }),
  ...(given.includes("start") && types.event !== "never" && types.input === "never"
    ? [{
      label: "start.unheard",
      valid: false,
      lines: [`  start(${program}${flagsOption(types)})`]
    }]
    : []),
  ...(types.input === "never" ? [] : [...alone].filter((use) => given.includes(use)).map((use) => ({
    label: `${use}.reads`,
    valid: false,
    lines: ["  {", ...useLines(use, program, types, false, true).map((line) => `  ${line}`), "  }"]
  }))),
  // Recorded first, and then made to stand alone, whose sessions are the same.
  ...(types.input !== "never" && given.includes("record")
    ? [{
      label: "record.alone",
      valid: verdictFor("standalone", options.broken, options.form),
      lines: [
        "  {",
        `    const recorded = record(${program})`,
        "    const stands = standalone(recorded.program)",
        "    void (() => Opt.map(recorded.latest(), (session) => replay(stands, session)))",
        "  }"
      ]
    }]
    : [])
]

// A case's program, `made`, and the types a valid one gives back.
const madeOf = (c: Case): Readonly<{ lines: ReadonlyArray<string>; expected: Types }> => {
  const v = c.violation
  const has = (name: Name) => c.named.has(name)
  const a = (type: string) => (c.annotate ? `: ${type}` : "")
  const state = S[c.comp]
  const own = ownOf(c)
  const kidded = isKid(c.comp)
  const pair = c.comp === "pair"
  const kt = kidTypesOf(c.kid)
  // Whether the program reads a value of its own parent, which each piece that takes it takes last, and how far `n` goes.
  const reading = has("input")
  const last = (contextual: boolean) => reading ? (contextual ? ", input" : ", input: Rd") : ""
  const top = reading ? "(input.locked ? 9 : 8)" : "9"
  // Whether the parent reads its child's output: where the child has one.
  const reads = kidded && kt.output !== "never"
  const typeFields = [`state: ${state}`]
  if (has("viewModel")) typeFields.push(`viewModel: ${M[c.comp]}`)
  if (has("message")) {
    typeFields.push(v === "clash" ? `message: Own | Readonly<{ _tag: '${tagOf[c.comp]}' }>` : "message: Own")
  }
  if (has("command")) {
    typeFields.push(v === "commandClash" ? `command: Cmd | Readonly<{ _tag: '${tagOf[c.comp]}' }>` : "command: Cmd")
  }
  if (has("event")) typeFields.push("event: Ev")
  if (has("external")) typeFields.push("external: Ext")
  if (has("flags")) typeFields.push("flags: number")
  if (has("output")) typeFields.push("output: boolean")
  if (reading) typeFields.push("input: Rd")
  const ownKey = c.subs === "emits" ? "'own'" : c.subs === "silent" ? "'lock'" : "never"
  if (c.subs !== "none") typeFields.push(`key: ${ownKey}`)
  const T = `{ ${typeFields.join("; ")} }`
  // The function that declares the child: `childWhen` for one that may not be there.
  const declare = c.comp === "childById" ? "childById" : sometimes(c) ? "childWhen" : "child"
  const lines: Array<string> = []
  lines.push(`  const { ${kidded ? "withChildren" : "make"} } = program<${T}>()`)
  const entries: Array<string> = []
  // init: a step of the parent's own state, from which the library starts the child.
  const flagsHere = v === "flagsStep" ? false : v === "flagsUnnamed" ? true : has("flags")
  const n = flagsHere ? "flags" : "0"
  const ownCommands = has("command") || v === "unnamedCommand" ? ["{ _tag: 'Save' }"] : []
  const nValue = v === "wrongInitState" ? `String(${n})` : n
  const stateValue = {
    none: `{ n: ${nValue} }`,
    child: `{ n: ${nValue}, open: true }`,
    childById: `{ n: ${nValue}, ids: [1] }`,
    pair: `{ n: ${nValue}, open: true, ids: [1] }`
  }[c.comp]
  const initCommands = ownCommands.length > 0 ? `, commands: [${ownCommands.join(", ")}]` : ""
  const initTell = v === "tellInInit" ? `, tell: [${itemOf(c, "KReset")}]` : ""
  const initStep = `{ state: ${stateValue}${initCommands}${initTell} }`
  entries.push(
    flagsHere
      ? `    init: (flags${a("number")}) => (${initStep}),`
      : reading && kidded && v !== "initReads"
      ? `    init: () => (${initStep}),`
      : `    init: ${initStep},`
  )
  // What the parent's `update` reads of its child's output, and its type, for a step written apart: by id for children
  // by id, an `Option` for a child alone that may not be there.
  const output = c.comp === "childById"
    ? "children.Kid.output(1)"
    : sometimes(c)
    ? "Opt.getOrElse(children.Kid.output(), () => false)"
    : "children.Kid.output()"
  const outputs = `Readonly<{ Kid: Readonly<{ output: ${
    c.comp === "childById" ? "(id: number) => boolean" : sometimes(c) ? "() => Opt.Option<boolean>" : "() => boolean"
  } }>${pair ? "; Pal: Readonly<{ output: (id: number) => number }>" : ""} }>`
  // What a parent's step takes last, where it reads its child's output.
  const children = (contextual: boolean) =>
    (reads || (kidded && reading) ? (contextual ? ", children" : `, children: ${reads ? outputs : "object"}`) : "")
    + last(contextual)
  // The type of what the parent tells its children, for a step written apart: nothing to a child without `external`.
  const told = [
    ...(kt.external === "never"
      ? []
      : [`Readonly<{ _tag: 'Kid'; message: KReset }>${c.comp === "childById" ? " & Readonly<{ id: number }>" : ""}`]),
    ...(pair ? ["(Readonly<{ _tag: 'Pal'; message: PClear }> & Readonly<{ id: number }>)"] : [])
  ].join(" | ") || "never"
  // update
  if (c.update !== "absent") {
    const message = v === "wrongMessage" ? "Readonly<{ _tag: 'Other' }>" : "Own"
    const commandType = has("command") ? "Cmd" : "never"
    const eventType = has("event") ? "Ev" : "never"
    // A parent's `update` reads its child's output last, in each form a step is written in.
    const read = children(c.update === "contextual")
    const head = c.update === "annotated"
      ? `(message: ${message}${read}) => (state: ${state}) =>`
      : c.update === "outside"
      ? kidded
        ? `(message: ${message}${read}) => (state: ${state}): `
          + `Transition<${state}, ${commandType}, ${eventType}, ${told}> =>`
        : `(message${last(true)}) => (state) =>`
      : `(message${has("message") && v !== "wrongMessage" ? "" : `: ${message}`}${read}) => (state) =>`
    const tellVia = v === "tellWithoutChildren" ? `, tell: [${itemOf(c, "KReset")}]` : ""
    const zero = reads ? `${output} ? 0 : 1` : "0"
    const reset = kidded && c.tell !== "none"
      ? `{ state: { ...state, n: ${zero} }, tell: ${tellsOf(c, v === "ownToChild" ? "KInc" : "KReset")} }`
      : `{ state: { ...state, n: ${zero} }${tellVia} }`
    const commands = v === "wrongCommand"
      ? ", commands: [{ _tag: 'Load' }]"
      : has("command") || v === "unnamedCommand"
      ? ", commands: [{ _tag: 'Save' }]"
      : ""
    const events = v === "wrongEvent"
      ? ", events: [{ _tag: 'Lost' }]"
      : has("event") || v === "unnamedEvent"
      ? ", events: [{ _tag: 'Saved' }]"
      : ""
    const advance = `{ state: { ...state, n: state.n + 1 }${commands}${events} }`
    const steps = c.tell === "switch"
      ? [
        "      switch (message._tag) {",
        `        case 'Reset': return ${reset}`,
        `        case 'Inc': return state.n > ${top} ? reject : ${advance}`,
        "      }"
      ]
      : c.tell === "ternary"
      ? [
        `      if (message._tag === 'Reset') return state.n > ${top} ? reject : ${reset}`,
        // Bounded, as in every form: a command's answer starts the command again.
        `      return state.n > ${top} ? reject : ${advance}`
      ]
      : [
        `      if (message._tag === 'Reset') return ${reset}`,
        `      if (state.n > ${top}) return reject`,
        `      return ${advance}`
      ]
    const body = [`${head} {`, ...steps, "    }"].join("\n")
    if (c.update === "outside") {
      lines.push(
        kidded
          ? `  const update = ${body.replace(/\n {4}/g, "\n  ")}`
          : `  const update: Update<${state}, ${message}, ${commandType}, ${eventType}${reading ? ", Rd" : ""}> = ${
            body.replace(/\n {4}/g, "\n  ")
          }`
      )
      entries.push("    update,")
    } else {
      entries.push(`    update: ${body},`)
    }
  }
  // external: written as `update` is, and, without `update`, as the case annotates. Written apart, it tells nothing:
  // its literal tags would widen there, as anywhere a step is written without the type it returns.
  if ((has("external") && v !== "missingExternal") || v === "externalUnnamed") {
    const form = c.update === "absent" ? (c.annotate ? "annotated" : "contextual") : c.update
    // It takes its children's outputs only to reach what the program reads.
    const read = (contextual: boolean) => reading ? children(contextual) : ""
    const message = v === "wrongExternal" ? "Readonly<{ _tag: 'Other' }>" : "Ext"
    const tells = kidded && c.tell !== "none" && form !== "outside"
      ? tellsOf(c, v === "externalToChild" ? "KInc" : "KReset")
      : undefined
    const reset = tells === undefined
      ? "({ state: { ...state, n: 0 } })"
      : `({ state: { ...state, n: 0 }, tell: ${tells} })`
    const answer = v === "externalRejects"
      ? `state.n > ${top} ? reject : ${reset}`
      : tells !== undefined && c.tell === "ternary"
      ? `(state.n > ${top} ? { state } : { state: { ...state, n: 0 }, tell: ${tells} })`
      : tells !== undefined && c.tell === "switch"
      ? `{ switch (message._tag) { case 'Reset': return { state, tell: ${tells} } } }`
      : reset
    if (form === "outside") {
      lines.push(`  const answer = (message: ${message}${read(false)}) => (state: ${state}) => ${answer}`)
      entries.push("    external: answer,")
    } else {
      const head = form === "annotated"
        ? `(message: ${message}${read(false)}) => (state: ${state}) =>`
        : `(message${v === "wrongExternal" ? `: ${message}` : ""}${read(true)}) => (state) =>`
      entries.push(`    external: ${head} ${answer},`)
    }
  }
  // runCommand
  if ((has("command") && v !== "missingRunCommand") || v === "extraRunCommand") {
    const answer = own === "Own" ? "Opt.some({ _tag: 'Inc' } as const)" : "Opt.none()"
    entries.push(
      `    runCommand: (command${a("Cmd")}) => ${
        c.services ? `Effect.as(Effect.service(Db), ${answer})` : `Effect.succeed(${answer})`
      },`
    )
  }
  if (c.subs !== "none") {
    const listened = c.subs === "emits" ? (c.services ? "feed" : "ticked") : (c.services ? "held" : "idle")
    const read = reading ? children(!c.annotate) : ""
    entries.push(
      `    subscriptions: (state${a(state)}${read}) => state.n > 0${
        reading ? " && input.locked" : ""
      } ? [${ownKey}] : [],`
    )
    entries.push(`    listen: (key${a(ownKey)}) => ${listened},`)
  }
  if (kidded) {
    const read = reading ? children(!c.annotate) : ""
    const handler = c.comp === "childById"
      ? (c.annotate
        ? `(id: number, event: KidEvent${read}) => (state: ${state}) =>`
        : `(id, event${read}) => (state) =>`)
      : (c.annotate ? `(event: KidEvent${read}) => (state: ${state}) =>` : `(event${read}) => (state) =>`)
    const tells = c.tell === "none" ? undefined : tellsOf(c, "KReset")
    const answer = tells === undefined
      ? "({ state })"
      : c.tell === "ternary"
      ? `(state.n > ${top} ? { state } : { state, tell: ${tells} })`
      : c.tell === "switch"
      ? `{ switch (event._tag) { case 'KDone': return { state, tell: ${tells} } } }`
      : `({ state, tell: ${tells} })`
    // A handler for each child with events: none for a child without, which `onEvent` refuses.
    const handlers = [
      ...(kt.event === "never" || v === "missingOnEvent" ? [] : [`Kid: ${handler} ${answer}`]),
      ...(pair
        ? [
          `Pal: ${
            c.annotate ? `(id: number, event: PalEvent) => (state: ${state}) =>` : "(id, event) => (state) =>"
          } ({ state })`
        ]
        : [])
    ]
    if (handlers.length > 0) entries.push(`    onEvent: { ${handlers.join(", ")} },`)
  }
  // makeViewModel
  const viewModel = v === "wrongViewModel" ? "String(state.n)" : reading ? "input.locked ? 0 : state.n" : "state.n"
  const input = reading ? `, input${a("Rd")}` : ""
  const s = `state${a(state)}`
  const kidViewModel = sometimes(c) ? "Opt.getOrElse(children.Kid(), () => 0)" : "children.Kid()"
  switch (c.comp) {
    case "none":
      entries.push(`    makeViewModel: (${s}${input}) => ({ count: ${viewModel} }),`)
      break
    case "child":
      entries.push(`    makeViewModel: (${s}, children${input}) => ({ count: ${viewModel}, kid: ${kidViewModel} }),`)
      break
    case "childById":
      entries.push(
        `    makeViewModel: (${s}, children${input}) => ({ count: ${viewModel}, kids: state.ids.map((id) => children.Kid(id)) }),`
      )
      break
    case "pair":
      entries.push(
        `    makeViewModel: (${s}, children${input}) => ({ count: ${viewModel}, kid: ${kidViewModel}, pals: state.ids.map((id) => children.Pal(id)) }),`
      )
      break
  }
  // output: of the program's own state, and of its child's output where it has one.
  if (has("output")) {
    entries.push(`    output: (${s}${children(!c.annotate)}) => state.n > 0${reads ? ` && ${output}` : ""},`)
  }
  const kidProgram = kidName(c.kid, c.kidFlags)
  const pal = pair ? `, Pal: childById(pal, { ids: (state${a(state)}${input}) => state.ids })` : ""
  lines.push(
    kidded
      ? `  const made = withChildren({ Kid: ${declare}(${kidProgram}${childOptionsOf(c, a)})${pal} }).make({`
      : "  const made = make({"
  )
  lines.push(...(c.order === "reversed" ? [...entries].reverse() : entries))
  lines.push("  })")
  const kidAt = c.comp === "childById" ? " & Readonly<{ id: number }>" : ""
  // A child's message is wrapped whether or not it has any: a child without messages gives a wrapper of `never`.
  const message = [
    own,
    ...(kidded ? [`Readonly<{ _tag: 'Kid'; message: ${kt.message}; instance?: number }>${kidAt}`] : []),
    ...(pair ? ["Readonly<{ _tag: 'Pal'; message: PalMessage; instance?: number }> & Readonly<{ id: number }>"] : [])
  ].join(" | ")
  const kidCommands = kidded && kt.command !== "never"
  const command = [
    has("command") ? "Cmd" : "never",
    ...(kidCommands ? [`Readonly<{ _tag: 'Kid'; instance: number; command: KidCommand }>${kidAt}`] : [])
  ].join(" | ")
  const kept = c.comp === "childById"
    ? "HashMap.HashMap<number, Instance<KidState>>"
    : "Opt.Option<Instance<KidState>>"
  const pals = pair ? "; readonly Pal: HashMap.HashMap<number, Instance<PalState>>" : ""
  const serving = (service: string) => c.services ? service : "never"
  const expected: Types = {
    state: kidded ? `Kept<${state}, { readonly Kid: ${kept}${pals} }>` : state,
    viewModel: has("viewModel") ? M[c.comp] : inferredViewModel[c.comp],
    message,
    command: has("command") || kidCommands ? command : "never",
    event: has("event") ? "Ev" : "never",
    external: has("external") ? "Ext" : "never",
    flags: has("flags") ? "number" : "never",
    commandServices: [has("command") ? serving("Db") : "never", kidded ? kt.commandServices : "never"].join(" | "),
    subscriptionServices: [
      c.subs === "emits" ? serving("Feed") : c.subs === "silent" ? serving("Lock") : "never",
      kidded ? kt.subscriptionServices : "never"
    ].join(" | "),
    key: [
      ownKey,
      ...(kidded && kt.key !== "never" ? [`Readonly<{ _tag: 'Kid'; instance: number; key: 'kid' }>${kidAt}`] : [])
    ].join(" | "),
    output: has("output") ? "boolean" : "never",
    input: reading ? "Rd" : "never"
  }
  return { lines, expected }
}

const generate = (c: Case): ReadonlyArray<Part> => {
  const { expected, lines } = madeOf(c)
  if (!isValid(c)) {
    const flagged = c.named.has("flags") ? ", { flags: () => 3, key: () => 3 }" : ""
    return [{
      label: "program",
      valid: verdictOf(c),
      lines: [...lines, `  const used = child(made${flagged})`]
    }]
  }
  return [
    { label: "program", valid: true, lines: [...lines, ...readerLines("made", expected)] },
    ...usesOf("made", expected, representative(c) ? uses : ["typed", "child", "standalone"]),
    ...(representative(c) ? restarted("made", expected) : [])
  ]
}

// The program started from another state, as "Running" writes it, `{ ...program, init: { state } }`, with a state saved
// before: given to every function, and owed the first rule as the program it spreads is. Its flags are gone with its
// `init`, and the rest of its types are the same, a child's too. Where it has a command of its own, one is written in
// place there, and so is the state of a program without children: their literals name no type of the program.
const restarted = (name: string, types: Types): ReadonlyArray<Part> => {
  const saved = `savedState<StateOf<typeof ${name}>>()`
  const from = (label: string, state: string, commands = "") =>
    usesOf(`{ ...${name}, init: { state: ${state}${commands} } }`, { ...types, flags: "never" }, uses)
      .map((part) => ({ ...part, label: `${label}.${part.label}` }))
  return [
    ...from("restart", saved),
    ...(types.state === "SNone" ? from("restart.state", "{ n: 5 }") : []),
    ...(/\bCmd\b/.test(types.command) ? from("restart.commands", saved, ", commands: [{ _tag: 'Save' }]") : [])
  ]
}

// The axes that change only how `make` is written, the order of its pieces, their annotations, and the form of
// `update`, leave the type it returns the same, as the readers assert in every case: so the cases of one writing are
// given to every function, and every case to `Program<…>` and `child`.
const representative = (c: Case) =>
  c.order === "canonical" && !c.annotate && (c.update === "absent" || c.update === "contextual")

// The hand-written family: a program annotated with `Program<…>`, whose pieces take their types from it.
type HandName = "command" | "event" | "external" | "flags" | "commandServices" | "subscriptionServices"
type HandCase = Readonly<{
  id: string
  named: ReadonlySet<HandName>
  update: "annotated" | "contextual"
  subs: boolean
}>

// A hand-written case's program, `made`, and the types it gives back.
const handOf = (c: HandCase): Readonly<{ lines: ReadonlyArray<string>; expected: Types }> => {
  const has = (name: HandName) => c.named.has(name)
  const fields = ["state: SNone", "viewModel: MNone", "message: Own"]
  if (has("command")) fields.push("command: Cmd")
  if (has("event")) fields.push("event: Ev")
  if (has("external")) fields.push("external: Ext")
  if (has("flags")) fields.push("flags: number")
  if (has("commandServices")) fields.push("commandServices: Db")
  if (has("subscriptionServices")) fields.push("subscriptionServices: Feed")
  if (c.subs) fields.push("key: 'own'")
  const T = `{ ${fields.join("; ")} }`
  const commands = has("command") ? ", commands: [{ _tag: 'Save' }]" : ""
  const events = has("event") ? ", events: [{ _tag: 'Saved' }]" : ""
  const lines = [`  const made: Program<${T}> = {`]
  lines.push(
    has("flags")
      ? `    init: (flags) => ({ state: { n: flags }${commands} }),`
      : `    init: { state: { n: 0 }${commands} },`
  )
  lines.push(
    `    update: ${c.update === "annotated" ? "(message: Own) => (state: SNone) =>" : "(message) => (state) =>"} {`
  )
  lines.push("      if (message._tag === 'Reset') return { state: { n: 0 } }")
  lines.push("      if (state.n > 9) return reject")
  lines.push(`      return { state: { n: state.n + 1 }${commands}${events} }`)
  lines.push("    },")
  if (has("external")) {
    lines.push(
      `    external: ${
        c.update === "annotated" ? "(message: Ext) => (state: SNone) =>" : "(message) => (state) =>"
      } ({ state: { ...state, n: 0 } }),`
    )
  }
  if (has("command")) {
    lines.push(
      has("commandServices")
        ? "    runCommand: (command) => Effect.as(Effect.service(Db), Opt.some({ _tag: 'Inc' } as const)),"
        : "    runCommand: (command) => Effect.succeedSome({ _tag: 'Inc' } as const),"
    )
  }
  lines.push(
    c.subs
      ? "    subscriptions: (state) => state.n > 0 ? ['own'] : [],"
      : "    subscriptions: () => [],"
  )
  if (c.subs) lines.push("    listen: () => feed,")
  lines.push("    makeViewModel: (state) => ({ count: state.n }),")
  lines.push("  }")
  const expected: Types = {
    state: "SNone",
    viewModel: "MNone",
    message: "Own",
    command: has("command") ? "Cmd" : "never",
    event: has("event") ? "Ev" : "never",
    external: has("external") ? "Ext" : "never",
    flags: has("flags") ? "number" : "never",
    commandServices: has("command") && has("commandServices") ? "Db" : "never",
    // As the services of the commands: those named for subscriptions that the program does not have read back as none.
    subscriptionServices: has("subscriptionServices") && c.subs ? "Feed" : "never",
    key: c.subs ? "'own'" : "never",
    output: "never",
    input: "never"
  }
  return { lines, expected }
}

const generateHand = (c: HandCase): ReadonlyArray<Part> => {
  const { expected, lines } = handOf(c)
  return [
    { label: "program", valid: true, lines: [...lines, ...readerLines("made", expected)] },
    ...usesOf("made", expected, uses),
    ...restarted("made", expected)
  ]
}

const subsets = <A>(items: ReadonlyArray<A>): ReadonlyArray<ReadonlySet<A>> =>
  Array.from({ length: 2 ** items.length }, (_, mask) => new Set(items.filter((_, i) => (mask >> i) & 1)))

// The layouts of a parent: the options of its child, whether it starts from flags, and how its steps tell the
// child. Each form of its options is crossed with a tell written inline, and each other tell with the plain options.
type Layout = Readonly<{ kidFlags: boolean; childOptions: ChildOptions; tell: Tell }>
const layoutsOf = (comp: Comp): ReadonlyArray<Layout> => {
  const plain = { kidFlags: false, childOptions: "plain", tell: "none" } as const
  switch (comp) {
    case "none":
      return [plain]
    case "child":
      return [
        ...(["plain", "key", "there", "listening"] as const).map((childOptions) => ({
          ...plain,
          childOptions,
          tell: "inline" as const
        })),
        ...(["none", "ternary", "switch"] as const).map((tell) => ({ ...plain, tell })),
        ...(["plain", "there", "listening"] as const).map((childOptions) => ({
          ...plain,
          kidFlags: true,
          childOptions,
          tell: "inline" as const
        }))
      ]
    case "childById":
      return [
        ...(["plain", "listening"] as const).map((childOptions) => ({
          ...plain,
          childOptions,
          tell: "inline" as const
        })),
        ...(["none", "ternary", "switch", "mapped"] as const).map((tell) => ({ ...plain, tell })),
        ...(["plain", "listening"] as const).map((childOptions) => ({
          ...plain,
          kidFlags: true,
          childOptions,
          tell: "inline" as const
        })),
        { ...plain, kidFlags: true, tell: "mapped" }
      ]
    case "pair":
      return [
        { ...plain, tell: "inline" },
        plain,
        { ...plain, childOptions: "there", tell: "inline" },
        { ...plain, kidFlags: true, tell: "inline" }
      ]
  }
}

// The id of a case of `make`, from its axes.
const idOf = (c: Omit<Case, "id">) =>
  [
    c.comp,
    c.update,
    [...c.named].join("+") || "state",
    ...(c.subs === "none" ? [] : [c.subs]),
    ...(c.services ? [] : ["free"]),
    ...(c.kid === "full" ? [] : [`kidLacks-${c.kid}`]),
    ...(c.kidFlags ? ["kidFlags"] : []),
    ...(isKid(c.comp) ? [c.childOptions, `tell-${c.tell}`] : []),
    c.order,
    ...(c.annotate ? ["annotated"] : [])
  ].join(".")

// Rows of values, an index for each factor, such that each value of a factor meets each value of every other factor in
// one row at least, wherever a row that `ok` takes can hold them both. Greedy, and the same on each run: a row starts
// from a pair not yet met, and takes for each other factor the value that meets the most pairs not yet met, among
// those that leave the row one that `ok` can take whole. `ok` judges a row of which some factors are `undefined`.
type Row = ReadonlyArray<number | undefined>
const crossedInPairs = (sizes: ReadonlyArray<number>, ok: (row: Row) => boolean): ReadonlyArray<Row> => {
  const values = (f: number) => Array.from({ length: sizes[f] ?? 0 }, (_, value) => value)
  const given = (row: Row, f: number, value: number) => row.map((v, g) => g === f ? value : v)
  const completes = (row: Row): boolean => {
    const free = row.indexOf(undefined)
    return ok(row) && (free < 0 || values(free).some((value) => completes(given(row, free, value))))
  }
  const key = (f: number, x: number, g: number, y: number) => f < g ? `${f}.${x}.${g}.${y}` : `${g}.${y}.${f}.${x}`
  const empty: Row = sizes.map(() => undefined)
  const open = new Map<string, Row>()
  sizes.forEach((_, f) =>
    sizes.forEach((_, g) => {
      if (g <= f) return
      for (const x of values(f)) {
        for (const y of values(g)) {
          const pair = given(given(empty, f, x), g, y)
          if (completes(pair)) open.set(key(f, x, g, y), pair)
        }
      }
    })
  )
  const rows: Array<Row> = []
  // A pair met is taken out of `open`, and its iteration skips it.
  for (const pair of open.values()) {
    let row = pair
    sizes.forEach((_, f) => {
      if (row[f] !== undefined) return
      const meets = (x: number) => row.filter((y, g) => y !== undefined && open.has(key(f, x, g, y))).length
      const best = values(f).sort((x, y) => meets(y) - meets(x)).find((x) => completes(given(row, f, x)))
      if (best !== undefined) row = given(row, f, best)
    })
    row.forEach((x, f) => row.forEach((y, g) => g > f && open.delete(key(f, x ?? -1, g, y ?? -1))))
    rows.push(row)
  }
  return rows
}

// How a program of `make` is written, crossed in full with what `make` infers of it, which a writing can lose: its
// children, a view model not named, and the services of its own pieces. So a lead of three axes among these is found,
// as a program that fails to compile only reversed, not annotated and with its view model left to inference. The form
// of `update` belongs to the writing: with the order and the annotations it chooses the cases given to every function
// (`representative`), which so meet each value of every other axis.
type Order = Case["order"]
type Kernel = Readonly<{
  comp: Comp
  viewModel: boolean
  services: boolean
  update: UpdateForm
  order: Order
  annotate: boolean
}>
const comps: ReadonlyArray<Comp> = ["none", "child", "childById", "pair"]
const updates: ReadonlyArray<UpdateForm> = ["absent", "annotated", "contextual", "outside"]
const kernels: ReadonlyArray<Kernel> = comps.flatMap((comp) =>
  [false, true].flatMap((viewModel) =>
    [true, false].flatMap((services) =>
      updates.flatMap((update) =>
        (["canonical", "reversed"] as const).flatMap((order) =>
          [false, true].map((annotate) => ({ comp, viewModel, services, update, order, annotate }))
        )
      )
    )
  )
)
// The layouts of every composition, each once: a composition takes only its own, and tells nothing to a child without
// `external`.
const layoutKey = (l: Layout) => `${l.kidFlags}.${l.childOptions}.${l.tell}`
const untold = (l: Layout): Layout => ({ ...l, tell: "none" })
const layouts: ReadonlyArray<Layout> = [
  ...new Map(comps.flatMap(layoutsOf).flatMap((l) => [l, untold(l)]).map((l) => [layoutKey(l), l])).values()
]
const layoutsTold = (comp: Comp, told: boolean) => new Set(layoutsOf(comp).map((l) => layoutKey(told ? l : untold(l))))
// The other axes, each crossed in pairs with the kernel and with each other: the layout of a parent, what its child
// lacks, what the program names beside its view model, its output, and its subscriptions. `pal` lacks no piece of its
// own types, so a pair crosses no shape of its child.
const kids: ReadonlyArray<KidShape> = ["full", ...kidShapes]
const toggles: ReadonlyArray<boolean> = [false, true]
const listened: ReadonlyArray<Subs> = ["none", "emits", "silent"]
const toggled = ["command", "event", "external", "flags", "output", "input"] as const
const factors: ReadonlyArray<ReadonlyArray<unknown>> = [kernels, layouts, kids, listened, ...toggled.map(() => toggles)]
// A row of indices, read as the values of its factors, each `undefined` where the row gives none.
const drawn = (row: Row) => {
  const at = <A>(f: number, of: ReadonlyArray<A>) => {
    const index = row[f]
    return index === undefined ? undefined : of[index]
  }
  return {
    kernel: at(0, kernels),
    layout: at(1, layouts),
    kid: at(2, kids),
    subs: at(3, listened),
    toggles: toggled.map((_, index) => at(4 + index, toggles))
  }
}
const crossings = crossedInPairs(factors.map((factor) => factor.length), (row) => {
  const { kernel, kid, layout, subs, toggles: [command] } = drawn(row)
  if (kernel === undefined) return true
  if (kid !== undefined && kid !== "full" && kernel.comp !== "child" && kernel.comp !== "childById") return false
  const told = kid === undefined ? [true, false] : [kidTypesOf(kid).external !== "never"]
  if (layout !== undefined && !told.some((t) => layoutsTold(kernel.comp, t).has(layoutKey(layout)))) return false
  // A subscription that answers with an own message needs one: without an `update`, it answers with none.
  if (subs === "emits" && kernel.update === "absent") return false
  // Without own commands or subscriptions, nothing of its own needs a service.
  return kernel.services || command !== false || subs !== "none"
})

const cases: Array<Case> = []
for (const row of crossings) {
  const { kernel, kid, layout, subs, toggles: on } = drawn(row)
  if (kernel === undefined || kid === undefined || layout === undefined || subs === undefined) continue
  const named = new Set<Name>([
    ...(kernel.viewModel ? ["viewModel" as const] : []),
    ...toggled.filter((name, index) => on[index] === true && name !== "output" && name !== "input")
  ])
  if (kernel.update !== "absent") named.add("message")
  if (on[toggled.indexOf("output")] === true) named.add("output")
  if (on[toggled.indexOf("input")] === true) named.add("input")
  const c: Omit<Case, "id"> = {
    named,
    comp: kernel.comp,
    update: kernel.update,
    subs,
    ...layout,
    order: kernel.order,
    annotate: kernel.annotate,
    services: kernel.services,
    kid
  }
  cases.push({ ...c, id: idOf(c) })
}
// The broken rules: secondary, a few of each, to see that the checks the library has still hold.
const violations: ReadonlyArray<
  Readonly<{ violation: Violation; applies: (c: Case) => boolean; named?: (named: Set<Name>) => void }>
> = [
  { violation: "wrongMessage", applies: (c) => c.update !== "absent" },
  { violation: "wrongViewModel", applies: () => true },
  { violation: "wrongCommand", applies: (c) => c.update !== "absent" },
  { violation: "missingRunCommand", applies: () => true },
  { violation: "wrongEvent", applies: (c) => c.update !== "absent" },
  { violation: "missingExternal", applies: () => true },
  { violation: "externalUnnamed", applies: () => true, named: (named) => named.delete("external") },
  { violation: "externalRejects", applies: () => true },
  { violation: "wrongExternal", applies: () => true },
  { violation: "externalToChild", applies: (c) => isKid(c.comp) },
  { violation: "unnamedCommand", applies: () => true, named: (named) => named.delete("command") },
  { violation: "unnamedEvent", applies: (c) => c.update !== "absent", named: (named) => named.delete("event") },
  { violation: "flagsStep", applies: () => true },
  { violation: "flagsUnnamed", applies: () => true, named: (named) => named.delete("flags") },
  { violation: "wrongInitState", applies: () => true },
  { violation: "missingOnEvent", applies: (c) => isKid(c.comp) },
  { violation: "ownToChild", applies: (c) => isKid(c.comp) && c.update !== "absent" },
  { violation: "clash", applies: (c) => c.comp !== "none" && c.update !== "absent" },
  { violation: "commandClash", applies: (c) => c.comp !== "none" },
  { violation: "extraRunCommand", applies: () => true, named: (named) => named.delete("command") },
  // `message` named and no `update`, and an `update` with no `message` named.
  { violation: "missingUpdate", applies: (c) => c.update === "absent", named: (named) => named.add("message") },
  { violation: "updateUnnamed", applies: (c) => c.update !== "absent", named: (named) => named.delete("message") },
  // A step tells only a child the parent has, by its id for children by id, and never from `init`.
  { violation: "tellWrongChild", applies: (c) => isKid(c.comp) },
  { violation: "tellWithoutChildren", applies: (c) => !isKid(c.comp) && c.update !== "absent" },
  { violation: "tellInInit", applies: (c) => isKid(c.comp) },
  { violation: "tellMissingId", applies: (c) => c.comp === "childById" },
  { violation: "tellWrongId", applies: (c) => c.comp === "childById" },
  // A child that reads is given a value, and no other is; and a parent that reads waits for one before it starts.
  { violation: "missingInput", applies: (c) => c.comp === "child" || c.comp === "childById" },
  { violation: "inputToChild", applies: (c) => isKid(c.comp) },
  {
    violation: "initReads",
    applies: (c) => isKid(c.comp),
    named: (named) => {
      named.add("input")
      named.delete("flags")
    }
  }
]
for (const comp of comps) {
  for (const update of ["absent", "annotated", "contextual"] as const) {
    for (const { violation, applies, named: adjust } of violations) {
      const named = new Set<Name>(update === "absent" ? names : [...names, "message"])
      adjust?.(named)
      const c: Case = {
        id: "",
        named,
        comp,
        update,
        subs: "none",
        kidFlags: false,
        childOptions: "plain",
        tell: isKid(comp) ? "inline" : "none",
        order: "canonical",
        annotate: false,
        services: true,
        kid: violation === "missingInput" ? "reads" : "full",
        violation
      }
      if (!applies(c)) continue
      cases.push({ ...c, id: `invalid.${violation}.${comp}.${update}` })
    }
  }
}
const handCases: Array<HandCase> = []
const handNames = ["command", "event", "external", "flags", "commandServices", "subscriptionServices"] as const
for (const named of subsets(handNames)) {
  for (const update of ["annotated", "contextual"] as const) {
    for (const subs of named.has("subscriptionServices") ? [false, true] : [false]) {
      handCases.push({
        id: `hand.${update}.${[...named].join("+") || "plain"}${subs ? ".subs" : ""}`,
        named,
        update,
        subs
      })
    }
  }
}

// The family of programs written as an object not typed `Program<…>`, which the functions take as it is (step 16,
// point 2): in a constant, with every parameter annotated; written in the call, annotated or contextual; or spread
// from a typed program with its `update` written again, annotated or contextual. Contextual, the message of `update`
// and the flags of `init` stay annotated: nothing else names them.
type ObjectName = "command" | "event" | "external" | "flags" | "output"
const objectNames: ReadonlyArray<ObjectName> = ["command", "event", "external", "flags", "output"]
type ObjectForm = "constant" | "call" | "spread"
// The rules a program written as an object can break, each in the piece that the functions which check it read.
type ObjectCase = Readonly<{
  id: string
  named: ReadonlySet<ObjectName>
  subs: Subs
  form: ObjectForm
  annotate: boolean
}>

const keyOf = (subs: Subs) => subs === "emits" ? "'own'" : subs === "silent" ? "'lock'" : undefined

// The object's pieces, each with the piece it is.
const objectEntries = (o: ObjectCase): ReadonlyArray<readonly [Piece, string]> => {
  const has = (name: ObjectName) => o.named.has(name)
  const S = "SNone"
  const a = (type: string) => (o.annotate ? `: ${type}` : "")
  const n = "state.n"
  const st = (value: string) => `{ n: ${value} }`
  const commands = has("command") ? ", commands: [save]" : ""
  const events = has("event") ? ", events: [saved]" : ""
  // Typed where the pieces are annotated: else `start` would infer the state from the literal, and `StateOf` read it
  // from `makeViewModel`, which differ by a `readonly`, in a form that no page shows.
  const initState = `${st(has("flags") ? "flags" : "0")}${o.annotate ? " as SNone" : ""}`
  const key = keyOf(o.subs)
  const entries: Array<readonly [Piece, string]> = [
    [
      "init",
      has("flags")
        ? `init: (flags: number) => ({ state: ${initState}${commands} }),`
        : `init: { state: ${initState}${commands} },`
    ],
    [
      "update",
      [
        `update: (message: Own) => (state${a(S)}) => {`,
        `  if (message._tag === 'Reset') return { state: ${st("0")} }`,
        `  if (${n} > 9) return reject`,
        `  return { state: ${st(`${n} + 1`)}${commands}${events} }`,
        "},"
      ].join("\n")
    ]
  ]
  if (has("external")) {
    entries.push(["external", `external: (message${a("Ext")}) => (state${a(S)}) => ({ state: ${st("0")} }),`])
  }
  if (has("command")) {
    entries.push(["runCommand", `runCommand: (command${a("Cmd")}) => Effect.as(Effect.service(Db), Opt.some(inc)),`])
  }
  entries.push([
    "subscriptions",
    key === undefined
      ? "subscriptions: () => [],"
      : `subscriptions: (state${a(S)})${o.annotate ? `: ReadonlyArray<${key}>` : ""} => ${n} > 0 ? [${key}] : [],`
  ])
  if (key !== undefined) entries.push(["listen", `listen: (key${a(key)}) => ${o.subs === "emits" ? "feed" : "held"},`])
  entries.push(["makeViewModel", `makeViewModel: (state${a(S)}) => ({ count: ${n} }),`])
  if (has("output")) entries.push(["output", `output: (state${a(S)}) => ${n} > 0,`])
  return entries
}

const objectText = (entries: ReadonlyArray<readonly [Piece, string]>, indent: string) =>
  [
    "{",
    ...entries.flatMap(([, entry]) => entry.split("\n").map((line) => `${indent}  ${line}`)),
    `${indent}}`
  ].join("\n")

// The types a program written as an object gives back: those it is written with, `SNone` where it is annotated, and
// `SNone` and `MNone` where it is spread from a typed one.
const objectTypes = (o: ObjectCase): Types => {
  const has = (name: ObjectName) => o.named.has(name)
  const key = keyOf(o.subs)
  const spread = o.form === "spread"
  return {
    state: spread || o.annotate ? "SNone" : "{ n: number }",
    viewModel: spread ? "MNone" : "{ count: number }",
    message: "Own",
    command: has("command") ? "Cmd" : "never",
    event: has("event") ? "Ev" : "never",
    external: has("external") ? "Ext" : "never",
    flags: has("flags") ? "number" : "never",
    commandServices: has("command") ? "Db" : "never",
    subscriptionServices: o.subs === "emits" ? "Feed" : o.subs === "silent" ? "Lock" : "never",
    key: key ?? "never",
    output: has("output") ? "boolean" : "never",
    input: "never"
  }
}

const generateObject = (o: ObjectCase): ReadonlyArray<Part> => {
  const has = (name: ObjectName) => o.named.has(name)
  const types = objectTypes(o)
  const options = { form: formId(o.form, o.annotate) }
  switch (o.form) {
    case "constant": {
      const lines = [`  const made = ${objectText(objectEntries(o), "  ")}`, ...readerLines("made", types)]
      return [{ label: "program", valid: true, lines }, ...usesOf("made", types, uses, options)]
    }
    case "call":
      return usesOf(objectText(objectEntries(o), "    "), types, uses, options)
    case "spread": {
      // The program spread from, typed, with its pieces contextual, and the `update` written again over it.
      const base = objectText(objectEntries({ ...o, annotate: false }), "  ")
      const commands = has("command") ? ", commands: [save]" : ""
      const events = has("event") ? ", events: [saved]" : ""
      const a = (type: string) => (o.annotate ? `: ${type}` : "")
      const update = [
        `update: (message${a("Own")}) => (state${a("SNone")}) => {`,
        "  if (message._tag === 'Reset') return { state: { n: 0 } }",
        "  if (state.n > 9) return reject",
        `  return { state: { n: state.n + 1 }${commands}${events} }`,
        "}"
      ].map((line, index) => index === 0 ? line : `      ${line}`).join("\n")
      return [
        { label: "program", valid: true, lines: [`  const base: Program<{ ${fieldsOf(types)} }> = ${base}`] },
        ...usesOf(`{ ...base, ${update} }`, types, uses, options)
      ]
    }
  }
}

const objectCases: Array<ObjectCase> = []
const objectForms: ReadonlyArray<readonly [ObjectForm, boolean]> = [
  ["constant", true],
  ["call", true],
  ["call", false],
  ["spread", true],
  ["spread", false]
]
const formId = (form: ObjectForm, annotate: boolean) => `${form}${annotate ? ".annotated" : ".contextual"}`
for (const named of subsets(objectNames)) {
  for (const subs of ["none", "emits", "silent"] as const) {
    for (const [form, annotate] of objectForms) {
      objectCases.push({
        id: ["object", formId(form, annotate), [...named].join("+") || "state", ...(subs === "none" ? [] : [subs])]
          .join("."),
        named,
        subs,
        form,
        annotate
      })
    }
  }
}
// By the three rules the types of a program keep (`AGENTS.md`, "What belongs here"): `true` must compile, and fails
// only against the first or the third; `false` must not, since it breaks the second; and `refused` must not either,
// but would break none if it compiled, so that it is reported apart, as a note. `untyped` is a valid program in a form
// not typed `Program<…>`, which is owed the second and the third rule but not the first: a form may be refused, but
// never taken wrongly. So it is a lead only where it compiles and an assertion of its types fails, and a note where it
// is refused.
type Verdict = boolean | "refused" | "untyped"

// Cases written by hand, each with its verdict.
const specials: ReadonlyArray<Readonly<{ id: string; valid: Verdict; body: string }>> = [
  {
    id: "special.silent-subscription-without-message",
    valid: true,
    body: `  const made = program<{ state: SNone; key: 'lock' }>().make({
    init: { state: { n: 0 } },
    subscriptions: (state) => state.n > 0 ? ['lock'] : [],
    listen: () => held,
    makeViewModel: () => null,
  })
  const message: Exactly<MessageOf<typeof made>, never> = true
  const services: Exactly<SubscriptionServicesOf<typeof made>, Lock> = true
  return [message, services]`
  },
  {
    id: "special.empty-subscriptions-without-message",
    valid: "refused",
    body: `  const made = program<{ state: SNone }>().make({
    init: { state: { n: 0 } },
    subscriptions: () => [],
    makeViewModel: () => null,
  })
  const message: Exactly<MessageOf<typeof made>, never> = true
  const services: Exactly<SubscriptionServicesOf<typeof made>, never> = true
  return [message, services]`
  },
  {
    id: "special.silent-subscription-beside-messages",
    valid: true,
    body: `  const made = program<{ state: SNone; message: Own; key: 'lock' | 'own' }>().make({
    init: { state: { n: 0 } },
    update: () => (state) => ({ state }),
    subscriptions: () => ['lock', 'own'],
    listen: (key) => key === 'lock' ? held : feed,
    makeViewModel: () => null,
  })
  const services: Exactly<SubscriptionServicesOf<typeof made>, Lock | Feed> = true
  return services`
  },
  // A state is any value: a type without fields, and a number.
  ...["{}", "Readonly<{}>", "Record<never, never>"].map((type) => ({
    id: `special.state-without-fields.${type}`,
    valid: true,
    body: `  const made = program<{ state: ${type} }>().make({ init: { state: {} }, makeViewModel: () => null })
  const used = child(made)
  return used`
  })),
  {
    id: "special.state-number",
    valid: true,
    body: `  const made = program<{ state: number }>().make({ init: { state: 0 }, makeViewModel: (n) => n })
  const state: Exactly<StateOf<typeof made>, number> = true
  const used = child(made)
  return [state, used]`
  },
  {
    id: "special.state-object",
    valid: true,
    body: `  const made = program<{ state: object }>().make({ init: { state: {} }, makeViewModel: () => null })
  const state: Exactly<StateOf<typeof made>, object> = true
  const used = child(made)
  return [state, used]`
  },
  // `viewModel: never` named is checked: a view model that is drawn is refused, one that is never drawn is true.
  {
    id: "special.view-model-never-drawn",
    valid: false,
    body:
      `  const made = program<{ state: SNone; viewModel: never }>().make({ init: { state: { n: 0 } }, makeViewModel: (state) => state.n })
  return made`
  },
  {
    id: "special.view-model-never-not-drawn",
    valid: true,
    body: `  const made = program<{ state: SNone; viewModel: never }>().make({
    init: { state: { n: 0 } },
    makeViewModel: () => {
      throw new Error('never drawn')
    },
  })
  const viewModel: Exactly<ViewModelOf<typeof made>, never> = true
  return viewModel`
  },
  // A misspelled name is a name not given: the program compiles as it would without it.
  {
    id: "special.misspelled-name-in-program",
    valid: true,
    body:
      `  const made = program<{ state: SNone; viewModl: MNone }>().make({ init: { state: { n: 0 } }, makeViewModel: (state) => ({ count: state.n }) })
  const viewModel: Exactly<ViewModelOf<typeof made>, { count: number }> = true
  return viewModel`
  },
  {
    id: "special.misspelled-name-in-Program",
    valid: true,
    body: `  const made: Program<{ state: SNone; viewModel: MNone; message: Own; evnt: Ev }> = {
    init: { state: { n: 0 } },
    update: () => (state) => ({ state }),
    subscriptions: () => [],
    makeViewModel: (state) => ({ count: state.n }),
  }
  const event: Exactly<EventOf<typeof made>, never> = true
  return event`
  },
  // A parent's `external` passes on to its child only what the child's `external` takes, whatever its own type.
  ...([["'KReset'", "KReset", true], ["'KReset'", "KInc", false], ["string", "KReset", true], [
    "string",
    "KInc",
    false
  ]] as const)
    .map(([tag, sent, valid]) => ({
      id: `special.external-passed-on.${tag === "string" ? "string" : "literal"}.${sent}`,
      valid,
      body: `  const Parent = program<{ state: OuterOwn; external: Readonly<{ _tag: ${tag} }> }>()
  const parent = Parent.withChildren({ Kid: child(kid) }).make({
    init: { state: { m: 0 } },
    external: () => (state) => ({ state, tell: [{ _tag: 'Kid', message: { _tag: '${sent}' } }] }),
    onEvent: { Kid: () => (state) => ({ state }) },
    makeViewModel: () => null,
  })
  const external: Exactly<ExternalOf<typeof parent>, Readonly<{ _tag: ${tag} }>> = true
  const message: Exactly<MessageOf<typeof parent>, Readonly<{ _tag: 'Kid'; message: KidMessage; instance?: number }>> = true
  return [external, message]`
    })),
  // A wide type for the external messages is true, and read back as named.
  ...(["any", "unknown"] as const).map((type) => ({
    id: `special.wide-external.${type}`,
    valid: true as const,
    body: `  const made = program<{ state: SNone; external: ${type} }>().make({
    init: { state: { n: 0 } },
    external: () => (state) => ({ state }),
    makeViewModel: () => null,
  })
  const read: Exactly<ExternalOf<typeof made>, ${type}> = true
  return read`
  })),
  // A wide type in a place of a program without children is true, and read back as named.
  ...(["message", "command", "event"] as const).flatMap((place) =>
    (["any", "unknown"] as const).map((type) => ({
      id: `special.wide-${place}.${type}`,
      valid: true as const,
      body: `  const made = program<{ state: SNone; message: ${place === "message" ? type : "Own"}${
        place === "message" ? "" : `; ${place}: ${type}`
      } }>().make({
    init: { state: { n: 0 } },
    update: () => (state) => ({ state }),${place === "command" ? "\n    runCommand: () => Effect.succeedNone," : ""}
    makeViewModel: () => null,
  })
  const read: Exactly<${
        place === "message" ? "MessageOf" : place === "command" ? "CommandOf" : "EventOf"
      }<typeof made>, ${type}> = true
  return read`
    }))
  ),
  {
    id: "special.wide-view-model.any",
    valid: true,
    body:
      `  const made = program<{ state: SNone; viewModel: any }>().make({ init: { state: { n: 0 } }, makeViewModel: (state) => state.n })
  const viewModel: Exactly<ViewModelOf<typeof made>, any> = true
  return viewModel`
  },
  // What a step tells is folded by `andThen`, and keeps its literal tags there too.
  {
    id: "special.tell-through-andThen",
    valid: true,
    body: `  const Parent = program<{ state: SChildById; message: Own }>()
  const parent = Parent.withChildren({ Kid: childById(kid, { ids: (state) => state.ids }) }).make({
    init: { state: { n: 0, ids: [1] } },
    update: () => (state) =>
      andThen({ state: { ...state, n: 0 }, tell: [{ _tag: 'Kid', id: 1, message: { _tag: 'KReset' } }] }, (state) => ({
        state,
        tell: state.ids.map((id) => ({ _tag: 'Kid', id, message: { _tag: 'KReset' } })),
      })),
    onEvent: { Kid: () => (state) => ({ state }) },
    makeViewModel: () => null,
  })
  return parent`
  },
  // A parent of no children is a program whose state is kept, with nothing beside its own.
  {
    id: "special.no-children",
    valid: true,
    body: `  const made = program<{ state: SNone; message: Own }>().withChildren({}).make({
    init: { state: { n: 0 } },
    update: () => (state) => ({ state }),
    makeViewModel: (state) => state.n,
  })
  const state: Exactly<StateOf<typeof made>, Kept<SNone, {}>> = true
  const message: Exactly<MessageOf<typeof made>, Own> = true
  return [state, message]`
  },
  {
    id: "special.generic-program-of-t",
    valid: true,
    body:
      `  const viewModels = <T extends { state: object; viewModel: unknown; message: unknown }>(p: Program<T>) => p.makeViewModel
  const maker = <T extends { state: object }>() => program<T>()
  const made = maker<{ state: SNone }>().make({ init: { state: { n: 0 } }, makeViewModel: (state) => state.n })
  const viewModel: Exactly<ReturnType<typeof viewModels<{ state: SNone; viewModel: number; message: never }>>, (state: SNone) => number> = true
  return [viewModels(made), viewModel]`
  },
  // A function that makes a parent of any program is an overload over erased types (the guide, "Composition"): the
  // rules of a child are not decided for a type parameter.
  {
    id: "special.generic-program-of-t-as-child",
    valid: "refused",
    body: `  const asChild = <T extends { state: SNone; viewModel: unknown; message: unknown }>(p: Program<T>) =>
    child(p)
  return asChild`
  },
  // `T` may name flags or messages, which a step and no `update` would break.
  {
    id: "special.generic-make-of-t",
    valid: false,
    body:
      `  const made = <T extends { state: SNone }>() => program<T>().make({ init: { state: { n: 0 } }, makeViewModel: () => null })
  return made`
  }
]

// The messages given to every function that takes one (step 16, point 5), in each form a test or a view writes one: a
// literal, with a constructor of `Data.taggedEnum` over the own messages of the program that takes it (`own`), or over
// its whole message, which builds the wrapper of a child's (`whole`), and as a value typed `MessageOf`
// (`typed`). A function takes the message the program names, as the readers of each use assert in every form a program
// is written, so that a message is taken or refused by its type alone: the messages are given to one program of `make`
// for each message it can have, alone, and as a child alone and by id, whose parent's messages wrap its own. Each
// function's parameter is asserted to be the message of the program, which a wider one would take as well.
type MessageForm = "literal" | "own" | "whole" | "typed"
const messageForms: ReadonlyArray<MessageForm> = ["literal", "own", "whole", "typed"]
// What a dispatch takes: its type, the constructors over its own messages (`ownType`, none where it has none) and over
// all of them, and its entries: an own message, with the fields it has but its tag, or the wrapper of a child's, with
// the id it is addressed by and whether it carries the `instance` of an answer.
type Entry =
  | Readonly<{ kind: "own"; tag: string; fields: string }>
  | Readonly<{ kind: "wrap"; tag: string; id?: string; instance: boolean; target: Target }>
type Target = Readonly<{
  type: string
  ownType?: string
  own: string
  whole: string
  entries: ReadonlyArray<Entry>
}>

// The messages of `target` in `form`, the typed one but as the literals its values are typed from.
const messagesIn = (target: Target, form: Exclude<MessageForm, "typed">): ReadonlyArray<string> =>
  target.entries.flatMap((entry) => {
    if (entry.kind === "own") {
      const args = entry.fields === "" ? "" : `{ ${entry.fields} }`
      return form === "literal"
        ? [`{ _tag: '${entry.tag}'${entry.fields === "" ? "" : `, ${entry.fields}`} }`]
        : [`${form === "own" ? target.own : target.whole}.${entry.tag}(${args})`]
    }
    const id = entry.id === undefined ? "" : `id: ${entry.id}, `
    return messagesIn(entry.target, form).flatMap((inner) =>
      (entry.instance ? ["", ", instance: 1"] : [""]).map((instance) =>
        form === "whole"
          ? `${target.whole}.${entry.tag}({ ${id}message: ${inner}${instance} })`
          : `{ _tag: '${entry.tag}', ${id}message: ${inner}${instance} }`
      )
    )
  })

// The messages of `target` as a part gives them: the lines that declare them, for values typed, and the expressions.
const givenIn = (target: Target, form: MessageForm, prefix: string) => {
  if (form !== "typed") return { lines: [], messages: messagesIn(target, form) }
  const literals = messagesIn(target, "literal")
  return {
    lines: literals.map((literal, index) => `const ${prefix}${index}: ${target.type} = ${literal}`),
    messages: literals.map((_, index) => `${prefix}${index}`)
  }
}

// The constructors of `target` and of the dispatches it wraps, each declared once.
const constructorsOf = (target: Target): ReadonlyArray<string> => {
  const own = target.ownType === undefined ? [] : [`  const ${target.own} = Data.taggedEnum<${target.ownType}>()`]
  const whole = target.whole === target.own && target.ownType !== undefined
    ? []
    : [`  const ${target.whole} = Data.taggedEnum<${target.type}>()`]
  const wrapped = target.entries.flatMap((entry) => entry.kind === "wrap" ? constructorsOf(entry.target) : [])
  return [...new Set([...own, ...whole, ...wrapped])]
}

const kidTarget: Target = {
  type: "MessageOf<typeof kid>",
  ownType: "KidMessage",
  own: "KidOwn",
  whole: "KidWhole",
  entries: [{ kind: "own", tag: "KInc", fields: "" }]
}
const palTarget: Target = {
  type: "MessageOf<typeof pal>",
  ownType: "PalMessage",
  own: "PalOwn",
  whole: "PalWhole",
  entries: [{ kind: "own", tag: "PSet", fields: "text: 'a'" }]
}
// What a program of `make` takes, by its composition: its own messages, and the wrappers of its children's, by the id
// the case writes.
const targetOf = (c: Case): Target => ({
  type: "MessageOf<typeof made>",
  ...(ownOf(c) === "Own" ? { ownType: "Own" } : {}),
  own: "MadeOwn",
  whole: "Made",
  entries: [
    ...(ownOf(c) === "Own" ? ["Inc", "Reset"].map((tag) => ({ kind: "own" as const, tag, fields: "" })) : []),
    ...(isKid(c.comp)
      ? [{
        kind: "wrap" as const,
        tag: "Kid",
        ...(c.comp === "childById" ? { id: "1" } : {}),
        instance: true,
        target: kidTarget
      }]
      : []),
    ...(c.comp === "pair"
      ? [{ kind: "wrap" as const, tag: "Pal", id: "1", instance: true, target: palTarget }]
      : [])
  ]
})

// What the parent of `parentLines` takes: its own message where the program has an external one, and the program's,
// wrapped.
const parentTarget = (made: Target, byId: boolean, external: boolean): Target => ({
  type: "MessageOf<typeof parent>",
  ...(external ? { ownType: "Go" } : {}),
  own: "ParentOwn",
  whole: "ParentWhole",
  entries: [
    ...(external ? [{ kind: "own" as const, tag: "Go", fields: "" }] : []),
    { kind: "wrap", tag: "Inner", ...(byId ? { id: "1" } : {}), instance: true, target: made }
  ]
})

// The functions that take a message: the dispatch of a run, and of a driver, each child's that `forwardTo` makes of
// them, the `send` of a driver and of a rehearsal, the `hear` of a rehearsal, and `applyAll`.
type Taker = "dispatch" | "forwardTo" | "driver.dispatch" | "driver.send" | "send" | "hear" | "applyAll"
// And those that take an external one: the `tell` of a run, of a driver and of a rehearsal.
type Teller = "tell" | "driver.tell" | "rehearsal.tell"
const tellers: ReadonlyArray<Teller> = ["tell", "driver.tell", "rehearsal.tell"]
const takers: ReadonlyArray<Taker> = [
  "dispatch",
  "forwardTo",
  "driver.dispatch",
  "driver.send",
  "send",
  "hear",
  "applyAll"
]

// The lines that give `forwardTo` of `dispatch` the messages of each dispatch that `target` wraps, and of those they
// wrap in turn.
const forwardLines = (dispatch: string, target: Target, form: MessageForm, prefix: string): ReadonlyArray<string> =>
  target.entries.flatMap((entry, index) => {
    if (entry.kind === "own") return []
    const name = `${prefix}${index}`
    const given = givenIn(entry.target, form, `${name}_message`)
    return [
      `const ${name} = forwardTo(${dispatch}, '${entry.tag}'${entry.id === undefined ? "" : `, ${entry.id}`})`,
      `const ${name}_takes: Exactly<Parameters<typeof ${name}>[0], ${entry.target.type}> = true`,
      // The same child's, by an instance: it takes the same messages.
      `const ${name}_instance = forwardTo(${dispatch}, { _tag: '${entry.tag}', ${
        entry.id === undefined ? "" : `id: ${entry.id}, `
      }instance: 1 })`,
      `const ${name}_instance_takes: Exactly<Parameters<typeof ${name}_instance>[0], ${entry.target.type}> = true`,
      ...given.lines,
      ...given.messages.map((message) => `${name}(${message})`),
      ...forwardLines(name, entry.target, form, `${name}_to`)
    ]
  })

// What one function makes of the messages of `target`, given to `program` in `form`; nothing for `forwardTo` where the
// program wraps no dispatch.
const takerLines = (
  taker: Taker,
  program: string,
  types: Types,
  target: Target,
  form: MessageForm
): ReadonlyArray<string> => {
  const flags = flagsOption(types)
  const given = givenIn(target, form, "message")
  const sent = (to: string) => given.messages.map((message) => `  ${to}(() => Opt.some(${message}))`)
  const takes = (type: string) => `const takes: Exactly<${type}, ${target.type}> = true`
  switch (taker) {
    case "dispatch":
      return [
        `const dispatch = start(${program}${startOptions(types)}).app.dispatch`,
        takes("Parameters<typeof dispatch>[0]"),
        ...given.lines,
        ...given.messages.map((message) => `dispatch(${message})`)
      ]
    case "forwardTo": {
      const forwarded = forwardLines("dispatch", target, form, "to")
      return forwarded.length === 0
        ? []
        : [`const dispatch = start(${program}${startOptions(types)}).app.dispatch`, ...forwarded]
    }
    case "driver.dispatch":
    case "driver.send":
      return [
        ...given.lines,
        `const driven = drive(${program}, (driver) => Effect.sync(() => {`,
        ...(taker === "driver.dispatch"
          ? [
            `  ${takes("Parameters<typeof driver.dispatch>[0]")}`,
            ...given.messages.map((message) => `  driver.dispatch(${message})`)
          ]
          : [
            `  const takes: Exactly<ReturnType<Parameters<typeof driver.send>[0]>, Opt.Option<${target.type}>> = true`,
            ...sent("driver.send")
          ]),
        `})${flags})`
      ]
    case "send":
    case "hear":
      return [
        ...given.lines,
        `const rehearsed = rehearse(${program}, (rehearsal) => Effect.sync(() => {`,
        ...(taker === "send"
          ? [
            `  const takes: Exactly<ReturnType<Parameters<typeof rehearsal.send>[0]>, Opt.Option<${target.type}>> = true`,
            ...sent("rehearsal.send")
          ]
          : [
            `  ${takes("Parameters<typeof rehearsal.hear>[1]")}`,
            ...given.messages.map((message) => `  rehearsal.hear((key) => key === 'heard', ${message})`)
          ]),
        `})${flags})`
      ]
    case "applyAll":
      return [
        ...given.lines,
        `applyAll(${program}.update, [${given.messages.join(", ")}], savedState<StateOf<typeof ${program}>>())`
      ]
  }
}

// What one function makes of the external messages of `program`, given in `form`, each a `Reset`: nothing for a program
// that has none.
const tellerLines = (teller: Teller, program: string, types: Types, form: MessageForm): ReadonlyArray<string> => {
  if (types.external === "never") return []
  const target: Target = {
    type: `ExternalOf<typeof ${program}>`,
    ownType: types.external,
    own: "Told",
    whole: "Told",
    entries: [{ kind: "own", tag: "Reset", fields: "" }]
  }
  const given = givenIn(target, form, "message")
  const flags = flagsOption(types)
  const [open, tell, close] = teller === "tell"
    ? [`const { tell } = start(${program}${startOptions(types)})`, "tell", ""]
    : teller === "driver.tell"
    ? [`const driven = drive(${program}, (driver) => Effect.gen(function*() {`, "yield* driver.tell", `})${flags})`]
    : [
      `const rehearsed = rehearse(${program}, (rehearsal) => Effect.gen(function*() {`,
      "yield* rehearsal.tell",
      `})${flags})`
    ]
  const told = teller === "tell" ? "tell" : teller
  return [
    ...constructorsOf(target),
    ...given.lines,
    open,
    `const takes: Exactly<Parameters<typeof ${told}>[0], ${target.type}> = true`,
    ...given.messages.map((message) => `${tell}(${message})`),
    close
  ]
}

// The parts of the functions given the messages of `target`, and of those that tell the program, one for each function
// and form.
const takersOf = (program: string, types: Types, target: Target): ReadonlyArray<Part> => {
  const parts = (label: string, linesIn: (form: MessageForm) => ReadonlyArray<string>) =>
    messageForms.flatMap((form): ReadonlyArray<Part> => {
      const lines = linesIn(form)
      return lines.length === 0
        ? []
        : [{ label: `${label}.${form}`, valid: true, lines: ["  {", ...lines.map((line) => `    ${line}`), "  }"] }]
    })
  return [
    ...takers.flatMap((taker) => parts(taker, (form) => takerLines(taker, program, types, target, form))),
    ...tellers.flatMap((teller) => parts(teller, (form) => tellerLines(teller, program, types, form)))
  ]
}

// One program of `make` for each message it can have: its own or none, and its composition. It has an external
// message, so that the parent it is given to has one of its own. The axes of point 6 change no message but a child's
// that lacks them all, which nothing can send.
const messageCases = comps.flatMap((comp) =>
  (["Own", "never"] as const).flatMap((own) => {
    if (comp === "none" && own === "never") return []
    const layout = layoutsOf(comp)[0]
    if (layout === undefined) return []
    const c: Omit<Case, "id"> = {
      named: new Set<Name>(own === "Own" ? ["external", "message"] : ["external"]),
      comp,
      update: own === "Own" ? "contextual" : "absent",
      subs: "none",
      ...layout,
      order: "canonical",
      annotate: false,
      services: true,
      kid: "full"
    }
    return [{ ...c, id: idOf(c) }]
  })
)

const messageMembers: ReadonlyArray<Member> = messageCases.flatMap((c) => {
  const { expected, lines } = madeOf(c)
  const made = targetOf(c)
  const alone: Member = {
    id: `message.${c.id}`,
    parts: [
      { label: "program", valid: true, lines: [...lines, ...constructorsOf(made)] },
      ...takersOf("made", expected, made)
    ]
  }
  const asChild = (byId: boolean): Member => {
    const target = parentTarget(made, byId, expected.external !== "never")
    return {
      id: `message.${c.id}.${byId ? "childById" : "child"}`,
      parts: [
        {
          label: "program",
          valid: true,
          lines: [
            ...lines,
            ...parentLines(byId ? "childById" : "child", "made", expected, false, true),
            ...constructorsOf(target)
          ]
        },
        ...takersOf("parent", parentTypes(expected, byId ? "childById" : "child"), target)
      ]
    }
  }
  return [alone, asChild(false), asChild(true)]
})

const header = `import * as Data from 'effect/Data'
import * as Effect from 'effect/Effect'
import * as HashMap from 'effect/HashMap'
import * as Opt from 'effect/Option'
import {
  andThen, child, childById, childWhen, type CommandOf, forwardTo, type CommandServicesOf, type EventOf, type ExternalOf, type FlagsOf, type Instance, type Kept, type KeyOf,
  type MessageOf, type ViewModelOf, type InputOf, type OutputOf, type Program, program, type ProgramDefect, reject, standalone, start, type StateOf,
  type SubscriptionServicesOf, type Transition, type Update,
} from '../src/index.ts'
import { record, replay, shrink } from '../src/recorder/index.ts'
import { applyAll, drive, rehearse } from '../src/testing/index.ts'
import {
  type Cmd, Db, type DriveRead, type Ev, type Exactly, type Ext, type Feed, feed, type Go, held, idle, inc, type Lock,
  kid, type KidCommand, type KidDb, type KidEvent, type KidFeed, type KidMessage, type KidState, kidF, type KReset,
  type MChild, type MChildById, type MNone, type MPair, other,
  type OuterOwn, type Own, pal, type PalEvent, type PalMessage, type PalState, type PClear, type Rd, type RecordRead, type RehearseRead,
  type SChild, type SChildById, type SPair, save, saved,
  savedState, type SNone, type StartRead, stray, ticked,
} from '../tools/inference/prelude.ts'
import * as Kids from './kids.ts'
`

// The run of the matrix (step 16, point 4): what compiles runs without a defect that the types could prevent, the
// second rule. Each program of a valid case is played with messages drawn by fast-check, alone and as the child of the
// parents of `parentLines`, which tell it its external messages, give it its flags and hear its events. The forms of
// a program differ in their types alone, so one program is played for each that runs differently: a program of
// `make` once for each type (`representative`), a program written as an object in a constant, and each hand-written
// one. The special cases are not played: each is written for what it checks of the types.
type Runnable = Readonly<{
  id: string
  lines: ReadonlyArray<string>
  types: Types
  messages: ReadonlyArray<string>
}>

const ownMessages = ["{ _tag: 'Inc' }", "{ _tag: 'Reset' }"]

// The messages a program of `make` is given: its own, those its children's views send, by an instance that may be past
// and an id that may not be there.
const messagesOf = (c: Case): ReadonlyArray<string> => [
  ...(ownOf(c) === "Own" ? ownMessages : []),
  ...(isKid(c.comp) && kidTypesOf(c.kid).message !== "never"
    ? (c.comp === "childById" ? ["id: 1, ", "id: 2, "] : [""]).flatMap((id) =>
      ["", ", instance: 0", ", instance: 1"].map((instance) =>
        `{ _tag: 'Kid', ${id}message: { _tag: 'KInc' }${instance} }`
      )
    )
    : []),
  ...(c.comp === "pair"
    ? [1, 2].flatMap((id) =>
      ["", ", instance: 0"].map((instance) =>
        `{ _tag: 'Pal', id: ${id}, message: { _tag: 'PSet', text: 'a' }${instance} }`
      )
    )
    : [])
]

const runnables: ReadonlyArray<Runnable> = [
  ...cases.filter((c) => isValid(c) && representative(c)).map((c) => {
    const { expected, lines } = madeOf(c)
    return { id: c.id, lines, types: expected, messages: messagesOf(c) }
  }),
  ...handCases.map((c) => {
    const { expected, lines } = handOf(c)
    return { id: c.id, lines, types: expected, messages: ownMessages }
  }),
  ...objectCases.filter((o) => o.form === "constant").map((o) => ({
    id: o.id,
    lines: [`  const made = ${objectText(objectEntries(o), "  ")}`],
    types: objectTypes(o),
    messages: ownMessages
  }))
]

// What a runnable plays: the program, from its `init`, and as a child alone and as children by id, from their parent's.
// A parent's messages are those of the program, wrapped as its view sends them, and its own, which tells the program
// its external message.
const runLines = (r: Runnable) => {
  const reads = r.types.input !== "never"
  const flags = flagsGiven(reads ? aloneTypes(r.types) : r.types)
  const from = flags === undefined ? "top.init" : `top.init(${flags})`
  const go = r.types.external === "never" ? [] : ["{ _tag: 'Go' }"]
  const parent = (name: string, byId: boolean, wrapped: ReadonlyArray<string>) => [
    `  const ${name} = (() => {`,
    ...parentLines(byId ? "childById" : "child", "made", r.types, false, true),
    "    return parent",
    "  })()",
    `  const ${name}Played = played<typeof ${name}>('${r.id}/${
      byId ? "childById" : "child"
    }', ${name}, ${name}.init, [${[...go, ...wrapped].join(", ")}])`
  ]
  return [
    ...r.lines,
    `  const top = ${reads ? "standalone(made)" : "made"}`,
    `  const alone = played<typeof top>('${r.id}', top, ${from}, [${r.messages.join(", ")}])`,
    ...parent(
      "asChild",
      false,
      r.messages.flatMap((m) => [`{ _tag: 'Inner', message: ${m} }`, `{ _tag: 'Inner', message: ${m}, instance: 1 }`])
    ),
    ...parent(
      "asChildById",
      true,
      r.messages.flatMap((m) => [1, 2].map((id) => `{ _tag: 'Inner', id: ${id}, message: ${m} }`))
    ),
    "  return [alone, asChildPlayed, asChildByIdPlayed]"
  ]
}

// The run's files import what the cases do, but `savedState`, which exists only for `tsc`, and `played`.
const runHeader = header.replace(" savedState,", " played,")

// `asserts` are the lines, numbered as `tsc` numbers them, that assert the types a function gave back (`Exactly`), and
// that its run needs no service (`forkLines`).
const isAssert = (line: string) => line.includes(": Exactly<") || line.includes("Effect.runFork(")

type Span = Readonly<{
  id: string
  file: string
  from: number
  to: number
  valid: Verdict
  asserts: ReadonlySet<number>
}>

// A parent with `count` children, each with commands, events, subscriptions and services.
const scaled = (count: number) => {
  const ids = Array.from({ length: count }, (_, i) => i)
  return `import { child, type MessageOf, program } from '../../src/index.ts'
import { type Go, kid } from '../../tools/inference/prelude.ts'

type State = Readonly<{ n: number }>

export const { withChildren } = program<{ state: State; message: Go }>()

export const parent = withChildren({ ${ids.map((i) => `K${i}: child(kid)`).join(", ")} }).make({
  init: { state: { n: 0 } },
  update: () => (state) => ({ state, tell: [{ _tag: 'K${count - 1}', message: { _tag: 'KReset' } }] }),
  onEvent: { ${ids.map((i) => `K${i}: () => (state) => ({ state })`).join(", ")} },
  makeViewModel: (_, children) => ({ ${ids.map((i) => `k${i}: children.K${i}()`).join(", ")} }),
})

export type Message = MessageOf<typeof parent>
`
}

const compilerOptions = (exact: boolean, unchecked: boolean) => ({
  target: "ES2022",
  lib: ["ES2022"],
  module: "ESNext",
  moduleResolution: "bundler",
  allowImportingTsExtensions: true,
  verbatimModuleSyntax: true,
  strict: true,
  exactOptionalPropertyTypes: exact,
  noUncheckedIndexedAccess: unchecked,
  skipLibCheck: true,
  types: []
})

type Diagnostic = Readonly<{ file: string; line: number; code: string; text: string }>
const parse = (output: string): Array<Diagnostic> => {
  const diagnostics: Array<Diagnostic> = []
  for (const raw of output.split("\n")) {
    const [, file, line, code, text] = /^(.+?)\((\d+),\d+\): error (TS\d+): (.*)$/.exec(raw.trim()) ?? []
    if (file !== undefined && code !== undefined && text !== undefined) {
      diagnostics.push({ file: file.replace(/\\/g, "/"), line: Number(line), code, text })
    }
  }
  return diagnostics
}

// One `tsc` on one file of cases or of the scale, with the options of `config`: what it reports. `config` names the
// configuration of the compiler too, since the checks of every configuration run at once.
const check = Effect.fnUntraced(function*(tsc: string, config: string, options: object, file: string) {
  const path = yield* Path.Path
  const directory = yield* out
  yield* write(path.join(directory, config), JSON.stringify({ compilerOptions: options, files: [file] }))
  const { stdout } = yield* exec(
    ChildProcess.make("node", [tsc, "-p", config, "--pretty", "false"], { cwd: directory })
  )
  return parse(stdout)
})

// The cases of a file: a `tsc` on a file of 4,608 of them holds 3 GB under 5.9, so a group is cut into files of this
// many, which take less memory each and share the jobs evenly. Each file pays for loading Effect's declarations once,
// about a second.
const chunk = 512

const list = (name: string, description: string, fallback: string) =>
  Flag.String(name).pipe(
    Flag.withDescription(description),
    Flag.withDefault(fallback),
    Flag.map((items) => items.split(","))
  )

// The values of an option of the compiler that the matrix takes, each with each value of the others.
const booleans = (name: string, option: string) =>
  list(name, `The values of ${option} the cases are checked with: true, false, or both separated by commas`, "true")
    .pipe(
      Flag.filter((items) => items.every((item) => item === "true" || item === "false"), () => "true, false, or both"),
      Flag.map((items) => items.map((item) => item === "true"))
    )

const command = Command.make(
  "inference",
  {
    typescript: list("typescript", "The versions of TypeScript the cases are checked with", "5.9,6.0,7.0"),
    exact: booleans("exact", "exactOptionalPropertyTypes"),
    unchecked: booleans("unchecked", "noUncheckedIndexedAccess"),
    filter: Flag.String("filter").pipe(
      Flag.withDescription("Generates only the cases whose id holds this text: all of them when none is given"),
      Flag.optional
    ),
    scale: list("scale", "The numbers of children of the parents of the scale", "1,2,4,8,16,32,64").pipe(
      Flag.map((counts) => counts.map(Number)),
      Flag.filter(
        (counts) => counts.every((count) => Number.isInteger(count) && count >= 1),
        () => "whole numbers of at least 1"
      )
    ),
    jobs: Flag.Int("jobs").pipe(
      Flag.withDescription(
        "How many `tsc` run at once, over the files of every configuration, and how many files are played at once"
      ),
      Flag.withDefault(Math.max(1, Math.floor(navigator.hardwareConcurrency / 2))),
      Flag.filter((jobs) => jobs >= 1, () => "a whole number of at least 1")
    ),
    run: Flag.Boolean("run").pipe(
      Flag.withDescription(
        "Plays the programs of the valid cases with messages drawn by fast-check, once `tsc` has checked them, in place"
          + " of checking the cases: none may die of a defect"
      ),
      Flag.withDefault(false)
    ),
    runs: Flag.Int("runs").pipe(
      Flag.withDescription("How many lists of messages each program is played with, under --run"),
      Flag.withDefault(20),
      Flag.filter((runs) => runs >= 1, () => "a whole number of at least 1")
    ),
    seed: Flag.Int("seed").pipe(
      Flag.withDescription("The seed of fast-check under --run, to play again a run that found a defect"),
      Flag.optional
    )
  },
  Effect.fnUntraced(
    function*(
      {
        exact: exacts,
        filter: chosen,
        jobs,
        run,
        runs,
        scale: counts,
        seed: given,
        typescript: typescripts,
        unchecked: uncheckeds
      }
    ) {
      const filter = Opt.getOrUndefined(chosen)
      // The run checks its own files alone, with no scale.
      const scale = run ? [] : counts
      const selected = cases.filter((c) => filter === undefined || c.id.includes(filter))
      const selectedHand = handCases.filter((c) => filter === undefined || c.id.includes(filter))
      const selectedObject = objectCases.filter((o) => filter === undefined || o.id.includes(filter))
      const fs = yield* FileSystem.FileSystem
      const { join } = yield* Path.Path
      const root = yield* repository
      const directory = yield* out
      const spans: Array<Span> = []
      yield* fs.remove(directory, { recursive: true, force: true })
      yield* fs.makeDirectory(directory, { recursive: true })
      yield* write(join(directory, "kids.ts"), kidsModule())
      const groups = new Map<string, Array<Member>>()
      const add = (group: string, member: Member) => groups.set(group, [...(groups.get(group) ?? []), member])
      for (const r of run ? runnables : []) {
        if (filter === undefined || r.id.includes(filter)) {
          add("run", { id: r.id, parts: [{ label: "run", valid: true, lines: runLines(r) }] })
        }
      }
      for (const c of run ? [] : selected) {
        add(c.violation === undefined ? `${c.comp}.${c.update}` : `invalid.${c.comp}`, { id: c.id, parts: generate(c) })
      }
      for (const c of run ? [] : selectedHand) add("hand", { id: c.id, parts: generateHand(c) })
      for (const o of run ? [] : selectedObject) {
        add(`object.${o.form}`, { id: o.id, parts: generateObject(o) })
      }
      for (const member of run ? [] : messageMembers) {
        if (filter === undefined || member.id.includes(filter)) add("message", member)
      }
      for (const special of run ? [] : specials) {
        if (filter === undefined || special.id.includes(filter)) {
          add("special", {
            id: special.id,
            parts: [{ label: "case", valid: special.valid, lines: special.body.split("\n") }]
          })
        }
      }
      const files: Array<string> = []
      for (const [group, all] of groups) {
        for (let first = 0; first < all.length; first += chunk) {
          const file = `${group}.${first / chunk}.ts`
          // The lines of the file, the first numbered 1, as `tsc` numbers them.
          const text = (run ? runHeader : header).trimEnd().split("\n")
          all.slice(first, first + chunk).forEach((member, index) => {
            text.push("", `// ${member.id}`, `export function case${index}() {`)
            for (const part of member.parts) {
              const from = text.length + 1
              // A program written in the call spans lines of its own.
              const written = part.lines.flatMap((line) => line.split("\n"))
              text.push(...written)
              spans.push({
                id: member.parts.length === 1 ? member.id : `${member.id}/${part.label}`,
                file,
                from,
                to: text.length,
                valid: part.valid,
                asserts: new Set(written.flatMap((line, index) => isAssert(line) ? [from + index] : []))
              })
            }
            text.push("}")
          })
          yield* write(join(directory, file), `${text.join("\n")}\n`)
          files.push(file)
        }
      }
      const valid = spans.filter((span) => span.valid === true || span.valid === "untyped").length
      yield* Console.log(`${spans.length} cases (${valid} valid) in ${files.length} files`)
      for (const count of scale) yield* write(join(directory, `scale/scale${count}.ts`), scaled(count))
      // The TypeScripts, installed apart as `smoke.ts` installs them.
      const tsDir = join(root, "node_modules/.cache/inference-typescripts")
      const missing = yield* Effect.filter(
        typescripts,
        (version) => Effect.map(fs.exists(join(tsDir, `node_modules/typescript-${version}`)), (exists) => !exists)
      )
      if (missing.length > 0) {
        yield* write(
          join(tsDir, "package.json"),
          JSON.stringify({
            name: "inference-typescripts",
            private: true,
            dependencies: Object.fromEntries(
              typescripts.map((version) => [`typescript-${version}`, `npm:typescript@~${version}`])
            )
          })
        )
        yield* step(tsDir, "npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"])
      }
      // One `tsc` for each file of cases and each configuration, all in one pool: one program of all the cases takes
      // too much memory under 5.9, and 5.9 and 6.0 check on one thread.
      const configurations = yield* Effect.forEach(
        exacts.flatMap((exact) =>
          uncheckeds.flatMap((unchecked) => typescripts.map((version) => ({ exact, unchecked, version })))
        ),
        (configuration) =>
          Effect.map(
            readJson(join(tsDir, `node_modules/typescript-${configuration.version}/package.json`)),
            ({ version: exactVersion }) => ({
              ...configuration,
              exactVersion: exactVersion as string,
              tsc: join(tsDir, `node_modules/typescript-${configuration.version}/bin/tsc`),
              name: `${configuration.version}-${configuration.exact}-${configuration.unchecked}`
            })
          )
      )
      yield* Console.log(`${files.length * configurations.length} checks, ${jobs} at a time`)
      const started = performance.now()
      const checked = yield* Effect.forEach(
        configurations.flatMap((configuration) => files.map((file) => ({ configuration, file }))),
        ({ configuration, file }) =>
          Effect.gen(function*() {
            const begun = performance.now()
            const options = { ...compilerOptions(configuration.exact, configuration.unchecked), noEmit: true }
            const diagnostics = yield* check(
              configuration.tsc,
              `tsconfig.${configuration.name}.${file}.json`,
              options,
              file
            )
            return { name: configuration.name, diagnostics, seconds: (performance.now() - begun) / 1000 }
          }),
        { concurrency: jobs }
      )
      yield* Console.log(`checked in ${((performance.now() - started) / 1000).toFixed(1)}s`)
      // A diagnostic is of the file it names: the files of the cases are all in `directory`.
      const fileOf = (d: Diagnostic) => d.file.slice(d.file.lastIndexOf("/") + 1)
      const spansOf = new Map<string, Array<Span>>()
      for (const span of spans) spansOf.set(span.file, [...(spansOf.get(span.file) ?? []), span])
      const report: Record<string, unknown> = {}
      for (const { exact, exactVersion, name, tsc, unchecked, version } of configurations) {
        const own = checked.filter((result) => result.name === name)
        const diagnostics = own.flatMap((result) => result.diagnostics)
        const seconds = own.reduce((sum, result) => sum + result.seconds, 0).toFixed(1)
        const byFile = new Map<string, Array<Diagnostic>>()
        for (const d of diagnostics) byFile.set(fileOf(d), [...(byFile.get(fileOf(d)) ?? []), d])
        const outside = diagnostics.filter((d) =>
          !(spansOf.get(fileOf(d)) ?? []).some((s) => d.line >= s.from && d.line <= s.to)
        )
        const wrong: Array<Readonly<{ id: string; why: string; errors: ReadonlyArray<string> }>> = []
        const notes: Array<Readonly<{ id: string; why: string; errors: ReadonlyArray<string> }>> = []
        for (const span of spans) {
          const found = (byFile.get(span.file) ?? []).filter((d) => d.line >= span.from && d.line <= span.to)
          const errors = found.map((d) => `${d.line - span.from + 1}: ${d.code} ${d.text}`)
          if (span.valid === "untyped") {
            if (found.length > 0 && found.every((d) => span.asserts.has(d.line))) {
              wrong.push({ id: span.id, why: "valid, but taken with other types", errors })
            } else if (found.length > 0) {
              notes.push({ id: span.id, why: "valid in a form not typed, and refused: no rule is broken", errors })
            }
          } else if (span.valid === "refused") {
            if (errors.length === 0) {
              notes.push({ id: span.id, why: "refused, but compiles: no rule is broken", errors })
            }
          } else if (span.valid && errors.length > 0) wrong.push({ id: span.id, why: "valid, but fails", errors })
          else if (!span.valid && errors.length === 0) {
            wrong.push({ id: span.id, why: "broken, but compiles", errors })
          }
        }
        yield* Console.log(
          `typescript ${exactVersion}, exactOptionalPropertyTypes ${exact}, noUncheckedIndexedAccess ${unchecked}: ${seconds}s of checks, ${wrong.length} leads, ${notes.length} notes, ${outside.length} errors outside the cases`
        )
        for (const d of outside.slice(0, 10)) {
          yield* Console.log(`  outside: ${d.file}(${d.line}): ${d.code} ${d.text}`)
        }
        // The leads counted by what they are, the family of the case and the part: one cause often makes many.
        const tally = new Map<string, number>()
        for (const w of wrong) {
          const family = w.id.startsWith("invalid.") ? w.id.split(".").slice(0, 2).join(".") : w.id.split(".")[0]
          const part = w.id.includes("/") ? w.id.slice(w.id.lastIndexOf("/") + 1) : "case"
          const kind = `${w.why}: ${family}/${part}`
          tally.set(kind, (tally.get(kind) ?? 0) + 1)
        }
        for (const [kind, count] of tally) yield* Console.log(`  ${count} ${kind}`)
        for (const w of [...wrong, ...notes].slice(0, 10)) yield* Console.log(`  ${w.why}: ${w.id}`)
        // The scale, one file at a time: the time to check it, and the size of its declarations.
        const scaleReport: Array<
          Readonly<{ count: number; seconds: string; declarations: number; errors: number }>
        > = []
        for (const count of scale) {
          const declarations = join(directory, `declarations/${version}-${exact}-${unchecked}`)
          const begun = performance.now()
          const errors = yield* check(tsc, `tsconfig.scale${count}.json`, {
            ...compilerOptions(exact, unchecked),
            declaration: true,
            emitDeclarationOnly: true,
            outDir: declarations,
            rootDir: ".."
          }, `scale/scale${count}.ts`)
          const took = ((performance.now() - begun) / 1000).toFixed(1)
          const emitted = join(declarations, `.inference/scale/scale${count}.d.ts`)
          const size = (yield* fs.exists(emitted)) ? (yield* fs.readFileString(emitted)).length : -1
          scaleReport.push({ count, seconds: took, declarations: size, errors: errors.length })
        }
        yield* Console.log(
          `  scale: ${
            scaleReport.map((s) =>
              `${s.count}: ${s.seconds}s ${s.declarations}B${s.errors > 0 ? ` ${s.errors} errors` : ""}`
            ).join(", ")
          }`
        )
        report[`${exactVersion}/${exact}/${unchecked}`] = { seconds, wrong, notes, outside, scale: scaleReport }
      }
      yield* write(join(directory, "report.json"), JSON.stringify(report, null, 2))
      yield* Console.log(`report: ${join(directory, "report.json")}`)
      const leads = Object.values(report).reduce(
        (sum: number, configuration) =>
          sum + (configuration as Readonly<{ wrong: ReadonlyArray<unknown> }>).wrong.length,
        0
      )
      if (leads > 0) return yield* new Failed({ message: `${leads} leads` })
      if (!run) return
      // Each program played from one seed, printed, so that `--seed` plays a run that found a defect again.
      const seed = Opt.getOrElse(given, () => Math.floor(Math.random() * 2 ** 31))
      yield* Console.log(`playing, ${runs} lists of messages for each program, seed ${seed}`)
      const begun = performance.now()
      const played = yield* Effect.forEach(
        files,
        (file) =>
          Effect.gen(function*() {
            const { exitCode, stderr, stdout } = yield* exec(
              ChildProcess.make("bun", [
                join(root, "tools/inference/play.ts"),
                join(directory, file),
                "--runs",
                String(runs),
                "--seed",
                String(seed)
              ], { cwd: root })
            )
            if (exitCode !== 0) {
              return { count: 0, deaths: [{ id: file, died: `play exited with ${exitCode}: ${stderr}` }] }
            }
            return JSON.parse(stdout.trim().split("\n").at(-1) ?? "") as Readonly<{
              count: number
              deaths: ReadonlyArray<Death>
            }>
          }),
        { concurrency: jobs }
      )
      const count = played.reduce((sum, file) => sum + file.count, 0)
      const deaths = played.flatMap((file) => file.deaths)
      const seconds = ((performance.now() - begun) / 1000).toFixed(1)
      yield* Console.log(`played ${count} programs in ${seconds}s: ${deaths.length} died`)
      for (const death of deaths.slice(0, 10)) {
        yield* Console.log(
          `  ${death.id}: ${death.died}${death.messages ? ` on ${JSON.stringify(death.messages)}` : ""}`
        )
      }
      yield* write(join(directory, "run.json"), JSON.stringify({ seed, deaths }, null, 2))
      yield* Console.log(`report: ${join(directory, "run.json")}`)
      if (deaths.length > 0) return yield* new Failed({ message: `${deaths.length} programs died, seed ${seed}` })
    }
  )
)

main(command)
