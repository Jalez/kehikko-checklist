import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { defineSteps } from 'kehikot-module-protocol/testing/gherkin'

import type { ChecklistWorld } from './world.ts'

/** What an agent does at Checklist's MCP door, and what it is told. */

const told = (w: ChecklistWorld) => {
  if (!w.told) throw new Error('the agent has called nothing yet')
  return w.told
}

/** A list the agent made: its id, as the door says it, kept under its name. */
function made(w: ChecklistWorld, name: string): void {
  const id = /^created "[^"]*" as ([^\s,.]+)/.exec(told(w).text)?.[1]
  if (id) w.ids.set(`list:${name}`, id)
}

async function check(w: ChecklistWorld, line: string, list: string, ref: string, extra: Record<string, unknown>): Promise<void> {
  await w.call('check_item', { checklist: w.listId(list), item: await w.itemId(list, line), ref, ...extra })
}

/** How many places a list is held against by hand, as the door's JSON answer names them. */
async function heldAgainst(w: ChecklistWorld, list: string, n: number): Promise<void> {
  const said = await w.call('checklists', { checklist: w.listId(list), format: 'json' })
  const held = (JSON.parse(said.text) as { held: string[] }).held
  if (held.length !== n) throw new Error(`${list} is held against ${JSON.stringify(held)}`)
}

type Define = Parameters<Parameters<typeof defineSteps<ChecklistWorld>>[0]>[0]

function readLists(define: Define) {
  /* ------------------------------------------------------------ reading */

  define('the agent reads every checklist', (w) => w.call('checklists', {}))
  define('the agent reads every checklist in a folder that is not a project', async (w) => {
    const elsewhere = realpathSync(mkdtempSync(join(tmpdir(), 'kehikko-checklist-elsewhere-')))
    try {
      await w.call('checklists', { project: elsewhere })
    } finally {
      rmSync(elsewhere, { recursive: true, force: true })
    }
  })
  define('the agent reads the checklists for the issue {string}', (w, ref) => w.call('checklists', { ref: String(ref), type: 'issue' }))
  define('the agent reads the checklists for the merge request {string}', (w, ref) => w.call('checklists', { ref: String(ref), type: 'mr' }))
  define('the agent reads the checklist {string}', (w, list) => w.call('checklists', { checklist: w.listId(String(list)) }))
  define('the agent reads the storage', (w) => w.call('storage', {}))
}

function writeLists(define: Define) {
  /* ------------------------------------------------------------ making and changing lists */

  define('the agent creates the one-off checklist {string}', async (w, name) => {
    await w.call('create_checklist', { name: String(name) })
    made(w, String(name))
  })
  define('the agent creates the standing checklist {string} for pull requests', async (w, name) => {
    await w.call('create_checklist', { name: String(name), types: ['pr'] })
    made(w, String(name))
  })
  define('the agent creates the standing checklist {string} for pull requests because the person asked {string}', async (w, name, asked) => {
    await w.call('create_checklist', { name: String(name), types: ['pr'], person_asked: String(asked) })
    made(w, String(name))
  })
  define('the agent adds the line {string} to {string}', (w, text, list) => w.call('add_checklist_item', { checklist: w.listId(String(list)), text: String(text) }))
  define('the agent adds the line {string} to {string} because the person asked {string}', (w, text, list, asked) =>
    w.call('add_checklist_item', { checklist: w.listId(String(list)), text: String(text), person_asked: String(asked) }),
  )
  define('the agent rewords {string} on {string} to {string}', async (w, line, list, text) =>
    w.call('reword_checklist_item', { checklist: w.listId(String(list)), item: await w.itemId(String(list), String(line)), text: String(text) }),
  )
  define('the agent moves {string} on {string} to position {int}', async (w, line, list, position) =>
    w.call('move_checklist_item', { checklist: w.listId(String(list)), item: await w.itemId(String(list), String(line)), position: Number(position) }),
  )
  define('the agent moves {string} on {string} to the position {string}', async (w, line, list, position) =>
    w.call('move_checklist_item', { checklist: w.listId(String(list)), item: await w.itemId(String(list), String(line)), position: String(position) }),
  )
  define('the agent drops {string} from {string}', async (w, line, list) =>
    w.call('drop_checklist_item', { checklist: w.listId(String(list)), item: await w.itemId(String(list), String(line)) }),
  )
  define('the agent drops {string} from {string} because the person asked {string}', async (w, line, list, asked) =>
    w.call('drop_checklist_item', { checklist: w.listId(String(list)), item: await w.itemId(String(list), String(line)), person_asked: String(asked) }),
  )
  define('the agent adds the line {string} just for {string}', (w, text, ref) => w.call('add_item_for', { ref: String(ref), text: String(text) }))
  define('the agent holds {string} against the path {string} of {string}', (w, list, path, epic) =>
    w.call('hold_checklist', { checklist: w.listId(String(list)), epic: String(epic), path: w.spelled(String(path)) }),
  )
  define('the agent holds {string} against the section {string} of {string}', (w, list, section, epic) =>
    w.call('hold_checklist', { checklist: w.listId(String(list)), epic: String(epic), section: w.spelled(String(section)) }),
  )
    define('the agent holds {string} against the container of {string} in the space {string}', (w, list, module, space) =>
    w.call('hold_checklist', { checklist: w.listId(String(list)), instance: `${String(space)}:${String(module)}` }),
  )

  /* ------------------------------------------------------------ answering */

  define('the agent answers {string} on {string} as {word} for {string} with the note {string}', (w, line, list, state, ref, note) =>
    check(w, String(line), String(list), String(ref), { state: String(state), note: String(note) }),
  )
  define('the agent takes back its answer to {string} on {string} for {string}', (w, line, list, ref) =>
    check(w, String(line), String(list), String(ref), { done: false }),
  )
}

function checkReplies(define: Define) {
  /* ------------------------------------------------------------ what it is told */

  define('the agent reads {string}', (w, said) => {
    const one = told(w)
    if (one.failed || !one.text.includes(String(said))) throw new Error(`the agent was told${one.failed ? ', as a failure' : ''}:\n${one.text}`)
  })
  define('the agent does not read {string}', (w, said) => {
    if (told(w).text.includes(String(said))) throw new Error(`the agent was told:\n${told(w).text}`)
  })
  define('the agent is refused with {string}', (w, said) => {
    const one = told(w)
    if (!one.failed || !one.text.includes(String(said))) throw new Error(`the agent was told${one.failed ? ', as a failure' : ''}:\n${one.text}`)
  })
  define('the lines of {string} are {string}', async (w, list, said) => {
    const body = await w.get('/api/checklist', { project: w.dir, id: w.listId(String(list)) })
    const rows = (body.held as { rows: { item: { text: string } }[] } | undefined)?.rows ?? []
    const now = rows.map((one) => one.item.text).join(', ')
    if (now !== said) throw new Error(`the lines of ${list} are ${JSON.stringify(now)}`)
  })
  define('{string} is held against nowhere', (w, list) => heldAgainst(w, String(list), 0))
  define('{string} is held against one place', (w, list) => heldAgainst(w, String(list), 1))
  define('the door offers no tool to remove a checklist', async (w) => {
    const tools = await w.tools()
    const removing = tools.filter((one) => /forget|remove|delete|purge/.test(one))
    if (removing.length) throw new Error(`the door offers ${removing.join(', ')}`)
  })
}

export const agentSteps = defineSteps<ChecklistWorld>((define) => {
  readLists(define)
  writeLists(define)
  checkReplies(define)
})
