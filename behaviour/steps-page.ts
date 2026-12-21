import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { defineSteps } from 'kehikot-module-protocol/testing/gherkin'

import type { Held } from '../list/checklists.ts'
import { staleness, type Evidence } from '../list/evidence.ts'
import { RUN_STATE_WORDS, runItemText, type RunItem } from '../list/runs.ts'
import { stateOf } from '../list/shapes.ts'
import { angleOf } from '../list/standing.ts'
import { dataDir } from '../store.ts'

import type { ChecklistWorld } from './world.ts'

/** Where the person looks, and what Checklist's page shows them: its routes' answers, read as the page reads them. */

const same = (said: unknown, want: unknown, what: string) => {
  if (said !== want) throw new Error(`${what}:\n      said: ${JSON.stringify(said)}\n    wanted: ${JSON.stringify(want)}`)
}

const here = (w: ChecklistWorld) => {
  if (!w.here) throw new Error('the person has not looked yet')
  return w.here
}

const forRef = (w: ChecklistWorld, ref: string): Held[] =>
  here(w).instances.filter((one) => one.target?.kind === 'ref' && one.target.ref === ref)

const instance = (w: ChecklistWorld, list: string, ref: string): Held => {
  const found = forRef(w, ref).find((one) => one.checklist.name === list)
  if (!found) throw new Error(`the page shows no "${list}" for ${ref}; it shows ${JSON.stringify(forRef(w, ref).map((one) => one.checklist.name))}`)
  return found
}

/** One line's answer for one item, with the evidence it kept. */
const answer = (w: ChecklistWorld, line: string, ref: string) => {
  const row = here(w).instances.filter((one) => one.target?.kind === 'ref' && one.target.ref === ref).flatMap((one) => one.rows).find((one) => one.item.text === line)
  if (!row) throw new Error(`the page shows no line "${line}" for ${ref}`)
  return row
}

async function runItems(w: ChecklistWorld, ref: string): Promise<RunItem[]> {
  const body = await w.get('/api/runs', { project: w.dir, refs: ref })
  const items = (body.runs as Record<string, RunItem[]> | undefined)?.[ref] ?? []
  return items.filter((one) => !one.hidden)
}

/** The files the page's outline offers, as `/api/outline` last answered; null when it offered no outline. */
function outlined(w: ChecklistWorld): string[] | null {
  const outline = w.answered?.outline as { files: { name: string }[] } | null | undefined
  return outline ? outline.files.map((one) => one.name) : null
}

type Define = Parameters<Parameters<typeof defineSteps<ChecklistWorld>>[0]>[0]

function navigate(define: Define) {
  /* ------------------------------------------------------------ looking */

  define('the person picks {string}', async (w, ref) => {
    w.picked = [String(ref)]
    await w.look()
  })
  define('the person picks nothing', async (w) => {
    w.picked = []
    await w.look()
  })
  define('the person reads as {word}', async (w, role) => {
    w.angle = angleOf(String(role))
    await w.look()
  })
  define('the person reads {string} of {string}', async (w, path, epic) => {
    w.epic = String(epic)
    w.reading = { path: String(path), from: null, to: null }
    await w.look()
  })
  define('the person looks at the space {string} with {string} in front', async (w, space, module) => {
    w.following = { space: [String(space)], modules: [String(module)] }
    await w.look()
  })
}

function inspectLists(define: Define) {
  /* ------------------------------------------------------------ what it shows */

  define('the page shows {string} for {string}', (w, list, ref) =>
    same(forRef(w, String(ref)).map((one) => one.checklist.name).join(', '), list, `the checklists for ${ref}`),
  )
  define('the page does not show {string} for {string}', (w, list, ref) => {
    if (forRef(w, String(ref)).some((one) => one.checklist.name === list)) throw new Error(`the page shows "${list}" for ${ref}`)
  })
  define('the page shows {string}', (w, list) => same(here(w).instances.map((one) => one.checklist.name).join(', '), list, 'the checklists in front'))
  define('the page shows no checklist', (w) => same(here(w).instances.map((one) => one.checklist.name).join(', '), '', 'the checklists in front'))
  define('the page offers no item to choose from', (w) => same(here(w).items.length, 0, 'the items offered'))
  define('{string} for {string} reads {string}', (w, list, ref, said) => {
    const rows = instance(w, String(list), String(ref)).rows.map((row) => `${row.item.text}: ${stateOf(row.done)}`)
    same(rows.join(', '), said, `"${list}" for ${ref}`)
  })
  define('the page reads {string} as {word}', (w, ref, role) => {
    const item = here(w).items.find((one) => one.target.kind === 'ref' && one.target.ref === ref)
    same(item?.as.join(', '), role, `the angle ${ref} is read from`)
  })
  define('the page says {string} uses {string}', (w, ref, list) => {
    const item = here(w).items.find((one) => one.target.kind === 'ref' && one.target.ref === ref)
    same(item?.chosen?.name ?? null, list, `the checklist ${ref} uses`)
  })
  define('the page says no checklist is chosen for {string}', (w, ref) => {
    const item = here(w).items.find((one) => one.target.kind === 'ref' && one.target.ref === ref)
    if (!item) throw new Error(`the page says nothing of ${ref}`)
    same(item.chosen ?? null, null, `the checklist ${ref} uses`)
  })
  define('the page says the tracker has not said what kind {string} is', (w, ref) => {
    if (!here(w).undecided.some((one) => one.ref === ref)) throw new Error(`the page does not say ${ref} is undecided: ${JSON.stringify(here(w).undecided)}`)
  })

  define('the tick on {string} for {string} keeps {string}', (w, line, ref, said) =>
    same((answer(w, String(line), String(ref)).done?.evidence as Evidence | undefined)?.said, said, 'what the tick kept'),
  )
  define('the tick on {string} for {string} is not stale', (w, line, ref) => {
    const kept = answer(w, String(line), String(ref)).done?.evidence as Evidence | undefined
    if (!kept) throw new Error('the tick kept no evidence')
    same(staleness(kept, w.row(String(ref))), null, 'what the page says of the tick')
  })
  define('the tick on {string} for {string} is stale', (w, line, ref) => {
    const kept = answer(w, String(line), String(ref)).done?.evidence as Evidence | undefined
    if (!kept) throw new Error('the tick kept no evidence')
    if (!staleness(kept, w.row(String(ref)))) throw new Error('the page does not say the tick is stale')
  })

  define('the automatic items for {string} read {string}', async (w, ref, said) => {
    const items = await runItems(w, String(ref))
    same(items.map((one) => `${runItemText(one.label, one.kind)}: ${RUN_STATE_WORDS[one.state]}`).join(', '), said, `the automatic items for ${ref}`)
  })
}

