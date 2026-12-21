import { useState } from 'react'


import type { Edit, Held } from '@/store/ask.ts'
import { FACT_NAMES, FACTS, type Fact } from '../../list/evidence.ts'

import { Button } from '@/components/ui/button.tsx'
import type { Room } from '@/view/room.ts'
import { cn } from '@/lib/utils.ts'

/**
 * One item on the edit page: its words, and the three things that can be done to
 * them.
 *
 * ## The text is the reword control, so rewording costs no button
 *
 * Pressing the line turns it into a box holding exactly what was there. Escape
 * abandons it and leaves the line as it was, Enter files it, and shift-Enter is
 * a newline — the same pair as every other box in this module. A reword to the
 * same words, or to nothing at all, is dropped rather than sent: an empty item
 * is a row nobody can read and the store would refuse it anyway.
 *
 * ## `room.controls` decides where the arrows sit, and never whether
 *
 * `beside` above 360 pixels, `under` below it — the measurement in
 * `src/view/room.ts`. Nothing here is ever behind a press: this is the page
 * whose job they are.
 */
export function EditRow({
  list,
  item,
  at,
  last,
  onEdit,
  busy,
  room,
}: {
  list: string
  item: Held['rows'][number]['item']
  at: number
  last: boolean
  onEdit: (edit: Edit) => void
  busy: boolean
  room: Room
}) {
  const [arming, setArming] = useState(false)
  const [typing, setTyping] = useState<string | null>(null)

  const reword = () => {
    const text = (typing ?? '').trim()
    setTyping(null)
    if (!text || text === item.text) return
    onEdit({ op: 'reword', id: list, item: item.id, text })
  }

  return (
    <li data-item={item.id} className="border-t px-2 py-1.5 first:border-t-0">
      <div className={cn('flex gap-1.5', room.controls === 'beside' ? 'items-start' : 'flex-col')}>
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
            rows={3}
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
        <RowControls
          list={list}
          item={item}
          at={at}
          last={last}
          onEdit={onEdit}
          busy={busy}
          arming={arming}
          setArming={setArming}
        />
      </div>

      {/* Which tracker fact is this line's evidence, where the list is held
          against an issue or a change. Said once here, for every target; the
          reading page shows the fact beside the line and keeps what it said
          on a tick. Choosing one ticks nothing. */}
      <EvidenceChoice list={list} item={item} busy={busy} onEdit={onEdit} />

      {arming ? (
        <p className="mt-1 text-[0.7rem] leading-4 text-pending">
          Press × again to take this off the list for good, along with every tick on it against every target. Ticking
          is what you want if it is done; this is for a line that turned out not to be owed.
        </p>
      ) : null}
    </li>
  )
}

type ControlProps = Omit<Parameters<typeof EditRow>[0], 'room'> & {
  arming: boolean
  setArming: (armed: boolean) => void
}

function RowControls({ list, item, at, last, onEdit, busy, arming, setArming }: ControlProps) {
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      <Button
        type="button"
        variant="ghost"
        size="container"
        className="px-1"
        disabled={busy || at === 0}
        title="Move up"
        onClick={() => onEdit({ op: 'move', id: list, item: item.id, to: at - 1 })}
      >
        <span aria-hidden="true">↑</span>
        <span className="sr-only">Move up</span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="container"
        className="px-1"
        disabled={busy || last}
        title="Move down"
        onClick={() => onEdit({ op: 'move', id: list, item: item.id, to: at + 1 })}
      >
        <span aria-hidden="true">↓</span>
        <span className="sr-only">Move down</span>
      </Button>
      {/* Two presses, for the reason set out above `Forget`. */}
      <Button
        type="button"
        variant="ghost"
        size="container"
        className="px-1"
        disabled={busy}
        title={arming ? 'Press again to take this off the list' : 'Take this off the list'}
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
        <span className="sr-only">{arming ? 'Press again to remove' : 'Remove'}</span>
      </Button>
    </span>
  )
}

function EvidenceChoice({ list, item, busy, onEdit }: Pick<ControlProps, 'list' | 'item' | 'busy' | 'onEdit'>) {
  return (
    <label className="mt-1 flex items-center gap-1 text-[0.65rem] leading-4 text-muted-foreground">
      <span>Tracker evidence</span>
      <select
        data-cite={item.id}
        disabled={busy}
        value={item.fact ?? ''}
        onChange={(e) =>
          onEdit({ op: 'cite', id: list, item: item.id, fact: e.target.value ? (e.target.value as Fact) : null })
        }
        className="min-w-0 rounded border bg-background px-1 py-px text-[0.65rem] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        <option value="">none</option>
        {FACTS.map((fact) => (
          <option key={fact} value={fact}>
            {FACT_NAMES[fact]}
          </option>
        ))}
      </select>
    </label>
  )
}
