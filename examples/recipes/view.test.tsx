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
import { act, Activity, Component, type ReactNode, startTransition, StrictMode, Suspense, use, useState } from "react"
import { using } from "../page.test_dom.ts"
import { again, Booking, type Client, seatsOf, view as bookingView } from "./booking.tsx"
import { Checkout, payingWith } from "./checkout.tsx"
import { type Customer, Customers } from "./customer.tsx"
import { Menu } from "./menu.tsx"
import { copying } from "./notice.ts"
import { type Customer as Recorded, type Message, Panel } from "./recorded.tsx"
import { reservation } from "./reservation.ts"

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

  test("says that none was reserved where the request fails", async () => {
    const { click, leave, page } = drawn(
      <Booking client={{ reserve: () => Promise.reject(new Error("Unreachable")), giveUp: async () => {} }} />
    )
    click()
    await until(() => page.textContent === "No seat was reserved. Reserve a seat")
    leave()
  })

  // As "Recipes" starts a program again under `Host`: another `key` to it and to its error boundary together.
  test("started again after a crash, it shows no seat that its last run has given up", async () => {
    const { answer, called, client, givenUp } = clientOf()
    class CrashPage extends Component<Readonly<{ again: () => void; children: ReactNode }>> {
      override state = { crashed: false }
      static getDerivedStateFromError() {
        return { crashed: true }
      }
      override render() {
        return this.state.crashed ? <button onClick={this.props.again}>Start again</button> : this.props.children
      }
    }
    let left: Parameters<typeof again>[0] | undefined
    const Page = () => {
      const [{ init, runs }, setStarted] = useState({ init: again(reservation.init), runs: 1 })
      return (
        <CrashPage key={runs} again={() => left && setStarted({ init: again(left), runs: runs + 1 })}>
          <Host
            program={{ ...reservation, init }}
            options={{
              onDied: (step) => {
                left = step
              },
              // A bug of the page's own, met as the user gives the seat up.
              onApplied: ({ message }) => {
                if (message._tag === "GiveUpClicked") throw new Error("a bug of the devtools")
              }
            }}
            view={bookingView}
            fork={(run) => Effect.runFork(Effect.provide(run, seatsOf(client)))}
          />
        </CrashPage>
      )
    }
    // `Host` gives it what the run died of.
    const { reportError } = globalThis
    Object.assign(globalThis, { reportError: () => {} })
    const page = document.body.appendChild(document.createElement("div"))
    const root = createRoot(page, { onCaughtError: () => {} })
    const click = () => act(() => page.querySelector("button")?.click())
    act(() => root.render(<Page />))
    const reserving = called()
    click()
    await reserving
    answer("1A")
    await until(() => page.textContent === "Seat 1A Give up")
    click()
    await until(() => page.textContent === "Start again")
    expect(givenUp).toEqual(["1A"])
    click()
    expect(page.textContent).toBe("Reserve a seat")
    act(() => root.unmount())
    Object.assign(globalThis, { reportError })
  })

  test("the page knows the seat it holds, and that it holds none once it has left", async () => {
    const { answer, called, client } = clientOf()
    const paying = payingWith(client, async () => {})
    const { click, draw, leave, page } = drawn(<Checkout client={paying} needsSeat />)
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
    draw(<Checkout client={paying} needsSeat={false} />)
    expect(said()).toBe("Choose a seat to pay")
    await left
    leave()
  })

  describe.each(
    [
      ["keeps a seat that is paid for", true, []],
      ["gives up a seat whose payment fails", false, ["1A"]]
    ] as const
  )("%s", (_, isPaid, givenUpAtLast) => {
    /** A client whose one payment ends as the test tells it to, and `release`, once the part asks to give a seat up. */
    const payingClientOf = () => {
      const { client, ...rest } = clientOf()
      const payment = Promise.withResolvers<void>()
      const asked = Promise.withResolvers<{ readonly ended: Promise<void> }>()
      const payments: Array<string> = []
      const paying = payingWith(client, (id) => {
        payments.push(id)
        return payment.promise
      })
      const giveUp = (id: string) => {
        const ended = paying.giveUp(id)
        asked.resolve({ ended })
        return ended
      }
      return {
        ...rest,
        client: { ...paying, giveUp },
        payments,
        release: asked.promise,
        endPayment: () => isPaid ? payment.resolve() : payment.reject(new Error("Refused"))
      }
    }

    test("where the user pays, and it leaves in that draw", async () => {
      const { answer, called, client, endPayment, givenUp, release } = payingClientOf()
      const { click, leave, page } = drawn(<Checkout client={client} needsSeat />)
      const reserving = called()
      click()
      await reserving
      answer("1A")
      await until(() => page.querySelector("output")?.textContent === "Pay for 1A")
      act(() => page.querySelector<HTMLButtonElement>("output button")?.click())
      expect(page.textContent).toBe("Paying…")
      const { ended } = await release
      expect(givenUp).toEqual([])
      await act(async () => {
        endPayment()
        await ended
      })
      expect(givenUp).toEqual([...givenUpAtLast])
      expect(page.textContent).toBe(isPaid ? "Paid" : "Reserve a seatThe payment failed. Choose a seat to pay")
      leave()
    })

    test("where it leaves once the payment has ended", async () => {
      const { answer, called, client, endPayment, givenUp, release } = payingClientOf()
      const { click, leave, page } = drawn(<Booking client={client} />)
      const reserving = called()
      click()
      await reserving
      answer("1A")
      await until(() => page.textContent === "Seat 1A Give up")
      const paying = client.pay("1A")
      endPayment()
      expect(await paying).toBe(isPaid)
      expect(givenUp).toEqual([])
      leave()
      await (await release).ended
      expect(givenUp).toEqual([...givenUpAtLast])
    })

    test("where the page pays twice at once, for one payment", async () => {
      const { client, endPayment, givenUp, payments } = payingClientOf()
      const both = [client.pay("1A"), client.pay("1A")]
      const givingUp = client.giveUp("1A")
      endPayment()
      expect(await Promise.all(both)).toEqual([isPaid, isPaid])
      await givingUp
      expect(payments).toEqual(["1A"])
      expect(givenUp).toEqual([...givenUpAtLast])
    })
  })

  test("a seat whose payment failed can be paid for again, and one that is paid for is not", async () => {
    const payments: Array<string> = []
    const paying = payingWith(clientOf().client, async (id) => {
      if (payments.push(id) === 1) throw new Error("Refused")
    })
    expect([await paying.pay("1A"), await paying.pay("1A"), await paying.pay("1A")]).toEqual([false, true, true])
    expect(payments).toEqual(["1A", "1A"])
  })
})

