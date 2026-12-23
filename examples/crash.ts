import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"

// #region crash
/**
 * Logs the crash of a run, with every defect of its cause, those met as the run is stopped too, for which
 * `Effect.tapCause` would not run. A cause of interruptions alone is a run that was stopped: no crash.
 */
export const logCrash = <R>(run: Effect.Effect<never, never, R>) =>
  Effect.onErrorIf(run, (cause) => !Cause.hasInterruptsOnly(cause), (cause) => Effect.logError(cause))
// #endregion crash
