import { test } from "bun:test"
import { spawnSync } from "node:child_process"
import { relative } from "node:path"
import { fileURLToPath } from "node:url"
import * as V8 from "node:v8"

/** A full, synchronous collection: Bun's own, or V8's, which Node exposes under `--expose-gc` (`bun run test:node`). */
export const collectGarbage = (): void => {
  if (typeof Bun !== "undefined") Bun.gc(true)
  else if (globalThis.gc !== undefined) globalThis.gc()
  else throw new Error("No collector to call: Node needs --expose-gc")
}

/**
 * Collects until `gone` holds, each time once the current job has ended, since a `WeakRef` keeps its target until then.
 * JavaScriptCore may find what nobody holds for some collections more, in a process that other tests have warmed: 31
 * were needed in the suite, and 104 in a hotter process, whatever the time between two, where without its optimizing
 * compilers no more than 20 were. So the count is far above that, and only a test that fails makes them all.
 */
export const collectUntil = async (gone: () => boolean): Promise<void> => {
  for (let collection = 0; collection < 400 && !gone(); collection++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    collectGarbage()
  }
}

// The spaces of V8 that hold the objects a program makes. Its other spaces hold the code that it compiles, and the
// bytecode and data of that code ("trusted"): they grow as functions are optimized, and when depends on how loaded the
// machine is, by tens of kB on a fast one and more on a slow one.
const objectSpaces = new Set(["new_space", "old_space", "new_large_object_space", "large_object_space"])

/** The bytes of the heap that objects use: on V8, without the code it compiles; on Bun, the heap as it reports it. */
const objectHeap = (): number =>
  typeof Bun !== "undefined"
    ? process.memoryUsage().heapUsed
    : V8.getHeapSpaceStatistics().reduce(
      (used, space) => objectSpaces.has(space.space_name) ? used + space.space_used_size : used,
      0
    )

/**
 * The bytes that objects use once what is gone is collected: the least of a few reads, each after a macrotask and a
 * collection, since what a read finds that is gone at the next is no part of what is kept.
 */
export const heapKept = async (): Promise<number> => {
  let least = Infinity
  for (let read = 0; read < 5; read++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    collectGarbage()
    least = Math.min(least, objectHeap())
  }
  return least
}

const alone = "EFFECT_TEA_HEAP_TEST_ALONE"

/**
 * A test that reads the heap, in the file at `url`, whose `import.meta.url` it is. `bun test` runs every file in one
 * process, whose heap grows and shrinks with what the other files leave: there the test runs itself again, alone in a
 * process of its own. Node gives each file a process already.
 */
export const heapTest = (url: string, name: string, body: () => Promise<void>, timeout: number): void => {
  if (typeof Bun === "undefined" || process.env[alone] !== undefined) {
    test(name, body, timeout)
    return
  }
  // `spawnSync` ends a process that hangs: the timeout of a test cannot, while the call blocks.
  test(name, () => {
    const pattern = `${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`
    const ran = spawnSync(process.execPath, ["test", relative(process.cwd(), fileURLToPath(url)), "-t", pattern], {
      // JavaScriptCore counts the code that it compiles in the heap. What its last compiler, FTL, makes comes late, and
      // was most of what the heap of a run that keeps nothing grew by between two reads: 70 to 80 kB, and 1 to 6 without.
      env: { ...process.env, [alone]: "1", BUN_JSC_useFTLJIT: "0" },
      encoding: "utf8",
      timeout: 2 * timeout
    })
    if (ran.status !== 0) {
      throw new Error(`Alone, it failed (${ran.signal ?? ran.status}):\n${ran.stdout}${ran.stderr}`)
    }
  }, Infinity)
}
