import { expect, test } from "bun:test"
import { spawnSync } from "node:child_process"
import * as path from "node:path"

const root = path.join(import.meta.dir, "../..")

/** The errors in the examples that a project meets which copies this view, with `strict` and the options given. */
const errorsOf = (...options: ReadonlyArray<string>): ReadonlyArray<string> => {
  const strictAlone =
    "--ignoreConfig --noEmit --strict --skipLibCheck --allowImportingTsExtensions --types bun --target es2022 " +
    "--lib es2022,dom,dom.iterable --module esnext --moduleResolution bundler --customConditions bun"
  const { status, stdout } = spawnSync(
    path.join(root, "node_modules/.bin/tsc"),
    [...strictAlone.split(" "), ...options, "examples/volume/view.ts"],
    { cwd: root, encoding: "utf8" }
  )
  if (status === null) throw new Error("tsc did not run")
  return stdout.split("\n").filter((line) => /^\S.*error TS/.test(line)).map((line) =>
    line.replace(/: error (TS\d+).*/, " $1")
  )
}

test("the view compiles in a project with exactOptionalPropertyTypes beside strict", () => {
  expect(errorsOf("--exactOptionalPropertyTypes")).toEqual([])
})

// The handlers of `heard` are spread into `on`, whose type is snabbdom's: without `exactOptionalPropertyTypes`, a
// handler that a case leaves out is `undefined` there.
test.failing("the view compiles in a project with strict alone, the one option that the guide asks for", () => {
  expect(errorsOf()).toEqual([])
})
