// A school's records, a page at each address. The route is the program's own state: it starts from the address the
// page was opened at, a link followed pushes the new address, and back and forward are a subscription. A page that
// loads what it shows is a child, there while the route names it, and started anew each time it opens. A link inside
// a page, even two levels down, is the page's own message, and the event it raises passes up to the program, which
// alone knows the address bar. The header counts the grades saved from the records, a subscription too: a save
// outlives the page that asked for it, whose answer a page left no longer hears.
import {
  childWhen,
  defect,
  type MessageOf,
  type ModelOf,
  program,
  reject,
  type StateOf,
  type Subscription
} from "@fgaudo/effect-tea"
import * as Channel from "effect/Channel"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as Stream from "effect/Stream"
import * as Course from "./course.ts"
import {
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
import { Address, Records } from "./services.ts"
import * as Student from "./student.ts"

export type Own = Readonly<{ route: Route; saved: number }>

/** What the program starts from: the query of the address the page was opened at. */
export type Flags = Readonly<{ query: string }>

export type OwnMessage =
  | LinkFollowed
  | Readonly<{ _tag: "AddressPopped"; query: string }>
  | Readonly<{ _tag: "GradeSaved" }>

export type Command = Data.TaggedEnum<{ PushAddress: { href: string } }>

export const Command = Data.taggedEnum<Command>()

const courseIds = Object.keys(courses) as ReadonlyArray<CourseId>

/** Where the menu goes: the courses, and each course. */
const menu: ReadonlyArray<Target> = [Route.Courses(), ...courseIds.map((course) => Route.Course({ course }))]

/** The page shown is this route: `update` and `makeModel` both ask this. */
const shows = (state: Own, route: Route): boolean => Equal.equals(route, state.route)

/** A route opened from a link, of the menu or of a page: its address is pushed. One to the page shown does nothing. */
const open = (state: Own, target: Target) =>
  shows(state, target)
    ? { state }
    : { state: { ...state, route: target }, commands: [Command.PushAddress({ href: hrefOf(target) })] }

const opened = (event: Opened) => (state: Own) => open(state, event.target)

// What the page hears for as long as it is open: a stream that ends is a defect of what provides it.
const endless = <A>(stream: Stream.Stream<A>, ended: string) =>
  Stream.toChannel(stream).pipe(Channel.flattenArray, Channel.concatWith(() => Channel.die(new Error(ended))))

// Back and forward.
const popped: Subscription<OwnMessage, Address> = Channel.unwrap(
  Effect.map(Effect.service(Address), (address) =>
    endless(address.popped, "The history of the page ended").pipe(
      Channel.map((query): OwnMessage => ({ _tag: "AddressPopped", query }))
    ))
)

// Each grade saved, whichever page asked for it.
const saved: Subscription<OwnMessage, Records> = Channel.unwrap(
  Effect.map(
    Effect.service(Records),
    (records) =>
      endless(records.saved, "The records stopped telling the grades saved").pipe(
        Channel.map((): OwnMessage => ({ _tag: "GradeSaved" }))
      )
  )
)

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
  { state: Own; message: OwnMessage; command: Command; flags: Flags; key: "popped" | "saved" }
>().withChildren({
  Course: childWhen(Course.course, {
    there: (state) => state.route._tag === "Course" ? Opt.some({ course: state.route.course }) : Opt.none()
  }),
  Student: childWhen(Student.student, {
    there: (state) => state.route._tag === "Student" ? Opt.some({ student: state.route.student }) : Opt.none()
  })
}).make({
  init: ({ query }) => ({ state: { route: routeOf(query), saved: 0 } }),
  update: (message) => (state) => {
    switch (message._tag) {
      // The menu's links: one to the page shown is not drawn, and one drawn before is rejected.
      case "LinkFollowed":
        return menu.some((target) => Equal.equals(target, message.target)) && !shows(state, message.target)
          ? open(state, message.target)
          : reject
      // The browser is already at the address: the program follows it, and pushes nothing.
      case "AddressPopped": {
        const route = routeOf(message.query)
        return shows(state, route) ? reject : { state: { ...state, route } }
      }
      case "GradeSaved":
        return { state: { ...state, saved: state.saved + 1 } }
    }
  },
  onEvent: { Course: opened, Student: opened },
  runCommand: ({ href }) =>
    Effect.flatMap(Effect.service(Address), (address) => address.push(href)).pipe(Effect.as(Opt.none())),
  subscriptions: () => ["popped", "saved"],
  listen: (key) => key === "popped" ? popped : saved,
  makeModel: (state, children) => {
    const { route } = state
    return {
      title: titleOf(route),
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
