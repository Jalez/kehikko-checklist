import { createHash } from 'node:crypto'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { Book, bucketOf, groupOf, serialise, speaks } from './book.ts'
import { type Entry, type List } from './shapes.ts'
import { throughStanding } from './standing.ts'

export const DAY = 86_400_000

/** An issue or change the tracker says is closed or merged, and when, from the host's shared reading. */
export interface Finished {
  ref: string
  /** When it was merged or closed, or null when the reading did not say. */
  at: string | null
}


export const SCOPES = ['released', 'finished', 'lists'] as const
export type Scope = (typeof SCOPES)[number]

export interface Rule {
  /**
   * `released`: the kept ticks of released targets with no activity since the cutoff.
   * `finished`: targets whose issue or change was finished before the cutoff — released, and their ticks removed.
   * `lists`: whole checklists with no activity since the cutoff.
   */
  scope: Scope
  days: number
}

export interface PlanRow {
  id: string
  name: string
  /** The whole list goes. */
  whole: boolean
  targets: number
  ticks: number
  bytes: number
}

export interface Plan {
  rule: Rule
  cutoff: string
  rows: PlanRow[]
  lists: number
  targets: number
  ticks: number
  /** Bytes the folder shrinks by, before any backup is written. */
  frees: number
  /** What exactly would be removed, as a digest: a purge is refused when the folder no longer plans the same. */
  digest: string
}

/** A refusal with its sentence, or the value. */
export type Said<T> = { ok: true; value: T } | { ok: false; error: string }

/* ------------------------------------------------------------------ *
 * Measuring
 * ------------------------------------------------------------------ */

export function sizeOf(path: string): number {
  if (!existsSync(path)) return 0
  const stat = statSync(path)
  if (!stat.isDirectory()) return stat.size
  return readdirSync(path).reduce((sum, name) => sum + sizeOf(join(path, name)), 0)
}

export function latest(...times: (string | undefined | null)[]): string | null {
  let best: string | null = null
  for (const one of times) if (one && (best === null || one > best)) best = one
  return best
}

/** The last thing that happened to one target of a list. */
export function lastOf(entry: Entry): string | null {
  return latest(entry.since, entry.released, ...Object.values(entry.ticks ?? {}).map((tick) => tick.at))
}

/** A list's own entry in `lists.json`, in bytes — its share of that file. */
export function defBytes(list: List): number {
  return Buffer.byteLength(JSON.stringify(list))
}

export function finishedRefs(finished: readonly Finished[] | null): Map<string, string | null> | null {
  return finished ? new Map(finished.map((one) => [one.ref, one.at])) : null
}

export function refOf(key: string): string | null {
  return key.startsWith('ref:') ? key.slice(4) : null
}

/** Open, or the sentence for why not. */
/* ------------------------------------------------------------------ *
 * Planning a purge
 * ------------------------------------------------------------------ */

/** What one purge would take out, before anything is taken. */
interface Taking {
  plan: Plan
  /** Whole lists. */
  whole: string[]
  /** Entries, per list. */
  entries: Map<string, string[]>
}

export function readRule(rule: Rule): Said<Rule> {
  if (!SCOPES.includes(rule.scope)) {
    return { ok: false, error: `there is no "${String(rule.scope)}" to purge — it is ${SCOPES.join(', ')}.` }
  }
  if (!Number.isFinite(rule.days) || rule.days < 1 || rule.days > 36_500) {
    return { ok: false, error: 'an age is a whole number of days, at least one: nothing is purged that was touched today.' }
  }
  return { ok: true, value: { scope: rule.scope, days: Math.trunc(rule.days) } }
}

function eligibleEntries(list: List, all: [string, Entry][], rule: Rule, cutoff: string, done: Map<string, string | null> | null) {
  return all.filter(([key, entry]) => {
    if (rule.scope === 'released') {
      const last = lastOf(entry)
      /* Ticks a standing hold is still in front of are in use, not released. */
      return entry.since === undefined && speaks(entry) && !throughStanding(list, key, entry) && last !== null && last < cutoff
    }
    const ref = refOf(key)
    const at = ref ? done!.get(ref) : undefined
    return typeof at === 'string' && at < cutoff
  })
}

