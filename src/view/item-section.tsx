import { useState } from 'react'

import type { Held, ItemInFront, RunItem } from '@/store/ask.ts'
import { targetName, type Target } from '../../list/targets.ts'
import { STARTERS } from '../../list/starters.ts'
import { noChoiceLine } from '../../list/choices.ts'
import { ANGLE_LABELS, typeName, typesName, undecidedLine, type Angle, type ItemType, type Role, type UndecidedRef } from '../../list/standing.ts'
import { ItemGlance, ItemHistory, ItemLine, type Concerns } from '@/components/glance.tsx'
import type { GlanceLayout } from '@/components/glance-layout.ts'
import type { Level } from '../../list/glance.ts'

import { Button } from '@/components/ui/button.tsx'
import { type Facts } from '@/view/facts.tsx'
import { cn } from '@/lib/utils.ts'

import { RunItems } from './run-items.tsx'
import { AddLine } from './add-line.tsx'

/** One section of the page: an item and the instances in front for it, or a group with no item (a container's lists). */
interface Section {
  key: string
  /** The item picked, or null for a group no item names: lists held against a container on this kehikko. */
  item: ItemInFront | null
  /** Its lists, the item's own lines last. */
  instances: Held[]
  /** The item's own lines, when it has any: "Only for !123". */
  own: Held | null
}

/** The key an instance's target is grouped under: its item, or its container group. */
function itemKey(target: Target | null): string {
  if (!target) return 'other'
  if (target.kind === 'ref') return `ref:${target.ref}`
  if (target.kind === 'paper') return `paper:${target.epic}`
  if (target.kind === 'kehikko' || target.kind === 'instance') return 'kehikko'
  return 'other'
}

/**
 * The instances in sections, one per item in the order the items came, then
 * any group no item names — a container's lists — at the end. An instance of
 * an item's own lines goes last in its section.
 */
export function groups(instances: readonly Held[], items: readonly ItemInFront[]): Section[] {
  const byKey = new Map<string, Held[]>()
  for (const one of instances) {
    const key = itemKey(one.target)
    byKey.set(key, [...(byKey.get(key) ?? []), one])
  }
  const sections: Section[] = []
  const done = new Set<string>()
  const make = (key: string, item: ItemInFront | null): Section => {
    const all = byKey.get(key) ?? []
    const own = all.find((one) => one.checklist.only) ?? null
    return { key, item, instances: [...all.filter((one) => !one.checklist.only), ...(own ? [own] : [])], own }
  }
  for (const item of items) {
    const key = itemKey(item.target)
    if (done.has(key)) continue
    done.add(key)
    sections.push(make(key, item))
  }
  /* Lists for an item the server did not name — an older server — are that item's all the same, read from any role. */
  for (const [key, all] of byKey) {
    if (done.has(key)) continue
    done.add(key)
    const target = all[0]?.target ?? null
    const item: ItemInFront | null =
      target?.kind === 'ref'
        ? { target, type: null, as: ['any'], elsewhere: [] }
        : target?.kind === 'paper'
          ? { target: { kind: 'paper', epic: target.epic, section: null }, type: 'paper', as: ['any'], elsewhere: [] }
          : null
    sections.push(make(key, item))
  }
  return sections
}

/** Which item a section's checklists concern, for its glance: kind, ref or name, and the tracker's title. */
export function concernsOf(item: ItemInFront, facts: Facts | null): Concerns {
  const kind = item.type ? `${typeName(item.type).charAt(0).toUpperCase()}${typeName(item.type).slice(1)}` : null
  const title = item.target.kind === 'ref' ? (facts?.rows[item.target.ref]?.title ?? null) : null
  return { kind, name: item.target.kind === 'paper' ? item.target.epic : itemName(item), title }
}

/** What an item is called in its section's first line. */
function itemName(item: ItemInFront): string {
  if (item.target.kind === 'ref') return item.target.ref
  if (item.target.kind === 'paper') return `the paper ${item.target.epic}`
  return targetName(item.target)
}

