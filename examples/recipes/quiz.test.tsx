// The quiz, whose program acts as its `input` changes: its steps, and when the page hears of them. React draws with its
// own scheduler, with no `act`, as on a page. `bun run test:browsers` runs this file too, in each browser.
import { reject } from "@fgaudo/effect-tea"
import { Host } from "@fgaudo/effect-tea/react"
import { applyAll } from "@fgaudo/effect-tea/testing"
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import * as Opt from "effect/Option"
import { Activity, type ReactNode, startTransition, StrictMode, Suspense, use, useLayoutEffect, useState } from "react"
import { using } from "../page.test_dom.ts"
import { answer, type Answered, type Input, Message, Quiz, view } from "./quiz.tsx"

const none = Opt.none<string>()
const one = Opt.some("One?")
const two = Opt.some("Two?")
const answered = (question: string, text: string): Answered => ({ _tag: "Answered", question, text })

describe("a step of the answer", () => {
  const changed = (question: Input["question"]) => Message.QuestionChanged({ question })
  const typed = (value: string) => Message.TextTyped({ value })
  const under = (question: Input["question"]) => (message: Message) => answer.update(message, { question })

  test("another question takes the place of the one before, whose answer goes to the page", () => {
    const { events: first, state } = applyAll(under(one), [changed(one), typed("1")], { asked: none, text: "" })
    expect([state, first]).toEqual([{ asked: one, text: "1" }, []])
    for (const next of [two, none]) {
      const { events, state: after } = applyAll(under(next), [changed(next)], state)
      expect([after, events]).toEqual([{ asked: next, text: "" }, [answered("One?", "1")]])
    }
  })

  test("nothing goes to the page where nothing was written", () => {
    expect(applyAll(under(two), [changed(two)], { asked: one, text: "" }).events).toEqual([])
  })

  test("a change already acted on, and one to a question that is no more asked, are rejected", () => {
    expect(under(one)(changed(one))({ asked: one, text: "1" })).toBe(reject)
    expect(under(two)(changed(one))({ asked: none, text: "" })).toBe(reject)
  })

  test("a text is taken for the question acted on alone", () => {
    expect(under(two)(typed("1"))({ asked: one, text: "" })).toBe(reject)
    expect(under(none)(typed("1"))({ asked: none, text: "" })).toBe(reject)
  })
})

