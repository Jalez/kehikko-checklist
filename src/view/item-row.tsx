import type { Edit, Held } from '@/store/ask.ts'
import { type Target } from '../../list/targets.ts'
import { evidenceOf } from '../../list/evidence.ts'
import { stateOf, type TickState } from '../../list/shapes.ts'
import type { TrackerRow } from 'kehikot-module-protocol'

import { FactLine, type Facts } from '@/view/facts.tsx'
import type { Room } from '@/view/room.ts'
import { cn } from '@/lib/utils.ts'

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
export function ItemRow({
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
      <PassButton state={state} text={item.text} busy={busy} toggle={() => send({ done: state !== 'passed' })} />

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

function PassButton({ state, text, busy, toggle }: {
  state: ReturnType<typeof stateOf>
  text: string
  busy: boolean
  toggle: () => void
}) {
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={state === 'passed'}
      title={
        state === 'passed'
          ? 'Passed for this target. Press to take it back.'
          : 'Press when this is actually done here.'
      }
      onClick={toggle}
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
        {text}
      </span>
      <span className="sr-only">{WORDS[state].long}</span>
    </button>
  )
}
