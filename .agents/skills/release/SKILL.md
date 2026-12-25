---
name: release
description: How @fgaudo/effect-tea is versioned and released: the changelog entry a change needs and the version it raises, the release commit and tag, the documentation site the tag deploys to GitHub Pages, what the package contains, and what is left to the author (pushing, and publishing to npm). Use when writing a changelog entry, choosing the next version, releasing, or building the documentation site.
---

# Versions, changelog and releases

The version in `package.json` is the one the next release will have, decided by the changes that make it.

## The changelog entry

[`CHANGELOG.md`](../../../CHANGELOG.md) holds only what a program that uses the package, or its tests, may
notice on upgrading from the last release, and what its author would now write otherwise. Its `(unreleased)` section is
the net change since that release, not a log of the work.

Before a commit, answer these in order:

1. **Does a program that is upgraded notice it, with no page read again?** What it calls, what compiles, what is
   installed with it, and what the run, the testing tools and the bridges do, their costs too. A promise withdrawn has
   an entry where a program or a test may rest on it, and none where its `Upgrade:` would say that there is nothing to
   change. Of the documentation, only a rule or a piece of advice of the guide that is new, or was wrong, and after
   which a user writes their program otherwise, gets one. Never an entry for a rewording, a sentence made exact, a
   promise of what was so before, a page or a section that moves, an example, tests, tooling, internals, the
   repository's documents or the API reports: the owner found the changelog full of them.
2. **Did it exist in the last release?** Compare with its tag (`git show v<last>:src/index.ts`). A change of what the
   unreleased section added edits that entry, or needs none.
3. **Does the section already cover it?** Read it whole first. A change to what an entry describes edits that entry,
   which says the final result, the old spelling and the new. Changes of one kind are one entry.
4. **Which heading?** `Added` for what is new; `Changed` for what behaves or is spelled otherwise; `Fixed` for what did
   not do what the last release promised. A program that compiled and no longer does is `**Breaking**`, under
   `Changed`, even when the types were wrong before, and so is a promise withdrawn that has an entry (1), which
   starts `**Breaking**: unspecified, and no longer promised:`. What the guide does not promise has no entry. `Guide`,
   the last heading of a section, for its rules and its advice, each entry with its page.

An entry is one line, two at most: what changes, in the user's words, with no why and no example. One that groups
changes of one kind lists them, a few words each. A breaking entry starts with `**Breaking**:`, is the first under
`Changed` where it changes what is installed with the package, as a peer range, and adds below it, indented, `Upgrade:`
with the old and the new spelling and, where the old still compiles, how to find its places, in at most three lines.

## The version

[Semantic versioning](https://semver.org). The first change that needs an entry after a release opens a
`## <version> (unreleased)` section, and each change raises the version if it needs more than the section says. Before
1.0, a breaking change raises the minor version, and everything else the patch. The version never goes down, and
`package.json` and the changelog agree.

## Releasing

1. The leads of `ROADMAP.md`, "Leads", are weighed together, each tried once by what its line says would show it: one
   that a program of the guide shows becomes a step of this release, and any other an entry of `docs/rejected.md`. The
   steps are done before the readings, which so read what they change.
2. The audits are run before each release, on one commit, but those that `ROADMAP.md`, "Next, in order", says are done
   for it: a review of the premises ([`premise-review`](../premise-review/SKILL.md)), a reading of the promises against
   the tests, and of the guide's rules against the examples ([`promise-reading`](../promise-reading/SKILL.md)), each
   over the changes since the commit that the roadmap names for it, and one trial of the library
   ([`guide-reader`](../guide-reader/SKILL.md)). None covers the bridge to snabbdom, which is kept as it is
   ([`docs/rejected/bridges.md`](../../../docs/rejected/bridges.md), its first entry). Where the release's section of
   `CHANGELOG.md` has a `**Breaking**` entry, and there is an application on an earlier version, the owner's or one of a
   trial, a check of an upgrade, of the same skill, reads that section. The session that runs them writes a report and
   stops: it fixes nothing, and does not go on to the next point ([`docs/reports/`](../../../docs/reports/README.md)).
   The release goes on once the step that analyses the report is done, with the steps that it leaves for this release,
   and once the leads that they left are weighed as in point 1.
3. The checks pass (`bun run typecheck`, `bun run lint`, `bun run test`, `bun run comments`), every mutation is killed
   (`bun run mutations`), and the site builds without warnings. `bun run interleavings` runs too: an order it finds
   goes in `ROADMAP.md`, and is weighed before the release.
4. In `CHANGELOG.md`, replace `(unreleased)` with the date: `## 0.6.0 (2026-10-23)`.
5. Commit that change alone, `release <version>`, and tag it `v<version>` (a lightweight tag). The owner pushes the
   commit and the tag ("Deciding" in `AGENTS.md`); the tag deploys the site (`.github/workflows/docs.yml`). The
   version is released once the owner has published it, not before: a change that needs an entry before then reopens
   its section, `(unreleased)` again with the same version, and deletes the tag, which this point makes again.
6. The owner publishes the package: never run `npm publish` or `bun publish`.

## What the package contains

`files` in `package.json`: `dist/`, `src/` without its tests, the guide, the tutorial, the examples and the bridges
without their `tsconfig` files, the skill (`skills/`), `README.md` and `CHANGELOG.md`. `bun run smoke` checks that every
file the documentation links is in it, and `bun pm pack` shows it (`prepack` builds `dist/`). Lifecycle scripts run
without `node_modules/.bin` on the `PATH`: `tools/build.ts` resolves `tsc` itself, and `prepare` runs `effect-tsgo`
through `bunx`.

## The documentation site

[`site/`](../../../site) builds `https://fgaudo.github.io/effect-tea/`: the API reference that TypeDoc makes of the doc
comments, the README as its home page, the guide and the tutorial as project documents, and each example under
`examples/<name>/`. Built with

```sh
cd site && bun install && bun run build
```

into `site/dist/`, with no warnings: a warning is a doc comment to fix. `site/` has its own TypeScript 6, since TypeDoc
does not support TypeScript 7 yet ([`upgrade-effect`](../upgrade-effect/SKILL.md)).

- Links between the pages are relative, and so are those to the repository's files, which `site/build.ts` sends to the
  repository at the built commit. The one link to a file the package does not ship, the test of the guarantees, is to
  `tree/main`. The README links the guide on the published site.
- The tutorial holds no code of its own: each block is `{@includeCode}` of a `// #region` of
  [`examples/timer`](../../../examples/timer), and the block of "Writing a bridge" is the one of
  [`examples/bridge.ts`](../../../examples/bridge.ts). A change of either keeps its regions, and the prose, true.
- The README's `` ```mermaid `` blocks are drawn by `site/mermaid.ts`, which `site/custom.ts` imports on a page that has
  one. `site/package.json` overrides `katex` for an advisory of `bun audit`, until mermaid depends on a fixed version,
  and the site's audit ignores two advisories of minimatch, fixed only in minimatch 11, which TypeDoc 0.28.20 does not
  take: the workflows' comment says when the ignores go.
