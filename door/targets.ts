import { type Target, readTarget, MAX_TARGET_PART, part } from '../list/targets.ts'
import { str, MAX_PROJECT } from './request.ts'
import { placeOf, placeIn, placeNamed } from '../file/open.ts'
import { scopeOf, targetOf } from '../list/scope.ts'
import { moduleNamed } from '../list/aim.ts'
import { join } from 'node:path'
import { holds } from '../list/checklists.ts'
import { type RefsRead, type ItemType, type Role, rolesFromMine } from '../list/standing.ts'
import { readdirSync } from 'node:fs'
import { registryDir } from 'kehikot-module-protocol/serve'
import { MODULE_ID, LIMITS, SPACE_ID } from 'kehikot-module-protocol'
import { ID } from '../manifest.ts'

/**
 * The target a set of arguments names, with a passage resolved into a section
 * where one was given.
 *
 * One function for the MCP door and the page's own read door, so an agent and a
 * person cannot end up naming the same place two ways — which is the split this
 * module keeps everywhere: a door bounds, a store decides, and target identity
 * is decided once.
 *
 * A `ref` short-circuits everything below it. That is not a special case, it is
 * the whole guarantee that non-document targets are untouched by this change: an
 * issue has no file, no offsets and no sections, and nothing here so much as
 * stats a disk on the way to answering about one.
 */
export function resolve(args: Record<string, unknown>, where: string | null): Target | null {
  const named = readTarget(args)
  if (!named || named.kind !== 'paper' || named.section) return named
  /* `pick` says the caller DECIDED this target rather than leaving it to be
     derived. It exists for one case that is otherwise inexpressible: a reader
     who widened to the whole paper sends `{epic, section: null}`, which looks
     exactly like a target nobody has narrowed yet, and without this the path
     below would resolve them straight back into the section they climbed out of.
     A derivation must never overrule a decision. Only the page sends it; an
     agent naming an epic and a path plainly wants the path read. */
  if (args.pick) return named
  const path = str(args.path, MAX_PROJECT)
  if (!path) return named
  const from = typeof args.from === 'number' && Number.isFinite(args.from) ? Math.trunc(args.from) : null
  const to = typeof args.to === 'number' && Number.isFinite(args.to) ? Math.trunc(args.to) : null
  /* A half-range is refused rather than half-honoured, which is the protocol's
     own rule for a passage: "a half-range is not a coarser answer, it is a
     malformed one". Answered by staying on the file rung, since that is the
     coarser answer the caller would have got by sending neither. */
  const range = from !== null && to !== null && to > from ? { from, to } : null
  const placed = placeOf(where, path, range?.from ?? null, range?.to ?? null)
  const scope = scopeOf(named.epic, placed)
  return targetOf(scope) ?? named
}

/**
 * `resolve` for the agent's door, where a target nothing can show is refused
 * rather than answered about.
 *
 * The page names a target by pressing one this app offered, and a host relays a
 * passage some module set. An agent TYPES one, and has no page on which to
 * notice that the list it held never appeared — it reads "is now held against"
 * and reports the work done. So the two ways a typed target used to go quietly
 * wrong are both answered here with a sentence instead:
 *
 * - **A `path` that is not a file.** `resolve` reads that as "no narrowing" and
 *   answers about the whole paper, which is right for a passage and wrong for a
 *   decision: seven chapters held by path became one hold on the paper and six
 *   "is already held". Here the path is looked for in the paper's own folder as
 *   well as the project's (`placeIn`), and refused when it is in neither.
 * - **A `section` that names nothing.** Any string that passed `part()` was a
 *   new target. Here it has to name a file or a heading that is on disk
 *   (`placeNamed`), and the target is the id this app mints for that place
 *   whichever folder it was spelled from.
 *
 * ## What is still nameable without being on disk
 *
 * A target this list is ALREADY held against. `list/targets.ts` says a stored
 * target is never checked, "because a target with ticks on it is a record of
 * work done and not a claim about today's document", and that holds: a heading
 * renamed since, or a hold made before this refusal existed, can still be read,
 * ticked, unticked and released by the name it was stored under. So the stored
 * names are asked FIRST, before the disk: a hold stored as `chapters:3_methods`
 * beside a file whose id is now `.kehikot:paper:<epic>:chapters:3_methods`
 * would otherwise resolve to the second and never be nameable again. What is
 * refused is minting a new one, and `minting` — a hold — is the one call that
 * asks the disk first, so that spelling held anew lands where a reader arrives.
 */
