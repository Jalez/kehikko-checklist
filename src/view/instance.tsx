import { useState } from 'react'

import type { Edit, Held } from '@/store/ask.ts'
import { targetKey, targetNoun, type Target } from '../../list/targets.ts'
import { countRows } from '../../list/shapes.ts'
import { standingOf, STANDING_WORD } from '../../list/standing.ts'
import { ItemRow } from './item-row.tsx'

import { Button } from '@/components/ui/button.tsx'
import { RefFacts, type Facts } from '@/view/facts.tsx'
import type { Room } from '@/view/room.ts'
import { cn } from '@/lib/utils.ts'

import { AddLine } from './add-line.tsx'

/**
 * One checklist against one target: name, count, which target, items.
 *
 * `label` comes in from the page rather than being derived here, because the
 * page is the one holding `placed` — the file and the heading the reader is
 * actually in — and a section's real words are only known there.
 */
export function Instance({
  held,
  target,
  label,
  open,
  foldable,
  onFold,
  onEdit,
  onOpen,
  busy,
  room,
  facts,
}: {
  held: Held
  target: Target
  label: string
  open: boolean
  foldable: boolean
  onFold: () => void
  onEdit: (edit: Edit) => void
  onOpen: (id: string) => void
  busy: boolean
  room: Room
  facts: Facts | null
}) {
  const ref = target.kind === 'ref' ? target.ref : null
  const refRow = ref ? (facts?.rows[ref] ?? null) : null
  /* An item's own lines are edited where they are: they belong to that item and to no list somebody named. */
  const own = Boolean(held.checklist.only)
  const [editing, setEditing] = useState(false)
  return (
    <section
      className="border-t first:border-t-0"
      data-instance={held.checklist.id}
      data-target={targetKey(target)}
      data-open={open ? 'yes' : 'no'}
    >
      <InstanceHeader
        held={held}
        target={target}
        label={label}
        room={room}
        open={open}
        foldable={foldable}
        onFold={onFold}
        editing={editing}
        own={own}
        onEditList={() => (own ? setEditing(!editing) : onOpen(held.checklist.id))}
      />

      {/* What the tracker says about the ref, beside the list and under its
          name — only open, so a folded instance is one line again. */}
      {open && ref ? <RefFacts refName={ref} facts={facts} /> : null}

      {open && own && editing ? (
        <OwnLines held={held} onEdit={onEdit} busy={busy} />
      ) : open ? (
        held.rows.length ? (
          <ul className="border-t">
            {held.rows.map((row) => (
              <ItemRow
                key={row.item.id}
                list={held.checklist.id}
                row={row}
                target={target}
                onEdit={onEdit}
                busy={busy}
                room={room}
                read={row.item.fact && ref ? { row: refRow, refName: ref, facts } : null}
              />
            ))}
          </ul>
        ) : (
          <p className="border-t px-2 py-1.5 text-[0.7rem] leading-4 text-muted-foreground">
            No items yet. Nothing ships a list — press Edit and write the first line.
          </p>
        )
      ) : null}
    </section>
  )
}

type HeaderProps = Pick<Parameters<typeof Instance>[0], 'held' | 'target' | 'label' | 'room' | 'open' | 'foldable' | 'onFold'> & {
  editing: boolean
  own: boolean
  onEditList: () => void
}

function InstanceHeader({ held, target, label, room, open, foldable, onFold, editing, own, onEditList }: HeaderProps) {
  /* In front through a rule is standing whatever the list object says: the rule is what made it so. */
  const standing = held.through?.length ? 'standard' : standingOf(held.checklist)
  return (
    <div className={cn('flex items-start gap-1.5 px-2 py-1.5', room.snap && 'snap-start')}>
      {foldable ? (
        <Button
          type="button"
          variant="ghost"
          size="container"
          className="shrink-0 px-1"
          data-fold
          title={open ? 'Fold this list away' : 'Unfold this list'}
          onClick={onFold}
        >
          <span aria-hidden="true">{open ? '⌃' : '⌄'}</span>
          <span className="sr-only">{open ? 'Fold' : 'Unfold'}</span>
        </Button>
      ) : null}
      <div className="min-w-0 flex-1">
        <h2 className="break-words text-[0.8rem] font-semibold">{held.checklist.name}</h2>
        {/* The one line that says which target these ticks belong to. A label
            and never a sentence; `title` carries the kind for anybody who
            needs it, with its article from `targetNoun` and not from here. */}
        <p className="text-[0.65rem] leading-4 text-muted-foreground">
          {/* Standing or one-off, said first: the standing checklists are the person's expectations for the kind. */}
          <span className={cn('font-semibold', standing === 'standard' && 'text-foreground')} data-standing={standing}>
            {STANDING_WORD[standing]}
          </span>
          {' · '}
          <span data-label title={`Held against ${targetNoun(target)}.`}>
            {label}
          </span>
        </p>
      </div>
      <AnswerCount held={held} />
      <Button
        type="button"
        variant="ghost"
        size="container"
        className="shrink-0 px-1.5"
        data-edit={held.checklist.id}
        data-own={own ? (editing ? 'editing' : 'reading') : undefined}
        title={
          own
            ? editing
              ? 'Done: back to ticking these lines.'
              : 'Edit the lines just for this item: reword, drop, add. Their ticks are kept.'
            : 'Edit: the lines, and which types of item and roles this list applies to. Nothing there is ticked.'
        }
        onClick={onEditList}
      >
        {room.pageSwitch === 'named' ? (
          own && editing ? 'Done' : 'Edit'
        ) : (
          <>
            <span aria-hidden="true">{own && editing ? '✓' : '✎'}</span>
            <span className="sr-only">{own && editing ? 'Done' : 'Edit'}</span>
          </>
        )}
      </Button>
    </div>
  )
}

