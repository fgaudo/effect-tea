// Checks the doc comments of `src/` and of the bridges, which are written by hand and read in the hover of whoever
// installs the package. It fails on what would ship a note meant for the implementation to them: a doc comment right
// after another, which
// the declarations keep though the hover shows only the last, or `@privateRemarks`, which TypeDoc hides and the hover
// shows. It fails on a link to the site, whose pages are those of the latest release and not of the version installed.
// It fails on a block copied from the guide, as the comments once held. And a comment names the page of the guide that
// teaches its concept with a line of its own, by the page's `title`:
//
//   * @see The guide, "View".
//
// It fails when the guide has no such page, or when the line names a section too: a page is written again as a whole,
// and its sections with it, so a comment names no section. A renamed page shows here.
//
// It checks the titles the mutations (`tools/mutations/mutations.ts`) give of the items of "What you can rely on", in
// "Guarantees": it fails on a title the list does not have, and on an item that no mutation names. That is a tripwire
// for an item added, and no more: a title is written by hand, and says that a check of the item has a mutation, not
// that each sentence of the item has one. The search (`src/interleaving.test.ts`) kills no mutation (`change-engine`):
// it names the item that a property checks by the `describe` the property sits in, and it fails on a `describe` named
// by no item. An item may have no property there. With `--guarantees`, it prints each item with the properties of the
// search that check it, and the mutations that name it with the tests that kill them.
//
// It holds a page of the guide under its ceiling of words (`ceilings`), so that the guide grows only by a choice, and
// what a change reads before its first line under another (`readings`), so that it does not grow at all.
//
// It checks that the skill the package ships (`skills/effect-tea/SKILL.md`) indexes the guide: the titles of each
// section of "Rules", "Advice", "Recipes", "What you can rely on" and "What is left to you", each under the page and the
// section that hold it, and no others. The skill says no rule in its own words, so it cannot say another thing than the guide.
//
//   bun tools/comments.ts
//   bun tools/comments.ts --guarantees
//   bun tools/comments.ts --help     the same, as the command describes itself
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import { Failed, main, repository } from "./cli.ts"
import { mutations } from "./mutations/mutations.ts"

// How many sections of a page have the title: its headings, and the list items and paragraphs that start with it in
// bold.
const sectionsOf = (lines: ReadonlyArray<string>, title: string) =>
  lines.filter((line) => {
    const [, heading] = /^#{2,6} (.+)$/.exec(line) ?? []
    if (heading !== undefined) return heading === title
    const [, spaces = "", dash, bold] = /^(\s*)(- )?\*\*(.+?)\*\*/.exec(line) ?? []
    return bold?.replace(/\.$/, "") === title && (dash !== undefined || spaces === "")
  }).length

// The bold titles of the items of "What you can rely on", without their final period.
const reliedOn = (lines: ReadonlyArray<string>) => {
  const start = lines.indexOf("## What you can rely on")
  const end = lines.findIndex((line, at) => at > start && line.startsWith("## "))
  return start === -1 ? [] : lines.slice(start, end).flatMap((line) => {
    const [, bold] = /^- \*\*(.+?)\*\*/.exec(line) ?? []
    return bold === undefined ? [] : [bold.replace(/\.$/, "")]
  })
}

const naming = (item: string) => mutations.filter(({ guarantees = [] }) => guarantees.includes(item))

const search = "src/interleaving.test.ts"

