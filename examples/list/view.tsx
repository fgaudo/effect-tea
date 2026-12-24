// Each stopwatch gets a dispatch of its own, which adds its id to its messages. Its model is kept while its state
// is the same, and `forwardTo` gives it the same dispatch every time it is drawn, so `memo` draws again only the
// stopwatch that changed. A locked stopwatch has no controls in its model, so the view draws none: it decides nothing.
import { type Dispatch, forwardTo } from "@fgaudo/effect-tea"
import type { View } from "@fgaudo/effect-tea/react"
import * as Opt from "effect/Option"
import { memo } from "react"
import type { Message, Model } from "./list.ts"
import type * as Stopwatch from "./stopwatch.ts"

type StopwatchProps = Readonly<{ model: Stopwatch.Model; dispatch: Dispatch<Stopwatch.Message> }>

const StopwatchRow = memo(({ model, dispatch }: StopwatchProps) => (
  <li>
    <output>{model.seconds} s</output>
    {Opt.match(model.controls, {
      onNone: () => null,
      onSome: ({ remove, watch }) => (
        <>
          {watch._tag === "Running"
            ? <button type="button" onClick={() => dispatch(watch.stop)}>Stop</button>
            : <button type="button" onClick={() => dispatch(watch.start)}>Start</button>}
          <button type="button" className="secondary" onClick={() => dispatch(remove)}>Remove</button>
        </>
      )
    })}
  </li>
))

export const view: View<Model, Message> = (model, dispatch) => {
  const { lock } = model
  return (
    <main>
      <button type="button" onClick={() => dispatch(model.add)}>Add a stopwatch</button>
      {lock._tag === "Locked"
        ? <button type="button" className="secondary" onClick={() => dispatch(lock.unlock)}>Unlock</button>
        : <button type="button" className="secondary" onClick={() => dispatch(lock.lock)}>Lock</button>}
      {Opt.match(model.stopAll, {
        onNone: () => null,
        onSome: (stopAll) => (
          <button type="button" className="secondary" onClick={() => dispatch(stopAll)}>Stop all</button>
        )
      })}
      <ul>
        {model.stopwatches.map(({ id, model }) => (
          <StopwatchRow key={id} model={model} dispatch={forwardTo(dispatch, "Stopwatch", id)} />
        ))}
      </ul>
    </main>
  )
}
