import { start } from "@fgaudo/effect-tea"
import { drawInto } from "@fgaudo/effect-tea/snabbdom"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Opt from "effect/Option"
import * as Queue from "effect/Queue"
import * as Stream from "effect/Stream"
import type { CourseId, StudentId } from "./route.ts"
import { school } from "./school.ts"
import { Address, type Grade, Records, RecordsError } from "./services.ts"
import { view } from "./view.ts"

const root = document.getElementById("app")
if (root === null) throw new Error("index.html has no #app element")

// The browser's history: a push goes to the address without loading it, and each back or forward gives the query of
// the address it went to.
const address = Address.of({
  push: (href) => Effect.sync(() => history.pushState(null, "", href)),
  popped: Stream.callback<string>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const popped = () => Queue.offerUnsafe(queue, location.search)
        window.addEventListener("popstate", popped)
        return popped
      }),
      (popped) => Effect.sync(() => window.removeEventListener("popstate", popped))
    )
  )
})

// Records kept in the page, slow to answer. The first three loads of physics fail, all the tries of one command, to
// show a failure. Each grade saved is told to whoever listens to `saved` then.
const handedIn: Record<CourseId, ReadonlyArray<StudentId>> = { algebra: ["ada", "alan", "grace"], physics: ["ada"] }
const scores = new Map<string, number>([["algebra/ada", 92]])
let physicsFailures = 0
const listeners = new Set<() => void>()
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
      for (const listener of listeners) listener()
    }),
  saved: Stream.callback<void>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const listener = () => Queue.offerUnsafe(queue, undefined)
        listeners.add(listener)
        return listener
      }),
      (listener) => Effect.sync(() => listeners.delete(listener))
    )
  )
})

const { app, run } = start(school, { flags: { query: location.search } })
drawInto(root, { app, view })
Effect.runFork(
  run.pipe(
    Effect.provideService(Address, address),
    Effect.provideService(Records, records),
    // The failure of a program that dies is reported; an interruption is no crash.
    Effect.tapCause((cause) => (Cause.hasInterruptsOnly(cause) ? Effect.void : Effect.logError(cause)))
  )
)
