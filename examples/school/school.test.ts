// The messages are built by the test: the programs' constructors are not exported. A page's are
// `{ _tag: <page>, message }`, and a piece of work's `{ _tag: 'Course', message: { _tag: 'Submission', id, message } }`.
import { InvariantDefect, type KeyOf, reject, standalone, start } from "@fgaudo/effect-tea"
import { applyAll, dispatchViolations, drive, type Driver, stateOf } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Arr from "effect/Array"
import * as Channel from "effect/Channel"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as Opt from "effect/Option"
import * as fc from "fast-check"
import { inPage, using } from "../page.test_dom.ts"
import { type AddressBar, bindAddress } from "./address.ts"
import * as Course from "./course.ts"
import { type CourseId, courses, hrefOf, Route, routeOf, type StudentId, students, type Target } from "./route.ts"
import type { Outcome, Save, Saves } from "./save.ts"
import { Command, type Message, school, type State, type ViewModel } from "./school.ts"
import { Records, RecordsError } from "./services.ts"
import * as Student from "./student.ts"
import * as Work from "./submission.ts"
import { view } from "./view.tsx"

type Key = KeyOf<typeof school>

/** A load or a save of the program, which gives the messages that it sends. */
type Making = Effect.Effect<ReadonlyArray<Message>, never, Records>

const courseIds = Object.keys(courses) as ReadonlyArray<CourseId>

const studentIds = Object.keys(students) as ReadonlyArray<StudentId>

const editing = (text: string, last: Opt.Option<Outcome> = Opt.none()) => Work.Grading.Editing({ text, last })

const maybe = <A>(value: fc.Arbitrary<A>): fc.Arbitrary<Opt.Option<A>> =>
  fc.oneof(fc.constant(null).map(() => Opt.none()), value.map(Opt.some))

// What may be typed: any text, the texts of a score among them.
const text = fc.oneof(fc.string({ maxLength: 4 }), fc.nat(120).map(String))

const score = fc.nat(100)

// What is typed in a piece of work, if anything, with its save where the school keeps one: nothing is typed while one is
// under way.
const graded: fc.Arbitrary<Readonly<{ typed: Opt.Option<string>; save: Opt.Option<Pick<Save, "score" | "status">> }>> =
  fc.oneof(
    maybe(text).map((typed) => ({ typed, save: Opt.none() })),
    score.map((score) => ({ typed: Opt.none(), save: Opt.some({ score, status: "Saving" as const }) })),
    fc.record({ score, status: fc.constantFrom<Outcome>("Saved", "Failed"), typed: maybe(text) }).map((
      { score, status, typed }
    ) => ({ typed, save: Opt.some({ score, status }) }))
  )

// A course in each state of its load, with the saves it reads. Once loaded, each piece of work handed in is a child
// in the state drawn for it.
const courseState = (course: CourseId): fc.Arbitrary<Readonly<{ page: Course.State; saves: Saves }>> =>
  fc.uniqueArray(fc.record({ student: fc.constantFrom(...studentIds), score: maybe(score), graded }), {
    selector: (work) => work.student,
    maxLength: 3
  }).chain((works) => {
    const saves = works.flatMap(({ graded, student }) =>
      Opt.toArray(graded.save).map((save): Save => ({ ...save, course, student }))
    )
    return fc.constantFrom<Course.Load["_tag"]>("Loading", "Failed", "Loaded").map((load) => ({
      saves,
      page: load === "Loaded"
        ? stateOf(standalone(Course.course), {
          input: saves,
          state: {
            course,
            load: Course.Load.Loaded({ submissions: works.map(({ score, student }) => ({ student, score })) })
          }
        }, {
          Submission: works.map(({ graded, score, student }) =>
            [student, { course, student, score, typed: graded.typed }] as const
          )
        }).state
        : stateOf(standalone(Course.course), { input: saves, state: { course, load: { _tag: load } } }).state
    }))
  })

// A student's grades in each state of their load, at most one grade a course, with the saves the page reads.
const studentState = (student: StudentId): fc.Arbitrary<Readonly<{ page: Student.State; saves: Saves }>> =>
  fc.record({
    load: fc.oneof(
      fc.constant(null).map(() => Student.Load.Loading()),
      fc.constant(null).map(() => Student.Load.Failed()),
      fc.uniqueArray(fc.record({ course: fc.constantFrom(...courseIds), score }), { selector: (grade) => grade.course })
        .map((grades) => Student.Load.Loaded({ grades }))
    ),
    saves: fc.uniqueArray(
      fc.record({
        course: fc.constantFrom(...courseIds),
        student: fc.constant(student),
        score,
        status: fc.constantFrom<Save["status"]>("Saving", "Saved", "Failed")
      }),
      { selector: (save) => save.course }
    )
  }).map(({ load, saves }) => ({ page: { student, load }, saves }))

// Any valid state, made anew on each draw: a page of each route, with the page that the route names in any state.
const state: fc.Arbitrary<State> = fc.oneof(
  fc.record({ found: fc.boolean(), saved: fc.nat() }).map(({ found, saved }) =>
    stateOf(school, { route: found ? Route.Courses() : Route.NotFound(), saves: [], saved })
  ),
  fc.constantFrom(...courseIds).chain((course) =>
    fc.record({ saved: fc.nat(), course: courseState(course) }).map(({ course: { page, saves }, saved }) =>
      stateOf(school, { route: Route.Course({ course }), saves, saved }, { Course: page })
    )
  ),
  fc.constantFrom(...studentIds).chain((student) =>
    fc.record({ saved: fc.nat(), student: studentState(student) }).map(({ saved, student: { page, saves } }) =>
      stateOf(school, { route: Route.Student({ student }), saves, saved }, { Student: page })
    )
  )
)

