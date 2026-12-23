// What the tools that check the package as it is installed share: a project of its own outside the repository, with the
// package packed into it.
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import { Failed, repository, step } from "./cli.ts"

export const readJson = Effect.fnUntraced(function*(path: string) {
  const fs = yield* FileSystem.FileSystem
  return JSON.parse(yield* fs.readFileString(path))
})

// The version of a package installed in `root`: the repository's, which is the lockfile's, when none is given.
export const versionOf = Effect.fnUntraced(function*(name: string, root?: string) {
  const { join } = yield* Path.Path
  const manifest = yield* readJson(join(root ?? (yield* repository), "node_modules", name, "package.json"))
  return manifest.version as string
})

// A directory of its own, which `keep` leaves for a look, and the name of the tarball of the package packed into it.
export const packedProject = Effect.fnUntraced(function*(name: string, keep: boolean) {
  const fs = yield* FileSystem.FileSystem
  const dir = yield* Effect.acquireRelease(
    fs.makeTempDirectory({ prefix: `effect-tea-${name}-` }),
    (dir) => keep ? Console.log(`kept ${dir}`) : Effect.orDie(fs.remove(dir, { recursive: true, force: true }))
  )
  yield* step(yield* repository, "bun", ["pm", "pack", "--quiet", "--destination", dir])
  const [tarball] = yield* fs.glob("*.tgz", { root: dir })
  if (tarball === undefined) return yield* new Failed({ message: "The package was not packed" })
  return { dir, tarball }
})

// Installs what the project's `package.json` names, and `packages` beside it.
export const install = (dir: string, packages: ReadonlyArray<string> = []) =>
  step(dir, "npm", ["install", "--no-audit", "--no-fund", "--loglevel=error", ...packages])

// Copies `names` of the examples of the package installed: what is checked is what is packed.
export const copyExamples = Effect.fnUntraced(function*(dir: string, names: ReadonlyArray<string>) {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path
  for (const name of names) {
    yield* fs.copy(join(dir, "node_modules/@fgaudo/effect-tea/examples", name), join(dir, "examples", name))
  }
})
