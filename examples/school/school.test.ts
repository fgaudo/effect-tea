// The messages are built by the test: the programs' constructors are not exported. A page's are
// `{ _tag: <page>, message }`, and a piece of work's `{ _tag: 'Course', message: { _tag: 'Submission', id, message } }`.
import { InvariantDefect, ProgramDefect, reject } from "@fgaudo/effect-tea"
import { messagesSentBy } from "@fgaudo/effect-tea/snabbdom/testing"
import { applyAll, dispatchViolations, drive, type Driver, stateOf } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Exit from "effect/Exit"
import * as HashMap from "effect/HashMap"
import * as Opt from "effect/Option"
import * as Queue from "effect/Queue"
import * as Stream from "effect/Stream"
import * as fc from "fast-check"
import * as Course from "./course.ts"
import { type CourseId, courses, hrefOf, Route, routeOf, type StudentId, students, type Target } from "./route.ts"
import { Command, type Message, type Model, school, type State } from "./school.ts"
import { Address, Records } from "./services.ts"
import * as Student from "./student.ts"
import * as Work from "./submission.ts"
import { view } from "./view.ts"

const courseIds = Object.keys(courses) as ReadonlyArray<CourseId>

const studentIds = Object.keys(students) as ReadonlyArray<StudentId>

const maybe = <A>(value: fc.Arbitrary<A>): fc.Arbitrary<Opt.Option<A>> =>
  fc.oneof(fc.constant(null).map(() => Opt.none()), value.map(Opt.some))

// What may be typed: any text, the texts of a score among them.
const text = fc.oneof(fc.string({ maxLength: 4 }), fc.nat(120).map(String))

const score = fc.nat(100)

// A piece of work: editing any text, with how its last save ended, or saving, which only a score does.
const grading: fc.Arbitrary<Work.Grading> = fc.oneof(
  fc.record({ text, last: maybe(fc.constantFrom<Work.Outcome>("Saved", "Failed")) }).map(({ last, text }) =>
    Work.Grading.Editing({ text, last })
  ),
  score.map((score) => Work.Grading.Saving({ text: String(score) }))
)

// A course in each state of its load. Once loaded, each piece of work handed in is a child in the state drawn for it.
const courseState = (course: CourseId): fc.Arbitrary<Course.State> =>
  fc.oneof(
    fc.constant(null).map(() => stateOf(Course.course, { course, load: Course.Load.Loading() })),
    fc.constant(null).map(() => stateOf(Course.course, { course, load: Course.Load.Failed() })),
    fc.uniqueArray(fc.record({ student: fc.constantFrom(...studentIds), score: maybe(score), grading }), {
      selector: (work) => work.student,
      maxLength: 3
    }).map((works) =>
      stateOf(Course.course, {
        course,
        load: Course.Load.Loaded({ submissions: works.map(({ score, student }) => ({ student, score })) })
      }, { Submission: works.map(({ grading, student }) => [student, { course, student, grading }] as const) })
    )
  )

// A student's grades in each state of their load: at most one grade a course.
const studentLoad: fc.Arbitrary<Student.Load> = fc.oneof(
  fc.constant(null).map(() => Student.Load.Loading()),
  fc.constant(null).map(() => Student.Load.Failed()),
  fc.uniqueArray(fc.record({ course: fc.constantFrom(...courseIds), score }), { selector: (grade) => grade.course })
    .map((grades) => Student.Load.Loaded({ grades }))
)

// Any valid state, made anew on each draw: a page of each route, with the page that the route names in any state.
const states = (): fc.Arbitrary<State> =>
  fc.oneof(
    fc.record({ found: fc.boolean(), saved: fc.nat() }).map(({ found, saved }) =>
      stateOf(school, { route: found ? Route.Courses() : Route.NotFound(), saved })
    ),
    fc.constantFrom(...courseIds).chain((course) =>
      fc.record({ saved: fc.nat(), page: courseState(course) }).map(({ page, saved }) =>
        stateOf(school, { route: Route.Course({ course }), saved }, { Course: page })
      )
    ),
    fc.constantFrom(...studentIds).chain((student) =>
      fc.record({ saved: fc.nat(), load: studentLoad }).map(({ load, saved }) =>
        stateOf(school, { route: Route.Student({ student }), saved }, { Student: { student, load } })
      )
    )
  )

const state = states()

const inWork = (student: StudentId, message: Work.Message): Message => ({
  _tag: "Course",
  message: { _tag: "Submission", id: student, message }
})

const inCourse = (message: Course.Message) => ({ _tag: "Course", message }) as const

const inStudent = (message: Student.Message) => ({ _tag: "Student", message }) as const

