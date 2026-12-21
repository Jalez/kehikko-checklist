import { type TickState, type Tick, type List, type Item } from './shapes.ts'
import { type Command, type Mutation, type Result } from './operation.ts'
import { MAX_TEXT, MAX_ITEMS, newId, MAX_NOTE } from './limits.ts'
import { FACT_NAMES } from './evidence.ts'
import { Book } from './book.ts'
import { targetName, targetKey, heldAs, mintable } from './targets.ts'
import { mayCover, rulesOf, ruleName } from './standing.ts'
import { NOT_MINTED, hold } from './rule-edit.ts'

/** How a state reads in the sentence that says what a write did. */
const STATE_PHRASE: Record<TickState, string> = {
  passed: 'ticked',
  failed: 'marked failed',
  na: 'marked not applicable',
  working: 'marked as being worked on',
  blocked: 'marked blocked',
}

/** The refusal an agent gets for touching what a person ticked. */
function PERSONS_TICK(theirs: Tick, text: string, list: string, what: 'tick' | 'drop'): string {
  return (
    `"${text}" on "${list}" was set by ${theirs.by} on the page, and only a person can change or take back what a `
    + `person ticked${what === 'drop' ? ', which dropping the item would do' : ''}. Nothing was changed. Leave it as it `
    + 'is, and say what you found in your own words instead.'
  )
}

export function addLine(input: Command<'add'>, { book, by, at, answer }: Mutation, list: List): Result {
  const text = input.text.trim().slice(0, MAX_TEXT)
  if (!text) {
    return {
      ok: false,
      error:
        'an item needs to say something. Write what is owed in a line somebody else could act on — every list here '
        + 'is hand-written precisely because no program can work out what a piece of work owes.',
    }
  }
  if (list.items.length >= MAX_ITEMS) {
    return {
      ok: false,
      error: `"${list.name}" already has ${list.items.length} items, which is the most one list holds. Tick or drop something first.`,
    }
  }
  const item: Item = { id: newId(), text, at, by }
  list.items = [...list.items, item]
  book.touch()
  return answer(list.id, `added "${item.text}" to "${list.name}" as ${item.id}`, null)
}

export function rewordLine(input: Command<'reword'>, { book, answer }: Mutation, list: List, where: number): Result {
  const text = input.text.trim().slice(0, MAX_TEXT)
  if (!text) return { ok: false, error: 'an item needs to say something; to take one off the list, drop it.' }
  const next = [...list.items]
  next[where] = { ...list.items[where]!, text }
  list.items = next
  book.touch()
  /* The id and every tick on it are untouched, on purpose: sharpening the
     words of an item is not the same as replacing it, and a rewording that
     cleared the ticks would mean nobody could ever fix a typo on a list people
     had started working through. */
  return answer(list.id, `${input.item} on "${list.name}" now reads "${text}"`, null)
}

export function citeFact(input: Command<'cite'>, { book, answer }: Mutation, list: List, where: number): Result {
  const next = [...list.items]
  const { fact: _was, ...rest } = list.items[where]!
  next[where] = input.fact ? { ...rest, fact: input.fact } : rest
  list.items = next
  book.touch()
  /* The ticks are untouched, and so is the evidence they carry: a tick made
     on the pipeline is still a tick made on the pipeline after somebody
     decides the line is really about the review. The page compares a tick's
     evidence with the fact IT names, never with the item's new one. */
  return answer(
    list.id,
    input.fact
      ? `${input.item} on "${list.name}" is checked against the tracker's ${FACT_NAMES[input.fact]}`
      : `${input.item} on "${list.name}" names no tracker fact`,
    null,
  )
}

