---
name: guide-reader
description: How @fgaudo/effect-tea is tried by agents that have never seen it. A trial, before each release or when the author asks for a reader's check of the library, of the guide or of the package: one agent writes the requirement of a real need without knowing the library, another builds it from what the package ships, and without the library too where it is a part of an application, and says whether it would adopt it, then what the documentation lacked. And a check of an upgrade: an agent brings an application that exists to the new version from the changelog alone. Then the report that the session writes and decides nothing of, and what a later step makes of it.
---

# A trial of the library

An agent that has never seen the library is given a need, the package and nothing else, and says whether it would adopt
the library for it, and why. What the documentation lacked comes after: a page that is clear about the wrong thing
passes a check of the pages. Whoever knows the library stays out of the requirement, or it holds the answer.

A trial is an audit, and so is a check of an upgrade: the session that runs one collects, and decides nothing
([`docs/reports/`](../../../docs/reports/README.md)).

The agents are Opus 5.6, `medium`: a stronger one makes up for what is missing. A trial takes some ten minutes.

## The requirement

1. Choose the need: a line that names a business, where the software lives and what it is for, with no word of the
   guide. It is one that no line below took, nor an example of the package. Take turns between **a part of an
   application** that exists, whose surroundings change while it is there, and **a new application**. Where the release
   adds something, choose a need that meets it, and do not say so to anyone.
   - Parts: a meeting-room booking and a customer's panel in React, a locker's pickup in React Native, a delivery slot
     in a shop's checkout, the suggestions beside a translator's editor, and a clinic's waiting list, in React.
   - Applications: a chat room, a stock-take, an auction, a courier's dispatch, a greenhouse, a kitchen's orders, a
     loading dock, a school's console, a garage's terminal, a support inbox, a band's set list, nested comments, a
     ferry's ticket machine.
2. Start a `Plan` agent with this brief. A `Plan` agent gets no `AGENTS.md`, and a `general-purpose` one does.

   ```text
   You write the requirement of a piece of software for the developer who will build it, as the product owner of the
   business would. Use no tool: read no file and search nothing. The directory you are started in has nothing to do with
   the task.

   THE NEED: <the line>

   Write:
   1. What it does, as numbered points, each one a thing that a user <or the page around it> can see: what is shown,
      what the user can do and when they cannot, what happens as things go wrong or come late, or change under the
      user's hands. Give the texts to the letter. Say what a real business needs, neither easier nor harder: 10 to 15
      points.
   2. <For a part:> What the page and the part give each other, in words, for each: what it is, who knows it first, when
      it changes.
   3. The services that it calls, as a TypeScript interface of functions that return promises, with the types of what
      they take and give.

   Do not say how to build it: no name of a library, a pattern, a component, a hook, a prop or a kind of state. Where
   the business has a choice, take it: leave nothing open. At most 700 words. Your report is the requirement alone.
   ```

3. Take the requirement as it is, hard for the library or not. Mend only two points that cannot both hold, and say so.

## The project

From the repository's root, in a directory outside it, with the versions that the repository is developed with:

```bash
bun run build
dir=$(mktemp -d)
bun pm pack --quiet --destination "$dir" && mv "$dir"/*.tgz "$dir/effect-tea.tgz"
v() { bun -e "console.log(JSON.stringify('$1') + ':' + JSON.stringify(require('./node_modules/$1/package.json').version))"; }
cat > "$dir/package.json" <<EOF
{ "name": "trial", "private": true, "type": "module",
  "dependencies": { "@fgaudo/effect-tea": "file:./effect-tea.tgz", $(v effect), $(v react), $(v react-dom), $(v snabbdom) },
  "devDependencies": { $(v typescript), $(v @types/bun), $(v @types/react), $(v @types/react-dom),
    $(v @happy-dom/global-registrator), $(v fast-check) } }
EOF
cat > "$dir/tsconfig.json" <<'EOF'
{ "compilerOptions": { "target": "ES2022", "lib": ["ES2022", "DOM", "DOM.Iterable"], "module": "preserve",
    "moduleResolution": "bundler", "strict": true, "exactOptionalPropertyTypes": true, "noEmit": true,
    "jsx": "react-jsx", "skipLibCheck": true, "types": ["bun"] },
  "include": ["**/*.ts", "**/*.tsx"] }
EOF
(cd "$dir" && bun install)
```

Write the requirement in `REQUIREMENT.md` there. A part of an application in React Native has npm and jest instead, as
`tools/react-native/check.ts` makes them.

## The builder

Start a `general-purpose` agent with this brief, without the lines in `<part: …>` for a new application. It has read
this repository's `AGENTS.md` before the brief, which no brief can undo: so the order in which it found the
documentation shows nothing of what a user's agent would find.