describe("the panel of a customer, saved by the application around it", () => {
  /** The application, with the panel of one customer open, or the list, and a server that answers once told to. */
  const opened = () => {
    const server = new Map([["1", "Ada"], ["2", "Alan"]])
    const read = Array.from(server, ([id, name]) => ({ id, name }))
    const ends = new Map<string, (as: "saved" | "failed") => void>()
    const store = async ({ id, name }: Customer) => {
      if (await new Promise<"saved" | "failed">((resolve) => void ends.set(id, resolve)) === "saved") {
        server.set(id, name)
      }
      return { id, name: server.get(id) ?? "" }
    }
    const shows = (id: string | undefined, canEdit = true) => (
      <Customers canEdit={canEdit} opened={id} read={read} store={store} />
    )
    const { click, draw, leave, page } = drawn(shows("1"))
    const field = () => page.querySelector("input") as HTMLInputElement
    return {
      server,
      page,
      shown: () => [field().value, field().readOnly ? "locked" : "open"],
      type: (text: string) => act(() => using(() => text)(field())),
      save: click,
      open: (id: string | undefined, canEdit?: boolean) => draw(shows(id, canEdit)),
      end: (as: "saved" | "failed" = "saved", id = "1") => act(async () => ends.get(id)?.(as)),
      leave
    }
  }

  test("shows the name saved where the save ends while another customer is on the page", async () => {
    const { end, leave, open, save, server, shown, type } = opened()
    type("Ada Lovelace")
    save()
    open("2")
    expect(shown()).toEqual(["Alan", "open"])
    await end()
    open("1")
    expect([shown(), server.get("1")]).toEqual([["Ada Lovelace", "open"], "Ada Lovelace"])
    leave()
  })

  test.each([["another customer", "2"], ["the list", undefined]] as const)(
    "left for %s, and opened again while the save is under way, shows the name being saved, and saves no older one",
    async (_, other) => {
      const { end, leave, open, save, server, shown, type } = opened()
      type("Ada Lovelace")
      save()
      open(other)
      open("1")
      expect(shown()).toEqual(["Ada Lovelace", "locked"])
      await end()
      expect(shown()).toEqual(["Ada Lovelace", "open"])
      save()
      await end()
      expect(server.get("1")).toBe("Ada Lovelace")
      leave()
    }
  )

  test("two customers saved at once are each locked until their own save ends", async () => {
    const { end, leave, open, save, server, shown, type } = opened()
    type("Ada Lovelace")
    save()
    open("2")
    type("Alan Turing")
    save()
    await end("saved", "1")
    expect(shown()).toEqual(["Alan Turing", "locked"])
    open("1")
    expect(shown()).toEqual(["Ada Lovelace", "open"])
    await end("saved", "2")
    open("2")
    expect([shown(), ...server.values()]).toEqual([["Alan Turing", "open"], "Ada Lovelace", "Alan Turing"])
    leave()
  })

  test("is locked while the user may not edit, and keeps what is typed", () => {
    const { leave, open, shown, type } = opened()
    type("Ada Lovelace")
    open("1", false)
    expect(shown()).toEqual(["Ada Lovelace", "locked"])
    open("1", true)
    expect(shown()).toEqual(["Ada Lovelace", "open"])
    leave()
  })

  test("a save that fails leaves what the user typed, and the list shows the name that the server holds", async () => {
    const { end, leave, open, page, save, shown, type } = opened()
    type("Ada Lovelace")
    save()
    await end("failed")
    expect(shown()).toEqual(["Ada Lovelace", "open"])
    open(undefined)
    expect(page.textContent).toBe("AdaAlan")
    leave()
  })
})

