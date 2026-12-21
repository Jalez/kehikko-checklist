import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { defineSteps } from 'kehikot-module-protocol/testing/gherkin'

import { evidenceOf } from '../list/evidence.ts'
import { fileId } from '../list/scope.ts'
import type { ItemType } from '../list/standing.ts'
import { STARTERS } from '../list/starters.ts'

import type { ChecklistWorld } from './world.ts'

/**
 * What is true before the person looks — what the tracker reads, what ran, what the paper holds — and what the person
 * does on Checklist's page: each press is the POST the page makes, with the page's ticket.
 */

const lines = (list: string): string[] => list.split(',').map((one) => one.trim()).filter(Boolean)

/** A list the person makes on the page; its id is kept under its name. */
async function make(w: ChecklistWorld, name: string, types: ItemType[] | null): Promise<void> {
  const said = await w.press('/api/checklist', { op: 'create', name, ...(types ? { rule: { types } } : {}) })
  if (said.ok !== true) throw new Error(`the page could not make ${name}: ${String(said.error)}`)
  w.ids.set(`list:${name}`, String(said.id))
}

async function pressed(w: ChecklistWorld, body: Record<string, unknown>): Promise<void> {
  const said = await w.press('/api/checklist', body)
  if (said.ok !== true) throw new Error(`the page was refused: ${String(said.error)}`)
}

async function tick(w: ChecklistWorld, line: string, list: string, ref: string, extra: Record<string, unknown>): Promise<void> {
  await pressed(w, { op: 'tick', id: w.listId(list), item: await w.itemId(list, line), ref, ...extra })
}

/** One run result, as a module that runs things publishes it in the project. */
function ran(w: ChecklistWorld, label: string, ref: string, state: 'passed' | 'failed', kind: 'verify' | 'other'): void {
  const at = (w.runs.length + 1) * 1_000
  w.runs.push({ id: `r${at}`, label, kind, refs: [ref], epic: null, state, queuedAt: at, startedAt: at, finishedAt: at + 500, exit: state === 'passed' ? 0 : 1 })
  w.write('.kehikot/runner/runs.json', JSON.stringify({ version: 1, runs: w.runs }))
}

type Define = Parameters<Parameters<typeof defineSteps<ChecklistWorld>>[0]>[0]

function prepareProject(define: Define) {
  /* ------------------------------------------------------------ what the tracker reads, what ran, what is on disk */

  define('the tracker reads {string} as an issue', (w, ref) => w.track(String(ref), { kind: 'issue' }))
  define('the tracker reads {string} as a pull request', (w, ref) => w.track(String(ref), { kind: 'change' }))
  define('the tracker reads {string} as a GitLab task', (w, ref) =>
    w.track(String(ref), { kind: 'issue', tracker: 'gitlab', host: 'gitlab.com', repo: 'shop/app', workItem: 'task' }),
  )
  define('the tracker reads {string} as a pull request the person reviews', (w, ref) => w.track(String(ref), { kind: 'change', myRoles: ['reviewer-asked'] }))
  define('the tracker reads {string} as a pull request whose pipeline passed at {string}', (w, ref, sha) =>
    w.track(String(ref), { kind: 'change', pipeline: 'success', detail: { headSha: String(sha), readAt: '2026-12-10T08:00:00.000Z' } }),
  )
  define('the tracker reads {string} as an issue closed on {string}', (w, ref, day) =>
    w.track(String(ref), { kind: 'issue', state: 'closed', closedAt: new Date(String(day)).toISOString() }),
  )

  define('a run of {string} for {string} passed', (w, label, ref) => ran(w, String(label), String(ref), 'passed', 'verify'))
  define('a later run of {string} for {string} failed', (w, label, ref) => ran(w, String(label), String(ref), 'failed', 'verify'))
  define('a build {string} for {string} passed', (w, label, ref) => ran(w, String(label), String(ref), 'passed', 'other'))

  define('the paper of {string} has the chapter {string}', (w, epic, path) => {
    w.epic = String(epic)
    w.write(String(path), `\\section{${String(path)}}\\label{sec:one}\n\nWords.\n`)
  })
  define('the paper\'s folder of {string} holds {string} and {string}', (w, epic, one, two) => {
    w.epic = String(epic)
    for (const path of [String(one), String(two)]) {
      w.write(join('.kehikot', 'paper', String(epic), path), `\\section{${path}}\\label{sec:one}\n\nWords.\n`)
    }
  })
  define('a file outside the project, {string}, reads {string}', (w, path, text) => w.writeOutside(String(path), String(text)))
  define('{string} in the project links to {string} outside it', (w, link, target) => w.link(String(link), String(target)))
    define('the project is a git repository', (w) => {
    mkdirSync(join(w.dir, '.git'), { recursive: true })
  })
}

