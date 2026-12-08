import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { KEHIKOT_DIR, moduleFolder } from 'kehikot-module-protocol'

import { ID } from '../manifest.ts'
import type { Held } from '../list/checklists.ts'
import { anchorOf } from '../list/focus.ts'
import { following } from '../list/holding.ts'
import { labelOf } from '../list/scope.ts'
import { heldAs, readKey, readTarget, targetKey, targetName, type Target } from '../list/targets.ts'
import { EditView } from '../src/view/edit.tsx'
import type { Edit } from '../src/store/ask.ts'
import { room } from '../src/view/room.ts'

/**
 * A list held against one module's container in one space — its instance (protocol 2.133.0) — which a
 * kehikko swap keeps; an older release's hold on a kehikko (Jalez/kehikko-checklist#27), read through
 * and kept; and a list held against more targets than the old bound of 64 (Jalez/kehikko-checklist#23).
 */

afterEach(cleanup)

let dir = ''
let registry = ''
const registryBefore = process.env.KEHIKOT_MODULES_DIR

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'checklist-kehikko-'))
  registry = mkdtempSync(join(tmpdir(), 'checklist-registry-'))
  process.env.KEHIKOT_MODULES_DIR = registry
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
  rmSync(registry, { recursive: true, force: true })
  if (registryBefore === undefined) delete process.env.KEHIKOT_MODULES_DIR
  else process.env.KEHIKOT_MODULES_DIR = registryBefore
})

const FLOWS = 'kehikot.flows'
const JOURNEY = 'journey'
const flows = (epic: string | null = null): Target => ({ kind: 'kehikko', kehikko: JOURNEY, module: FLOWS, epic })

async function aList(name = 'What an epic’s issue flows owe'): Promise<{ list: string; item: string }> {
  const { change } = await import('../list/checklists.ts')
  const made = change({ op: 'create', name, by: 'a test' }, dir)
  if (!made.ok) throw new Error(made.error)
  const added = change({ op: 'add', id: made.id, text: 'Every flow names its issue', by: 'a test' }, dir)
  if (!added.ok) throw new Error(added.error)
  return { list: made.id, item: added.held!.rows[0]!.item.id }
}

async function tool(name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> {
  const { answerAt: answer } = await import('../doors.ts')
  const reply = answer(
    'POST',
    '/mcp',
    new URLSearchParams(),
    { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: { project: dir, ...args } } },
    null,
  )
  const result = (reply?.body as { result: { content: { text: string }[]; isError?: boolean } }).result
  return { text: result.content[0]?.text ?? '', isError: result.isError === true }
}

const BILLING = (module = FLOWS): Target => ({ kind: 'instance', instance: `billing:${module}` })

/**
 * Make the file an older release left: `list` held against Flows on the Journey kehikko, with a tick on
 * epic `billing`'s run of it. Written in the layout-1 file, migrated on the next read, as the store does
 * for any file from before — the pair can no longer be held anew (protocol 2.133.0).
 */
async function olderHold(list: string, item: string): Promise<void> {
  const checklists = await import('../list/checklists.ts')
  const ticked = checklists.change({ op: 'tick', id: list, item, target: { kind: 'ref', ref: 'gh#1' }, done: true, by: 'a test' }, dir)
  if (!ticked.ok) throw new Error(ticked.error)
  const text = JSON.stringify(checklists.snapshot(dir)!)
    .replaceAll('"ref:gh#1":', `"${targetKey(flows('billing'))}":`)
    .replaceAll('"ref:gh#1"', `"${targetKey(flows())}"`)
  rmSync(join(dir, KEHIKOT_DIR, moduleFolder(ID)), { recursive: true, force: true })
  mkdirSync(join(dir, KEHIKOT_DIR, moduleFolder(ID)), { recursive: true })
  writeFileSync(join(dir, KEHIKOT_DIR, moduleFolder(ID), 'checklists.json'), text)
}

