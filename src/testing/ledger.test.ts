import { describe, expect, test } from "bun:test"
import * as Opt from "effect/Option"
import * as Ledger from "./ledger.ts"

type Book = Ledger.Ledger<string, string>

const empty: Book = Ledger.owe(Ledger.start(), [
  { command: "A", handle: "a1" },
  { command: "B", handle: "b" },
  { command: "A", handle: "a2" }
])

const taken = (ledger: Book, select: (command: string) => boolean) => {
  const taking = Ledger.take(ledger, select)
  if (Opt.isNone(taking)) throw new Error("nothing taken")
  return taking.value
}

describe("the commands", () => {
  test("a take takes the oldest pending command the selection matches, under way under a ticket of its own", () => {
    const [first, afterFirst] = taken(empty, (command) => command === "A")
    const [second, afterSecond] = taken(afterFirst, (command) => command === "A")
    expect([first.command, first.handle]).toEqual(["A", "a1"])
    expect([second.command, second.handle]).toEqual(["A", "a2"])
    expect(first.ticket).not.toBe(second.ticket)
    expect(Ledger.pendingOf(afterSecond)).toEqual(["B"])
    expect([...afterSecond.underWay]).toEqual([
      [first.ticket, { command: "A", handle: "a1" }],
      [second.ticket, { command: "A", handle: "a2" }]
    ])
  })

  test("a take that matches nothing takes nothing", () => {
    expect(Opt.isNone(Ledger.take(empty, (command) => command === "C"))).toBe(true)
    const [, rest] = taken(taken(taken(empty, () => true)[1], () => true)[1], () => true)
    expect(Opt.isNone(Ledger.take(rest, () => true))).toBe(true)
  })

  test("the commands of a step follow those pending, each with the handle of its fiber", () => {
    const owed = Ledger.owe(empty, [{ command: "C", handle: "c" }])
    expect(Ledger.pendingOf(owed)).toEqual(["A", "B", "A", "C"])
    const [first, one] = taken(owed, () => true)
    const [second, two] = taken(one, () => true)
    const [third, three] = taken(two, () => true)
    const [fourth] = taken(three, () => true)
    expect([first, second, third, fourth].map(({ handle }) => handle)).toEqual(["a1", "b", "a2", "c"])
    expect(Ledger.owe(empty, [])).toBe(empty)
  })

  test("a take after a step's commands keeps the order of those older and newer than the one it takes", () => {
    const [, afterB] = taken(empty, (command) => command === "B")
    const owed = Ledger.owe(afterB, [{ command: "C", handle: "c" }, { command: "D", handle: "d" }])
    expect(Ledger.pendingOf(owed)).toEqual(["A", "A", "C", "D"])
    const [c, afterC] = taken(owed, (command) => command === "C")
    expect(c.handle).toBe("c")
    expect(Ledger.pendingOf(afterC)).toEqual(["A", "A", "D"])
    const later = Ledger.owe(afterC, [{ command: "A", handle: "a3" }])
    const [a, afterA] = taken(later, (command) => command === "A")
    expect(a.handle).toBe("a1")
    expect(Ledger.pendingOf(afterA)).toEqual(["A", "D", "A"])
    expect(Ledger.pendingOf(owed)).toEqual(["A", "A", "C", "D"])
  })

  test("a command interrupted is cancelled with the handle of its fiber, and settled by no answer after", () => {
    const [{ ticket }, under] = taken(empty, () => true)
    const cancelled = Ledger.cancel(under, ticket)
    expect(cancelled.cancelled).toEqual([{ command: "A", handle: "a1" }])
    expect(cancelled.underWay.size).toBe(0)
    expect(Opt.isNone(Ledger.settle(cancelled, ticket))).toBe(true)
  })

  test("a command that answered is settled once, and cancelled by no interruption after", () => {
    const [{ ticket }, under] = taken(empty, () => true)
    const settled = Opt.getOrThrow(Ledger.settle(under, ticket))
    expect(settled.underWay.size).toBe(0)
    expect(Opt.isNone(Ledger.settle(settled, ticket))).toBe(true)
    expect(Ledger.cancel(settled, ticket)).toBe(settled)
  })
})
