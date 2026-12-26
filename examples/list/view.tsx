// Each stopwatch gets a dispatch of its own, which adds its id to its messages. Its view model is kept while its state
// is the same, and `forwardTo` gives it the same dispatch every time it is drawn, so `memo` draws again only the
// stopwatch that changed. A locked stopwatch has no controls in its view model, so the view draws none: it decides
// nothing.
import { type Dispatch, forwardTo } from "@fgaudo/effect-tea"
import type { View } from "@fgaudo/effect-tea/react"
import * as Opt from "effect/Option"
import { memo } from "react"
import type { Message, ViewModel } from "./list.ts"
import type * as Stopwatch from "./stopwatch.ts"

type StopwatchProps = Readonly<{ viewModel: Stopwatch.ViewModel; dispatch: Dispatch<Stopwatch.Message> }>

const StopwatchRow = memo(({ viewModel, dispatch }: StopwatchProps) => (
  <li>
    <output>{viewModel.seconds} s</output>
    {Opt.match(viewModel.controls, {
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

export const view: View<ViewModel, Message> = (viewModel, dispatch) => {
  const { lock } = viewModel
  return (
    <main>
      <button type="button" onClick={() => dispatch(viewModel.add)}>Add a stopwatch</button>
      {lock._tag === "Locked"
        ? <button type="button" className="secondary" onClick={() => dispatch(lock.unlock)}>Unlock</button>
        : <button type="button" className="secondary" onClick={() => dispatch(lock.lock)}>Lock</button>}
      {Opt.match(viewModel.stopAll, {
        onNone: () => null,
        onSome: (stopAll) => (
          <button type="button" className="secondary" onClick={() => dispatch(stopAll)}>Stop all</button>
        )
      })}
      <ul>
        {viewModel.stopwatches.map(({ id, viewModel }) => (
          <StopwatchRow key={id} viewModel={viewModel} dispatch={forwardTo(dispatch, "Stopwatch", id)} />
        ))}
      </ul>
    </main>
  )
}
