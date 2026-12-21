import { str, MAX_FROM } from './request.ts'
import { MAX_NOTE, MAX_NAME, change, MAX_TEXT, MAX_ID, type Op } from '../list/checklists.ts'
import { MAX_KINDS, aimed, modulesHere } from './targets.ts'
import { ITEM_TYPES } from '../list/standing.ts'
import { elsewhere, lowerFirst } from './tools.ts'
import { listText, appliesText, stateFrom, STATE_REFUSAL } from './answers.ts'
import { part, type Target, ruleRefusal, MAX_TARGET_PART } from '../list/targets.ts'

/** What an agent is called when it does not say. */
const AGENT = process.env.CHECKLIST_AGENT ?? process.env.KEHIKOT_AGENT ?? 'an agent'

/**
 * Every write, bounded and then handed to the one function that decides.
 *
 * The bounds are here and the rules are in `list/checklists.ts`: a string has a
 * length before it has a meaning, and the question of whether an item exists
 * belongs where the items are. The refusal sentence always comes from the store,
 * so the page and this door cannot end up telling somebody two different things
 * about the same press.
 */
export function call(name: string, args: Record<string, unknown>, where: string): string {
  const by = str(args.agent, MAX_FROM) || AGENT
  /* The person's words, when they asked for a change to a standing checklist. Bounded like a note. */
  const asked = str(args.person_asked, MAX_NOTE) || undefined

  if (name === 'create_checklist') {
    const listName = str(args.name, MAX_NAME)
    if (!listName) {
      throw new Error(
        'create_checklist needs a name saying what the list is for. Nothing here ships a list, so the name is the '
        + 'only thing that tells the next person what this one is.',
      )
    }
    const typed = args.types !== undefined && args.types !== null
    const types = Array.isArray(args.types) ? args.types.filter((one): one is string => typeof one === 'string').slice(0, MAX_KINDS) : []
    if (typed && !types.length) throw new Error(`create_checklist: types is a list of kinds of item — ${ITEM_TYPES.join(', ')}. Nothing was changed.`)
    const roles = Array.isArray(args.roles) ? args.roles.filter((one): one is string => typeof one === 'string').slice(0, 8) : undefined
    const epic = typeof args.epic === 'string' && args.epic.trim() ? args.epic.trim() : null
    const rule = types.length ? { types, ...(roles ? { roles } : {}), epic } : undefined
    const out = change({ op: 'create', name: listName, ...(rule ? { rule } : {}), by, viaMcp: true, asked }, where)
    if (!out.ok) throw new Error(out.error)
    /* A one-off made by an agent is said to be one, with where the lines it was about to get belong. */
    const oneOff = rule
      ? ''
      : '\n\nThis is a ONE-OFF list: it applies to no kind of item and is shown nowhere until it is held against '
        + `something. ${elsewhere()} If these are expectations for every item of a kind, the person can make `
        + 'this list apply to that kind (or adopt a starter) on the Checklist page; if they asked you to, '
        + 'hold_checklist with types and person_asked does it.'
    return `${out.said}.${oneOff}\n\n${listText(out.id, null, where)}`
  }

  if (name === 'add_item_for') {
    const text = str(args.text, MAX_TEXT)
    if (!text) throw new Error('add_item_for needs text: the line this one item still owes.')
    const ref = part(args.ref)
    const epic = ref ? null : part(args.epic)
    if (!ref && !epic) {
      throw new Error(
        'add_item_for needs the item: a ref (an issue, merge request or pull request, e.g. "gh#105") or an epic, for '
        + 'its paper. Nothing was added.',
      )
    }
    const target: Target = ref ? { kind: 'ref', ref } : { kind: 'paper', epic: epic as string, section: null }
    const out = change({ op: 'add-for', target, text, by, viaMcp: true }, where)
    if (!out.ok) throw new Error(out.error)
    return `${out.said}. It is a one-off line for this item alone; ${lowerFirst(elsewhere())}\n\n${appliesText(where, target, args)}`
  }

  if (name === 'checklist_for' && !('module' in args)) {
    /* The first question: what applies to this item. Read-only. */
    const ref = part(args.ref)
    const epic = ref ? null : part(args.epic)
    if (!ref && !epic) {
      throw new Error(
        'checklist_for needs a ref (or an epic, for its paper) to say which checklists are for that item — or a '
        + 'checklist and module, to say whose work a checklist is for. Nothing was changed.',
      )
    }
    return appliesText(where, ref ? { kind: 'ref', ref } : { kind: 'paper', epic: epic as string, section: null }, args)
  }

  return editList(name, args, where, by, asked)
}

