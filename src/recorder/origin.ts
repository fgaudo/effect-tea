// An origin names a command, or a key, by a place in a list and by tags, never by its data: a mended program, whose
// lists may differ, is then searched for the same tags. What a parent wraps for a child is told by the names of the
// children that the parent declares, and never by a field `instance`, which a command of its own may have.
import * as Equal from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as Opt from "effect/Option"
import * as Predicate from "effect/Predicate"
import { childrenKey, type ChildSaid, type Instance } from "../compose.ts"
import { externalOf } from "../program.ts"
import { insideKey, type Pieces } from "../recording.ts"
import type { Update } from "../update.ts"
import type { AnyStep } from "./session.ts"

/** What a list holds: the commands of a step, or the keys of a state. It is the field that a parent wraps each in. */
export type Kind = "command" | "key"

const field = (value: unknown, name: string): unknown => Predicate.hasProperty(value, name) ? value[name] : undefined

/** What says the children of a program that `standalone` made, whose state is kept beside its value, or nothing. */
export const insideOf = (program: object): object | undefined =>
  (program as Readonly<{ [insideKey]?: object }>)[insideKey]

/** What a parent says of its children, by name, or nothing of a program without children. */
export const childrenOf = (program: object): Readonly<Record<string, ChildSaid>> | undefined =>
  ((insideOf(program) ?? program) as Readonly<{ [childrenKey]?: Readonly<Record<string, ChildSaid>> }>)[childrenKey]

/** The program of the child that a parent wrapped `value` for, or nothing where it is the program's own. */
const childOf = (program: object, value: unknown): Pieces | undefined => {
  const children = childrenOf(program)
  const tag = field(value, "_tag")
  return children !== undefined && typeof tag === "string" && Object.hasOwn(children, tag)
    ? children[tag]?.program
    : undefined
}

/** The tags of a command or of a key, as `Page › Load`: a string is its own, and a value with no tag is its type. */
export const tagsOf = (program: Pieces, kind: Kind, value: unknown): string => {
  if (typeof value === "string") return value
  const tag = field(value, "_tag")
  if (typeof tag !== "string") return typeof value
  const child = childOf(program, value)
  return child === undefined ? tag : `${tag} › ${tagsOf(child, kind, field(value, kind))}`
}

// Whether a command, or a key, is of the child that a message names, by its name and its id at each level. Its instance
// is not asked: a mended program may number its children otherwise.
const isOf = (program: Pieces, kind: Kind, value: unknown, message: unknown): boolean => {
  const child = childOf(program, value)
  return child === undefined || (
    field(message, "_tag") === field(value, "_tag") &&
    Equal.equals(field(message, "id"), field(value, "id")) &&
    isOf(child, kind, field(value, kind), field(message, "message"))
  )
}

/** The place `at` where it fits, else the first of `list` that does, or -1. */
export const placeNear = (list: ReadonlyArray<unknown>, at: number, fits: (place: number) => boolean): number =>
  at < list.length && fits(at) ? at : list.findIndex((_, place) => fits(place))

/**
 * The place in `list` of what sent `message`, or -1 where nothing there did: its own place where it fits there, else
 * the first that does, since a mended program may list others before it. `free` says which places may be taken.
 */
export const placeOf = (
  program: Pieces,
  kind: Kind,
  list: ReadonlyArray<unknown>,
  { at, tags }: Readonly<{ at: number; tags: string }>,
  message: unknown,
  free: (at: number) => boolean
): number =>
  placeNear(
    list,
    at,
    (place) => free(place) && tagsOf(program, kind, list[place]) === tags && isOf(program, kind, list[place], message)
  )

/** The message with the instances of what sent it here, in the place of those that the run gave them. */
export const numbered = (program: Pieces, kind: Kind, message: unknown, sender: unknown): unknown => {
  const child = childOf(program, sender)
  return child === undefined ? message : {
    ...(message as object),
    instance: field(sender, "instance"),
    message: numbered(child, kind, field(message, "message"), field(sender, kind))
  }
}

/** A command, or a key, with no number of an instance, by which a part of a session finds that of another instance. */
export const unnumbered = (program: Pieces, kind: Kind, value: unknown): unknown => {
  const child = childOf(program, value)
  return child === undefined
    ? value
    : { ...(value as object), instance: 0, [kind]: unnumbered(child, kind, field(value, kind)) }
}

/** The message of a view with the instances that are there in `state`, in the place of those that it names. */
export const renumbered = (program: object, message: unknown, state: unknown): unknown => {
  const inside = insideOf(program)
  if (inside !== undefined) return renumbered(inside, message, field(state, "state"))
  const child = childOf(program, message)
  if (child === undefined) return message
  const slot = field(field(state, "children"), field(message, "_tag") as string)
  const entry = (Opt.isOption(slot) ? slot : HashMap.get(slot as never, field(message, "id"))) as Opt.Option<
    Instance<unknown>
  >
  if (Opt.isNone(entry)) return message
  const { instance, state: inner } = entry.value
  return {
    ...(message as object),
    ...(field(message, "instance") === undefined ? {} : { instance }),
    message: renumbered(child, field(message, "message"), inner)
  }
}

/** What answers a message: `external` what the parent tells, and `update` the rest. */
export const answering = (
  program: Pieces,
  { _tag }: AnyStep["origin"]
): Update<unknown, unknown, unknown, unknown> => _tag === "Parent" ? externalOf(program as never) : program.update