function manageLists(define: Define) {
  /* ------------------------------------------------------------ the person's lists */

  define('the person made the standing checklist {string} for issues', (w, name) => make(w, String(name), ['issue']))
  define('the person made the standing checklist {string} for tasks', (w, name) => make(w, String(name), ['task']))
  define('the person made the standing checklist {string} for pull requests', (w, name) => make(w, String(name), ['pr']))
  define('the person made the standing checklist {string} for merge requests', (w, name) => make(w, String(name), ['mr']))
  define('the person made the one-off checklist {string}', (w, name) => make(w, String(name), null))
  define('{string} has the lines {string}', async (w, list, said) => {
    for (const text of lines(String(said))) await pressed(w, { op: 'add', id: w.listId(String(list)), text })
  })
  define('{string} on {string} is checked against the pipeline', async (w, line, list) =>
    pressed(w, { op: 'cite', id: w.listId(String(list)), item: await w.itemId(String(list), String(line)), fact: 'pipeline' }),
  )

  define('the person adopts the starter {string}', async (w, name) => {
    const starter = STARTERS.find((one) => one.name === name)
    if (!starter) throw new Error(`there is no starter ${JSON.stringify(name)}`)
    await w.press('/api/checklist', { op: 'adopt', starter: starter.id })
  })
  define('the person chooses {string} for issues', (w, name) => pressed(w, { op: 'choose', type: 'issue', id: w.listId(String(name)) }))
  define('the person chooses no checklist for issues', (w) => pressed(w, { op: 'choose', type: 'issue', id: null }))
  define('the person says {string} applies to pull requests', (w, name) =>
    pressed(w, { op: 'applies', id: w.listId(String(name)), rules: [{ types: ['pr'], roles: ['any'] }] }),
  )
  define('the person renames {string} to {string}', async (w, name, to) => {
    await pressed(w, { op: 'rename', id: w.listId(String(name)), name: String(to) })
    w.ids.set(`list:${String(to)}`, w.listId(String(name)))
  })
  define('the person removes the checklist {string}', (w, name) => pressed(w, { op: 'forget', id: w.listId(String(name)) }))

  define('the person holds {string} against {string}', (w, list, ref) => pressed(w, { op: 'hold', id: w.listId(String(list)), ref: String(ref) }))
  define('the person holds {string} against the file {string} of {string}', (w, list, path, epic) =>
    pressed(w, { op: 'hold', id: w.listId(String(list)), epic: String(epic), section: fileId(String(path)) }),
  )
  define('the person holds {string} against the paper of {string}', (w, list, epic) => pressed(w, { op: 'hold', id: w.listId(String(list)), epic: String(epic) }))
  define('the person holds {string} against the section {string} of {string}, if the page lets it', (w, list, section, epic) =>
    w.press('/api/checklist', { op: 'hold', id: w.listId(String(list)), epic: String(epic), section: w.spelled(String(section)) }),
  )
    define('the person adds the line {string} just for {string}', (w, text, ref) => pressed(w, { op: 'add-for', ref: String(ref), text: String(text) }))
}

function answerAndMaintain(define: Define) {
  /* ------------------------------------------------------------ answering on the page */

  define('the person ticks {string} on {string} for {string}', (w, line, list, ref) => tick(w, String(line), String(list), String(ref), { done: true }))
  define('the person marks {string} on {string} as {word} for {string}', (w, line, list, state, ref) =>
    tick(w, String(line), String(list), String(ref), { done: true, state: String(state) }),
  )
  define('the person takes back their answer to {string} on {string} for {string}', (w, line, list, ref) =>
    tick(w, String(line), String(list), String(ref), { done: false }),
  )
  define('the person ticks {string} on {string} for {string} with what the tracker says', async (w, line, list, ref) => {
    const row = w.row(String(ref))
    const evidence = evidenceOf(row, 'pipeline')
    if (!evidence) throw new Error(`the tracker says nothing of the pipeline of ${ref}`)
    await tick(w, String(line), String(list), String(ref), { done: true, evidence })
  })

  /* ------------------------------------------------------------ automatic items */

  define('the person hides {string} on {string}', (w, label, ref) => w.press('/api/runs', { op: 'hide', ref: String(ref), label: String(label) }))
  define('the person shows {string} on {string} again', (w, label, ref) => w.press('/api/runs', { op: 'show', ref: String(ref), label: String(label) }))

  /* ------------------------------------------------------------ Storage and Purge */

  define('the person opens Storage', async (w) => {
    w.storage = await w.press('/api/storage', { op: 'usage', finished: w.finished() })
  })
  define('the person previews a purge of items finished over {int} days ago', async (w, days) => {
    const said = await w.press('/api/storage', { op: 'preview', scope: 'finished', days: Number(days), finished: w.finished() })
    if (said.ok !== true) throw new Error(`the preview was refused: ${String(said.error)}`)
    w.plan = said.plan as typeof w.plan
  })
  define('the person confirms the purge', async (w) => {
    if (!w.plan) throw new Error('nothing was previewed')
    w.storage = await w.press('/api/storage', { op: 'purge', scope: 'finished', days: w.plan.rule.days, digest: w.plan.digest, confirm: true, keep: true, finished: w.finished() })
  })
  define('the person puts the backup back', async (w) => {
    const name = (w.storage?.backups as { name: string }[] | undefined)?.[0]?.name
    if (!name) throw new Error('Storage lists no backup')
    const said = await w.press('/api/storage', { op: 'restore', name, finished: w.finished() })
    if (said.ok !== true) throw new Error(`putting it back was refused: ${String(said.error)}`)
  })

  /* ------------------------------------------------------------ a press from elsewhere */

  define('something other than the page asks to make the checklist {string}', (w, name) => w.press('/api/checklist', { op: 'create', name: String(name) }, null))
}

export const personSteps = defineSteps<ChecklistWorld>((define) => {
  prepareProject(define)
  manageLists(define)
  answerAndMaintain(define)
})
