import { useState } from 'react'


import type { Edit, Held, Outline, Placed, Target } from '@/store/ask.ts'
import { moduleLabels, moduleNamed } from '../../list/aim.ts'

import { Button } from '@/components/ui/button.tsx'
import type { Room } from '@/view/room.ts'
import { cn } from '@/lib/utils.ts'

import { Holding } from './holding.tsx'
import { Applies } from './applies.tsx'
import { EditRow } from './edit-row.tsx'

/**
 * The edit page: everything that changes a list, including what it is held
 * against — and nothing that ticks it.
 *
 * ## Why what a list is held against lives HERE, and only here
 *
 * > "This part: `Reading main.tex / change / Nothing has been ticked … Hold it
 * > against what you are reading to start.` <-- Is supposed to be in the edit
 * > view of the checklist where you list the chapters and/or tex files that
 * > the checklist concerns. I dont want it to be able to change on the fly,
 * > only when I am in edit mode of that checklist."
 *
 * Which is the same split this page was already built on. An edit is a change
 * to the LIST — an item added is added for every target it is held against,
 * an item removed takes every tick on it with it — and what a list is ABOUT is
 * the most list-shaped fact there is. It is set here, deliberately, from the
 * paper's own files and headings and the canvas's selected references, and it
 * is written into the list in the project's file. The reading page reads it
 * and cannot change it. That is the whole of "I want that to stick".
 *
 * ## The picker, which is the target picker that used to be on the other page
 *
 * The same offer: the references the canvas has selected, the whole paper the
 * open epic is aimed at, the paper's files and the headings in each of them
 * (`file/outline.ts`, asked for when this page opens), and a box for typing a
 * reference — because a file nobody has written yet, or a target that is not a
 * document at all, must not be blocked by a picker. What changed is what a
 * press MEANS. It used to point the list at one target for the moment; now it
 * holds the list against one more target, for good, and pressing a held one
 * releases it. Every row says which it is.
 *
 * Holding is a claim that a piece of work owes what this list says, and it is
 * one press. Releasing is one press too, because it is safe: the ticks made
 * there stay in the file and come back when the target is held again — the
 * store says so in the sentence it answers with.
 *
 * ## When the paper cannot be listed
 *
 * The outline is found by climbing from the file the reader is in to the one
 * that declares `\documentclass`. A reader editing a list while an issue is
 * selected and no paper open has no such file, so the files cannot be offered
 * — the whole paper still can, from the epic alone, and so can any reference.
 * The line under the paper says what to do about it, which is to open the
 * paper. `src/app.tsx` keeps the last file the reader was in for the session,
 * so walking from a chapter to an issue and pressing Edit still offers the
 * chapters.
 *
 * ## Nothing here is ticked, and the row that used to name a target is gone
 *
 * Drawing a tick beside a line somebody is about to reword would suggest the
 * reword is scoped to one target, which it is not. The old target row named
 * the target in front; there is no target in front on this page — there is the
 * list of every target the list is held against, which is a different thing
 * and the right one.
 *
 * ## The box is at the top and it is always drawn
 *
 * A reader pressed `Edit` to change something, and putting the box behind a
 * second press would be asking them to say so twice. The targets come first
 * because a new list is held against nothing and is shown nowhere until it is
 * held against something — the fact this page exists to make settable.
 */
