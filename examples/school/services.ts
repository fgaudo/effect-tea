// What the program asks of the world. It knows only these interfaces: `main.ts` and the tests provide them.
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import type * as Effect from "effect/Effect"
import type * as Opt from "effect/Option"
import type * as Stream from "effect/Stream"
import type { CourseId, StudentId } from "./route.ts"

/**
 * The address bar: `push` goes to an address, relative to the page's own, and adds it to the history, as a link would;
 * `popped` gives the query of each address that back and forward go to.
 */
export class Address extends Context.Service<Address, {
  readonly push: (href: string) => Effect.Effect<void>
  readonly popped: Stream.Stream<string>
}>()("examples/school/Address") {}

export class RecordsError extends Data.TaggedError("RecordsError")<{ readonly cause: unknown }> {}

/** A student's work for a course, with its grade once given. */
export type Submission = Readonly<{ student: StudentId; score: Opt.Option<number> }>

/** A grade of a student, in a course. */
export type Grade = Readonly<{ course: CourseId; score: number }>

/**
 * The school's records: the work handed in for each course, and the grades. `saved` gives a value for each grade saved
 * from then on, whoever asked for it: a save outlives the page that asked, and the records alone see it end.
 */
export class Records extends Context.Service<Records, {
  readonly submissions: (course: CourseId) => Effect.Effect<ReadonlyArray<Submission>, RecordsError>
  readonly grades: (student: StudentId) => Effect.Effect<ReadonlyArray<Grade>, RecordsError>
  readonly grade: (course: CourseId, student: StudentId, score: number) => Effect.Effect<void, RecordsError>
  readonly saved: Stream.Stream<void>
}>()("examples/school/Records") {}
