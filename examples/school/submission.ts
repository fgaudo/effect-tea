// A student's work in a course, as its teacher grades it. What is typed is its own, with the rules of a score, so it is
// a child, by the student's id. What goes beyond it, it asks of its course with an event: the student's page opened,
// and its grade saved, since the save goes on once this page is left. It starts from its save, and starts again as
// that changes.
import { type MessageOf, type ModelOf, program, reject } from "@fgaudo/effect-tea"
import * as Data from "effect/Data"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import {
  type CourseId,
  type Link,
  type LinkFollowed,
  linkTo,
  type Opened,
  Route,
  type StudentId,
  students
} from "./route.ts"
import type { Outcome, Save } from "./save.ts"

/** The work of a student in a course, with the grade that the load gave, and its save where the school keeps one. */
export type Flags = Readonly<
  { course: CourseId; student: StudentId; score: Opt.Option<number>; save: Opt.Option<Save> }
>

/**
 * The grade: one state machine. Only an editing grade can be typed into or saved. How the last save ended is shown
 * until the score is typed again.
 */
export type Grading = Data.TaggedEnum<{
  Editing: { text: string; last: Opt.Option<Outcome> }
  Saving: { text: string }
}>

export const Grading = Data.taggedEnum<Grading>()

export type State = Readonly<{ course: CourseId; student: StudentId; grading: Grading }>

export type Own = Data.TaggedEnum<{
  ScoreTyped: { value: string }
  SaveClicked: object
}>

// Not exported, so that no view calls its constructors, as the guide's "Model" says.
const Own = Data.taggedEnum<Own>()

/** A grade to save. */
export type Graded = Readonly<{ _tag: "Graded"; course: CourseId; student: StudentId; score: number }>

/** The student's page asked for, or the grade saved. */
export type Event = Opened | Graded

/** The score of a text: a whole number from 0 to 100. `update` and `makeModel` both ask this. */
export const scoreOf = (text: string): Opt.Option<number> =>
  /^\d{1,3}$/.test(text) && Number(text) <= 100 ? Opt.some(Number(text)) : Opt.none()

const studentOf = (state: State) => Route.Student({ student: state.student })

/** Where a grade starts: from its save, which is later than what the load read, or from the score loaded. */
const gradingOf = ({ save, score }: Flags): Grading =>
  Opt.match(save, {
    onNone: () => Grading.Editing({ text: Opt.match(score, { onNone: () => "", onSome: String }), last: Opt.none() }),
    onSome: ({ score, status }) =>
      status === "Saving"
        ? Grading.Saving({ text: String(score) })
        : Grading.Editing({ text: String(score), last: Opt.some(status) })
  })

/** What is typed, held without its text: the view fills the text that the field holds. */
type Typing = Readonly<{ _tag: "ScoreTyped" }>

/**
 * What the teacher may do with the grade: type, and save what is typed where it is a score, but not while it saves. How
 * the last save ended comes with the score that it saved.
 */
export type Editor = Data.TaggedEnum<{
  Saving: object
  Unscored: { typed: Typing }
  Scored: { typed: Typing; save: Own; last: Opt.Option<Outcome> }
}>

const Editor = Data.taggedEnum<Editor>()

const editorOf = (grading: Grading): Editor => {
  if (grading._tag === "Saving") return Editor.Saving()
  const { last, text } = grading
  const typed: Typing = { _tag: "ScoreTyped" }
  return Opt.isSome(scoreOf(text))
    ? Editor.Scored({ typed, save: Own.SaveClicked(), last })
    : Editor.Unscored({ typed })
}

export const submission = program<
  { state: State; message: Own | LinkFollowed; event: Event; flags: Flags }
>().make({
  init: (flags) => ({ state: { course: flags.course, student: flags.student, grading: gradingOf(flags) } }),
  update: (message) => (state) => {
    const { grading } = state
    switch (message._tag) {
      // The only link of the work is to its student.
      case "LinkFollowed":
        return Equal.equals(message.target, studentOf(state))
          ? { state, events: [{ _tag: "Opened", target: message.target }] }
          : reject
      case "ScoreTyped":
        return grading._tag === "Editing"
          ? { state: { ...state, grading: Grading.Editing({ text: message.value, last: Opt.none() }) } }
          : reject
      // The school saves it, and the save under way starts this work again, in `Saving`.
      case "SaveClicked": {
        if (grading._tag !== "Editing") return reject
        return Opt.match(scoreOf(grading.text), {
          onNone: () => reject,
          onSome: (score) => ({
            state,
            events: [{ _tag: "Graded", course: state.course, student: state.student, score }]
          })
        })
      }
    }
  },
  makeModel: (state) => ({
    student: linkTo(studentOf(state), students[state.student]) satisfies Link,
    text: state.grading.text,
    editor: editorOf(state.grading)
  })
})

export type Model = ModelOf<typeof submission>

export type Message = MessageOf<typeof submission>