export function EditView({
  held,
  targets,
  heldTotal,
  modules = [],
  kehikko = null,
  space = null,
  epic,
  selection,
  placed,
  outline,
  paperKnown,
  onEdit,
  onDone,
  trouble,
  busy,
  room,
}: {
  held: Held
  /** The targets this list is held against, with how much is ticked on each: the most recent few hundred. */
  targets: { target: Target; done: number }[]
  /** How many it is held against in all; more than `targets` when there are many. There is no limit. */
  heldTotal?: number
  /** The other modules on this kehikko, by id: whose work this list can be said to be for. */
  modules?: string[]
  /** The kehikko this page is on: what a container's row is called by. */
  kehikko?: { key?: string; name: string } | null
  /** The space this container's instance is in (`[]` the project itself): where a list is held against a module's container. Null with none. */
  space?: readonly string[] | null
  /** The epic the canvas is on, whose paper the files below belong to. */
  epic: string | null
  /** The references the canvas has selected, offered as targets. */
  selection: string[]
  /** Where the reader's document is, for naming a section by its words. */
  placed: Placed | null
  /** The paper's files and headings, or null while unknown or unknowable. */
  outline: Outline | null
  /** Whether a file of the paper is known to find the outline from. */
  paperKnown: boolean
  onEdit: (edit: Edit) => void
  /** Back to where the reader came from. */
  onDone: () => void
  trouble: string | null
  busy: boolean
  room: Room
}) {
  /** Whether the target picker is showing. Held here so only one thing is. */
  const [picking, setPicking] = useState(false)
  return (
    <section
      /* `relative` is load-bearing and not decoration: every button on this page
         carries an `sr-only` label, `sr-only` is `position: absolute`, and an
         absolutely positioned box is clipped by an ancestor's `overflow` only if
         that ancestor is ALSO its containing block. Without this the label on
         the sixteenth item escaped the scroller and made the document taller
         than the frame. `overflow-hidden` is the other half of the pair.

         No `rounded-lg border bg-card`: the host draws the container, and a
         second frame inside it is a box in a box whose padding comes out of the
         list. */
      className={cn('relative overflow-hidden', room.pinned && 'flex min-h-0 flex-1 flex-col')}
      data-checklist={held.checklist.id}
      data-page="edit"
      data-room={room.pinned ? 'pinned' : 'flowing'}
    >
      <div className="flex shrink-0 items-center gap-1.5 px-2 py-1.5">
        <h2 className="min-w-0 flex-1 break-words text-[0.8rem] font-semibold">{held.checklist.name}</h2>
        <Button
          type="button"
          variant="ghost"
          size="container"
          className="shrink-0 px-1.5"
          data-done
          title="Done: back to what is in front of you."
          onClick={onDone}
        >
          {room.pageSwitch === 'named' ? (
            'Done'
          ) : (
            <>
              <span aria-hidden="true">{'✓'}</span>
              <span className="sr-only">Done</span>
            </>
          )}
        </Button>
      </div>

      <Applies list={held.checklist.id} stored={held.checklist.applies ?? []} epic={epic} onEdit={onEdit} busy={busy} />

      <Holding
        list={held.checklist.id}
        targets={targets.filter((one) => one.target.kind !== 'rule')}
        more={Math.max(0, (heldTotal ?? targets.length) - targets.length)}
        modules={modules}
        kehikko={kehikko}
        space={space}
        epic={epic}
        selection={selection}
        placed={placed}
        outline={outline}
        paperKnown={paperKnown}
        open={picking}
        onOpen={setPicking}
        onEdit={onEdit}
        busy={busy}
        room={room}
      />

      <ModuleChoice held={held} modules={modules} onEdit={onEdit} busy={busy} />
      <NewLine held={held} onEdit={onEdit} busy={busy} room={room} trouble={picking ? null : trouble} />
      <EditableLines held={held} onEdit={onEdit} busy={busy} room={room} />

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t bg-muted/40 px-2 py-1.5">
        <Forget id={held.checklist.id} name={held.checklist.name} busy={busy} onEdit={onEdit} />
      </div>
    </section>
  )
}

type LineProps = Pick<Parameters<typeof EditView>[0], 'held' | 'onEdit' | 'busy' | 'room'>

function ModuleChoice({ held, onEdit, busy, modules }: Omit<LineProps, 'room'> & { modules: string[] }) {
  /** The module this list is for, as one of `modules` spells it where one of them is meant, or `''`. */
  const forNow = held.checklist.for ? (moduleNamed(held.checklist.for, modules) ?? held.checklist.for) : ''
  /* Whose work the list is for. Every module's unless said; said, the list
      is in front only while that module's container is among the ones
      picked out, or while none is. Once here, for every target, and it
      ticks nothing. A module the list is already for stays offered when it
      is not on this kehikko, so opening the page cannot change it. Two
      modules of one name are told apart by their ids. */
  return (
    <label className="flex shrink-0 items-center gap-1 border-t px-2 py-1 text-[0.65rem] leading-4 text-muted-foreground">
      <span>For the work of</span>
      <select
        data-for={held.checklist.id}
        disabled={busy}
        value={forNow}
        onChange={(e) => onEdit({ op: 'for', id: held.checklist.id, module: e.target.value || null, present: modules })}
        className="min-w-0 rounded border bg-background px-1 py-px text-[0.65rem] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        <option value="">every module</option>
        {moduleLabels(forNow ? [...modules, forNow] : modules).map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  )
}

function NewLine({ held, onEdit, busy, room, trouble }: LineProps & { trouble: string | null }) {
  const [typing, setTyping] = useState('')

  const add = () => {
    const text = typing.trim()
    if (!text) return
    /* Cleared before the answer, and this is the one optimistic thing on the
       page. A refused add leaves the sentence in the refusal under the box, so
       nothing typed can be lost by clearing it, and a box that stayed full after
       a successful add is the fastest way to file the same item twice. */
    setTyping('')
    onEdit({ op: 'add', id: held.checklist.id, text })
  }

  return (
    <div className="flex shrink-0 flex-col gap-1 border-t bg-muted/40 px-2 py-1.5">
      <textarea
        id="add-item"
        aria-label="Add a line"
        rows={2}
        value={typing}
        onChange={(e) => setTyping(e.target.value)}
        onKeyDown={(e) => {
          /* Enter files it and shift-enter is a newline, which is the pair
             every message box on this machine already uses. */
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            add()
          }
        }}
        placeholder="What is still owed?"
        className="w-full resize-y rounded border bg-background px-1.5 py-1 text-[0.75rem] leading-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <Button type="button" size="container" disabled={busy || !typing.trim()} onClick={add}>
          Add
        </Button>
        {room.prose ? (
          <span className="min-w-0 flex-1 text-[0.65rem] leading-4 text-muted-foreground">
            An item belongs to the list, so it is added for every target this list is held against.
          </span>
        ) : null}
      </div>
      {trouble ? <p className="text-[0.7rem] leading-4 text-failed">{trouble}</p> : null}
      <Keying room={room} />
    </div>
  )
}

