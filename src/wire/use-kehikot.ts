import { useCallback, useEffect, useMemo, useRef } from 'react'

import { LIMITS, contentStamp, dispositionSchema, projectPickResult, spaceIdsOf, trackerReadingResult, type Disposition, type TrackerReading } from 'kehikot-module-protocol'
import { PERSON_ANSWERS_WITHIN_MS } from 'kehikot-module-protocol/client'
import { useHost, useKept, type Host } from 'kehikot-module-protocol/client/react'

import { USABLE_TYPES } from '../../list/standing.ts'
import { openerOf } from '../lib/links.ts'
import { hideTip } from '../lib/one-tip.ts'
import { pump } from './emit.ts'
import { CHOOSE, PICK } from './header.ts'
import { flattenParts } from '../../list/focus.ts'

import type { GotoHandler, Kehikot, PressHandler } from './host-types.ts'
export type { Where, Kehikko, Kehikot, PressHandler, GotoHandler } from './host-types.ts'

/**
 * The bridge, as one React value: the protocol's `useHost`, and this module's own on top of it.
 *
 * ## What is underneath now
 *
 * The connection, the grace before deciding nobody is there, the theme on `<html>` (both classes
 * spelled, which with `index.css` is also the `color-scheme` the browser's own chrome follows),
 * and a stable `request` are `kehikot-module-protocol/client/react`. This file used to do all of
 * that by hand; see the protocol's docs/module-plumbing.md.
 *
 * ## What stays here, and why
 *
 * - **Every field of the context as a validated STRING.** A context arrives after every change
 *   anywhere on the canvas, as fresh objects each time, and this page's reads depend on what it
 *   says. A string is compared by value, so an effect that depends on one runs when the canvas
 *   moved and not when it merely spoke: the passage, the containers, the filter choice, the
 *   tracker's signal, the dispositions and the parts (`flattenParts` / `readParts`) are each
 *   flattened here, once, from the context `useHost` hands over.
 * - **The announcements pump** (`wire/emit.ts`): what an agent did over this app's MCP door,
 *   emitted to the host as events, through the hook's `request`.
 * - **What this page asks the host**: `projects.pick` for an import, and `tracker.get` for what
 *   the trackers say about the refs the lists are held against — to be drawn beside them and kept
 *   on a tick as evidence, never to tick anything (Jalez/kehikko-checklist#1).
 *
 * One thing is kept with the host: this kehikko's own choice of checklist per type
 * (`kehikkoChoices`, protocol 2.51.0 `useKept`, per container). What is in front of a reader is
 * still decided by what they picked (`list/one.ts`) and never remembered.
 */

/** The marks back out of `Kehikot.marks`, each parsed; a row that does not parse is left out. */
export function marksOf(marks: string): Disposition[] {
  if (!marks) return []
  try {
    const parsed: unknown = JSON.parse(marks)
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((one) => {
      const read = dispositionSchema.safeParse(one)
      return read.success ? [read.data] : []
    })
  } catch {
    return []
  }
}

/* The kept view (protocol 2.70.0) keeps the page switch. Not the pickers: which checklist is in front and each
   type's choice follow what is in front and what was chosen, and a press back would write a choice. */
const KEEP_EXCEPT = [PICK, CHOOSE.HERE, ...USABLE_TYPES.map((type) => `${CHOOSE.PREFIX}${type}`)]

