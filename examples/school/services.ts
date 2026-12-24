// What the program asks of the world. It knows only this interface: `main.tsx` and the tests provide it.
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import type * as Effect from "effect/Effect"
import type * as Opt from "effect/Option"
import type { CourseId, StudentId } from "./route.ts"

export class RecordsError extends Data.TaggedError("RecordsError")<{ readonly cause: unknown }> {}

/** A student's work for a course, with its grade once given. */
export type Submission = Readonly<{ student: StudentId; score: Opt.Option<number> }>

/** A grade of a student, in a course. */
export type Grade = Readonly<{ course: CourseId; score: number }>

/** The school's records: the work handed in for each course, and the grades. Their answers come in any order. */
export class Records extends Context.Service<Records, {
  readonly submissions: (course: CourseId) => Effect.Effect<ReadonlyArray<Submission>, RecordsError>
  readonly grades: (student: StudentId) => Effect.Effect<ReadonlyArray<Grade>, RecordsError>
  readonly grade: (course: CourseId, student: StudentId, score: number) => Effect.Effect<void, RecordsError>
}>()("examples/school/Records") {}