const inWork = (student: StudentId, message: Work.Message): Message => ({
  _tag: "Course",
  message: { _tag: "Submission", id: student, message }
})

const inCourse = (message: Course.Message) => ({ _tag: "Course", message }) as const

const inStudent = (message: Student.Message) => ({ _tag: "Student", message }) as const

// What each view model holds, in the order the view draws it, with what is typed filled with the text given. A child's
// reader returns its messages as the child receives them, and its parent's wraps them as the parent receives them.
const workMessagesOf = ({ editor, student }: Work.ViewModel, text: string): ReadonlyArray<Work.Message> => [
  student.follow,
  ...(editor._tag === "Saving" ? [] : [{ ...editor.typed, value: text }]),
  ...(editor._tag === "Scored" ? [editor.save] : [])
]

const courseMessagesOf = ({ work }: Course.ViewModel, text: string): ReadonlyArray<Course.Message> => {
  if (work._tag === "Loading") return []
  if (work._tag === "Failed") return [work.retry]
  return work.submissions.flatMap(({ viewModel, student }) =>
    workMessagesOf(viewModel, text).map((message): Course.Message => ({ _tag: "Submission", id: student, message }))
  )
}

const studentMessagesOf = ({ grades }: Student.ViewModel): ReadonlyArray<Student.Message> => {
  if (grades._tag === "Loading" || grades._tag === "NoGrades") return []
  if (grades._tag === "Failed") return [grades.retry]
  return grades.grades.map((grade) => grade.course.follow)
}

// The menu's links, then the page's controls.
const messagesOf = (viewModel: ViewModel, text: string): ReadonlyArray<Message> => [
  ...viewModel.menu.flatMap((entry) => entry._tag === "Link" ? [entry.follow] : []),
  ...((): ReadonlyArray<Message> => {
    const { page } = viewModel
    switch (page._tag) {
      case "Courses":
      case "NotFound":
        return []
      case "Course":
        return courseMessagesOf(page.viewModel, text).map(inCourse)
      case "Student":
        return studentMessagesOf(page.viewModel).map(inStudent)
    }
  })()
]

/** The texts that the view model shows in its fields, which a text typed differs from. */
const textsOf = ({ page }: ViewModel): ReadonlyArray<string> =>
  page._tag === "Course" && page.viewModel.work._tag === "Loaded"
    ? page.viewModel.work.submissions.map(({ viewModel }) => viewModel.text)
    : []

const followed = (target: Target) => ({ _tag: "LinkFollowed", target }) as const

const targets: ReadonlyArray<Target> = [
  Route.Courses(),
  ...courseIds.map((course) => Route.Course({ course })),
  ...studentIds.map((student) => Route.Student({ student }))
]

