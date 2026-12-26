// The bridge to React, the entry `@fgaudo/effect-tea/react`. React hosts the program (`docs/records/hosted-react.md`),
// and reads the model of the current state with `useSyncExternalStore(app.subscribe, app.model)`: a view draws native
// controlled elements as React's own documentation draws them, `value` and `onChange`, and a handler calls `dispatch`
// itself. The state has changed when the handler returns, as a controlled element asks. No store of frames, no
// `flushSync`, no animation frame, and no rule of the library's for a controlled element. Two components: `Host`, which
// starts the program as it first renders and runs it while it is mounted, and `Draw`, which draws a program the
// application starts itself, from its `App`.
// Checked with react 19.3.0, the start of its peer range, and react-dom of the same version in its tests; the daily job
// runs them with the newest React 19. It imports `react` alone, and no renderer of React. On React Native it is checked
// by `bun run test:react-native` (`docs/records/react-native.md`).
/**
 * The bridge to React: draws a program with React 19.3.0 or a newer 19.x, which you install beside the package. It
 * imports `react` alone, and no renderer of React: it draws with React DOM, and with React Native.
 *
 * @module @fgaudo/effect-tea/react
 *
 * @see The guide, "Bridges".
 */
import {
  andThen,
  type App,
  type Dispatch,
  type EventsOption,
  type FlagsOption,
  type Program,
  ProgramDefect,
  type RunOptions,
  start,
  type Started,
  type Step
} from "@fgaudo/effect-tea"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import type * as Scope from "effect/Scope"
import {
  createElement,
  type ReactNode,
  type RefObject,
  useEffect,
  useInsertionEffect,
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
 * A view that throws is an error of the application, for its error boundaries. The run goes on: a boundary that gives
 * what it caught to `app.die` ends it.
 *
 * @example
 * ```tsx
 * const { app, run } = start(counter)
 * createRoot(root).render(<Draw app={app} view={view} />)
 * Effect.runPromise(run)
 * ```
 *
 * @see The guide, "Bridges".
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
}): ReactNode =>
  createElement(Subscribed, {
    app,
    children: view(useSyncExternalStore(app.subscribe, app.model, app.model), app.dispatch)
  })

// `useSyncExternalStore` subscribes in an effect that React runs once the browser has painted, and reads the store again
// there: until then nothing tells React of a message, and a controlled element takes back the key that sent it. An update
// in a layout effect has React run every effect left before the browser paints (react.dev, "useLayoutEffect", "Caveats").
// `Host` rests on it too: as `<Activity>` shows it again at once, its effect runs in the task of its layout effects, so
// that a run that they told something goes on.
// A component of its own, so that the update does not call the view again, and around the view, not beside it: in a
// fragment of the bridge's, React would make anew what a view draws first alone and then in a fragment of its own.
const Subscribed = ({ app, children }: { readonly app: object; readonly children: ReactNode }): ReactNode => {
  const [, update] = useState({})
  useLayoutEffect(() => update({}), [app])
  return children
}

/**
 * How the application runs the program: `Effect.runFork` by default. Where the program needs services, a `Fork` gives
 * them, as `(run) => Effect.runFork(Effect.provideService(run, Storage, storage))` does, or is the `runFork` of a
 * `ManagedRuntime` that gives them.
 *
 * @see The guide, "Bridges".
 */
export type Fork<R> = (effect: Effect.Effect<void, never, R>) => Fiber.Fiber<void, unknown>

/**
 * What `Host` takes: `start`'s program and options, how to fork the run, and its view; and, for the component that
 * draws `Host`, which is the parent of the program, `tell` where the program has external messages, and `onEvent` where
 * it has events.
 *
 * @see The guide, "Running".
 * @see The guide, "Bridges".
 */
export type HostProps<
  State,
  Model,
  Message,
  Command,
  CommandServices,
  SubscriptionServices,
  Flags,
  Key = never,
  External = never,
  Event = never
> =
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
      external: External
      event: Event
    }>
    /** Draws its model. */
    readonly view: View<Model, Message>
  }
  & ([Flags] extends [never]
    ? { readonly options?: RunOptions<NoInfer<State>, NoInfer<Message | External>, NoInfer<Command>> }
    : {
      readonly options:
        & RunOptions<NoInfer<State>, NoInfer<Message | External>, NoInfer<Command>>
        & FlagsOption<NoInfer<Flags>>
    })
  & ([External] extends [never] ? object : {
    /**
     * What the program is told, an external message made of the props and of the state of the component: as the program
     * starts, in its first step, and again where a render that React keeps gives another value, by `Equal`.
     */
    readonly tell?: NoInfer<External>
  })
  & EventsOption<NoInfer<Event>>
  // Asked for whenever the run needs services, which only the application can give.
  & ([Exclude<CommandServices | SubscriptionServices, Scope.Scope>] extends [never] ? { readonly fork?: Fork<never> }
    : { readonly fork: Fork<Exclude<CommandServices | SubscriptionServices, Scope.Scope>> })