function editList(name: string, args: Record<string, unknown>, where: string, by: string, asked?: string): string {
  const id = str(args.checklist, MAX_ID)
  if (!id) {
    throw new Error(
      `${name} needs the id of the checklist, which the checklists tool prints beside each name. It is not the name `
      + '— a name can be changed and an id cannot.',
    )
  }
  if (name === 'hold_checklist') {
    /* The same passage resolution as `check_item`, so an agent that was told
       what is owed "here" can hold a list here without spelling the section id
       this program mints. */
    const typed = args.types !== undefined || args.every !== undefined
    const aim = aimed(args, where, id, args.release !== true)
    if (!aim && typed) throw new Error(`hold_checklist: ${ruleRefusal(args)} Nothing was changed.`)
    if (!aim) {
      throw new Error(
        'hold_checklist needs to say WHAT to hold the list against: types (with roles) for every item of a type, a ref (an issue, merge request or pull request, '
        + 'e.g. "gh#105"), an epic whose paper this is, optionally with a section of it or a path into it, or a '
        + 'module\'s instance in a space (instance, e.g. "billing:kehikot.<name>"), for that container whatever kehikko shows it, or every: "issue" '
        + 'or "change" (with epic to mean only that epic\'s), for every such ref. What a '
        + 'list is held against is where a person sees it, so there is nothing to do without one.',
      )
    }
    const op: Op = { op: args.release === true ? 'release' : 'hold', id, target: aim.target, by, viaMcp: true, asked }
    const out = change(op, where)
    if (!out.ok) throw new Error(out.error)
    return `${out.said}.${aim.also ? `\n\n${aim.also}` : ''}\n\n${listText(id, null, where)}`
  }

  if (name === 'checklist_for') {
    /* `null` says every module's, as on the page's door. Anything else has to
       be a string naming one: left out, empty or not a string is refused
       rather than read as null, so a call that lost the id clears nothing. */
    const present = modulesHere()
    const module = args.module === null ? null : typeof args.module === 'string' ? str(args.module, MAX_TARGET_PART) : ''
    if (module === '') {
      throw new Error(
        'checklist_for needs module: the id of the module whose work the list is for, e.g. "kehikot.<name>", or '
        + 'null to say it is for every module’s work again. Nothing was changed. '
        + (present.length ? `The modules here are: ${present.join(', ')}.` : 'No other module is registered here to offer.'),
      )
    }
    const out = change({ op: 'for', id, module, present, by, viaMcp: true, asked }, where)
    if (!out.ok) throw new Error(out.error)
    return `${out.said}.\n\n${listText(id, null, where)}`
  }

  return editItem(name, args, where, id, by, asked)
}

function editItem(name: string, args: Record<string, unknown>, where: string, id: string, by: string, asked?: string): string {
  const item = str(args.item, MAX_ID)
  if (name !== 'add_checklist_item' && !item) {
    throw new Error(
      `${name} needs the id of the item, which the checklists tool prints beside each line. It is not the line's `
      + 'words and it is not its position — both of those move, and an id does not.',
    )
  }

  let op: Op
  let target: Target | null = null
  let also: string | null = null

  if (name === 'add_checklist_item') {
    const text = str(args.text, MAX_TEXT)
    if (!text) throw new Error('add_checklist_item needs text: the line to add, saying what is owed.')
    op = { op: 'add', id, text, by, viaMcp: true, asked }
  } else if (name === 'reword_checklist_item') {
    const text = str(args.text, MAX_TEXT)
    if (!text) {
      throw new Error(
        'reword_checklist_item needs text: the new wording. To take an item off the list, use drop_checklist_item.',
      )
    }
    op = { op: 'reword', id, item, text, by, viaMcp: true, asked }
  } else if (name === 'move_checklist_item') {
    op = { op: 'move', id, item, to: moveIndex(args.position), by, viaMcp: true, asked }
  } else if (name === 'drop_checklist_item') {
    op = { op: 'drop', id, item, by, viaMcp: true, asked }
  } else {
    /* check_item, and the one operation that involves a target at all. It gets
       the same passage resolution the reading tool does, so an agent that asked
       "what is owed here" and then ticks something is ticking against the place
       it was answered about rather than against the whole paper. */
    const aim = aimed(args, where, id, false)
    if (!aim) {
      throw new Error(
        'check_item needs to say WHAT is being ticked off: a ref (an issue, merge request or pull request, e.g. '
        + '"gh#105"), an epic whose paper this is, optionally with a section of it, or a module\'s instance in a space '
        + '(instance) — or an older hold\'s kehikko key, module and epic. A tick belongs to the '
        + 'checklist, the item and the target together — the same list held against two pieces of work keeps two '
        + 'separate sets of ticks — so there is nothing to record without one. Names may not be empty, longer than '
        + `${MAX_TARGET_PART} characters, or contain a space or a slash.`,
      )
    }
    target = aim.target
    also = aim.also
    const state = stateFrom(args.state)
    if (state === null) throw new Error(`check_item: ${STATE_REFUSAL}`)
    if (state !== undefined && args.done === false) {
      throw new Error('check_item: done: false takes an answer back and has no state. Nothing was changed.')
    }
    op = {
      op: 'tick',
      id,
      item,
      target,
      done: args.done !== false,
      ...(state ? { state } : {}),
      by,
      viaMcp: true,
      note: str(args.note, MAX_NOTE) || undefined,
    }
  }

  const out = change(op, where)
  if (!out.ok) throw new Error(out.error)
  return `${out.said}.${also ? `\n\n${also}` : ''}\n\n${listText(id, target, where)}`
}

function moveIndex(raw: unknown): number {
  /* A position that is not a number is refused rather than defaulted. The
     store clamps a number that is out of range, because "past the end" is a
     clear intention; there is no clear intention behind `position: "up"`, and
     reading it as 1 would silently move the item to the top of somebody's
     list. */
  const position = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : Number.NaN
  if (!Number.isFinite(position)) {
    throw new Error(
      'move_checklist_item needs position: a whole number saying where the item should end up, counting from 1 as '
      + 'the checklists tool prints them. Nothing was moved.',
    )
  }
  return Math.trunc(position) - 1
}
