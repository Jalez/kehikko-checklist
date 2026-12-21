import { moduleNamed } from './aim.ts'
import { type Target, part, heldAs, targetKey, targetName, mintable } from './targets.ts'
import { Book } from './book.ts'
import { type List, type StoredRule } from './shapes.ts'
import { 
  type Rule,
  USABLE_TYPES,
  NO_TASKS,
  type ItemType,
  ruleOf,
  normalRoles,
  sameRule,
  tickedUnheld,
  typesName,
  ruleName,
 } from './standing.ts'
import { type RuleInput, type Command, type Mutation, type Result } from './operation.ts'
import { unchoose, claimFree, claimedSaid } from './open.ts'
import { madeFor } from './choices.ts'
import { MAX_NAME } from './limits.ts'

/** The ids among what a caller said is here, each in the form `moduleNamed` stores one. */
function modulesSaid(present: readonly string[]): string[] {
  return present.flatMap((one) => moduleNamed(one, []) ?? [])
}

/** Hold a list against one more key: an entry with when and in what order, and the list's count. */
/**
 * Why an older release's kehikko-and-module pair is not held anew: since protocol 2.133.0 a container
 * is held against its instance in a space (`mintable` in `list/targets.ts`). The pair is still read,
 * ticked where it is held, and released.
 */
export const NOT_MINTED = (name: string, target: Target) =>
  `A module's container is held against its instance in a space, not against a kehikko: hold "${name}" against `
  + `the instance instead, e.g. "<space id>:${target.kind === 'kehikko' ? target.module : '<module>'}". Nothing was changed.`

export function hold(book: Book, list: List, key: string, at: string): void {
  const { released: _was, ...entry } = book.entry(list.id, key) ?? {}
  book.set(list.id, key, { ...entry, since: at, n: list.next })
  list.next += 1
  list.holds += 1
  book.touch()
}

/** A rule as `lists.json` keeps it. */
export function stored(rule: Rule, since: string): StoredRule {
  return { types: [...rule.types], roles: [...rule.roles], ...(rule.epic ? { epic: rule.epic } : {}), since }
}

/**
 * Rules from what a door handed over, or the sentence refusing them. Every
 * type has to be one this app can use and every role one it knows: a typo is
 * refused rather than read as fewer types, because a rule that silently
 * covered less would leave items without the list somebody meant them to have.
 */
export function rulesFrom(input: readonly (RuleInput | Extract<Target, { kind: 'rule' }>)[]): { rules: Rule[] } | { error: string } {
  const rules: Rule[] = []
  for (const one of input) {
    const types = [...new Set(one.types)]
    if (!types.length) return { error: `a rule needs at least one type of item: ${USABLE_TYPES.join(', ')}. Nothing was changed.` }
    if (types.includes('task') && !USABLE_TYPES.includes('task')) return { error: `${NO_TASKS} Nothing was changed.` }
    const unknown = types.filter((type) => !USABLE_TYPES.includes(type as ItemType))
    if (unknown.length) {
      return {
        error:
          `${unknown.map((type) => `"${String(type).slice(0, 40)}"`).join(', ')} ${unknown.length === 1 ? 'is not a type' : 'are not types'} `
          + `a checklist applies to. The types are ${USABLE_TYPES.join(', ')} — mr is a merge request, pr a pull request. Nothing was changed.`,
      }
    }
    const roles = one.roles ?? ['any']
    const badRole = roles.filter((role) => !['any', 'assignee', 'reviewer', 'author'].includes(role))
    if (badRole.length) {
      return {
        error: `${badRole.map((role) => `"${String(role).slice(0, 40)}"`).join(', ')} is not a role. The roles are any, assignee, reviewer and author. Nothing was changed.`,
      }
    }
    const epic = one.epic ? part(one.epic) : null
    if (one.epic && !epic) return { error: 'that epic is not a name: no spaces or slashes, at most 80 characters. Nothing was changed.' }
    const rule = ruleOf({ types, roles: normalRoles(roles), epic })
    if (rule && !rules.some((had) => sameRule(had, rule))) rules.push(rule)
  }
  return { rules }
}

