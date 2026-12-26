// A student's work in a course, as its teacher grades it. What is typed is its own, with the rules of a score, so it is
// a child, by the student's id. What goes beyond it, it asks of its course with an event: the student's page opened,
// and its grade saved, since the save goes on once this page is left. It reads the saves, as its course does, and derives
// its grade: from its save while that is under way, then from what is typed since, from how its save ended, and from what
// the load gave.
import { type MessageOf, program, reject, type ViewModelOf } from "@fgaudo/effect-tea"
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
import { type Outcome, type Save, saveOf, type Saves } from "./save.ts"

/** The work of a student in a course, with the grade that the load gave. */
export type Flags = Readonly<{ course: CourseId; student: StudentId; score: Opt.Option<number> }>

/**
 * The grade: one state machine. Only an editing grade can be typed into or saved. How the last save ended is shown
 * until the score is typed again.
 */
export type Grading = Data.TaggedEnum<{
  Editing: { text: string; last: Opt.Option<Outcome> }
  Saving: { text: string }
}>

export const Grading = Data.taggedEnum<Grading>()

/** What the load gave, and what is typed since: nothing once a save is asked for, whose score is the one shown. */
export type State = Readonly<{
  course: CourseId
  student: StudentId
  score: Opt.Option<number>
  typed: Opt.Option<string>
}>

export type Own = Data.TaggedEnum<{
  ScoreTyped: { value: string }
  SaveClicked: object
}>

// Not exported, so that no view calls its constructors, as the guide's "View model" says.
const Own = Data.taggedEnum<Own>()

/** A grade to save. */
export type Graded = Readonly<{ _tag: "Graded"; course: CourseId; student: StudentId; score: number }>

/** The student's page asked for, or the grade saved. */
export type Event = Opened | Graded

/** The score of a text: a whole number from 0 to 100. `update` and `makeViewModel` both ask this. */
export const scoreOf = (text: string): Opt.Option<number> =>
  /^\d{1,3}$/.test(text) && Number(text) <= 100 ? Opt.some(Number(text)) : Opt.none()

const studentOf = (state: State) => Route.Student({ student: state.student })

/** The grade that a save leaves: locked while it is under way, then the score saved, with how it ended. */
const gradingAfter = ({ score, status }: Save): Grading =>
  status === "Saving"
    ? Grading.Saving({ text: String(score) })
    : Grading.Editing({ text: String(score), last: Opt.some(status) })

/** The grade of a state, where the saves are these: `update` and `makeViewModel` both ask this. */
export const gradingOf = (state: State, saves: Saves): Grading => {
  const save = saveOf(saves, state)
  if (Opt.isSome(save) && save.value.status === "Saving") return gradingAfter(save.value)
  if (Opt.isSome(state.typed)) return Grading.Editing({ text: state.typed.value, last: Opt.none() })
  return Opt.isSome(save)
    ? gradingAfter(save.value)
    : Grading.Editing({ text: Opt.match(state.score, { onNone: () => "", onSome: String }), last: Opt.none() })
}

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
  { state: State; message: Own | LinkFollowed; input: Saves; event: Event; flags: Flags }
>().make({
  init: ({ course, score, student }) => ({ state: { course, student, score, typed: Opt.none() } }),
  update: (message, saves) => (state) => {
    const grading = gradingOf(state, saves)
    switch (message._tag) {
      // The only link of the work is to its student.
      case "LinkFollowed":
        return Equal.equals(message.target, studentOf(state))
          ? { state, events: [{ _tag: "Opened", target: message.target }] }
          : reject
      case "ScoreTyped":
        return grading._tag === "Editing"
          ? { state: { ...state, typed: Opt.some(message.value) } }
          : reject
      // The school saves it in this same step, and the save under way, which this work reads, locks it.
      case "SaveClicked": {
        if (grading._tag !== "Editing") return reject
        return Opt.match(scoreOf(grading.text), {
          onNone: () => reject,
          onSome: (score) => ({
            state: { ...state, typed: Opt.none() },
            events: [{ _tag: "Graded", course: state.course, student: state.student, score }]
          })
        })
      }
    }
  },
  makeViewModel: (state, saves) => {
    const grading = gradingOf(state, saves)
    return {
      student: linkTo(studentOf(state), students[state.student]) satisfies Link,
      text: grading.text,
      editor: editorOf(grading)
    }
  }
})

export type ViewModel = ViewModelOf<typeof submission>

export type Message = MessageOf<typeof submission>
