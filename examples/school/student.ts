// A student: the grades, loaded anew each time the page opens, by a subscription that stops where it is left, each with
// a link to its course, which the page asks the school to open with an event. The school tells it the saves: one may
// end while the page is open.
import { defect, type MessageOf, type ModelOf, program, reject } from "@fgaudo/effect-tea"
import * as Arr from "effect/Array"
import * as Channel from "effect/Channel"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import {
  type CourseId,
  courses,
  type Link,
  type LinkFollowed,
  linkTo,
  type Opened,
  Route,
  type StudentId
} from "./route.ts"
import { saveOf, type Saves, type SavesChanged } from "./save.ts"
import { type Grade, Records } from "./services.ts"

export type Flags = Readonly<{ student: StudentId }>

/** The grades: one state machine, which only a load's answer leaves. */
export type Load = Data.TaggedEnum<{
  Loading: object
  Loaded: { grades: ReadonlyArray<Grade> }
  Failed: object
}>

export const Load = Data.taggedEnum<Load>()

export type State = Readonly<{ student: StudentId; load: Load; saves: Saves }>

export type Own = Data.TaggedEnum<{
  GradesLoaded: { grades: ReadonlyArray<Grade> }
  LoadFailed: object
  RetryClicked: object
}>

// Not exported, so that no view calls its constructors, as the guide's "Model" says.
const Own = Data.taggedEnum<Own>()

/** The load of the grades of a student, listened to while the page waits for it. */
export type Key = Readonly<{ student: StudentId }>

/** A grade as the page shows it: its course, as a link, and its score. */
export type GradeShown = Readonly<{ course: Link; score: string }>

/** What the page shows of the grades: none yet is a case of its own. */
export type Shown = Data.TaggedEnum<{
  Loading: object
  Failed: { retry: Own }
  NoGrades: object
  Graded: { grades: ReadonlyArray<GradeShown> }
}>

const Shown = Data.taggedEnum<Shown>()

const courseIds = Object.keys(courses) as ReadonlyArray<CourseId>

/** The grade in a course: the one saved since the page opened, which the load may not have read, or the one loaded. */
const scoreIn = (state: State, grades: ReadonlyArray<Grade>, course: CourseId): Opt.Option<number> =>
  saveOf(state.saves, { course, student: state.student }).pipe(
    Opt.filter((save) => save.status === "Saved"),
    Opt.orElse(() => Arr.findFirst(grades, (grade) => grade.course === course)),
    Opt.map(({ score }) => score)
  )

/** The grades shown, each linking to its course: `update` follows these links, and `makeModel` draws them. */
const shownOf = (state: State): ReadonlyArray<GradeShown> => {
  const { load } = state
  if (load._tag !== "Loaded") return []
  return courseIds.flatMap((course) =>
    Opt.toArray(scoreIn(state, load.grades, course)).map((score) => ({
      course: linkTo(Route.Course({ course }), courses[course]),
      score: String(score)
    }))
  )
}

export const student = program<
  {
    state: State
    message: Own | LinkFollowed
    external: SavesChanged
    key: Key
    event: Opened
    flags: Flags
  }
>().make({
  init: ({ student }) => ({ state: { student, load: Load.Loading(), saves: [] } }),
  update: (message) => (state) => {
    switch (message._tag) {
      // The page links only to the courses it shows a grade of.
      case "LinkFollowed":
        return shownOf(state).some((grade) => Equal.equals(grade.course.follow.target, message.target))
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
          ? { state: { ...state, load: Load.Loading() } }
          : reject
    }
  },
  external: ({ saves }) => (state) => ({ state: { ...state, saves } }),
  subscriptions: ({ load, student }) => load._tag === "Loading" ? [{ student }] : [],
  listen: ({ student }) =>
    Effect.flatMap(Effect.service(Records), (records) => records.grades(student)).pipe(
      Effect.retry({ times: 2 }),
      Effect.match({
        onSuccess: (grades): Own => Own.GradesLoaded({ grades }),
        onFailure: (): Own => Own.LoadFailed()
      }),
      Channel.fromEffectDone
    ),
  makeModel: (state) => {
    const { load } = state
    const grades = shownOf(state)
    return {
      grades: load._tag === "Loading"
        ? Shown.Loading()
        : load._tag === "Failed"
        ? Shown.Failed({ retry: Own.RetryClicked() })
        : grades.length === 0
        ? Shown.NoGrades()
        : Shown.Graded({ grades })
    }
  }
})

export type Model = ModelOf<typeof student>

export type Message = MessageOf<typeof student>