export function take(book: Book, rule: Rule, finished: readonly Finished[] | null, now: number): Said<Taking> {
  const cutoff = new Date(now - rule.days * DAY).toISOString()
  const done = finishedRefs(finished)
  if (rule.scope === 'finished' && !done) {
    return {
      ok: false,
      error:
        'which issues and changes are finished is the tracker’s to say, and no reading was handed over. Open '
        + 'Storage in a host that reads the project’s tracker, or purge by age instead.',
    }
  }
  const rows: PlanRow[] = []
  const whole: string[] = []
  const entries = new Map<string, string[]>()
  const lines: string[] = []
  let frees = 0

  for (const list of Object.values(book.lists).sort((a, b) => a.name.localeCompare(b.name))) {
    const all = book.all(list.id)
    if (rule.scope === 'lists') {
      const last = all.reduce<string | null>((was, [, entry]) => latest(was, lastOf(entry)), latest(list.at, ...list.items.map((item) => item.at)))
      if (last !== null && last >= cutoff) continue
      const bytes = sizeOf(book.folder(list.id) as string) + defBytes(list) + Buffer.byteLength(JSON.stringify(list.id)) + 1
      whole.push(list.id)
      lines.push(`list ${list.id}`)
      rows.push({
        id: list.id,
        name: list.name,
        whole: true,
        targets: all.length,
        ticks: all.reduce((sum, [, entry]) => sum + Object.keys(entry.ticks ?? {}).length, 0),
        bytes,
      })
      frees += bytes
      continue
    }
    const going = eligibleEntries(list, all, rule, cutoff, done)
    if (!going.length) continue
    entries.set(list.id, going.map(([key]) => key))
    /* Each target with every tick on it: a purge takes the ticks too, so an answer given after the preview — which
       the preview did not count — makes the plan differ and the purge refuse, rather than lose it unsaid. */
    for (const [key, entry] of going) {
      const ticks = Object.entries(entry.ticks ?? {}).map(([item, one]) => `${item}@${one.at}`).sort()
      lines.push(`${list.id}|${key}|${ticks.join(',')}`)
    }
    const bytes = shrinks(book, list.id, new Set(going.map(([key]) => key)))
    rows.push({
      id: list.id,
      name: list.name,
      whole: false,
      targets: going.length,
      ticks: going.reduce((sum, [, entry]) => sum + Object.keys(entry.ticks ?? {}).length, 0),
      bytes,
    })
    frees += bytes
  }
  const digest = createHash('sha256').update(`${rule.scope}\n${lines.sort().join('\n')}`).digest('hex').slice(0, 16)
  return {
    ok: true,
    value: {
      whole,
      entries,
      plan: {
        rule,
        cutoff,
        rows,
        lists: whole.length,
        targets: rows.reduce((sum, row) => sum + row.targets, 0),
        ticks: rows.reduce((sum, row) => sum + row.ticks, 0),
        frees,
        digest,
      },
    },
  }
}

/** How many bytes one list's buckets shrink by when these keys go: each bucket serialised before and after. */
function shrinks(book: Book, id: string, keys: Set<string>): number {
  const byBucket = new Map<string, [string, Entry][]>()
  for (const [key, entry] of book.all(id)) {
    const bucket = bucketFor(key)
    const had = byBucket.get(bucket) ?? []
    had.push([key, entry])
    byBucket.set(bucket, had)
  }
  let saved = 0
  for (const rows of byBucket.values()) {
    if (!rows.some(([key]) => keys.has(key))) continue
    const before = Buffer.byteLength(serialise(Object.fromEntries(rows)))
    const left = rows.filter(([key]) => !keys.has(key))
    saved += before - (left.length ? Buffer.byteLength(serialise(Object.fromEntries(left))) : 0)
  }
  return saved
}

function bucketFor(key: string): string {
  return bucketOf(groupOf(key))
}