function EditableLines({ held, onEdit, busy, room }: LineProps) {
  return held.rows.length ? (
    <ul
      className={cn('border-t', room.pinned && 'min-h-0 flex-1 overflow-y-auto')}
      data-scroller={room.pinned ? 'edit' : undefined}
    >
      {held.rows.map((row, at) => (
        <EditRow
          key={row.item.id}
          list={held.checklist.id}
          item={row.item}
          at={at}
          last={at === held.rows.length - 1}
          onEdit={onEdit}
          busy={busy}
          room={room}
        />
      ))}
    </ul>
  ) : (
    <p
      className={cn(
        'border-t px-2 py-1.5 text-[0.7rem] leading-4 text-muted-foreground',
        room.pinned && 'min-h-0 flex-1',
      )}
    >
      Nothing on this list yet. The box above is where the first line goes.
    </p>
  )
}

/**
 * How ticks are keyed, said once, on the page where somebody is setting a list up.
 *
 * "Ticks belong to this list and one target together" is not a fact about the
 * moment — it is true of every target this list is held against, cannot change
 * while somebody looks at it, and is read ONCE, by whoever is deciding whether
 * one list or two is the right shape for the work. On the reading page it was a
 * paragraph of documentation standing on the items; here it sits beside the
 * targets it is about. Dropped in a container too narrow for prose, because it
 * is not the only thing explaining an inert screen.
 */
function Keying({ room }: { room: Room }) {
  if (!room.prose) return null
  return (
    <p className="text-[0.65rem] leading-4 text-muted-foreground" data-keying>
      Ticks belong to this list and one target together — the same list held against something else keeps its own.
    </p>
  )
}

/**
 * Removing the checklist, which takes two presses — and it used to be a
 * `window.confirm()`.
 *
 * The host frames this module with `allow-scripts allow-forms allow-popups
 * allow-same-origin` and no `allow-modals`. `confirm` returns `false` inside
 * that sandbox, the handler returns early, and the button does nothing at all
 * with nothing on screen saying why. So the second press is asked for IN the
 * row, where it can be seen, can be abandoned by not pressing again, and says
 * the same sentence the dialog used to. This is the one irreversible act here:
 * it takes every tick anybody ever made on this list, against every target.
 */
function Forget({
  id,
  name,
  busy,
  onEdit,
}: {
  id: string
  name: string
  busy: boolean
  onEdit: (edit: Edit) => void
}) {
  const [arming, setArming] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="container"
        disabled={busy}
        data-forget
        onClick={() => {
          if (!arming) {
            setArming(true)
            return
          }
          setArming(false)
          onEdit({ op: 'forget', id })
        }}
        onBlur={() => setArming(false)}
      >
        {arming ? 'Press again to remove it' : 'Remove this checklist'}
      </Button>
      {arming ? (
        <p className="w-full text-[0.7rem] leading-4 text-pending">
          Pressing again removes “{name}” for good, along with every tick made on it against every target. Nobody gets
          it back. To stop seeing it somewhere, release that target above instead.
        </p>
      ) : null}
    </>
  )
}
