import { dataFile, oldPapersFile, dataDir, NAMES, makeDir } from '../store.ts'
import { z } from 'zod'
import { Book, migrateLegacy, Unreadable } from './book.ts'
import { existsSync, readFileSync } from 'node:fs'
import { targetKey } from './targets.ts'
import { type Tick, type List } from './shapes.ts'
import { join } from 'node:path'
import { migrateChoices, type Choices, madeFor, chosenFor, typesChoosing } from './choices.ts'
import { type ItemType, typesName } from './standing.ts'
import { NOWHERE } from './limits.ts'

/**
 * This project's LAYOUT-1 file, or null when there is no project.
 *
 * Kept because `dev/migrate.ts` still writes a layout-1 file into a project
 * (it moves the store this app kept beside itself before stores lived in
 * projects), and the next read migrates it into layout 2 — see
 * `migrateLegacy` in `list/book.ts`.
 */
export function checklistsFile(projectPath: string | null | undefined): string | null {
  return dataFile(projectPath).path
}

/* ------------------------------------------------------------------ *
 * The migration, which runs on read
 * ------------------------------------------------------------------ */

/**
 * The shape `data/papers.json` had, read defensively.
 *
 * A separate schema from anything above, deliberately loose, and it lives here
 * rather than in the file it describes because that file is gone. What it has to
 * do is open a document written by a program that no longer exists, on a machine
 * where somebody typed real sentences into it. Every field is optional or
 * defaulted for the same reason the rest of this store's are: a strict parse
 * would turn one unexpected key into "there was nothing to migrate", which is
 * the exact failure mode this whole module argues against.
 */
const oldPapersSchema = z.object({
  papers: z
    .record(
      z.string(),
      z.object({
        items: z
          .array(
            z.object({
              id: z.string(),
              text: z.string(),
              at: z.string().default(() => new Date().toISOString()),
              by: z.string().default('somebody who did not say'),
              done: z
                .object({
                  at: z.string(),
                  by: z.string(),
                  viaMcp: z.boolean().default(false),
                  note: z.string().optional(),
                })
                .nullable()
                .default(null),
            }),
          )
          .default([]),
      }),
    )
    .default({}),
})

export function papersFile(projectPath: string | null | undefined): string | null {
  return oldPapersFile(projectPath)
}

/**
 * Bring the hand-written paper lists across, once, without losing anything.
 *
 * ## Why a migration at all, when the derived lists were simply deleted
 *
 * Because nobody typed the derived lists. They were `case` arms and shipped
 * wording, and the ticks against them were ticks on items this program invented;
 * deleting the items and the ticks together loses a record of a program's own
 * opinion, which is not a loss. The paper lists are the opposite: every line on
 * one is a sentence a person wrote about their own document, and under the new
 * model they are not a special kind of thing at all — a hand-written list of
 * what a paper owes IS an ordinary checklist held against a paper target. So
 * there is nothing to convert except the key it is filed under.
 *
 * ## Why it runs on read rather than as a script
 *
 * A migration script has to be RUN, and the person who has to run it is the one
 * who does not know it exists — they copied this directory to another machine,
 * as `store.ts` promises they can, and started it. A migration on read has no
 * such step: the first thing that opens the store does it, whatever that thing
 * is, and the page, the MCP door and a test all get the same answer.
 *
 * ## Why it is idempotent, and how
 *
 * Each migrated checklist carries `origin: "papers.json:<epic>"`. An epic whose
 * origin is already present is skipped, so running this on every single read —
 * which is what happens — converts each paper exactly once. It is deliberately
 * NOT a flag on the store saying "migration done": such a flag makes the file
 * and the marker two sources for one fact, and a person who restores an old
 * `papers.json` from a backup would find it silently ignored.
 *
 * `papers.json` is left on disk untouched. Deleting somebody's file as a side
 * effect of reading is not a thing a program should do, and keeping it means a
 * migration that went wrong can be looked at rather than reconstructed.
 */