export function aimed(args: Record<string, unknown>, where: string, id: string, minting: boolean): Aimed | null {
  const named = readTarget(args)
  if (!named) return null
  /* A container on a kehikko is no place in a file. Its module is read in the
     one form ids are compared in, so "flows" said by an agent is the
     `kehikot.flows` the host lists in its containers, where one module here
     is called that. */
  if (named.kind === 'kehikko') {
    return { target: { ...named, module: moduleNamed(named.module, modulesHere()) ?? named.module }, also: null }
  }
  /* A container's instance in a space is no place in a file either. */
  if (named.kind === 'instance') return { target: named, also: null }
  /* Types × roles is no place in a file either, and its epic is a name, never read off disk. */
  if (named.kind === 'rule') return { target: named, also: null }
  if (named.kind === 'ref' || named.section) return settle(named, where, id, minting, 'paper')
  const path = str(args.path, MAX_PROJECT)
  if (!path) return { target: named, also: null }
  /* A half-range stays on the file rung, exactly as in `resolve`. */
  const from = typeof args.from === 'number' && Number.isFinite(args.from) ? Math.trunc(args.from) : null
  const to = typeof args.to === 'number' && Number.isFinite(args.to) ? Math.trunc(args.to) : null
  const range = from !== null && to !== null && to > from ? { from, to } : null
  const placed = placeIn(where, named.epic, path, range?.from ?? null, range?.to ?? null)
  if (!placed) {
    throw new Error(
      `"${path.slice(0, 200)}" is not a file this app can open in this project or in the folder of the paper `
      + `${named.epic} is aimed at (a ${named.epic}/ folder under .kehikot/), so nothing was held or ticked against it — a `
      + 'path that is not a file is refused rather than read as the whole paper. Give the path as either folder '
      + 'spells it, or the absolute path; or leave path out to mean the whole paper.',
    )
  }
  return {
    target: targetOf(scopeOf(named.epic, placed)) ?? named,
    also: placed.other
      ? `"${path.slice(0, 200)}" is a file both in the folder of the paper ${named.epic} is aimed at and in the `
        + `project (${placed.other}). The paper’s was taken, because that is the one the paper shows. To mean the `
        + `project’s instead, give its absolute path: "${join(where, placed.other)}".`
      : null,
  }
}

/** A target, and — where the words that named it name a second file as well — the sentence saying which was taken. */
interface Aimed {
  target: Target
  also: string | null
}

/**
 * A named target, held to the one standard both doors keep: a section either
 * is one this list is already held against, by the exact name it was stored
 * under, or names a file or a heading on disk. Throws the refusal otherwise.
 *
 * A reference and the whole paper pass untouched: neither is a place in a file.
 * `first` is `placeNamed`'s — the agent's door means the paper's folder, the
 * page presses an id this app minted from the project.
 */
export function settle(named: Target, where: string, id: string, minting: boolean, first: 'paper' | 'project'): Aimed {
  if (named.kind !== 'paper' || !named.section) return { target: named, also: null }
  const stored = holds(id, named, where)
  if (stored && !minting) return { target: named, also: null }
  const found = placeNamed(where, named.epic, named.section, first)
  if (found && 'section' in found) {
    return {
      target: { kind: 'paper', epic: named.epic, section: found.section },
      also:
        found.other && first === 'paper'
          ? `"${named.section}" names a file in the folder of the paper ${named.epic} is aimed at and one in the `
            + `project (${found.other}). The paper’s was taken, as ${found.section}, because that is the one the `
            + `paper shows. To mean the project’s instead, give path: "${join(where, found.other)}".`
          : null,
    }
  }
  if (stored) return { target: named, also: null }
  if (found && 'long' in found) {
    throw new Error(
      `"${named.section}" is on disk, but the id this app mints for it is spelled from the project folder `
      + `("${found.long}") and does not fit: a target’s name is at most ${MAX_TARGET_PART} characters, with no `
      + 'space or slash. So nothing was held or ticked against it. Leave the "#" part off to mean the file, or '
      + 'leave section out to mean the whole paper.',
    )
  }
  if (found) {
    throw new Error(
      `${found.file} has no heading with the id "${named.section.slice(named.section.indexOf('#') + 1)}", so `
      + 'nothing was held or ticked against it: a list held against a heading that is not there is shown '
      + 'nowhere. '
      + (found.headings.length
        ? `Its headings are: ${found.headings.join(', ')}`
          + (found.total > found.headings.length
            ? ` — the first ${found.headings.length} of ${found.total}, the rest are not listed here`
            : '')
          + '. Give one of those as section, or leave the "#" part off to mean the whole file.'
        : 'This app found no headings in that file; leave the "#" part off to mean the whole file.'),
    )
  }
  throw new Error(
    `"${named.section}" names no file or heading of this project or of the paper ${named.epic} is aimed at, so `
    + 'nothing was held or ticked against it: a list held against a section that is not there is shown nowhere. '
    + 'A section is the id this app prints — a file is its path without the extension and with ":" for "/", '
    + 'e.g. "chapters:3_methods", and a heading is that plus "#" and its \\label{}, e.g. '
    + '"chapters:3_methods#sec:meth-design". A bare label is not one. Or give path (with from and to) instead '
    + 'and this app works the id out.',
  )
}

