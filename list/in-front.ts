import { type Target, targetKey } from './targets.ts'
import { 
  type ItemType,
  type Role,
  type PersonRole,
  type RefsRead,
  type Angle,
  type UndecidedRef,
  NOTHING_READ,
  angleRoles,
  typeOf,
  possibleTypes,
  ruleTarget,
 } from './standing.ts'
import { type Following, rungTarget, followingKeys, everywhere, showing, following } from './holding.ts'
import { type Choices, effective, chosenForAny, chosenFor } from './choices.ts'
import { type Held, reading, heldOf } from './read.ts'
import { Book } from './book.ts'
import { rungsFrom } from './scope.ts'
import { type List } from './shapes.ts'

/**
 * One item picked on the canvas — a ref, or the paper an epic is aimed at — as
 * the reading page draws a section for it: its type where it is known, the
 * roles it is read as, and the other roles from which some list would apply.
 */
export interface ItemInFront {
  /** The item: a ref, or the whole paper. */
  target: Target
  /** Its type, or null when the tracker has not said (`gh#41` with no row). */
  type: ItemType | null
  /** The roles of the angle it is read from: `['any']` for any role. */
  as: Role[]
  /** Roles outside the angle from which some list's rules would apply to it. Always empty since one checklist per type. */
  elsewhere: PersonRole[]
  /**
   * The ONE standing checklist its type uses (`list/choices.ts`), with whether this kehikko chose it
   * or the project did; null when none is chosen for its type, or its type is not known.
   */
  chosen?: { id: string; name: string; by: 'project' | 'kehikko' } | null
}

/**
 * Every checklist in front of a reader, each with the ticks for the target it
 * is in front of them AS.
 *
 * One read of the file for the whole answer, which is the reason this is here
 * rather than in `doors.ts` calling `held` once per list: the reading page asks
 * this on every context, and a context arrives after every selection change
 * anywhere on the canvas. `showing` in `list/holding.ts` decides which pairings
 * qualify and is pure; this is the half that has the store.
 */
export function inFront(
  /**
   * Several ladders rather than one, because several containers on a kehikko
   * can each be showing a place in the paper — two chapters open side by side,
   * or one chapter under the reader and another a container says it holds —
   * and every one of them is in front. The selection first and then each
   * ladder in turn, which keeps the order `showing` gives; a pairing found
   * twice — the whole-paper list, in front of both chapters — is one instance,
   * because it is one set of ticks.
   */
  /**
   * `whole` is an epic, and asks a different question: every pairing held
   * against that epic's paper, wherever in it, with no ladder climbed. It is
   * what the page asks while parts of the epic are picked out — see
   * `everywhere` in `list/holding.ts`.
   */
  /**
   * `following` is the space the reader is in, the modules whose containers
   * are in front there, and the kehikko showing it: what a list held against
   * one module's instance in one space is asked by, and an older release's
   * hold on the kehikko read through (`following` in `list/holding.ts`).
   */
  input: {
    ladders: readonly string[]
    selection: string[]
    whole?: string | null
    following?: Following | null
    /**
     * What the host's tracker reading said about the refs in front: each
     * one's type, the person's roles on it, and which of them the epics a
     * rule names name. What a list that applies by type × role is asked by
     * (`list/standing.ts`).
     */
    read?: RefsRead
    /** The angle the items are read from. `auto`, the person's own roles, when not said. Kept for older callers; no longer decides which standard is in front. */
    angle?: Angle
    /**
     * This kehikko's own choices (`list/choices.ts`), over the project's: kept by the host per
     * container and sent by the page. Absent: the project's alone.
     */
    choices?: Choices
    /**
     * The epic whose paper is a picked item: what a list for papers is asked
     * by, and what an item just for the paper is kept under. Null when no
     * paper is picked.
     */
    paper?: string | null
  },
  projectPath: string | null | undefined,
): { instances: Held[]; items: ItemInFront[]; undecided: UndecidedRef[]; trouble: string | null; nowhere: boolean } {
  const read = input.read ?? NOTHING_READ
  const angle = input.angle ?? 'auto'
  const asOf = (ref: string): Role[] => angleRoles(angle, Object.hasOwn(read.roles, ref) ? read.roles[ref] : null)
  const paperAs = angleRoles(angle, null)
  const items: ItemInFront[] = [
    ...input.selection.map((ref) => ({ target: { kind: 'ref', ref } as Target, type: typeOf(ref, read), as: asOf(ref), elsewhere: [] as PersonRole[] })),
    ...(input.paper
      ? [{ target: { kind: 'paper', epic: input.paper, section: null } as Target, type: 'paper' as ItemType, as: paperAs, elsewhere: [] as PersonRole[] }]
      : []),
  ]
  const undecided = new Map<string, UndecidedRef>()
  const got = reading(projectPath, [] as Held[], (book) => visibleInstances(book, input, read, items, undecided))
  return { instances: got.value, items, undecided: [...undecided.values()], trouble: got.trouble, nowhere: got.nowhere }
}

