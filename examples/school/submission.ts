// A student's work in a course, as its teacher grades it. It saves its grade with a command of its own, so it is a
// child, by the student's id. What it does beyond itself it asks of its course with an event: a grade saved, which the
// school counts, and the student's page opened, which only the school can open.
import { defect, type Execution, type MessageOf, type ModelOf, program, reject } from "@fgaudo/effect-tea"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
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
import { Records } from "./services.ts"

/** The work of a student in a course, with its grade where it has one. */
export type Flags = Readonly<{ course: CourseId; student: StudentId; score: Opt.Option<number> }>

/** How the last save ended, shown until the score is typed again. */
export type Outcome = "Saved" | "Failed"

/** The grade: one state machine. Only an editing grade can be typed into or saved. */
export type Grading = Data.TaggedEnum<{
  Editing: { text: string; last: Opt.Option<Outcome> }
  Saving: { text: string }
}>

export const Grading = Data.taggedEnum<Grading>()

export type State = Readonly<{ course: CourseId; student: StudentId; grading: Grading }>

export type Own = Data.TaggedEnum<{
  ScoreTyped: { value: string }
  SaveClicked: object
  SaveSucceeded: { score: number }
  SaveFailed: object
}>

// Not exported, so that no view calls its constructors, as the guide's "Model" says.
const Own = Data.taggedEnum<Own>()

export type Command = Data.TaggedEnum<{ Save: { course: CourseId; student: StudentId; score: number } }>

export const Command = Data.taggedEnum<Command>()

/** A grade saved, and the student's page asked for. */
export type Event = Readonly<{ _tag: "GradeSaved" }> | Opened

/** The score of a text: a whole number from 0 to 100. `update` and `makeModel` both ask this. */
export const scoreOf = (text: string): Opt.Option<number> =>
  /^\d{1,3}$/.test(text) && Number(text) <= 100 ? Opt.some(Number(text)) : Opt.none()

const studentOf = (state: State) => Route.Student({ student: state.student })

const runCommand = (command: Command): Execution<Own, Records> =>
  Effect.flatMap(Effect.service(Records), (records) => records.grade(command.course, command.student, command.score))
    .pipe(
      Effect.match({
        onSuccess: (): Own => Own.SaveSucceeded({ score: command.score }),
        onFailure: (): Own => Own.SaveFailed()
      }),
      Effect.asSome
    )

/** What is typed, held without its text: the view fills the text that the field holds. */
type Typing = Readonly<{ _tag: "ScoreTyped" }>

export type Status = "Idle" | "Saving" | Outcome

export const submission = program<
  { state: State; message: Own | LinkFollowed; command: Command; event: Event; flags: Flags }
>().make({
  init: ({ course, score, student }) => ({
    state: {
      course,
      student,
      grading: Grading.Editing({ text: Opt.match(score, { onNone: () => "", onSome: String }), last: Opt.none() })
    }
  }),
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
      case "SaveClicked": {
        if (grading._tag !== "Editing") return reject
        return Opt.match(scoreOf(grading.text), {
          onNone: () => reject,
          onSome: (score) => ({
            state: { ...state, grading: Grading.Saving({ text: grading.text }) },
            commands: [Command.Save({ course: state.course, student: state.student, score })]
          })
        })
      }
      // An answer arrives only while saving: anywhere else it is a bug, and the run dies with it.
      case "SaveSucceeded":
        return grading._tag === "Saving"
          ? {
            state: { ...state, grading: Grading.Editing({ text: String(message.score), last: Opt.some("Saved") }) },
            events: [{ _tag: "GradeSaved" }]
          }
          : defect("A grade was saved while nothing was saving")
      case "SaveFailed":
        return grading._tag === "Saving"
          ? { state: { ...state, grading: Grading.Editing({ text: grading.text, last: Opt.some("Failed") }) } }
          : defect("A save failed while nothing was saving")
    }
  },
  runCommand,
  makeModel: (state) => {
    const { grading } = state
    const editing = grading._tag === "Editing"
    return {
      student: linkTo(studentOf(state), students[state.student]) satisfies Link,
      text: grading.text,
      typed: editing ? Opt.some<Typing>({ _tag: "ScoreTyped" }) : Opt.none(),
      save: editing && Opt.isSome(scoreOf(grading.text)) ? Opt.some<Own>(Own.SaveClicked()) : Opt.none(),
      status: grading._tag === "Saving" ? "Saving" : Opt.getOrElse(grading.last, (): Status => "Idle")
    }
  }
})

export type Model = ModelOf<typeof submission>

export type Message = MessageOf<typeof submission>
