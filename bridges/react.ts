// The bridge to React, the entry `@fgaudo/effect-tea/react`. React hosts the program (`docs/records/hosted-react.md`),
// and reads the model of the current state with `useSyncExternalStore(app.subscribe, app.model)`: a view draws native
// controlled elements as React's own documentation draws them, `value` and `onChange`, and a handler calls `dispatch`
// itself. The state has changed when the handler
// returns, as a controlled element asks. No store of frames, no `flushSync`, no animation frame, and no rule of the
// library's for a controlled element. Two components: `Host`, which starts the program as it first renders and runs it
// while it is mounted, and `Draw`, which draws a program the application starts itself, from its `App`.
// Checked with react 19.3.0, the start of its peer range, and react-dom of the same version in its tests; the daily job
// runs them with the newest React 19. It imports `react` alone, and no renderer of React. On React Native it is checked
// by `bun run test:react-native` (`docs/records/react-native.md`).
/**
 * The bridge to React: draws a program with React 19.3.0 or a newer 19.x, which you install beside the package. It
 * imports `react` alone, and no renderer of React: it draws with React DOM, and with React Native.
 *
 * @module @fgaudo/effect-tea/react
 *
 * @see The guide, "Writing a bridge".
 */
import {
  type App,
  type Dispatch,
  type FlagsOption,
  type Program,
  type RunOptions,
  start,
  type Started
} from "@fgaudo/effect-tea"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import type * as Scope from "effect/Scope"
import {
  createElement,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore
} from "react"

/**
 * A view of a program, drawn by this renderer: a function of its model, which sends its messages through `dispatch`.
 * React calls it as it renders, so the components it draws may have hooks of their own.
 *
 * @see The guide, "View".
 */
export type View<Model, Message> = (model: Model, dispatch: Dispatch<Message>) => ReactNode

/**
 * Draws the model of the current state of `app` with `view`: for a program the application starts itself. It renders
 * again at once when it is told of a new state, in a transition too, and draws the model of the state current when it
 * renders, so that the new states of one task are drawn once. A part that the application suspends, or draws from
 * `useDeferredValue`, is shown later, with the model of the state current then. It draws on a server too, and
 * `hydrateRoot` keeps the elements the server drew while the program has the state the server drew.
 *
 * React may make the model of each new state as it is told of it, in the call that sent the message: a slow
 * `makeModel` then holds up that call. When React makes it is unspecified.
 *
 * A `makeModel` that throws is thrown as `Draw` renders, for the nearest error boundary, and the run dies of it too.
 * A view that throws is an error of the application, for its error boundaries.
 *
 * @example
 * ```tsx
 * const { app, run } = start(counter)
 * createRoot(root).render(<Draw app={app} view={view} />)
 * Effect.runPromise(run)
 * ```
 *
 * @see The guide, "Writing a bridge".
 * @see The guide, "Guarantees".
 */
export const Draw = <Model, Message>({
  app,
  view
}: {
  /** The handle of a program that was started. */
  readonly app: App<Model, Message>
  /** Draws its model. */
  readonly view: View<Model, Message>
}): ReactNode => view(useSyncExternalStore(app.subscribe, app.model, app.model), app.dispatch)

/**
 * How the application runs the program: `Effect.runFork` by default. Where the program needs services, a `Fork` gives
 * them, as `(run) => Effect.runFork(Effect.provideService(run, Storage, storage))` does, or is the `runFork` of a
 * `ManagedRuntime` that gives them.
 *
 * @see The guide, "Writing a bridge".
 */
export type Fork<R> = (effect: Effect.Effect<void, never, R>) => Fiber.Fiber<void, unknown>

/**
 * What `Host` takes: `start`'s program and options, how to fork the run, and its view.
 *
 * @see The guide, "Running".
 */
export type HostProps<State, Model, Message, Command, CommandServices, SubscriptionServices, Flags, Key = never> =
  & {
    /** The program to start and run. */
    readonly program: Program<{
      state: State
      model: Model
      message: Message
      command: Command
      commandServices: CommandServices
      subscriptionServices: SubscriptionServices
      flags: Flags
      key: Key
    }>
    /** Draws its model. */
    readonly view: View<Model, Message>
  }
  & ([Flags] extends [never] ? { readonly options?: RunOptions<NoInfer<State>, NoInfer<Message>, NoInfer<Command>> }
    : {
      readonly options:
        & RunOptions<NoInfer<State>, NoInfer<Message>, NoInfer<Command>>
        & FlagsOption<NoInfer<Flags>>
    })
  // Asked for whenever the run needs services, which only the application can give.
  & ([Exclude<CommandServices | SubscriptionServices, Scope.Scope>] extends [never] ? { readonly fork?: Fork<never> }
    : { readonly fork: Fork<Exclude<CommandServices | SubscriptionServices, Scope.Scope>> })

