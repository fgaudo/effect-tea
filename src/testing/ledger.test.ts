import { describe, expect, test } from "bun:test"
import * as Opt from "effect/Option"
import * as Ledger from "./ledger.ts"

type Book = Ledger.Ledger<string>

const three: Book = Ledger.owe(Ledger.start(), ["A1", "B", "A2"])

const taken = (ledger: Book, select: (command: string) => boolean) => {
  const taking = Ledger.take(ledger, select)
  if (Opt.isNone(taking)) throw new Error("nothing taken")
  return taking.value
}

const isA = (command: string) => command.startsWith("A")

describe("the commands", () => {
  test("a take takes the oldest pending command the selection matches, pending no more", () => {
    const [first, afterFirst] = taken(three, isA)
    const [second, afterSecond] = taken(afterFirst, isA)
    expect([first, second]).toEqual(["A1", "A2"])
    expect(Ledger.pendingOf(afterFirst)).toEqual(["B", "A2"])
    expect(Ledger.pendingOf(afterSecond)).toEqual(["B"])
  })

  test("a take that matches nothing takes nothing", () => {
    expect(Opt.isNone(Ledger.take(three, (command) => command === "C"))).toBe(true)
    const [, rest] = taken(taken(taken(three, () => true)[1], () => true)[1], () => true)
    expect(Opt.isNone(Ledger.take(rest, () => true))).toBe(true)
  })

  test("the commands of a step follow those pending", () => {
    const owed = Ledger.owe(three, ["C"])
    expect(Ledger.pendingOf(owed)).toEqual(["A1", "B", "A2", "C"])
    const [first, one] = taken(owed, () => true)
    const [second, two] = taken(one, () => true)
    const [third, rest] = taken(two, () => true)
    const [fourth] = taken(rest, () => true)
    expect([first, second, third, fourth]).toEqual(["A1", "B", "A2", "C"])
    expect(Ledger.owe(three, [])).toBe(three)
  })

  test("a take after a step's commands keeps the order of those older and newer than the one it takes", () => {
    const [, afterB] = taken(three, (command) => command === "B")
    const owed = Ledger.owe(afterB, ["C", "D"])
    expect(Ledger.pendingOf(owed)).toEqual(["A1", "A2", "C", "D"])
    const [c, afterC] = taken(owed, (command) => command === "C")
    expect(c).toBe("C")
    expect(Ledger.pendingOf(afterC)).toEqual(["A1", "A2", "D"])
    const later = Ledger.owe(afterC, ["A3"])
    const [a, afterA] = taken(later, isA)
    expect(a).toBe("A1")
    expect(Ledger.pendingOf(afterA)).toEqual(["A2", "D", "A3"])
    expect(Ledger.pendingOf(owed)).toEqual(["A1", "A2", "C", "D"])
  })
})