function migrate(book: Book, projectPath: string | null | undefined): boolean {
  const path = papersFile(projectPath)
  if (path === null || !existsSync(path)) return false
  let old: z.infer<typeof oldPapersSchema>
  try {
    old = oldPapersSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
  } catch {
    /* Unreadable, and this is the one place in this file that shrugs at that.
       `papers.json` is no longer a store — nothing writes it and nothing else
       reads it — so a broken one is a broken backup, not lost live material, and
       refusing to open the checklists at all because of it would make an old
       file able to disable the app. */
    return false
  }

  const already = new Set(
    Object.values(book.lists)
      .map((list) => list.origin)
      .filter((origin): origin is string => typeof origin === 'string'),
  )

  let changed = false
  for (const [epic, paper] of Object.entries(old.papers)) {
    if (!paper.items.length) continue
    const origin = `papers.json:${epic}`
    if (already.has(origin)) continue

    /* The id is derived from the epic rather than random, so that migrating the
       same file on two machines produces the same id — which is what makes a
       `data/` directory copied between them, as this app's whole claim says it
       can be, still name one list rather than two. */
    const id = `paper-${epic}`.slice(0, 64)
    const at = paper.items[0]?.at ?? new Date().toISOString()
    book.lists[id] = {
      id,
      name: `${epic} — what the paper owes`,
      at,
      by: paper.items[0]?.by ?? 'somebody who did not say',
      origin,
      items: paper.items.map((item) => ({ id: item.id, text: item.text, at: item.at, by: item.by })),
      holds: 1,
      next: 1,
    }
    book.touch()

    /* The target is the whole paper for that epic, not a section of it. That is
       the honest reading of what the old store held: it was keyed by epic and
       nothing in it ever named a place inside the document, so inventing a
       section here would be this migration claiming to know something the file
       never said. */
    const key = targetKey({ kind: 'paper', epic, section: null })
    /* And the list IS held against that paper, ticks or no ticks: being about
       one paper was the whole meaning of the old store's key. */
    const ticked: Record<string, Tick> = {}
    for (const item of paper.items) {
      if (!item.done) continue
      ticked[item.id] = {
        state: 'passed',
        at: item.done.at,
        by: item.done.by,
        viaMcp: item.done.viaMcp,
        ...(item.done.note ? { note: item.done.note } : {}),
      }
    }
    book.set(id, key, { since: at, n: 0, ...(Object.keys(ticked).length ? { ticks: ticked } : {}) })
    changed = true
  }
  return changed
}

/* ------------------------------------------------------------------ *
 * Reading and writing the file
 * ------------------------------------------------------------------ */

/**
 * What opening this project's store can produce.
 *
 * Three states rather than two, and the middle one is what the move into the
 * project added. They are kept apart all the way to the screen, because they
 * send a reader to three different places:
 *
 * - `here` — a project was named and the file was read, or was simply not there
 *   yet, which is an empty store and not a fault.
 * - `nowhere` — no project is open. There is nothing to show and nothing to
 *   write, and neither of those is an error.
 * - `trouble` — a project was named and something is wrong with it: the path
 *   escapes the project, the folder is not on this machine, or the file will not
 *   parse. The sentence says which.
 *
 * `nowhere` deliberately does NOT come back as an empty store with no trouble,
 * even though that would draw a blank container and look perfectly fine. An empty
 * store is a thing a later write may flatten a real file with; "there is nowhere
 * to write" has to be refused rather than written, and this one field is what
 * keeps those two apart at every call site below.
 */
type Opened = { book: Book; where: 'here' | 'nowhere'; trouble: string | null }

/**
 * Open this project's checklists: `lists.json`, with every list's targets left
 * on disk until something asks for them (`list/book.ts`).
 *
 * A layout-1 `checklists.json` is migrated here, the first time anything
 * opens the folder, and proved before its backup goes (`migrateLegacy`).
 * Exported as `openBook` for `list/storage.ts`, which is the other reader.
 */
export function read(projectPath: string | null | undefined): Opened {
  const { dir, root, trouble: refused } = dataDir(projectPath)
  if (refused) return { book: new Book(null, null), where: 'here', trouble: refused }
  if (dir === null || root === null) return { book: new Book(null, null), where: 'nowhere', trouble: null }

  let book: Book
  try {
    if (!existsSync(join(dir, NAMES.lists))) migrateLegacy(dir, root)
    book = Book.open(dir, root)
  } catch (e) {
    if (!(e instanceof Unreadable)) throw e
    return { book: new Book(null, null), where: 'here', trouble: e.message }
  }
  /* The migration is inside the read and after the trouble check, which is the
     only safe order: bringing somebody's paper lists across into a store this
     app has just failed to parse would write them over the file it could not
     read. */
  const papers = migrate(book, projectPath)
  const chose = settleChoices(book)
  if (papers || chose) save(book, projectPath)
  return { book, where: 'here', trouble: null }
}

