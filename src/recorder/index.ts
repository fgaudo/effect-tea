/**
 * The recorder: what a run was given, kept as data, written as JSON, played again and shrunk.
 *
 * The package holds its documentation, for the version installed: the guide in `site/guide/`, the tutorial in
 * `site/tutorial/` and the examples in `examples/`. A coding agent starts from `skills/effect-tea/SKILL.md`.
 * @module @fgaudo/effect-tea/recorder
 */
export { sessionCodec } from "./codec.ts"
export { record } from "./record.ts"
export { type Replay, replay } from "./replay.ts"
export type { Session } from "./session.ts"
export { shrink } from "./shrink.ts"
