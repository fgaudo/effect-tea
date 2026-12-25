// An origin names a command, or a key, by a place in a list and by tags, never by its data: a mended program, whose
// lists may differ, is then searched for the same tags. What a parent wraps for a child is told by the names of the
// children that the parent declares, and never by a field `instance`, which a command of its own may have.
import * as Equal from "effect/Equal"
import * as Predicate from "effect/Predicate"
import { type ChildPrograms, childrenKey } from "../compose.ts"
import { type AnyProgram, externalOf } from "../program.ts"
import type { Update } from "../update.ts"
import type { AnyStep } from "./session.ts"

/** What a list holds: the commands of a step, or the keys of a state. It is the field that a parent wraps each in. */
export type Kind = "command" | "key"

const field = (value: unknown, name: string): unknown => Predicate.hasProperty(value, name) ? value[name] : undefined

/** The program of the child that a parent wrapped `value` for, or nothing where it is the program's own. */
const childOf = (program: AnyProgram, value: unknown): AnyProgram | undefined => {
  const children = (program as Readonly<{ [childrenKey]?: ChildPrograms }>)[childrenKey]
  const tag = field(value, "_tag")
  return children !== undefined && typeof tag === "string" && Object.hasOwn(children, tag) ? children[tag] : undefined
}

/** The tags of a command or of a key, as `Page › Load`: a string is its own, and a value with no tag is its type. */
export const tagsOf = (program: AnyProgram, kind: Kind, value: unknown): string => {
  if (typeof value === "string") return value
  const tag = field(value, "_tag")
  if (typeof tag !== "string") return typeof value
  const child = childOf(program, value)
  return child === undefined ? tag : `${tag} › ${tagsOf(child, kind, field(value, kind))}`
}

// Whether a command, or a key, is of the child that a message names, by its name and its id at each level. Its instance
// is not asked: a mended program may number its children otherwise.
const isOf = (program: AnyProgram, kind: Kind, value: unknown, message: unknown): boolean => {
  const child = childOf(program, value)
  return child === undefined || (
    field(message, "_tag") === field(value, "_tag") &&
    Equal.equals(field(message, "id"), field(value, "id")) &&
    isOf(child, kind, field(value, kind), field(message, "message"))
  )
}

/**
 * The place in `list` of what sent `message`, or -1 where nothing there did: its own place where it fits there, else
 * the first that does, since a mended program may list others before it. `free` says which places may be taken.
 */
export const placeOf = (
  program: AnyProgram,
  kind: Kind,
  list: ReadonlyArray<unknown>,
  { at, tags }: Readonly<{ at: number; tags: string }>,
  message: unknown,
  free: (at: number) => boolean
): number => {
  const fits = (place: number) =>
    free(place) && tagsOf(program, kind, list[place]) === tags && isOf(program, kind, list[place], message)
  return at < list.length && fits(at) ? at : list.findIndex((_, place) => fits(place))
}

/** The message with the instances of what sent it here, in the place of those that the run gave them. */
export const numbered = (program: AnyProgram, kind: Kind, message: unknown, sender: unknown): unknown => {
  const child = childOf(program, sender)
  return child === undefined ? message : {
    ...(message as object),
    instance: field(sender, "instance"),
    message: numbered(child, kind, field(message, "message"), field(sender, kind))
  }
}

/** What answers a message: `external` what the parent tells, and `update` the rest. */
export const answering = (
  program: AnyProgram,
  { _tag }: AnyStep["origin"]
): Update<unknown, unknown, unknown, unknown> => _tag === "Parent" ? externalOf(program as never) : program.update
