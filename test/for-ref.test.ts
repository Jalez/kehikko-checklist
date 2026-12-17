import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { CHECKLIST_HOLDER, checklistForRef, serviceDescriptor, type ChecklistForRef } from 'kehikot-module-protocol'

import { TICKET, answer, answerAt } from '../doors.ts'
import { forRefBefore, type Vouch } from '../forRef.ts'
import { FOR_REF_ANSWER_PATH, FOR_REF_PATH } from '../list/for-ref-paths.ts'
import { change, held, inFront } from '../list/checklists.ts'
import { NOTHING_READ } from '../list/standing.ts'
import { MANIFEST } from '../manifest.ts'
import { ASK } from '../project.ts'

/** `checklist.holder`'s `forRef` (protocol 2.190.0): the standing checklist for one ref, worked from another module's page. */

let dir = ''
let list = ''
const was = ASK.options

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'checklist-for-ref-'))
  ASK.options = { env: { KEHIKOT_ORIGINS: 'http://127.0.0.1:4170' }, fetch: (async () => Response.json({ ok: true, project: true, id: 'p-1' })) as unknown as typeof fetch }
  const made = change({ op: 'create', name: 'What a pull request owes', by: 'the person', rule: { types: ['pr'] } }, dir)
  if (!made.ok) throw new Error(made.error)
  list = made.id
  change({ op: 'add', id: list, text: 'Tests cover it', by: 'the person' }, dir)
  change({ op: 'add', id: list, text: 'Screenshots attached', by: 'the person' }, dir)
})
afterEach(() => {
  ASK.options = was
  rmSync(dir, { recursive: true, force: true })
})

const read = (extra: Record<string, string> = {}) => answerAt('GET', FOR_REF_PATH, new URLSearchParams({ project: dir, ref: 'gh#7', type: 'pr', ...extra }), null, null)!
const said = (body: unknown): ChecklistForRef => checklistForRef.parse(body)
const lines = () => said(read().body).standing!.items

const TRY: Vouch = async () => ({ ok: true, module: 'kehikot.other', name: 'Other' })
const program = { asker: 'program', url: new URL(`http://127.0.0.1${FOR_REF_ANSWER_PATH}`) } as never