describe('a module’s container in a space, as a target (protocol 2.133.0)', () => {
  test('is spelled under the instance key, and reads back as itself', () => {
    expect(targetKey(BILLING())).toBe('instance:billing:kehikot.flows')
    expect(targetKey({ kind: 'instance', instance: 'billing/sign-in:kehikot.flows' })).toBe('instance:billing/sign-in:kehikot.flows')
    expect(targetKey({ kind: 'instance', instance: ':kehikot.flows' })).toBe('instance::kehikot.flows')
    for (const instance of ['billing:kehikot.flows', 'billing/sign-in:kehikot.flows', ':kehikot.flows']) {
      expect(readKey(targetKey({ kind: 'instance', instance }))).toEqual({ kind: 'instance', instance })
    }
    expect(readKey('instance:billing')).toBeNull()
    expect(readKey('instance:Not A Space:kehikot.flows')).toBeNull()
  })

  test('is what a door reads when it is given an instance, and nothing when it is not a key', () => {
    expect(readTarget({ instance: 'billing:kehikot.flows' })).toEqual(BILLING())
    expect(readTarget({ instance: 'billing' })).toBeNull()
    expect(readTarget({ ref: 'gh#1', instance: 'billing:kehikot.flows' })).toEqual({ kind: 'ref', ref: 'gh#1' })
    expect(heldAs(BILLING())).toEqual(BILLING())
    expect(targetName(BILLING())).toBe('kehikot.flows in space billing')
    expect(targetName({ kind: 'instance', instance: ':kehikot.flows' })).toBe('kehikot.flows in the project')
    expect(labelOf(BILLING(), null, null, null)).toBe('flows')
    expect(anchorOf({ target: BILLING() })).toEqual([{ whole: true }])
  })

  test('is in front in its space while its module’s container is, the same at every depth, whatever kehikko shows it', () => {
    const lists = [
      { id: 'a', targets: [targetKey(BILLING())] },
      { id: 'r', targets: ['instance::kehikot.flows'] },
      { id: 'b', targets: ['ref:gh#1'] },
    ]
    expect(following({ space: ['billing'], modules: ['kehikot.paper', FLOWS], kehikko: JOURNEY, lists })).toEqual([{ id: 'a', target: BILLING() }])
    /* A kehikko swap: the same space on another kehikko, or a host that says no kehikko. */
    expect(following({ space: ['billing'], modules: [FLOWS], kehikko: 'review', lists })).toEqual([{ id: 'a', target: BILLING() }])
    expect(following({ space: ['billing'], modules: [FLOWS], kehikko: null, lists })).toEqual([{ id: 'a', target: BILLING() }])
    /* The root space is a space like any other. */
    expect(following({ space: [], modules: [FLOWS], kehikko: JOURNEY, lists })).toEqual([{ id: 'r', target: { kind: 'instance', instance: ':kehikot.flows' } }])
    /* Another space, or another module picked out: not in front. */
    expect(following({ space: ['billing', 'sign-in'], modules: [FLOWS], kehikko: JOURNEY, lists })).toEqual([])
    expect(following({ space: ['billing'], modules: ['kehikot.paper'], kehikko: JOURNEY, lists })).toEqual([])
  })

  test('the store holds the instance, ticks it with no epic, and a kehikko swap keeps both', async () => {
    const { change, inFront, snapshot } = await import('../list/checklists.ts')
    const { list, item } = await aList()
    const held = change({ op: 'hold', id: list, target: BILLING(), by: 'a test' }, dir)
    expect(held.ok && held.said).toContain('is now held against kehikot.flows in space billing')
    const ticked = change({ op: 'tick', id: list, item, target: BILLING(), done: true, by: 'a test' }, dir)
    expect(ticked.ok).toBe(true)

    const at = (kehikko: string | null, space = ['billing']) =>
      inFront({ ladders: [], selection: [], following: { space, modules: [FLOWS], kehikko } }, dir).instances.map((one) => [one.checklist.id, one.target, one.done])
    expect(at(JOURNEY)).toEqual([[list, BILLING(), 1]])
    expect(at('review')).toEqual([[list, BILLING(), 1]])
    expect(at(JOURNEY, ['other'])).toEqual([])
    expect(snapshot(dir)!.checklists[list]!.targets).toEqual(['instance:billing:kehikot.flows'])
  })

  test('an older release’s hold on the kehikko showing the space is read through, with its ticks, and kept', async () => {
    const { change, inFront, snapshot } = await import('../list/checklists.ts')
    const { list, item } = await aList()
    await olderHold(list, item)

    const at = (kehikko: string | null, space: string[]) =>
      inFront({ ladders: [], selection: [], following: { space, modules: [FLOWS], kehikko } }, dir).instances.map((one) => [one.checklist.id, one.target, one.done])
    /* On that kehikko, in the space its ticks were for: the older run, ticked. */
    expect(at(JOURNEY, ['billing'])).toEqual([[list, flows('billing'), 1]])
    expect(at(JOURNEY, ['billing', 'sign-in'])).toEqual([[list, flows('billing'), 1]])
    /* No kehikko said, another kehikko, or the root space: an older hold names none of them. */
    expect(at(null, ['billing'])).toEqual([])
    expect(at('review', ['billing'])).toEqual([])
    expect(at(JOURNEY, [])).toEqual([])

    /* A hold on the instance takes over; the older hold and its ticks stay in the file. */
    expect(change({ op: 'hold', id: list, target: BILLING(), by: 'a test' }, dir).ok).toBe(true)
    expect(at(JOURNEY, ['billing'])).toEqual([[list, BILLING(), 0]])
    const file = snapshot(dir)!
    expect(file.checklists[list]!.targets).toContain(targetKey(flows()))
    expect(Object.keys(file.ticks[list]!)).toContain(targetKey(flows('billing')))
  })

  test('an older pair is still ticked where it is held and released, and never held anew', async () => {
    const { change } = await import('../list/checklists.ts')
    const { list, item } = await aList()
    await olderHold(list, item)
    expect(change({ op: 'tick', id: list, item, target: flows('billing'), done: false, by: 'a test' }, dir).ok).toBe(true)
    const released = change({ op: 'release', id: list, target: flows(), by: 'a test' }, dir)
    expect(released.ok && released.said).toContain('is no longer held against kehikot.flows on kehikko journey')
    const again = change({ op: 'hold', id: list, target: flows(), by: 'a test' }, dir)
    expect(!again.ok && again.error).toContain('held against its instance in a space')
    const onOther = change({ op: 'tick', id: list, item, target: { kind: 'kehikko', kehikko: 'review', module: FLOWS, epic: 'billing' }, done: true, by: 'a test' }, dir)
    expect(!onOther.ok && onOther.error).toContain('held against its instance in a space')
  })

  test('/api/here answers with the space’s list, whatever kehikko asks', async () => {
    const { change } = await import('../list/checklists.ts')
    const { answerAt: answer } = await import('../doors.ts')
    const { list } = await aList()
    change({ op: 'hold', id: list, target: BILLING(), by: 'a test' }, dir)
    type Here = { instances: { checklist: { id: string }; target: unknown }[] }
    const ask = (more: Record<string, string>, modules: string[]) => {
      const query = new URLSearchParams({ project: dir, ...more })
      for (const module of modules) query.append('module', module)
      return (answer('GET', '/api/here', query, null, null)?.body as Here).instances.map((one) => [one.checklist.id, one.target])
    }
    expect(ask({ space: 'billing', kehikko: JOURNEY }, ['kehikot.paper', FLOWS])).toEqual([[list, BILLING()]])
    expect(ask({ space: 'billing', kehikko: 'review' }, [FLOWS])).toEqual([[list, BILLING()]])
    expect(ask({ space: 'billing' }, ['kehikot.paper'])).toEqual([])
    expect(ask({ space: '' }, [FLOWS])).toEqual([])
    expect(ask({ space: 'Not A Space' }, [FLOWS])).toEqual([])
  })

  test('an agent holds and ticks by instance, and is told to when it names a kehikko', async () => {
    const { list, item } = await aList()
    const held = await tool('hold_checklist', { checklist: list, instance: 'billing:kehikot.flows' })
    expect(held.isError).toBe(false)
    expect(held.text).toContain('is now held against kehikot.flows in space billing')
    const ticked = await tool('check_item', { checklist: list, item, instance: 'billing:kehikot.flows', note: 'read them' })
    expect(ticked.isError).toBe(false)
    expect(ticked.text).toContain('instance:billing:kehikot.flows')
    const pair = await tool('hold_checklist', { checklist: list, kehikko: JOURNEY, module: FLOWS })
    expect(pair.isError).toBe(true)
    expect(pair.text).toContain('held against its instance in a space')
  })

  test('the edit page offers the modules in this space, and a press holds the list against one’s instance', () => {
    const edits: Edit[] = []
    const held = {
      checklist: { id: 'list1', name: 'What flows owe', at: '', by: 'the owner', origin: null, items: [], holds: 0, next: 0 },
      target: null,
      rows: [],
      done: 0,
      total: 0,
    } as unknown as Held
    const view = (space: string[] | null, targets: { target: Target; done: number }[] = []) => (
      <EditView
        held={held}
        targets={targets}
        modules={['kehikot.paper', FLOWS]}
        kehikko={{ key: JOURNEY, name: 'Journey' }}
        space={space}
        epic="billing"
        selection={[]}
        placed={null}
        outline={null}
        paperKnown={false}
        onEdit={(one) => edits.push(one)}
        onDone={() => {}}
        trouble={null}
        busy={false}
        room={room(900, 700)}
      />
    )
    const { container, rerender } = render(view(['billing']))
    fireEvent.click(container.querySelector('[data-switch]') as HTMLElement)
    expect(container.querySelector('[data-pick-space="billing"]')?.textContent).toContain('In this space, whatever kehikko shows it')
    fireEvent.click(container.querySelector(`[data-pick-target="instance:billing:${FLOWS}"]`) as HTMLElement)
    expect(edits).toEqual([{ op: 'hold', id: 'list1', target: BILLING() }])
    /* Held, it is a row with the module's name. */
    rerender(view(['billing'], [{ target: BILLING(), done: 0 }]))
    expect(container.querySelector(`[data-release="instance:billing:${FLOWS}"]`)?.textContent).toContain('flows')
    /* No project: nothing to hold a container against. */
    rerender(view(null))
    expect(container.querySelector('[data-pick-space]')).toBeNull()
  })
})