/**
 * The ticks made on items through a list's rules, marked released once the
 * list applies by no rule: they are ticks on items it is no longer in front
 * of, which is what Storage counts as kept and Purge measures an age by.
 */
function releaseThrough(book: Book, list: List, at: string): number {
  let kept = 0
  for (const [key, entry] of book.all(list.id)) {
    if (!tickedUnheld(key, entry)) continue
    kept += 1
    book.set(list.id, key, { ...entry, released: at })
  }
  return kept
}

export function replaceRules(input: Command<'applies'>, { book, at, answer }: Mutation, list: List): Result {
  const got = rulesFrom(input.rules)
  if ('error' in got) return { ok: false, error: got.error }
  const before = list.applies ?? []
  /* A rule that was there already keeps when it was made. */
  const next = got.rules.map((rule) => before.find((one) => { const read = ruleOf(one); return read !== null && sameRule(read, rule) }) ?? stored(rule, at))
  if (next.length) list.applies = next
  else delete list.applies
  book.touch()
  unchoose(book, list.id, madeFor(list))
  const claimed = claimFree(book, list)
  const kept = next.length ? 0 : releaseThrough(book, list, at)
  return answer(
    list.id,
    next.length
      ? `"${list.name}" is made for ${got.rules.map((one) => typesName(one.types)).join('; ')}${claimedSaid(claimed)}`
      : `"${list.name}" applies to no type of item now${kept ? `; the ticks made on ${kept === 1 ? 'one item are' : `${kept} items are`} kept` : ''}`,
    null,
  )
}

export function renameList(input: Command<'rename'>, { book, answer }: Mutation, list: List): Result {
  const name = input.name.trim().slice(0, MAX_NAME)
  if (!name) return { ok: false, error: 'a checklist needs a name; to remove it, forget it.' }
  list.name = name
  book.touch()
  return answer(list.id, `${list.id} is now called "${name}"`, null)
}

export function assignModule(input: Command<'for'>, { book, answer }: Mutation, list: List): Result {
  /* Stored in the one form ids are compared in (`moduleNamed` in
     `list/aim.ts`), and not REQUIRED to be among the modules the caller says
     are here: this store has never heard of a canvas, and a list for a
     module that is not on this kehikko today is an ordinary thing to have.
     The answer says so when it is not, because such a list is put aside for
     nobody. */
  const present = [...new Set(modulesSaid(input.present ?? []))]
  const module = input.module === null ? null : moduleNamed(input.module, present)
  if (input.module !== null && !module) {
    return {
      ok: false,
      error:
        'that is not a module. A list is for one module’s work by that module’s id, as the host spells it — '
        + 'lowercase letters, digits, dots and dashes, like "kehikot.example" — or for every module’s, which is '
        + `said with null. ${present.length ? `The modules here are: ${present.join(', ')}.` : 'No other module is known here to offer.'}`,
    }
  }
  if (module) list.for = module
  else delete list.for
  book.touch()
  const unknown =
    module && !present.includes(module)
      ? `. No module by that id is ${present.length ? `among the ones here (${present.join(', ')})` : 'known here'}, `
        + 'so until one is the list stays in front whatever is picked out'
      : ''
  /* What it is held against and what is ticked on it are untouched: this
     changes which containers the list is in front of, and nothing else. */
  return answer(
    list.id,
    module
      ? `"${list.name}" is for ${module}’s work: while containers are picked out it is in front only when ${module} is one of them${unknown}`
      : `"${list.name}" is for every module’s work again`,
    null,
  )
}