export { read as openBook }

/**
 * A `lists.json` from before there was ONE checklist per type: each type takes the standard that
 * applied to it, and where several did, the one most recently used (its latest tick, else when its
 * rule was made); the rest are unassigned standards (`migrateChoices` in `list/choices.ts`). True
 * when that wrote a choice, so the read saves it once. A file with no standard says `{}` in memory
 * and is written with the next change.
 */
function settleChoices(book: Book): boolean {
  if (book.choices !== undefined) return false
  const lists = Object.values(book.lists)
  if (!lists.some((list) => !list.only && list.applies?.length)) {
    book.choices = {}
    return false
  }
  const usedAt = (id: string): string => {
    const list = book.lists[id]
    let latest = [list?.at ?? '', ...(list?.applies ?? []).map((rule) => rule.since)].sort().at(-1) ?? ''
    try {
      for (const [, entry] of book.all(id)) {
        for (const tick of Object.values(entry.ticks ?? {})) if (tick.at > latest) latest = tick.at
      }
    } catch (e) {
      if (!(e instanceof Unreadable)) throw e
    }
    return latest
  }
  book.choices = migrateChoices(lists, usedAt)
  book.touch()
  return true
}

/**
 * A standard the person made, adopted or gave a type to becomes that type's choice when the type has
 * none (`list/choices.ts`): making "the checklist for merge requests" is saying which one they use.
 * A type that already has a choice keeps it, and this list is an unassigned standard for it.
 */
export function claimFree(book: Book, list: List): ItemType[] {
  const choices: Choices = { ...(book.choices ?? {}) }
  const claimed: ItemType[] = []
  for (const type of madeFor(list)) {
    if (chosenFor(choices, type, book.lists)) continue
    choices[type] = list.id
    claimed.push(type)
  }
  if (claimed.length) {
    book.choices = choices
    book.touch()
  }
  return claimed
}

/** Take a list out of every type it was chosen for: it is gone, or it no longer says it is for that type. */
export function unchoose(book: Book, id: string, keep: readonly ItemType[] = []): ItemType[] {
  const choices: Choices = { ...(book.choices ?? {}) }
  const dropped = typesChoosing(choices, id).filter((type) => !keep.includes(type))
  for (const type of dropped) delete choices[type]
  if (dropped.length) {
    book.choices = choices
    book.touch()
  }
  return dropped
}

/** " — it is the checklist for merge requests now", or '' when it claimed nothing. */
export function claimedSaid(types: readonly ItemType[]): string {
  return types.length ? `; it is the checklist for ${typesName(types)} now` : ''
}

/**
 * Write what changed into this project's folder, making the folder if it is
 * not there — and answering with a sentence rather than throwing when there
 * is nowhere to make it.
 *
 * `makeDir` is called HERE and nowhere on the read path, which is what stops
 * this app leaving a `.kehikot/` in every repository somebody happens to open a
 * checklist container against. The folder appears on the first save, which is the
 * first moment this project actually has a checklist to hold.
 *
 * A refusal comes back as a string because every caller already has somewhere to
 * put one: `change()` answers `{ ok: false, error }`, and that sentence reaches
 * both the page and an agent. An exception here would surface at the door as a
 * 500 with nothing anybody could act on.
 */
export function save(book: Book, projectPath: string | null | undefined): string | null {
  const made = makeDir(projectPath)
  if (made.trouble) return made.trouble
  if (made.dir === null) return NOWHERE
  const { dir, trouble } = dataDir(projectPath)
  if (trouble) return trouble
  if (dir === null) return NOWHERE
  try {
    book.save()
  } catch (e) {
    return e instanceof Error ? e.message.split('\n')[0]! : String(e)
  }
  return null
}

export { save as saveBook }
