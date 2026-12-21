import { type Target, readKey, targetKey } from './targets.ts'
import { type ItemType, type Role, rulesOf, ruleTarget, sameRule } from './standing.ts'
import { type Item, type Tick, type List, countRows } from './shapes.ts'
import { read } from './open.ts'
import { Book, Unreadable } from './book.ts'
import { SAMPLE } from './limits.ts'
import { typesChoosing } from './choices.ts'

/* ------------------------------------------------------------------ *
 * Reading
 * ------------------------------------------------------------------ */

/** One line about a checklist, for the pick-or-create screen and the tool. */
export interface Summary {
  id: string
  name: string
  at: string
  by: string
  items: number
  /** How many targets this list is held against. */
  targets: number
  /** Which ones, so the screen listing every checklist can say where each is in use. */
  held: Target[]
  /**
   * The types × roles it applies to (`list/standing.ts`), which `targets` does
   * not count: a rule is on the list, not in its folder. Empty for a list that
   * applies by no rule.
   */
  applies?: Target[]
  /** The module whose work it is for. Absent for every module's. */
  for?: string
  /** Where it came from when it was not typed here: `starter:<id>`, `import:…`. Absent for a list typed here. */
  origin?: string
  /**
   * The one item this list's lines are for, as a target key, when it is the
   * lines somebody added for that item alone rather than a list a person named.
   */
  only?: string
  /**
   * The types of item this list is THE checklist for in this project (`list/choices.ts`). Absent for
   * none: a standard with none is unassigned.
   */
  chosen?: ItemType[]
}

/** How many items are in each state for one target. They add up to `total`. */
export interface Counts {
  passed: number
  failed: number
  na: number
  /** Somebody is on it now. */
  working: number
  /** It cannot be answered yet. */
  blocked: number
  unchecked: number
}

export interface Held {
  checklist: List
  /** The target these ticks are for, or null when the list is being read on its own. */
  target: Target | null
  /**
   * The rules this instance is in front through — types × roles — when the
   * list is not held against its item by itself. Absent otherwise. The ticks
   * are the item's either way.
   */
  through?: Target[]
  /** The roles of the angle it applies through: `['any']` for a list for any role. Absent with `through`. */
  as?: Role[]
  rows: { item: Item; done: Tick | null }[]
  /** How many items are ticked `passed`. Failed and not applicable are in `counts`. */
  done: number
  counts: Counts
  total: number
}

export interface Store_ {
  lists: Summary[]
  trouble: string | null
  /**
   * True when nothing said which project this is, so there is nowhere to look.
   *
   * Beside `trouble` rather than folded into it, because it is not a fault and
   * must not be drawn as one. A container that printed "no project open" in the same
   * red box as "this file will not parse" would be teaching a reader that the
   * ordinary state is a breakage.
   */
  nowhere: boolean
}

/** Every checklist in this project, by name. */
export function checklists(projectPath: string | null | undefined): Store_ {
  const { book, where, trouble } = read(projectPath)
  return { lists: summaries(book), trouble, nowhere: where === 'nowhere' }
}

/**
 * One line per list, from a book already open.
 *
 * `held` names the targets only for a list held against a handful
 * (`SAMPLE`), which costs the few bucket files those few are in. A list held
 * against more says how many in `targets`, and its edit page or the
 * `checklists` tool with its id lists them: the list of every checklist is
 * read after every write, and must not open every list's whole folder to say
 * "held against 40,000".
 */
