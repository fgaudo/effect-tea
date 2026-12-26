import * as Equal from "effect/Equal"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Opt from "effect/Option"
import type { AnyProgram, InputOf } from "../program.ts"
import { placeNear, renumbered, unnumbered } from "./origin.ts"
import { byTags, type Finds, play, type Played } from "./replay.ts"
import type { AnySession, AnyStep, Session } from "./session.ts"

/** A step of a part, as a session has it, with the command, or the key, that sent its message. */
type Traced = AnyStep & Readonly<{ sender: unknown }>

// The steps that did something, as a session of them alone says them. The others, which could all go, are left out at
// once, and not tried one by one.
const partOf = ({ outcomes, sent }: Played): ReadonlyArray<Traced> => {
  const part: Array<Traced> = []
  // The number that each step has in the part: what decided a command did something.
  const numbers = new Map([[0, 0]])
  for (const [index, outcome] of outcomes.entries()) {
    const given = sent[index]
    if (given === undefined || (outcome !== "Applied" && outcome !== "Died")) continue
    const { origin } = given
    part.push({
      ...given,
      origin: origin._tag === "Command" ? { ...origin, step: numbers.get(origin.step) as number } : origin,
      outcome
    })
    numbers.set(index + 1, part.length)
  }
  return part
}

// A part is another history: its answers and its messages look for a command, or a key, of the same value, of whatever
// instance of the child, and are given the number of the instance that they find. It serves one play of the part.
// `takesOther` is asked of each answer whose own command is not there, where an equal one is.
const findsIn = (
  program: AnyProgram,
  part: ReadonlyArray<Traced>,
  stepOf: (step: number) => number,
  takesOther: () => boolean
): Finds => {
  // The places of the commands with no answer yet, by value: a search among all the commands would cost each answer as
  // much as the part is long.
  const waiting = MutableHashMap.empty<unknown, Array<Readonly<{ step: number; at: number }>>>()
  let indexed = 0
  return {
    command: (index, { origin }, decided) => {
      for (; indexed < decided.length; indexed++) {
        for (const [at, command] of (decided[indexed]?.commands ?? []).entries()) {
          const value = unnumbered(program, "command", command)
          const known = MutableHashMap.get(waiting, value)
          if (Opt.isSome(known)) known.value.push({ step: indexed, at })
          else MutableHashMap.set(waiting, value, [{ step: indexed, at }])
        }
      }
      const places = Opt.getOrElse(
        MutableHashMap.get(waiting, unnumbered(program, "command", part[index]?.sender)),
        () => []
      )
      // Its own where the part has it, else the last one, which -1 takes: of a child that started again, the others are
      // of instances that have gone.
      const step = stepOf(origin.step)
      const own = places.findIndex((place) => place.step === step && place.at === origin.at)
      if (own < 0 && places.length > 0 && !takesOther()) return undefined
      return places.splice(own, 1)[0]
    },
    key: (index, { origin }, keys) => {
      const wanted = unnumbered(program, "key", part[index]?.sender)
      return placeNear(keys, origin.at, (place) => Equal.equals(unnumbered(program, "key", keys[place]), wanted))
    },
    dispatch: (message, state) => renumbered(program, message, state)
  }
}

const sameDefect = (one: unknown, other: unknown) =>
  one instanceof Error && other instanceof Error
    ? one.name === other.name && one.message === other.message
    : Equal.equals(one, other)

/**
 * Finds a shorter part of a session that dies of the same defect: a few steps to read, and to make a test of.
 *
 * It leaves steps out, and plays the rest on the program as `replay` does, with no effect. Each step of the part that it
 * gives plays as it is written: `replay` of it is `alike`. None can be left out alone: the rest would not die of that
 * defect, or would have an answer to a command, or a message of a key, that holds other data than it did in the run.
 *
 * - Give it the program that died, not the mended one. It gives `None` where a replay of the session dies of nothing,
 *   as after a defect of a command, of a subscription, of an option or of a renderer.
 * - Two defects are the same where they have the same `name` and the same `message`.
 * - It is quick where few steps are needed, however long the session is. Its time grows with the square of the steps that
 *   are, in most programs: some seconds for a part of two thousand whose steps are quick.
 * - The part begins where the session does, with its `flags` or its `state`. The instances of the children, and the
 *   steps that the origins name, have the numbers of the part.
 * - The mended program may die of the part too, where the session begins at a state and the cause came before it.
 *
 * It does not compile for a program that names an `input`: give it what `standalone` makes of that one.
 *
 * @param program - The program that was recorded.
 * @param session - What `record` gave, or a codec of `sessionCodec` read.
 * @returns The part, which is a session too, or `None`.
 *
 * @example
 * ```ts
 * const steps = Opt.map(shrink(app, session), ({ steps }) => steps.map(({ message }) => message))
 * ```
 *
 * @see The guide, "Recording a run".
 */
export const shrink = <P extends AnyProgram & ([InputOf<P>] extends [never] ? unknown : never)>(
  program: P,
  session: Session<NoInfer<P>>
): Opt.Option<Session<P>> => {
  const beginning = session as AnySession
  const whole = play(program, beginning, byTags(program))
  if (Opt.isNone(whole.died)) return Opt.none()
  const { value: defect } = whole.died
  let best = partOf(whole)
  // Leaves out the `size` steps from `at` where the rest dies of the same defect, with what does nothing without them.
  const leavesOut = (at: number, size: number): boolean => {
    const part = [...best.slice(0, at), ...best.slice(at + size)]
    const stepOf = (step: number) => step <= at ? step : step > at + size ? step - size : -1
    // The equal command that an answer takes may be the one of a later answer, which is then lost in its place. So where
    // the rest does not die so, it is played once more with those answers left with nobody who sends them.
    for (const takes of [true, false]) {
      let asked = false
      const takesOther = () => {
        asked = true
        return takes
      }
      const played = play(program, { ...beginning, steps: part }, findsIn(program, part, stepOf, takesOther))
      if (Opt.isSome(played.died) && sameDefect(played.died.value, defect)) {
        best = partOf(played)
        return true
      }
      if (!asked) return false
    }
    return false
  }
  // By halves, then one step at a time, until a pass leaves out none. Each pass goes from the last step to the first: a
  // step often needs those before it, so one that goes lets an earlier one go in the same pass, and not in one more. What
  // comes before `at` plays the same whatever goes after it, so its steps keep their places.
  for (let size = Math.ceil(best.length / 2);;) {
    const { length } = best
    for (let end = best.length; end > 0; end -= size) leavesOut(Math.max(0, end - size), Math.min(size, end))
    if (size > 1) size = Math.ceil(size / 2)
    else if (best.length === length) break
  }
  return Opt.some(
    { ...beginning, steps: best.map(({ message, origin, outcome }) => ({ message, origin, outcome })) } as Session<P>
  )
}
