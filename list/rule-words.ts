/** What a checklist can apply to. `task` is a GitLab task: see `typeOfRow`. */
export const ITEM_TYPES = ['issue', 'mr', 'pr', 'paper', 'task'] as const
export type ItemType = (typeof ITEM_TYPES)[number]

/**
 * Whether the host's tracker reading says which issues are GitLab tasks. It
 * does since protocol 2.11.0: a row's `workItem` is `task` (`typeOfRow`).
 * While this was false, `task` was refused by the doors and shown unavailable
 * on the edit page, in `NO_TASKS`'s words.
 */
export const TASKS_KNOWN = true

/** Why `task` cannot be chosen, in one sentence for a person or an agent, while `TASKS_KNOWN` is false. */
export const NO_TASKS =
  'Tasks cannot be chosen yet: the host’s tracker reading does not say which GitLab issues are tasks, so a list '
  + 'for tasks could not be told from one for issues.'

/** The types that can be chosen today. */
export const USABLE_TYPES: readonly ItemType[] = ITEM_TYPES.filter((type) => type !== 'task' || TASKS_KNOWN)

/** A role a checklist is for. `any` is every role at once: the list is for whoever is looking. */
export const ROLES = ['any', 'assignee', 'reviewer', 'author'] as const
export type Role = (typeof ROLES)[number]
export type PersonRole = Exclude<Role, 'any'>
/** The roles a person can have on an item: every role but `any`. */
export const PERSON_ROLES: readonly PersonRole[] = ['assignee', 'reviewer', 'author']

/**
 * The angle a person reads from: their own roles on each item (`auto`), one
 * role, or any role. The header's switch, and the filter it is remembered by.
 */
export const ANGLES = ['auto', 'assignee', 'reviewer', 'author', 'any'] as const
export type Angle = (typeof ANGLES)[number]

/** The words for each angle, as the header's switch says them. */
export const ANGLE_LABELS: Record<Angle, string> = {
  auto: 'My role (automatic)',
  assignee: 'As assignee',
  reviewer: 'As reviewer',
  author: 'As author',
  any: 'Any role',
}

/** An angle out of whatever a host or a caller sent: anything that is not one is `auto`. */
export function angleOf(value: unknown): Angle {
  return typeof value === 'string' && (ANGLES as readonly string[]).includes(value) ? (value as Angle) : 'auto'
}

/** A rule a list applies by: some types, some roles, and the epic whose refs it is narrowed to, if any. */
export interface Rule {
  types: ItemType[]
  roles: Role[]
  epic: string | null
}

/* ------------------------------------------------------------------ *
 * Names
 * ------------------------------------------------------------------ */

const TYPE_ONE: Record<ItemType, string> = {
  issue: 'issue',
  mr: 'merge request',
  pr: 'pull request',
  paper: 'paper',
  task: 'task',
}
const TYPE_MANY: Record<ItemType, string> = {
  issue: 'issues',
  mr: 'merge requests',
  pr: 'pull requests',
  paper: 'papers',
  task: 'tasks',
}

/** What one type is called: "merge request". */
export function typeName(type: ItemType): string {
  return TYPE_ONE[type]
}

/** What the types of a rule are called together: "issues and merge requests". */
export function typesName(types: readonly ItemType[]): string {
  return andList(ITEM_TYPES.filter((type) => types.includes(type)).map((type) => TYPE_MANY[type]))
}

/** "as reviewer", "as author or reviewer", "any role". */
export function rolesPhrase(roles: readonly Role[]): string {
  if (!roles.length || roles.includes('any')) return 'any role'
  return `as ${orList(PERSON_ROLES.filter((role) => roles.includes(role)))}`
}

/** What a rule is called on a row: "issues · as reviewer", "merge requests and pull requests of thesis · any role". */
export function ruleName(rule: Rule): string {
  return `${typesName(rule.types)}${rule.epic ? ` of ${rule.epic}` : ''} · ${rolesPhrase(rule.roles)}`
}

/**
 * The line over one item: "As reviewer on !123", "Any role on gh#105",
 * "As assignee and reviewer on !7".
 */
export function angleLine(as: readonly Role[], item: string): string {
  if (!as.length || as.includes('any')) return `Any role on ${item}`
  return `As ${andList(PERSON_ROLES.filter((role) => as.includes(role)))} on ${item}`
}

/** A rule as a door spells it back: `issue+mr × any of thesis`. */
export function spellRule(rule: Rule): string {
  return `${rule.types.join('+')} × ${rule.roles.join('+')}${rule.epic ? ` of ${rule.epic}` : ''}`
}

export function andList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  const all = [...names]
  const last = all.pop()
  return `${all.join(', ')} and ${last}`
}

function orList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  const all = [...names]
  const last = all.pop()
  return `${all.join(', ')} or ${last}`
}