export function forgetList(input: Command<'forget'>, { book, answer }: Mutation, list: List): Result {
  unchoose(book, input.id)
  book.forget(input.id)
  /* And every tick on it, against every target. A checklist without its ticks
     is a list of items nobody can explain; ticks without their checklist are
     rows keyed by an id nothing resolves. Neither half is worth keeping alone,
     and leaving the ticks would mean recreating a list with the same id
     silently inherited somebody else's answers. */
  return answer(input.id, `"${list.name}" is gone, along with every tick made on it`, null)
}

export function changeHolding(input: Command<'hold' | 'release'>, { book, at, answer }: Mutation, list: List): Result {
  if (input.target.kind === 'rule') {
    /*
     * Types × roles: one rule on the list in `lists.json`, and nothing in its
     * folder (`list/standing.ts`). Holding writes no item; releasing deletes no
     * tick.
     */
    const got = rulesFrom([input.target])
    if ('error' in got) return { ok: false, error: got.error }
    const rule = got.rules[0] as Rule
    const rules = list.applies ?? []
    const was = rules.findIndex((one) => {
      const read = ruleOf(one)
      return read !== null && sameRule(read, rule)
    })
    const name = ruleName(rule)
    if (input.op === 'hold') {
      if (was !== -1) return answer(list.id, `"${list.name}" already applies to ${name}`, null)
      list.applies = [...rules, stored(rule, at)]
      book.touch()
      const claimed = claimFree(book, list)
      return answer(
        list.id,
        `"${list.name}" is made for ${typesName(rule.types)}`
        + (claimed.length
          ? `${claimedSaid(claimed)}: it is in front of every such item, as the host's tracker says what each is, and each keeps its own ticks`
          : `; it is in front of them only once it is chosen as their checklist (the person's choice, on the page)`),
        null,
      )
    }
    if (was === -1) return answer(list.id, `"${list.name}" did not apply to ${name}`, null)
    const left = rules.filter((_, at_) => at_ !== was)
    if (left.length) list.applies = left
    else delete list.applies
    book.touch()
    unchoose(book, list.id, madeFor(list))
    const kept = left.length ? 0 : releaseThrough(book, list, at)
    return answer(
      list.id,
      `"${list.name}" no longer applies to ${name}`
      + (kept
        ? `; the ticks made on ${kept === 1 ? 'one item are' : `${kept} items are`} kept and come back if it applies again`
        : '; the ticks made on each item are kept'),
      null,
    )
  }

  /* One epic's run of a container is held as the container: see `heldAs`. */
  const target = heldAs(input.target)
  const key = targetKey(target)
  const entry = book.entry(list.id, key)
  const has = entry?.since !== undefined
  if (input.op === 'hold') {
    if (has) return answer(list.id, `"${list.name}" is already held against ${targetName(target)}`, null)
    if (!mintable(target)) return { ok: false, error: NOT_MINTED(list.name, target) }
    hold(book, list, key, at)
    return answer(list.id, `"${list.name}" is now held against ${targetName(target)}`, null)
  }
  if (!has) return answer(list.id, `"${list.name}" was not held against ${targetName(target)}`, null)
  const kept = Object.keys(entry?.ticks ?? {}).length
  /* Released, and when — which is what Storage counts as ticks kept, and
     what Purge measures their age from. An entry with no ticks says nothing
     once it is released, and goes. */
  book.set(list.id, key, { ...(entry?.ticks ? { ticks: entry.ticks } : {}), released: at })
  list.holds = Math.max(0, list.holds - 1)
  book.touch()
  /* The ticks stay, and the sentence says so: a person releasing a chapter
     should know that holding it again brings the work back rather than
     starting it over. */
  return answer(
    list.id,
    `"${list.name}" is no longer held against ${targetName(target)}`
    + (kept
      ? `; the ${kept === 1 ? 'tick' : `${kept} ticks`} made there ${kept === 1 ? 'is' : 'are'} kept and come back if it is held again`
      : ''),
    null,
  )
}