// The properties of the search, by the title of the `describe` at the top of the file that each sits in.
const propertiesOf = (text: string) => {
  const groups = new Map<string, Array<string>>()
  let group: Array<string> | undefined
  for (const [, kind, literal = "\"\""] of text.matchAll(/^(describe|  test)\(\s*("(?:[^"\\\n]|\\.)*")/gm)) {
    const title: string = JSON.parse(literal)
    if (kind === "describe") {
      group = groups.get(title) ?? []
      groups.set(title, group)
    } else group?.push(title)
  }
  return groups
}

const problemsOfSearch = (items: ReadonlyArray<string>, groups: ReadonlyMap<string, ReadonlyArray<string>>) =>
  Array.from(groups.keys()).filter((title) => !items.includes(title)).map((title) =>
    `${search}: the describe "${title}" names no item of "What you can rely on": name it by the item its tests check.`
  )

// The most words a page of the guide may hold, as `wc -w` counts them: the pages written again by the test of
// `AGENTS.md` ("A sentence stays in the guide only where a user who has read it would write their program
// otherwise"), each at what it came to, with room for a sentence or two. A change that passes one cuts a sentence, or
// raises the ceiling and says why in its commit.
const ceilings: Readonly<Record<string, number>> = {
  "Anatomy of a program": 750,
  "Update": 400,
  "View model": 650,
  "View": 500,
  "Commands": 650,
  "Subscriptions": 1320,
  "Rejections and defects": 1200,
  "Composition": 2320,
  "Structuring a program": 2890,
  "Recipes": 1810,
  "Events and external messages": 1540,
  "What an element gives": 1460,
  "Running": 2360,
  "Recording a run": 770,
  "Bridges": 2150,
  "Guarantees": 2130,
  "Writing a bridge": 1080,
  "Testing": 1500,
  "Testing tools": 1300
}

const wordsOf = (lines: ReadonlyArray<string>) => lines.join(" ").split(/\s+/).filter((word) => word !== "").length

const problemsOfCeilings = (pages: ReadonlyMap<string, ReadonlyArray<string>>) =>
  Object.entries(ceilings).flatMap(([page, ceiling]) => {
    const lines = pages.get(page)
    if (lines === undefined) {
      return [`tools/comments.ts: the guide has no page "${page}", which has a ceiling of words.`]
    }
    const words = wordsOf(lines)
    return words <= ceiling ? [] : [
      `The guide, "${page}": ${words} words, over its ceiling of ${ceiling}: cut a sentence, or raise the ceiling in tools/comments.ts and say why in the commit.`
    ]
  })

// What a change reads before its first line, by what it touches, as the skills say: each file whole, or the one section
// named after a `#`. Before 24 December 2026 a change of the engine read more than twice as much, and the documents had
// been cut before and had grown again: so no ceiling here is raised, and a change that passes one cuts as much from
// what the same change reads.
const engine = [
  "AGENTS.md",
  ".agents/skills/change-engine/SKILL.md",
  "docs/invariants.md",
  "docs/premises.md#The rule",
  "docs/rejected.md"
]
const readings: Readonly<Record<string, { readonly ceiling: number; readonly reads: ReadonlyArray<string> }>> = {
  "the engine": { ceiling: 20_000, reads: [...engine, "docs/rejected/engine.md"] },
  "the composition": {
    ceiling: 18_000,
    reads: [...engine, "docs/rejected/composition.md", "docs/rejected/parked.md"]
  },
  "a testing tool": { ceiling: 17_500, reads: [...engine, "docs/rejected/testing-tools.md"] },
  "the search or the mutations": { ceiling: 17_500, reads: [...engine, "docs/rejected/checks.md"] },
  "the API": {
    ceiling: 13_000,
    reads: [
      "AGENTS.md",
      ".agents/skills/change-api/SKILL.md",
      "docs/rejected.md",
      "docs/rejected/api.md",
      "docs/rejected/parked.md"
    ]
  },
  "a bridge": {
    ceiling: 13_000,
    reads: [
      "AGENTS.md",
      ".agents/skills/add-example/SKILL.md",
      "docs/invariants.md#A step, and who may enter it",
      "docs/invariants/bridges.md",
      "docs/rejected.md",
      "docs/rejected/bridges.md"
    ]
  }
}

// The pages that a change reads in part, and that no reading counts: the cells of the actors that it touches, and what
// was rejected of the documentation and the examples, which `add-example` reads for the entry it needs. The premises and
// the records that a change touches come beside its reading too.
const inPart = ["docs/invariants/actors.md", "docs/rejected/documentation.md"]

// The pages that nothing counts: one of those cut from the invariants or from what was rejected, or one that the rules
// or a skill of a reading name. So text that moves to a new page does not leave a ceiling unseen.
const problemsOfUncounted = (texts: ReadonlyMap<string, ReadonlyArray<string>>, cut: ReadonlyArray<string>) => {
  const counted = new Set(Object.values(readings).flatMap(({ reads }) => reads.map((read) => read.split("#")[0])))
  const named = Array.from(texts).filter(([file]) => !file.startsWith("docs/")).flatMap(([, lines]) =>
    Array.from(lines.join("\n").matchAll(/docs\/[\w./-]+\.md/g), ([page]) => page)
  )
  return Array.from(new Set([...cut, ...named])).filter((page) => !counted.has(page) && !inPart.includes(page)).map(
    (page) => `tools/comments.ts: no reading counts "${page}": add it to those of the changes that read it.`
  )
}

// The lines of the section of a page with the title, its own sections included, or none where the page has no such one.
const sectionOf = (lines: ReadonlyArray<string>, title: string) => {
  const start = lines.indexOf(`## ${title}`)
  const end = lines.findIndex((line, at) => at > start && line.startsWith("## "))
  return start === -1 ? [] : lines.slice(start, end === -1 ? undefined : end)
}

const problemsOfReadings = (texts: ReadonlyMap<string, ReadonlyArray<string>>) =>
  Object.entries(readings).flatMap(([touched, { ceiling, reads }]) => {
    const counted = reads.map((read) => {
      const [file = "", section] = read.split("#")
      const lines = texts.get(file) ?? []
      return { read, words: wordsOf(section === undefined ? lines : sectionOf(lines, section)) }
    })
    const words = counted.reduce((sum, { words }) => sum + words, 0)
    return [
      ...counted.filter(({ words }) => words === 0).map(({ read }) =>
        `tools/comments.ts: "${read}", read before a change of ${touched}, is not there.`
      ),
      ...(words <= ceiling ? [] : [
        `Before a change of ${touched}: ${words} words, over the ceiling of ${ceiling}: cut as much from what it reads (${
          counted.map(({ read, words }) => `${read}: ${words}`).join(", ")
        }).`
      ])
    ]
  })

// What the titles of the mutations break, by the items of "What you can rely on".
const problemsOfMutations = (items: ReadonlyArray<string>) => [
  ...(items.length === 0 ? ["site/guide/guarantees.md has no item under \"What you can rely on\"."] : []),
  ...mutations.flatMap(({ guarantees = [], name }) =>
    guarantees.filter((title) => !items.includes(title)).map((title) =>
      `tools/mutations/mutations.ts: "${name}" names "${title}", which "What you can rely on" does not have.`
    )
  ),
  ...items.filter((item) => naming(item).length === 0).map((item) =>
    `site/guide/guarantees.md: no mutation names "${item}": name it in the mutations of the checks that hold it.`
  )
]

// Each item with the properties of the search that check it, and the mutations that name it with the tests that kill
// them.
const index = (items: ReadonlyArray<string>, groups: ReadonlyMap<string, ReadonlyArray<string>>) =>
  items.map((item) =>
    [
      `${item}.`,
      `  The search checks it in ${
        ["no property.", "1 property:"][groups.get(item)?.length ?? 0] ?? `${groups.get(item)?.length} properties:`
      }`,
      ...(groups.get(item) ?? []).map((name) => `  - ${name}`),
      `  ${naming(item).length} checks with a mutation name it:`,
      ...naming(item).flatMap(({ file, killedBy, name }) => [
        `  - ${name} (${file})`,
        ...killedBy.map(([file, test]) => `      ${file}: ${test}`)
      ])
    ].join("\n")
  ).join("\n\n")

const reference = /^\s*\* @see The guide, "([^"]+)"\.$/

