import { expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'

import { appliesText } from '../door/answers.ts'
import { runsFor } from '../list/runs.ts'
import { RunItems } from '../src/view/run-items.tsx'

for (const unknown of [true, false]) {
  const state = unknown ? 'Outcome unknown' : 'Cancelled'
  test(`${state} replaces a prior pass on the page and at the agent door`, () => {
    const project = mkdtempSync(join(tmpdir(), 'checklist-outcome-'))
    const folder = join(project, '.kehikot', 'runner')
    mkdirSync(folder, { recursive: true })
    const ref = '!44'
    const check = { label: 'verify', kind: 'verify', refs: [ref], epic: null }
    const runs = [
      { ...check, id: 'later', queuedAt: 2000, startedAt: 2100, finishedAt: 2500, state: 'cancelled', exit: null,
        ...(unknown ? { outcomeUnknown: true } : {}) },
      { ...check, id: 'earlier', queuedAt: 1000, startedAt: 1100, finishedAt: 1500, state: 'passed', exit: 0 },
    ]
    writeFileSync(join(folder, 'runs.json'), JSON.stringify({ version: 1, runs }))
    const items = runsFor(project, [ref]).runs[ref] ?? []
    expect(items).toHaveLength(1)
    expect(items[0]?.passed).toBe(false)
    const page = renderToStaticMarkup(<RunItems refName={ref} runs={items} busy={false} />)
    const agent = appliesText(project, { kind: 'ref', ref }, { type: 'mr' })
    expect(page).toContain(`data-state-word="true">${state}<`)
    expect(page).toContain('data-done="no"')
    expect(agent).toContain(`[ ] Tests pass: verify — ${state.toLowerCase()}`)
    for (const text of [page, agent]) {
      expect(text.includes('The job may still be running. Check the worker before retrying.')).toBe(unknown)
    }
  })
}
