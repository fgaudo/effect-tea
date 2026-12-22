import * as Opt from "effect/Option"

// What `rehearse` and `simulate` keep of their commands, as pure transitions of data (`docs/records/shared-core.md`,
// step 5): those pending. A command is pending from the thunk that applied its message until the thunk of a `run` takes
// it, and nothing else: its `run` runs it to its answer, in a fiber of its own (`stage.ts`). The stage runs each
// transition in one synchronous thunk, so that a check of the ledger and the act it guards are one transition.

type List<A> = Readonly<{ head: A; tail: List<A> }> | undefined

/**
 * The commands `update` started that no `run` has taken, as two lists whose cells the ledgers before share: the oldest
 * first in `front`, the newest first in `back`, turned over into `front` once `front` has none left. A step's commands
 * copy nothing, and a take copies the commands older than the one it takes, and turns `back` over at most once for the
 * takes that follow, since the stage keeps one ledger: arrays would copy them all at each step and at each take, which
 * a test that leaves many commands pending would pay for quadratically.
 */
export type Ledger<Command> = Readonly<{ front: List<Command>; back: List<Command> }>

const reversed = <A>(list: List<A>): List<A> => {
  let turned: List<A> = undefined
  for (let cell = list; cell !== undefined; cell = cell.tail) turned = { head: cell.head, tail: turned }
  return turned
}

const arrayOf = <A>(list: List<A>): Array<A> => {
  const items: Array<A> = []
  for (let cell = list; cell !== undefined; cell = cell.tail) items.push(cell.head)
  return items
}

export const start = <Command>(): Ledger<Command> => ({ front: undefined, back: undefined })

/** The ledger with the commands of a step, after those pending. */
export const owe = <Command>(ledger: Ledger<Command>, commands: ReadonlyArray<Command>): Ledger<Command> =>
  commands.length === 0 ? ledger : {
    front: ledger.front,
    back: commands.reduce<List<Command>>((back, head) => ({ head, tail: back }), ledger.back)
  }

/** The commands pending, oldest first. */
export const pendingOf = <Command>(ledger: Ledger<Command>): ReadonlyArray<Command> => [
  ...arrayOf(ledger.front),
  ...arrayOf(reversed(ledger.back))
]

/**
 * Takes the oldest pending command `select` matches, or finds none: the one place where a command leaves the ledger,
 * so that two calls never take the same command, and a call that finds none finds it in the same transition as the
 * take it does not make.
 */
export const take = <Command>(
  ledger: Ledger<Command>,
  select: (command: Command) => boolean
): Opt.Option<readonly [Command, Ledger<Command>]> => {
  const skipped: Array<Command> = []
  let { front, back } = ledger
  for (;;) {
    if (front === undefined && back !== undefined) {
      front = reversed(back)
      back = undefined
    }
    if (front === undefined) return Opt.none()
    if (select(front.head)) break
    skipped.push(front.head)
    front = front.tail
  }
  const rest = skipped.reduceRight<List<Command>>((tail, head) => ({ head, tail }), front.tail)
  return Opt.some([front.head, { front: rest, back }])
}
