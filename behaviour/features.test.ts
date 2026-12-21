import { objectiveSteps } from './steps-objective.tsx'
import { contextSteps } from './steps-context.tsx'
import { describe, test } from 'bun:test'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { runFeatures } from 'kehikot-module-protocol/testing/gherkin'

import { agentSteps } from './steps-agent.ts'
import { moduleSteps } from './steps-modules.ts'
import { pageSteps } from './steps-page.ts'
import { personSteps } from './steps-person.ts'
import { ChecklistWorld } from './world.ts'

/**
 * The hand-written features in this folder, run end to end against the real Checklist (`world.ts`). Every scenario
 * names the use cases it covers (`docs/use-cases.md`); a use case with none is in `uncovered.json` with its reason,
 * and that file only shrinks. Fails on a sentence with no definition or more than one, and on a definition no feature
 * uses.
 */
const features = readdirSync(import.meta.dir)
  .filter((name) => name.endsWith('.feature'))
  .sort()
  .map((name) => ({ file: `behaviour/${name}`, text: readFileSync(join(import.meta.dir, name), 'utf8') }))

const known = [...readFileSync(join(import.meta.dir, '..', 'docs', 'use-cases.md'), 'utf8').matchAll(/\*\*(UC-CHECKLIST-\d+)\*\*/g)].map((one) => one[1]!)
const uncovered = Object.keys(JSON.parse(readFileSync(join(import.meta.dir, 'uncovered.json'), 'utf8')) as Record<string, string>)

runFeatures({
  features,
  steps: [...objectiveSteps, ...contextSteps, ...personSteps, ...pageSteps, ...agentSteps, ...moduleSteps],
  world: async () => new ChecklistWorld(),
  runner: { describe, test },
  useCases: { known, uncovered },
  main: process.env.GITHUB_REF_NAME === 'main',
})