/** How many epics' refs one request may say it read: one per epic a standing hold names, which is a few. */
const MAX_EPICS_READ = 16

/**
 * What the page's tracker reading said about the refs in front, off the
 * query: `type` is `<ref>\t<issue|mr|pr>`, `roles` is `<ref>\t<role,role>`
 * (the person's roles there, as `rolesFromMine` reads `myRoles`; a ref with
 * no `roles` row has none known), `epic-read` an epic whose refs the page
 * read, and `in-epic` `<epic>\t<ref>` for each ref in front that epic names.
 * Bounded to the refs in front and read leniently: a row that does not parse
 * is a ref whose type or roles are not known, which the page then says.
 */
export function refsRead(query: URLSearchParams, selection: readonly string[]): RefsRead {
  const front = new Set(selection)
  /* No prototype: a ref or an epic is a name somebody spelled, and `__proto__` is one. */
  const types: Record<string, ItemType> = Object.create(null)
  for (const row of query.getAll('type').slice(0, MAX_KINDS)) {
    const [ref, type] = str(row, MAX_PROJECT).split('\t')
    /* A GitLab task is its own type (`typeOfRow`): dropping it here left the item undecided and its list unshown. */
    if (ref && front.has(ref) && (['issue', 'mr', 'pr', 'task'] as string[]).includes(type ?? '')) types[ref] = type as ItemType
  }
  const roles: Record<string, Role[]> = Object.create(null)
  for (const row of query.getAll('roles').slice(0, MAX_KINDS)) {
    const [ref, said] = str(row, MAX_PROJECT).split('\t')
    if (!ref || !front.has(ref)) continue
    roles[ref] = rolesFromMine((said ?? '').split(',').filter(Boolean)) ?? []
  }
  const epics: Record<string, string[]> = Object.create(null)
  for (const row of query.getAll('epic-read').slice(0, MAX_EPICS_READ)) {
    const epic = part(row)
    if (epic) epics[epic] = []
  }
  for (const row of query.getAll('in-epic').slice(0, MAX_KINDS * 4)) {
    const [epic, ref] = str(row, MAX_PROJECT).split('\t')
    if (epic && ref && front.has(ref) && Object.hasOwn(epics, epic) && !epics[epic]!.includes(ref)) epics[epic]!.push(ref)
  }
  return { types, roles, epics }
}

/**
 * A rule off a page's body: `{ types, roles, epic }`, bounded, or null when it
 * is not that shape. Which words are types and roles is the store's to say.
 */
export function ruleBody(value: unknown): { types: string[]; roles: string[]; epic: string | null } | null {
  if (typeof value !== 'object' || value === null) return null
  const one = value as { types?: unknown; roles?: unknown; epic?: unknown }
  const list = (words: unknown) =>
    Array.isArray(words) ? words.slice(0, 8).map((word) => (typeof word === 'string' ? str(word, 16) : '')).filter(Boolean) : null
  const types = list(one.types)
  const roles = one.roles === undefined ? ['any'] : list(one.roles)
  if (!types || !roles) return null
  return { types, roles, epic: typeof one.epic === 'string' && one.epic ? str(one.epic, MAX_TARGET_PART) : null }
}

/** How many refs' kinds one request may say: as many refs as it may name. */
export const MAX_KINDS = 256

/** How many module ids one request may say are here, and how many a refusal offers. */
const MAX_MODULES = 64

/**
 * The modules on this machine, by id, without this one: what an agent is
 * offered when it names a module that is not one.
 *
 * Read off the registry a host sweeps — one file per module, the file's name
 * its id — because this door has no canvas to ask. The page has one, and sends
 * the modules its host reported beside the op (`heard`); both doors add these.
 * Names only: no registration is opened.
 */
export function modulesHere(): string[] {
  let names: string[]
  try {
    names = readdirSync(registryDir())
  } catch {
    return []
  }
  const ids = names
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -'.json'.length))
    .filter((id) => MODULE_ID.test(id) && id !== ID)
  return [...new Set(ids)].sort().slice(0, MAX_MODULES)
}

/** The space a page said it is in: its ids joined by `/`, `''` the root; null when it said none or a malformed one. */
export function spaceIn(value: string | null): string[] | null {
  if (value === null) return null
  if (value === '') return []
  const ids = value.split('/')
  return ids.length <= LIMITS.SPACE_DEPTH && ids.every((id) => SPACE_ID.test(id)) ? ids : null
}

/** The module ids a page said its host reported, bounded before they are looked at. */
export function heard(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, MAX_MODULES).map((one) => (typeof one === 'string' ? str(one, MAX_TARGET_PART) : '')).filter(Boolean)
}
