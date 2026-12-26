// The README's tests as a user runs them, under Vitest and Node, and one of a view with `messagesSentBy`: each on the
// README's program, and on one broken on purpose, where the runner must mark the tests that find it as failed. A right
// program passes whether or not its property is awaited, so it alone would not show a test that checks nothing.
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as ChildProcess from "effect/process/ChildProcess"
import { exec, Failed } from "../cli.ts"

// Loaded before the tests' imports, since snabbdom reads `window` as it loads: as the doc comment of `messagesSentBy`
// says.
const runners = {
  vitest: {
    imports: `import { expect, test } from "vitest"`,
    args: (file: string) => ["node_modules/vitest/vitest.mjs", "run", file, "--reporter=tap-flat"]
  },
  node: {
    imports: `import { expect } from "expect"\nimport { test } from "node:test"`,
    args: (file: string) => ["--import", "./window.ts", "--test", "--test-reporter=tap", file]
  }
}

const viewTest = `test("the view sends what its view model holds", () => {
  expect(messagesSentBy(view, counter.makeViewModel({ count: 1 }))).toEqual(["Decrement", "Increment"])
})
`

// The tests, and whether each passes on the broken program, whose view model holds the wrong message for "−".
const whole = `decrement: "Decrement"`
const broken = `decrement: "Increment"`
const passesBroken: Readonly<Record<string, boolean>> = {
  "rejects going below zero": true,
  "the view model holds what update accepts, all of it": false,
  "the view sends what its view model holds": false
}

// Whether a test passed, by the lines of TAP that both runners print: `undefined` where none names it.
const passed = (tap: string, name: string): boolean | undefined => {
  const line = tap.split("\n").find((line) => /^\s*(not )?ok \d+ /.test(line) && line.includes(name))
  return line === undefined ? undefined : !line.trimStart().startsWith("not ")
}

/** Writes the tests in the project of `dir`, whose `window.ts` and `examples/counter` are there, and runs them. */
export const runTests = Effect.fnUntraced(function*(dir: string, readme: string, quickStart: string) {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path
  const tests = /^### With its tests$[\s\S]*?^```ts$\n([\s\S]*?)^```$/m.exec(readme)?.[1]
  if (tests === undefined) return yield* new Failed({ message: "The README has no tests" })
  const unknown = [...tests.matchAll(/^test\("([^"]+)"/gm)].flatMap(([, name = ""]) =>
    name in passesBroken ? [] : [name]
  )
  if (unknown.length > 0) {
    return yield* new Failed({ message: `Not in \`passesBroken\`, of the README's tests: ${unknown.join(", ")}` })
  }
  if (quickStart.split(whole).length !== 2) {
    return yield* new Failed({ message: `The quick start has not one ${whole}, which is broken on purpose` })
  }
  yield* fs.writeFileString(
    join(dir, "vitest.config.ts"),
    `export default { test: { setupFiles: ["./window.ts"] } }\n`
  )
  const runs = Object.entries(runners).flatMap(([runner, how]) => [
    { runner, ...how, kind: "right", program: quickStart },
    { runner, ...how, kind: "broken", program: quickStart.replace(whole, broken) }
  ])
  const problems = yield* Effect.forEach(
    runs,
    Effect.fnUntraced(function*({ args, imports, kind, program, runner }) {
      const file = `${runner}.${kind}.test.ts`
      const text = `${imports}
import { dispatchViolations } from "@fgaudo/effect-tea/testing"
import { messagesSentBy } from "@fgaudo/effect-tea/snabbdom/testing"
import * as fc from "fast-check"
import { view } from "./examples/counter/view-snabbdom.ts"
${program}
${tests}
${viewTest}`
      yield* fs.writeFileString(join(dir, file), text)
      const { exitCode, stderr, stdout } = yield* exec(ChildProcess.make("node", args(file), { cwd: dir }))
      const wrong = Object.entries(passesBroken).flatMap(([name, passes]) => {
        const expected = kind === "right" || passes
        const found = passed(stdout, name)
        const said = found === undefined ? "not run" : found ? "passed" : "failed"
        return found === expected ? [] : [`${file}: "${name}" is ${said}, not ${expected ? "passed" : "failed"}`]
      })
      if ((exitCode === 0) !== (kind === "right")) wrong.push(`${file}: ${runner} exited with ${exitCode}`)
      yield* Console.log(`${runner}, the tests on the ${kind} program: ${wrong.length === 0 ? "ok" : "failed"}`)
      return wrong.length === 0 ? [] : [...wrong, stdout, stderr]
    }),
    { concurrency: "unbounded" }
  )
  if (problems.flat().length > 0) return yield* new Failed({ message: problems.flat().join("\n") })
})
