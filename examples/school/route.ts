// The pages of the school, each at an address of its own, and the links between them. The courses and the students
// are known as the page loads, so an address that names none is a page of its own, and a link never goes there.
import * as Data from "effect/Data"
import * as Opt from "effect/Option"

export const courses = { algebra: "Algebra", physics: "Physics" } as const

export const students = { ada: "Ada Lovelace", alan: "Alan Turing", grace: "Grace Hopper" } as const

export type CourseId = keyof typeof courses

export type StudentId = keyof typeof students

const isCourse = (id: string): id is CourseId => Object.hasOwn(courses, id)

const isStudent = (id: string): id is StudentId => Object.hasOwn(students, id)

/** A page of the school: the courses, one course, one student, or an address that names none. */
export type Route = Data.TaggedEnum<{
  Courses: object
  Course: { course: CourseId }
  Student: { student: StudentId }
  NotFound: object
}>

export const Route = Data.taggedEnum<Route>()

/** A route that a link goes to: an address that names no page is never linked. */
export type Target = Extract<Route, { _tag: "Courses" | "Course" | "Student" }>

/**
 * The route of an address, from its whole query: no query is the courses, `?course=algebra` a course, `?student=ada`
 * a student, and any other query names no page.
 */
export const routeOf = (query: string): Route => {
  const params = [...new URLSearchParams(query)]
  if (params.length === 0) return Route.Courses()
  const [only] = params
  if (params.length !== 1 || only === undefined) return Route.NotFound()
  const [name, id] = only
  if (name === "course" && isCourse(id)) return Route.Course({ course: id })
  if (name === "student" && isStudent(id)) return Route.Student({ student: id })
  return Route.NotFound()
}

/** The address of a target, relative to the page's own. `routeOf` reads its query back. */
export const hrefOf = (target: Target): string => {
  switch (target._tag) {
    case "Courses":
      return "./"
    case "Course":
      return `?${new URLSearchParams({ course: target.course })}`
    case "Student":
      return `?${new URLSearchParams({ student: target.student })}`
  }
}

/** The address of the page of a route: none of one that names no page. */
export const addressOf = (route: Route): Opt.Option<string> =>
  route._tag === "NotFound" ? Opt.none() : Opt.some(hrefOf(route))

/** A click on a link of a page, a message of that page's own. */
export type LinkFollowed = Readonly<{ _tag: "LinkFollowed"; target: Target }>

/** A link as a view model holds it: where it goes, what it reads, and the message of its click. */
export type Link = Readonly<{ href: string; title: string; follow: LinkFollowed }>

/**
 * The link of a target, which builds its message. Exported, against the guide's advice on `Message`, because two
 * programs share it, the student's page and a piece of work: no view imports it, and each takes only the types here.
 */
export const linkTo = (target: Target, title: string): Link => ({
  href: hrefOf(target),
  title,
  follow: { _tag: "LinkFollowed", target }
})

/** What a page asks of the program, whose state the route is: to open another. */
export type Opened = Readonly<{ _tag: "Opened"; target: Target }>