// What each model holds, in the order the view draws it, with what is typed filled with the text given. A child's
// reader returns its messages as the child receives them, and its parent's wraps them as the parent receives them.
const workMessagesOf = (model: Work.Model, text: string): ReadonlyArray<Work.Message> => [
  model.student.follow,
  ...Opt.toArray(model.typed).map((typed) => ({ ...typed, value: text })),
  ...Opt.toArray(model.save)
]

const courseMessagesOf = ({ work }: Course.Model, text: string): ReadonlyArray<Course.Message> => {
  if (work._tag === "Loading") return []
  if (work._tag === "Failed") return [work.retry]
  return work.submissions.flatMap(({ model, student }) =>
    workMessagesOf(model, text).map((message): Course.Message => ({ _tag: "Submission", id: student, message }))
  )
}

const studentMessagesOf = ({ grades }: Student.Model): ReadonlyArray<Student.Message> => {
  if (grades._tag === "Loading" || grades._tag === "NoGrades") return []
  if (grades._tag === "Failed") return [grades.retry]
  return grades.grades.map((grade) => grade.course.follow)
}

// The menu's links, then the page's controls.
const messagesOf = (model: Model, text: string): ReadonlyArray<Message> => [
  ...model.menu.flatMap((entry) => entry._tag === "Link" ? [entry.follow] : []),
  ...((): ReadonlyArray<Message> => {
    const { page } = model
    switch (page._tag) {
      case "Courses":
      case "NotFound":
        return []
      case "Course":
        return courseMessagesOf(page.model, text).map(inCourse)
      case "Student":
        return studentMessagesOf(page.model).map(inStudent)
    }
  })()
]

/** The texts that the model shows in its fields, which a text typed differs from. */
const textsOf = ({ page }: Model): ReadonlyArray<string> =>
  page._tag === "Course" && page.model.work._tag === "Loaded"
    ? page.model.work.submissions.map(({ model }) => model.text)
    : []

const followed = (target: Target) => ({ _tag: "LinkFollowed", target }) as const

const targets: ReadonlyArray<Target> = [
  Route.Courses(),
  ...courseIds.map((course) => Route.Course({ course })),
  ...studentIds.map((student) => Route.Student({ student }))
]

// What a user could ask of a piece of work, a tag at a time: not the answers of its save, which only its command
// sends. What is typed is the text given, as the reader fills it.
const workMessages = (text: string): ReadonlyArray<Work.Message> =>
  Object.values(
    {
      LinkFollowed: targets.map(followed),
      ScoreTyped: [{ _tag: "ScoreTyped", value: text }],
      SaveClicked: [{ _tag: "SaveClicked" }],
      SaveSucceeded: [],
      SaveFailed: []
    } satisfies { [Tag in Work.Message["_tag"]]: ReadonlyArray<Extract<Work.Message, { _tag: Tag }>> }
  ).flat()

// Of a course: Retry, and what a user could ask of each piece of work. Not the answers of its load.
const courseMessages = (text: string): ReadonlyArray<Course.Message> =>
  Object.values(
    {
      SubmissionsLoaded: [],
      LoadFailed: [],
      RetryClicked: [{ _tag: "RetryClicked" }],
      Submission: studentIds.flatMap((id) =>
        workMessages(text).map((message) => ({ _tag: "Submission", id, message }) as const)
      )
    } satisfies { [Tag in Course.Message["_tag"]]: ReadonlyArray<Extract<Course.Message, { _tag: Tag }>> }
  ).flat()

// Of a student: its links and Retry. Not the answers of its load.
const studentMessages: ReadonlyArray<Student.Message> = Object.values(
  {
    LinkFollowed: targets.map(followed),
    GradesLoaded: [],
    LoadFailed: [],
    RetryClicked: [{ _tag: "RetryClicked" }]
  } satisfies { [Tag in Student.Message["_tag"]]: ReadonlyArray<Extract<Student.Message, { _tag: Tag }>> }
).flat()

// What a user could ask of the program: a new page, or a new message of one, does not compile here until the test
// says what a user could ask with it. Not an address popped, which only the history sends, nor a grade saved, which
// only the records tell.
const userMessages = (text: string): ReadonlyArray<Message> =>
  Object.values(
    {
      LinkFollowed: targets.map(followed),
      AddressPopped: [],
      GradeSaved: [],
      Course: courseMessages(text).map(inCourse),
      Student: studentMessages.map(inStudent)
    } satisfies { [Tag in Message["_tag"]]: ReadonlyArray<Extract<Message, { _tag: Tag }>> }
  ).flat()

// A plain click of the main button, as the browser reports it.
const plainClick = { button: 0, preventDefault: () => undefined }

/** What a state holds, without the numbers of the instances: the program's own, and the state of each page and work. */
const pagesOf = (state: State) => ({
  own: state.own,
  course: Opt.map(state.children.Course, ({ state }) => ({
    own: state.own,
    works: [...HashMap.toValues(state.children.Submission)].map((work) => work.state)
  })),
  student: Opt.map(state.children.Student, ({ state }) => state)
})

