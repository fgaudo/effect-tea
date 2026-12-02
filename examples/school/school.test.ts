// The messages are built by the test: the programs' constructors are not exported. A page's are
// `{ _tag: <page>, message }`, and a piece of work's `{ _tag: 'Course', message: { _tag: 'Submission', id, message } }`.
import { InvariantDefect, reject } from "@fgaudo/effect-tea"
import { messagesSentBy } from "@fgaudo/effect-tea/snabbdom/testing"
import { applyAll, dispatchViolations, drive, stateOf } from "@fgaudo/effect-tea/testing"
import { describe, expect, test } from "bun:test"
import * as Effect from "effect/Effect"
import * as Equal from "effect/Equal"
import * as Opt from "effect/Option"
import * as Queue from "effect/Queue"
import * as Stream from "effect/Stream"
import * as Course from "./course.ts"
import { hrefOf, Route, routeOf, type StudentId, type Target } from "./route.ts"
import { Command, type Message, type Model, school, type State } from "./school.ts"
import { Address, Records } from "./services.ts"
import * as Student from "./student.ts"
import * as Work from "./submission.ts"
import { view } from "./view.ts"

const graded = (student: StudentId, grading: Work.Grading) =>
  [student, { course: "algebra", student, grading }] as const

// A course loaded, each piece of work in the state given for it.
const algebra = (works: ReadonlyArray<readonly [StudentId, Work.Grading]>) =>
  stateOf(Course.course, {
    course: "algebra",
    load: Course.Load.Loaded({ submissions: works.map(([student]) => ({ student, score: Opt.none() })) })
  }, { Submission: works.map(([student, grading]) => graded(student, grading)) })

const editing = (text: string, last: Opt.Option<Work.Outcome> = Opt.none()) => Work.Grading.Editing({ text, last })

// Every kind of state of the program, listed in place of an arbitrary, made anew on each call so that two lists share
// no object. No piece of work holds the text "55", which the test types.
const statesOf = (): ReadonlyArray<State> => [
  stateOf(school, { route: Route.Courses(), saved: 0 }),
  stateOf(school, { route: Route.NotFound(), saved: 2 }),
  stateOf(school, { route: Route.Course({ course: "physics" }), saved: 0 }),
  stateOf(school, { route: Route.Course({ course: "algebra" }), saved: 0 }, {
    Course: stateOf(Course.course, { course: "algebra", load: Course.Load.Failed() })
  }),
  stateOf(school, { route: Route.Course({ course: "algebra" }), saved: 1 }, {
    Course: algebra([
      ["ada", editing("")],
      ["alan", editing("87")],
      ["grace", editing("abc")]
    ])
  }),
  stateOf(school, { route: Route.Course({ course: "algebra" }), saved: 1 }, {
    Course: algebra([
      ["ada", editing("92", Opt.some("Saved"))],
      ["alan", Work.Grading.Saving({ text: "87" })],
      ["grace", editing("101", Opt.some("Failed"))]
    ])
  }),
  stateOf(school, { route: Route.Student({ student: "ada" }), saved: 0 }),
  stateOf(school, { route: Route.Student({ student: "ada" }), saved: 0 }, {
    Student: { student: "ada", load: Student.Load.Failed() }
  }),
  stateOf(school, { route: Route.Student({ student: "ada" }), saved: 0 }, {
    Student: { student: "ada", load: Student.Load.Loaded({ grades: [{ course: "algebra", score: 92 }] }) }
  }),
  stateOf(school, { route: Route.Student({ student: "alan" }), saved: 0 }, {
    Student: { student: "alan", load: Student.Load.Loaded({ grades: [] }) }
  })
]

const states = statesOf()

const at = (index: number): State => {
  const state = states[index]
  if (state === undefined) throw new Error(`no state ${index}`)
  return state
}

const inWork = (student: StudentId, message: Work.Message): Message => ({
  _tag: "Course",
  message: { _tag: "Submission", id: student, message }
})

