import { checklists, inFront, type ItemInFront, targetsOf, held, holds } from '../list/checklists.ts'
import { STARTERS } from '../list/starters.ts'
import { elsewhere } from './tools.ts'
import {
  standingOf,
  STANDING_WORD,
  type Angle,
  type Role,
  angleOf,
  rolesFromMine,
  type ItemType,
  type RefsRead,
  typeName,
  typesName,
  undecidedLine,
 } from '../list/standing.ts'
import { type Target, targetName, targetKey } from '../list/targets.ts'
import { type TickState, TICK_STATES, stateOf } from '../list/shapes.ts'
import { type Fact, FACT_NAMES } from '../list/evidence.ts'
import { type Choices, choicesOf } from '../list/choices.ts'
import { runsFor, type RunItem } from '../list/runs.ts'
import { FROM_A_RUN, runItemText, runStateWords, UNKNOWN_GUIDANCE } from '../list/run-words.ts'
import { type ChecklistListsJson, type ChecklistJson } from 'kehikot-module-protocol'
import { aimed } from './targets.ts'
import { NAMED_TARGETS } from './request.ts'

/* ------------------------------------------------------------------ *
 * The answers, in words
 * ------------------------------------------------------------------ */

/** Every checklist in one project, for an agent that was not told which one: the standing ones first. */
export function listsText(where: string): string {
  const { lists, trouble } = checklists(where)
  if (trouble) return trouble
  const starters = `Starters the person can adopt with one press on the Checklist page: ${STARTERS.map((one) => `"${one.name}"`).join(', ')}.`
  if (!lists.length) {
    return (
      `There are no checklists in ${where} yet. Nothing is wrong: this app ships no lists, and a project `
      + 'that has never had one has no .kehikot/checklist/lists.json in it. A checklist here is the person\'s '
      + `standing expectations for a kind of item, which is theirs to make. ${starters} ${elsewhere()}`
    )
  }
  const own = lists.filter((list) => list.only)
  const standards = lists.filter((list) => !list.only && standingOf(list) === 'standard')
  const oneOff = lists.filter((list) => !list.only && standingOf(list) === 'one-off')
  const line = (list: (typeof lists)[number]) =>
    `  ${list.id} — "${list.name}" (${list.items} item${list.items === 1 ? '' : 's'}, started by ${list.by}; `
    + (list.for ? `for ${list.for}’s work; ` : '')
    + heldPhrase(list)
  return [
    `Checklists in ${where}:`,
    '',
    `${STANDING_WORD.standard} — the person's expectations for every item of a kind; agents answer them, the person changes them:`,
    ...(standards.length ? standards.map(line) : ['  (none yet)', `  ${starters}`]),
    ...(oneOff.length
      ? ['', `${STANDING_WORD['one-off']} — held against particular items by hand, or applying to nothing yet:`, ...oneOff.map(line)]
      : []),
    ...(own.length
      ? [
          '',
          'One-off lines added for one item alone (add_item_for), each on a list of that item\'s own:',
          ...own.map((list) => `  ${list.id} — "${list.name}" (${list.items} item${list.items === 1 ? '' : 's'})`),
        ]
      : []),
    '',
    'Answers live per (checklist, item): ask again with a ref or an epic, and no checklist, to see what applies to it '
    + `and what is answered there. ${elsewhere()}`,
  ].join('\n')
}

/**
 * What one list is held against, for the listing: its standing holds by name
 * (`every issue`), then its targets by name or, past a few, by count.
 */
function heldPhrase(list: { held: Target[]; targets: number; applies?: Target[] }): string {
  const standing = (list.applies ?? []).map(targetName)
  const named = list.held.length
    ? list.held.map(targetName)
    : list.targets
      ? [`${list.targets} target${list.targets === 1 ? '' : 's'} — ask with its id to see them`]
      : []
  if (!standing.length && !named.length) {
    return 'applies to nothing yet, so shown nowhere — hold_checklist with types and roles puts it in front of somebody)'
  }
  return `${standing.length ? `applies to ${standing.join('; ')}` : ''}${standing.length && named.length ? '; ' : ''}${named.length ? `only for ${named.join(', ')}` : ''})`
}

/** What each state looks like in the listing: x passed, ! failed, - not applicable, ~ being worked on, / blocked, a space unchecked. */
const MARKS: Record<TickState | 'unchecked', string> = { passed: 'x', failed: '!', na: '-', working: '~', blocked: '/', unchecked: ' ' }