// What a user could ask of a piece of work, a tag at a time. What is typed is the text given, as the reader fills it.
const workMessages = (text: string): ReadonlyArray<Work.Message> =>
  Object.values(
    {
      LinkFollowed: targets.map(followed),
      ScoreTyped: [{ _tag: "ScoreTyped", value: text }],
      SaveClicked: [{ _tag: "SaveClicked" }]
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
// says what a user could ask with it. Not an address popped, which only the history sends, nor how a save
// ended, which only its command answers.
const userMessages = (text: string): ReadonlyArray<Message> =>
  Object.values(
    {
      LinkFollowed: targets.map(followed),
      AddressPopped: [],
      SaveEnded: [],
      Course: courseMessages(text).map(inCourse),
      Student: studentMessages.map(inStudent)
    } satisfies { [Tag in Message["_tag"]]: ReadonlyArray<Extract<Message, { _tag: Tag }>> }
  ).flat()

/** The grade that a piece of work shows. */
const gradingIn = ({ editor, text }: Work.ViewModel): Work.Grading =>
  editor._tag === "Saving"
    ? Work.Grading.Saving({ text })
    : editing(text, editor._tag === "Scored" ? editor.last : Opt.none())

/**
 * What a state holds, without the numbers of the instances: the program's own, the state of each page, and each work
 * with the grade that it shows. The grade is read from the view model, which each work makes of the saves that it is
 * given.
 */
const pagesOf = (state: State) => ({
  own: state.own,
  course: Opt.map(state.children.Course, ({ state: page }) => ({
    own: page.own,
    works: [...HashMap.toValues(page.children.Submission)].map(({ state: { course, student } }) => ({
      course,
      student,
      grading: gradingIn(Opt.getOrThrow(workOf(school.makeViewModel(state), student)))
    }))
  })),
  student: Opt.map(state.children.Student, ({ state }) => state)
})

/** The view model of a student's work, where the page shows the course loaded. */
const workOf = (viewModel: ViewModel, student: StudentId): Opt.Option<Work.ViewModel> =>
  viewModel.page._tag === "Course" && viewModel.page.viewModel.work._tag === "Loaded"
    ? Opt.fromNullishOr(viewModel.page.viewModel.work.submissions.find((each) => each.student === student)?.viewModel)
    : Opt.none()

/** What is typed in a piece of work that shows this grade: nothing where the grade is that of its save. */
const typedIn = (grading: Work.Grading): Opt.Option<string> =>
  grading._tag === "Editing" && Opt.isNone(grading.last) ? Opt.some(grading.text) : Opt.none()

const algebra: Target = Route.Course({ course: "algebra" })

/** The save that a piece of work in this state shows, where it shows one. */
const savesOf = (student: StudentId, grading: Work.Grading): Saves => {
  const saving = (status: Save["status"]): Save => ({ course: "algebra", student, score: Number(grading.text), status })
  return grading._tag === "Saving" ? [saving("Saving")] : Opt.toArray(grading.last).map(saving)
}

/** A piece of work of algebra, as `pagesOf` gives it. */
const work = (student: StudentId, grading: Work.Grading) => ({
  course: "algebra" as const,
  student,
  grading
})

// The algebra page, loaded, each piece of work in the state given for it, and its save as that shows it.
const atAlgebra = (works: ReadonlyArray<readonly [StudentId, Work.Grading]>, saved = 0): State => {
  const saves = works.flatMap(([student, grading]) => savesOf(student, grading))
  return stateOf(school, { route: algebra, saves, saved }, {
    Course: stateOf(standalone(Course.course), {
      input: saves,
      state: {
        course: "algebra",
        load: Course.Load.Loaded({ submissions: works.map(([student]) => ({ student, score: Opt.none() })) })
      }
    }, {
      Submission: works.map(([student, grading]) =>
        [student, { course: "algebra", student, score: Opt.none(), typed: typedIn(grading) }] as const
      )
    }).state
  })
}

const atCourse = (load: Course.Load): State =>
  stateOf(school, { route: algebra, saves: [], saved: 0 }, {
    Course: stateOf(standalone(Course.course), { input: [], state: { course: "algebra", load } }).state
  })

const atStudent = (load: Student.Load, saves: Saves = []): State =>
  stateOf(school, { route: Route.Student({ student: "ada" }), saves, saved: 0 }, {
    Student: { student: "ada", load }
  })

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
    test("a course of the menu opens, and loads its work", () => {
      const from = stateOf(school, { route: Route.Courses(), saves: [], saved: 0 })
      const { state, commands, events } = applyAll(
        school.update,
        [followed(Route.Course({ course: "physics" }))],
        from
      )
      const opened = stateOf(school, { route: Route.Course({ course: "physics" }), saves: [], saved: 0 })
      // By `Equal`: the course keeps its pieces of work in a `HashMap`.
      expect(Equal.equals(state, opened)).toBe(true)
      expect({ commands, events, keys: school.subscriptions(state) }).toEqual({
        commands: [],
        events: [],
        keys: [{ _tag: "Course", instance: 1, key: { course: "physics" } }]
      })
    })

    test("a course opened over another starts again: it loads its own work, and hears no load of the one before", () => {
      const from = atCourse(Course.Load.Loading())
      const { state } = applyAll(school.update, [followed(Route.Course({ course: "physics" }))], from)
      const { course } = pagesOf(state)
      expect({ course, keys: school.subscriptions(state) }).toEqual({
        course: Opt.some({ own: { course: "physics", load: Course.Load.Loading() }, works: [] }),
        keys: [{ _tag: "Course", instance: 2, key: { course: "physics" } }]
      })
      const late = { _tag: "Course", instance: 1, message: { _tag: "SubmissionsLoaded", submissions: [] } } as const
      expect(school.update(late)(from)).not.toBe(reject)
      expect(school.update(late)(state)).toBe(reject)
    })

    test("a link of the menu to the page shown, or to a target that the menu does not hold, is rejected", () => {
      const from = stateOf(school, { route: Route.Courses(), saves: [], saved: 0 })
      expect(school.update(followed(Route.Courses()))(from)).toBe(reject)
      expect(school.update(followed(Route.Student({ student: "ada" })))(from)).toBe(reject)
    })

    test("an address popped goes to its page; one of the page shown is rejected", () => {
      const popped = (query: string): Message => ({ _tag: "AddressPopped", query })
      const from = stateOf(school, { route: Route.Courses(), saves: [], saved: 0 })
      const { state, commands, events } = applyAll(school.update, [popped("?student=grace")], from)
      const opened = stateOf(school, { route: Route.Student({ student: "grace" }), saves: [], saved: 0 })
      expect(Equal.equals(state, opened)).toBe(true)
      expect({ commands, events, keys: school.subscriptions(state) }).toEqual({
        commands: [],
        events: [],
        keys: [{ _tag: "Student", instance: 1, key: { student: "grace" } }]
      })
      expect(school.update(popped(""))(from)).toBe(reject)
    })

    test("the view model holds the address of its page, and none of one that no address names", () => {
      const addressAt = (route: Route) => school.makeViewModel(stateOf(school, { route, saves: [], saved: 0 })).address
      expect(addressAt(Route.Courses())).toEqual(Opt.some("./"))
      expect(addressAt(algebra)).toEqual(Opt.some("?course=algebra"))
      expect(addressAt(Route.NotFound())).toEqual(Opt.none())
    })

    test("another page keeps the saves under way, and those that failed, and forgets those that succeeded", () => {
      const from = atAlgebra([
        ["ada", Work.Grading.Saving({ text: "80" })],
        ["alan", editing("87", Opt.some("Failed"))],
        ["grace", editing("90", Opt.some("Saved"))]
      ])
      const { state, commands } = applyAll(school.update, [followed(Route.Courses())], from)
      expect(commands).toEqual([])
      expect(state.own.saves).toEqual([
        { course: "algebra", student: "ada", score: 80, status: "Saving" },
        { course: "algebra", student: "alan", score: 87, status: "Failed" }
      ])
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
          own: { route: algebra, saves: [], saved: 0 },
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
      expect(school.subscriptions(atCourse(Course.Load.Failed()))).toEqual([])
      expect({ course: pagesOf(state).course, commands, events, keys: school.subscriptions(state) }).toEqual({
        course: Opt.some({ own: { course: "algebra", load: Course.Load.Loading() }, works: [] }),
        commands: [],
        events: [],
        keys: [{ _tag: "Course", instance: 1, key: { course: "algebra" } }]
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
      expect(school.makeViewModel(state).page).toMatchObject({
        viewModel: { grades: { _tag: "Graded", grades: [{ course: { href: "?course=algebra", title: "Algebra" } }] } }
      })
    })

    test("no grade loaded is shown as none yet", () => {
      const page = school.makeViewModel(atStudent(Student.Load.Loaded({ grades: [] }))).page
      expect(page._tag === "Student" ? page.viewModel.grades._tag : page._tag).toBe("NoGrades")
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
      expect(school.subscriptions(atStudent(Student.Load.Failed()))).toEqual([])
      expect({ student: pagesOf(state).student, commands, events, keys: school.subscriptions(state) }).toEqual({
        student: Opt.some({ student: "ada", load: Student.Load.Loading() }),
        commands: [],
        events: [],
        keys: [{ _tag: "Student", instance: 1, key: { student: "ada" } }]
      })
      expect(school.update(inStudent({ _tag: "RetryClicked" }))(atStudent(Student.Load.Loading()))).toBe(reject)
    })

    test("the link of a grade opens its course; a course with no grade is not linked", () => {
      const from = atStudent(Student.Load.Loaded({ grades: [{ course: "algebra", score: 92 }] }))
      const { commands, events, state } = applyAll(school.update, [inStudent(followed(algebra))], from)
      expect({ pages: pagesOf(state), commands, events, keys: school.subscriptions(state) }).toEqual({
        pages: {
          own: { route: algebra, saves: [], saved: 0 },
          course: Opt.some({ own: { course: "algebra", load: Course.Load.Loading() }, works: [] }),
          student: Opt.none()
        },
        commands: [],
        events: [],
        keys: [{ _tag: "Course", instance: 2, key: { course: "algebra" } }]
      })
      expect(school.update(inStudent(followed(Route.Course({ course: "physics" }))))(from)).toBe(reject)
    })
  })

  describe("a piece of work", () => {
    test("its link, two levels down, opens the student's page", () => {
      const { commands, events, state } = applyAll(
        school.update,
        [inWork("alan", followed(Route.Student({ student: "alan" })))],
        atAlgebra([["alan", editing("87")]], 1)
      )
      expect({ pages: pagesOf(state), commands, events, keys: school.subscriptions(state) }).toEqual({
        pages: {
          own: { route: Route.Student({ student: "alan" }), saves: [], saved: 1 },
          course: Opt.none(),
          student: Opt.some({ student: "alan", load: Student.Load.Loading() })
        },
        commands: [],
        events: [],
        keys: [{ _tag: "Student", instance: 2, key: { student: "alan" } }]
      })
      expect(
        school.update(inWork("alan", followed(Route.Student({ student: "ada" }))))(atAlgebra([["alan", editing("")]]))
      )
        .toBe(reject)
    })

    test("the save of another work leaves what is typed in this one", () => {
      const { state } = applyAll(
        school.update,
        [
          inWork("ada", { _tag: "ScoreTyped", value: "9" }),
          { _tag: "SaveEnded", work: { course: "algebra", student: "alan" }, outcome: "Saved" }
        ],
        atAlgebra([["ada", editing("80", Opt.some("Saved"))], ["alan", Work.Grading.Saving({ text: "87" })]])
      )
      expect(Opt.map(pagesOf(state).course, ({ works }) => works.map(({ grading }) => grading))).toEqual(
        Opt.some([editing("9"), editing("87", Opt.some("Saved"))])
      )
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
          works: [{ ...work("alan", editing("87", Opt.some("Saved"))), grading: editing("88") }]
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
        commands: [Command.SaveGrade({ work: { course: "algebra", student: "alan" }, score: 87 })],
        events: []
      })
      expect(school.update(inWork("alan", { _tag: "SaveClicked" }))(atAlgebra([["alan", editing("101")]])))
        .toBe(reject)
      expect(school.update(inWork("alan", { _tag: "SaveClicked" }))(state)).toBe(reject)
    })

    const saveEnded = (outcome: Outcome): Message => ({
      _tag: "SaveEnded",
      work: { course: "algebra", student: "alan" },
      outcome
    })

    test("a save that succeeds shows the score saved, and is counted", () => {
      const { commands, events, state } = applyAll(
        school.update,
        [saveEnded("Saved")],
        atAlgebra([["ada", editing("9")], ["alan", Work.Grading.Saving({ text: "87" })]], 1)
      )
      expect({ works: Opt.map(pagesOf(state).course, (course) => course.works), commands, events }).toEqual({
        works: Opt.some([work("ada", editing("9")), work("alan", editing("87", Opt.some("Saved")))]),
        commands: [],
        events: []
      })
      expect(school.makeViewModel(state).saved).toBe("Grades saved: 2")
    })

    test("a save that fails keeps the score, to save it again, and is not counted", () => {
      const { commands, events, state } = applyAll(
        school.update,
        [saveEnded("Failed")],
        atAlgebra([["alan", Work.Grading.Saving({ text: "87" })]])
      )
      expect({ works: Opt.map(pagesOf(state).course, (course) => course.works), commands, events }).toEqual({
        works: Opt.some([work("alan", editing("87", Opt.some("Failed")))]),
        commands: [],
        events: []
      })
      expect(state.own.saved).toBe(0)
    })

    test("a save that ends well while its student's page is open shows there, over what the load read, and one that fails does not", () => {
      const from = atStudent(Student.Load.Loaded({ grades: [{ course: "algebra", score: 60 }] }), [
        { course: "algebra", student: "ada", score: 87, status: "Saving" }
      ])
      const gradesAt = (state: State) => {
        const { page } = school.makeViewModel(state)
        return page._tag === "Student" && page.viewModel.grades._tag === "Graded"
          ? page.viewModel.grades.grades.map((grade) => grade.score)
          : []
      }
      const ended = (outcome: Outcome): Message => ({
        _tag: "SaveEnded",
        work: { course: "algebra", student: "ada" },
        outcome
      })
      expect(gradesAt(from)).toEqual(["60"])
      expect(gradesAt(applyAll(school.update, [ended("Saved")], from).state)).toEqual(["87"])
      expect(gradesAt(applyAll(school.update, [ended("Failed")], from).state)).toEqual(["60"])
    })
  })

  // An answer arrives only while the program that asked waits for it: anywhere else it cannot arrive, and the run dies.
  describe("the defects", () => {
    test("dies on the work loaded, or failing to load, while nothing was loading", () => {
      for (const load of [Course.Load.Failed(), Course.Load.Loaded({ submissions: [] })]) {
        const state = stateOf(standalone(Course.course), { input: [], state: { course: "algebra", load } }).state
        expect(() => Course.course.update({ _tag: "SubmissionsLoaded", submissions: [] }, [])(state)).toThrow(
          InvariantDefect
        )
        expect(() => Course.course.update({ _tag: "LoadFailed" }, [])(state)).toThrow(InvariantDefect)
      }
    })

    test("dies on the grades loaded, or failing to load, while nothing was loading", () => {
      for (const load of [Student.Load.Failed(), Student.Load.Loaded({ grades: [] })]) {
        const state = { student: "ada", load } as const
        expect(() => Student.student.update({ _tag: "GradesLoaded", grades: [] }, [])(state)).toThrow(InvariantDefect)
        expect(() => Student.student.update({ _tag: "LoadFailed" }, [])(state)).toThrow(InvariantDefect)
      }
    })

    test("dies on the end of a save while nothing was saving", () => {
      for (
        const from of [atAlgebra([["ada", editing("90")]]), atAlgebra([["ada", editing("90", Opt.some("Saved"))]])]
      ) {
        for (const outcome of ["Saved", "Failed"] as const) {
          const ended: Message = { _tag: "SaveEnded", work: { course: "algebra", student: "ada" }, outcome }
          expect(() => school.update(ended)(from)).toThrow(InvariantDefect)
        }
      }
    })
  })

  // What is typed is filled with a text drawn, other than any the view model shows, as the guide's "Testing" says.
  test("the view model holds what update accepts, all of it, and each acts once when sent twice", async () => {
    await fc.assert(fc.property(state, text, (before, typed) => {
      const viewModel = school.makeViewModel(before)
      fc.pre(!textsOf(viewModel).includes(typed))
      expect(dispatchViolations(school.update, {
        state: before,
        held: messagesOf(viewModel, typed),
        candidates: userMessages(typed)
      })).toEqual([])
    }))
  })

  // The view, drawn with React in a DOM: the test uses each control of the page once, with a text other than any it shows,
  // and compares what they sent with what the reader returns. A click that opens a link elsewhere is left to the browser.
  describe("the view", () => {
    const sentBy = inPage()

    test("sends what its view model holds", async () => {
      await fc.assert(fc.property(state, text, (before, typed) => {
        const viewModel = school.makeViewModel(before)
        fc.pre(!textsOf(viewModel).includes(typed))
        expect(sentBy(view, viewModel, using(() => typed))).toEqual(messagesOf(viewModel, typed))
      }))
    })
  })

  // Two equal states built apart, as `fc.clone` draws them, give two equal view models, which a function in a view
  // model would break, being made anew by each `makeViewModel`.
  test("the view model is data: equal states, built apart, have equal view models", async () => {
    await fc.assert(fc.property(fc.clone(state, 2), ([one, other]) => {
      expect(one).not.toBe(other)
      expect(Equal.equals(school.makeViewModel(one), school.makeViewModel(other))).toBe(true)
    }))
  })

  // The browser's history in place of `main.tsx`'s: a push drops what was forward, and a back or a forward goes to its
  // address first, and tells it then.
  const browserAt = (...queries: Arr.NonEmptyReadonlyArray<string>) => {
    const listeners = new Set<() => void>()
    let entries: ReadonlyArray<string> = queries
    let at = queries.length - 1
    const go = (by: -1 | 1) => () => {
      if (entries[at + by] === undefined) return
      at += by
      for (const listener of listeners) listener()
    }
    const bar: AddressBar = {
      query: () => entries[at] ?? "",
      push: (href) => {
        entries = [...entries.slice(0, at + 1), new URL(href, "https://example.test/examples/school/").search]
        at += 1
      },
      popped: (listener) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      }
    }
    return { bar, back: go(-1), forward: go(1), entries: () => entries }
  }

  const titleAt = (query: string): string => school.makeViewModel(school.init({ query }).state).title

  // The program is started and not run: no effect of it has a part in the address.
  describe("the address bar", () => {
    test("a link followed right after a back leaves the page and the address the same", () => {
      const browser = browserAt("?course=algebra", "?student=alan")
      const { app } = start(school, { flags: { query: browser.bar.query() } })
      bindAddress(app, browser.bar)
      browser.back()
      app.dispatch(followed(Route.Courses()))
      expect({ title: app.viewModel().title, entries: browser.entries() }).toEqual({
        title: "Courses",
        entries: ["?course=algebra", ""]
      })
    })

    test("a back right after a link leaves the page and the address the same", () => {
      const browser = browserAt("?student=alan")
      const { app } = start(school, { flags: { query: browser.bar.query() } })
      bindAddress(app, browser.bar)
      app.dispatch(followed(Route.Courses()))
      browser.back()
      expect({ title: app.viewModel().title, query: browser.bar.query(), entries: browser.entries() }).toEqual({
        title: "Alan Turing",
        query: "?student=alan",
        entries: ["?student=alan", ""]
      })
    })

    // Among the first addresses, one that names no page, and one that is not written as a link writes it.
    test("after each event of the browser, in any order, the page is the one of the address", async () => {
      const act = fc.oneof(fc.constant("back" as const), fc.constant("forward" as const), fc.constantFrom(...targets))
      const first = fc.constantFrom("", "?course=algebra", "?course=algebra&", "?course=history")
      await fc.assert(fc.property(first, fc.array(act), (query, acts) => {
        const browser = browserAt(query)
        const { app } = start(school, { flags: { query } })
        const unbind = bindAddress(app, browser.bar)
        for (const act of acts) {
          if (act === "back" || act === "forward") browser[act]()
          else app.dispatch(followed(act))
          expect(app.viewModel().title).toBe(titleAt(browser.bar.query()))
        }
        // Unbound, neither follows the other.
        const { title } = app.viewModel()
        const entries = browser.entries()
        unbind()
        browser.back()
        expect(app.viewModel().title).toBe(title)
        app.dispatch(followed(title === "Courses" ? algebra : Route.Courses()))
        expect(browser.entries()).toBe(entries)
      }))
    })
  })

  // A teacher types a score for Alan and saves it, from the course's page.
  const saves = Effect.fnUntraced(function*(driver: Driver<ViewModel, Message>, value: string) {
    yield* driver.send((viewModel) =>
      Opt.flatMap(
        workOf(viewModel, "alan"),
        ({ editor }) => editor._tag === "Saving" ? Opt.none() : Opt.some(inWork("alan", { ...editor.typed, value }))
      )
    )
    yield* driver.send((viewModel) =>
      Opt.flatMap(
        workOf(viewModel, "alan"),
        ({ editor }) => editor._tag === "Scored" ? Opt.some(inWork("alan", editor.save)) : Opt.none()
      )
    )
  })

  // Leaves the course for the list of courses, and opens it again, until its work is there.
  const reopened = Effect.fnUntraced(function*(driver: Driver<ViewModel, Message>) {
    yield* driver.send((viewModel) =>
      viewModel.page._tag === "Course" ? Opt.some(followed(Route.Courses())) : Opt.none()
    )
    yield* driver.send((viewModel) => viewModel.page._tag === "Courses" ? Opt.some(followed(algebra)) : Opt.none())
    yield* driver.waitFor((viewModel) => workOf(viewModel, "alan"))
  })

  // The work of Alan, once its save has ended well.
  const savedWork = (driver: Driver<ViewModel, Message>) =>
    driver.waitFor((viewModel) =>
      Opt.filter(
        workOf(viewModel, "alan"),
        ({ editor }) => editor._tag === "Scored" && Opt.contains(editor.last, "Saved")
      )
    )

  // Records whose saves each end when the test says so, by their score. A load answers at once with what is saved.
  const heldRecords = (held: Readonly<Record<number, Deferred.Deferred<void>>>) => {
    const kept = { score: Opt.none<number>() }
    const records = Records.of({
      submissions: () => Effect.sync(() => [{ student: "alan", score: kept.score }]),
      grades: () => Effect.sync(() => Opt.toArray(kept.score).map((score) => ({ course: "algebra" as const, score }))),
      grade: (_course, _student, score) =>
        (held[score] === undefined ? Effect.void : Deferred.await(held[score])).pipe(
          Effect.andThen(Effect.sync(() => {
            kept.score = Opt.some(score)
          }))
        )
    })
    return { kept, records }
  }

  const atCoursePage = { flags: { query: "?course=algebra" } }

  // As it runs, with records of the test's: a teacher grades a piece of work, the header counts it, the student's page
  // shows it, and back opens the course again, loaded anew.
  test("a teacher grades Alan, opens his page, and goes back to the course", async () => {
    const { records } = heldRecords({})
    const heard = await Effect.runPromise(
      drive(
        school,
        Effect.fnUntraced(function*(driver) {
          yield* saves(driver, "87")
          const counted = yield* driver.waitFor((viewModel) =>
            viewModel.saved === "Grades saved: 1" ? Opt.some(viewModel.saved) : Opt.none()
          )
          yield* driver.send((viewModel) =>
            Opt.map(workOf(viewModel, "alan"), (alan) => inWork("alan", alan.student.follow))
          )
          const { address, grades } = yield* driver.waitFor((viewModel) =>
            viewModel.page._tag === "Student" && viewModel.page.viewModel.grades._tag === "Graded"
              ? Opt.some({
                address: viewModel.address,
                grades: viewModel.page.viewModel.grades.grades.map((grade) => `${grade.course.title} ${grade.score}`)
              })
              : Opt.none()
          )
          driver.dispatch({ _tag: "AddressPopped", query: "?course=algebra" })
          const back = yield* driver.waitFor((viewModel) => Opt.map(workOf(viewModel, "alan"), (alan) => alan.text))
          return { counted, address, grades, back }
        }),
        atCoursePage
      ).pipe(Effect.provideService(Records, records))
    )
    expect(heard).toEqual({
      counted: "Grades saved: 1",
      address: Opt.some("?student=alan"),
      grades: ["Algebra 87"],
      back: "87"
    })
  })

  // The load says when it has started, and when it is interrupted, and never answers. Nothing else ends the wait for
  // its interruption: the test runs into its timeout where a page left goes on loading.
  test("a page left stops its load", async () => {
    for (const query of ["?course=algebra", "?student=ada"]) {
      await Effect.runPromise(Effect.gen(function*() {
        const started = yield* Deferred.make<void>()
        const stopped = yield* Deferred.make<void>()
        const load = Deferred.succeed(started, undefined).pipe(
          Effect.andThen(Effect.never),
          Effect.onInterrupt(() => Deferred.succeed(stopped, undefined))
        )
        const records = Records.of({ submissions: () => load, grades: () => load, grade: () => Effect.void })
        yield* drive(
          school,
          Effect.fnUntraced(function*(driver) {
            yield* Deferred.await(started)
            driver.dispatch(followed(Route.Courses()))
            yield* Deferred.await(stopped)
          }),
          { flags: { query } }
        ).pipe(Effect.provideService(Records, records))
      }))
    }
  })

  // As a run that died is started again: nothing of `init` runs, and the state says what it waits for.
  test("a page started from a state that is loading loads by itself", async () => {
    const { records } = heldRecords({})
    const shownFrom = (state: State) =>
      Effect.runPromise(
        drive({ ...school, init: { state } }, (driver) =>
          driver.waitFor(({ page }) =>
            page._tag === "Course" && page.viewModel.work._tag === "Loaded" ||
              page._tag === "Student" && page.viewModel.grades._tag === "NoGrades"
              ? Opt.some(page._tag)
              : Opt.none()
          )).pipe(Effect.provideService(Records, records))
      )
    expect(await shownFrom(atCourse(Course.Load.Loading()))).toBe("Course")
    expect(await shownFrom(atStudent(Student.Load.Loading()))).toBe("Student")
  })

  test("a course opened again while a grade saves shows the grade once it is saved", async () => {
    const shown = await Effect.runPromise(Effect.gen(function*() {
      const saving = yield* Deferred.make<void>()
      const { records } = heldRecords({ 87: saving })
      return yield* drive(
        school,
        Effect.fnUntraced(function*(driver) {
          yield* saves(driver, "87")
          yield* reopened(driver)
          yield* Deferred.succeed(saving, undefined)
          yield* driver.waitFor((viewModel) =>
            viewModel.saved === "Grades saved: 1" ? Opt.some(viewModel.saved) : Opt.none()
          )
          return Opt.map(workOf(yield* driver.viewModel, "alan"), (alan) => alan.text)
        }),
        atCoursePage
      ).pipe(Effect.provideService(Records, records))
    }))
    expect(shown).toEqual(Opt.some("87"))
  })

  // One save at a time holds for a piece of work, whichever visit of its page asked: the next waits for the older.
  test("a grade the page says is saved is not undone by an older save of the page left", async () => {
    const { kept, shown, waiting } = await Effect.runPromise(Effect.gen(function*() {
      const older = yield* Deferred.make<void>()
      const { kept, records } = heldRecords({ 87: older })
      const { shown, waiting } = yield* drive(
        school,
        Effect.fnUntraced(function*(driver) {
          yield* saves(driver, "87")
          yield* reopened(driver)
          const waiting = workOf(yield* driver.viewModel, "alan")
          yield* Deferred.succeed(older, undefined)
          yield* savedWork(driver)
          yield* saves(driver, "90")
          return { waiting, shown: yield* savedWork(driver) }
        }),
        atCoursePage
      ).pipe(Effect.provideService(Records, records))
      return { kept: kept.score, shown, waiting }
    }))
    expect(waiting).toMatchObject(Opt.some({ text: "87", editor: { _tag: "Saving" } }))
    expect(shown).toMatchObject({ text: "90", editor: { _tag: "Scored", last: Opt.some("Saved") } })
    expect(kept).toEqual(Opt.some(90))
  })

  // The saves and the loads are held, each made to act on the records at one moment, and answered at another, among what
  // the teacher does: so a load may answer with what it read before a save, and a save end on any page, or fail. A load
  // whose key the state no longer lists is stopped, wherever it had come to.
  test("whatever the order of the answers, the pages show the grades that the records hold", async () => {
    const pick = fc.nat({ max: 1000 })
    // A click is on a link or on Retry: a score is typed and saved by acts of their own, or few histories would save.
    const isGrading = (message: Message) =>
      message._tag === "Course" && message.message._tag === "Submission" &&
      message.message.message._tag !== "LinkFollowed"
    const act = fc.oneof(
      fc.record({ _tag: fc.constant("Click" as const), pick }),
      fc.record({ _tag: fc.constant("Save" as const), student: fc.constantFrom("ada", "alan"), score }),
      fc.record({ _tag: fc.constant("Type" as const), student: fc.constantFrom("ada", "alan"), text }),
      fc.record({ _tag: fc.constant("Act" as const), pick, works: fc.nat(7).map((drawn) => drawn > 0) }),
      fc.record({ _tag: fc.constant("Answer" as const), pick })
    )
    // How many saves ended on a later visit of the course's page, and how many on the student's page.
    const reached = { course: 0, student: 0 }
    await fc.assert(
      fc.property(fc.array(act, { maxLength: 80, size: "max" }), (acts) => {
        const held = new Map<string, number>()
        const heldOf = (course: CourseId, student: StudentId) => Opt.fromNullishOr(held.get(`${course}/${student}`))
        const recordsThat = (works: boolean) => {
          const answer = <A>(value: () => A) =>
            works ? Effect.sync(value) : Effect.fail(new RecordsError({ cause: "refused" }))
          return Records.of({
            submissions: (course) =>
              answer(() => studentIds.map((student) => ({ student, score: heldOf(course, student) }))),
            grades: (student) =>
              answer(() =>
                courseIds.flatMap((course) => Opt.toArray(heldOf(course, student)).map((score) => ({ course, score })))
              ),
            grade: (course, student, score) => answer(() => void held.set(`${course}/${student}`, score))
          })
        }
        const first = school.init({ query: "?course=algebra" })
        let state = first.state
        // A save has no key, and is never stopped.
        type Held<A> = Readonly<{ key: Opt.Option<Key>; held: A }>
        const loadOf = (key: Key): Held<Making> => ({
          key: Opt.some(key),
          held: Channel.runCollect(Channel.concatWith(school.listen(key), Channel.succeed))
        })
        const saveOf = (command: Command): Held<Making> => ({
          key: Opt.none(),
          held: Effect.map(school.runCommand(command), Opt.toArray)
        })
        let waiting: ReadonlyArray<Held<Making>> = school.subscriptions(state).map(loadOf)
        let answers: ReadonlyArray<Held<Message>> = []
        // On the page shown: the students whose score was typed since, and the works left while their grade saved.
        const typed = new Set<StudentId>()
        const left = new Set<string>()
        const send = (message: Message) => {
          const next = school.update(message)(state)
          if (next === reject) return
          if (next.state.own.route !== state.own.route) {
            typed.clear()
            for (const save of next.state.own.saves) {
              if (save.status === "Saving") left.add(`${save.course}/${save.student}`)
            }
          }
          const before = school.subscriptions(state)
          state = next.state
          const keys = school.subscriptions(state)
          const isWanted = ({ key }: Held<unknown>) => Opt.isNone(key) || Arr.contains(keys, key.value)
          const started = keys.filter((key) => !Arr.contains(before, key))
          answers = answers.filter(isWanted)
          waiting = [...waiting.filter(isWanted), ...started.map(loadOf), ...(next.commands ?? []).map(saveOf)]
        }
        const typeInto = (student: StudentId, text: string) => {
          if (!Opt.exists(workOf(school.makeViewModel(state), student), ({ editor }) => editor._tag !== "Saving")) {
            return
          }
          typed.add(student)
          send(inWork(student, { _tag: "ScoreTyped", value: text }))
        }
        const makeAct = (index: number, works: boolean) => {
          const work = waiting[index]
          if (work === undefined) return
          waiting = waiting.filter((_, other) => other !== index)
          const sent = Effect.runSync(Effect.provideService(work.held, Records, recordsThat(works)))
          answers = [...answers, ...sent.map((held) => ({ key: work.key, held }))]
        }
        const makeAnswer = (index: number) => {
          const answer = answers[index]?.held
          if (answer === undefined) return
          answers = answers.filter((_, other) => other !== index)
          if (answer._tag === "SaveEnded") {
            const { route } = state.own
            const { course, student } = answer.work
            const wasLeft = left.delete(`${course}/${student}`)
            if (wasLeft && route._tag === "Course" && route.course === course) reached.course += 1
            if (wasLeft && route._tag === "Student" && route.student === student) reached.student += 1
          }
          send(answer)
        }
        const worksOf = (course: CourseId) => {
          const viewModel = school.makeViewModel(state)
          return studentIds.flatMap((student) =>
            Opt.toArray(workOf(viewModel, student)).map(({ editor, text }) => ({
              student,
              last: editor._tag === "Scored" ? editor.last : Opt.none<Outcome>(),
              text,
              held: Opt.match(heldOf(course, student), { onNone: () => "", onSome: String })
            }))
          )
        }
        for (const act of acts) {
          switch (act._tag) {
            case "Click": {
              const held = messagesOf(school.makeViewModel(state), "").filter((message) => !isGrading(message))
              const message = held[act.pick % held.length]
              if (message !== undefined) send(message)
              break
            }
            case "Type":
              typeInto(act.student, act.text)
              break
            case "Save":
              typeInto(act.student, String(act.score))
              if (state.own.route._tag === "Course" && typed.delete(act.student)) {
                send(inWork(act.student, { _tag: "SaveClicked" }))
              }
              break
            case "Act":
              makeAct(act.pick % Math.max(1, waiting.length), act.works)
              break
            case "Answer":
              makeAnswer(act.pick % Math.max(1, answers.length))
          }
          const { route } = state.own
          if (route._tag !== "Course") continue
          for (const { held, last, text } of worksOf(route.course)) {
            if (Opt.contains(last, "Saved")) expect(text).toBe(held)
          }
        }
        while (waiting.length + answers.length > 0) {
          makeAct(0, true)
          makeAnswer(0)
        }
        const { route } = state.own
        if (route._tag === "Course") {
          for (const { held, last, student, text } of worksOf(route.course)) {
            if (!typed.has(student) && !Opt.contains(last, "Failed")) expect(text).toBe(held)
          }
        }
        const { page } = school.makeViewModel(state)
        if (route._tag !== "Student" || page._tag !== "Student" || page.viewModel.grades._tag === "Failed") return
        const { grades } = page.viewModel
        expect(grades._tag === "Graded" ? grades.grades.map(({ course, score }) => `${course.title} ${score}`) : [])
          .toEqual(
            courseIds.flatMap((course) =>
              Opt.toArray(heldOf(course, route.student)).map((score) => `${courses[course]} ${score}`)
            )
          )
      }),
      { numRuns: 1000 }
    )
    expect(reached.course).toBeGreaterThan(0)
    expect(reached.student).toBeGreaterThan(0)
  }, Infinity)
})