describe('an older release’s container on a kehikko, still read (#27)', () => {
  test('is spelled under the kehikko’s key and the module’s id, and reads back as itself', () => {
    expect(targetKey(flows())).toBe('kehikko:journey/kehikot.flows')
    expect(targetKey(flows('epic-a'))).toBe('kehikko:journey/kehikot.flows/epic-a')
    for (const target of [flows(), flows('epic-a')]) expect(readKey(targetKey(target))).toEqual(target)
    expect(readKey('kehikko:journey')).toBeNull()
    expect(readKey('kehikko:journey/kehikot.flows/')).toBeNull()
    expect(readKey('kehikko:journey/kehikot.flows/a/b')).toBeNull()
    expect(readKey('kehikko:Journey Board/kehikot.flows')).toBeNull()
  })

  test('is what a door reads when it is given a kehikko and a module, and is held as the pair', () => {
    expect(readTarget({ kehikko: JOURNEY, module: FLOWS })).toEqual(flows())
    expect(readTarget({ kehikko: JOURNEY, module: FLOWS, epic: 'epic-a' })).toEqual(flows('epic-a'))
    expect(readTarget({ kehikko: JOURNEY, epic: 'epic-a' })).toBeNull()
    expect(readTarget({ kehikko: 'Not A Key', module: FLOWS })).toBeNull()
    expect(readTarget({ epic: 'epic-a' })).toEqual({ kind: 'paper', epic: 'epic-a', section: null })
    expect(heldAs(flows('epic-a'))).toEqual(flows())
    expect(targetName(flows())).toBe('kehikot.flows on kehikko journey, whichever epic is open')
    expect(labelOf(flows('epic-a'), null, null, { key: JOURNEY, name: 'Journey' })).toBe('flows on Journey · epic-a')
  })
})