export function summaries(book: Book): Summary[] {
  return Object.values(book.lists)
    .map((list) => ({
      id: list.id,
      name: list.name,
      at: list.at,
      by: list.by,
      items: list.items.length,
      targets: list.holds,
      held: list.holds && list.holds <= SAMPLE ? sample(book, list.id) : [],
      applies: rulesOf(list).map(ruleTarget),
      ...(list.for ? { for: list.for } : {}),
      ...(list.origin ? { origin: list.origin } : {}),
      ...(list.only ? { only: list.only } : {}),
      ...(typesChoosing(book.choices ?? {}, list.id).length ? { chosen: typesChoosing(book.choices ?? {}, list.id) } : {}),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** The few targets a list is held against, or none when one of its bucket files will not parse — that is said where the list is opened. */
function sample(book: Book, id: string): Target[] {
  try {
    return book.heldKeys(id).map(readKey).filter((one): one is Target => one !== null)
  } catch (e) {
    if (e instanceof Unreadable) return []
    throw e
  }
}

/** One list against one target (or none), with the ticks made there beside each item. */
export function heldOf(book: Book, list: List, target: Target | null): Held {
  const on = target ? (book.entry(list.id, targetKey(target))?.ticks ?? {}) : {}
  const rows = list.items.map((item) => ({ item, done: on[item.id] ?? null }))
  const counts: Counts = countRows(rows)
  return { checklist: list, target, rows, done: counts.passed, counts, total: rows.length }
}

/** Open, run, and turn a file that will not parse into the trouble every reader already carries. */
export function reading<T>(projectPath: string | null | undefined, empty: T, run: (book: Book) => T): { value: T; trouble: string | null; nowhere: boolean } {
  const { book, where, trouble } = read(projectPath)
  if (trouble) return { value: empty, trouble, nowhere: false }
  try {
    return { value: run(book), trouble: null, nowhere: where === 'nowhere' }
  } catch (e) {
    if (!(e instanceof Unreadable)) throw e
    return { value: empty, trouble: e.message, nowhere: false }
  }
}

/**
 * One checklist, with the ticks for one target beside each item.
 *
 * `target` may be null, which is the list read on its own — every row unticked,
 * because there is nothing for a tick to be ABOUT. That is not the same as a
 * target with no ticks yet, and the page says which it is: a list with no target
 * is not something anybody can tick.
 */
export function held(
  id: string,
  target: Target | null,
  projectPath: string | null | undefined,
): { held: Held | null; trouble: string | null; nowhere: boolean } {
  const got = reading<Held | null>(projectPath, null, (book) => {
    const checklist = book.lists[id]
    return checklist ? heldOf(book, checklist, target) : null
  })
  return { held: got.value, trouble: got.trouble, nowhere: got.nowhere }
}

/**
 * Every target one checklist is held against, with how much is ticked on each.
 *
 * Read off `targets`, not off the tick map, and that is the change. A target
 * with ticks on it that somebody has since released is NOT listed: the ticks
 * stay in the file untouched and come back the moment the target is held
 * again (see `release` below). What this answers is "where is this list in
 * use", and a released target is precisely the thing that is not.
 */
export function targetsOf(id: string, projectPath: string | null | undefined): { target: Target; done: number }[] {
  return reading(projectPath, [] as { target: Target; done: number }[], (book) => {
    const list = book.lists[id]
    if (!list) return []
    /* Rules first: they are on the list and have no ticks of their own — each item's are its own. */
    const standing = rulesOf(list).map((rule) => ({ target: ruleTarget(rule) as Target, done: 0 }))
    return [
      ...standing,
      ...book
      .heldKeys(id)
      .map((key) => {
        const target = readKey(key)
        return target ? { target, done: Object.keys(book.entry(id, key)?.ticks ?? {}).length } : null
      })
      .filter((row): row is { target: Target; done: number } => row !== null),
    ]
  }).value
}

/**
 * Whether one list is held against one target — one bucket file, where
 * `targetsOf` reads the list's whole folder. What the doors ask before a tick
 * or a hold, which is every press.
 */
export function holds(id: string, target: Target, projectPath: string | null | undefined): boolean {
  return reading(projectPath, false, (book) => {
    const list = book.lists[id]
    if (!list) return false
    if (target.kind === 'rule') return rulesOf(list).some((rule) => sameRule(rule, target))
    return book.holds(id, targetKey(target))
  }).value
}

/**
 * The whole store in the shape layout 1 wrote it — every list with the keys
 * it is held against, in order, and every tick, nested list → target → item.
 *
 * For reading by a person or a test, never for writing: it opens every
 * list's whole folder. `null` when the folder will not open.
 */
export function snapshot(projectPath: string | null | undefined): {
  checklists: Record<string, Omit<List, 'holds' | 'next'> & { targets: string[] }>
  ticks: Record<string, Record<string, Record<string, Tick>>>
} | null {
  const got = reading(projectPath, null, (book) => {
    const out = { checklists: {} as Record<string, Omit<List, 'holds' | 'next'> & { targets: string[] }>, ticks: {} as Record<string, Record<string, Record<string, Tick>>> }
    for (const list of Object.values(book.lists)) {
      const { holds: _holds, next: _next, ...says } = list
      out.checklists[list.id] = { ...says, targets: book.heldKeys(list.id) }
      for (const [key, entry] of book.all(list.id)) {
        if (entry.ticks && Object.keys(entry.ticks).length) (out.ticks[list.id] ??= {})[key] = entry.ticks
      }
    }
    return out
  })
  return got.trouble ? null : got.value
}