// What one file of `src/` or of `bridges/` breaks of the rules of the doc comments, by the pages of the guide.
const problemsOfSource = (name: string, text: string, pages: ReadonlyMap<string, ReadonlyArray<string>>) => {
  const problems: Array<string> = []
  // Whether the last line that is not blank closes a doc comment, and whether one is open.
  let closed = false
  let open = false
  text.split(/\r?\n/).forEach((line, at) => {
    const trimmed = line.trim()
    if (!open && trimmed.startsWith("/**")) {
      if (closed) problems.push(`${name}:${at + 1} is a doc comment right after another: make them one.`)
      open = !trimmed.includes("*/")
      closed = !open
    } else if (open) {
      if (trimmed.includes("*/")) {
        open = false
        closed = true
      }
    } else if (trimmed !== "" && !trimmed.startsWith("//")) closed = false
    if (line.includes("@privateRemarks")) {
      problems.push(`${name}:${at + 1} has \`@privateRemarks\`, which the declarations ship: write a \`//\` comment.`)
    }
    if (line.includes("fgaudo.github.io/effect-tea/")) {
      problems.push(`${name}:${at + 1} links the site, which shows the latest release: name the guide's page.`)
    }
    if (line.includes("From the guide")) {
      problems.push(`${name}:${at + 1} copies the guide: say it in the comment's own words, and name the page.`)
    }
    if (!/@see\b.*\bguide\b/i.test(line)) return
    const [, page = ""] = reference.exec(line) ?? []
    if (!pages.has(page)) {
      problems.push(`${name}:${at + 1} names the guide, but not as \`* @see The guide, "<page>".\`, of a page it has.`)
    }
  })
  return problems
}