function inspectResponses(define: Define) {
  /* ------------------------------------------------------------ what a press answered */

  define('the person is told {string}', (w, said) => {
    const text = String(w.answered?.said ?? w.answered?.error ?? '')
    if (!text.includes(String(said))) throw new Error(`the person was told: ${JSON.stringify(w.answered)}`)
  })
  define('the person is refused with {string}', (w, said) => {
    if (w.answered?.ok !== false || !String(w.answered.error).includes(String(said))) throw new Error(`the page was answered: ${JSON.stringify(w.answered)}`)
  })
  define('the press is refused with {string}', (w, said) => {
    if (w.answered?.ok !== false || !String(w.answered.error).includes(String(said))) throw new Error(`the press was answered: ${JSON.stringify(w.answered)}`)
  })

  /* ------------------------------------------------------------ Storage */

  define('Storage says {string} holds {int} tick', (w, list, ticks) => {
    const one = (w.storage?.lists as { name: string; ticks: number }[] | undefined)?.find((row) => row.name === list)
    same(one?.ticks, ticks, `the ticks Storage counts on ${list}`)
  })
  define('the preview takes {int} target and {int} tick', (w, targets, ticks) => {
    same(w.plan?.targets, targets, 'the targets the preview takes')
    same(w.plan?.ticks, ticks, 'the ticks the preview takes')
  })
  define('Storage lists one backup', (w) => same((w.storage?.backups as unknown[] | undefined)?.length, 1, 'the backups Storage lists'))

  /* ------------------------------------------------------------ the project */

  define('the person opens the outline of {string}', async (w, path) => {
    w.answered = await w.get('/api/outline', { project: w.dir, path: w.passagePath(String(path)) })
  })
  define('the outline offers {string}', (w, name) => {
    const files = outlined(w)
    if (!files?.includes(String(name))) throw new Error(`the outline offers ${JSON.stringify(files)}`)
  })
  define('the outline does not offer {string}', (w, name) => {
    const files = outlined(w)
    if (files === null || files.includes(String(name))) throw new Error(`the outline offers ${JSON.stringify(files)}`)
  })
  define('the outline offers nothing', (w) => {
    if (outlined(w) !== null) throw new Error(`the outline offers ${JSON.stringify(outlined(w))}`)
  })
    define('the project has no .gitignore', (w) => same(w.read('.gitignore'), null, "the project's .gitignore"))
  define('the project holds the checklists under {string}', (w, folder) => {
    const { dir } = dataDir(w.dir)
    if (!dir || !dir.startsWith(join(w.dir, String(folder))) || !existsSync(dir)) throw new Error(`the checklists are kept at ${dir}`)
  })

  /* ------------------------------------------------------------ news */

  define('the page has heard everything so far', async (w) => {
    w.heard = Number((await w.get('/api/announcements', { since: '0' })).cursor)
  })
  define('the page hears that an agent answered a line for {string}', async (w, ref) => {
    const body = await w.get('/api/announcements', { since: String(w.heard) })
    const news = (body.announcements as { tool: string; refs: string[] }[] | undefined) ?? []
    if (!news.some((one) => one.tool === 'check_item' && one.refs.includes(String(ref)))) throw new Error(`the page heard ${JSON.stringify(news)}`)
  })
}

export const pageSteps = defineSteps<ChecklistWorld>((define) => {
  navigate(define)
  inspectLists(define)
  inspectResponses(define)
})