/** `passed N · failed N · n/a N · unchecked N`, the same words every time so a caller can read it. */
function countsLine(counts: { passed: number; failed: number; na: number; working?: number; blocked?: number; unchecked: number }): string {
  return (
    `passed ${counts.passed} · failed ${counts.failed} · n/a ${counts.na}`
    + `${counts.working ? ` · working ${counts.working}` : ''}${counts.blocked ? ` · blocked ${counts.blocked}` : ''}`
    + ` · unchecked ${counts.unchecked}`
  )
}

/** A state word from a caller, or null when it is none of them. Absent means passed. */
export function stateFrom(value: unknown): TickState | null | undefined {
  if (value === undefined) return undefined
  return (TICK_STATES as readonly unknown[]).includes(value) ? (value as TickState) : null
}

export const STATE_REFUSAL =
  'state is one of passed, failed, na (not applicable), working (you are on it now) or blocked (it cannot be '
  + 'answered yet — say why in note). Nothing was changed.'

/** One line of a list as an agent reads it: position, state, id, words, evidence, who. */
function rowLine(row: { item: { id: string; text: string; fact?: Fact }; done: { by: string; viaMcp?: boolean; note?: string; evidence?: { said: string }; state?: TickState } | null }, at: number): string {
  const done = row.done
  const who = done
    ? `  (${done.by}${done.viaMcp ? ', over MCP' : ''}${done.note ? `: ${done.note}` : ''}`
      + `${done.evidence ? `; ticked on "${done.evidence.said}"` : ''})`
    : ''
  /* The fact an item is checked against, so an agent knows which part of the
     issue or change to read before ticking it. This door reads no tracker,
     so what the fact SAYS is the agent's to find out. */
  const fact = row.item.fact ? `  [evidence: the tracker's ${FACT_NAMES[row.item.fact]}]` : ''
  return `${at + 1}. [${MARKS[stateOf(done)]}] ${row.item.id} — ${row.item.text}${fact}${who}`
}

/**
 * The angle a reading tool was handed: `role`, else the person's own roles
 * from `my_roles`, else any role — this door reads no tracker, so it cannot
 * find a person's roles itself. Null with the refusal when `role` is not one.
 */
/** The page's kehikko choices off the query, read leniently (`choicesOf`); absent or malformed is none. */
export function keptChoices(raw: string | null): Choices | undefined {
  if (!raw || raw.length > 2048) return undefined
  try {
    return choicesOf(JSON.parse(raw))
  } catch {
    return undefined
  }
}

function angleFrom(args: Record<string, unknown>): { angle: Angle; mine: Role[] | null } | { refusal: string } {
  if (args.role !== undefined && args.role !== null && args.role !== '') {
    if (typeof args.role !== 'string' || !(['assignee', 'reviewer', 'author', 'any'] as string[]).includes(args.role)) {
      return { refusal: 'role is one of assignee, reviewer, author or any. Leave it out to read from the person\'s own roles (my_roles).' }
    }
    return { angle: angleOf(args.role), mine: null }
  }
  const said = Array.isArray(args.my_roles) ? args.my_roles.filter((one): one is string => typeof one === 'string').slice(0, 8) : null
  return { angle: 'auto', mine: said ? rolesFromMine(said) : null }
}

/**
 * What applies to one item — a ref, or the paper an epic is aimed at — read
 * from an angle: every list whose types × roles cover it, every list held
 * against it by hand, and its own lines, each with what is ticked there. The
 * same question the reading page asks (`inFront`), answered in words.
 */