describe('how many targets one list is held against (#23)', () => {
  test('a list for every issue is held against far more than 64', async () => {
    const { change, targetsOf } = await import('../list/checklists.ts')
    const { list } = await aList('What an issue owes')
    for (let n = 1; n <= 200; n += 1) {
      const out = change({ op: 'hold', id: list, target: { kind: 'ref', ref: `gh#${n}` }, by: 'an agent' }, dir)
      if (!out.ok) throw new Error(`hold ${n}: ${out.error}`)
    }
    expect(targetsOf(list, dir)).toHaveLength(200)
  })

  test('there is no bound: a list past the old ten thousand is held against one more, and ticked there', async () => {
    const checklists = await import('../list/checklists.ts')
    expect('MAX_TARGETS' in checklists).toBe(false)
    const { change, targetsOf } = checklists
    const { list, item } = await aList('What an issue owes')

    /* Ten thousand and one targets, in the layout-1 file the cap was guarding,
       migrated on the next read rather than held one at a time. */
    const before = checklists.snapshot(dir)!
    rmSync(join(dir, KEHIKOT_DIR, moduleFolder(ID)), { recursive: true, force: true })
    mkdirSync(join(dir, KEHIKOT_DIR, moduleFolder(ID)), { recursive: true })
    before.checklists[list]!.targets = Array.from({ length: 10_001 }, (_, n) => `ref:gh#${n + 1}`)
    writeFileSync(join(dir, KEHIKOT_DIR, moduleFolder(ID), 'checklists.json'), JSON.stringify(before))

    const hold = change({ op: 'hold', id: list, target: { kind: 'ref', ref: 'gh#0' }, by: 'an agent' }, dir)
    expect(hold.ok && hold.said).toContain('is now held against gh#0')
    const tick = change({ op: 'tick', id: list, item, target: { kind: 'ref', ref: 'gh#20000' }, done: true, by: 'an agent' }, dir)
    expect(tick.ok && tick.said).toContain('is now held against gh#20000')
    expect(targetsOf(list, dir)).toHaveLength(10_003)
    expect(checklists.checklists(dir).lists[0]?.targets).toBe(10_003)
  })
})
