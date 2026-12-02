/**
 * A scheduler the tests control: it holds every task Effect gives it, and runs the one a strategy picks, stepped by
 * hand and synchronously, so that a test chooses where a fiber yields and which task runs next. It rests on what
 * `Scheduler` documents alone: Effect asks it whether a fiber yields (`shouldYield`) and gives it the fibers' tasks to
 * run. It reads nothing of a fiber but its id, nothing of a task but that it is ready, and nothing of how Effect's loop
 * asks it, so it holds whatever that loop does. Its rules are checked by `scheduled.test.ts`. It is no part of the
 * library: it is not packed.
 *
 * Effect resumes a fiber where it resumes it, on the stack of whoever wakes it or interrupts it, and starts one where
 * it starts it. A fiber made to yield there gives that stack back, which reaches the orders in which it would have
 * been resumed later.
 */
import * as Effect from "effect/Effect"
import type * as Exit from "effect/Exit"
import type * as Fiber from "effect/Fiber"
import * as Scheduler from "effect/Scheduler"

/**
 * What decides a run under `scheduled`. It is asked which ready task runs next, by its place among them, the oldest
 * first, only when more than one is ready. It is asked whether the fiber that asks `shouldYield` yields, each time
 * Effect asks, even with no task ready: a fiber running on the stack of another gives that one back as it yields. The
 * fiber is named by its id less the run's first, since Effect counts ids for the process.
 */
export type Strategy = Readonly<{
  pick: (ready: number) => number
  preempt: (fiber: number, ready: number) => boolean
}>

/** What a run under `scheduled` decided, in order: its picks, and its answers of preemption. */
export type Schedule = Readonly<{ picks: ReadonlyArray<number>; preemptions: ReadonlyArray<boolean> }>

/**
 * A run under `scheduled`. `exit` is `undefined` for a run that did not end: nothing was left to run, it took
 * `maxSteps`, as one that starves does, or it spun.
 */
export type Run<A, E> = Readonly<{
  exit: Exit.Exit<A, E> | undefined
  schedule: Schedule
  /** How many tasks it ran. */
  steps: number
  /**
   * Whether a task asked `maxOps` times to yield, as a fiber that never waits does. The run stops there, since that
   * fiber would run on in that task forever, and no count of tasks would stop it.
   */
  spun: boolean
  /**
   * How many tasks were ready still as it ended. They are not run: a fiber the root did not wait for, as a daemon,
   * stops where it was, so a check reads what the root waited for alone.
   */
  left: number
}>

/** How many tasks are ready, by the scheduler of each run under `scheduled`. */
const readyCounts = new WeakMap<Scheduler.Scheduler, () => number>()

/** The fibers `unpreempted` has marked, which no run under `scheduled` makes yield again. */
const unpreemptable = new WeakSet<Fiber.Fiber<unknown, unknown>>()

/** A scheduler that holds every task Effect gives it, and runs the one `strategy` picks, stepped by hand. */
const controlled = (strategy: Strategy) => {
  const ready: Array<() => void> = []
  const picks: Array<number> = []
  const preemptions: Array<boolean> = []
  let first: number | undefined
  // How many times the task under way has asked to yield, counted from each task's start.
  let ops = 0
  let spun = false
  // What a strategy or a flush threw. Thrown inside a fiber, Effect takes it for a defect of that fiber, which the
  // effect under test can catch, and asks again: so the run stops, and `scheduled` throws it.
  let failure: Readonly<{ error: unknown }> | undefined
  const stopped = () => spun || failure !== undefined
  const scheduler: Scheduler.Scheduler = {
    executionMode: "async",
    shouldYield(fiber) {
      // Ids are counted for the process: the first fiber that asks names the run's first.
      first ??= fiber.id
      // A run stopped makes each fiber that asks yield, which ends the task under way, and runs no other.
      if (stopped()) return true
      if (++ops > maxOps) {
        spun = true
        return true
      }
      if (unpreemptable.has(fiber)) return false
      try {
        const preempts = strategy.preempt(fiber.id - first, ready.length)
        preemptions.push(preempts)
        return preempts
      } catch (error) {
        failure = { error }
        return true
      }
    },
    makeDispatcher: () => ({
      scheduleTask: (task) => {
        ready.push(task)
      },
      // Effect flushes only a dispatcher of its own `runSync`, and `scheduled` alone steps this one. A flush inside a
      // task would run other tasks within it, which no strategy picked.
      flush: () => {
        const error = new Error(
          "a dispatcher of the controlled scheduler is stepped by its run alone, and never flushed"
        )
        failure ??= { error }
        throw error
      }
    })
  }
  const step = () => {
    if (stopped() || ready.length === 0) return false
    let index = 0
    if (ready.length > 1) {
      index = strategy.pick(ready.length)
      if (!Number.isInteger(index) || index < 0 || index >= ready.length) {
        throw new Error(`a strategy picked task ${index} of ${ready.length}`)
      }
      picks.push(index)
    }
    const [task] = ready.splice(index, 1)
    if (task === undefined) return false
    ops = 0
    task()
    return true
  }
  readyCounts.set(scheduler, () => ready.length)
  return {
    scheduler,
    step,
    schedule: (): Schedule => ({ picks, preemptions }),
    left: () => ready.length,
    spun: () => spun,
    failure: () => failure
  }
}