export function useKehikot(id: string, onGoto: GotoHandler, onDoor?: () => void, onPress?: PressHandler): Kehikot {
  /* Through a ref, so the handler the host calls is always the page's latest, and the
     connection is not re-made when the page's view changes. */
  const pressed = useRef(onPress)
  pressed.current = onPress
  const press = useCallback<PressHandler>((one) => pressed.current?.(one) ?? 'This page is not ready for that yet.', [])
  const host = useHost(id, { onGoto, onPress: press }, { reloadWhenStale: false, keepView: { except: KEEP_EXCEPT } })
  /* Off screen (`kehikot.visible` false): no chart tooltip is left standing for when it comes back. */
  useEffect(() => {
    if (!host.visible) hideTip()
  }, [host.visible])
  const hostOpens = host.openAddress
  const hostAnswers = host.answers
  const openAddress = useMemo(() => openerOf({ answers: hostAnswers, openAddress: hostOpens }), [hostAnswers, hostOpens])
  const { where, context, epic, projectPath, project, kehikko, selection, request, resize, filters, header, footer, drawsFooter, ready, loading } = host
  /* This kehikko's choice of checklist per type: kept by the host for this container, never in the browser. */
  const [keptChoices, setKeptChoices] = useKept<Record<string, string>>(host, 'choices', {}, (value) => typeof value === 'object' && value !== null && !Array.isArray(value))
  const kehikkoChoices = flattenChoice(keptChoices)
  const spaceSaid = projectPath ? (context?.instance ? [...context.instance.space] : spaceIdsOf(context?.space ?? null)).join('/') : null
  const space = useMemo(() => (spaceSaid === null ? null : spaceSaid === '' ? [] : spaceSaid.split('/')), [spaceSaid])
  const keepChoices = useCallback((next: Record<string, string>) => setKeptChoices(next), [setKeptChoices])

  useAnnouncements(request, epic, onDoor)
  const details = useContextDetails(context, id)
  const actions = useHostActions(request)

  return useMemo(
    () => ({
      where,
      epic,
      projectPath,
      project,
      kehikko,
      space,
      selection,
      objectiveRequest: host.visible && hostAnswers?.includes('objective.control') && hostAnswers.includes('objective.status') ? request : null,
      ...details,
      resize,
      filters,
      ...actions,
      header,
      footer,
      ready,
      loading,
      drawsFooter,
      openAddress,
      kehikkoChoices,
      keepChoices,
    }),
    [
      where,
      epic,
      projectPath,
      project,
      kehikko,
      space,
      selection,
      host.visible,
      hostAnswers,
      request,
      details,
      resize,
      filters,
      actions,
      header,
      footer,
      ready,
      loading,
      drawsFooter,
      openAddress,
      kehikkoChoices,
      keepChoices,
    ],
  )
}

function useAnnouncements(request: Host['request'], epic: string | null, onDoor?: () => void) {
  /* The doorbell, read through a ref so the pump below is started once and always rings the newest one. */
  const door = useRef(onDoor)
  door.current = onDoor

  /* The epic the canvas is on, for the pump: an announcement that names none of its own is filed
     under this one, and it is read at the moment of emitting rather than captured at mount. */
  const standingOn = useRef<string | null>(null)
  standingOn.current = epic

  /*
   * The pump: this app's own outbox, told over one held stream and emitted to the host as events.
   * Started once for the life of the page and stopped with it. `request` is the hook's and is stable; with nothing greeting
   * the page it refuses, which the pump reports and does not retry.
   */
  useEffect(
    () =>
      pump(
        (method, params) => request(method, params),
        () => standingOn.current,
        () => door.current?.(),
      ),
    [request],
  )
}

function useContextDetails(context: Host['context'], id: string) {
  /* Each of these is a string, so what depends on it moves when the canvas moved. See the essay at the top. */
  const here = context?.passage ?? null
  const passage =
    here && typeof here.path === 'string' && here.path ? [here.path, here.page ?? '', here.from ?? '', here.to ?? ''].join('\t') : ''
  const containers = useMemo(() => flattenContainers(context?.containers), [context])
  const chosen = useMemo(() => flattenChoice(context?.filters), [context])
  const signal = (typeof context?.tracker === 'object' && context.tracker !== null ? context.tracker : {}) as {
    at?: unknown
    refreshing?: unknown
  }
  const trackerAt = typeof signal.at === 'string' ? signal.at : ''
  const trackerReading = signal.refreshing === true
  const marks = useMemo(
    () => (Array.isArray(context?.dispositions) && context.dispositions.length ? JSON.stringify(context.dispositions) : ''),
    [context],
  )
  /* The parts of the epic, on every context: moving to another epic sends that epic's parts with
     nothing picked in the same message, and a page that kept the last epic's focus would go on
     hiding lists for it. */
  const parts = useMemo(() => flattenParts(context?.parts), [context])
  const content = useMemo(() => {
    const said = Array.isArray(context?.content) ? context.content : []
    return contentStamp(said, { sources: [...new Set(said.map((one) => one.source))] })
  }, [context])
  const written = useMemo(() => contentStamp(Array.isArray(context?.content) ? context.content : [], { sources: [id] }), [context, id])

  return useMemo(
    () => ({ passage, containers, chosen, trackerAt, trackerReading, marks, parts, content, written }),
    [passage, containers, chosen, trackerAt, trackerReading, marks, parts, content, written],
  )
}

