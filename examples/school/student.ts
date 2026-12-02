// A student: the grades, loaded anew each time the page opens, each with a link to its course, which the page asks
// the school to open with an event.
import { defect, type MessageOf, type ModelOf, program, reject } from "@fgaudo/effect-tea"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import { courses, type Link, type LinkFollowed, linkTo, type Opened, Route, type StudentId } from "./route.ts"
import { type Grade, Records } from "./services.ts"

export type Flags = Readonly<{ student: StudentId }>

/** The grades: one state machine, which only a load's answer leaves. */
export type Load = Data.TaggedEnum<{
  Loading: object
  Loaded: { grades: ReadonlyArray<Grade> }
  Failed: object
}>

export const Load = Data.taggedEnum<Load>()

export type State = Readonly<{ student: StudentId; load: Load }>

export type Own = Data.TaggedEnum<{
  GradesLoaded: { grades: ReadonlyArray<Grade> }
  LoadFailed: object
  RetryClicked: object
}>

// Not exported, so that no view calls its constructors, as the guide's "Model" says.
const Own = Data.taggedEnum<Own>()

export type Command = Data.TaggedEnum<{ LoadGrades: { student: StudentId } }>

export const Command = Data.taggedEnum<Command>()

/** A grade as the page shows it: its course, as a link, and its score. */
export type GradeShown = Readonly<{ course: Link; score: string }>

/** What the page shows of the grades. */
export type Shown = Data.TaggedEnum<{
  Loading: object
  Failed: { retry: Own }
  Loaded: { grades: ReadonlyArray<GradeShown> }
}>

const Shown = Data.taggedEnum<Shown>()

const isGraded = (state: State, target: LinkFollowed["target"]): boolean =>
  target._tag === "Course" && state.load._tag === "Loaded" &&
  state.load.grades.some((grade) => grade.course === target.course)

export const student = program<
  { state: State; message: Own | LinkFollowed; command: Command; event: Opened; flags: Flags }
>().make({
  init: ({ student }) => ({ state: { student, load: Load.Loading() }, commands: [Command.LoadGrades({ student })] }),
  update: (message) => (state) => {
    switch (message._tag) {
      // The page links only to the courses it shows a grade of.
      case "LinkFollowed":
        return isGraded(state, message.target)
          ? { state, events: [{ _tag: "Opened", target: message.target }] }
          : reject
      case "GradesLoaded":
        return state.load._tag === "Loading"
          ? { state: { ...state, load: Load.Loaded({ grades: message.grades }) } }
          : defect("The grades loaded while nothing was loading")
      case "LoadFailed":
        return state.load._tag === "Loading"
          ? { state: { ...state, load: Load.Failed() } }
          : defect("A load failed while nothing was loading")
      case "RetryClicked":
        return state.load._tag === "Failed"
          ? { state: { ...state, load: Load.Loading() }, commands: [Command.LoadGrades({ student: state.student })] }
          : reject
    }
  },
  runCommand: ({ student }) =>
    Effect.flatMap(Effect.service(Records), (records) => records.grades(student)).pipe(
      Effect.match({
        onSuccess: (grades): Own => Own.GradesLoaded({ grades }),
        onFailure: (): Own => Own.LoadFailed()
      }),
      Effect.asSome
    ),
  makeModel: (state) => {
    const { load } = state
    return {
      grades: load._tag === "Loaded"
        ? Shown.Loaded({
          grades: load.grades.map(({ course, score }) => ({
            course: linkTo(Route.Course({ course }), courses[course]),
            score: String(score)
          }))
        })
        : load._tag === "Failed"
        ? Shown.Failed({ retry: Own.RetryClicked() })
        : Shown.Loading()
    }
  }
})

export type Model = ModelOf<typeof student>

export type Message = MessageOf<typeof student>
