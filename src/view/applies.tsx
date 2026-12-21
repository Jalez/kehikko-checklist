import { useState } from 'react'


import type { Edit } from '@/store/ask.ts'
import { ITEM_TYPES, NO_TASKS, normalRoles, ROLES, ruleOf, USABLE_TYPES, type ItemType, type Role, type Rule } from '../../list/standing.ts'

import { Button } from '@/components/ui/button.tsx'

const TYPE_LABELS: Record<ItemType, string> = {
  issue: 'Issue',
  mr: 'Merge request',
  pr: 'Pull request',
  paper: 'Paper',
  task: 'Task',
}
const ROLE_LABELS: Record<Role, string> = { any: 'Any role', assignee: 'Assignee', reviewer: 'Reviewer', author: 'Author' }

/**
 * What this list applies to: types of item × roles, across the project or the
 * refs one epic names. The main way a list is put in front of somebody — on
 * every such item, including ones opened later, read from that role
 * (`list/standing.ts`) — so it comes first on this page.
 *
 * Each rule is a row of type chips and a row of role chips, both multi-select,
 * and where it reaches: the whole project, or one epic. Every press writes the
 * whole set (`applies`), and nothing is ticked or unticked by it: the ticks are
 * each item's. A rule left with no type goes; "any role" is every role at once,
 * so it stands alone. Task is a GitLab task, which is not an issue here.
 */
export function Applies({
  list,
  stored,
  epic,
  onEdit,
  busy,
}: {
  list: string
  stored: readonly { types?: readonly string[]; roles?: readonly string[]; epic?: string }[]
  epic: string | null
  onEdit: (edit: Edit) => void
  busy: boolean
}) {
  const rules = stored.flatMap((one) => ruleOf(one) ?? [])
  /* A rule being started: its roles and reach, until a type is pressed and it is written. */
  const [draft, setDraft] = useState<{ roles: Role[]; epic: string | null } | null>(null)
  const drafting = draft ?? (rules.length ? null : { roles: ['any'], epic: null })
  const send = (next: Rule[]) =>
    onEdit({ op: 'applies', id: list, rules: next.map((rule) => ({ types: rule.types, roles: rule.roles, epic: rule.epic })) })
  const withRule = (at: number, rule: Rule | null) =>
    send(rule ? rules.map((one, i) => (i === at ? rule : one)) : rules.filter((_, i) => i !== at))
  const toggleType = (types: readonly ItemType[], type: ItemType) =>
    types.includes(type) ? types.filter((one) => one !== type) : ITEM_TYPES.filter((one) => one === type || types.includes(one))
  const toggleRole = (roles: readonly Role[], role: Role): Role[] =>
    role === 'any' ? ['any'] : normalRoles(roles.includes(role) ? roles.filter((one) => one !== role && one !== 'any') : [...roles.filter((one) => one !== 'any'), role])

  return (
    <div className="flex shrink-0 flex-col gap-1 border-t bg-muted/40 px-2 py-1.5" data-applies={rules.length}>
      <span className="text-[0.65rem] leading-4 text-muted-foreground">
        {rules.length
          ? 'Applies to — on every such item, read from that role, including ones opened later'
          : 'Applies to nothing yet: choose the types of item it is for, and the roles'}
      </span>
      {rules.map((rule, at) =>
        ruleRow(busy, epic, `${at}`, rule.types, rule.roles, rule.epic, {
          type: (type) => {
            const types = toggleType(rule.types, type)
            withRule(at, types.length ? { ...rule, types } : null)
          },
          role: (role) => withRule(at, { ...rule, roles: toggleRole(rule.roles, role) }),
          epic: (reach) => withRule(at, { ...rule, epic: reach }),
          remove: () => withRule(at, null),
        }),
      )}
      {drafting
        ? ruleRow(busy, epic, 'new', [], drafting.roles, drafting.epic, {
            type: (type) => {
              setDraft(null)
              send([...rules, { types: [type], roles: drafting.roles, epic: drafting.epic }])
            },
            role: (role) => setDraft({ ...drafting, roles: toggleRole(drafting.roles, role) }),
            epic: (reach) => setDraft({ ...drafting, epic: reach }),
            ...(rules.length ? { remove: () => setDraft(null) } : {}),
          })
        : (
          <div>
            <Button type="button" variant="ghost" size="container" disabled={busy} data-rule-add onClick={() => setDraft({ roles: ['any'], epic: null })}>
              Another type × role
            </Button>
          </div>
        )}
    </div>
  )
}

function ruleRow(
  busy: boolean,
  epic: string | null,
    key: string,
    types: readonly ItemType[],
    roles: readonly Role[],
    reach: string | null,
    on: { type: (type: ItemType) => void; role: (role: Role) => void; epic: (epic: string | null) => void; remove?: () => void },
) {
  return (
    <div key={key} className="flex flex-col gap-1 rounded border bg-background px-1.5 py-1" data-rule={key}>
      <div className="flex flex-wrap items-center gap-1" data-rule-types>
        {ITEM_TYPES.map((type) => {
          const usable = USABLE_TYPES.includes(type)
          const chosen = types.includes(type)
          return (
            <Button
              key={type}
              type="button"
              variant={chosen ? 'default' : 'outline'}
              size="container"
              disabled={busy || !usable}
              data-type={type}
              data-chosen={chosen ? 'yes' : 'no'}
              aria-pressed={chosen}
              title={usable ? (chosen ? `Not for ${TYPE_LABELS[type].toLowerCase()}s` : `For every ${TYPE_LABELS[type].toLowerCase()}`) : NO_TASKS}
              onClick={() => on.type(type)}
            >
              {TYPE_LABELS[type]}
            </Button>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-1" data-rule-roles>
        {ROLES.map((role) => {
          const chosen = roles.includes(role)
          return (
            <Button
              key={role}
              type="button"
              variant={chosen ? 'default' : 'outline'}
              size="container"
              disabled={busy}
              data-role={role}
              data-chosen={chosen ? 'yes' : 'no'}
              aria-pressed={chosen}
              title={role === 'any' ? 'For whoever is looking, whatever their role' : `For the item's ${role}, read from that angle`}
              onClick={() => on.role(role)}
            >
              {ROLE_LABELS[role]}
            </Button>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-1 text-[0.65rem] leading-4 text-muted-foreground">
        <label className="flex items-center gap-1">
          <span>In</span>
          <select
            data-rule-epic
            disabled={busy}
            value={reach ?? ''}
            onChange={(e) => on.epic(e.target.value || null)}
            className="min-w-0 rounded border bg-background px-1 py-px text-[0.65rem] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            <option value="">the whole project</option>
            {[...new Set([epic, reach].filter((one): one is string => Boolean(one)))].map((one) => (
              <option key={one} value={one}>
                {`epic ${one} only`}
              </option>
            ))}
          </select>
        </label>
        <span className="min-w-0 flex-1" />
        {on.remove ? (
          <Button type="button" variant="ghost" size="container" disabled={busy} data-rule-remove title="Not by this rule any more. Every tick is kept." onClick={on.remove}>
            Remove
          </Button>
        ) : null}
      </div>
    </div>
  )
}
