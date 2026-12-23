// Each link is a real one, with its address: the browser opens it in a tab of its own, as it does any link, and a
// plain click is the program's. Each page is drawn through a dispatch of its own, and each piece of
// work through one by its student, so snabbdom's `thunk` draws again only what changed.
import { type Dispatch, forwardTo } from "@fgaudo/effect-tea"
import type { View } from "@fgaudo/effect-tea/snabbdom"
import * as Opt from "effect/Option"
import { h, thunk, type VNode } from "snabbdom"
import type * as Course from "./course.ts"
import type { Link, LinkFollowed } from "./route.ts"
import type { Outcome } from "./save.ts"
import type { Entry, Message, Model, Page } from "./school.ts"
import type * as Student from "./student.ts"
import type * as Work from "./submission.ts"

// A click with a modifier key, or with a button other than the main one, is the browser's.
const opensHere = (event: MouseEvent): boolean =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey

const anchor = (href: string, title: string, follow: LinkFollowed, dispatch: Dispatch<LinkFollowed>): VNode =>
  h("a", {
    props: { href },
    on: {
      click: (event: MouseEvent) => {
        if (!opensHere(event)) return
        event.preventDefault()
        dispatch(follow)
      }
    }
  }, title)

const linkView = (link: Link, dispatch: Dispatch<LinkFollowed>): VNode =>
  anchor(link.href, link.title, link.follow, dispatch)

const entryView = (entry: Entry, dispatch: Dispatch<Message>): VNode =>
  entry._tag === "Here"
    ? h("li", h("strong", { attrs: { "aria-current": "page" } }, entry.title))
    : h("li", anchor(entry.href, entry.title, entry.follow, dispatch))

const button = <M>(label: string, message: M, dispatch: Dispatch<M>): VNode =>
  h("button", { props: { type: "button", disabled: false }, on: { click: () => dispatch(message) } }, label)

const failed = <M>(retry: M, dispatch: Dispatch<M>): VNode =>
  h("div.failed", [h("p", "Could not load"), button("Retry", retry, dispatch)])

const outcomeText: Record<Outcome, string> = { Saved: "Saved", Failed: "Could not save" }

const statusOf = (editor: Work.Editor): ReadonlyArray<string> => {
  switch (editor._tag) {
    case "Saving":
      return ["Saving…"]
    case "Unscored":
      return []
    case "Scored":
      return Opt.toArray(editor.last).map((last) => outcomeText[last])
  }
}

const workView: View<Work.Model, Work.Message> = (model, dispatch) => {
  const { editor } = model
  return h("li", [
    linkView(model.student, dispatch),
    h("input", {
      props: { value: model.text, readOnly: editor._tag === "Saving", inputMode: "numeric", ariaLabel: "Score" },
      on: editor._tag === "Saving"
        ? {}
        : { input: (event: Event) => dispatch({ ...editor.typed, value: (event.target as HTMLInputElement).value }) }
    }),
    editor._tag === "Scored"
      ? button("Save", editor.save, dispatch)
      : h("button", { props: { type: "button", disabled: true } }, "Save"),
    ...statusOf(editor).map((text) => h("span.status", text))
  ])
}

const courseView: View<Course.Model, Course.Message> = (model, dispatch) => {
  const { work } = model
  return h("section", [
    work._tag === "Loading"
      ? h("p.loading", "Loading…")
      : work._tag === "Failed"
      ? failed(work.retry, dispatch)
      : h(
        "ul.submissions",
        work.submissions.map(({ model, student }) =>
          thunk("li", student, workView, [model, forwardTo(dispatch, "Submission", student)])
        )
      )
  ])
}

const studentView: View<Student.Model, Student.Message> = (model, dispatch) => {
  const { grades } = model
  return h("section", [
    grades._tag === "Loading"
      ? h("p.loading", "Loading…")
      : grades._tag === "Failed"
      ? failed(grades.retry, dispatch)
      : grades._tag === "NoGrades"
      ? h("p", "No grades yet.")
      : h("table", [
        h("tr", [h("th", "Course"), h("th", "Score")]),
        ...grades.grades.map((grade) => h("tr", [h("td", linkView(grade.course, dispatch)), h("td", grade.score)]))
      ])
  ])
}

const pageView = (page: Page, dispatch: Dispatch<Message>): VNode => {
  switch (page._tag) {
    case "Courses":
      return h("p", "Choose a course to grade the work handed in.")
    case "Course":
      return thunk("section", "course", courseView, [page.model, forwardTo(dispatch, "Course")])
    case "Student":
      return thunk("section", "student", studentView, [page.model, forwardTo(dispatch, "Student")])
    case "NotFound":
      return h("p", "This address names no page of the school.")
  }
}

export const view: View<Model, Message> = (model, dispatch) =>
  h("div.console", [
    h("header", [
      h("nav", h("ul", model.menu.map((entry) => entryView(entry, dispatch)))),
      h("p.grades", model.saved)
    ]),
    h("main", [h("h1", model.title), pageView(model.page, dispatch)])
  ])
