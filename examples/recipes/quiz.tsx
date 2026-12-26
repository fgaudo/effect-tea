// An answer to the questions of a quiz, in a program under `Host` that acts as its `input` changes: what is written for
// a question goes to the page as another one comes. Under a new `key` for each question, it would be lost.
import { type Dispatch, program, reject, type ViewModelOf } from "@fgaudo/effect-tea"
import { Host, type View } from "@fgaudo/effect-tea/react"
import * as Data from "effect/Data"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import { useLayoutEffect } from "react"

/** The question asked now: none between two of them, and once the quiz is over. */
export type Input = Readonly<{ question: Opt.Option<string> }>
export type State = Readonly<{ asked: Opt.Option<string>; text: string }>
export type Message = Data.TaggedEnum<{ QuestionChanged: Input; TextTyped: { value: string } }>
export const Message = Data.taggedEnum<Message>()
export type Answered = Readonly<{ _tag: "Answered"; question: string; text: string }>

// #region program
export const answer = program<{ state: State; message: Message; event: Answered; input: Input }>().make({
  // `asked` is the question that the program last acted on. `init` reads no `input`, so the first one is a change too.
  init: { state: { asked: Opt.none(), text: "" } },
  update: (message, { question }) => ({ asked, text }) => {
    const hasChanged = !Equal.equals(asked, question)
    switch (message._tag) {
      case "QuestionChanged":
        if (!hasChanged || !Equal.equals(message.question, question)) return reject
        return {
          state: { asked: question, text: "" },
          events: Opt.isSome(asked) && text !== "" ? [{ _tag: "Answered", question: asked.value, text }] : []
        }
      case "TextTyped":
        return hasChanged || Opt.isNone(asked) ? reject : { state: { asked, text: message.value } }
    }
  },
  makeViewModel: ({ asked, text }, { question }) =>
    Equal.equals(asked, question)
      ? { question, text, typed: Opt.as(asked, { _tag: "TextTyped" } as const), changed: Opt.none() }
      : { question, text: "", typed: Opt.none(), changed: Opt.some(Message.QuestionChanged({ question })) }
})
// #endregion program

// #region view
/** Sends the message as React draws it, before the browser paints. */
const Send = ({ dispatch, message }: Readonly<{ dispatch: Dispatch<Message>; message: Message }>) => {
  useLayoutEffect(() => dispatch(message), [dispatch, message])
  return null
}

export const view: View<ViewModelOf<typeof answer>, Message> = ({ changed, question, text, typed }, dispatch) => (
  <>
    {Opt.isSome(changed) && <Send dispatch={dispatch} message={changed.value} />}
    {Opt.isSome(question)
      ? (
        <label>
          {question.value}
          <input
            value={text}
            readOnly={Opt.isNone(typed)}
            onChange={(event) => Opt.isSome(typed) && dispatch({ ...typed.value, value: event.target.value })}
          />
        </label>
      )
      : <p>Wait for the next question.</p>}
  </>
)
// #endregion view

type QuizProps = Readonly<{
  question: Opt.Option<string>
  /** Hears each answer as its question goes. So the page gives no question for a moment before it takes the quiz away. */
  onAnswer: (answer: Answered) => void
}>

export const Quiz = ({ onAnswer, question }: QuizProps) => (
  <Host program={answer} input={{ question }} onEvent={onAnswer} view={view} />
)