export function moveLine(input: Command<'move'>, { book, answer }: Mutation, list: List, where: number): Result {
  /* Clamped rather than refused. "Move it to the top" said as `to: 0` and
     "move it to the end" said as a number past the end are both perfectly
     clear intentions, and refusing the second would mean a caller had to know
     the length before it could ask for the obvious thing. What cannot be
     clamped is a number that is not one, and that is refused at the door. */
  const to = Math.max(0, Math.min(list.items.length - 1, Math.trunc(input.to)))
  if (to === where) {
    return answer(
      list.id,
      `${input.item} is already ${to === 0 ? 'first' : `at position ${to + 1}`} on "${list.name}"`,
      null,
    )
  }
  const next = [...list.items]
  const [moved] = next.splice(where, 1)
  next.splice(to, 0, moved!)
  list.items = next
  book.touch()
  return answer(list.id, `${input.item} on "${list.name}" moved to position ${to + 1} of ${next.length}`, null)
}

export function dropLine(input: Command<'drop'>, { book, answer }: Mutation, list: List, where: number): Result {
  const gone = list.items[where]!
  if (input.viaMcp === true) {
    /* Dropping an item takes its ticks with it, so it would be a way round
       the guard on `tick` below. */
    for (const [, entry] of book.all(list.id)) {
      const theirs = entry.ticks?.[input.item]
      if (theirs && theirs.viaMcp === false) return { ok: false, error: PERSONS_TICK(theirs, gone.text, list.name, 'drop') }
    }
  }
  list.items = list.items.filter((i) => i.id !== input.item)
  /* And its ticks, on every target. Same argument as forgetting a list: a tick
     keyed to an item that is not there is a row nothing can draw, and leaving
     them would mean a new item that happened to be given this id — which
     cannot happen today and could after a hand edit — inherited them. */
  book.touch()
  let ticked = 0
  for (const [key, entry] of book.all(list.id)) {
    if (!entry.ticks?.[input.item]) continue
    ticked += 1
    const { [input.item]: _gone, ...rest } = entry.ticks
    book.set(list.id, key, { ...entry, ticks: rest })
  }
  /* A list of one item's own lines goes with its last line: it was made by the first. */
  const emptied = Boolean(list.only) && list.items.length === 0
  if (emptied) book.forget(list.id)
  return answer(
    list.id,
    `"${gone.text}" is off "${list.name}"${ticked ? `, along with ${ticked === 1 ? 'the tick' : `${ticked} ticks`} on it` : ''}`
    + (emptied ? '; it was the last line just for that item' : ''),
    null,
  )
}

function tickRefusal(input: Command<'tick'>, book: Book, list: List, where: number, key: string): Result | null {
  /*
   * A tick against a target this list is not held against HOLDS it, and says so.
   *
   * The page cannot produce this — it only ever draws a tick control on a
   * target the list is already held against — so this is about the MCP door.
   * An agent that ticks item 3 for gh#105 has named the target in so many
   * words, and a refusal here would send it round a second call to say the
   * same thing again. What the owner asked not to happen is a list re-pointing
   * itself because somebody SCROLLED; an agent naming a reference is the
   * opposite of that, and the sentence it gets back says what it just did.
   * An untick holds nothing: taking a tick back is not a claim about the work.
   */
  /* A rule is never what a tick is filed under: each item keeps its own. */
  if (input.target.kind === 'rule') {
    return {
      ok: false,
      error:
        `"${list.name}" applying to ${targetName(input.target)} is ticked one item at a time: the ticks on one issue `
        + 'say nothing about another. Name the ref the tick is for, e.g. "gh#105". Nothing was changed.',
    }
  }
  /*
   * A tick on a module's container on a kehikko is a tick on one epic's run of
   * it, and has to say which: the ticks for one epic's run say nothing about
   * another's, and a tick filed under no epic would be in front of every epic
   * at once — the opposite of a list that follows the open one.
   */
  if (input.target.kind === 'kehikko' && !input.target.epic) {
    return {
      ok: false,
      error:
        `"${list.name}" is held against ${targetName(input.target)}, and a tick there is for one epic's run of it. `
        + 'Name the epic the tick is for — the one open on that kehikko.',
    }
  }
  /*
   * A tick the PERSON made — on the page, so `viaMcp` is false — is theirs: the
   * MCP door may not change its state, its note, or take it back. A disagreement
   * is something to say in words, not to overwrite. Checked before anything is
   * held or written, so a refusal leaves the file as it was.
   */
  const theirs = book.entry(list.id, key)?.ticks?.[input.item]
  if (input.viaMcp === true && theirs && theirs.viaMcp === false) {
    return { ok: false, error: PERSONS_TICK(theirs, list.items[where]!.text, list.name, 'tick') }
  }
  return null
}

