import { type Command, type Mutation, type Result } from './operation.ts'
import { starterNamed, STARTERS, starterOrigin } from './starters.ts'
import { MAX_LISTS, newId, MAX_NAME, MAX_TEXT, MAX_ITEMS } from './limits.ts'
import { ruleOf, typesName } from './standing.ts'
import { stored, rulesFrom, NOT_MINTED, hold } from './rule-edit.ts'
import { claimFree, claimedSaid } from './open.ts'
import { type List, type Item } from './shapes.ts'
import { targetKey, mintable, targetName } from './targets.ts'

export function adoptStarter(input: Command<'adopt'>, { book, by, at, answer }: Mutation): Result {
  if (input.viaMcp === true) {
    return {
      ok: false,
      error:
        'starters are adopted by the person, with one press on the Checklist page (Manage checklists, or the '
        + 'header’s Create menu). Tell them which one fits. Nothing was changed.',
    }
  }
  const starter = starterNamed(input.starter)
  if (!starter) {
    return { ok: false, error: `there is no starter "${input.starter.slice(0, 40)}". The starters are ${STARTERS.map((one) => one.id).join(', ')}.` }
  }
  const lists = Object.values(book.lists).filter((list) => !list.only)
  const had = lists.find((list) => list.origin === starterOrigin(starter.id))
  if (had) return { ok: false, error: `“${starter.name}” is adopted already, as "${had.name}" (${had.id}). Edit that one.` }
  if (lists.length >= MAX_LISTS) {
    return { ok: false, error: `there are already ${lists.length} checklists, which is the most this app holds. Remove one first.` }
  }
  const clash = lists.find((list) => list.name.toLowerCase() === starter.name.toLowerCase())
  if (clash) return { ok: false, error: `there is already a checklist called "${clash.name}" (${clash.id}). Rename it first, or edit that one.` }
  const rule = ruleOf({ types: starter.types, roles: starter.roles, epic: null })
  const id = newId()
  book.lists[id] = {
    id,
    name: starter.name,
    at,
    by,
    origin: starterOrigin(starter.id),
    items: starter.items.map((text) => ({ id: newId(), text, at, by })),
    holds: 0,
    next: 0,
    ...(rule ? { applies: [stored(rule, at)] } : {}),
  }
  book.touch()
  const claimed = claimFree(book, book.lists[id] as List)
  return answer(id, `adopted “${starter.name}” as ${id}${rule ? `, made for ${typesName(rule.types)}` : ''}, with ${starter.items.length} lines to keep, reword or drop${claimedSaid(claimed)}`, null)
}

export function createList(input: Command<'create'>, { book, by, at, answer }: Mutation): Result {
  const name = input.name.trim().slice(0, MAX_NAME)
  if (!name) {
    return {
      ok: false,
      error:
        'a checklist needs a name. Nothing here ships a list, so the name is the only thing that says what this '
        + 'one is for — "what a merge request owes before review", "what a chapter owes before it is submitted".',
    }
  }
  const lists = Object.values(book.lists).filter((list) => !list.only)
  if (lists.length >= MAX_LISTS) {
    return {
      ok: false,
      error: `there are already ${lists.length} checklists, which is the most this app holds. Remove one first.`,
    }
  }
  const rule = input.rule ? rulesFrom([input.rule]) : null
  if (rule && 'error' in rule) return { ok: false, error: rule.error }
  const clash = lists.find((list) => list.name.toLowerCase() === name.toLowerCase())
  if (clash) {
    /* Refused rather than allowed, and refused with the id, because two lists
       with one name is a person picking the wrong one on the screen where they
       cannot tell them apart. The id in the refusal is what makes this
       actionable — an agent that meant to add to the existing one now has what
       it needs. */
    return {
      ok: false,
      error: `there is already a checklist called "${clash.name}" (${clash.id}). Add to that one, or pick a name that says how this list differs from it.`,
    }
  }
  const id = newId()
  book.lists[id] = {
    id,
    name,
    at,
    by,
    origin: null,
    items: [],
    holds: 0,
    next: 0,
    ...(rule?.rules.length ? { applies: rule.rules.map((one) => stored(one, at)) } : {}),
  }
  book.touch()
  const claimed = claimFree(book, book.lists[id] as List)
  return answer(
    id,
    `created "${name}" as ${id}${rule?.rules.length ? `, made for ${rule.rules.map((one) => typesName(one.types)).join('; ')}` : ''}${claimedSaid(claimed)}`,
    null,
  )
}

export function addFor(input: Command<'add-for'>, { book, by, at, answer }: Mutation): Result {
  const target = input.target
  if (target.kind !== 'ref' && target.kind !== 'paper') {
    return {
      ok: false,
      error:
        'a line just for one item is for an issue, a merge request, a pull request or a paper — name the ref, or '
        + 'the epic whose paper it is. Nothing was added.',
    }
  }
  const text = input.text.trim().slice(0, MAX_TEXT)
  if (!text) return { ok: false, error: 'an item needs to say something: what is still owed on this one piece of work.' }
  const key = targetKey(target)
  let own = Object.values(book.lists).find((one) => one.only === key)
  const made = !own
  if (made && !mintable(target)) return { ok: false, error: NOT_MINTED('lines just for it', target) }
  if (!own) {
    const id = newId()
    own = { id, name: `Only for ${targetName(target)}`, at, by, origin: null, items: [], holds: 0, next: 0, only: key }
    book.lists[id] = own
    /* Held against its item, so it is in front exactly where the item is and its ticks are the item's. */
    hold(book, own, key, at)
  }
  if (own.items.length >= MAX_ITEMS) {
    return { ok: false, error: `${targetName(target)} already has ${own.items.length} lines of its own, which is the most one list holds.` }
  }
  const item: Item = { id: newId(), text, at, by }
  own.items = [...own.items, item]
  book.touch()
  return answer(
    own.id,
    `added "${item.text}" just for ${targetName(target)} as ${item.id}, on its own list ${own.id}`
    + (made ? ' (made now: it holds the lines for that item alone, and goes with its last line)' : ''),
    target,
  )
}