// What a run died of, and whether it was told, thrown to a boundary or reported: a death is told once.
type Died = { readonly error: unknown; told: boolean }

// The globals the bridge reads, each by name: it is typechecked without the browser's (`bridges/tsconfig.react.json`),
// so that a new one does not compile until it is weighed. Each but `queueMicrotask` may be missing where it runs.
declare const queueMicrotask: (callback: () => void) => void
declare const reportError: ((error: unknown) => void) | undefined
declare const window:
  | {
    readonly ErrorEvent?: new(type: string, init: ErrorEventInit) => unknown
    readonly dispatchEvent?: (event: unknown) => boolean
  }
  | undefined
declare const process: { readonly emit?: (event: string, error: unknown) => unknown } | undefined
declare const console: { readonly error: (error: unknown) => void }

type ErrorEventInit = {
  readonly bubbles: boolean
  readonly cancelable: boolean
  readonly message: string
  readonly error: unknown
}

// Reports what no render can throw any more. `reportError` is the browser's, and React Native and Node have none:
// there the bridge falls back as React does for an error it reports itself (`reportGlobalError` in React's sources),
// read as it is called, so that a test can take the global away.
const report = (error: unknown): void => {
  if (typeof reportError === "function") return reportError(error)
  // Node has an `ErrorEvent` and no `dispatchEvent`, and React Native's jest preset makes its global the `window`.
  if (
    typeof window === "object" && typeof window.ErrorEvent === "function" && typeof window.dispatchEvent === "function"
  ) {
    const message = typeof error === "object" && error !== null && "message" in error &&
        typeof error.message === "string"
      ? error.message
      : String(error)
    const event = new window.ErrorEvent("error", { bubbles: true, cancelable: true, message, error })
    if (!window.dispatchEvent(event)) return
  } else if (typeof process === "object" && typeof process.emit === "function") {
    process.emit("uncaughtException", error)
    return
  }
  console.error(error)
}

/**
 * Starts a program as it first renders, runs it while it is mounted, and draws the model of its current state with
 * `view`.
 *
 * - The program starts as `Host` first renders, with the `program`, the `options` and the `fork` of that render, and
 *   reads no later ones, also when it starts the program again. Its run starts after `Host`'s effect, and the
 *   fiber `fork` returns is interrupted as the effect ends: keep it to wait for the run to end. Give it a new `key`
 *   to start the program anew.
 * - The run lives as long as `Host`'s effect: React's `<Activity>` ends it, and the program starts again from `init`.
 *   The first run may have started the commands of `init` before it is interrupted. Under StrictMode, whether the
 *   commands of `init` start once or twice is unspecified. For a state that outlives a component, start the program
 *   yourself, and draw it with `Draw`.
 * - Fast Refresh is the same: an edit that remounts `Host`, as one that changes the hooks of a component above it, ends
 *   the run, and the edited program starts from `init`. An edit that keeps `Host` mounted keeps the run, and its
 *   program.
 * - A view that throws is an error of the application, for its error boundaries: one above `Host` unmounts it, and
 *   the run is interrupted.
 * - It draws with `Draw`, as `Draw` draws a program the application starts.
 * - On a server, it draws the first model, and nothing of `init` starts. `hydrateRoot` keeps the elements the server
 *   drew, where `init` and the flags give the same first model, and the run is forked once React has hydrated them.
 * - A run that fails, or dies, throws what it ended with (`Cause.squash`: a `ProgramDefect` for a defect) as `Host`
 *   renders, for the nearest error boundary. While `<Suspense>` hides `Host`, it waits until React shows `Host` again.
 *   One that `Host` has not thrown when its effect ends, as it unmounts or `<Activity>` hides it, or that ends so
 *   after, is given to `reportError`, and is not thrown again. Where the platform has no `reportError`, as React
 *   Native, it is reported as React reports an error itself. Whatever `fork` handles around the run is not thrown or
 *   reported again.
 * - A `makeModel` that throws is such a defect, thrown once: until the run has ended, `Host` draws the last model that
 *   did not throw, which it may not have drawn yet. A first model that throws reaches the boundary as `Host` first
 *   renders, and the run never starts.
 *
 * @example
 * ```tsx
 * createRoot(root).render(<Host program={counter} view={view} />)
 * ```
 *
 * @see The guide, "View".
 * @see The guide, "Writing a bridge".
 */
export const Host = <
  State,
  Model,
  Message,
  Command = never,
  CommandServices = never,
  SubscriptionServices = never,
  Flags = never,
  Key = never
