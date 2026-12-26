// A school's records, a page at each address. The route is the program's own state: it starts from the address the
// page was opened at, and the address bar follows it, bound to the `App` (`address.ts`). A page that loads what it
// shows is a child, there while the route names it, and started anew each time it opens: its load is a subscription,
// which stops where the page is left. A link inside a page, even two levels down, is the page's own message, and the
// event it raises passes up to the program. A save outlives the page that asked for it, whose answer a page left no
// longer hears: so the program saves the grades, one save at a time for each piece of work, tells the pages how each
// goes, and counts those saved in the header.
import {
  childWhen,
  defect,
  type Execution,
  type MessageOf,
  type ModelOf,
  program,
  reject,
  type StateOf
} from "@fgaudo/effect-tea"
import * as Arr from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as Course from "./course.ts"
import {
  addressOf,
  type CourseId,
  courses,
  hrefOf,
  type LinkFollowed,
  type Opened,
  Route,
  routeOf,
  students,
  type Target
} from "./route.ts"
import { type Outcome, type Save, saveOf, type Saves, type SavesChanged, withSave, type Work } from "./save.ts"
import { Records } from "./services.ts"
import * as Student from "./student.ts"
import type { Graded } from "./submission.ts"

/** The page shown, the saves that its pages are told, and how many grades were saved. */
export type Own = Readonly<{ route: Route; saves: Saves; saved: number }>

/** What the program starts from: the query of the address the page was opened at. */
export type Flags = Readonly<{ query: string }>

export type OwnMessage =
  | LinkFollowed
  | Readonly<{ _tag: "AddressPopped"; query: string }>
  | Readonly<{ _tag: "SaveEnded"; work: Work; outcome: Outcome }>

export type Command = Data.TaggedEnum<{ SaveGrade: { work: Work; score: number } }>

export const Command = Data.taggedEnum<Command>()

const courseIds = Object.keys(courses) as ReadonlyArray<CourseId>

/** Where the menu goes: the courses, and each course. */
const menu: ReadonlyArray<Target> = [Route.Courses(), ...courseIds.map((course) => Route.Course({ course }))]

/** The page shown is this route: `update` and `makeModel` both ask this. */
const shows = (state: Own, route: Route): boolean => Equal.equals(route, state.route)

/**
 * A route opened: one shown already changes nothing. A grade saved by now is in what the new page loads, so its save
 * goes. One under way stays, and so does one that failed, until the grade is saved again.
 */
const open = (state: Own, route: Route) =>
  shows(state, route)
    ? { state }
    : { state: { ...state, route, saves: Arr.filter(state.saves, (save) => save.status !== "Saved") } }

const opened = (event: Opened) => (state: Own) => open(state, event.target)

const isSaving = (save: Save): boolean => save.status === "Saving"

/**
 * A grade to save. A second save of one work would race the first, and the records keep the last to end: so the work,
 * which is told its save, asks for none while one is under way.
 */
const graded = ({ course, score, student }: Graded) => (state: Own) => ({
  state: { ...state, saves: withSave(state.saves, { course, student, score, status: "Saving" }) },
  commands: [Command.SaveGrade({ work: { course, student }, score })]
})

const runCommand = ({ score, work }: Command): Execution<OwnMessage, Records> =>
  Effect.flatMap(Effect.service(Records), (records) => records.grade(work.course, work.student, score)).pipe(
    Effect.retry({ times: 2 }),
    Effect.match({
      onSuccess: (): OwnMessage => ({ _tag: "SaveEnded", work, outcome: "Saved" }),
      onFailure: (): OwnMessage => ({ _tag: "SaveEnded", work, outcome: "Failed" })
    }),
    Effect.asSome
  )

// A page is told the saves, those that an earlier page asked for among them.
const tellSaves = (state: Own): SavesChanged => ({ _tag: "SavesChanged", saves: state.saves })

const titleOf = (route: Route): string => {
  switch (route._tag) {
    case "Courses":
      return "Courses"
    case "Course":
      return courses[route.course]
    case "Student":
      return students[route.student]
    case "NotFound":
      return "Not found"
  }
}

/** An entry of the menu: a link, or the page shown, which links nowhere. */
export type Entry = Readonly<
  | { _tag: "Link"; title: string; href: string; follow: LinkFollowed }
  | { _tag: "Here"; title: string }
>

export type Page = Data.TaggedEnum<{
  Courses: object
  Course: { model: Course.Model }
  Student: { model: Student.Model }
  NotFound: object
}>

const Page = Data.taggedEnum<Page>()

const there = <A>(model: Opt.Option<A>, page: string): A =>
  Opt.getOrElse(model, () => defect(`The route shows ${page}, and its page is not there`))

export const school = program<
  { state: Own; message: OwnMessage; command: Command; flags: Flags }
>().withChildren({
  Course: childWhen(Course.course, {
    there: (state) => state.route._tag === "Course" ? Opt.some({ course: state.route.course }) : Opt.none(),
    key: (state) => state.route,
    tell: tellSaves
  }),
  Student: childWhen(Student.student, {
    there: (state) => state.route._tag === "Student" ? Opt.some({ student: state.route.student }) : Opt.none(),
    key: (state) => state.route,
    tell: tellSaves
  })
}).make({
  init: ({ query }) => ({ state: { route: routeOf(query), saves: [], saved: 0 } }),
  update: (message) => (state) => {
    switch (message._tag) {
      // The menu's links: one to the page shown is not drawn, and one drawn before is rejected.
      case "LinkFollowed":
        return menu.some((target) => Equal.equals(target, message.target)) && !shows(state, message.target)
          ? open(state, message.target)
          : reject
      case "AddressPopped": {
        const route = routeOf(message.query)
        return shows(state, route) ? reject : open(state, route)
      }
      // A save under way stays in the state until it ends: an answer to no such save is a bug, and the run dies.
      case "SaveEnded": {
        const { outcome, work } = message
        return Opt.match(Opt.filter(saveOf(state.saves, work), isSaving), {
          onNone: () => defect("A save ended while nothing was saving"),
          onSome: (save) => ({
            state: {
              ...state,
              saves: withSave(state.saves, { ...save, status: outcome }),
              saved: outcome === "Saved" ? state.saved + 1 : state.saved
            }
          })
        })
      }
    }
  },
  onEvent: { Course: (event) => event._tag === "Opened" ? opened(event) : graded(event), Student: opened },
  runCommand,
  makeModel: (state, children) => {
    const { route } = state
    return {
      title: titleOf(route),
      address: addressOf(route),
      menu: menu.map((target): Entry =>
        shows(state, target)
          ? { _tag: "Here", title: titleOf(target) }
          : { _tag: "Link", title: titleOf(target), href: hrefOf(target), follow: { _tag: "LinkFollowed", target } }
      ),
      saved: `Grades saved: ${state.saved}`,
      page: route._tag === "Course"
        ? Page.Course({ model: there(children.Course(), "a course") })
        : route._tag === "Student"
        ? Page.Student({ model: there(children.Student(), "a student") })
        : route._tag === "Courses"
        ? Page.Courses()
        : Page.NotFound()
    }
  }
})

export type State = StateOf<typeof school>

export type Model = ModelOf<typeof school>

export type Message = MessageOf<typeof school>