describe("on a page", () => {
  let createRoot: typeof import("react-dom/client").createRoot
  let flushSync: typeof import("react-dom").flushSync
  // React DOM reads the DOM as it loads, so it is loaded once there is one.
  beforeAll(async () => {
    GlobalRegistrator.register()
    createRoot = (await import("react-dom/client")).createRoot
    flushSync = (await import("react-dom")).flushSync
  })
  afterAll(() => GlobalRegistrator.unregister())

  /** Draws a page in one commit, which ends, with its layout effects, before each `draw` returns. */
  const drawn = async (
    first: ReactNode,
    work: (page: {
      readonly draw: (node: ReactNode) => void
      readonly type: (text: string) => void
      readonly field: () => HTMLInputElement
      readonly shown: () => ReadonlyArray<string | null | undefined>
      readonly until: (isSo: () => boolean) => Promise<void>
    }) => Promise<void> | void
  ) => {
    const page = document.body.appendChild(document.createElement("div"))
    const root = createRoot(page)
    const field = () => page.querySelector("input") as HTMLInputElement
    const draw = (node: ReactNode) => flushSync(() => root.render(node))
    try {
      draw(first)
      await work({
        draw,
        type: (text) => flushSync(() => using(() => text)(field())),
        field,
        shown: () => [page.textContent, page.querySelector("input")?.value],
        until: async (isSo) => {
          for (let turn = 0; turn < 1000 && !isSo(); turn++) await new Promise((resolve) => setTimeout(resolve))
          expect(isSo()).toBe(true)
        }
      })
    } finally {
      root.unmount()
      // React ends its work, and `Host` its run, in later tasks, which read the DOM.
      await new Promise((resolve) => setTimeout(resolve, 20))
      page.remove()
    }
  }

  test("the page hears the answer in the commit that gives another question, and the field keeps its focus", async () => {
    const heard: Array<Answered> = []
    const quiz = (question: Input["question"]) => (
      <Quiz
        question={question}
        onAnswer={(answer) => void heard.push(answer)}
      />
    )
    await drawn(quiz(one), ({ draw, field, shown, type }) => {
      const before = field()
      before.focus()
      type("1")
      expect([shown(), heard]).toEqual([["One?", "1"], []])
      draw(quiz(two))
      expect([shown(), heard]).toEqual([["Two?", ""], [answered("One?", "1")]])
      expect(field()).toBe(before)
      expect(document.activeElement).toBe(before)
      type("2")
      draw(quiz(none))
      expect(shown()).toEqual(["Wait for the next question.", undefined])
      expect(heard).toEqual([answered("One?", "1"), answered("Two?", "2")])
    })
  })

  // As the answer of a server brings it. A message sent in a later task, as a subscription's, would come after the paint.
  test("the page hears the answer before the browser paints a question that comes by itself", async () => {
    const heard: Array<Answered> = []
    const before: Array<ReadonlyArray<Answered>> = []
    let ask = (_: Input["question"]) => {}
    const Page = () => {
      const [question, setQuestion] = useState<Input["question"]>(one)
      ask = (question) => startTransition(() => setQuestion(question))
      // The microtask comes once React has ended the commit, and before the paint.
      useLayoutEffect(() => queueMicrotask(() => before.push([...heard])), [question])
      return <Quiz question={question} onAnswer={(answer) => void heard.push(answer)} />
    }
    await drawn(<Page />, async ({ type, until }) => {
      await until(() => before.length === 1)
      type("1")
      ask(two)
      await until(() => before.length === 2)
      expect(before).toEqual([[], [answered("One?", "1")]])
    })
  })

  test("under StrictMode, which sends a change twice, the page hears each answer once", async () => {
    const heard: Array<Answered> = []
    const ignored: Array<string> = []
    const quiz = (question: Input["question"]) => (
      <StrictMode>
        <Host
          program={answer}
          input={{ question }}
          options={{ onIgnored: ({ message }) => void ignored.push(message._tag) }}
          onEvent={(answer) => void heard.push(answer)}
          view={view}
        />
      </StrictMode>
    )
    await drawn(quiz(one), ({ draw, shown, type }) => {
      type("1")
      ignored.length = 0
      draw(quiz(two))
      expect([shown(), heard, ignored]).toEqual([["Two?", ""], [answered("One?", "1")], ["QuestionChanged"]])
    })
  })

  test("a page that gives a third question in the commit of the second is answered of the first alone", async () => {
    const heard: Array<Answered> = []
    let ask = (_: Input["question"]) => {}
    const Page = () => {
      const [question, setQuestion] = useState<Input["question"]>(one)
      ask = setQuestion
      useLayoutEffect(() => {
        if (question === two) setQuestion(Opt.some("Three?"))
      }, [question])
      return <Quiz question={question} onAnswer={(answer) => void heard.push(answer)} />
    }
    await drawn(<Page />, ({ shown, type }) => {
      type("1")
      flushSync(() => ask(two))
      expect([shown(), heard]).toEqual([["Three?", ""], [answered("One?", "1")]])
      type("3")
      flushSync(() => ask(none))
      expect(heard).toEqual([answered("One?", "1"), answered("Three?", "3")])
    })
  })

  test("the page hears the answer though a part of the view suspends as it draws the question", async () => {
    const heard: Array<Answered> = []
    const loading = new Promise<void>(() => {})
    const Picture = ({ of }: Readonly<{ of: Input["question"] }>) => {
      if (Opt.contains(of, "Two?")) use(loading)
      return " (picture)"
    }
    const quiz = (question: Input["question"]) => (
      <Host
        program={answer}
        input={{ question }}
        onEvent={(answer) => void heard.push(answer)}
        view={(viewModel, dispatch) => (
          <>
            {view(viewModel, dispatch)}
            <Suspense fallback=" (loading)">
              <Picture of={viewModel.question} />
            </Suspense>
          </>
        )}
      />
    )
    await drawn(quiz(one), ({ draw, shown, type }) => {
      type("1")
      draw(quiz(two))
      expect(shown()[0]).toContain("(loading)")
      expect(heard).toEqual([answered("One?", "1")])
    })
  })

  test("shown again by Activity, it takes the question anew, and what was written is lost", async () => {
    const heard: Array<Answered> = []
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Quiz question={one} onAnswer={(answer) => void heard.push(answer)} />
      </Activity>
    )
    await drawn(page("visible"), async ({ draw, field, shown, type, until }) => {
      type("1")
      draw(page("hidden"))
      await new Promise((resolve) => setTimeout(resolve, 20))
      draw(page("visible"))
      await until(() => field().value === "")
      type("again")
      expect([shown(), heard]).toEqual([["One?", "again"], []])
    })
  })
})