async function press(body: Record<string, unknown>, vouch: Vouch = TRY, info = program) {
  const request = new Request(`http://127.0.0.1${FOR_REF_ANSWER_PATH}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: dir, ref: 'gh#7', type: 'pr', checklist: list, ...body }) })
  const response = (await forRefBefore(vouch)(request, info)) as Response
  return { status: response.status, body: (await response.json()) as Record<string, unknown> }
}
/** A list held on the ref by hand, and sorted before the standing one: on the ref, and not the one its type uses. */
function heldByHand() {
  const made = change({ op: 'create', name: 'A one-off', by: 'the person' }, dir)
  if (!made.ok) throw new Error(made.error)
  change({ op: 'hold', id: made.id, target: { kind: 'ref', ref: 'gh#7' }, by: 'the person' }, dir)
  change({ op: 'add', id: made.id, text: 'Just for this one', by: 'the person' }, dir)
  const instance = held(made.id, { kind: 'ref', ref: 'gh#7' }, dir).held!
  return { id: made.id, item: instance.rows[0]!.item.id }
}
const agent = (args: Record<string, unknown>) =>
  answerAt('POST', '/mcp', new URLSearchParams(), { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'check_item', arguments: { project: dir, checklist: list, ref: 'gh#7', ...args } } }, null)!.body as { result: { isError?: boolean; content: { text: string }[] } }

test('the manifest names both routes', () => {
  expect(serviceDescriptor(CHECKLIST_HOLDER, MANIFEST.services?.[CHECKLIST_HOLDER])?.forRef).toEqual({ read: FOR_REF_PATH, answer: FOR_REF_ANSWER_PATH })
})

describe('reading', () => {
  test('the one standing checklist of the ref’s type, with working and blocked as they are', () => {
    const [first, second] = lines()
    agent({ item: first!.id, state: 'working', agent: 'Ann’s agent' })
    agent({ item: second!.id, state: 'blocked', note: 'no camera' })
    expect(lines().map((one) => [one.text, one.state, one.byPerson, one.note])).toEqual([
      ['Tests cover it', 'working', false, undefined],
      ['Screenshots attached', 'blocked', false, 'no camera'],
    ])
    expect(said(read().body).standing!.name).toBe('What a pull request owes')
  })

  test('the one chosen for the type, also when another list is held on the same ref', () => {
    const other = heldByHand()
    const { instances } = inFront({ ladders: [], selection: ['gh#7'], read: { ...NOTHING_READ, types: { 'gh#7': 'pr' } } }, dir)
    expect(instances.map((one) => one.checklist.id)).toEqual([other.id, list])
    expect(said(read().body).standing!.id).toBe(list)
  })

  test('none chosen for the type: null, and one line saying how to make one', () => {
    const none = said(read({ ref: '!4', type: 'mr' }).body)
    expect(none.standing).toBeNull()
    expect(none.why).toContain('No checklist is chosen for merge requests')
    expect(none.why).toContain('Checklist menu')
    expect(none.why).not.toContain('\n')
  })

  test('another ref keeps answers of its own', async () => {
    await press({ item: lines()[0]!.id, state: 'passed' })
    expect(said(read({ ref: 'gh#8' }).body).standing!.items.every((one) => one.state === null)).toBe(true)
  })

  test('a ref that is not one is refused in words', () => {
    expect(read({ ref: 'a b' }).status).toBe(400)
  })
})

describe('answering', () => {
  test('recorded as the person’s, naming the module it was pressed in, and an agent cannot change it', async () => {
    const item = lines()[0]!.id
    const done = await press({ item, state: 'failed', note: 'blank page' })
    expect(done.status).toBe(200)
    expect(said(done.body).standing!.items[0]).toEqual({ id: item, text: 'Tests cover it', state: 'failed', byPerson: true, by: 'pressed in Other', note: 'blank page' })
    expect(agent({ item, state: 'passed' }).result.isError).toBe(true)
    expect(lines()[0]!.state).toBe('failed')
  })

  test('null takes it back', async () => {
    const item = lines()[0]!.id
    await press({ item, state: 'passed' })
    expect(said((await press({ item, state: null })).body).standing!.items[0]!.state).toBeNull()
  })

  test('a list the ref does not use is refused, and nothing is written', async () => {
    const other = heldByHand()
    expect((await press({ checklist: other.id, item: other.item, state: 'passed' })).status).toBe(409)
    expect(held(other.id, { kind: 'ref', ref: 'gh#7' }, dir).held!.done).toBe(0)
  })
})

describe('who may answer', () => {
  const untouched = () => expect(lines()[0]!.state).toBeNull()

  test('an agent’s own request has no module’s proof, so it is a 403 whatever its body says', async () => {
    const request = new Request(`http://127.0.0.1${FOR_REF_ANSWER_PATH}`, { method: 'POST', body: JSON.stringify({ project: dir, ref: 'gh#7', type: 'pr', checklist: list, item: lines()[0]!.id, state: 'passed', byPerson: true, by: 'the person', module: 'kehikot.other' }) })
    const response = (await forRefBefore()(request, program)) as Response
    expect(response.status).toBe(403)
    untouched()
  })

  test('a browser is refused before anything is asked', async () => {
    let asked = false
    const got = await press({ item: lines()[0]!.id, state: 'passed' }, async () => ((asked = true), { ok: true, module: 'm', name: 'M' }), { asker: 'page', url: new URL(`http://127.0.0.1${FOR_REF_ANSWER_PATH}`) } as never)
    expect(got.status).toBe(403)
    expect(asked).toBe(false)
    untouched()
  })

  test('not through the page’s doors, even with the ticket, and no tool does it', async () => {
    const body = { project: dir, ref: 'gh#7', type: 'pr', checklist: list, item: lines()[0]!.id, state: 'passed' }
    expect((await answer('POST', FOR_REF_ANSWER_PATH, new URLSearchParams(), body, TICKET))!.status).toBe(404)
    /* The one tool that answers a line records an agent, whatever it is told. */
    agent({ item: lines()[0]!.id, state: 'passed', byPerson: true, viaMcp: false, by: 'the person' })
    expect(lines()[0]!.byPerson).toBe(false)
  })
})