/** The model of a student's work, where the page shows the course loaded. */
const workOf = (model: Model, student: StudentId): Opt.Option<Work.Model> =>
  model.page._tag === "Course" && model.page.model.work._tag === "Loaded"
    ? Opt.fromNullishOr(model.page.model.work.submissions.find((each) => each.student === student)?.model)
    : Opt.none()

const algebra: Target = Route.Course({ course: "algebra" })

// The algebra page, loaded, each piece of work in the state given for it.
const atAlgebra = (works: ReadonlyArray<readonly [StudentId, Work.Grading]>, saved = 0): State =>
  stateOf(school, { route: algebra, saved }, {
    Course: stateOf(Course.course, {
      course: "algebra",
      load: Course.Load.Loaded({ submissions: works.map(([student]) => ({ student, score: Opt.none() })) })
    }, { Submission: works.map(([student, grading]) => [student, { course: "algebra", student, grading }] as const) })
  })

const atCourse = (load: Course.Load): State =>
  stateOf(school, { route: algebra, saved: 0 }, { Course: stateOf(Course.course, { course: "algebra", load }) })

const atStudent = (load: Student.Load): State =>
  stateOf(school, { route: Route.Student({ student: "ada" }), saved: 0 }, { Student: { student: "ada", load } })

const editing = (text: string, last: Opt.Option<Work.Outcome> = Opt.none()) => Work.Grading.Editing({ text, last })

const work = (student: StudentId, grading: Work.Grading): Work.State => ({ course: "algebra", student, grading })