// What a run died of, which `Host`'s state holds for its renders to throw.
type Death = Readonly<{ error: unknown }>

// A run that `Host` started: what it died of, if it has, and what ends it.
type Run = { death: Death | undefined; end: (() => void) | undefined }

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

// Reports what a run died of. `reportError` is the browser's, and React Native and Node have none: there the bridge
// falls back as React does for an error it reports itself (`reportGlobalError` in React's sources), read as it is
// called, so that a test can take the global away.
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
 * - The program starts as `Host` first renders, with the `program`, the `options` and the `fork` of that render. Later
 *   ones start nothing: give `Host` a new `key` to start the program anew, as from other flags. Its run starts after
 *   `Host`'s effect, and the fiber `fork` returns is interrupted after the effect ends, each in a microtask: keep it to
 *   wait for the run to end.
 * - `tell` is a value that holds, as a role or a price, made in each render. The first is part of the program's first
 *   step, so it is drawn first, on a server too, and `onApplied` does not hear it. A later one that is another by
 *   `Equal` is told once React has drawn the render that gives it, before the browser paints, and before the user's
 *   next act. None is told where `tell` is left out.
 * - `onEvent` is that of the last render that React kept, and hears each event as the `onEvent` of `start` does. An event
 *   of the program's first step is heard once React keeps the render that starts it, or at once where `<Activity>`
 *   starts it again, and what `onEvent` throws then is a defect in `'render'`.
 * - The run lives as long as `Host`'s effect: React's `<Activity>` ends it, and the program starts again from `init`,
 *   with the props of the last render. A start that throws then is reported, and thrown to the nearest error boundary.
 *   Where `<Activity>` hides `Host` and shows it again at once, before any microtask, the run goes on instead. The
 *   first run may have started the commands of `init` before it is interrupted. Under StrictMode, whether the commands
 *   of `init` start once or twice is unspecified. For a state that outlives a component, start the program yourself,
 *   and draw it with `Draw`.
 * - Fast Refresh is the same: an edit that remounts `Host`, as one that changes the hooks of a component above it, ends
 *   the run, and the edited program starts from `init`. An edit that keeps `Host` mounted keeps the run, and its
 *   program.
 * - A view that throws is an error of the application, for its error boundaries: one above `Host` unmounts it, and
 *   the run is interrupted.
 * - It draws with `Draw`, as `Draw` draws a program the application starts.
 * - On a server, it draws the first model, and nothing of `init` starts. `hydrateRoot` keeps the elements the server
 *   drew, where `init`, the flags and `tell` give the same first model, and the run is forked once React has hydrated them.
 * - A run that fails, or dies, gives what it ended with (`Cause.squash`: a `ProgramDefect` for a defect) to
 *   `reportError` as it ends, once. Where the platform has no `reportError`, as React Native, it is reported as React
 *   reports an error itself. `Host` throws it too as it renders, for the nearest error boundary to draw its page in
 *   the place of the program's, until its effect ends, as it unmounts or `<Activity>` hides it. When React renders
 *   `Host`, and whether it keeps that render, is React's, and with no error boundary React reports what `Host` threw
 *   as well. A run that ends as the effect does, or after, is reported and not thrown. Whatever `fork` handles around
 *   the run is not reported or thrown again.
 * - A `makeModel` that throws is such a defect: until the run has ended, `Host` draws the last model that did not
 *   throw, which it may not have drawn yet. A first model that throws reaches the boundary as `Host` first renders,
 *   and the run never starts.
 *
 * @example
 * ```tsx
 * createRoot(root).render(<Host program={counter} view={view} />)
 * ```
 *
 * @see The guide, "View".
 * @see The guide, "Bridges".
 */
export const Host = <
  State,
  Model,
  Message,
  Command = never,
  CommandServices = never,
  SubscriptionServices = never,
  Flags = never,
  Key = never,
  External = never,
  Event = never
