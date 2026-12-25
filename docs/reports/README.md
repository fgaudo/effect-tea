# The reports of the audits

An audit looks for what is wrong or missing in the library. There are three: a review of the premises
([`premise-review`](../../.agents/skills/premise-review/SKILL.md)), a reading of the promises and of the examples
([`promise-reading`](../../.agents/skills/promise-reading/SKILL.md)), and a trial of the library or a check of an
upgrade ([`guide-reader`](../../.agents/skills/guide-reader/SKILL.md)). An audit collects, and decides nothing
("Deciding" in [`AGENTS.md`](../../AGENTS.md)). This page says how, for all three, and each skill says what is its own.

The rule is the owner's, of 25 December 2026: [`docs/rejected/checks.md`](../rejected/checks.md), "An audit that mends
what it finds", says what it replaced, and why.

A review of a step's own change is no audit: whoever wrote the change fixes what the review finds in it
([`ROADMAP.md`](../../ROADMAP.md), "How the steps run").

## What the session that runs an audit does

1. It checks each finding, as the skill says, in a copy and never on `main`. A finding that the check shows to be false
   stays in the report, with the reason, since to discard one is to decide.
2. It writes the report, `docs/reports/<date>-<audit>.md`, with:
   - the commit that was read, and what was not read;
   - each finding, under a name of its own: what a user meets, what shows it, and what the session's own check showed.
     The grade and the fix that an agent proposed are given as that agent's;
   - the findings that seem to have one cause, said to be so, and the ways out that the session sees, with none chosen;
   - what was ruled out, each with its reason;
   - the branches that hold the tests and the programs of the agents, each with its commit. A failing test stays there,
     and does not come to `main` with the report.
3. It mends by itself a typo, a broken link, and a wrong name or path in a document, and nothing else. It lists each in
   the report. It touches no code, no test and no example, and no sentence whose meaning would change. A doc comment
   counts as a document, here and below. Where a sentence is false of the code, to say which of the two is wrong is a
   decision. In doubt, it writes a finding.
4. It commits the report, those mends, what the skill asks it to record, and a step of `ROADMAP.md`, "Next, in order",
   before every other: to analyse the report. The step says that it waits for the owner to name its model and effort.
   The session may propose them there, with the reason. The same commit says in the roadmap that the audit is done for
   that release, and names the commit that it read: the next audit of that kind starts from it, and so reads what came
   of this report too.

An audit is done once its report is committed, whatever the report holds. The session stops once each audit that it was
asked for has its report, and never goes on to the analysis, at whatever level it runs. The audits before a release read
one commit, and one step analyses their reports together, so that a cause met by two of them is weighed once: a report
that finds such a step waiting is added to it.

## What the step that analyses a report does

It runs in a context of its own, at the model and effort that the owner named, and starts from the report. No other step
begins before it is done.

1. It decides each finding by "Deciding", after the entries of [`docs/rejected.md`](../rejected.md) on it. Each skill
   says what a finding of its kind may become. The grades and the proposals of the report do not bind it.
2. It plans by cause, and not by finding. A change of the code of `src/` or of `bridges/`, or of the API, is a step of
   `ROADMAP.md`, with its model and effort. A change of a test, of a document or of an example it makes itself, or
   leaves to a step.
3. It deletes the report in the commit that ends it. The body of that commit says how much was read, how many findings
   of each kind there were, and what became of them.

A release waits for this step, and for the steps that it leaves before that release. Only the owner puts one off.
