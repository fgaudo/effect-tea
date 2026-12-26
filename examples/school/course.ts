// A course: the work handed in, loaded as the page opens, each a child by its student's id. The load is a subscription,
// so it stops where the page is left. What a piece of work asks beyond itself, a student's page or a grade saved, the
// course asks of the school: the event passes on, as it is. The school tells it the saves, those of an earlier visit
// among them.
import { childById, defect, type MessageOf, type ModelOf, program, reject, type StateOf } from "@fgaudo/effect-tea"
import * as Channel from "effect/Channel"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import { type CourseId, courses, type StudentId } from "./route.ts"
import type { Saves, SavesChanged } from "./save.ts"
import { Records, type Submission } from "./services.ts"
import * as Work from "./submission.ts"

export type Flags = Readonly<{ course: CourseId }>

/** The work of the course: one state machine, which only a load's answer leaves. */
export type Load = Data.TaggedEnum<{
  Loading: object
  Loaded: { submissions: ReadonlyArray<Submission> }
  Failed: object
}>

export const Load = Data.taggedEnum<Load>()

export type Own = Readonly<{ course: CourseId; load: Load; saves: Saves }>

export type OwnMessage = Data.TaggedEnum<{
  SubmissionsLoaded: { submissions: ReadonlyArray<Submission> }
  LoadFailed: object
  RetryClicked: object
}>

// Not exported, so that no view calls its constructors, as the guide's "Model" says.
const OwnMessage = Data.taggedEnum<OwnMessage>()

/** The load of the work of a course, listened to while the page waits for it. */
export type Key = Readonly<{ course: CourseId }>

/** What the page shows of the work: its load, or each piece of it, by student. */
export type Shown = Data.TaggedEnum<{
  Loading: object
  Failed: { retry: OwnMessage }
  Loaded: { submissions: ReadonlyArray<Readonly<{ student: StudentId; model: Work.Model }>> }
}>

const Shown = Data.taggedEnum<Shown>()

export const course = program<
  { state: Own; message: OwnMessage; external: SavesChanged; key: Key; event: Work.Event; flags: Flags }
>().withChildren({
  // A piece of work is there once the course has loaded, and starts from what the load gave of it. It is told the saves
  // as it starts, and at each change: so what a load read before a save ended is never shown as the grade.
  Submission: childById(Work.submission, {
    flags: (state) =>
      state.load._tag === "Loaded"
        ? state.load.submissions.map(({ score, student }) =>
          [student, { course: state.course, student, score }] as const
        )
        : [],
    tell: (state) => ({ _tag: "SavesChanged", saves: state.saves })
  })
}).make({
  init: ({ course }) => ({ state: { course, load: Load.Loading(), saves: [] } }),
  update: (message) => (state) => {
    switch (message._tag) {
      case "SubmissionsLoaded":
        return state.load._tag === "Loading"
          ? { state: { ...state, load: Load.Loaded({ submissions: message.submissions }) } }
          : defect("The work loaded while nothing was loading")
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
  onEvent: { Submission: (_, event) => (state) => ({ state, events: [event] }) },
  subscriptions: ({ course, load }) => load._tag === "Loading" ? [{ course }] : [],
  listen: ({ course }) =>
    Effect.flatMap(Effect.service(Records), (records) => records.submissions(course)).pipe(
      Effect.retry({ times: 2 }),
      Effect.match({
        onSuccess: (submissions): OwnMessage => OwnMessage.SubmissionsLoaded({ submissions }),
        onFailure: (): OwnMessage => OwnMessage.LoadFailed()
      }),
      Channel.fromEffectDone
    ),
  makeModel: (state, children) => {
    const { load } = state
    return {
      title: courses[state.course],
      work: load._tag === "Loaded"
        ? Shown.Loaded({
          submissions: load.submissions.map(({ student }) => ({ student, model: children.Submission(student) }))
        })
        : load._tag === "Failed"
        ? Shown.Failed({ retry: OwnMessage.RetryClicked() })
        : Shown.Loading()
    }
  }
})

export type State = StateOf<typeof course>

export type Model = ModelOf<typeof course>

export type Message = MessageOf<typeof course>
