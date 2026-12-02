import * as Opt from "effect/Option"

// What `rehearse` and `simulate` keep of their commands, as pure transitions of data
// (`docs/records/shared-core.md`, step 5). Several fibers of the test's write it, and the engine's thunk and its fiber of
// effects: the shell runs each transition in one synchronous thunk, so that a check of the ledger and the act it guards
// are one transition.

/** Counts the commands taken from `pending`, so that two runs of equal commands stay apart. */
export type Ticket = number

/** A command a step decided, with the handle of the fiber the engine started for it, which waits for a `run`. */
export type Owed<Command, P> = Readonly<{ command: Command; handle: P }>

type List<A> = Readonly<{ head: A; tail: List<A> }> | undefined

/**
 * The commands pending, as two lists whose cells the ledgers before share: the oldest first in `front`, the newest
 * first in `back`, turned over into `front` once `front` has none left. A step's commands copy nothing, and a take
 * copies the commands older than the one it takes, and turns `back` over at most once for the takes that follow, since
 * the stage keeps one ledger: arrays would copy them all at each step and at each take, which a test that leaves many
 * commands pending would pay for quadratically.
 */
export type Pending<Command, P> = Readonly<{ front: List<Owed<Command, P>>; back: List<Owed<Command, P>> }>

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

/**
 * The commands `update` started whose fiber waits for a `run`, oldest first, with the handle of that fiber; those taken
 * that have not answered, by their ticket; and those whose run was interrupted before they answered, with the handle of
 * their fiber, no longer under way, so that their answer is applied by nobody: commands cannot be cancelled, so in the
 * run each of them would still answer.
 */
export type Ledger<Command, P> = Readonly<{
  pending: Pending<Command, P>
  underWay: ReadonlyMap<Ticket, Owed<Command, P>>
  cancelled: ReadonlyArray<Owed<Command, P>>
  taken: Ticket
}>

export const start = <Command, P>(): Ledger<Command, P> => ({
  pending: { front: undefined, back: undefined },
  underWay: new Map(),
  cancelled: [],
  taken: 0
})

/** The ledger with commands whose fiber the engine has started, after those pending. */
export const owe = <Command, P>(
  ledger: Ledger<Command, P>,
  owed: ReadonlyArray<Owed<Command, P>>
): Ledger<Command, P> =>
  owed.length === 0 ? ledger : {
    ...ledger,
    pending: {
      front: ledger.pending.front,
      back: owed.reduce<List<Owed<Command, P>>>((back, head) => ({ head, tail: back }), ledger.pending.back)
    }
  }

/** The commands pending, oldest first, without their handles. */
export const pendingOf = <Command, P>(ledger: Ledger<Command, P>): ReadonlyArray<Command> =>
  [...arrayOf(ledger.pending.front), ...arrayOf(reversed(ledger.pending.back))].map(({ command }) => command)

export type Taken<Command, P> = Readonly<{ ticket: Ticket; command: Command; handle: P }>

/**
 * Takes the oldest pending command `select` matches, under way from now on, with the handle of its fiber, or finds none:
 * the one place where a command leaves `pending`, so that two calls never take the same command, and a call that finds
 * none finds it in the same transition as the take it does not make.
 */
export const take = <Command, P>(
  ledger: Ledger<Command, P>,
  select: (command: Command) => boolean
): Opt.Option<readonly [Taken<Command, P>, Ledger<Command, P>]> => {
  const skipped: Array<Owed<Command, P>> = []
  let { front, back } = ledger.pending
  for (;;) {
    if (front === undefined && back !== undefined) {
      front = reversed(back)
      back = undefined
    }
    if (front === undefined) return Opt.none()
    if (select(front.head.command)) break
    skipped.push(front.head)
    front = front.tail
  }
  const owed = front.head
  const rest = skipped.reduceRight<List<Owed<Command, P>>>((tail, head) => ({ head, tail }), front.tail)
  const ticket = ledger.taken + 1
  return Opt.some([{ ticket, command: owed.command, handle: owed.handle }, {
    ...ledger,
    pending: { front: rest, back },
    underWay: new Map([...ledger.underWay, [ticket, owed]]),
    taken: ticket
  }])
}

/**
 * The ledger with the command taken under `ticket`, while it is under way, among those whose run was interrupted before
 * they answered, and no longer under way: an answer that comes after is applied by nobody (`settle`).
 */
export const cancel = <Command, P>(
  ledger: Ledger<Command, P>,
  ticket: Ticket
): Ledger<Command, P> => {
  const owed = ledger.underWay.get(ticket)
  if (owed === undefined) return ledger
  const underWay = new Map(ledger.underWay)
  underWay.delete(ticket)
  return { ...ledger, underWay, cancelled: [...ledger.cancelled, owed] }
}

/**
 * The ledger with the command taken under `ticket` no longer under way, or nothing where it was not: it had answered,
 * or its run was interrupted before it answered. An answer is applied only with the ledger this gives, so that the
 * answer and the cancel of one command exclude each other.
 */
export const settle = <Command, P>(
  ledger: Ledger<Command, P>,
  ticket: Ticket
): Opt.Option<Ledger<Command, P>> => {
  if (!ledger.underWay.has(ticket)) return Opt.none()
  const underWay = new Map(ledger.underWay)
  underWay.delete(ticket)
  return Opt.some({ ...ledger, underWay })
}
