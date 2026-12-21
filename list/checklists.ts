import { type List } from './shapes.ts'
import { type Op, type Result, type Command, type Mutation } from './operation.ts'
import { Unreadable } from './book.ts'
import { read, save } from './open.ts'
import { NOWHERE, MAX_BY, MAX_NAME } from './limits.ts'
import { type Target } from './targets.ts'
import { summaries, heldOf } from './read.ts'
import { rulesFrom, replaceRules, renameList, assignModule, forgetList, changeHolding, stored } from './rule-edit.ts'
import { standardIsThePersons, rulesOf, USABLE_TYPES, typesName } from './standing.ts'
import { adoptStarter, createList, addFor } from './create.ts'
import { importList } from './import-list.ts'
import { addLine, rewordLine, citeFact, moveLine, dropLine, tickLine } from './lines.ts'
import { choosingIsThePersons, type Choices, choosable, madeFor } from './choices.ts'
import { starterNamed, STARTERS, starterOrigin } from './starters.ts'

export { openBook, saveBook, checklistsFile, papersFile } from './open.ts'
export { MAX_NAME, MAX_TEXT, MAX_BY, MAX_NOTE, MAX_ID, MAX_ITEMS, MAX_LISTS, SAMPLE } from './limits.ts'
export { type Summary, type Counts, type Held, type Store_, checklists, held, targetsOf, holds, snapshot } from './read.ts'
export { type ItemInFront, inFront } from './in-front.ts'
export { type RuleInput, type Op, type Result } from './operation.ts'

/**
 * Every checklist this app holds, and every tick anybody has made on one.
 *
 * ## One kind of list, and what that replaced
 *
 * This module used to hold three kinds. Two of them were DERIVED and hardcoded:
 * a list a merge request owed and a list an issue owed, whose items were `case`
 * arms in a `derive()` function and whose wording shipped in the program. The
 * third was hand-written, one per paper, keyed by epic. There was a settings
 * store on top of the first two for rewording them, exempting them per tracker,
 * and adding items — an editing layer over a list nobody could actually delete,
 * because the shipped list was the fallback the whole thing rested on.
 *
 * All of that is gone, and the sentence that removed it is the user's:
 *
 * > "when user looks at the checklist for the first time in a kehikko they are
 * > supposed to pick an existing checklist or create their own checklist. That
 * > way we don't need to hardcode specific lists or list types, right?"
 *
 * Right. A hardcoded list is this program having an opinion about somebody
 * else's work, and every mechanism that made it bearable — the rewording, the
 * exemptions, the shipped-beside-the-edit view, the seven verdicts for items
 * read off a tracker this app never speaks to — existed only to soften that
 * opinion. Take the opinion away and none of the machinery has a subject.
 *
 * So: **a checklist is a named thing a person created.** Nothing ships one, this
 * file has no defaults in it, and an empty store is an app with no checklists,
 * which is the correct state on a first run rather than a fault.
 *
 * ## Ticks are per (checklist, target, item), and that is the useful half kept
 *
 * The derived lists were scoped to a reference, and being scoped to something
 * was the good idea in them. It is kept and generalised: a checklist is APPLIED
 * to a target, and the ticks belong to the triple. The same list held against
 * `gh#105` and `gh#106` keeps two independent sets, because those are two pieces
 * of work. See `list/targets.ts` for what a target is and, in particular, for
 * the honest account of what a paper target does when the paper changes
 * underneath it.
 *
 * ## Why this file refuses to write when it cannot read
 *
 * Carried whole from the paper store this replaces, because the argument is
 * about authored material and every list here is now authored.
 *
 * The old `checklist.json` reader answered an unparseable byte with the SHIPPED
 * list, which was defensible: it still showed a real checklist, and the edits it
 * lost were re-makeable. There is no shipped list any more and there is nothing
 * to fall back to. So "the file is empty" and "the file is broken" would be
 * indistinguishable — a single corrupt byte would silently present somebody's
 * checklists as never having existed, on a page that looked perfectly fine, and
 * the first write after that would flatten them for good.
 *
 * Therefore the trouble travels with the read, every caller has to look at it,
 * and a non-null `trouble` blocks every write below. The file is prose nobody
 * can retype from memory; it is worth a screen that says so.
 *
 * ## Migration is additive, always
 *
 * The rule this workspace applies to a database — never drop, never rename, add
 * a field with a default so an older file opens without complaint — is spelled
 * here in zod: every field a later version adds arrives with `.default()` or
 * `.optional()`, so a file written today parses under next year's schema and
 * gains the new field's default rather than failing to parse. A failed parse is
 * not a missing field; it is the whole file read as trouble.
 */

