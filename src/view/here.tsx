import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import type { Edit, Held, Here, ItemInFront, RunItem } from '@/store/ask.ts'
import { labelOf, placeAmong, under } from '../../list/scope.ts'
import { targetKey, targetName, type Target } from '../../list/targets.ts'
import { clickedLine, nameOf, unpickLine } from '../../list/aim.ts'
import { NOTHING_PICKED, ruleName, type Angle, type ItemType, type Role } from '../../list/standing.ts'

import { Button } from '@/components/ui/button.tsx'
import { type Facts } from '@/view/facts.tsx'
import type { Room } from '@/view/room.ts'
import { cn } from '@/lib/utils.ts'

import { groups, ItemSection } from './item-section.tsx'
import { Instance } from './instance.tsx'

export { groups, concernsOf } from './item-section.tsx'
export { RunItems } from './run-items.tsx'

/**
 * The reading page: the checklists for the item somebody picked, from the
 * angle they want — and never a list of items to pick from.
 *
 * ## The sentence this page is
 *
 * > "The idea in the Checklist module is that you can create checklists
 * > specific to a type (issue, paper, MR, PR, task) + role (assignee,
 * > reviewer, etc.) combination across the project, while also being able to
 * > add instance-specific checklist items on top. I don't want to see a list of
 * > specific items to pick their checklist; it should always show the
 * > checklist(s) for an item we have picked, from the angle we want."
 *
 * So the page draws one SECTION per item picked on the canvas — the refs
 * somebody selected (or what the containers they picked out show), and the
 * paper when a reader is in it — and nothing for an item nobody picked. A
 * section says the angle in its first line ("As reviewer on !123"), then every
 * checklist that applies to the item from that angle (`list/standing.ts`),
 * every list held against it by hand, and last its own lines, "Only for !123".
 *
 * Each list is an instance — one checklist against one item, `inFront` in
 * `list/checklists.ts` decides which — with its name, its count, one short
 * line saying why it is here (which types × roles, or held by hand), and its
 * items, tickable. Nothing here changes what a list applies to: the one press
 * per instance leads to the edit page, which is where that lives. The item's
 * own lines are the exception, and are edited where they are, because they
 * belong to the item and to nothing else.
 *
 * ## The empty sentences
 *
 * - **Nothing picked**: one sentence, `NOTHING_PICKED`, and the way to manage
 *   the checklists in the strip below. No list of items, ever.
 * - **Nothing applies** to an item: said in its section, from its angle, with
 *   the two things to do about it — a checklist for that type and role, or a
 *   line just for that item.
 * - **The picks emptied it**: `why`, which names the picked-out containers.
 * - **The parts focus put it aside**: the protocol's sentence, in the section.
 *
 * ## Several roles, other angles
 *
 * Read automatically, an item is read from every role the person has on it,
 * and each list says through which role it is there. Lists that would apply
 * from a role outside the angle are not drawn; the section says which angles
 * have them and switches to one in a press.
 *
 * ## Zero, one, several
 *
 * Several lists are stacked, each foldable so a reader in a 300-pixel frame can
 * put one away while ticking another. The fold is session state and is
 * written down nowhere. Which of several start open is where the reader IS:
 * the lists on the rungs under their own place in the paper, and every list of
 * a picked ref; the rest of the paper's start folded, one line each with its
 * count.
 */