>(
  props: HostProps<State, Model, Message, Command, CommandServices, SubscriptionServices, Flags, Key>
): ReactNode => {
  const first = useRef(props)
  // The program is started as `Host` first renders, by plain code that runs no effect: its first model is drawn in the
  // render that mounts it, and on a server. A render that React throws away leaves a program that nothing runs.
  const [{ started, drawn }, setStarted] = useState(() => hosted(begin<Model, Message>(first.current)))
  const [died, setDied] = useState<Died | undefined>(undefined)
  // The death to throw, while React shows a `Host` that has it.
  const [due, setDue] = useState<Died | undefined>(undefined)
  // Whether the program in `started` has been given to `fork`: a program started is run once.
  const ran = useRef(false)
  useEffect(() => {
    const { fork } = first.current
    const forkRun: Fork<never> = fork ?? ((effect) => Effect.runFork(effect))
    let mounted = true
    let fiber: Fiber.Fiber<void, unknown> | undefined
    // What the run died of while `Host` was mounted, set for a render to throw.
    let set: Died | undefined
    // The run starts in a microtask after the effect, which the cleanup cancels. StrictMode runs the effect, its
    // cleanup and the effect again in one task, so the first of the two starts nothing, and one program runs, once.
    queueMicrotask(() => {
      if (!mounted) return
      // An effect that runs again later, as when `<Activity>` shows `Host` again, finds a program whose run has ended:
      // it starts the program anew, from `init`.
      let running = started
      if (ran.current) {
        running = begin<Model, Message>(first.current)
        setStarted(hosted(running))
      }
      ran.current = true
      const forked = forkRun(running.run)
      fiber = forked
      // The fiber `fork` returns, so that what the application handles around the run is not thrown or reported again.
      Effect.runFork(Effect.flatMap(Fiber.await(forked), (exit) =>
        Effect.sync(() => {
          if (!Exit.isFailure(exit) || Cause.hasInterruptsOnly(exit.cause)) return
          const error = Cause.squash(exit.cause)
          if (mounted) {
            set = { error, told: false }
            setDied(set)
          } else report(error)
        })))
    })
    // A parent that removes `Host` before React has committed the death leaves no render to throw it. One that
    // hides it with `<Activity>` keeps its state: a death reported here is not thrown as it shows `Host` again, which
    // starts anew.
    return () => {
      mounted = false
      if (set !== undefined && !set.told) {
        set.told = true
        report(set.error)
      }
      if (fiber !== undefined) Effect.runFork(Fiber.interrupt(fiber))
    }
  }, [])
  // A layout effect runs in a commit alone, and React renders the state it sets before the browser paints: that
  // render throws the death. The render that `setDied` asks for does not: React may hold its commit back, or drop it,
  // as where `<Suspense>` hides `Host`, and no boundary would get what it threw. Nor does the effect: what it throws
  // waits on the boundary, and is lost with a boundary that another effect of the commit removes. The cleanup, which
  // React runs as it hides `Host`, takes the death back, and the effect asks again as React shows `Host`. A death
  // thrown is not taken back: where React hides the boundary's error page, a `Host` that no longer threw would be
  // shown, and throw again. An open problem: that render reaches no boundary while a transition waits (`ROADMAP.md`).
  useLayoutEffect(() => {
    if (died === undefined || died.told) return
    setDue(died)
    return () => {
      if (!died.told) setDue(undefined)
    }
  }, [died])
  if (due !== undefined) {
    due.told = true
    throw due.error
  }
  return createElement(Draw<Model, Message>, { app: drawn, view: props.view })
}

// The program `Host` runs, and the handle `Draw` reads of it. The run reports each defect once, as it ends, and `Host`
// throws it then: so a model read for `Draw` that throws, past the first, gives the last one read, which React may have
// read in a notice without drawing it, the defect being recorded where it was read, and the run dying of it. The first
// is read here, before the run is forked: a command may answer before React has drawn a program started anew, and the
// model of its answer may throw. A first model that throws has none before it: it throws, for the boundary, and `Host`,
// which never mounted, never runs the program. The last model read stays the same: a program that died applies no
// message.
const hosted = <Model, Message>(started: Started<Model, Message>) => {
  const { app } = started
  let last = app.model()
  const model = () => {
    try {
      last = app.model()
    } catch {
      // Recorded where it was read: the run dies of it.
    }
    return last
  }
  const drawn: App<Model, Message> = { ...app, model }
  return { started, drawn }
}

// `start`'s options are checked by `HostProps`, which the rest of `start`'s signature cannot see here.
const begin = <Model, Message>(
  { options, program }: { readonly program: unknown; readonly options?: unknown }
): Started<Model, Message> =>
  (start as unknown as (program: unknown, options: unknown) => Started<Model, Message>)(program, options ?? {})
