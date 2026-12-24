// Each link is a real one, with its address: the browser opens it in a tab of its own, as it does any link, and a
// plain click is the program's. Each page is drawn through a dispatch of its own, and each piece of
// work through one by its student, so `memo` draws again only what changed.
import { type Dispatch, forwardTo } from "@fgaudo/effect-tea"
import type { View } from "@fgaudo/effect-tea/react"
import * as Opt from "effect/Option"
import { memo, type MouseEvent } from "react"
import type * as Course from "./course.ts"
import type { Link, LinkFollowed } from "./route.ts"
import type { Outcome } from "./save.ts"
import type { Entry, Message, Model, Page } from "./school.ts"
import type * as Student from "./student.ts"
import type * as Work from "./submission.ts"

/** What a component that draws a child is given: the child's model, and a dispatch for its messages. */
type Drawn<Model, Message> = Readonly<{ model: Model; dispatch: Dispatch<Message> }>

// A click with a modifier key, or with a button other than the main one, is the browser's.
const opensHere = (event: MouseEvent): boolean =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey

const anchor = (href: string, title: string, follow: LinkFollowed, dispatch: Dispatch<LinkFollowed>) => (
  <a
    href={href}
    onClick={(event) => {
      if (!opensHere(event)) return
      event.preventDefault()
      dispatch(follow)
    }}
  >
    {title}
  </a>
)

const linkView = (link: Link, dispatch: Dispatch<LinkFollowed>) => anchor(link.href, link.title, link.follow, dispatch)

const entryView = (entry: Entry, dispatch: Dispatch<Message>) =>
  entry._tag === "Here"
    ? <strong aria-current="page">{entry.title}</strong>
    : anchor(entry.href, entry.title, entry.follow, dispatch)

const button = (label: string, send: () => void) => <button type="button" onClick={send}>{label}</button>

const failed = (retry: () => void) => (
  <div className="failed">
    <p>Could not load</p>
    {button("Retry", retry)}
  </div>
)

const outcomeText: Record<Outcome, string> = { Saved: "Saved", Failed: "Could not save" }

const status = (text: string) => <span className="status">{text}</span>

const statusOf = (editor: Work.Editor) => {
  switch (editor._tag) {
    case "Saving":
      return status("Saving…")
    case "Unscored":
      return null
    case "Scored":
      return Opt.match(editor.last, { onNone: () => null, onSome: (last) => status(outcomeText[last]) })
  }
}

const WorkRow = memo(({ model, dispatch }: Drawn<Work.Model, Work.Message>) => {
  const { editor } = model
  return (
    <li>
      {linkView(model.student, dispatch)}
      {editor._tag === "Saving"
        ? <input value={model.text} readOnly inputMode="numeric" aria-label="Score" />
        : (
          <input
            value={model.text}
            onChange={(event) => dispatch({ ...editor.typed, value: event.target.value })}
            inputMode="numeric"
            aria-label="Score"
          />
        )}
      {editor._tag === "Scored"
        ? button("Save", () => dispatch(editor.save))
        : <button type="button" disabled>Save</button>}
      {statusOf(editor)}
    </li>
  )
})

const CoursePage = memo(({ model, dispatch }: Drawn<Course.Model, Course.Message>) => {
  const { work } = model
  return (
    <section>
      {work._tag === "Loading"
        ? <p className="loading">Loading…</p>
        : work._tag === "Failed"
        ? failed(() => dispatch(work.retry))
        : (
          <ul className="submissions">
            {work.submissions.map(({ model, student }) => (
              <WorkRow key={student} model={model} dispatch={forwardTo(dispatch, "Submission", student)} />
            ))}
          </ul>
        )}
    </section>
  )
})

const StudentPage = memo(({ model, dispatch }: Drawn<Student.Model, Student.Message>) => {
  const { grades } = model
  return (
    <section>
      {grades._tag === "Loading"
        ? <p className="loading">Loading…</p>
        : grades._tag === "Failed"
        ? failed(() => dispatch(grades.retry))
        : grades._tag === "NoGrades"
        ? <p>No grades yet.</p>
        : (
          <table>
            <tbody>
              <tr>
                <th>Course</th>
                <th>Score</th>
              </tr>
              {grades.grades.map((grade) => (
                <tr key={grade.course.href}>
                  <td>{linkView(grade.course, dispatch)}</td>
                  <td>{grade.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
    </section>
  )
})

const pageView = (page: Page, dispatch: Dispatch<Message>) => {
  switch (page._tag) {
    case "Courses":
      return <p>Choose a course to grade the work handed in.</p>
    case "Course":
      return <CoursePage model={page.model} dispatch={forwardTo(dispatch, "Course")} />
    case "Student":
      return <StudentPage model={page.model} dispatch={forwardTo(dispatch, "Student")} />
    case "NotFound":
      return <p>This address names no page of the school.</p>
  }
}

export const view: View<Model, Message> = (model, dispatch) => (
  <div className="console">
    <header>
      <nav>
        <ul>
          {model.menu.map((entry) => <li key={entry.title}>{entryView(entry, dispatch)}</li>)}
        </ul>
      </nav>
      <p className="grades">{model.saved}</p>
    </header>
    <main>
      <h1>{model.title}</h1>
      {pageView(model.page, dispatch)}
    </main>
  </div>
)
