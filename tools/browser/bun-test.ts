// Stands in for `bun:test` in a real browser: Vitest, and `spyOn`, which it keeps under `vi`. A test that asks
// `bun:test` for another name that Vitest lacks fails in the browsers until it is added here.
import { vi } from "vitest"

export * from "vitest"
export const spyOn = vi.spyOn
