// The bell of `main.ts` in a real browser, long after the user's last click, as a timer ends: a browser may let a page
// play a sound only from an act of the user. Run by `bun run test:browsers` alone. Nothing here asks Playwright for
// anything between a click and its bell: it evaluates in WebKit as if in a gesture of the user, and any bell would ring.
import { expect, test, vi } from "vitest"
import { userEvent } from "vitest/browser"

test("the bell rings as each timer ends, and leaves at most one audio context open", async () => {
  // Every wait of the page is 8 times shorter, so that a minute takes 7.5 seconds. WebKit still plays a sound 3
  // seconds after a click, and no more after 8: a shorter minute would check nothing.
  const wait = globalThis.setTimeout
  vi.stubGlobal("setTimeout", (run: () => void, ms = 0) => wait(run, ms / 8))
  const opened: Array<AudioContext> = []
  let heard = 0
  vi.stubGlobal(
    "AudioContext",
    class extends AudioContext {
      constructor() {
        super()
        opened.push(this)
      }
      override createOscillator() {
        const tone = super.createOscillator()
        tone.addEventListener("ended", () => heard++)
        return tone
      }
    }
  )
  document.body.innerHTML = `<div id="app"></div>`
  await import("./main.ts")
  const buttons = (label: string, count: number) =>
    vi.waitUntil(() => {
      const found = [...document.querySelectorAll("button")].filter((button) => button.textContent === label)
      return found.length === count && found
    }, 20_000)
  const [add] = await buttons("Add a timer", 1)
  while (document.querySelectorAll("li").length < 2) {
    add?.click()
    await new Promise(requestAnimationFrame)
  }
  for (const less of await buttons("−", 2)) for (let minutes = 25; minutes > 1; minutes--) less.click()
  for (const start of await buttons("Start", 2)) await userEvent.click(start)
  await buttons("Again", 2)
  await new Promise((resolve) => wait(resolve, 1000))
  expect(heard).toBe(2)
  expect(opened.filter(({ state }) => state !== "closed").length).toBeLessThanOrEqual(1)
}, 40_000)