export function appliesText(where: string, target: Target, args: Record<string, unknown>): string {
  const angled = angleFrom(args)
  if ('refusal' in angled) throw new Error(angled.refusal)
  if (target.kind !== 'ref' && target.kind !== 'paper') {
    throw new Error('what applies is asked about one item: a ref (e.g. "gh#105", "!44") or an epic, for its paper.')
  }
  const ref = target.kind === 'ref' ? target.ref : null
  const epic = target.kind === 'paper' ? target.epic : null
  const said = typeof args.type === 'string' && (['issue', 'mr', 'pr'] as string[]).includes(args.type) ? (args.type as ItemType) : null
  const read: RefsRead = {
    types: ref && said ? { [ref]: said } : {},
    roles: ref && angled.mine ? { [ref]: angled.mine } : {},
    epics: {},
  }
  const { instances, items, undecided, trouble } = inFront(
    { ladders: [], selection: ref ? [ref] : [], whole: epic, read, angle: angled.angle, paper: epic },
    where,
  )
  if (trouble) return trouble
  const item = items[0] as ItemInFront
  const name = ref ?? `the paper ${epic}`
  const kind = item.type ? ` (${item.type === 'paper' ? 'a paper' : `a ${typeName(item.type)}`})` : ''
  const mine = instances.filter((one) => (ref ? one.target?.kind === 'ref' && one.target.ref === ref : one.target?.kind === 'paper'))
  /* The standing checklists for its kind first, then the one-off lists held for it by hand, then its own lines. */
  const rules = mine.filter((one) => !one.checklist.only && standingOf(one.checklist) === 'standard')
  const byHand = mine.filter((one) => !one.checklist.only && standingOf(one.checklist) === 'one-off')
  const own = mine.filter((one) => one.checklist.only)
  const block = (one: (typeof mine)[number]) => {
    const why = one.checklist.only
      ? 'one-off: lines just for this item'
      : one.through?.length
        ? `standard: the checklist every ${item.type ? typeName(item.type) : 'item of its type'} uses`
        : standingOf(one.checklist) === 'standard'
          ? `standard, also held for ${targetName(one.target as Target)} by hand`
          : `one-off: held for ${targetName(one.target as Target)} by hand`
    return [
      `  ${one.checklist.id} — "${one.checklist.name}" (${why}) — ${countsLine(one.counts)}`,
      ...(one.rows.length ? one.rows.map((row, at) => `    ${rowLine(row, at)}`) : ['    (no lines yet)']),
    ].join('\n')
  }
  const chosen = item.chosen ? ` — its type's checklist is "${item.chosen.name}" (${item.chosen.id})` : ''
  const head = `${name}${kind}${chosen}:`
  const parts = [head]
  if (rules.length || byHand.length || own.length) {
    parts.push(...rules.map(block), ...byHand.map(block), ...own.map(block))
  } else {
    parts.push(`  No checklist is in front of ${name}.`)
  }
  if (!rules.length) {
    parts.push(
      '',
      item.type
        ? `No checklist is chosen for ${typesName([item.type])} in this project, so ${name} has no standing checklist. `
          + `The person picks ONE for every ${typeName(item.type)} on the Checklist page (the header's "Checklist for `
          + `${typesName([item.type])}"). None was invented: do not make one up for this item, and do not choose one.`
        : `The type of ${name} is not known, so which standing checklist it uses is not known. Pass type to say what it is.`,
    )
  }
  if (ref) {
    const runs = runsFor(where, [ref]).runs[ref] ?? []
    if (runs.length) parts.push('', ...runsBlock(runs))
  }
  const unsure = undecidedLine(undecided)
  if (unsure) parts.push('', `${unsure} Pass type to say what it is.`)
  parts.push(
    '',
    'Answer a line with check_item, naming the checklist id above and this item — working while you are on it, then '
    + 'passed, failed or na with a note. add_item_for adds a one-off line just for this item. '
    + elsewhere(),
  )
  return parts.join('\n')
}

/**
 * The automatic items for one ref, as an agent reads them: what each run said, marked automatic,
 * in the marks a listing uses ([x] passed, [!] failed, [ ] anything else) with the state in words.
 * They cannot be ticked with check_item: the run ticks them.
 */
function runsBlock(runs: readonly RunItem[]): string[] {
  const mark = (one: RunItem) => (one.state === 'passed' ? 'x' : one.state === 'failed' ? '!' : ' ')
  return [
    `  Automatic, ${FROM_A_RUN} (ticked by the run, not by hand; check_item cannot tick them):`,
    ...runs.map(
      (one) =>
        `    [${mark(one)}] ${runItemText(one.label, one.kind)} — ${runStateWords(one).toLowerCase()}`
        + (one.outcomeUnknown ? `. ${UNKNOWN_GUIDANCE}` : '')
        + `${one.exit !== null ? `, exit ${one.exit}` : ''} (automatic, published in .kehikot/${one.from}/)`
        + `${one.hidden ? ' — hidden on the page by a person' : ''}`,
    ),
  ]
}

/**
 * The `format: 'json'` answer of `checklists` (protocol 2.85.0, the `checklist.holder` descriptor's
 * `formats`): the protocol's `checklistListsJson` with no checklist, its `checklistJson` with one — items
 * as answered for the ref when one is given. `held` names every target the list is held against by hand
 * (not the standing types it applies to: those are no ref). A state still being worked on or blocked is
 * no answer yet, so null; `byPerson` is a tick that did not come through this door.
 */
