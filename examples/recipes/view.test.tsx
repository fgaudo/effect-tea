// The recipes drawn with React, in a DOM: a key pressed anywhere, and a part that gives up what it holds as it leaves,
// and tells the page around it what it holds.
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test"
import { act, type ReactNode, StrictMode } from "react"
import { Booking, type Client } from "./booking.tsx"
import { Checkout } from "./checkout.tsx"
import { Menu } from "./menu.tsx"

let createRoot: typeof import("react-dom/client").createRoot

// React DOM reads the DOM as it loads, so it is loaded once there is one.
beforeAll(async () => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  createRoot = (await import("react-dom/client")).createRoot
})
afterAll(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false })
  await GlobalRegistrator.unregister()
})

const drawn = (node: ReactNode) => {
  const page = document.body.appendChild(document.createElement("div"))
  const root = createRoot(page)
  act(() => root.render(node))
  return {
    page,
    draw: (node: ReactNode) => act(() => root.render(node)),
    click: () => act(() => page.querySelector("button")?.click()),
    leave: () => act(() => root.unmount())
  }
}

test("Escape, pressed anywhere, closes the menu that a click has just opened", () => {
  const added = spyOn(document, "addEventListener")
  const removed = spyOn(document, "removeEventListener")
  const keydowns = (calls: ReadonlyArray<ReadonlyArray<unknown>>) =>
    calls.filter(([type]) => type === "keydown").map(([, listener]) => listener)
  const { click, leave, page } = drawn(<Menu />)
  added.mockClear()
  const press = (key: string) =>
    act(() => void document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })))
  press("Escape")
  click()
  press("a")
  expect(page.querySelector("nav")).not.toBeNull()
  press("Escape")
  expect(page.querySelector("nav")).toBeNull()
  // The one listener of the open menu is gone with it.
  expect(keydowns(added.mock.calls)).toHaveLength(1)
  expect(keydowns(removed.mock.calls)).toEqual(keydowns(added.mock.calls))
  leave()
  added.mockRestore()
  removed.mockRestore()
})

describe("a part that holds a seat", () => {
  /** A client whose requests each wait for `answer`, and the seats given up, in order. */
  const clientOf = () => {
    const waiting: Array<(id: string) => void> = []
    const givenUp: Array<string> = []
    const asked: Array<() => void> = []
    const client: Client = {
      reserve: () =>
        new Promise((resolve) => {
          waiting.push(resolve)
          for (const tell of asked.splice(0)) tell()
        }),
      giveUp: async (id) => {
        givenUp.push(id)
        for (const tell of asked.splice(0)) tell()
      }
    }
    return {
      client,
      givenUp,
      answer: (id: string) => waiting.shift()?.(id),
      /** Until the client is called. */
      called: () => new Promise<void>((resolve) => void asked.push(resolve))
    }
  }

  const until = async (isSo: () => boolean) => {
    while (!isSo()) await act(() => new Promise((resolve) => setTimeout(resolve)))
  }

  test("gives it up as it leaves the page, and once", async () => {
    const { answer, called, client, givenUp } = clientOf()
    const { click, leave, page } = drawn(
      <StrictMode>
        <Booking client={client} />
      </StrictMode>
    )
    const reserving = called()
    click()
    await reserving
    answer("1A")
    await until(() => page.textContent === "Seat 1A Give up")
    expect(givenUp).toEqual([])
    const left = called()
    leave()
    await left
    expect(givenUp).toEqual(["1A"])
  })

  test("gives up the one whose answer comes once it has left", async () => {
    const { answer, called, client, givenUp } = clientOf()
    const { click, leave } = drawn(<Booking client={client} />)
    const reserving = called()
    click()
    await reserving
    leave()
    const left = called()
    answer("1A")
    await left
    expect(givenUp).toEqual(["1A"])
  })

  test("gives up nothing as it leaves once the user has given it up", async () => {
    const { answer, called, client, givenUp } = clientOf()
    const { click, leave, page } = drawn(<Booking client={client} />)
    const reserving = called()
    click()
    await reserving
    answer("1A")
    await until(() => page.textContent === "Seat 1A Give up")
    const over = called()
    click()
    await over
    // A second seat is held as the part leaves: once it is given up, the run has given up all that it held.
    const again = called()
    click()
    await again
    answer("2B")
    await until(() => page.textContent === "Seat 2B Give up")
    const left = called()
    leave()
    await left
    expect(givenUp).toEqual(["1A", "2B"])
  })

  test("the page knows the seat it holds, and that it holds none once it has left", async () => {
    const { answer, called, client } = clientOf()
    const { click, draw, leave, page } = drawn(<Checkout client={client} needsSeat />)
    const said = () => page.querySelector("output")?.textContent
    const reserve = async (id: string) => {
      const reserving = called()
      click()
      await reserving
      expect(said()).toBe("Choose a seat to pay")
      answer(id)
      await until(() => said() === `Pay for ${id}`)
    }
    await reserve("1A")
    const over = called()
    click()
    expect(said()).toBe("Choose a seat to pay")
    await over
    await reserve("2B")
    const left = called()
    draw(<Checkout client={client} needsSeat={false} />)
    expect(said()).toBe("Choose a seat to pay")
    await left
    leave()
  })
})
