// For the tests of the timer and of the list of timers: a parent's reader calls its children's, so a child's is
// shared as its view model is.
import * as Opt from "effect/Option"
import type * as Timer from "./timer.ts"

// #region reader
/** What a timer's view model holds: the messages of its controls, a case at a time, in the order the view draws
 * them. */
export const timerMessages = (viewModel: Timer.ViewModel): ReadonlyArray<Timer.Message> => {
  switch (viewModel._tag) {
    case "Setting":
      return [...Opt.toArray(viewModel.less), viewModel.more, viewModel.start]
    case "Running":
      return [viewModel.pause, viewModel.reset]
    case "Paused":
      return [viewModel.resume, viewModel.reset]
    case "Finished":
      return [viewModel.reset]
  }
}
// #endregion reader