>(
  props: HostProps<State, Model, Message, Command, CommandServices, SubscriptionServices, Flags, Key, External, Event>
): ReactNode => {
  const given = props as unknown as Given
  // The props of the last render that React kept: what a start reads, and whose `onEvent` hears.
  const kept = useRef(given)
  // The program is started as `Host` first renders, by plain code that runs no effect: its first model is drawn in the
  // render that mounts it, and on a server. A render that React throws away leaves a program that nothing runs.
  const [shown, setShown] = useState(() => hosted<Model, Message>(given, kept))
  const [died, setDied] = useState<Death | undefined>(undefined)
  // React runs both for a render that it keeps alone. The first comes before every layout effect: so a component of the
  // view that sends a message in one of its own is heard by this render's `onEvent`.
  useInsertionEffect(() => {
    kept.current = given
  })
  // Before the browser paints what React has drawn, and before the user's next act, and again as React shows what
  // `<Suspense>` or `<Activity>` hid.
  useLayoutEffect(shown.give)
  const lasting = useRef<Lasting<Model, Message>>({ lasts: false, run: undefined, next: shown })
  useEffect(() => running(lasting.current, kept, setShown, setDied), [])
  // Thrown in each render, for a boundary to put its page in the place of the program's, while the effect lasts: its
  // cleanup takes the death out of the state, which `<Activity>` keeps of a `Host` that it hides, and its setup gives
  // back that of a run that goes on.
  if (died !== undefined) throw died.error
  return createElement(Draw<Model, Message>, { app: shown.drawn, view: props.view })
}

// Whether `Host`'s effect lasts, the run there is, and the program that no run has run yet: a program started is run
// once.
type Lasting<Model, Message> = {
  lasts: boolean
  run: Run | undefined
  next: Hosted<Model, Message> | undefined
}

// `Host`'s effect, which gives its cleanup. Apart from `Host`: React keeps the cleanup for as long as `Host` is mounted,
// and one written there would keep the props of its first render, and the program that they started.
const running = <Model, Message>(
  lasting: Lasting<Model, Message>,
  kept: RefObject<Given>,
  setShown: (shown: Hosted<Model, Message>) => void,
  setDied: (died: Death | undefined) => void
): () => void => {
  const startRun = () => {
    const run: Run = { death: undefined, end: undefined }
    lasting.run = run
    const dies = (error: unknown) => {
      // A run that `<Activity>` ended may end after the death of the one that it then started.
      if (lasting.run === run) {
        run.death = { error }
        if (lasting.lasts) setDied(run.death)
      }
      report(error)
    }
    // An effect that runs again later, as when `<Activity>` shows `Host` again, finds a program whose run has ended: it
    // starts the program anew, from `init`.
    let program = lasting.next
    lasting.next = undefined
    if (program === undefined) {
      try {
        program = hosted<Model, Message>(kept.current, kept)
      } catch (error) {
        // A first model that throws, of props that no render has started a program from: no render would throw it.
        return dies(error)
      }
      setShown(program)
      // Started for a `Host` that React has kept: no event of its first step waits for a render.
      program.hearEarly()
    }
    const { leave, started } = program
    const forked = program.fork(started.run)
    run.end = () => {
      leave()
      Effect.runFork(Effect.andThen(Fiber.interrupt(forked), Effect.sync(() => settle(started))))
    }
    // The fiber `fork` returns, so that what the application handles around the run is not thrown or reported again.
    // The death is reported here, where the run ends, whatever React then does with a render that throws it: React
    // may drop that render, hold its commit back, or render at once again without `Host`, and tells `Host` of none.
    Effect.runFork(Effect.flatMap(Fiber.await(forked), (exit) =>
      Effect.sync(() => {
        if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) dies(Cause.squash(exit.cause))
      })))
  }
  // Starts the run, or interrupts it, in a microtask after the effect and after its cleanup, by which of the two came
  // last. StrictMode runs both in one task, as `Host` mounts and as `<Suspense>` shows it again, and so does
  // `<Activity>` that hides `Host` and shows it at once: one run starts, and goes on. A program that React kept is run
  // though the effect has ended since, and interrupted by the microtask of the cleanup: only its run tells a defect that
  // it has met.
  const follow = () => {
    const { run } = lasting
    if (run === undefined) {
      if (lasting.lasts || lasting.next !== undefined) startRun()
      return
    }
    if (lasting.lasts) return
    lasting.run = undefined
    run.end?.()
  }
  lasting.lasts = true
  setDied(lasting.run?.death)
  queueMicrotask(follow)
  return () => {
    lasting.lasts = false
    // Here, and not in the microtask: React may render before it a `Host` that `<Activity>` has hidden.
    setDied(undefined)
    queueMicrotask(follow)
  }
}

// Reports the defect of a program whose run `Host` interrupted before it began, as one whose `fork` was still building
// a layer: only a run tells a defect, and that one never will. The program is given one more, and run with no `fork`: a
// run that begins with a defect ends of the first, and needs no service. So one that had met none ends of the bridge's
// own, which is told to nobody. A program whose run has ended, as nearly all have, throws the bridge's back.
const settle = ({ app, run }: Started<unknown, never, never, unknown>): void => {
  const own = {}
  try {
    app.die(own)
  } catch {
    return
  }
  Effect.runFork(Effect.flatMap(Effect.exit(run), (exit) =>
    Effect.sync(() => {
      const error = Exit.isFailure(exit) ? Cause.squash(exit.cause) : own
      if (!(error instanceof ProgramDefect && error.cause === own)) report(error)
    })))
}

