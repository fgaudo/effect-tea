// The saves of the grades, as the school keeps them. A command cannot be cancelled, so a save goes on once the page
// that asked for it is left: the school, which is always there, asks for it, hears its answer, and tells the pages.
import * as Arr from "effect/Array"
import type * as Opt from "effect/Option"
import type { CourseId, StudentId } from "./route.ts"

/** How a save ended. */
export type Outcome = "Saved" | "Failed"

/** The last save of a grade: under way, or how it ended. */
export type Save = Readonly<{ course: CourseId; student: StudentId; score: number; status: "Saving" | Outcome }>

/** The saves that the school keeps: at most one for each piece of work, so one at a time is under way for it. */
export type Saves = ReadonlyArray<Save>

/** What the school tells the page it shows, as the page opens and at each change. */
export type SavesChanged = Readonly<{ _tag: "SavesChanged"; saves: Saves }>

/** A piece of work: a student's, in a course. */
export type Work = Readonly<{ course: CourseId; student: StudentId }>

const isOf = (work: Work) => (save: Save): boolean => save.course === work.course && save.student === work.student

/** The save of a piece of work, where the school keeps one. */
export const saveOf = (saves: Saves, work: Work): Opt.Option<Save> => Arr.findFirst(saves, isOf(work))

/** The saves with this one, in place of the one of the same work. */
export const withSave = (saves: Saves, save: Save): Saves => [...Arr.filter(saves, (other) => !isOf(save)(other)), save]
