// The recipes drawn with React, in a DOM: a key pressed anywhere, a part that gives up what it holds as it leaves, and
// tells the page around it what it holds, and the panel of the guide's "Bridges", whose application saves.
import { Host } from "@fgaudo/effect-tea/react"
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as Opt from "effect/Option"
import * as TestClock from "effect/testing/TestClock"
import { act, type ReactNode, StrictMode, useState } from "react"
import { using } from "../page.test_dom.ts"
import { Booking, type Client } from "./booking.tsx"
import { Checkout } from "./checkout.tsx"
import { CustomerPage } from "./customer.tsx"
import { Menu } from "./menu.tsx"
import { copying } from "./notice.ts"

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

// The run takes its clock from a runtime, by which the test moves the time: see the guide's "Testing", "The view".
test("a notice under Host goes as its time ends, on a clock of the test's", async () => {
  const clock = ManagedRuntime.make(TestClock.layer())
  const passes = (time: Duration.Input) => act(() => clock.runPromise(TestClock.adjust(time)))
  // Built before the page is drawn: the first run then begins as it is forked.
  await clock.runPromise(Effect.void)
  const { click, leave, page } = drawn(
    <Host
      program={copying}
      fork={clock.runFork}
      view={({ copy, notice }, dispatch) => (
        <>
          <button onClick={() => dispatch(copy)}>Copy</button>
          {Opt.isSome(notice) && <p>{notice.value.text}</p>}
        </>
      )}
    />
  )
  await passes(0)
  click()
  await passes("2 seconds")
  expect(page.textContent).toBe("CopyCopied")
  await passes("1 second")
  expect(page.textContent).toBe("Copy")
  leave()
  await clock.dispose()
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

describe("the panel of a customer, saved by the application around it", () => {
  /** The application: one customer on the page at a time, and the names of the server, read again as a save ends. */
  const opened = () => {
    const server = new Map([["1", "Ada"], ["2", "Alan"]])
    let end = () => {}
    let open = (_: string) => {}
    const Application = () => {
      const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map(server))
      const [id, setId] = useState("1")
      open = setId
      const store = async (id: string, name: string) => {
        await new Promise<void>((resolve) => void (end = resolve))
        server.set(id, name)
        setNames(new Map(server))
      }
      return <CustomerPage canEdit customer={{ id, name: names.get(id) ?? "" }} store={store} />
    }
    const { click, leave, page } = drawn(<Application />)
    const field = () => page.querySelector("input") as HTMLInputElement
    return {
      server,
      field,
      type: (text: string) => act(() => using(() => text)(field())),
      save: click,
      open: (id: string) => act(() => open(id)),
      end: () => act(async () => end()),
      leave
    }
  }

  test("shows the name saved where the save ends while another customer is on the page", async () => {
    const { end, field, leave, open, save, server, type } = opened()
    type("Ada Lovelace")
    save()
    open("2")
    expect([field().value, field().readOnly]).toEqual(["Alan", false])
    await end()
    open("1")
    expect([field().value, field().readOnly, server.get("1")]).toEqual(["Ada Lovelace", false, "Ada Lovelace"])
    leave()
  })

  test("opened again while the save is under way, shows the name being saved, and saves no older one", async () => {
    const { end, field, leave, open, save, server, type } = opened()
    type("Ada Lovelace")
    save()
    open("2")
    open("1")
    expect([field().value, field().readOnly]).toEqual(["Ada Lovelace", true])
    await end()
    expect([field().value, field().readOnly]).toEqual(["Ada Lovelace", false])
    save()
    await end()
    expect(server.get("1")).toBe("Ada Lovelace")
    leave()
  })
})
