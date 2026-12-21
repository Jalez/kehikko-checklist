import { type ItemType } from './standing.ts'
import { type Target } from './targets.ts'
import { type Fact, type Evidence } from './evidence.ts'
import { type TickState } from './shapes.ts'
import { type Summary, type Held } from './read.ts'
import { Book } from './book.ts'

/* ------------------------------------------------------------------ *
 * Writing
 * ------------------------------------------------------------------ */

/** A rule as a door hands it to the store: words, read and refused here (`rulesFrom`). */
export interface RuleInput {
  types: readonly string[]
  roles?: readonly string[]
  epic?: string | null
}

export type Op = (
  /** Start a list — and, with `rule`, say at once which types × roles it applies to. */
  | { op: 'create'; name: string; rule?: RuleInput; by: string; viaMcp?: boolean }
  /**
   * Adopt a starter (`list/starters.ts`): a standing checklist made from its
   * lines and its kinds, in one press. The person's press only — refused
   * through the MCP door — and never twice for one starter.
   */
  | { op: 'adopt'; starter: string; by: string; viaMcp?: boolean }
  /**
   * Choose the ONE standing checklist every item of a type uses in this project (`list/choices.ts`):
   * a list (`id`), a starter adopted for it on the way (`starter`), or none (`id: null`). The
   * person's, on the page; refused through the MCP door.
   */
  | { op: 'choose'; type: ItemType; id: string | null; starter?: string; by: string; viaMcp?: boolean }
  /**
   * Say what a list applies to, whole: every rule it has, replaced by these.
   * The edit page's types × roles; an empty array is a list that applies by
   * no rule. Every tick is kept.
   */
  | { op: 'applies'; id: string; rules: readonly RuleInput[]; by: string; viaMcp?: boolean }
  /**
   * Add a line for ONE item only — a ref, or a paper — on top of the lists
   * that apply to it. Kept on a list of that item's own (`only`), made with
   * its first line and gone with its last; ticked with the item's ticks.
   */
  | { op: 'add-for'; target: Target; text: string; by: string; viaMcp?: boolean }
  | { op: 'rename'; id: string; name: string; by: string; viaMcp?: boolean }
  /**
   * Say which module's work this list is for, or (with null) that it is every
   * module's. `present` is the module ids the caller knows to be here, which
   * this store cannot know: they turn a short name into the id it means, and
   * are what a refusal offers.
   */
  | { op: 'for'; id: string; module: string | null; present?: readonly string[]; by: string; viaMcp?: boolean }
  | { op: 'forget'; id: string; by: string; viaMcp?: boolean }
  /**
   * Copy a checklist out of ANOTHER project into this one.
   *
   * The one operation here that reads two stores, and the only one whose `id`
   * names something that is not in the project being written to: `from` is the
   * source project's path and `id` is the checklist's id THERE.
   *
   * ## Where `from` comes from, and why this store does not care
   *
   * A person picked it. The page asks the host `projects.pick`, the host draws
   * the dialog out of its own projects, and the answer is one absolute path.
   * This module has no way to enumerate projects and must never grow one — see
   * the protocol's `projects:pick`. From this file's side that is invisible and
   * deliberately so: `from` is a project path exactly like `projectPath`, goes
   * through the same `store.ts` fence, and is refused by the same sentences if
   * it is not a folder on this machine. A store that treated a picked path as
   * more trustworthy than the open one would be a fence with a gate in it.
   */
  | { op: 'import'; from: string; id: string; by: string; viaMcp?: boolean }
  | { op: 'add'; id: string; text: string; by: string; viaMcp?: boolean }
  | { op: 'reword'; id: string; item: string; text: string; by: string; viaMcp?: boolean }
  | { op: 'move'; id: string; item: string; to: number; by: string; viaMcp?: boolean }
  | { op: 'drop'; id: string; item: string; by: string; viaMcp?: boolean }
  /** Say which tracker fact is this item's evidence, or (with null) that none is. */
  | { op: 'cite'; id: string; item: string; fact: Fact | null; by: string; viaMcp?: boolean }
  /**
   * Hold this list against one more target, or stop holding it against one.
   *
   * The two writes the report asked for, and the only two that change what a
   * list is ABOUT; everything else here changes what a list says or what has
   * been done on it. `release` never deletes a tick. The ticks against a
   * released target stay in the file and are shown again the moment the target
   * is held again, because "I no longer want this list in front of me in
   * chapter 3" and "forget what was done in chapter 3" are two sentences, and
   * only the first was said.
   */
  | { op: 'hold'; id: string; target: Target; by: string; viaMcp?: boolean }
  | { op: 'release'; id: string; target: Target; by: string; viaMcp?: boolean }
  | {
      op: 'tick'
      id: string
      item: string
      target: Target
      done: boolean
      /** What the tick says. Defaults to `passed`; ignored when `done` is false. */
      state?: TickState
      by: string
      viaMcp?: boolean
      note?: string
      evidence?: Evidence
    }
) & {
  /**
   * The person's own words asking for this change, when an agent makes it.
   * A standing checklist is the person's: through the MCP door every change to
   * one — and making one — is refused without them (`personsCall`). Ignored
   * for the page, which IS the person.
   */
  asked?: string
}

export type Result =
  | { ok: true; said: string; lists: Summary[]; held: Held | null; id: string }
  | { ok: false; error: string }

export interface Mutation {
  book: Book
  by: string
  at: string
  answer: (id: string, said: string, target: Target | null) => Result
}

export type Command<K extends Op['op']> = Extract<Op, { op: K }>
