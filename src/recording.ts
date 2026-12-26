// What a run tells a recorder (`docs/records/recorder.md`): how it began, and each message that it applied, with who
// sent it. The recorder is held by the program itself, under a key that a spread keeps, so that whatever starts the
// program, `start`, a bridge or a testing tool, records it with no option of its own.
import type * as Opt from "effect/Option"
import type { Arrived, Source, Started } from "./core.ts"
import type { AnyProgram } from "./program.ts"
import type { Step } from "./update.ts"

/** The first step of a program, or what makes it from the flags, as the program's `init` is. */
type AnyInit = Step<unknown, unknown> | ((flags: any) => Step<unknown, unknown>)

/** What is read of a program beside its `init`, which may hold a first step that nothing else holds. */
export type Pieces = Omit<AnyProgram, "init">

/**
 * Hears each message that `update`, or `external`, is given, once it has answered and before any option hears of it:
 * the one that it died on too, which `arrived` has nothing of, and none that was dropped. It is the library's own code,
 * throws nothing, and sends no message.
 */
export type Hears = (
  heard: Readonly<{
    message: unknown
    /** Who sent it: an answer says its very command, which the `Origin` that the options hear does not. */
    source: Source<unknown>
    /** What it came to, and nothing where it died. */
    arrived: Opt.Option<Arrived<unknown, unknown, unknown>>
    /** The state it was applied in. */
    before: unknown
  }>
) => void

/** What a recorder hears of one start, each part the library's own code as `Hears` is. */
export type Recording = Readonly<{
  hears: Hears
  /** Hears each defect that the start dies of, as the cause of its run has it, before anyone else does. */
  dies: (defect: unknown) => void
}>

/** Hears each start of the program that holds it, and gives what hears the rest of that start. */
export type Recorder = (
  start: Readonly<{
    flags: unknown
    /** The program that is started, which `standalone` may have made of the one that was recorded. */
    pieces: Pieces
    /** The `init` that the program was started with, without what it was told as it started. */
    init: AnyInit
    /** Whether that `init` is the one that the program was made with (`madeKey`), and not one given elsewhere. */
    isOwn: boolean
    /**
     * What its first step answers too (`toldKey`). Where there is no first step, it was told only if `init`, which is
     * pure and may be called again, does not throw: an `init` that died was told nothing.
     */
    told: Opt.Option<unknown>
    /** Its first step, what it was told included, and nothing where the step died. */
    first: Opt.Option<Started<unknown, unknown>>
  }>
) => Recording

/** Where a recorded program holds its recorder. */
export const recorderKey = "~@fgaudo/effect-tea/Program/recorder"

/**
 * Where a program holds the `init` that it was made with, which one started elsewhere, `{ ...program, init }`, keeps: so
 * a recorder knows that it begins at another state, whether it was recorded before or after.
 */
export const madeKey = "~@fgaudo/effect-tea/Program/init"

/**
 * Where a program says that its `init` was made of another and of an external message, as `Host` of the bridge to React
 * makes it (`Told`). The bridge, which imports the package alone, writes the key again.
 */
export const toldKey = "~@fgaudo/effect-tea/Program/told"

/**
 * Where a program that `standalone` made holds what the recorder reads of the one that it was given, which is its
 * children: their states are in the state of that one, kept beside its value.
 */
export const insideKey = "~@fgaudo/effect-tea/Program/inside"

/** The `init` that the program was given, and the external message that its first step answers too. */
type Told = Readonly<{ init: AnyInit; message: unknown }>

/** What a program may hold for its recorder, which no type of a program says. */
export type Recorded = Readonly<{ [recorderKey]?: Recorder; [madeKey]?: AnyInit; [toldKey]?: Told }>