// The sections of a page that the skill the package ships indexes.
const indexed = ["What is left to you", "What you can rely on", "Rules", "Advice", "Recipes"]

// A title as the index writes it: its links as their text, on one line, without the mark that ends it.
const plain = (title: string) =>
  title.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim().replace(/[.,:]$/, "")

// The titles of each section of a page that the skill indexes, in their order: a heading under it, and a list item or
// a paragraph that starts in bold, one level in after such a heading. A bold title may wrap onto the next lines.
const entriesOf = (lines: ReadonlyArray<string>) => {
  const sections = new Map<string, Array<string>>()
  let entries: Array<string> | undefined
  let nested = false
  lines.forEach((line, at) => {
    const [, section] = /^## (.+)$/.exec(line) ?? []
    if (section !== undefined) {
      entries = indexed.includes(section) ? [] : undefined
      if (entries !== undefined) sections.set(section, entries)
      nested = false
      return
    }
    const [, heading] = /^#{3,6} (.+)$/.exec(line) ?? []
    if (entries === undefined) return
    if (heading !== undefined) {
      entries.push(plain(heading))
      nested = true
      return
    }
    const bolded = /^(\s*)(- )?\*\*/.exec(line)
    if (bolded === null || (bolded[2] === undefined && bolded[1] !== "")) return
    let text = line
    for (let next = at + 1; !/\*\*.+?\*\*/.test(text) && next < lines.length; next++) text += ` ${lines[next]}`
    const [, bold = ""] = /\*\*(.+?)\*\*/.exec(text) ?? []
    entries.push(`${nested ? "  " : ""}${plain(bold)}`)
  })
  return sections
}

const indexHeading = /^### \[([^\]]+)\]\(\.\.\/\.\.\/site\/guide\/([\w-]+\.md)\), "([^"]+)"$/

// The index of the skill: under a heading `### [<page>](../../site/guide/<file>), "<section>"`, a list of the titles
// of that section, as `entriesOf` reads them, nested as the page nests them. It fails on a section of the guide that it
// does not index, on one it indexes twice, and on a list that is not the page's, which it prints as it should be.
const problemsOfIndex = (name: string, text: string, files: ReadonlyMap<string, ReadonlyArray<string>>) => {
  const problems: Array<string> = []
  const listed = new Map<string, { readonly page: string; readonly section: string; readonly entries: Array<string> }>()
  let entries: Array<string> | undefined
  for (const line of text.split(/\r?\n/)) {
    const [, page = "", file = "", section = ""] = indexHeading.exec(line) ?? []
    if (line.startsWith("#")) entries = undefined
    if (page !== "") {
      const key = `${file}#${section}`
      const title = files.get(file)?.find((line) => line.startsWith("title: "))?.slice("title: ".length)
      if (title !== page) problems.push(`${name}: "${line}" names a page whose title is not "${page}".`)
      if (listed.has(key)) problems.push(`${name}: "${page}", "${section}" is indexed twice.`)
      entries = []
      listed.set(key, { entries, page, section })
      continue
    }
    const [, spaces, item] = /^(\s*)- (.+)$/.exec(line) ?? []
    if (entries === undefined) continue
    if (item !== undefined) entries.push(`${(spaces ?? "").length > 0 ? "  " : ""}${item}`)
    else if (/^\s+\S/.test(line) && entries.length > 0) entries[entries.length - 1] += ` ${line.trim()}`
  }
  for (const [file, lines] of files) {
    for (const [section, expected] of entriesOf(lines)) {
      const page = lines.find((line) => line.startsWith("title: "))?.slice("title: ".length) ?? file
      const found = listed.get(`${file}#${section}`)
      const entries = found?.entries.map((entry) => `${entry.startsWith("  ") ? "  " : ""}${plain(entry)}`)
      if (entries === undefined) problems.push(`${name}: "${page}", "${section}" is not indexed.`)
      else if (entries.join("\n") !== expected.join("\n")) {
        problems.push(
          `${name}: "${page}", "${section}" lists other titles than the guide's, which are:\n${
            expected.map((entry) => `${entry.startsWith("  ") ? "    " : "  "}- ${entry.trim()}`).join("\n")
          }`
        )
      }
      listed.delete(`${file}#${section}`)
    }
  }
  for (const { page, section } of listed.values()) {
    problems.push(`${name}: "${page}", "${section}" is no section that the index holds.`)
  }
  return problems
}