function useHostActions(request: Host['request']) {
  const pickProject = useCallback(async (): Promise<{ path: string; name: string } | null> => {
    try {
      const answered = await request('projects.pick', {}, { within: PERSON_ANSWERS_WITHIN_MS })
      const read = projectPickResult.safeParse(answered)
      if (!read.success || read.data.outcome !== 'picked' || !read.data.project) return null
      return { path: read.data.project.path, name: read.data.project.name }
    } catch {
      return null
    }
  }, [request])

  /* See `readTracker` above. Bounded to what one ask may name; the page asks
     for the refs its lists are held against, which is rarely more than a few. */
  const readTracker = useCallback(
    async (refs: readonly string[]): Promise<TrackerReading | null> => {
      if (!refs.length) return null
      try {
        const answered = await request('tracker.get', { refs: refs.slice(0, LIMITS.TRACKER_ASK), detail: 'detail' })
        const read = trackerReadingResult.safeParse(answered)
        return read.success ? read.data : null
      } catch {
        return null
      }
    },
    [request],
  )

  const readSummary = useCallback(
    async (scope: { refs: readonly string[] } | { epic: string }): Promise<TrackerReading | null> => {
      if ('refs' in scope && !scope.refs.length) return null
      const params = 'refs' in scope ? { refs: scope.refs.slice(0, LIMITS.TRACKER_ASK) } : { epic: scope.epic }
      try {
        const answered = await request('tracker.get', params)
        const read = trackerReadingResult.safeParse(answered)
        return read.success ? read.data : null
      } catch {
        return null
      }
    },
    [request],
  )

  const choose = useCallback(
    async (choice: Record<string, string>): Promise<boolean> => {
      try {
        const answered: unknown = await request('filters.set', { filters: choice })
        /* The answer is unspecified by the protocol beyond "what it settled on": the choice itself, or
           one under `filters`. One that names another value for a group asked about is a no — a group on
           its resting option is left out, which is a yes; anything else is taken at its word, and the
           next context says what is true either way. */
        const box = answered && typeof answered === 'object' ? (answered as Record<string, unknown>) : {}
        const settled = box.filters && typeof box.filters === 'object' ? (box.filters as Record<string, unknown>) : box
        return Object.entries(choice).every(([group, value]) => typeof settled[group] !== 'string' || settled[group] === value)
      } catch {
        return false
      }
    },
    [request],
  )

  const readProject = useCallback(async (): Promise<TrackerReading | null> => {
    try {
      const answered = await request('tracker.get', { project: true })
      const read = trackerReadingResult.safeParse(answered)
      return read.success ? read.data : null
    } catch {
      return null
    }
  }, [request])

  return useMemo(
    () => ({ pickProject, readTracker, readProject, readSummary, choose }),
    [pickProject, readTracker, readProject, readSummary, choose],
  )
}

/**
 * The host's containers as one string, or `''`.
 *
 * Only what this page reads survives the flattening: the module, the flag,
 * the refs, and each document as the same tab-separated four fields the
 * passage travels as. The quote is dropped here as it is for the passage, and
 * for the same reason — this page never re-anchors anything by its words.
 */
function flattenContainers(value: unknown): string {
  if (!Array.isArray(value) || value.length === 0) return ''
  const rows = value.flatMap((one) => {
    if (typeof one !== 'object' || one === null) return []
    const row = one as { module?: unknown; selected?: unknown; showing?: unknown }
    if (typeof row.module !== 'string' || !row.module) return []
    const showing = (typeof row.showing === 'object' && row.showing !== null ? row.showing : {}) as {
      refs?: unknown
      documents?: unknown
    }
    const refs = Array.isArray(showing.refs) ? showing.refs.filter((r): r is string => typeof r === 'string') : []
    const documents = Array.isArray(showing.documents)
      ? showing.documents.flatMap((d) => {
          const doc = d as { path?: unknown; page?: unknown; from?: unknown; to?: unknown } | null
          if (!doc || typeof doc.path !== 'string' || !doc.path) return []
          return [[doc.path, doc.page ?? '', doc.from ?? '', doc.to ?? ''].join('\t')]
        })
      : []
    return [{ module: row.module, selected: row.selected === true, refs, documents }]
  })
  return rows.length ? JSON.stringify(rows) : ''
}

/** The choice as one string with its keys in a fixed order, so equal choices compare equal. */
function flattenChoice(value: unknown): string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return ''
  const entries = Object.entries(value as Record<string, unknown>)
    .filter((pair): pair is [string, string] => typeof pair[1] === 'string')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return entries.length ? JSON.stringify(Object.fromEntries(entries)) : ''
}
