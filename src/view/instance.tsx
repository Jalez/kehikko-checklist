import { useState } from 'react'

import type { Edit, Held } from '@/store/ask.ts'
import { targetKey, targetNoun, type Target } from '../../list/targets.ts'
import { evidenceOf } from '../../list/evidence.ts'
import { countRows, stateOf, type TickState } from '../../list/shapes.ts'
import { standingOf, STANDING_WORD } from '../../list/standing.ts'
import type { TrackerRow } from 'kehikot-module-protocol'

import { Button } from '@/components/ui/button.tsx'
import { FactLine, RefFacts, type Facts } from '@/view/facts.tsx'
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
  const counts = countRows(held.rows)
  /* An item's own lines are edited where they are: they belong to that item and to no list somebody named. */
  const own = Boolean(held.checklist.only)
  /* In front through a rule is standing whatever the list object says: the rule is what made it so. */
  const standing = held.through?.length ? 'standard' : standingOf(held.checklist)
  const [editing, setEditing] = useState(false)
  return (
    <section
      className="border-t first:border-t-0"
      data-instance={held.checklist.id}
      data-target={targetKey(target)}
      data-open={open ? 'yes' : 'no'}
    >
      {/* A snap area like the rows under it, so every list has a place the
          scroller can rest with its name at the top edge — not only its rows. */}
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
          onClick={() => (own ? setEditing(!editing) : onOpen(held.checklist.id))}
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

/** The states a row's small presses set: before an answer, then the answers other than passed (the row itself). */
const SET_STATES = ['working', 'blocked', 'failed', 'na'] as const
type SetState = (typeof SET_STATES)[number]

/** The shape of each state, so it is never told by colour alone. */
const MARKS: Record<TickState | 'unchecked', string> = { passed: '✓', failed: '✗', na: '–', working: '…', blocked: '‖', unchecked: '' }

/** The words of each state: `short` is drawn, `long` is what a screen reader hears. */
const WORDS: Record<TickState | 'unchecked', { short: string; long: string }> = {
  passed: { short: 'Passed', long: 'passed' },
  failed: { short: 'Failed', long: 'failed' },
  na: { short: 'N/A', long: 'not applicable' },
  working: { short: 'Working', long: 'being worked on' },
  blocked: { short: 'Blocked', long: 'blocked' },
  unchecked: { short: '', long: 'not checked' },
}

const MARK_STYLE: Record<TickState | 'unchecked', string> = {
  passed: 'border-done/40 text-done',
  failed: 'border-failed/50 text-failed',
  na: 'border-unknown/50 text-muted-foreground',
  working: 'border-working/60 text-working',
  blocked: 'border-blocked/60 text-blocked',
  unchecked: 'border-todo/50 text-todo',
}

/**
 * One item on the reading page, and the tick made on it FOR THIS TARGET.
 *
 * The whole row is the tick target, because a checkbox-sized target on a row
 * this narrow is a miss waiting to happen. Unticking is one press: this is a
 * line on somebody's own list and a tick taken back is a tick that can be made
 * again.
 *
 * ## There is no furniture on this row at any size, and there used to be a lot
 *
 * A mark, the words, and nothing else. The arrows and the × are on the edit
 * page, where they are the point rather than a cost. "Ticked by …" is not
 * drawn at any size:
 *
 * > "in checklist, information about what checklist items is and isn't written
 * > by Claude is not important information, get rid of it."
 *
 * The record did not go with the display — `by` and `viaMcp` are still
 * written on every tick, and the MCP door still answers an agent with
 * `… is ticked for <target>, by <name>`. What made an agent's tick safe was
 * never the badge under it; it was that the claim is reversible by the person
 * who can judge it, and that is a property of this row, which still has it.
 * `list/checklists.ts` says the same from the other side.
 */
function ItemRow({
  list,
  row,
  target,
  onEdit,
  busy,
  room,
  read,
}: {
  list: string
  row: Held['rows'][number]
  target: Target
  onEdit: (edit: Edit) => void
  busy: boolean
  room: Room
  /**
   * The tracker's reading of this row's ref, when the item names a fact and
   * the target is a ref; null otherwise. A tick made with a row in hand
   * carries what the item's fact said as the reader pressed.
   */
  read: { row: TrackerRow | null; refName: string; facts: Facts | null } | null
}) {
  const done = row.done
  const item = row.item
  const state = stateOf(done)
  const evidence = !done && item.fact && read?.row ? evidenceOf(read.row, item.fact) : null
  const send = (next: { done: boolean; state?: TickState }) =>
    onEdit({ op: 'tick', id: list, item: item.id, target, ...next, ...(next.done && evidence ? { evidence } : {}) })
  /* One press on a state already set takes it back; on any other, sets it. */
  const set = (which: SetState) => send(state === which ? { done: false } : { done: true, state: which })

  return (
    <li
      data-item={item.id}
      data-done={done ? 'yes' : 'no'}
      data-state={state}
      className={cn('border-t px-2 py-1.5 first:border-t-0', room.snap && 'snap-start')}
    >
      <button
        type="button"
        disabled={busy}
        aria-pressed={state === 'passed'}
        title={
          state === 'passed'
            ? 'Passed for this target. Press to take it back.'
            : 'Press when this is actually done here.'
        }
        onClick={() => send({ done: state !== 'passed' })}
        className="flex w-full min-w-0 items-start gap-1.5 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {/* The shape says the state without colour: a tick, a cross, a dash, an
            empty box. The word beside the line says it again. */}
        <span
          aria-hidden="true"
          data-mark
          className={cn(
            'mt-px inline-flex size-4 shrink-0 items-center justify-center rounded border text-[0.7rem] leading-none font-bold',
            MARK_STYLE[state],
          )}
        >
          {MARKS[state]}
        </span>
        {/* `min-w-0` and `break-words` together are what keep a 400-character
            item, or an unbroken URL somebody pasted, inside a 220px container.
            Never a Badge and never `truncate`: the text IS the item. */}
        <span
          className={cn(
            'min-w-0 flex-1 break-words text-left text-[0.8rem] leading-5',
            state === 'passed' && 'text-muted-foreground line-through decoration-1',
            state === 'na' && 'text-muted-foreground',
          )}
        >
          {item.text}
        </span>
        <span className="sr-only">{WORDS[state].long}</span>
      </button>

      {/* Set a different answer: failed, or not applicable. Small, always
          there, and each says its own name. Pressing the one that is on takes
          it back. */}
      <div className="mt-1 flex flex-wrap items-center gap-1 pl-[1.375rem]">
        {SET_STATES.map((which) => (
          <button
            key={which}
            type="button"
            disabled={busy}
            data-set={which}
            aria-pressed={state === which}
            title={state === which ? `Marked ${WORDS[which].short}. Press to take it back.` : `Mark this ${WORDS[which].short} for this target.`}
            onClick={() => set(which)}
            className={cn(
              'rounded border px-1 text-[0.65rem] leading-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60',
              state === which ? 'border-foreground/60 bg-accent font-semibold' : 'border-border text-muted-foreground',
            )}
          >
            <span aria-hidden="true">{MARKS[which]} </span>
            {WORDS[which].short}
          </button>
        ))}
        {state !== 'unchecked' && done ? (
          /* Who answered is not drawn on the row (the person asked for that); it is in the tooltip and the history. */
          <span className="text-[0.65rem] leading-4 text-muted-foreground" data-state-word title={`${WORDS[state].short} — ${done.by}, ${new Date(done.at).toLocaleString()}`}>
            {WORDS[state].short}
          </span>
        ) : null}
      </div>

      {/* The fact this line is checked against, as the tracker says it — read
          beside the press, never pressed by it. */}
      {item.fact && read ? (
        <FactLine fact={item.fact} done={done} row={read.row} refName={read.refName} facts={read.facts} />
      ) : null}

      {/* The note an agent left saying HOW it knows, which is content rather
          than provenance: a sentence somebody wrote about the work. */}
      {done?.note ? (
        <p className="mt-1 pl-[1.375rem] text-[0.7rem] leading-4 text-muted-foreground">{done.note}</p>
      ) : null}
    </li>
  )
}