function visibleInstances(
  book: Book,
  input: Parameters<typeof inFront>[0],
  read: RefsRead,
  items: ItemInFront[],
  undecided: Map<string, UndecidedRef>,
): Held[] {
  undecided.clear()
  /* Which rules put a list in front of an item, by `<list>|<key>`, for the row's label. */
  const through = new Map<string, { rules: Target[]; roles: Role[] }>()
  const ladders = input.ladders.length ? input.ladders : ['']
  /*
   * The keys anything in front could be held under: each reference, each
   * rung of each ladder, each container. A list is asked about these and
   * nothing else, so a context opens one bucket per group in front — and
   * `showing` and its siblings, which are pure and ask `includes`, are
   * handed only the keys among these that the list does hold. The answer is
   * the one they would have given the list's whole set of keys.
   */
  const asked = new Set<string>([
    ...input.selection.map((ref) => targetKey({ kind: 'ref', ref })),
    ...ladders.flatMap((ladder) => rungsFrom(ladder).map((rung) => targetKey(rungTarget(rung)))),
    ...(input.following ? followingKeys(input.following) : []),
  ])
  const choices = effective(book.choices ?? {}, input.choices)
  const chosenRef = new Map(input.selection.map((ref) => [ref, chosenForAny(choices, possibleTypes(ref, read), book.lists)] as const))
  const chosenPaper = input.paper ? chosenFor(choices, 'paper', book.lists) : null
  const whose = (id: string, type: ItemType): 'project' | 'kehikko' => (input.choices?.[type] === id ? 'kehikko' : 'project')
  for (const item of items) {
    if (item.target.kind === 'paper') {
      const list = chosenPaper ? book.lists[chosenPaper] : undefined
      item.chosen = list ? { id: list.id, name: list.name, by: whose(list.id, 'paper') } : null
    } else if (item.target.kind === 'ref') {
      const got = chosenRef.get(item.target.ref)
      const list = got?.answer === 'one' ? book.lists[got.id] : undefined
      item.chosen = list && got?.answer === 'one' ? { id: list.id, name: list.name, by: whose(list.id, got.type) } : null
    }
  }
  const context = { book, input, asked, chosenRef, chosenPaper, through, undecided }
  const lists = Object.values(book.lists)
    .filter((list) => list.holds > 0 || Object.values(choices).includes(list.id))
    .map((list) => targetsFor(list, context))
    .filter((list) => list.targets.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name))
  const seen = new Set<string>()
  const found = [
    ...(input.whole
      ? everywhere({ epic: input.whole, selection: input.selection, lists })
      : ladders.flatMap((ladder, index) => showing({ ladder, selection: index === 0 ? input.selection : [], lists }))),
    ...(input.following ? following({ ...input.following, lists }) : []),
  ]
  return found
    .filter((one) => {
      const key = `${one.id}|${targetKey(one.target)}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .flatMap((one) => {
      const list = book.lists[one.id]
      if (!list) return []
      const by = through.get(`${one.id}|${targetKey(one.target)}`)
      return [by ? { ...heldOf(book, list, one.target), through: by.rules, as: by.roles } : heldOf(book, list, one.target)]
    })
}

interface TargetContext {
  book: Book
  input: Parameters<typeof inFront>[0]
  asked: Set<string>
  chosenRef: Map<string, ReturnType<typeof chosenForAny>>
  chosenPaper: string | null
  through: Map<string, { rules: Target[]; roles: Role[] }>
  undecided: Map<string, UndecidedRef>
}

function targetsFor(list: List, context: TargetContext) {
  const { book, input, asked, chosenRef, chosenPaper, through, undecided } = context
  const targets = list.holds > 0 ? [...asked].filter((key) => book.holds(list.id, key)) : []
  if (input.whole && list.holds > 0) {
    for (const [key, entry] of book.group(list.id, `paper:${input.whole}`)) {
      if (entry.since !== undefined && !targets.includes(key)) targets.push(key)
    }
  }
  /*
   * The ONE standing checklist each item's type uses (`list/choices.ts`) is in front of it, as
   * that item: the same key and so the same ticks a hold by hand would have. Not the rules, and
   * not the angle: two standards for merge requests is one chosen and one unassigned. An item
   * whose type the tracker has not said, and whose possible types use different lists, is said,
   * never guessed.
   */
  for (const ref of input.selection) {
    const key = targetKey({ kind: 'ref', ref })
    const got = chosenRef.get(ref)
    if (!got) continue
    if (got.answer === 'one' && got.id === list.id) {
      if (targets.includes(key)) continue
      targets.push(key)
      through.set(`${list.id}|${key}`, { rules: [ruleTarget({ types: [got.type], roles: ['any'], epic: null })], roles: ['any'] })
    } else if (got.answer === 'unknown' && got.ids.includes(list.id)) {
      const row = undecided.get(ref) ?? { ref, why: 'kind' as const, lists: [] }
      if (!row.lists.includes(list.name)) row.lists.push(list.name)
      undecided.set(ref, row)
    }
  }
  /* And the paper, when one is picked: the checklist papers use. */
  if (input.paper && chosenPaper === list.id) {
    const key = targetKey({ kind: 'paper', epic: input.paper, section: null })
    if (!targets.includes(key)) {
      targets.push(key)
      through.set(`${list.id}|${key}`, { rules: [ruleTarget({ types: ['paper'], roles: ['any'], epic: null })], roles: ['any'] })
    }
  }
  return { id: list.id, name: list.name, targets }
}