/* ------------------------------------------------------------------ *
 * The shapes, which live in `list/shapes.ts`, and the folder, which is
 * `list/book.ts`
 * ------------------------------------------------------------------ */

export type { Item, Tick, TickState } from './shapes.ts'

export { stateOf, TICK_STATES } from './shapes.ts'

/**
 * One checklist, as everything past `read()` hands it around: what it says,
 * and how many targets it is held against (`holds`). WHICH targets is not on
 * it any more — a list may be held against any number of them, and they are
 * read where they are needed (`targetsOf`, the buckets a context opens), never
 * carried with every row.
 */
export type Checklist = List

/**
 * Change something, and say what happened in a sentence somebody can read back.
 *
 * One function for every operation, so the page and the MCP door cannot end up
 * applying two different rules to the same list — and so every refusal below is
 * written once and read by both. Each names what was wrong and what to do
 * instead; a bare "no" is the kind of refusal an agent routes around.
 */
export function change(input: Op, projectPath: string | null | undefined): Result {
  try {
    return apply(input, projectPath)
  } catch (e) {
    /* A bucket file that will not parse, found half-way through a change:
       nothing has been written, because `save` is the last thing a change
       does. */
    if (e instanceof Unreadable) return { ok: false, error: `nothing was changed. ${e.message}` }
    throw e
  }
}

function apply(input: Op, projectPath: string | null | undefined): Result {
  const opened = read(projectPath)
  const book = opened.book
  if (opened.trouble) return { ok: false, error: `nothing was changed. ${opened.trouble}` }
  /* Refused BEFORE anything is decided, and refused rather than being allowed to
     succeed against an empty store nobody will ever see again. This is the
     failure the whole move has to not have: a checklist written into a store
     with no file behind it is a list somebody typed, watched appear, and cannot
     find tomorrow. */
  if (opened.where === 'nowhere') return { ok: false, error: `nothing was changed. ${NOWHERE}` }

  const by = input.by.trim().slice(0, MAX_BY) || 'somebody who did not say'
  const at = new Date().toISOString()

  /**
   * Write, and answer with what is now true — or hand back the refusal the
   * write produced.
   *
   * The saved-then-read shape matters here. `save` can fail for reasons that
   * only appear at the moment of writing — a `.kehikot` that became a symlink
   * between the read and the write, a folder that went away — and a function
   * that reported success on a write it had not checked would tell the page a
   * tick had landed when nothing had been written at all.
   */
  const answer = (id: string, said: string, target: Target | null): Result => {
    const refused = save(book, projectPath)
    if (refused) return { ok: false, error: `nothing was changed. ${refused}` }
    const list = book.lists[id]
    return { ok: true, said, id, lists: summaries(book), held: list ? heldOf(book, list, target) : null }
  }

  /* Making a standing checklist through the MCP door is the person's call. */
  const personAsked = input.viaMcp !== true || Boolean(input.asked?.trim())
  if (input.op === 'create' && input.rule && !personAsked) {
    const rules = rulesFrom([input.rule])
    return { ok: false, error: standardIsThePersons(input.name.trim().slice(0, MAX_NAME) || 'This list', 'rules' in rules ? rules.rules : []) }
  }

  const mutation = { book, by, at, answer }
  if (input.op === 'adopt') return adoptStarter(input, mutation)
  if (input.op === 'choose') return chooseList(input, mutation, projectPath)
  if (input.op === 'create') return createList(input, mutation)
  if (input.op === 'import') return importList(input, mutation)
  if (input.op === 'add-for') return addFor(input, mutation)

  return editExisting(input, mutation, personAsked)
}

type Existing = Exclude<Op, { op: 'adopt' | 'choose' | 'create' | 'import' | 'add-for' }>

