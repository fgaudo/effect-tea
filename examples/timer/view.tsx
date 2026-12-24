// The views of the tutorial's steps, drawn with React. Each draws its model and formats its values, never deciding:
// what is shown, and which messages the controls send, is the model's.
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
export const durationView: View<Duration.Model, Duration.Message> = (model, dispatch) => (
  <main className="timer">
    {Opt.match(model.less, {
      onNone: () => <button type="button" disabled>−</button>,
      onSome: (less) => <button type="button" onClick={() => dispatch(less)}>−</button>
    })}
    <output>{model.minutes} min</output>
    <button type="button" onClick={() => dispatch(model.more)}>+</button>
  </main>
)
// #endregion duration

// #region timer
/** What a component that draws a program is given: its model, and a dispatch for its messages. */
type Drawn<Model, Message> = Readonly<{ model: Model; dispatch: Dispatch<Message> }>

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`

export const TimerView = memo(({ model, dispatch }: Drawn<Timer.Model, Timer.Message>) => {
  switch (model._tag) {
    case "Setting":
      return (
        <div className="timer">
          {Opt.match(model.less, {
            onNone: () => <button type="button" disabled>−</button>,
            onSome: (less) => <button type="button" onClick={() => dispatch(less)}>−</button>
          })}
          <output>{model.minutes} min</output>
          <button type="button" onClick={() => dispatch(model.more)}>+</button>
          <button type="button" onClick={() => dispatch(model.start)}>Start</button>
        </div>
      )
    case "Running":
      return (
        <div className="timer">
          <output>{clock(model.secondsLeft)}</output>
          <button type="button" onClick={() => dispatch(model.pause)}>Pause</button>
          <button type="button" className="secondary" onClick={() => dispatch(model.reset)}>Reset</button>
        </div>
      )
    case "Paused":
      return (
        <div className="timer">
          <output>{clock(model.secondsLeft)}</output>
          <button type="button" onClick={() => dispatch(model.resume)}>Resume</button>
          <button type="button" className="secondary" onClick={() => dispatch(model.reset)}>Reset</button>
        </div>
      )
    case "Finished":
      return (
        <div className="timer">
          <output>Done</output>
          <button type="button" onClick={() => dispatch(model.reset)}>Again</button>
        </div>
      )
  }
})
// #endregion timer

// #region timers
// A timer's model is the same object while the timer keeps the very same state, and `forwardTo` gives it the same
// dispatch every time it is drawn: `memo`, around `TimerView`, draws again only the timer that changed.
export const view: View<Timers.Model, Timers.Message> = (model, dispatch) => (
  <main>
    <button type="button" onClick={() => dispatch(model.add)}>Add a timer</button>
    <ul>
      {model.timers.map(({ id, model, remove }) => (
        <li key={id}>
          <TimerView model={model} dispatch={forwardTo(dispatch, "Timer", id)} />
          <button type="button" className="secondary" onClick={() => dispatch(remove)}>Remove</button>
        </li>
      ))}
    </ul>
  </main>
)
// #endregion timers

// #region named
// A controlled element: it shows the name the model holds, and sends what is typed, filled with the text that it holds.
export const NamedView = memo(({ model, dispatch }: Drawn<Named.Model, Named.Message>) => (
  <div className="named">
    <input
      value={model.name}
      onChange={(event) => dispatch({ ...model.typed, value: event.target.value })}
      placeholder="A name"
    />
    <TimerView model={model.timer} dispatch={forwardTo(dispatch, "Timer")} />
  </div>
))
// #endregion named

// The list of the third step's view, each timer drawn by `NamedView`.
export const namedTimersView: View<NamedTimers.Model, NamedTimers.Message> = (model, dispatch) => (
  <main>
    <button type="button" onClick={() => dispatch(model.add)}>Add a timer</button>
    <ul>
      {model.timers.map(({ id, model, remove }) => (
        <li key={id}>
          <NamedView model={model} dispatch={forwardTo(dispatch, "Timer", id)} />
          <button type="button" className="secondary" onClick={() => dispatch(remove)}>Remove</button>
        </li>
      ))}
    </ul>
  </main>
)
