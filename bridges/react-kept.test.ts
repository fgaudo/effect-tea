// What `Host` keeps of what it was given, once it is done with it. In a file of its own, which `bun test` alone runs: the
// browsers that run `react.test.ts` give no test their collector. Each test runs in a process of its own, since what the
// others leave on the stack may keep an object that nothing holds.
import { program } from "@fgaudo/effect-tea"
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect } from "bun:test"
import * as Effect from "effect/Effect"
import { act, Activity, createElement, type ReactNode } from "react"
import type { Root } from "react-dom/client"
import { collectGarbage, heapTest } from "../test/gc.test_helper.ts"
import type { Fork } from "./react.ts"

let bridge: typeof import("./react.ts")
let root: Root
let flushSync: typeof import("react-dom").flushSync

beforeAll(async () => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  bridge = await import("./react.ts")
  flushSync = (await import("react-dom")).flushSync
  const { createRoot } = await import("react-dom/client")
  root = createRoot(document.body.appendChild(document.createElement("main")))
})
afterAll(async () => {
  await act(async () => root.unmount())
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false })
  await GlobalRegistrator.unregister()
})

type PriceChanged = Readonly<{ _tag: "PriceChanged"; price: number }>
type Shown = Readonly<{ price: number }>

const offer = program<{ state: number; model: Shown; external: PriceChanged }>().make({
  init: { state: 0 },
  external: ({ price }) => () => ({ state: price }),
  makeModel: (price) => ({ price })
})

const fork: Fork<never> = (run) => Effect.runFork(run)

const kept = (name: string, body: () => Promise<void>) => heapTest(import.meta.url, name, body, 30_000)

describe("what Host lets go of", () => {
  const many = 20
  // A collection may still find some of them in a register or on the stack.
  const few = 5

  // Renders `many` offers for each mode in turn, each told a message of that render, and gives how many of the messages
  // told, and of the models drawn, are left of each render.
  const left = async (modes: ReadonlyArray<"visible" | "hidden">) => {
    const told: Array<Array<WeakRef<object>>> = modes.map(() => [])
    const drawn: Array<Array<WeakRef<object>>> = modes.map(() => [])
    const nodes = (mode: "visible" | "hidden", render: number): ReactNode =>
      Array.from({ length: many }, (_, key) => {
        const tell: PriceChanged = { _tag: "PriceChanged", price: render * many + key }
        told[render]?.push(new WeakRef(tell))
        const view = (model: Shown) => {
          drawn[render]?.push(new WeakRef(model))
          return model.price
        }
        return createElement(Activity, {
          key,
          mode,
          children: createElement(
            bridge.Host<number, Shown, never, never, never, never, never, never, PriceChanged>,
            { program: offer, tell, fork, view }
          )
        })
      })
    await act(async () => root.render(null))
    for (const [render, mode] of modes.entries()) await act(async () => root.render(nodes(mode, render)))
    for (let collections = 0; collections < 8; collections += 1) {
      // A `WeakRef` keeps its target until the current job ends.
      await new Promise((resolve) => setTimeout(resolve, 0))
      collectGarbage()
    }
    const alive = (refs: ReadonlyArray<WeakRef<object>>) => new Set(refs.flatMap((ref) => ref.deref() ?? [])).size
    return { told: told.map(alive), drawn: drawn.map(alive) }
  }

  // React keeps the props of the last render, and of the one before it.
  kept("each message told, the one of the first step too, once others are told", async () => {
    const { told } = await left(["visible", "visible", "visible", "visible", "visible"])
    for (const kept of told.slice(0, 3)) expect(kept).toBeLessThan(few)
  })

  kept("what an ended program died of, once the next one goes on", async () => {
    const errors: Array<WeakRef<Error>> = []
    let fails = true
    const fragile = program<{ state: number; external: PriceChanged }>().make({
      init: { state: 0 },
      external: () => (state) => {
        if (!fails) return { state }
        const error = new Error("No price")
        errors.push(new WeakRef(error))
        throw error
      },
      makeModel: (state) => state
    })
    const nodes = (mode: "visible" | "hidden", price: number): ReactNode =>
      Array.from({ length: many }, (_, key) =>
        createElement(Activity, {
          key,
          mode,
          children: createElement(
            bridge.Host<number, number, never, never, never, never, never, never, PriceChanged>,
            { program: fragile, ...(price > 0 && { tell: { _tag: "PriceChanged", price } }), fork, view: () => null }
          )
        }))
    const reportError = globalThis.reportError
    globalThis.reportError = () => {}
    // Told, and hidden, in the task that mounts each: its run dies as it begins, and no boundary gets what it died of.
    await act(async () => {
      flushSync(() => root.render(nodes("visible", 0)))
      flushSync(() => root.render(nodes("visible", 1)))
      flushSync(() => root.render(nodes("hidden", 1)))
    })
    globalThis.reportError = reportError
    fails = false
    for (const price of [2, 3, 4]) await act(async () => root.render(nodes("visible", price)))
    for (let collections = 0; collections < 8; collections += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      collectGarbage()
    }
    expect(errors).toHaveLength(many)
    expect(errors.filter((error) => error.deref() !== undefined).length).toBeLessThan(few)
  })

  kept("the program that Activity ended, once the next one goes on", async () => {
    const { drawn } = await left(["visible", "hidden", "visible", "visible", "visible", "visible"])
    for (const kept of drawn.slice(0, 3)) expect(kept).toBeLessThan(few)
  })
})