export function HereView({
  here,
  objective,
  items = [],
  focusAside = [],
  why = null,
  aside = null,
  onEdit,
  onOpen,
  onAll,
  trouble,
  footed = false,
  busy,
  room,
  facts = null,
  kehikko = null,
  clicked = null,
  onShowClicked,
  onAngle,
  onNewFor,
  onChoose,
  onAddFor,
  runs = {},
  onHideRun,
}: {
  /** What the server said is in front of the reader, or null before it has said anything. */
  here: Here | null
  /** The items picked, a section each, in order: each ref, then the paper. */
  items?: ItemInFront[]
  objective?: React.ReactNode
  /** The items (`ref:…`, `paper:…`) whose every list the parts focus put aside. */
  focusAside?: string[]
  /** Why the page is empty when the picks emptied it, or null when they did not. See `whyEmpty` in `list/aim.ts`. */
  why?: string | null
  /** What is said about lists put aside while others are drawn, or null: a hint on "Manage checklists", never a row. See `whyAside` in `list/aim.ts`. */
  aside?: string | null
  onEdit: (edit: Edit) => void
  /** Open one checklist's edit page. */
  onOpen: (id: string) => void
  /** Go to the screen that manages every checklist in the project. */
  onAll: () => void
  trouble: string | null
  /** The host draws the bottom bar (its footer): this page draws none of its own. */
  footed?: boolean
  busy: boolean
  room: Room
  /** What the host's tracker reading says about the refs in front, or null when there is none. See `facts.tsx`. */
  facts?: Facts | null
  /** The kehikko this page is on, whose name a list held against a container on it is labelled with. */
  kehikko?: { key?: string; name: string } | null
  /**
   * Refs somebody clicked that the picks set aside, and the picked-out
   * containers — `setAside` in `list/aim.ts` (Jalez/kehikko-checklist#32).
   */
  clicked?: { refs: string[]; picked: string[] } | null
  /** Show the clicked refs instead: this container's aim on everything. Resolves false when the host would not. */
  onShowClicked?: () => Promise<boolean>
  /** Read from another angle: what a section's "other angles" press does. */
  onAngle?: (angle: Angle) => void
  /** Make a checklist for this type of item and this role, and open it. */
  onNewFor?: (type: ItemType, role: Role) => void
  /** Make a list, or a starter adopted for it, the checklist every item of a type uses (the person's press). */
  onChoose?: (type: ItemType, id: string | null, starter?: string) => void
  /** Add a line for one item alone. */
  onAddFor?: (target: Target, text: string) => void
  /** The automatic "Tests pass" items per ref, from the run results modules published. See `list/runs.ts`. */
  runs?: Record<string, RunItem[]>
  /** Hide an automatic item, or show it again. */
  onHideRun?: (ref: string, label: string, hide: boolean) => void
}) {
  /* Which instances a person folded or unfolded, keyed by list and target, so
     the same list against two targets folds separately. Only what was pressed
     is kept: anything else is open or folded by where the reader is — see
     "Several" above — so a new instance arriving after a scroll needs nothing
     from this. */
  const [turned, setTurned] = useState<Record<string, boolean>>({})
  /* Whether the host refused to move the aim, so the line says where to move it by hand. Reset by a new click. */
  const [refused, setRefused] = useState(false)
  const clickedKey = clicked ? clicked.refs.join(' ') : ''
  useEffect(() => setRefused(false), [clickedKey])

  /*
   * Which instance was at the scroller's top edge, and how far below the edge it sat, kept
   * across a change in WHICH instances are drawn. WebKit does no scroll anchoring of its own, so a
   * list arriving above the reader's place moved what was in view, and a part picked or released
   * (the whole set changing) left the old offset in a different list, at a place nobody had been.
   * When the instance the reader was on is still drawn it is put back where it was; when the set
   * is another set altogether the reader starts at its top. Nothing is done while the same
   * instances are drawn, so a tick, a fold or a context repeating itself moves nothing.
   * `dev/scroll.probe.mjs` reads it (`PART`).
   */
  /* An item whose every list the parts focus put aside is not drawn: the host's bar shows the pick, and the
     page says nothing about it while there is a list to draw — and the protocol's one sentence (`why`) when
     there is none. */
  const sections = groups(here?.instances ?? [], items).filter((one) => one.instances.length > 0 || !focusAside.includes(one.key))
  const shownInOrder = sections.flatMap((section) => section.instances)
  const scroller = useRef<HTMLDivElement>(null)
  const anchor = useRef<{ key: string; offset: number } | null>(null)
  const drawn = useRef<string | null>(null)
  const keys = shownInOrder.map((held) => `${held.checklist.id}|${targetKey(held.target as Target)}`)
  const marked = keys.join('\n')
  const pinned = room.pinned
  const mark = () => {
    const root = scroller.current
    if (!root) return null
    const top = pinned ? root.getBoundingClientRect().top : 0
    const places = [...root.querySelectorAll('[data-instance]')]
    for (let at = 0; at < places.length; at += 1) {
      const box = places[at]!.getBoundingClientRect()
      if (box.bottom > top + 0.5) return { key: keys[at] ?? '', offset: box.top - top }
    }
    return null
  }
  /* Flowing, the document is the scroller and the element's own scroll event never fires. */
  const latest = useRef(mark)
  latest.current = mark
  useEffect(() => {
    const note = () => {
      anchor.current = latest.current()
    }
    window.addEventListener('scroll', note, { passive: true })
    return () => window.removeEventListener('scroll', note)
  }, [])
  useLayoutEffect(() => {
    const root = scroller.current
    const was = anchor.current
    if (root && was && drawn.current !== null && drawn.current !== marked) {
      const at = keys.indexOf(was.key)
      const place = at >= 0 ? root.querySelectorAll('[data-instance]')[at] : undefined
      if (place) {
        const top = pinned ? root.getBoundingClientRect().top : 0
        const delta = place.getBoundingClientRect().top - top - was.offset
        if (Math.abs(delta) >= 1) {
          if (pinned) root.scrollTop += delta
          else window.scrollBy(0, delta)
        }
      } else if (pinned) {
        root.scrollTop = 0
      }
    }
    drawn.current = marked
    anchor.current = mark()
  })

  /* Not read yet. `App` draws the shared cover for that — waiting for a host, loading, or this
     app's own server not answering — so there is nothing of this screen's to draw. */
  if (!here) return null

  const several = shownInOrder.length > 1
  /* Nothing picked, or the picks emptied the pane: one sentence, and no list of anything to pick. */
  const emptySaid = sections.length ? null : (why ?? NOTHING_PICKED)
  const emptyKind = why ? 'narrowed' : 'picked'

  return (
    <section
      /* `relative overflow-hidden`, and no card, for the reasons given at
         length in `edit.tsx`: an `sr-only` label escapes a scroller that is
         not its containing block, and the host already draws the container. */
      className={cn('relative overflow-hidden', room.pinned && 'flex min-h-0 flex-1 flex-col')}
      data-here={shownInOrder.length}
      data-room={room.pinned ? 'pinned' : 'flowing'}
    >
      {/* A click the picks set aside, said where the click was expected to land
          (Jalez/kehikko-checklist#32): whether or not the picked containers have
          lists, and above them, because it is about what is NOT drawn. */}
      {clicked ? (
        <div className="flex shrink-0 flex-wrap items-center gap-1 border-b px-2 py-1.5 text-[0.7rem] leading-4" data-clicked={clicked.refs.join(' ')}>
          <span className="min-w-0 basis-full text-muted-foreground">{clickedLine(clicked)}</span>
          {onShowClicked ? (
            <Button
              type="button"
              variant="outline"
              size="container"
              data-show-clicked
              title="Show everything on this kehikko, whatever is picked out: this container's aim filter."
              onClick={() => {
                void onShowClicked().then((ok) => setRefused(!ok))
              }}
            >
              {`Show ${clicked.refs.length === 1 ? clicked.refs[0] : 'them'} instead`}
            </Button>
          ) : null}
          <span className="min-w-0 basis-full text-muted-foreground" data-unpick>
            {unpickLine(clicked.picked)}
          </span>
          {refused ? (
            <span className="min-w-0 basis-full text-muted-foreground" data-aim-refused>
              The host did not move it: choose “everything on this kehikko” under aim in this container’s header.
            </span>
          ) : null}
        </div>
      ) : null}

      {!sections.length && objective}
      {sections.length ? (
        <div
          /* `before:` is a snap area of no height at the very start, so the
             top of the scroller is a place it can rest. With only the rows
             snapping, the first snap position was the first ROW, 48 pixels
             down, and WebKit would not rest above it: the first list's name,
             label and Edit press could not be scrolled back to (issue #16;
             `dev/scroll.probe.mjs` reads it). It is the scroller's own and not
             the first header's, so a list arriving above the first one — a
             part picked — is drawn at the top instead of being scrolled past. */
          className={cn(
            room.pinned && 'min-h-0 flex-1 overflow-y-auto',
            room.snap && "snap-y snap-proximity before:block before:h-0 before:snap-start before:content-['']",
          )}
          data-scroller={room.pinned ? 'instances' : undefined}
          ref={scroller}
          onScroll={() => {
            anchor.current = mark()
          }}
        >
          {objective}
          {sections.map((section) => (
            <ItemSection
              key={section.key}
              section={section}
              undecided={(here.undecided ?? []).filter((row) => section.item?.target.kind === 'ref' && row.ref === section.item.target.ref)}
              onAngle={onAngle}
              onNewFor={onNewFor}
              onChoose={onChoose}
              onAddFor={onAddFor}
              busy={busy}
              snap={room.snap}
              runs={section.item?.target.kind === 'ref' ? (runs[section.item.target.ref] ?? []) : []}
              onHideRun={onHideRun}
              level={room.level}
              layout={room.glance}
              facts={facts}
            >
              {section.instances.map((held) => {
                const target = held.target as Target
                const key = `${held.checklist.id}|${targetKey(target)}`
                const open = !several || (turned[key] ?? (target.kind === 'ref' || under(target, here.placed)))
                return (
                  <Instance
                    key={key}
                    held={held}
                    target={target}
                    label={labelFor(held, target, here, kehikko)}
                    open={open}
                    foldable={several}
                    onFold={() => setTurned((was) => ({ ...was, [key]: !open }))}
                    onEdit={onEdit}
                    onOpen={onOpen}
                    busy={busy}
                    room={room}
                    facts={facts}
                  />
                )
              })}
            </ItemSection>
          ))}
        </div>
      ) : emptySaid ? (
        <p
          className={cn('px-2 py-1.5 text-[0.7rem] leading-4 text-muted-foreground', room.pinned && 'min-h-0 flex-1')}
          data-none={emptyKind}
        >
          {emptySaid}
        </p>
      ) : null}

      {trouble && !footed ? (
        <p className="shrink-0 border-t px-2 py-1.5 text-[0.7rem] leading-4 text-failed">{trouble}</p>
      ) : null}

      {footed ? null : (
      <div className="flex shrink-0 items-center gap-1.5 border-t bg-muted/40 px-2 py-1.5">
        {/* Lists put aside for another module's work get no line of their own: a row about what is
            not drawn costs the room the drawn lists need. What says it is the hint on the control
            that leads to every list, which is there anyway and is where the remedy is. */}
        <Button
          type="button"
          variant="ghost"
          size="container"
          data-all
          data-aside={aside && shownInOrder.length ? '' : undefined}
          title={aside && shownInOrder.length ? aside : undefined}
          onClick={onAll}
        >
          Manage checklists
        </Button>
      </div>
      )}
    </section>
  )
}

/** What an instance says it is: which types × roles it applies by, held by hand, or a place in the paper. */
function labelFor(held: Held, target: Target, here: Here, kehikko: { key?: string; name: string } | null): string {
  const whose = held.checklist.for ? ` · for ${nameOf(held.checklist.for)}` : ''
  if (held.checklist.only) return `lines just for ${targetName(target)}`
  if (held.through?.length) {
    return held.through.map((rule) => (rule.kind === 'rule' ? ruleName(rule) : targetName(rule))).join('; ') + whose
  }
  if (target.kind === 'ref') return `held for ${target.ref}${whose}`
  return labelOf(target, placeAmong(target, here.positions) ?? here.placed, null, kehikko) + whose
}