describe("school", () => {
  describe("the address", () => {
    test("the page starts on the route of the address it is opened at", () => {
      const routeAt = (query: string) => school.init({ query }).state.own.route
      expect(routeAt("")).toEqual(Route.Courses())
      expect(routeAt("?course=algebra")).toEqual(Route.Course({ course: "algebra" }))
      expect(routeAt("?student=ada")).toEqual(Route.Student({ student: "ada" }))
      expect(routeAt("?course=history")).toEqual(Route.NotFound())
      expect(routeAt("?course=algebra&student=ada")).toEqual(Route.NotFound())
    })

    test("the address of each target, resolved from the page's own, gives the target back", () => {
      for (const target of targets) {
        const { search } = new URL(hrefOf(target), "https://example.test/examples/school/?student=ada")
        expect(routeOf(search)).toEqual(target)
      }
    })
  })

  describe("the program", () => {
    test("a course of the menu opens, loads its work, and pushes its address", () => {
      const from = stateOf(school, { route: Route.Courses(), saved: 0 })
      expect(applyAll(school.update, [followed(Route.Course({ course: "physics" }))], from)).toEqual({
        state: stateOf(school, { route: Route.Course({ course: "physics" }), saved: 0 }),
        commands: [
          Command.PushAddress({ href: "?course=physics" }),
          { _tag: "Course", instance: 1, command: Course.Command.LoadSubmissions({ course: "physics" }) }
        ],
        events: []
      })
    })

    test("a link of the menu to the page shown, or to a target that the menu does not hold, is rejected", () => {
      const from = stateOf(school, { route: Route.Courses(), saved: 0 })
      expect(school.update(followed(Route.Courses()))(from)).toBe(reject)
      expect(school.update(followed(Route.Student({ student: "ada" })))(from)).toBe(reject)
    })

    test("an address popped goes to its page, and pushes nothing; one of the page shown is rejected", () => {
      const popped = (query: string): Message => ({ _tag: "AddressPopped", query })
      const from = stateOf(school, { route: Route.Courses(), saved: 0 })
      expect(applyAll(school.update, [popped("?student=grace")], from)).toEqual({
        state: stateOf(school, { route: Route.Student({ student: "grace" }), saved: 0 }),
        commands: [{ _tag: "Student", instance: 1, command: Student.Command.LoadGrades({ student: "grace" }) }],
        events: []
      })
      expect(school.update(popped(""))(from)).toBe(reject)
    })

    test("a grade saved, as the records tell it, is counted on any page", () => {
      const from = stateOf(school, { route: Route.NotFound(), saved: 2 })
      expect(applyAll(school.update, [{ _tag: "GradeSaved" }], from)).toEqual({
        state: stateOf(school, { route: Route.NotFound(), saved: 3 }),
        commands: [],
        events: []
      })
      expect(school.makeModel(stateOf(school, { route: Route.NotFound(), saved: 3 })).saved).toBe("Grades saved: 3")
    })
  })

  describe("a course", () => {
    test("its work loaded is a piece of work for each student, starting from the grade it has", () => {
      const submissions = [{ student: "ada", score: Opt.some(92) }, { student: "alan", score: Opt.none() }] as const
      const { commands, events, state } = applyAll(
        school.update,
        [inCourse({ _tag: "SubmissionsLoaded", submissions })],
        atCourse(Course.Load.Loading())
      )
      expect({ pages: pagesOf(state), commands, events }).toEqual({
        pages: {
          own: { route: algebra, saved: 0 },
          course: Opt.some({
            own: { course: "algebra", load: Course.Load.Loaded({ submissions }) },
            works: [work("ada", editing("92")), work("alan", editing(""))]
          }),
          student: Opt.none()
        },
        commands: [],
        events: []
      })
    })

    test("a load that fails shows the failure", () => {
      const { commands, events, state } = applyAll(
        school.update,
        [inCourse({ _tag: "LoadFailed" })],
        atCourse(Course.Load.Loading())
      )
      expect({ course: pagesOf(state).course, commands, events }).toEqual({
        course: Opt.some({ own: { course: "algebra", load: Course.Load.Failed() }, works: [] }),
        commands: [],
        events: []
      })
    })

    test("Retry loads the work again, and only after a failure", () => {
      const { commands, events, state } = applyAll(
        school.update,
        [inCourse({ _tag: "RetryClicked" })],
        atCourse(Course.Load.Failed())
      )
      expect({ course: pagesOf(state).course, commands, events }).toEqual({
        course: Opt.some({ own: { course: "algebra", load: Course.Load.Loading() }, works: [] }),
        commands: [{ _tag: "Course", instance: 1, command: Course.Command.LoadSubmissions({ course: "algebra" }) }],
        events: []
      })
      expect(school.update(inCourse({ _tag: "RetryClicked" }))(atCourse(Course.Load.Loading()))).toBe(reject)
    })
  })

  describe("a student", () => {
    test("the grades loaded are shown, each linking to its course", () => {
      const grades = [{ course: "algebra", score: 92 }] as const
      const { commands, events, state } = applyAll(
        school.update,
        [inStudent({ _tag: "GradesLoaded", grades })],
        atStudent(Student.Load.Loading())
      )
      expect({ student: pagesOf(state).student, commands, events }).toEqual({
        student: Opt.some({ student: "ada", load: Student.Load.Loaded({ grades }) }),
        commands: [],
        events: []
      })
      expect(school.makeModel(state).page).toMatchObject({
        model: { grades: { _tag: "Graded", grades: [{ course: { href: "?course=algebra", title: "Algebra" } }] } }
      })
    })

    test("no grade loaded is shown as none yet", () => {
      const page = school.makeModel(atStudent(Student.Load.Loaded({ grades: [] }))).page
      expect(page._tag === "Student" ? page.model.grades._tag : page._tag).toBe("NoGrades")
    })

    test("a load that fails shows the failure", () => {
      const { commands, events, state } = applyAll(
        school.update,
        [inStudent({ _tag: "LoadFailed" })],
        atStudent(Student.Load.Loading())
      )
      expect({ student: pagesOf(state).student, commands, events }).toEqual({
        student: Opt.some({ student: "ada", load: Student.Load.Failed() }),
        commands: [],
        events: []
      })
    })

    test("Retry loads the grades again, and only after a failure", () => {
      const { commands, events, state } = applyAll(
        school.update,
        [inStudent({ _tag: "RetryClicked" })],
        atStudent(Student.Load.Failed())
      )
      expect({ student: pagesOf(state).student, commands, events }).toEqual({
        student: Opt.some({ student: "ada", load: Student.Load.Loading() }),
        commands: [{ _tag: "Student", instance: 1, command: Student.Command.LoadGrades({ student: "ada" }) }],
        events: []
      })
      expect(school.update(inStudent({ _tag: "RetryClicked" }))(atStudent(Student.Load.Loading()))).toBe(reject)
    })

    test("the link of a grade opens its course; a course with no grade is not linked", () => {
      const from = atStudent(Student.Load.Loaded({ grades: [{ course: "algebra", score: 92 }] }))
      const { commands, events, state } = applyAll(school.update, [inStudent(followed(algebra))], from)
      expect({ pages: pagesOf(state), commands, events }).toEqual({
        pages: {
          own: { route: algebra, saved: 0 },
          course: Opt.some({ own: { course: "algebra", load: Course.Load.Loading() }, works: [] }),
          student: Opt.none()
        },
        commands: [
          Command.PushAddress({ href: "?course=algebra" }),
          { _tag: "Course", instance: 2, command: Course.Command.LoadSubmissions({ course: "algebra" }) }
        ],
        events: []
      })
      expect(school.update(inStudent(followed(Route.Course({ course: "physics" }))))(from)).toBe(reject)
    })
  })

  describe("a piece of work", () => {
    test("its link, two levels down, opens the student's page and pushes its address", () => {
      const { commands, events, state } = applyAll(
        school.update,
        [inWork("alan", followed(Route.Student({ student: "alan" })))],
        atAlgebra([["alan", editing("87")]], 1)
      )
      expect({ pages: pagesOf(state), commands, events }).toEqual({
        pages: {
          own: { route: Route.Student({ student: "alan" }), saved: 1 },
          course: Opt.none(),
          student: Opt.some({ student: "alan", load: Student.Load.Loading() })
        },
        commands: [
          Command.PushAddress({ href: "?student=alan" }),
          { _tag: "Student", instance: 2, command: Student.Command.LoadGrades({ student: "alan" }) }
        ],
        events: []
      })
      expect(
        school.update(inWork("alan", followed(Route.Student({ student: "ada" }))))(atAlgebra([["alan", editing("")]]))
      )
        .toBe(reject)
    })

    test("what is typed is the text, and clears how the last save ended; nothing is typed while saving", () => {
      const { commands, events, state } = applyAll(
        school.update,
        [inWork("alan", { _tag: "ScoreTyped", value: "88" })],
        atAlgebra([["alan", editing("87", Opt.some("Saved"))]])
      )
      expect({ course: pagesOf(state).course, commands, events }).toEqual({
        course: Opt.some({
          own: {
            course: "algebra",
            load: Course.Load.Loaded({ submissions: [{ student: "alan", score: Opt.none() }] })
          },
          works: [work("alan", editing("88"))]
        }),
        commands: [],
        events: []
      })
      expect(
        school.update(inWork("alan", { _tag: "ScoreTyped", value: "88" }))(
          atAlgebra([["alan", Work.Grading.Saving({ text: "87" })]])
        )
      ).toBe(reject)
    })

    test("Save saves a score, and only a score, once", () => {
      const { commands, events, state } = applyAll(
        school.update,
        [inWork("alan", { _tag: "SaveClicked" })],
        atAlgebra([["ada", editing("")], ["alan", editing("87")]])
      )
      expect({ works: Opt.map(pagesOf(state).course, (course) => course.works), commands, events }).toEqual({
        works: Opt.some([work("ada", editing("")), work("alan", Work.Grading.Saving({ text: "87" }))]),
        commands: [{
          _tag: "Course",
          instance: 1,
          command: {
            _tag: "Submission",
            id: "alan",
            instance: 2,
            command: Work.Command.Save({ course: "algebra", student: "alan", score: 87 })
          }
        }],
        events: []
      })
      expect(school.update(inWork("alan", { _tag: "SaveClicked" }))(atAlgebra([["alan", editing("101")]])))
        .toBe(reject)
      expect(school.update(inWork("alan", { _tag: "SaveClicked" }))(state)).toBe(reject)
    })

    // The count of the header is the records', not the page's: a save answered is shown on its page alone.
    test("a save that succeeds shows the score saved, and leaves the count to the records", () => {
      const { commands, events, state } = applyAll(
        school.update,
        [inWork("alan", { _tag: "SaveSucceeded", score: 87 })],
        atAlgebra([["alan", Work.Grading.Saving({ text: "087" })]], 1)
      )
      expect({ pages: pagesOf(state), commands, events }).toEqual({
        pages: {
          own: { route: algebra, saved: 1 },
          course: Opt.some({
            own: {
              course: "algebra",
              load: Course.Load.Loaded({ submissions: [{ student: "alan", score: Opt.none() }] })
            },
            works: [work("alan", editing("87", Opt.some("Saved")))]
          }),
          student: Opt.none()
        },
        commands: [],
        events: []
      })
    })

    test("a save that fails keeps the text, to save it again", () => {
      const { commands, events, state } = applyAll(
        school.update,
        [inWork("alan", { _tag: "SaveFailed" })],
        atAlgebra([["alan", Work.Grading.Saving({ text: "87" })]])
      )
      expect({ works: Opt.map(pagesOf(state).course, (course) => course.works), commands, events }).toEqual({
        works: Opt.some([work("alan", editing("87", Opt.some("Failed")))]),
        commands: [],
        events: []
      })
    })
  })

  // An answer arrives only while its page waits for it: anywhere else it cannot arrive, and the run dies.
  describe("the defects", () => {
    test("dies on the work loaded, or failing to load, while nothing was loading", () => {
      for (const load of [Course.Load.Failed(), Course.Load.Loaded({ submissions: [] })]) {
        const state = stateOf(Course.course, { course: "algebra", load })
        expect(() => Course.course.update({ _tag: "SubmissionsLoaded", submissions: [] })(state)).toThrow(
          InvariantDefect
        )
        expect(() => Course.course.update({ _tag: "LoadFailed" })(state)).toThrow(InvariantDefect)
      }
    })

    test("dies on the grades loaded, or failing to load, while nothing was loading", () => {
      for (const load of [Student.Load.Failed(), Student.Load.Loaded({ grades: [] })]) {
        const state = { student: "ada", load } as const
        expect(() => Student.student.update({ _tag: "GradesLoaded", grades: [] })(state)).toThrow(InvariantDefect)
        expect(() => Student.student.update({ _tag: "LoadFailed" })(state)).toThrow(InvariantDefect)
      }
    })

    test("dies on a grade saved, or failing to save, while nothing was saving", () => {
      const state = work("ada", editing("90"))
      expect(() => Work.submission.update({ _tag: "SaveSucceeded", score: 90 })(state)).toThrow(InvariantDefect)
      expect(() => Work.submission.update({ _tag: "SaveFailed" })(state)).toThrow(InvariantDefect)
    })

    // The history and the saves are heard for as long as the page is open: a stream that ends is a broken service.
    test("dies when the history of the page, or the saves of the records, end", async () => {
      const diedOf = async (popped: Stream.Stream<string>, saved: Stream.Stream<void>) => {
        const exit = await Effect.runPromiseExit(
          drive(school, () => Effect.never, { flags: { query: "" } }).pipe(
            Effect.provideService(Address, Address.of({ push: () => Effect.void, popped })),
            Effect.provideService(
              Records,
              Records.of({
                submissions: () => Effect.never,
                grades: () => Effect.never,
                grade: () => Effect.never,
                saved
              })
            )
          )
        )
        const died = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
        return died instanceof ProgramDefect ? { key: died.key, cause: died.cause } : died
      }
      expect(await diedOf(Stream.empty, Stream.never)).toEqual({
        key: "popped",
        cause: new Error("The history of the page ended")
      })
      expect(await diedOf(Stream.never, Stream.empty)).toEqual({
        key: "saved",
        cause: new Error("The records stopped telling the grades saved")
      })
    })
  })

  // What is typed is filled with a text drawn, other than any the model shows, as the guide's "Testing" says.
  test("the model holds what update accepts, all of it, and each acts once when sent twice", () => {
    fc.assert(fc.property(state, text, (before, typed) => {
      const model = school.makeModel(before)
      fc.pre(!textsOf(model).includes(typed))
      expect(dispatchViolations(school.update, {
        state: before,
        held: messagesOf(model, typed),
        candidates: userMessages(typed)
      })).toEqual([])
    }))
  })

  // The view draws what its model holds, and leaves to the browser a click that opens a link elsewhere:
  // `messagesSentBy` finds what it sends without a DOM, and the test compares it with the reader.
  test("the view sends what its model holds", () => {
    fc.assert(fc.property(state, text, (before, typed) => {
      const model = school.makeModel(before)
      expect(messagesSentBy<Model, Message>(view, model, () => ({ event: plainClick, element: { value: typed } })))
        .toEqual(messagesOf(model, typed))
    }))
  })

  // Two equal states built apart, by the same seed drawn twice, give two equal models, which a function in a model
  // would break, being made anew by each `makeModel`.
  test("the model is data: equal states, built apart, have equal models", () => {
    fc.assert(fc.property(fc.integer(), (seed) => {
      const [one] = fc.sample(states(), { seed, numRuns: 1 })
      const [other] = fc.sample(states(), { seed, numRuns: 1 })
      if (one === undefined || other === undefined) throw new Error("nothing sampled")
      expect(one).not.toBe(other)
      expect(Equal.equals(school.makeModel(one), school.makeModel(other))).toBe(true)
    }))
  })

  test("the school listens to the history and to the saves, on every page, and its pages to nothing", () => {
    fc.assert(fc.property(state, (before) => {
      expect(school.subscriptions(before)).toEqual(["popped", "saved"])
    }))
  })

  // As it runs, with a history and records of the test's: a teacher grades a piece of work, the header counts it,
  // the student's page shows it, and back opens the course again, loaded anew.
  test("a teacher grades Alan, opens his page, and goes back to the course", async () => {
    const heard = await Effect.runPromise(Effect.gen(function*() {
      const pushed = yield* Queue.unbounded<string>()
      const popped = yield* Queue.unbounded<string>()
      const saves = yield* Queue.unbounded<void>()
      const scores = new Map<StudentId, number>()
      const address = Address.of({
        push: (href) => Effect.asVoid(Queue.offer(pushed, href)),
        popped: Stream.fromQueue(popped)
      })
      const records = Records.of({
        submissions: () =>
          Effect.succeed((["ada", "alan"] as const).map((student) => ({
            student,
            score: Opt.fromNullishOr(scores.get(student))
          }))),
        grades: (student) =>
          Effect.succeed(
            Opt.toArray(Opt.fromNullishOr(scores.get(student))).map((score) => ({
              course: "algebra" as const,
              score
            }))
          ),
        grade: (_, student, score) =>
          Effect.sync(() => void scores.set(student, score)).pipe(Effect.andThen(Queue.offer(saves, undefined))),
        saved: Stream.fromQueue(saves)
      })
      return yield* drive(
        school,
        Effect.fnUntraced(function*(driver) {
          yield* driver.send((model) =>
            Opt.flatMap(
              workOf(model, "alan"),
              (alan) => Opt.map(alan.typed, (typed) => inWork("alan", { ...typed, value: "87" }))
            )
          )
          yield* driver.send((model) =>
            Opt.flatMap(workOf(model, "alan"), (alan) => Opt.map(alan.save, (save) => inWork("alan", save)))
          )
          const counted = yield* driver.waitFor((model) =>
            model.saved === "Grades saved: 1" ? Opt.some(model.saved) : Opt.none()
          )
          yield* driver.send((model) => Opt.map(workOf(model, "alan"), (alan) => inWork("alan", alan.student.follow)))
          const href = yield* Queue.take(pushed)
          const grades = yield* driver.waitFor((model) =>
            model.page._tag === "Student" && model.page.model.grades._tag === "Graded"
              ? Opt.some(model.page.model.grades.grades.map((grade) => `${grade.course.title} ${grade.score}`))
              : Opt.none()
          )
          yield* Queue.offer(popped, "?course=algebra")
          const back = yield* driver.waitFor((model) => Opt.map(workOf(model, "alan"), (alan) => alan.text))
          return { counted, href, grades, back }
        }),
        { flags: { query: "?course=algebra" } }
      ).pipe(Effect.provideService(Address, address), Effect.provideService(Records, records))
    }))
    expect(heard).toEqual({ counted: "Grades saved: 1", href: "?student=alan", grades: ["Algebra 87"], back: "87" })
  })

  // The page that asked for a save is gone before the save ends: its answer is rejected, and the records still tell
  // the header that a grade was saved.
  test("a grade whose page was left while it saved is counted", async () => {
    const counted = await Effect.runPromise(Effect.gen(function*() {
      const saving = yield* Deferred.make<void>()
      const saves = yield* Queue.unbounded<void>()
      const address = Address.of({ push: () => Effect.void, popped: Stream.never })
      const records = Records.of({
        submissions: () => Effect.succeed([{ student: "alan", score: Opt.none() }]),
        grades: () => Effect.succeed([]),
        grade: () => Deferred.await(saving).pipe(Effect.andThen(Queue.offer(saves, undefined))),
        saved: Stream.fromQueue(saves)
      })
      return yield* drive(
        school,
        Effect.fnUntraced(function*(driver) {
          yield* driver.send((model) =>
            Opt.flatMap(
              workOf(model, "alan"),
              (alan) => Opt.map(alan.typed, (typed) => inWork("alan", { ...typed, value: "87" }))
            )
          )
          yield* driver.send((model) =>
            Opt.flatMap(workOf(model, "alan"), (alan) => Opt.map(alan.save, (save) => inWork("alan", save)))
          )
          yield* driver.send((model) => Opt.map(workOf(model, "alan"), (alan) => inWork("alan", alan.student.follow)))
          yield* Deferred.succeed(saving, undefined)
          return yield* driver.waitFor((model) =>
            model.page._tag === "Student" && model.saved === "Grades saved: 1" ? Opt.some(model.saved) : Opt.none()
          )
        }),
        { flags: { query: "?course=algebra" } }
      ).pipe(Effect.provideService(Address, address), Effect.provideService(Records, records))
    }))
    expect(counted).toBe("Grades saved: 1")
  })

  // A teacher types a score for Alan and saves it, from the course's page.
  const saves = Effect.fnUntraced(function*(driver: Driver<Model, Message>, value: string) {
    yield* driver.send((model) =>
      Opt.flatMap(workOf(model, "alan"), (alan) => Opt.map(alan.typed, (typed) => inWork("alan", { ...typed, value })))
    )
    yield* driver.send((model) =>
      Opt.flatMap(workOf(model, "alan"), (alan) => Opt.map(alan.save, (save) => inWork("alan", save)))
    )
  })

  // Leaves the course for the list of courses, and opens it again, until its work is there.
  const reopened = Effect.fnUntraced(function*(driver: Driver<Model, Message>) {
    yield* driver.send((model) => model.page._tag === "Course" ? Opt.some(followed(Route.Courses())) : Opt.none())
    yield* driver.send((model) => model.page._tag === "Courses" ? Opt.some(followed(algebra)) : Opt.none())
    yield* driver.waitFor((model) => workOf(model, "alan"))
  })

  // Records whose saves each end when the test says so, by their score. A load answers at once with what is saved.
  const heldRecords = Effect.fnUntraced(function*(held: Readonly<Record<number, Deferred.Deferred<void>>>) {
    const told = yield* Queue.unbounded<void>()
    const kept = { score: Opt.none<number>() }
    const records = Records.of({
      submissions: () => Effect.sync(() => [{ student: "alan", score: kept.score }]),
      grades: () => Effect.succeed([]),
      grade: (_course, _student, score) =>
        (held[score] === undefined ? Effect.void : Deferred.await(held[score])).pipe(
          Effect.andThen(Effect.sync(() => {
            kept.score = Opt.some(score)
          })),
          Effect.andThen(Queue.offer(told, undefined))
        ),
      saved: Stream.fromQueue(told)
    })
    return { kept, records }
  })

  const quiet = Address.of({ push: () => Effect.void, popped: Stream.never })

  test.failing("a course opened again while a grade saves shows the grade once it is saved", async () => {
    const shown = await Effect.runPromise(Effect.gen(function*() {
      const saving = yield* Deferred.make<void>()
      const { records } = yield* heldRecords({ 87: saving })
      return yield* drive(
        school,
        Effect.fnUntraced(function*(driver) {
          yield* saves(driver, "87")
          yield* reopened(driver)
          yield* Deferred.succeed(saving, undefined)
          yield* driver.waitFor((model) => model.saved === "Grades saved: 1" ? Opt.some(model.saved) : Opt.none())
          // The clock bounds only a wait that never ends: a page that hears of the save may load its work again.
          yield* driver.waitFor((model) => Opt.filter(workOf(model, "alan"), (alan) => alan.text === "87")).pipe(
            Effect.timeoutOption("300 millis")
          )
          return Opt.map(workOf(yield* driver.model, "alan"), (alan) => alan.text)
        }),
        { flags: { query: "?course=algebra" } }
      ).pipe(Effect.provideService(Address, quiet), Effect.provideService(Records, records))
    }))
    expect(shown).toEqual(Opt.some("87"))
  })

  test.failing("a grade the page says is saved is not undone by an older save of the page left", async () => {
    const { kept, shown } = await Effect.runPromise(Effect.gen(function*() {
      const older = yield* Deferred.make<void>()
      const { kept, records } = yield* heldRecords({ 87: older })
      const shown = yield* drive(
        school,
        Effect.fnUntraced(function*(driver) {
          yield* saves(driver, "87")
          yield* reopened(driver)
          yield* saves(driver, "90")
          yield* driver.waitFor((model) => Opt.filter(workOf(model, "alan"), (alan) => alan.status === "Saved"))
          yield* Deferred.succeed(older, undefined)
          yield* driver.waitFor((model) => model.saved === "Grades saved: 2" ? Opt.some(model.saved) : Opt.none())
          return Opt.map(workOf(yield* driver.model, "alan"), ({ status, text }) => ({ status, text }))
        }),
        { flags: { query: "?course=algebra" } }
      ).pipe(Effect.provideService(Address, quiet), Effect.provideService(Records, records))
      return { kept: kept.score, shown }
    }))
    expect(shown).toEqual(Opt.some({ status: "Saved", text: "90" }))
    expect(kept).toEqual(Opt.some(90))
  })

  test.failing("a link followed right after a back leaves the page and the address the same", async () => {
    const { address, title } = await Effect.runPromise(Effect.gen(function*() {
      const popped = yield* Queue.unbounded<string>()
      const listening = yield* Deferred.make<void>()
      const browser = { query: "?student=alan" }
      const address = Address.of({
        push: (href) =>
          Effect.sync(() => {
            browser.query = href
          }),
        popped: Stream.unwrap(Effect.as(Deferred.succeed(listening, undefined), Stream.fromQueue(popped)))
      })
      const { records } = yield* heldRecords({})
      const title = yield* drive(
        school,
        Effect.fnUntraced(function*(driver) {
          yield* Deferred.await(listening)
          // Two events of the browser, one after the other: a back, as `main.ts` hears it, and a click on the menu.
          yield* Effect.sync(() => {
            browser.query = "?course=algebra"
            Queue.offerUnsafe(popped, browser.query)
            driver.dispatch(followed(Route.Courses()))
          })
          // A window in which both are applied, and the address pushed: whichever wins, the page and the address agree.
          yield* Effect.sleep("50 millis")
          return (yield* driver.model).title
        }),
        { flags: { query: "?student=alan" } }
      ).pipe(Effect.provideService(Address, address), Effect.provideService(Records, records))
      return { address: browser.query, title }
    }))
    const route = routeOf(address)
    expect(title).toBe(route._tag === "Course" ? courses[route.course] : "Courses")
  })
})