function editExisting(input: Existing, mutation: Mutation, personAsked: boolean): Result {
  const { book } = mutation
  const list = book.lists[input.id]
  if (!list) {
    return {
      ok: false,
      error:
        `there is no checklist "${input.id}" here. Checklists are addressed by the id the checklists tool prints `
        + 'beside each name, not by the name itself — a name can be changed and an id cannot. Read the list of them '
        + 'again: somebody may have removed this one since you last looked.',
    }
  }

  if (list.only && (input.op === 'rename' || input.op === 'for' || input.op === 'hold' || input.op === 'release' || input.op === 'applies')) {
    return {
      ok: false,
      error:
        `"${list.name}" holds the lines added for one item alone, so it is not named, held or given types and roles: `
        + 'add, reword, drop or tick its lines. To make a list that applies to every item of a type, create one. '
        + 'Nothing was changed.',
    }
  }

  /*
   * A standing checklist is the person's. Through the MCP door an agent may
   * answer its lines (a tick) and nothing else, unless the person asked for
   * the change — and saying what a list applies to by kind (`applies`, or a
   * hold of a rule) makes a list standing, so that is theirs too, on any list.
   */
  const kinds = rulesOf(list)
  const ruleTargets = (input.op === 'hold' || input.op === 'release') && input.target.kind === 'rule' ? [input.target] : null
  const makesStanding = input.op === 'applies' || ruleTargets !== null
  if (!personAsked && input.op !== 'tick' && (kinds.length || makesStanding)) {
    const said = ruleTargets ? rulesFrom(ruleTargets) : null
    return { ok: false, error: standardIsThePersons(list.name, kinds.length ? kinds : said && 'rules' in said ? said.rules : []) }
  }

  if (input.op === 'applies') return replaceRules(input, mutation, list)
  if (input.op === 'rename') return renameList(input, mutation, list)
  if (input.op === 'for') return assignModule(input, mutation, list)
  if (input.op === 'forget') return forgetList(input, mutation, list)
  if (input.op === 'hold' || input.op === 'release') return changeHolding(input, mutation, list)
  if (input.op === 'add') return addLine(input, mutation, list)

  const where = list.items.findIndex((i) => i.id === input.item)
  if (where === -1) {
    return {
      ok: false,
      error:
        `there is no item "${input.item}" on "${list.name}". Items are addressed by the id the checklist tool prints `
        + 'beside each one, not by their words or their position — both of those move. Read the list again: somebody '
        + 'may have taken it off since you last looked.',
    }
  }

  if (input.op === 'reword') return rewordLine(input, mutation, list, where)
  if (input.op === 'cite') return citeFact(input, mutation, list, where)
  if (input.op === 'move') return moveLine(input, mutation, list, where)
  if (input.op === 'drop') return dropLine(input, mutation, list, where)
  return tickLine(input, mutation, list, where)
}

function chooseList(input: Command<'choose'>, { book, by, at, answer }: Mutation, projectPath: string | null | undefined): Result {
  if (input.viaMcp === true) return { ok: false, error: choosingIsThePersons(input.type) }
  if (!USABLE_TYPES.includes(input.type)) {
    return { ok: false, error: `"${String(input.type).slice(0, 40)}" is not a type a checklist is chosen for. The types are ${USABLE_TYPES.join(', ')}. Nothing was changed.` }
  }
  const choices: Choices = { ...(book.choices ?? {}) }
  let id = input.id
  let made = ''
  if (input.starter) {
    const starter = starterNamed(input.starter)
    if (!starter) return { ok: false, error: `there is no starter "${input.starter.slice(0, 40)}". The starters are ${STARTERS.map((one) => one.id).join(', ')}.` }
    const had = Object.values(book.lists).find((list) => !list.only && list.origin === starterOrigin(starter.id))
    if (had) id = had.id
    else {
      const adopted = apply({ op: 'adopt', starter: starter.id, by }, projectPath)
      if (!adopted.ok) return adopted
      /* The adoption was written, and may have claimed the type already: read again, and choose on that. */
      return apply({ op: 'choose', type: input.type, id: adopted.id, by }, projectPath)
    }
  }
  if (id === null) {
    if (!choices[input.type]) return answer('', `no checklist was chosen for ${typesName([input.type])}, and none is`, null)
    delete choices[input.type]
    book.choices = choices
    book.touch()
    return answer('', `no checklist is chosen for ${typesName([input.type])} now: none is in front of them until one is${made}`, null)
  }
  const list = book.lists[id]
  if (!list || !choosable(list)) {
    return { ok: false, error: `there is no checklist "${String(id).slice(0, 64)}" to choose: pick one of the project's checklists, or a starter. Nothing was changed.` }
  }
  /* Chosen for a type it was not made for: it is made for it too, so it reads as the standard it now is. */
  if (!madeFor(list).includes(input.type)) {
    list.applies = [...(list.applies ?? []), stored({ types: [input.type], roles: ['any'], epic: null }, at)]
  }
  choices[input.type] = list.id
  book.choices = choices
  book.touch()
  return answer(list.id, `"${list.name}" is the checklist for ${typesName([input.type])} now: every one of them is read against it`, null)
}