export function tickLine(input: Command<'tick'>, { book, by, at, answer }: Mutation, list: List, where: number): Result {
  /* A tick, the one operation left that names a target AND a line. */
  const key = targetKey(input.target)
  const refusal = tickRefusal(input, book, list, where, key)
  if (refusal) return refusal
  /* What a tick holds is what a hold would: the container, for a run of one. */
  const holdsNow = heldAs(input.target)
  const holdKey = targetKey(holdsNow)
  /*
   * An item a rule may cover — a ref of one of its types, the paper for a
   * list for papers — is NOT held by its tick: the list is in front of it
   * already, or will be once the tracker says what it is, and a hold by hand
   * would keep it in front after the rule is gone. "May": this store has no
   * tracker reading and no angle, so a ref whose spelling does not say its
   * type is given the benefit of the doubt (`mayCover` in `list/standing.ts`).
   */
  const standing = !book.holds(list.id, holdKey) && mayCover(rulesOf(list), input.target)
  const newlyHeld = input.done && !standing && !book.holds(list.id, holdKey)
  if (newlyHeld && !mintable(holdsNow)) return { ok: false, error: NOT_MINTED(list.name, holdsNow) }
  if (newlyHeld) hold(book, list, holdKey, at)
  const was = book.entry(list.id, key)
  const forTarget: Record<string, Tick> = { ...(was?.ticks ?? {}) }
  if (input.done) {
    forTarget[input.item] = {
      state: input.state ?? 'passed',
      at,
      by,
      viaMcp: input.viaMcp === true,
      ...(input.note?.trim() ? { note: input.note.trim().slice(0, MAX_NOTE) } : {}),
      /* Kept only on a ref, which is the only target a tracker has anything
         to say about, and only when it is about the fact the item names now —
         evidence for a different fact than the line is checked against would
         be a record of something nobody was looking at. */
      ...(input.evidence && input.target.kind === 'ref' && input.evidence.fact === list.items[where]!.fact
        ? { evidence: input.evidence }
        : {}),
    }
  } else {
    delete forTarget[input.item]
  }
  /* An empty map is not kept. A target somebody ticked and unticked, and that
     is not held, is a target nothing is recorded against, and the entry goes
     (`Book.set` drops an entry that says nothing). */
  const { ticks: _old, ...rest } = was ?? {}
  /* A ref ticked through a standing hold is in use again, not released (`throughStanding`). */
  if (standing) delete rest.released
  book.set(list.id, key, { ...rest, ...(Object.keys(forTarget).length ? { ticks: forTarget } : {}) })

  const item = list.items[where]!
  return answer(
    list.id,
    input.done
      ? `${item.id} on "${list.name}" is ${STATE_PHRASE[input.state ?? 'passed']} for ${key}, by ${by}`
        + (newlyHeld ? `, and "${list.name}" is now held against ${targetName(holdsNow)}` : '')
        + (standing
          ? `; "${list.name}" applies to ${rulesOf(list).map(ruleName).join(' and ')}, `
            + `so ${targetName(input.target)} was not held on its own: the list is in front of it while it is one of those, from that angle`
          : '')
      : `${item.id} on "${list.name}" is no longer ticked for ${key}`,
    input.target,
  )
}