/**
 * Yields until it resumes with no other task ready: every other fiber of the run then waits on something only the
 * fiber that runs `idle` can give, or that never comes. It dies outside a run of `scheduled`, where nothing tells it.
 */
export const idle: Effect.Effect<void> = Effect.withFiber((fiber) => {
  const count = readyCounts.get(fiber.getRef(Scheduler.Scheduler))
  if (count === undefined) return Effect.die(new Error("idle runs under the scheduler of scheduled alone"))
  const wait: Effect.Effect<void> = Effect.yieldNow.pipe(
    Effect.andThen(Effect.suspend(() => count() === 0 ? Effect.void : wait))
  )
  return wait
})

/**
 * Marks the fiber that runs it, which no run under `scheduled` makes yield from then on: it runs on until it waits,
 * yields of itself, or ends. So what it does in between is one step to every other fiber, as a failure on its way
 * out is, which an interruption that reaches the fiber at a yield would take the place of.
 */
export const unpreempted: Effect.Effect<void> = Effect.withFiberSucceed((fiber) => {
  unpreemptable.add(fiber)
})

/** How many tasks a run may take before it is taken for one that never ends. */
const maxSteps = 1_000_000

/** How many times a task may ask to yield before it is taken for a fiber that never waits. */
const maxOps = 1_000_000

/**
 * Runs `effect` under a scheduler `strategy` decides, stepped by hand and synchronously, until it ends, nothing is
 * ready, it has taken `maxSteps` tasks, or a task spins. So a run needs nothing of the platform's, no timer and no
 * microtask: what does is left waiting, and the run does not end. Throws what the strategy throws, or a flush, even
 * where the effect catches it.
 */
export const scheduled = <A, E>(effect: Effect.Effect<A, E>, strategy: Strategy): Run<A, E> => {
  const run = controlled(strategy)
  const fiber = Effect.runFork(effect, { scheduler: run.scheduler })
  let steps = 0
  while (fiber.pollUnsafe() === undefined && steps < maxSteps && run.step()) steps++
  const failure = run.failure()
  if (failure !== undefined) throw failure.error
  return { exit: fiber.pollUnsafe(), schedule: run.schedule(), steps, spun: run.spun(), left: run.left() }
}

/**
 * The oldest task first and no preemption: a fiber runs on until it waits, as under Effect's own scheduler with an
 * unbounded budget.
 */
export const inOrder: Strategy = { pick: () => 0, preempt: () => false }

/**
 * The run `schedule` recorded, again: the same steps, given the same decisions. Throws if the run asks more or fewer
 * decisions than were recorded, since it did not take the same steps then.
 */
export const replayed = <A, E>(effect: Effect.Effect<A, E>, schedule: Schedule): Run<A, E> => {
  let pick = 0
  let preemption = 0
  const run = scheduled(effect, {
    pick: () => schedule.picks[pick++] ?? 0,
    preempt: () => schedule.preemptions[preemption++] ?? false
  })
  if (pick !== schedule.picks.length || preemption !== schedule.preemptions.length) {
    throw new Error(
      `the run asked ${pick} picks and ${preemption} preemptions, and its schedule has ${schedule.picks.length} and ${schedule.preemptions.length}`
    )
  }
  return run
}

/**
 * The decisions where a run deviates from `inOrder`, by their place in the order the run asks them, each with what
 * it decides there: the task picked, or 1 for a preemption.
 */
type Deviations = ReadonlyMap<number, number>

/** `inOrder`, but at the decisions `deviations` names. `asked` gets, for each decision, how many ways it can go. */
const deviating = (deviations: Deviations, asked: Array<number>): Strategy => ({
  pick: (ready) => {
    asked.push(ready)
    return deviations.get(asked.length - 1) ?? 0
  },
  preempt: () => {
    asked.push(2)
    return deviations.has(asked.length - 1)
  }
})

/**
 * The run in order, but at the decisions `deviations` names, as `everySchedule` names them when a run fails: so that
 * a test replays that run alone.
 */
