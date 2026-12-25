// The bell of `main.tsx` in a real browser, long after the user's last click, as a timer ends: a browser may let a page
// play a sound only from an act of the user. Run by `bun run test:browsers` alone. Nothing here asks Playwright for
// anything between a click and its bell: it evaluates in WebKit as if in a gesture of the user, and any bell would ring.
import { expect, test, vi } from "vitest"
import { userEvent } from "vitest/browser"

test("the bell rings as each timer ends or not at all, and leaves at most one audio context open", async () => {
  // Every wait of the page is 8 times shorter, so that a minute takes 7.5 seconds. WebKit still plays a sound 3
  // seconds after a click, and no more after 8: a shorter minute would check nothing.
  const wait = globalThis.setTimeout
  vi.stubGlobal("setTimeout", (run: () => void, ms = 0) => wait(run, ms / 8))
  // The page measures its waits, so its clock runs 8 times faster.
  const now = performance.now.bind(performance)
  vi.spyOn(performance, "now").mockImplementation(() => now() * 8)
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
        // A wave of 0 Hz stands still: the tone starts and ends as any other, and whoever runs the tests hears nothing.
        tone.frequency.value = 0
        tone.addEventListener("ended", () => heard++)
        return tone
      }
    }
  )
  document.body.innerHTML = `<div id="app"></div>`
  await import("./main.tsx")
  const buttons = (label: string, count: number) =>
    vi.waitUntil(() => {
      const found = [...document.querySelectorAll("button")].filter((button) => button.textContent === label)
      return found.length === count && found
    }, 20_000)
  const [add] = await buttons("Add a timer", 1)
  add?.click()
  for (const less of await buttons("−", 2)) for (let minutes = 25; minutes > 1; minutes--) less.click()
  for (const start of await buttons("Start", 2)) await userEvent.click(start)
  await buttons("Again", 2)
  await new Promise((resolve) => wait(resolve, 1000))
  expect(heard).toBe(2)
  expect(opened.filter(({ state }) => state !== "closed").length).toBeLessThanOrEqual(1)

  // A browser holds the sound of a page back, as during a call: a timer that ends meanwhile rings no later.
  const [again] = await buttons("Again", 2)
  again?.click()
  const [less] = await buttons("−", 1)
  for (let minutes = 25; minutes > 1; minutes--) less?.click()
  const [start] = await buttons("Start", 1)
  await userEvent.click(start!)
  await Promise.all(opened.map((audio) => audio.suspend()))
  await buttons("Again", 2)
  const [last] = await buttons("Again", 2)
  await userEvent.click(last!)
  await new Promise((resolve) => wait(resolve, 1000))
  expect(heard).toBe(2)
}, 60_000)