export function jsonAnswer(where: string, id: string, args: Record<string, unknown>): { said: string; error?: true } {
  const heldBy = (list: string): string[] => targetsOf(list, where).filter((row) => row.target.kind !== 'rule').map((row) => targetName(row.target))
  if (!id) {
    const { lists, trouble } = checklists(where)
    if (trouble) return { said: trouble, error: true }
    const out: ChecklistListsJson = { lists: lists.map((list) => ({ id: list.id, name: list.name, held: heldBy(list.id) })) }
    return { said: JSON.stringify(out) }
  }
  const gave = args.ref !== undefined || args.epic !== undefined || args.kehikko !== undefined || args.instance !== undefined
  const aim = gave ? aimed(args, where, id, false) : null
  if (gave && !aim) return { said: 'checklists was given something that is not a target. Nothing was read.', error: true }
  const { held: on, trouble } = held(id, aim?.target ?? null, where)
  if (trouble) return { said: trouble, error: true }
  if (!on) return { said: `There is no checklist "${id}" in ${where}. Call checklists with just the project to see what exists.`, error: true }
  const out: ChecklistJson = {
    id: on.checklist.id,
    name: on.checklist.name,
    held: heldBy(id),
    items: on.rows.map(({ item, done }) => {
      const state = stateOf(done)
      return {
        id: item.id,
        text: item.text,
        state: state === 'passed' || state === 'failed' || state === 'na' ? state : null,
        byPerson: done ? !done.viaMcp : false,
        ...(done ? { by: done.by } : {}),
        ...(done?.note ? { note: done.note } : {}),
      }
    }),
  }
  return { said: JSON.stringify(out) }
}

/** One checklist, with the ticks for a target where one was named. */
export function listText(id: string, target: Target | null, where: string): string {
  const { held: on, trouble } = held(id, target, where)
  if (trouble) return trouble
  if (!on) {
    return (
      `There is no checklist "${id}" in ${where}. Checklists are addressed by the id the checklists tool prints `
      + 'beside each name, and they belong to one project — a list made in another project is not here. Call '
      + 'checklists with just the project to see what exists.'
    )
  }
  const head = target?.kind === 'rule'
    ? `"${on.checklist.name}" (${on.checklist.id}) — ${on.total} item${on.total === 1 ? '' : 's'}, `
      + `${holds(id, target, where) ? 'applies' : 'does NOT apply'} to ${targetName(target)}. Ticks are per item, so nothing below is `
      + 'ticked or unticked: ask with a ref to see what is ticked for it.'
    : target
    ? `"${on.checklist.name}" (${on.checklist.id}) held against ${targetName(target)} — ${on.done}/${on.total} ticked\n${countsLine(on.counts)}`
    : `"${on.checklist.name}" (${on.checklist.id}) — ${on.total} item${on.total === 1 ? '' : 's'}, no target named, so nothing below is ticked or unticked`
  if (!on.rows.length) {
    return `${head}\nThis list has no items yet. add_checklist_item puts the first line on it.`
  }
  const lines = on.rows.map((row, at) => rowLine(row, at))
  /*
   * Where else this list is held, with what is ticked there. Every target the
   * list is ASSIGNED to, whether or not anything is ticked on it — an agent
   * reading `0/12` for one chapter should be able to see that the same list
   * is held against six others, and that the person will see it in each.
   */
  const all = targetsOf(id, where)
  const others = all.filter((row) => !target || targetKey(row.target) !== targetKey(target))
  /* The most recently held first when there are many: a list held against every issue
     a project ever had is named by count past `NAMED_TARGETS`, not printed whole. */
  /* Rules (types × roles) are always named, first: there are at most a few. */
  const standing = others.filter((row) => row.target.kind === 'rule')
  const each = others.filter((row) => row.target.kind !== 'rule')
  const named = [...standing, ...(each.length > NAMED_TARGETS ? each.slice(-NAMED_TARGETS).reverse() : each)]
  const more = others.length - named.length
  const byHand = named.filter((row) => row.target.kind !== 'rule')
  const tail = others.length
    ? (standing.length
      ? `\n\nApplies to: ${standing.map((row) => targetName(row.target)).join('; ')} (each item keeps its own ticks)`
      : '')
      + (byHand.length || more
        ? `\n\n${target ? 'Also held' : 'Held'} against: ${byHand.map((row) => `${targetName(row.target)} (${row.done} ticked)`).join(', ')}`
          + (more ? `, and ${more} more (${others.length - standing.length} in all; the ${byHand.length} named are the most recently held)` : '')
        : '')
    : target
      ? ''
      : '\n\nApplies to nothing yet, so nobody sees it anywhere: hold_checklist with types and roles puts it in front of somebody.'
  return `${head}\n${lines.join('\n')}${tail}`
}
