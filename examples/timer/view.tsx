// The views of the tutorial's steps, drawn with React. Each draws its view model and formats its values, never
// deciding: what is shown, and which messages the controls send, is the view model's.
import { type Dispatch, forwardTo } from "@fgaudo/effect-tea"
import type { View } from "@fgaudo/effect-tea/react"
import * as Opt from "effect/Option"
import { memo } from "react"
import type * as Duration from "./duration.ts"
import type * as NamedTimers from "./named-timers.ts"
import type * as Named from "./named.ts"
import type * as Timer from "./timer.ts"
import type * as Timers from "./timers.ts"

// #region duration
export const durationView: View<Duration.ViewModel, Duration.Message> = (viewModel, dispatch) => (
  <main className="timer">
    {Opt.match(viewModel.less, {
      onNone: () => <button type="button" disabled>−</button>,
      onSome: (less) => <button type="button" onClick={() => dispatch(less)}>−</button>
    })}
    <output>{viewModel.minutes} min</output>
    <button type="button" onClick={() => dispatch(viewModel.more)}>+</button>
  </main>
)
// #endregion duration

// #region timer
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`

export const TimerView = memo(
  ({ viewModel, dispatch }: { viewModel: Timer.ViewModel; dispatch: Dispatch<Timer.Message> }) => {
    switch (viewModel._tag) {
      case "Setting":
        return (
          <div className="timer">
            {Opt.match(viewModel.less, {
              onNone: () => <button type="button" disabled>−</button>,
              onSome: (less) => (
                <button
                  type="button"
                  onClick={() => dispatch(less)}
                >
                  −
                </button>
              )
            })}
            <output>{viewModel.minutes} min</output>
            <button type="button" onClick={() => dispatch(viewModel.more)}>+</button>
            <button type="button" onClick={() => dispatch(viewModel.start)}>Start</button>
          </div>
        )
      case "Running":
        return (
          <div className="timer">
            <output>{clock(viewModel.secondsLeft)}</output>
            <button type="button" onClick={() => dispatch(viewModel.pause)}>Pause</button>
            <button type="button" className="secondary" onClick={() => dispatch(viewModel.reset)}>Reset</button>
          </div>
        )
      case "Paused":
        return (
          <div className="timer">
            <output>{clock(viewModel.secondsLeft)}</output>
            <button type="button" onClick={() => dispatch(viewModel.resume)}>Resume</button>
            <button type="button" className="secondary" onClick={() => dispatch(viewModel.reset)}>Reset</button>
          </div>
        )
      case "Finished":
        return (
          <div className="timer">
            <output>Done</output>
            <button type="button" onClick={() => dispatch(viewModel.reset)}>Again</button>
          </div>
        )
    }
  }
)
// #endregion timer

// #region timers
// A timer's view model is the same object while the timer keeps the very same state, and `forwardTo` gives it the same
// dispatch every time it is drawn: `memo`, around `TimerView`, draws again only the timer that changed.
export const view: View<Timers.ViewModel, Timers.Message> = (viewModel, dispatch) => (
  <main>
    <button type="button" onClick={() => dispatch(viewModel.add)}>Add a timer</button>
    <ul>
      {viewModel.timers.map(({ id, viewModel, remove }) => (
        <li key={id}>
          <TimerView viewModel={viewModel} dispatch={forwardTo(dispatch, "Timer", id)} />
          <button type="button" className="secondary" onClick={() => dispatch(remove)}>Remove</button>
        </li>
      ))}
    </ul>
  </main>
)
// #endregion timers

// #region named
// A controlled element: it shows the name the view model holds, and sends what is typed, filled with the text that it
// holds.
export const NamedView = memo((
  { viewModel, dispatch }: { viewModel: Named.ViewModel; dispatch: Dispatch<Named.Message> }
) => (
  <div className="named">
    <input
      value={viewModel.name}
      onChange={(event) => dispatch({ ...viewModel.typed, value: event.target.value })}
      placeholder="A name"
    />
    <TimerView viewModel={viewModel.timer} dispatch={forwardTo(dispatch, "Timer")} />
  </div>
))
// #endregion named

// The list of the third step's view, each timer drawn by `NamedView`.
export const namedTimersView: View<NamedTimers.ViewModel, NamedTimers.Message> = (viewModel, dispatch) => (
  <main>
    <button type="button" onClick={() => dispatch(viewModel.add)}>Add a timer</button>
    <ul>
      {viewModel.timers.map(({ id, viewModel, remove }) => (
        <li key={id}>
          <NamedView viewModel={viewModel} dispatch={forwardTo(dispatch, "Timer", id)} />
          <button type="button" className="secondary" onClick={() => dispatch(remove)}>Remove</button>
        </li>
      ))}
    </ul>
  </main>
)