export const deviated = <A, E>(
  effect: Effect.Effect<A, E>,
  deviations: ReadonlyArray<readonly [decision: number, choice: number]>
): Run<A, E> => scheduled(effect, deviating(new Map(deviations), []))

/** Checks a run's end, a run that did not end failing, and says on failure what replays it. */
const checked = <A, E>(run: Run<A, E>, check: (exit: Exit.Exit<A, E>) => void, replay: string): void => {
  try {
    if (run.spun) throw new Error(`a task of the run asked ${maxOps} times to yield, and never waited`)
    if (run.exit === undefined) throw new Error(`the run did not end after ${run.steps} tasks`)
    check(run.exit)
  } catch (error) {
    throw new Error(`under ${replay}: ${error instanceof Error ? error.message : String(error)}`, { cause: error })
  }
}

/**
 * Runs `effect` under every schedule that deviates from `inOrder` at most `bound` times, and has `check` read each
 * end. This is delay bounding: preemption bounding, as in CHESS, with the picks counted as well, since a pick is a
 * choice at every step here and would leave the schedules unbounded otherwise. A deviation is a pick of any task but
 * the oldest, or a preemption. Within its bound it is exhaustive, and a failure names the deviations that replay it.
 * It throws past `runs` runs, so that a bound too large for a scenario says so instead of running for hours. Returns
 * how many runs it took.
 */
export const everySchedule = <A, E>(
  effect: Effect.Effect<A, E>,
  { bound, runs = 100_000 }: Readonly<{ bound: number; runs?: number }>,
  check: (exit: Exit.Exit<A, E>) => void
): number => {
  let ran = 0
  const visit = (deviations: Deviations, after: number) => {
    if (++ran > runs) throw new Error(`more than ${runs} schedules within ${bound} deviations`)
    const asked: Array<number> = []
    checked(scheduled(effect, deviating(deviations, asked)), check, `deviated(${JSON.stringify([...deviations])})`)
    if (deviations.size === bound) return
    // The decisions before the last deviation went the same way in this run as in the one that found it.
    for (let decision = after + 1; decision < asked.length; decision++) {
      for (let choice = 1; choice < (asked[decision] ?? 0); choice++) {
        visit(new Map([...deviations, [decision, choice]]), decision)
      }
    }
  }
  visit(new Map(), -1)
  return ran
}

/** A generator of numbers in [0, 1) from a seed (mulberry32), so that a seed gives the same choices again. */
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/**
 * Probabilistic concurrency testing (Burckhardt et al., 2010) over `steps` decisions of preemption, from `seed`, with
 * the priorities a scheduler that reads no task can give. A task names no fiber, so the oldest ready runs first, and
 * a fiber runs on above every task. At `depth - 1` of the steps, drawn at random, the fiber asked is lowered beneath
 * every task, and yields; from then on it yields whenever a task is ready.
 *
 * Strict priorities starve a fiber lowered beneath one that spins waiting for it, on `yieldNow`. So after ten times
 * `steps` decisions the strategy runs `inOrder`, which is fair, as Coyote's PCT turns fair after its unfair steps: a
 * run that ends under a fair scheduler ends here too.
 */
export const prioritized = (seed: number, depth: number, steps: number): Strategy => {
  const next = random(seed)
  const lowered = new Set<number>()
  // Distinct steps, or two changes at one step would be one, and the depth one less.
  const changes: Array<number> = []
  while (changes.length < Math.min(depth - 1, steps)) {
    const change = Math.floor(next() * steps)
    if (!changes.includes(change)) changes.push(change)
  }
  let step = 0
  let decisions = 0
  const unfair = () => ++decisions <= 10 * steps
  return {
    pick: () => {
      unfair()
      return 0
    },
    preempt: (fiber, ready) => {
      if (!unfair()) return false
      if (changes.includes(step++)) {
        lowered.add(fiber)
        return true
      }
      return ready > 0 && lowered.has(fiber)
    }
  }
}

/**
 * Runs `effect` under `runs` schedules of `prioritized` at `depth`, from seed `first` (0 unless given) on, and has
 * `check` read each end. The steps are those a run `inOrder` is asked of preemption. A failure names the seed that
 * replays it.
 */
export const prioritizedSchedules = <A, E>(
  effect: Effect.Effect<A, E>,
  { runs, depth, first = 0 }: Readonly<{ runs: number; depth: number; first?: number }>,
  check: (exit: Exit.Exit<A, E>) => void
): void => {
  const steps = Math.max(1, scheduled(effect, inOrder).schedule.preemptions.length)
  for (let seed = first; seed < first + runs; seed++) {
    checked(scheduled(effect, prioritized(seed, depth, steps)), check, `prioritized(${seed}, ${depth}, ${steps})`)
  }
}