// What the model holds, in the order the view draws it: the menu's links, then the page's controls, each wrapped as
// the program receives it, and what is typed filled with the text given.
const messagesOf = (model: Model, text: string): ReadonlyArray<Message> => [
  ...model.menu.flatMap((entry) => entry._tag === "Link" ? [entry.follow] : []),
  ...((): ReadonlyArray<Message> => {
    const { page } = model
    switch (page._tag) {
      case "Courses":
      case "NotFound":
        return []
      case "Course": {
        const { work } = page.model
        if (work._tag === "Loading") return []
        if (work._tag === "Failed") return [{ _tag: "Course", message: work.retry }]
        return work.submissions.flatMap(({ model, student }) => [
          inWork(student, model.student.follow),
          ...Opt.toArray(model.typed).map((typed) => inWork(student, { ...typed, value: text })),
          ...Opt.toArray(model.save).map((save) => inWork(student, save))
        ])
      }
      case "Student": {
        const { grades } = page.model
        if (grades._tag === "Loading") return []
        if (grades._tag === "Failed") return [{ _tag: "Student", message: grades.retry }]
        return grades.grades.map((grade): Message => ({ _tag: "Student", message: grade.course.follow }))
      }
    }
  })()
]

const followed = (target: Target) => ({ _tag: "LinkFollowed", target }) as const

