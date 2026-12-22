import { start } from "@fgaudo/effect-tea"
import { drawInto } from "@fgaudo/effect-tea/snabbdom"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import { type AddressBar, bindAddress } from "./address.ts"
import type { CourseId, StudentId } from "./route.ts"
import { school } from "./school.ts"
import { type Grade, Records, RecordsError } from "./services.ts"
import { view } from "./view.ts"

const root = document.getElementById("app")
if (root === null) throw new Error("index.html has no #app element")

// The browser's history: a push goes to the address without loading it.
const bar: AddressBar = {
  query: () => location.search,
  push: (href) => history.pushState(null, "", href),
  popped: (listener) => {
    window.addEventListener("popstate", listener)
    return () => window.removeEventListener("popstate", listener)
  }
}

// Records kept in the page, slow to answer. The first three loads of physics fail, all the tries of one command, to
// show a failure.
const handedIn: Record<CourseId, ReadonlyArray<StudentId>> = { algebra: ["ada", "alan", "grace"], physics: ["ada"] }
const scores = new Map<string, number>([["algebra/ada", 92]])
let physicsFailures = 0
const slowly = <A>(answer: () => A) => Effect.sleep("400 millis").pipe(Effect.andThen(Effect.sync(answer)))
const records = Records.of({
  submissions: (course) => {
    if (course === "physics" && physicsFailures < 3) {
      physicsFailures += 1
      return Effect.sleep("400 millis").pipe(Effect.andThen(Effect.fail(new RecordsError({ cause: course }))))
    }
    return slowly(() =>
      handedIn[course].map((student) => ({ student, score: Opt.fromNullishOr(scores.get(`${course}/${student}`)) }))
    )
  },
  grades: (student) =>
    slowly(() =>
      (Object.keys(handedIn) as ReadonlyArray<CourseId>).flatMap((course): ReadonlyArray<Grade> => {
        const score = scores.get(`${course}/${student}`)
        return score === undefined ? [] : [{ course, score }]
      })
    ),
  grade: (course, student, score) =>
    slowly(() => {
      scores.set(`${course}/${student}`, score)
    })
})

const { app, run } = start(school, { flags: { query: location.search } })
drawInto(root, { app, view })
const unbind = bindAddress(app, bar)
Effect.runFork(
  run.pipe(
    Effect.provideService(Records, records),
    // Once the program has died, the history is the browser's alone.
    Effect.ensuring(Effect.sync(unbind)),
    // The failure of a program that dies is reported; an interruption is no crash.
    Effect.tapCause((cause) => (Cause.hasInterruptsOnly(cause) ? Effect.void : Effect.logError(cause)))
  )
)