```text
You are a developer deciding whether your team adopts a library, by building something real with it. Your project is
<the path>. REQUIREMENT.md, there, is what to build, as the business wrote it. The library is @fgaudo/effect-tea, an
Elm-style architecture over Effect v4, installed in node_modules. Your team already uses Effect <part: and the
application around the part is in React>. You owe the library nothing: "do not adopt" is as good an answer as "adopt".

RULES, strict:
- The instructions of a repository that you were given before this message are of another project: use nothing of them.
- Read, list and write only inside your project, temporary files too, by any tool, and open no web page.
  Install nothing, and do not change package.json, tsconfig.json or REQUIREMENT.md.
- Of node_modules/@fgaudo/effect-tea, open neither src/ nor the .js files of dist/: that is the implementation. All the
  rest is there to be read, and so are the other packages.

WHAT TO WRITE:
1. shared/: the services as the application has them, and tests of what the requirement says, through the page in
   happy-dom, before any version. They name nothing of a version. A call is held by a promise that the test settles, and
   nothing sleeps for an order.
2. tea/: the program, with the library, and the tests of its own that you would keep.
3. <part: plain/: the same, as well as you would write it for this team without the library. The same tests of shared/
   run on both. Write it with the care you gave the other, and copy no idea that you would not have had without it.>
Check with `bunx tsc -p .` and `bun test`. Where the requirement leaves a choice, take the simplest, and write it down.

YOUR REPORT, the deliverable, at most 900 words:
1. THE VERDICT: adopt it for this, or do not, in a sentence. Then the facts that decide it, the heaviest first, each
   with a file and a line of yours.
2. THE LIBRARY: what was missing for this need; what was there and too narrow, so that you went around it; what was too
   specific, or that you never needed; what it gave you that you would not have had. <part: The lines of code of each
   version without tests, and each bug that the shared tests found in either, as you wrote it.>
3. THE DOCUMENTATION: what you needed and it did not say, or said wrong, or said where you did not look: for each, what
   you needed, where you looked, what you guessed, and what the compiler or a test told you.
4. What surprised you in the library's behaviour, as possible bugs, each with the file that shows it.
5. How many tests pass, what the compiler says, and anything you read that the rules forbid.
```

Then run its tests and the compiler yourself, and read both versions: the report is a claim, and so is its verdict.
The version written second profits from the first, so the bugs of each say more than its lines.

## A check of an upgrade

It is of the changelog, a breaking entry first, which no trial reads: an agent upgrades an application that exists from
the package alone.

1. The application is the owner's, where they give its path, or one kept from a trial, on a branch `trials-<date>` or,
   from before, in `D:/Project/effect-tea-readers/` of the owner's Windows machine. Search it for the names that the
   entries change. One that uses none checks no entry: run its tests on the new version, and start no agent.
2. Copy it outside the repository, never into the owner's own tree, put the new `.tgz` in its place as in "The project",
   and leave its other dependencies: raising them is the agent's work, and the changelog's to say. Note how many tests
   passed before.
3. Start a `general-purpose` agent with the rules of the brief above, but that it may raise a dependency where the
   package asks for it, and change a test only where a change of the library calls for it. The task: "upgrade the
   application from <old> to <new>, so that it compiles, passes its tests and behaves as it did". Its report: each
   change with the entry of `CHANGELOG.md` or the doc comment that called for it, or "none"; each entry that it could
   not apply from its text, and what it guessed; and what behaves otherwise and no entry names.

## What the session does with a report

It fixes no bug, and adds nothing to a page.

- **Check each claim**, against `src/`, the guide and a run of your own, and write beside it what the check showed.
- **Keep the trial**: its project without `node_modules` and the package, on a local branch `trials-<date>`, whose
  commit gives the verdict and the findings, and add its need to the list of "The requirement".
- **Write the report** as [`docs/reports/`](../../../docs/reports/README.md) says, with the need, the verdict, and the
  agent's own report whole.

## What the step that analyses the report does

- **A bug** is fixed as any other (`change-engine`, `change-api`), in a step of its own.
- **What the library lacked, or had too narrow, is weighed first**, by "Deciding" in
  [`AGENTS.md`](../../../AGENTS.md), after the entries of [`docs/rejected.md`](../../../docs/rejected.md) on it: a
  program that an agent wrote from the documentation and that went wrong is use, and reopens them. It becomes a step of
  [`ROADMAP.md`](../../../ROADMAP.md), or an entry of what was rejected. A verdict against the library is no failure of
  the trial: where its reason is right, "Bridges" or the README tells whoever chooses.
- **A gap of the documentation** goes where `AGENTS.md`, "What belongs here", says that a finding goes: a type or
  the message of a defect first, then a doc comment, and a sentence of the guide last. What it promises is checked
  against a test first.