const targets: ReadonlyArray<Target> = [
  Route.Courses(),
  Route.Course({ course: "algebra" }),
  Route.Course({ course: "physics" }),
  Route.Student({ student: "ada" }),
  Route.Student({ student: "alan" }),
  Route.Student({ student: "grace" })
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
      Submission: (["ada", "alan", "grace"] as const).flatMap((id) =>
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
// says what a user could ask with it. Not an address popped, which only the history sends.
const userMessages = (text: string): ReadonlyArray<Message> =>
  Object.values(
    {
      LinkFollowed: targets.map(followed),
      AddressPopped: [],
      Course: courseMessages(text).map((message) => ({ _tag: "Course", message }) as const),
      Student: studentMessages.map((message) => ({ _tag: "Student", message }) as const)
    } satisfies { [Tag in Message["_tag"]]: ReadonlyArray<Extract<Message, { _tag: Tag }>> }
  ).flat()

// A plain click of the main button, as the browser reports it.
const plainClick = { button: 0, preventDefault: () => undefined }

const courseState = (state: State) => Opt.getOrThrow(Opt.map(state.children.Course, (course) => course.state.own))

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

  describe("navigation", () => {
    test("a course opened loads its work, and the course is a child of the program", () => {
      const { state, commands } = applyAll(school.update, [followed(Route.Course({ course: "physics" }))], at(0))
      expect(courseState(state)).toEqual({ course: "physics", load: Course.Load.Loading() })
      expect(commands).toEqual([
        Command.PushAddress({ href: "?course=physics" }),
        { _tag: "Course", instance: 1, command: Course.Command.LoadSubmissions({ course: "physics" }) }
      ])
    })

    test("a link in a piece of work, two levels down, opens the student's page and pushes its address", () => {
      const { state, commands } = applyAll(
        school.update,
        [inWork("alan", followed(Route.Student({ student: "alan" })))],
        at(4)
      )
      expect(state.own.route).toEqual(Route.Student({ student: "alan" }))
      expect(state.children.Course).toEqual(Opt.none())
      expect(commands[0]).toEqual(Command.PushAddress({ href: "?student=alan" }))
    })

    test("a grade saved, two levels down, is counted in the header", () => {
      const saving = applyAll(school.update, [inWork("alan", { _tag: "SaveClicked" })], at(4))
      const [save] = saving.commands
      if (save?._tag !== "Course" || save.command._tag !== "Submission") throw new Error("the work asked for no save")
      expect(save.command.command).toEqual(Work.Command.Save({ course: "algebra", student: "alan", score: 87 }))
      // The answer names the instances that asked, as the run gives it back.
      const answer: Message = {
        _tag: "Course",
        instance: save.instance,
        message: {
          _tag: "Submission",
          id: "alan",
          instance: save.command.instance,
          message: { _tag: "SaveSucceeded", score: 87 }
        }
      }
      const { state } = applyAll(school.update, [answer], saving.state)
      expect(school.makeModel(state).saved).toBe("Grades saved: 2")
    })

    test("an address popped goes to its page, and pushes nothing; one of the page shown is rejected", () => {
      const popped = (query: string): Message => ({ _tag: "AddressPopped", query })
      const { state, commands } = applyAll(school.update, [popped("?student=grace")], at(0))
      expect(state.own.route).toEqual(Route.Student({ student: "grace" }))
      expect(commands).toEqual([{
        _tag: "Student",
        instance: 1,
        command: Student.Command.LoadGrades({ student: "grace" })
      }])
      expect(school.update(popped(""))(at(0))).toBe(reject)
    })

    // A save answers only while it saves: anywhere else the answer cannot arrive.
    test("dies on a grade saved while nothing was saving", () => {
      const state = { course: "algebra", student: "ada", grading: editing("90") } as const
      expect(() => Work.submission.update({ _tag: "SaveSucceeded", score: 90 })(state)).toThrow(InvariantDefect)
    })
  })

  test("the model holds what update accepts, all of it, and each acts once when sent twice", () => {
    for (const state of states) {
      expect(dispatchViolations(school.update, {
        state,
        held: messagesOf(school.makeModel(state), "55"),
        candidates: userMessages("55")
      })).toEqual([])
    }
  })

  // The view draws what its model holds, and leaves to the browser a click that opens a link elsewhere:
  // `messagesSentBy` finds what it sends without a DOM, and the test compares it with the reader.
  test("the view sends what its model holds", () => {
    for (const state of states) {
      const model = school.makeModel(state)
      expect(messagesSentBy<Model, Message>(view, model, () => ({ event: plainClick, element: { value: "55" } })))
        .toEqual(messagesOf(model, "55"))
    }
  })

  // Two equal states built apart give two equal models, which a function in a model would break, being made anew by
  // each `makeModel`.
  test("the model is data: equal states, built apart, have equal models", () => {
    const others = statesOf()
    states.forEach((state, index) => {
      const other = others[index]
      expect(other).not.toBe(state)
      expect(other !== undefined && Equal.equals(school.makeModel(state), school.makeModel(other))).toBe(true)
    })
  })

  // As it runs, with a history and records of the test's: a teacher grades a piece of work, the header counts it,
  // the student's page shows it, and back opens the course again, loaded anew.
  test("a teacher grades Alan, opens his page, and goes back to the course", async () => {
    const heard = await Effect.runPromise(Effect.gen(function*() {
      const pushed = yield* Queue.unbounded<string>()
      const popped = yield* Queue.unbounded<string>()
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
        grade: (_, student, score) => Effect.sync(() => void scores.set(student, score))
      })
      const work = (model: Model, student: StudentId) =>
        model.page._tag === "Course" && model.page.model.work._tag === "Loaded"
          ? Opt.fromNullishOr(model.page.model.work.submissions.find((each) => each.student === student)?.model)
          : Opt.none()
      return yield* drive(
        school,
        Effect.fnUntraced(function*(driver) {
          yield* driver.send((model) =>
            Opt.flatMap(
              work(model, "alan"),
              (alan) => Opt.map(alan.typed, (typed) => inWork("alan", { ...typed, value: "87" }))
            )
          )
          yield* driver.send((model) =>
            Opt.flatMap(work(model, "alan"), (alan) => Opt.map(alan.save, (save) => inWork("alan", save)))
          )
          const counted = yield* driver.waitFor((model) =>
            model.saved === "Grades saved: 1" ? Opt.some(model.saved) : Opt.none()
          )
          yield* driver.send((model) => Opt.map(work(model, "alan"), (alan) => inWork("alan", alan.student.follow)))
          const href = yield* Queue.take(pushed)
          const grades = yield* driver.waitFor((model) =>
            model.page._tag === "Student" && model.page.model.grades._tag === "Loaded"
              ? Opt.some(model.page.model.grades.grades.map((grade) => `${grade.course.title} ${grade.score}`))
              : Opt.none()
          )
          yield* Queue.offer(popped, "?course=algebra")
          const back = yield* driver.waitFor((model) => Opt.map(work(model, "alan"), (alan) => alan.text))
          return { counted, href, grades, back }
        }),
        { flags: { query: "?course=algebra" } }
      ).pipe(Effect.provideService(Address, address), Effect.provideService(Records, records))
    }))
    expect(heard).toEqual({ counted: "Grades saved: 1", href: "?student=alan", grades: ["Algebra 87"], back: "87" })
  })
})
