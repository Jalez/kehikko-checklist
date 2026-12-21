import { expect } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { checklistEvaluation, objectiveControlParams, type ObjectiveStatus } from 'kehikot-module-protocol'
import { beforeInfo } from 'kehikot-module-protocol/serve'
import { defineSteps } from 'kehikot-module-protocol/testing/gherkin'
import { forRefBefore } from '../forRef.ts'
import { EVALUATE_PATH } from '../list/for-ref-paths.ts'
import { ObjectiveLine, objectiveCommand } from '../src/view/objective.tsx'
import type { ChecklistWorld } from './world.ts'

const ref = 'gh#300'
async function evaluate(w: ChecklistWorld, over = {}, params = {}, browser = false) {
  const request = new Request('http://127.0.0.1:7860' + EVALUATE_PATH, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(browser ? { origin: 'http://127.0.0.1:7860' } : {}) },
    body: JSON.stringify({ project: w.dir, kehikko: 'demo', row: { ...w.row(ref), ...over }, ...params }),
  })
  const response = await forRefBefore()(request, beforeInfo(request))
  if (!response) throw new Error('No evaluation route')
  return response
}

async function result(w: ChecklistWorld, over = {}, params = {}) {
  const response = await evaluate(w, over, params)
  expect(response.status).toBe(200)
  return checklistEvaluation.parse(await response.json())
}

function line(w: ChecklistWorld, state: ObjectiveStatus['state']) {
  return renderToStaticMarkup(<ObjectiveLine item={w.here!.items[0]} press={() => {}} busy={false}
    status={{ state, checkedAt: '2026-12-10T08:00:00Z', items: [
      { ref, state: 'working', reason: 'Repairing conflict' },
      { ref: 'gh#9', state: 'human', reason: 'Unrelated judgment' },
    ] }} />)
}

export const objectiveSteps = defineSteps<ChecklistWorld>(define => {
  define('maintenance offers a checklist choice instead of starting', async w => {
    expect(await result(w)).toEqual({ checklist: null, items: [] })
    expect(line(w, 'off')).toContain('Choose a checklist')
    expect(line(w, 'off')).not.toContain('Keep satisfied')
  })
  define("maintenance offers start and only shows the picked change's status with pause, resume and stop", w => {
    expect(line(w, 'off')).toContain('Keep satisfied')
    const active = line(w, 'active')
    for (const text of ['Last checked', 'Repairing conflict', 'Pause', 'Stop', 'descendants']) expect(active).toContain(text)
    expect(active).not.toContain('Unrelated judgment')
    expect(line(w, 'paused')).toContain('Resume')
    const choices = { pr: 'review', mr: 'quality', issue: 'excluded' }
    expect(objectiveCommand('start', choices)).toEqual({ action: 'start', overrides: { pr: 'review', mr: 'quality' } })
    for (const action of ['pause', 'resume', 'stop'] as const) expect(objectiveCommand(action, choices)).toEqual({ action })
    expect(objectiveControlParams.safeParse({ action: 'start', space: [], merge: true }).success).toBe(false)
  })
  define('the host reads Review by default and Extra only with its override', async w => {
    expect(await result(w)).toMatchObject({ checklist: w.listId('Review'), items: [{ state: 'human' }] })
    const extra = await result(w, {}, { override: w.listId('Extra') })
    expect(extra.checklist).toBe(w.listId('Extra'))
    expect(extra.items.map(i => i.id)).toEqual([await w.itemId('Extra', 'Check wording')])
    expect(await result(w, {}, { override: 'gone' })).toEqual({ checklist: null, items: [] })
  })
  define('the evaluation refuses browser calls, other projects and closed changes', async w => {
    expect((await evaluate(w, {}, {}, true)).status).toBe(403)
    expect((await evaluate(w, {}, { project: w.outside })).status).toBe(400)
    expect((await evaluate(w, { state: 'closed' })).status).toBe(400)
  })
  define('the tracker identifies both revisions and the passing run', w => {
    w.track(ref, { kind: 'change', headSha: 'abc', baseSha: 'def', pipelineSha: 'abc', pipeline: 'success' })
  })
  define('maintenance distinguishes current, missing, stale and canceled evidence', async w => {
    const state = async (over: object) => (await result(w, over)).items[0]?.state
    expect(await state({})).toBe('met')
    for (const missing of ['headSha', 'baseSha', 'pipelineSha', 'pipeline']) expect(await state({ [missing]: undefined })).toBe('unknown')
    expect(await state({ pipelineSha: 'older' })).toBe('unknown')
    expect(await state({ baseSha: 'new' })).toBe('human')
    expect(await state({ pipeline: 'canceled' })).toBe('human')
  })
})
