import { expect } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { narrowToFocus } from 'kehikot-module-protocol'
import { defineSteps } from 'kehikot-module-protocol/testing/gherkin'
import { clickedLine, forPicked, inFrontOf, setAside } from '../list/aim.ts'
import { anchorOf, readParts } from '../list/focus.ts'
import { levelOf, progressOf, workingOn } from '../list/glance.ts'
import type { Held } from '../list/checklists.ts'
import { ASK } from '../project.ts'
import { ItemGlance, ItemLine } from '../src/components/glance.tsx'
import { footerItems } from '../src/wire/footer.ts'
import { findWorkQueueWith } from '../workQueue.ts'
import type { ChecklistWorld } from './world.ts'

function front(aim: 'follow' | 'all') {
  return inFrontOf({ aim, selection: ['gh#105'], passage: null, containers: [
    { module: 'demo.editor', selected: false, refs: [], documents: [] },
    { module: 'demo.board', selected: true, refs: ['gh#106'], documents: [] },
  ] })
}

export const contextSteps = defineSteps<ChecklistWorld>(define => {
  define('Review is assigned to Editor and only Board is picked', async w => {
    const saved = await w.press('/api/checklist', { op: 'for', id: w.listId('Review'), module: 'demo.editor', present: ['demo.editor'] })
    expect(saved).toMatchObject({ ok: true })
    await w.look()
    w.front = front('follow')
  })
  define('Review is set aside and the page explains why gh#105 is hidden', w => {
    expect(forPicked(w.here!.instances, w.front!).aside).toEqual(['demo.editor'])
    expect(clickedLine(setAside(w.front!, w.picked)!)).toContain('You clicked gh#105, but board is picked out')
  })
  define('the person shows the clicked issue instead', w => { w.front = front('all') })
  define('Review and gh#105 are in front', w => {
    expect(w.front!.refs).toContain('gh#105')
    expect(forPicked(w.here!.instances, w.front!).instances.map(i => i.checklist.name)).toEqual(['Review'])
  })
  define('the person picks the part naming only gh#106', async w => {
    w.picked = ['gh#105', 'gh#106']
    const { instances } = await w.look()
    expect(instances).toHaveLength(2)
    const parts = readParts(JSON.stringify([{ id: 'later', heading: 'Later', picked: true, refs: ['gh#106'] }]))
    w.here!.instances = narrowToFocus(parts, instances, one => anchorOf(one)).shown
  })
  define('only the checklist for gh#106 remains', w => {
    expect(w.here!.instances.map(i => i.target)).toEqual([{ kind: 'ref', ref: 'gh#106' }])
  })
  define('the expanding glance and footer show one passed, one failing and Pending underway', w => {
    const lists = w.here!.instances
    const concerns = { name: 'gh#105', kind: 'Issue', title: null }
    expect([70, 180, 300, 600].map(h => levelOf(600, h))).toEqual(['line', 'glance', 'items', 'full'])
    const line = renderToStaticMarkup(<ItemLine concerns={concerns} lists={lists} />)
    const tiles = renderToStaticMarkup(<ItemGlance concerns={concerns} lists={lists} now={Date.now()} />)
    expect(line).toContain('1/3')
    for (const word of ['data-ring', 'data-sparkline', '1/3', 'Failing', 'Pending']) expect(tiles).toContain(word)
    const footer = footerItems({ view: 'here', trouble: null, troubleInBar: false,
      concerns: { said: 'gh#105', more: 0 }, progress: progressOf(lists), working: workingOn(lists).map(i => i.text) })
    expect(footer).toContainEqual(expect.objectContaining({ id: 'progress', text: '1/3' }))
    expect(footer).toContainEqual(expect.objectContaining({ id: 'failing', text: '1 failing' }))
    expect(footer).toContainEqual(expect.objectContaining({ id: 'working', text: 'Working: Pending' }))
  })
  define('the host offers Build Lane for verification', async () => {
    await findWorkQueueWith(async () => [{ module: 'demo.lane', name: 'Lane', placed: true,
      descriptor: { name: 'Build Lane', run: { test: 'lane {command}' }, tool: 'lane_run' } }])
  })
  define('another project holds the Release list', async w => {
    ASK.options = { env: { KEHIKOT_ORIGINS: 'http://127.0.0.1:1' }, fetch: (async input => {
      const url = new URL(String(input))
      const path = url.searchParams.get('path')
      return Response.json({ ok: true, project: url.pathname === '/host/is-project' && (path === w.dir || path === w.outside), path })
    }) as typeof fetch }
    const source = await w.press('/api/checklist', { project: w.outside, op: 'create', name: 'Release' })
    expect(source.ok).toBe(true)
    w.ids.set('source', String(source.id))
    expect((await w.press('/api/checklist', { project: w.outside, op: 'add', id: source.id, text: 'Tag' })).ok).toBe(true)
  })
  define('the person imports Release', async w => {
    const result = await w.press('/api/checklist', { op: 'import', from: w.outside, id: w.ids.get('source') })
    expect(result.ok).toBe(true)
    w.ids.set('copy', String(result.id))
  })
  define('the copy and original both contain Tag', async w => {
    for (const [project, key] of [[w.dir, 'copy'], [w.outside, 'source']] as const) {
      const result = await w.get('/api/checklist', { project, id: w.ids.get(key)! })
      expect((result.held as Held).rows.map(r => r.item.text)).toEqual(['Tag'])
    }
  })
  define('the project holds a layout one Release list with Tag ticked on gh#105', w => {
    const stamp = { at: '2025-01-01T10:00:00Z', by: 'Owner' }
    w.write('.kehikot/checklist/checklists.json', JSON.stringify({
      checklists: { abcd1234: { ...stamp, id: 'abcd1234', name: 'Release', items: [{ ...stamp, id: 'abcd5678', text: 'Tag' }] } },
      ticks: { abcd1234: { 'ref:gh#105': { abcd5678: stamp } } },
    }))
    w.track('gh#105', {})
  })
})