// What `Host` reads of its props, which `HostProps` checks: the pieces of the program by which it is its parent, and
// what a start and a render give.
type Given = Readonly<{
  program: Readonly<{
    init: Step<unknown, unknown> | ((flags: unknown) => Step<unknown, unknown>)
    external: (message: unknown) => (state: unknown) => Step<unknown, unknown, unknown>
  }>
  options?: Readonly<{ flags?: unknown }>
  tell?: unknown
  onEvent?: (event: unknown) => unknown
  fork?: Fork<never>
}>

// The program that `Host` starts, from the props of one render, and the events of its first step. The `tell` of that
// render is part of the first step, as what a declaration tells a child as the child starts: so it is drawn first, on a
// server too, and no option hears it, of a program that React may throw away. Apart from `hosted`, whose functions live
// as long as the program, and would keep the first step. A program told something says so to a recorder, under the key
// that `src/recording.ts` reads (`toldKey`): its first step is no longer the one of its own `init`.
const begin = <Model, Message>({ options, program, tell }: Given, onEvent: (event: unknown) => void) => {
  let raised: ReadonlyArray<unknown> = []
  const told = tell === undefined ? program : {
    ...program,
    init: (flags: unknown) => {
      const first = typeof program.init === "function" ? program.init(flags) : program.init
      const { events, ...step } = andThen(first, program.external(tell))
      raised = events
      return step
    },
    "~@fgaudo/effect-tea/Program/told": { init: program.init, message: tell }
  }
  // `start`'s options are checked by `HostProps`, which the rest of `start`'s signature cannot see here.
  const started = (start as unknown as (program: unknown, options: unknown) => Started<Model, Message, never, unknown>)(
    told,
    { ...options, onEvent }
  )
  return { started, raised }
}

// The program `Host` runs, how it is forked, what each render that React keeps gives it, and the handle `Draw` reads of
// it. A model read for `Draw` that throws, past the first, gives the last one read, which React may have read in a
// notice without drawing it: the defect is recorded where it was read, the run dies of it, and `Host` tells that death
// as any other, while its effect lasts. So `Draw` throws nothing of a run that has ended, as where `<Activity>` shows
// again a `Host` whose program died of its model, before the effect starts it anew. The first is read here, before the
// run is forked: a command may answer before React has drawn a program started anew, and the model of its answer may
// throw. A first model that throws has none before it: it throws, for the boundary, and `Host`, which never mounted,
// never runs the program. The last model read stays the same: a program that died applies no message.
const hosted = <Model, Message>(given: Given, kept: RefObject<Given>): Hosted<Model, Message> => {
  const hear = (event: unknown) => kept.current.onEvent?.(event)
  const { raised, started } = begin<Model, Message>(given, (event) => {
    hearEarly()
    hear(event)
  })
  const { app } = started
  // The events of the first step, heard once React has kept a render, since it may throw away the one that starts the
  // program, or as `running` starts it anew: before any other event, which a component of the view may raise before
  // `Host`'s own effect. What the callback throws there is of no step of its own, and so is given to `die`.
  const early = [...raised]
  const hearEarly = () => {
    while (early.length > 0) {
      try {
        hear(early.shift())
      } catch (thrown) {
        app.die(thrown)
      }
    }
  }
  // Whether `Host` has ended the program, which is then told and sent nothing more: one whose `fork` is still opening
  // what it needs goes on until that is open (`settle`), and `<Activity>` may show it meanwhile.
  let over = false
  const leave = () => {
    over = true
  }
  let told = given.tell
  // Then the value of `tell`, where it is another than the last told, compared as what the `tell` of a child's
  // declaration gives.
  const give = () => {
    if (over) return
    hearEarly()
    const { tell } = kept.current
    if (tell === undefined || Equal.equals(tell, told)) return
    told = tell
    started.tell(tell)
  }
  let last = app.model()
  const model = () => {
    try {
      last = app.model()
    } catch {
      // Recorded where it was read: the run dies of it.
    }
    return last
  }
  const dispatch: Dispatch<Message> = (message) => {
    if (!over) app.dispatch(message)
  }
  const drawn: App<Model, Message> = { ...app, model, dispatch }
  // Of the props that the program starts from, as its options are: another render may come before its run.
  const fork = given.fork ?? ((run) => Effect.runFork(run))
  return { started, drawn, give, hearEarly, leave, fork }
}

type Hosted<Model, Message> = Readonly<{
  started: Started<Model, Message, never, unknown>
  drawn: App<Model, Message>
  give: () => void
  hearEarly: () => void
  leave: () => void
  fork: Fork<never>
}>