/**
 * One item's section: the angle it is read from, its lists, its own lines,
 * and — when nothing applies — what to do about it.
 */
export function ItemSection({
  section,
  undecided,
  onAngle,
  onNewFor,
  onChoose,
  onAddFor,
  busy,
  snap,
  runs = [],
  onHideRun,
  level = 'items',
  layout,
  facts = null,
  children,
}: {
  section: Section
  /** How much of the item to draw: one line, its glance alone, its lists, or those and its history. */
  level?: Level
  /** How the glance's tiles are laid out at this container's width. */
  layout?: GlanceLayout
  /** What the tracker says about the refs, for the line saying which item this is. */
  facts?: Facts | null
  snap: boolean
  runs?: RunItem[]
  onHideRun?: (ref: string, label: string, hide: boolean) => void
  undecided: UndecidedRef[]
  onAngle?: (angle: Angle) => void
  onNewFor?: (type: ItemType, role: Role) => void
  /** Make a list, or a starter adopted for it, the checklist every item of a type uses (the person's press). */
  onChoose?: (type: ItemType, id: string | null, starter?: string) => void
  onAddFor?: (target: Target, text: string) => void
  busy: boolean
  children: React.ReactNode
}) {
  const item = section.item
  const [adding, setAdding] = useState(false)
  const [typing, setTyping] = useState('')
  if (!item) {
    /* A group no item names: lists held against a container on this kehikko. */
    return (
      <section className="border-t first:border-t-0" data-section={section.key}>
        <p className={cn('px-2 pt-1.5 text-[0.65rem] font-semibold leading-4 text-muted-foreground', snap && 'snap-start')} data-angle>
          {section.key === 'kehikko' ? 'In this space' : 'Also in front'}
        </p>
        {children}
      </section>
    )
  }
  const name = itemName(item)
  const empty = section.instances.length === 0
  const unsure = undecidedLine(undecided)
  const add = () => {
    const text = typing.trim()
    if (!text || !onAddFor) return
    setTyping('')
    setAdding(false)
    onAddFor(item.target, text)
  }
  /* What an item with nothing in front says: its type's choice is missing (the way to pick one), or nothing at all. */
  const noneLine = item.type && !item.chosen ? noChoiceLine(item.type) : `No checklist is in front of ${name}.`
  const lists = section.instances.map((held) => ({ checklist: held.checklist, rows: held.rows }))
  const glance = section.instances.length ? <ItemGlance concerns={concernsOf(item, facts)} lists={lists} now={0} layout={layout} /> : null
  if (level === 'line') {
    /* One or two rows tall: the item as one line and a tiny ring, and nothing else. */
    return (
      <section className="border-t first:border-t-0" data-section={section.key} data-level="line">
        {section.instances.length ? (
          <ItemLine concerns={concernsOf(item, facts)} lists={lists} />
        ) : (
          <p className="truncate px-2 text-[0.7rem] leading-6 text-muted-foreground" data-none="applies" title={unsure ?? noneLine}>
            {unsure ?? noneLine}
          </p>
        )}
      </section>
    )
  }
  if (level === 'glance') {
    /* A short container: the item at a glance, and nothing else. Every list is a press on the header's View away. */
    return (
      <section className="border-t pb-1.5 first:border-t-0" data-section={section.key} data-level="glance">
        {glance ?? (
          <p className="px-2 py-1.5 text-[0.7rem] leading-4 text-muted-foreground" data-none="applies">
            {unsure ?? noneLine}
          </p>
        )}
      </section>
    )
  }
  return (
    <section className="border-t first:border-t-0" data-section={section.key} data-level={level}>
      {/* The item, said once: "!123 · merge request", and which checklist its type uses. */}
      <p
        className={cn('flex flex-wrap items-baseline gap-x-1.5 px-2 pt-1.5 text-[0.7rem] font-semibold leading-4', snap && 'snap-start')}
        data-item-line=""
      >
        <span className="min-w-0 break-words">{name}</span>
        {item.type && item.target.kind === 'ref' ? (
          <span className="text-[0.65rem] font-normal text-muted-foreground" data-type={item.type}>
            {typeName(item.type)}
          </span>
        ) : null}
      </p>

      {glance}

      {/* What the runs say, above the lists somebody wrote: nobody typed these. */}
      {item.target.kind === 'ref' && runs.length ? (
        <RunItems refName={item.target.ref} runs={runs} onHide={onHideRun} busy={busy} snap={snap} />
      ) : null}

      {children}

      {level === 'full' ? <ItemHistory lists={lists} /> : null}

      {empty ? (
        <p className="px-2 py-1.5 text-[0.7rem] leading-4 text-muted-foreground" data-none="applies">
          {unsure ? null : noneLine}
        </p>
      ) : null}
      {unsure ? (
        <p className="px-2 pb-1.5 text-[0.7rem] leading-4 text-muted-foreground" data-undecided>
          {unsure}
        </p>
      ) : null}

      {/* What to do when its type has no checklist: use the starter for it, or start one. Never chosen by itself. */}
      <div className="flex flex-wrap items-center gap-1 px-2 pb-1.5">
        {item.type && !item.chosen && onChoose
          ? STARTERS.filter((one) => one.types.includes(item.type as ItemType)).map((one) => (
              <Button
                key={one.id}
                type="button"
                variant="outline"
                size="container"
                disabled={busy}
                data-use-starter={`${item.type}:${one.id}`}
                className="max-w-full"
                title={`Make “${one.name}” the checklist every ${typeName(item.type as ItemType)} uses. Its lines are yours to keep, reword or drop.`}
                onClick={() => onChoose(item.type as ItemType, null, one.id)}
              >
                <span className="min-w-0 truncate">{`Use “${one.name}”`}</span>
              </Button>
            ))
          : null}
        {item.type && !item.chosen && onNewFor ? (
          <Button
            type="button"
            variant="outline"
            size="container"
            disabled={busy}
            data-new-for={`${item.type}:any`}
            className="max-w-full"
            title={`Start the checklist every ${typeName(item.type as ItemType)} uses, and write its first line.`}
            onClick={() => onNewFor(item.type as ItemType, 'any')}
          >
            <span className="min-w-0 truncate">{`New checklist for ${typesName([item.type as ItemType])}`}</span>
          </Button>
        ) : null}
        {onAddFor && !section.own && !adding ? (
          <Button
            type="button"
            variant={empty ? 'outline' : 'ghost'}
            size="container"
            disabled={busy}
            data-add-for={section.key}
            className="max-w-full"
            title="A line this one item owes, on top of the checklists that apply to it. It is kept whatever happens to them."
            onClick={() => setAdding(true)}
          >
            <span className="min-w-0 truncate">{`Add an item just for ${item.target.kind === 'ref' ? item.target.ref : 'this paper'}`}</span>
          </Button>
        ) : null}
      </div>
      {adding ? (
        <AddLine
          label={`A line just for ${name}`}
          value={typing}
          onChange={setTyping}
          onAdd={add}
          onCancel={() => {
            setTyping('')
            setAdding(false)
          }}
          busy={busy}
        />
      ) : null}

      {/* Other angles that have lists for this item: one press reads from that angle. */}
      {item.elsewhere.length && onAngle ? (
        <div className="flex flex-wrap items-center gap-1 px-2 pb-1.5 text-[0.65rem] leading-4 text-muted-foreground" data-elsewhere={item.elsewhere.join(' ')}>
          <span>Also checklists for {name} from</span>
          {item.elsewhere.map((role) => (
            <Button
              key={role}
              type="button"
              variant="ghost"
              size="container"
              data-angle-to={role}
              title={`Read every picked item ${ANGLE_LABELS[role].toLowerCase()}. The header's Angle says which angle is on.`}
              onClick={() => onAngle(role)}
            >
              {ANGLE_LABELS[role]}
            </Button>
          ))}
        </div>
      ) : null}
    </section>
  )
}