// The skill the package ships names the pages and the sections of the guide as `The guide, "<page>", "<section>"`, the
// section optional, within its prose, where a name may be wrapped onto the next line. Inline code only shows the form.
const problemsOfSkill = (name: string, text: string, pages: ReadonlyMap<string, ReadonlyArray<string>>) => {
  const problems: Array<string> = []
  const prose = text.replace(/`[^`\n]*`/g, "``").replace(/\s+/g, " ")
  for (const [, page = "", section] of prose.matchAll(/The guide, "([^"]+)"(?:, "([^"]+)")?/g)) {
    const guide = pages.get(page)
    const found = guide === undefined || section === undefined ? 1 : sectionsOf(guide, section)
    if (guide === undefined) problems.push(`${name}: the guide has no page "${page}".`)
    else if (found !== 1) {
      problems.push(`${name}: "${page}", "${section}" is ${found === 0 ? "not there" : "there more than once"}.`)
    }
  }
  return problems
}

const command = Command.make(
  "comments",
  {
    guarantees: Flag.Boolean("guarantees").pipe(
      Flag.withDescription(
        "Prints each item of \"What you can rely on\" with the mutations that name it and the tests that kill them"
      ),
      Flag.withDefault(false)
    )
  },
  Effect.fnUntraced(function*({ guarantees }) {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const root = yield* repository
    const read = (file: string) => fs.readFileString(path.join(root, file))
    const problems: Array<string> = []
    const pages = new Map<string, ReadonlyArray<string>>()
    const files = new Map<string, ReadonlyArray<string>>()
    for (const name of yield* fs.glob("site/guide/*.md", { root })) {
      const lines = (yield* read(name)).split(/\r?\n/)
      const title = lines.find((line) => line.startsWith("title: "))?.slice("title: ".length)
      files.set(path.basename(name), lines)
      if (title === undefined) problems.push(`${name} has no title.`)
      else pages.set(title, lines)
    }
    for (const name of yield* fs.glob("{src/**,bridges}/*.ts", { root })) {
      if (!/\.test(_\w+)?\.ts$/.test(name)) problems.push(...problemsOfSource(name, yield* read(name), pages))
    }
    for (const name of yield* fs.glob("skills/*/SKILL.md", { root })) {
      problems.push(...problemsOfSkill(name, yield* read(name), pages))
    }
    problems.push(...problemsOfIndex("skills/effect-tea/SKILL.md", yield* read("skills/effect-tea/SKILL.md"), files))
    const items = reliedOn(pages.get("Guarantees") ?? [])
    const groups = propertiesOf(yield* read(search))
    problems.push(...problemsOfMutations(items), ...problemsOfSearch(items, groups), ...problemsOfCeilings(pages))
    const texts = new Map<string, ReadonlyArray<string>>()
    for (
      const name of new Set(Object.values(readings).flatMap(({ reads }) => reads.map((read) => read.split("#")[0])))
    ) {
      if (name !== undefined) texts.set(name, (yield* read(name)).split(/\r?\n/))
    }
    const cut = yield* fs.glob("docs/{invariants,rejected}/*.md", { root })
    problems.push(...problemsOfReadings(texts), ...problemsOfUncounted(texts, cut))
    if (problems.length > 0) return yield* new Failed({ message: problems.join("\n") })
    if (guarantees) yield* Console.log(index(items, groups))
  })
)

main(command)
