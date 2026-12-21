import { useState } from 'react'

import { instanceKey } from 'kehikot-module-protocol'

import type { Edit, Outline, Placed, Target } from '@/store/ask.ts'
import { labelOf } from '../../list/scope.ts'
import { targetKey, targetNoun } from '../../list/targets.ts'
import { moduleLabels } from '../../list/aim.ts'

import { Button } from '@/components/ui/button.tsx'
import { Sheet } from '@/view/sheet.tsx'
import type { Room } from '@/view/room.ts'
import { cn } from '@/lib/utils.ts'

/**
 * What this list is held against, and the picker that changes it.
 *
 * One row that never folds away — the targets, or the fact that there are
 * none — and a press that opens the picker: inline where there is height for
 * it, over the frame where there is not, on the same rule the create box uses.
 */
export function Holding({
  list,
  targets,
  more,
  modules,
  kehikko,
  space,
  epic,
  selection,
  placed,
  outline,
  paperKnown,
  open,
  onOpen,
  onEdit,
  busy,
  room,
}: {
  list: string
  targets: { target: Target; done: number }[]
  /** Targets it is held against beyond the ones drawn. */
  more: number
  modules: string[]
  kehikko: { key?: string; name: string } | null
  space: readonly string[] | null
  epic: string | null
  selection: string[]
  placed: Placed | null
  outline: Outline | null
  paperKnown: boolean
  open: boolean
  onOpen: (want: boolean) => void
  onEdit: (edit: Edit) => void
  busy: boolean
  room: Room
}) {
  const [typing, setTyping] = useState('')
  const overlaid = room.compose === 'overlay'
  const keys = new Set(targets.map((one) => targetKey(one.target)))
  const isHeld = (target: Target) => keys.has(targetKey(target))

  /* One press either way, and which it is comes from the store's own answer:
     a held target is released, an unheld one is held. */
  const toggle = (target: Target) => onEdit({ op: isHeld(target) ? 'release' : 'hold', id: list, target })

  const type = () => {
    const ref = typing.trim()
    if (!ref) return
    setTyping('')
    onEdit({ op: 'hold', id: list, target: { kind: 'ref', ref } })
  }

  const picker = (
    <div className={cn('flex flex-col gap-1.5', !overlaid && 'mt-1')} data-picker>
      {selection.length ? (
        <div className="flex flex-col gap-0.5">
          <span className="text-[0.65rem] leading-4 text-muted-foreground">Selected on the canvas</span>
          <div className="flex flex-wrap gap-1">
            {selection.map((ref) => {
              const target: Target = { kind: 'ref', ref }
              const on = isHeld(target)
              return (
                <Button
                  key={ref}
                  type="button"
                  variant={on ? 'default' : 'outline'}
                  size="container"
                  disabled={busy}
                  data-pick-target={targetKey(target)}
                  data-held={on ? 'yes' : 'no'}
                  className="max-w-full"
                  title={on ? `Release ${ref}` : `Hold this list against ${ref}`}
                  onClick={() => toggle(target)}
                >
                  <span className="min-w-0 truncate">{ref}</span>
                </Button>
              )
            })}
          </div>
        </div>
      ) : null}

      {/* A module's container in this space, whatever kehikko shows it: its instance
          (protocol 2.133.0), for a list about how a module's work is run here. */}
      {space && modules.length ? (
        <div className="flex flex-col gap-0.5" data-pick-space={space.join('/')}>
          <span className="text-[0.65rem] leading-4 text-muted-foreground">
            In {space.length ? 'this space' : 'the project'}, whatever kehikko shows it
          </span>
          <div className="flex flex-wrap gap-1">
            {moduleLabels(modules).map(({ id, label }) => {
              const target: Target = { kind: 'instance', instance: instanceKey([...space], id) }
              const on = isHeld(target)
              return (
                <Button
                  key={id}
                  type="button"
                  variant={on ? 'default' : 'outline'}
                  size="container"
                  disabled={busy}
                  data-pick-target={targetKey(target)}
                  data-held={on ? 'yes' : 'no'}
                  className="max-w-full"
                  title={
                    on
                      ? `Release ${label} in ${space.length ? 'this space' : 'the project'}`
                      : `Hold this list against ${label} in ${space.length ? 'this space' : 'the project'}: it is in front whenever ${label} is here, whatever kehikko shows it`
                  }
                  onClick={() => toggle(target)}
                >
                  <span className="min-w-0 truncate">{label}</span>
                </Button>
              )
            })}
          </div>
        </div>
      ) : null}

      {epic ? (
        <Paper
          epic={epic}
          outline={outline}
          paperKnown={paperKnown}
          here={placed?.file ?? null}
          isHeld={isHeld}
          done={(target) => targets.find((one) => targetKey(one.target) === targetKey(target))?.done ?? null}
          onToggle={toggle}
          busy={busy}
        />
      ) : (
        <p className="text-[0.65rem] leading-4 text-muted-foreground" data-paper="no-epic">
          No epic is open here, so there is no paper to hold this against. A reference can still be typed below.
        </p>
      )}

      <div className="flex items-center gap-1">
        <input
          value={typing}
          onChange={(e) => setTyping(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              type()
            }
          }}
          placeholder="gh#105, !44, #12"
          aria-label="Hold this checklist against a reference"
          data-type-target
          className="min-w-0 flex-1 rounded border bg-background px-1.5 py-1 font-mono text-[0.75rem] leading-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button type="button" size="container" disabled={busy || !typing.trim()} onClick={type}>
          Hold
        </Button>
      </div>
    </div>
  )

  return (
    <div className="shrink-0 border-t bg-muted/40 px-2 py-1.5" data-holding={targets.length}>
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span className="shrink-0 text-[0.65rem] text-muted-foreground">Only for these items</span>
        <span className="min-w-0 flex-1" />
        <Button
          type="button"
          variant="ghost"
          size="container"
          data-switch
          title="Exceptions: hold this list against particular items by hand — the paper's files and headings, a reference, or a module on this kehikko — whatever type they are."
          onClick={() => onOpen(!open)}
        >
          {open && !overlaid ? 'done' : 'change'}
        </Button>
      </div>

      {targets.length ? (
        <ul className="mt-0.5 flex flex-wrap gap-1" data-targets>
          {targets.map(({ target, done }) => {
            const key = targetKey(target)
            return (
              <li key={key} className="max-w-full">
                <button
                  type="button"
                  disabled={busy}
                  data-release={key}
                  title={`Held against ${targetNoun(target)}. Press to release it; the ticks made there are kept.`}
                  onClick={() => onEdit({ op: 'release', id: list, target })}
                  className="flex max-w-full items-center gap-1 rounded border bg-background px-1.5 py-0.5 text-[0.7rem] leading-4 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                >
                  <span className="min-w-0 truncate">{labelOf(target, placed, outline, kehikko)}</span>
                  {done ? <span className="shrink-0 tabular-nums text-muted-foreground">{done}</span> : null}
                  <span aria-hidden="true" className="shrink-0 text-muted-foreground">
                    ×
                  </span>
                  <span className="sr-only">Release</span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
      {more ? (
        <p className="mt-0.5 text-[0.65rem] leading-4 text-muted-foreground" data-targets-more={more}>
          {`And ${more} more, held earlier. Every one is kept; View → Storage says what they take up.`}
        </p>
      ) : null}
      {targets.length ? null : (
        /* Never folds away at any size: it is the only thing explaining why a
           list somebody just made is not on the reading page. */
        <p className="mt-0.5 text-[0.65rem] leading-4 text-muted-foreground" data-targets="none">
          None. Besides the types and roles above, a list can be held for particular items by hand: a file, a heading, a reference or a module on this kehikko.
        </p>
      )}

      {open && !overlaid ? picker : null}
      {open && overlaid ? (
        <Sheet title="Only for these items" onClose={() => onOpen(false)}>
          {picker}
        </Sheet>
      ) : null}
    </div>
  )
}

/**
 * The paper: the whole of it, its files, and the headings in each.
 *
 * ## A row per file, rather than every target as a button
 *
 * The owner's thesis is seven files and about fifty headings. As a wrapping
 * strip of buttons that is fifty small boxes in a 220-pixel column, which is a
 * wall rather than a list. So the files are rows, one per line, and a file's
 * headings are behind the `⌄` on its own row.
 *
 * ## Which file is already open, and why it is not "the first one"
 *
 * The file the reader is standing in. That is the one they are likeliest to
 * want a heading out of, it is free, and it is not a guess about their intent,
 * it is a fact about where they are.
 *
 * ## Pressing a file holds the list against the file
 *
 * Not "expands it". `chapters/3_methods.tex` is itself a perfectly good target
 * — it is the middle rung of the ladder in `list/scope.ts` — and a row whose
 * only behaviour was to expand would make the file rung unreachable from the
 * one screen that lists the files.
 *
 * ## The count beside a row is ticks, and its absence is not zero
 *
 * A number is drawn only where this list actually has ticks against that
 * target, so the eye finds the ones that matter instead of reading fifty
 * zeroes. What is drawn on every held row is the mark, because which rows are
 * held is the fact this page exists to set.
 */
function Paper({
  epic,
  outline,
  paperKnown,
  here,
  isHeld,
  done,
  onToggle,
  busy,
}: {
  epic: string
  outline: Outline | null
  paperKnown: boolean
  /** The file the reader is standing in, whose headings start unfolded. */
  here: string | null
  isHeld: (target: Target) => boolean
  done: (target: Target) => number | null
  onToggle: (target: Target) => void
  busy: boolean
}) {
  const [shut, setShut] = useState<Record<string, boolean>>({})
  const paper = (section: string | null): Target => ({ kind: 'paper', epic, section })

  const row = paperRow(isHeld, done, onToggle, busy)

  return (
    <div className="flex flex-col" data-paper={outline ? outline.files.length : paperKnown ? 'none' : 'unknown'}>
      <span className="text-[0.65rem] leading-4 text-muted-foreground">In this paper</span>
      <ul className="rounded border">
        <li>{row(paper(null), 'the whole paper', { 'data-pick-paper': epic })}</li>
        {outline?.files.map((file) => {
          /* Open by default for the file the reader is in, shut for the rest,
             and the state records DEPARTURES from that rather than the truth —
             so walking into another chapter re-opens the right one without
             this component having to notice that it moved. */
          const open = shut[file.id] === undefined ? file.file === here : !shut[file.id]
          return (
            <li key={file.id} className="border-t">
              <div className="flex items-center gap-1">
                {row(paper(file.id), file.name, { 'data-pick-file': file.id, title: file.file })}
                {file.sections.length ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="container"
                    className="shrink-0 px-1"
                    data-open-file={open ? 'open' : 'shut'}
                    title={open ? `Hide the headings in ${file.name}` : `${file.sections.length} headings`}
                    onClick={() => setShut((was) => ({ ...was, [file.id]: open }))}
                  >
                    <span aria-hidden="true">{open ? '⌃' : '⌄'}</span>
                    <span className="sr-only">
                      {open ? `Hide the headings in ${file.name}` : `Show the headings in ${file.name}`}
                    </span>
                  </Button>
                ) : null}
              </div>
              {open && file.sections.length ? (
                <ul className="border-t bg-muted/30">
                  {file.sections.map((section) => (
                    <li key={section.id} className="flex">
                      {/* Indented by depth, capped at three steps: a
                          `\subparagraph` is seven levels down and seven indents
                          is half the column gone to whitespace. */}
                      {row(
                        paper(section.id),
                        section.title,
                        { 'data-pick-section': section.id },
                        Math.min(Math.max(section.level - 1, 0), 3),
                        true,
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          )
        })}
      </ul>
      {outline ? (
        outline.capped ? (
          <span className="text-[0.65rem] leading-4 text-muted-foreground">
            Only part of this paper was read. Anything missing can still be typed below.
          </span>
        ) : null
      ) : (
        <span className="text-[0.65rem] leading-4 text-muted-foreground">
          {paperKnown
            ? 'No files of this paper could be read from here.'
            : 'Open the paper in the paper module to pick its files and headings here.'}
        </span>
      )}
    </div>
  )
}

function paperRow(
  isHeld: (target: Target) => boolean,
  done: (target: Target) => number | null,
  onToggle: (target: Target) => void,
  busy: boolean,
) {
  return (target: Target, words: string, attrs: Record<string, string>, indent = 0, muted = false) => {
    const on = isHeld(target)
    const count = done(target)
    return (
      <button
        type="button"
        disabled={busy}
        {...attrs}
        data-held={on ? 'yes' : 'no'}
        title={on ? `Release ${words}` : `Hold this list against ${words}`}
        style={indent ? { paddingLeft: `${0.375 + indent * 0.5}rem` } : undefined}
        onClick={() => onToggle(target)}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-1 px-1.5 py-1 text-left text-[0.75rem] leading-4 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60',
          on ? 'font-semibold text-foreground' : muted ? 'text-muted-foreground' : undefined,
        )}
      >
        <span aria-hidden="true" className="w-3 shrink-0 text-[0.7rem]">
          {on ? '✓' : ''}
        </span>
        {/* Never truncated: the words at the top of a section are how somebody
            tells one from another. */}
        <span className="min-w-0 flex-1 break-words">{words}</span>
        {count === null ? null : <span className="shrink-0 text-[0.7rem] tabular-nums text-muted-foreground">{count}</span>}
        <span className="sr-only">{on ? 'held' : 'not held'}</span>
      </button>
    )
  }
}