function AnswerCount({ held }: { held: Held }) {
  const counts = countRows(held.rows)
  return (
    <span className="shrink-0 text-right text-[0.7rem] tabular-nums">
      <span
        className={cn(
          held.total > 0 && counts.passed + counts.na === held.total && counts.failed === 0
            ? 'text-done'
            : 'text-muted-foreground',
        )}
        data-count
      >
        {counts.passed}/{held.total}
      </span>
      {/* Failed and not applicable are said in words beside the count and
          never folded into it: "3/4" with a failure in the fourth must not
          read as nearly done. */}
      {counts.failed || counts.na || counts.working || counts.blocked ? (
        <span className={cn('block', counts.failed ? 'text-failed' : 'text-muted-foreground')} data-count-more>
          {[
            counts.failed ? `${counts.failed} failed` : '',
            counts.blocked ? `${counts.blocked} blocked` : '',
            counts.working ? `${counts.working} working` : '',
            counts.na ? `${counts.na} n/a` : '',
          ].filter(Boolean).join(' · ')}
        </span>
      ) : null}
    </span>
  )
}

/**
 * An item's own lines, being edited: each line rewordable in place and
 * droppable with two presses, and a box for one more. The same writes the
 * edit page makes for a list, on the list that holds this item's own lines;
 * a reword keeps the line's ticks, and dropping the last line takes the list.
 */
function OwnLines({ held, onEdit, busy }: { held: Held; onEdit: (edit: Edit) => void; busy: boolean }) {
  const [typing, setTyping] = useState('')
  const list = held.checklist.id
  const add = () => {
    const text = typing.trim()
    if (!text) return
    setTyping('')
    onEdit({ op: 'add', id: list, text })
  }
  return (
    <div className="border-t" data-own-lines={list}>
      <ul>
        {held.rows.map((row) => (
          <OwnLine key={row.item.id} list={list} item={row.item} onEdit={onEdit} busy={busy} />
        ))}
      </ul>
      <div className="border-t pt-1.5">
        <AddLine label="Add a line just for this item" value={typing} onChange={setTyping} onAdd={add} busy={busy} />
      </div>
    </div>
  )
}

/** One of an item's own lines, being edited: press the words to reword them, × twice to drop it. */
function OwnLine({
  list,
  item,
  onEdit,
  busy,
}: {
  list: string
  item: Held['rows'][number]['item']
  onEdit: (edit: Edit) => void
  busy: boolean
}) {
  const [typing, setTyping] = useState<string | null>(null)
  const [arming, setArming] = useState(false)
  const reword = () => {
    const text = (typing ?? '').trim()
    setTyping(null)
    if (!text || text === item.text) return
    onEdit({ op: 'reword', id: list, item: item.id, text })
  }
  return (
    <li className="flex items-start gap-1.5 border-t px-2 py-1.5 first:border-t-0" data-own-line={item.id}>
      {typing === null ? (
        <button
          type="button"
          disabled={busy}
          data-reword={item.id}
          title="Press to reword this line"
          onClick={() => setTyping(item.text)}
          className="min-w-0 flex-1 break-words rounded text-left text-[0.8rem] leading-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {item.text}
        </button>
      ) : (
        <textarea
          aria-label="Reword this line"
          autoFocus
          rows={2}
          value={typing}
          onChange={(e) => setTyping(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setTyping(null)
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              reword()
            }
          }}
          onBlur={reword}
          className="min-w-0 flex-1 resize-y rounded border bg-background px-1.5 py-1 text-[0.75rem] leading-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      )}
      <Button
        type="button"
        variant="ghost"
        size="container"
        className="shrink-0 px-1"
        disabled={busy}
        data-drop={item.id}
        title={arming ? 'Press again to drop this line and its ticks' : 'Drop this line'}
        onClick={() => {
          if (!arming) {
            setArming(true)
            return
          }
          setArming(false)
          onEdit({ op: 'drop', id: list, item: item.id })
        }}
        onBlur={() => setArming(false)}
      >
        <span aria-hidden="true">×</span>
        <span className="sr-only">{arming ? 'Press again to drop' : 'Drop'}</span>
      </Button>
    </li>
  )
}