describe("a panel that crashes is reported with the session of its own run", () => {
  const ada = { id: "1", name: "Ada" }
  const bea = { id: "2", name: "Bea" }
  const typed = (value: string): Message => ({ _tag: "NameTyped", value })
  const saved: Message = { _tag: "SaveClicked" }

  /** The panel of the customer opened, in a page that opens another in a transition, whose photo never loads. */
  const opened = async (first: Recorded) => {
    const reports: Array<unknown> = []
    // Each save waits for the test, and then dies.
    const lost = Promise.withResolvers<void>()
    const store = { save: () => Effect.andThen(Effect.promise(() => lost.promise), Effect.die(new Error("No disk"))) }
    let open = (_: Recorded) => {}
    const loading = new Promise<void>(() => {})
    const Photo = ({ of }: Readonly<{ of: Recorded }>) => {
      if (of === bea) use(loading)
      return null
    }
    const Page = () => {
      const [customer, setCustomer] = useState(first)
      open = (other) => startTransition(() => setCustomer(other))
      return (
        <>
          <Panel
            key={customer.id}
            customer={customer}
            store={store}
            report={(session) =>
              reports.push({
                flags: session._tag === "FromStart" ? session.flags : undefined,
                messages: session.steps.map(({ message }) => message)
              })}
          />
          <Photo of={customer} />
        </>
      )
    }
    const page = document.body.appendChild(document.createElement("div"))
    const root = createRoot(page, { onCaughtError: () => {} })
    await act(async () =>
      root.render(
        <StrictMode>
          <Suspense>
            <Page />
          </Suspense>
        </StrictMode>
      )
    )
    const type = (value: string) =>
      act(async () => {
        const input = page.querySelector("input") as HTMLInputElement
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value)
        input.dispatchEvent(new Event("input", { bubbles: true }))
      })
    return {
      page,
      reports,
      type,
      save: () => act(async () => page.querySelector("button")?.click()),
      loses: () => act(async () => lost.resolve()),
      open: (other: Recorded) => act(async () => open(other)),
      leave: () => act(async () => root.unmount())
    }
  }

  // `Host` gives it what each run died of.
  const { reportError } = globalThis
  beforeAll(() => void Object.assign(globalThis, { reportError: () => {} }))
  afterAll(() => void Object.assign(globalThis, { reportError }))

  test("of its first step, before any run", async () => {
    const nameless = { id: "3", name: "" }
    const { leave, page, reports } = await opened(nameless)
    expect(page.textContent).toBe("This panel has crashed.")
    expect(reports).toEqual([{ flags: nameless, messages: [] }])
    await leave()
  })

  test("of a message, once, though the run and React both tell of it", async () => {
    const { leave, page, reports, type } = await opened(ada)
    await type("Adam")
    await type("")
    expect(page.textContent).toBe("This panel has crashed.")
    expect(reports).toEqual([{ flags: ada, messages: [typed("Adam"), typed("")] }])
    await leave()
  })

  // Its save dies once React has started the program for another customer. React holds the crash page back meanwhile,
  // so the run alone tells the crash.
  test("though React has started that of another customer, for a render that it threw away", async () => {
    const { leave, loses, open, page, reports, save, type } = await opened(ada)
    await type("Adam")
    await save()
    await open(bea)
    expect(page.querySelector("input")?.value).toBe("Adam")
    await loses()
    expect(reports).toEqual([{ flags: ada, messages: [typed("Adam"), saved] }])
    await leave()
  })

  // The page draws the panel again with a `report` of that render's, as one that reads who is at the desk.
  test.each(["a message", "a save"] as const)(
    "to the report of the page as it is then, where %s dies",
    async (dies) => {
      const reports: Array<string> = []
      const store = { save: () => Effect.die(new Error("No disk")) }
      const page = document.body.appendChild(document.createElement("div"))
      const root = createRoot(page, { onCaughtError: () => {} })
      for (const user of ["Ann", "Bob"]) {
        await act(async () =>
          root.render(<Panel key={ada.id} customer={ada} store={store} report={() => void reports.push(user)} />)
        )
      }
      if (dies === "a message") {
        await act(async () => using(() => "")(page.querySelector("input") as HTMLInputElement))
      } else await act(async () => page.querySelector("button")?.click())
      expect(page.textContent).toBe("This panel has crashed.")
      expect(reports).toEqual(["Bob"])
      await act(async () => root.unmount())
    }
  )

  // `<Activity>` starts the program again, for a customer with no name: its first step dies, which the boundary alone
  // hears of. The page hears of it too, and draws a new `report` in the very render that gives the boundary the crash.
  test("to the report of the page as it is then, where that very render brings the crash", async () => {
    const reports: Array<string> = []
    let show = (_: Readonly<{ mode: "visible" | "hidden"; name: string }>) => {}
    let sit = (_: string) => {}
    const Page = () => {
      const [{ mode, name }, setShown] = useState<Parameters<typeof show>[0]>({ mode: "visible", name: "Ada" })
      const [user, setUser] = useState("Ann")
      show = setShown
      sit = setUser
      return (
        <Activity mode={mode}>
          <Panel
            key="1"
            customer={{ id: "1", name }}
            store={{ save: () => Effect.void }}
            report={() => void reports.push(user)}
          />
        </Activity>
      )
    }
    Object.assign(globalThis, { reportError: () => sit("Bob") })
    const page = document.body.appendChild(document.createElement("div"))
    const root = createRoot(page, { onCaughtError: () => {} })
    await act(async () => root.render(<Page />))
    await act(async () => show({ mode: "hidden", name: "Ada" }))
    await act(async () => show({ mode: "visible", name: "" }))
    Object.assign(globalThis, { reportError: () => {} })
    expect(page.textContent).toBe("This panel has crashed.")
    expect(reports).toEqual(["Bob"])
    await act(async () => root.unmount())
  })
})
