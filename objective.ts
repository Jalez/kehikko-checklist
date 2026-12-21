import { checklistEvaluateParams, checklistEvaluation, type ChecklistEvaluation, type TrackerRow } from 'kehikot-module-protocol'
import type { Reply } from 'kehikot-module-protocol/serve'
import { inFront, type Held } from './list/checklists.ts'
import { factOf, staleness } from './list/evidence.ts'
import { stateOf } from './list/shapes.ts'
import { NOTHING_READ, typeOfRow } from './list/standing.ts'
import { part } from './list/targets.ts'
import { resolveProject } from './project.ts'

type Verdict = ChecklistEvaluation['items'][number]

// A fact supports a judgment. It never makes a tick or grants permission to replace one.
function verdict({ item, done }: Held['rows'][number], row: TrackerRow): Verdict {
  const say = (state: Verdict['state'], why: string): Verdict =>
    ({ id: item.id, state, reason: (why + ' — ' + item.text).slice(0, 200) })
  const state = stateOf(done)
  if (state === 'na') return say('met', 'Not applicable')
  if (item.fact) {
    const now = factOf(row, item.fact)
    if (!now || (item.fact === 'pipeline' && (!row.headSha || !row.baseSha || row.pipelineSha !== row.headSha))) {
      return say('unknown', 'Missing current ' + item.fact + ' evidence')
    }
    if (done?.evidence?.fact !== item.fact) return say('unknown', 'No recorded ' + item.fact + ' evidence')
    if (item.fact === 'pipeline' && (!done.evidence.sha || !done.evidence.baseSha)) {
      return say('unknown', 'Missing recorded source or target revision')
    }
    const stale = staleness(done.evidence, row)
    if (stale) return say(done.viaMcp ? 'unmet' : 'human', stale)
  }
  if (state === 'passed') return say('met', 'Passed')
  if (!done || !done.viaMcp) return say('human', state === 'unchecked' ? 'Needs judgment' : state)
  return say('unmet', state)
}

/** Host calls this read-only route even when no page is open. It owns matching, readiness and retries. */
export async function evaluateObjective(body: unknown): Promise<Reply> {
  const parsed = checklistEvaluateParams.safeParse(body)
  const bad = (error: string, status = 400) => ({ status, body: { error } })
  if (!parsed.success) return bad('Invalid checklist evaluation request.')
  const { project, row, override } = parsed.data
  const ref = part(row.ref)
  if (!ref || row.kind !== 'change' || row.state !== 'open') return bad('Expected an open change.')
  const at = await resolveProject(project)
  if (!at.ok) return bad(at.error)
  const type = typeOfRow(row)
  const { items, instances, trouble } = inFront({
    ladders: [], selection: [ref], read: { ...NOTHING_READ, types: { [ref]: type } },
    choices: override ? { [type]: override } : {},
  }, at.path)
  if (trouble) return bad(trouble, 500)
  const held = instances.find(one => one.checklist.id === items[0]?.chosen?.id && !one.checklist.only &&
    one.target?.kind === 'ref' && one.target.ref === ref)
  const result = checklistEvaluation.safeParse({
    checklist: held?.checklist.id ?? null,
    items: held?.rows.map(line => verdict(line, row)) ?? [],
  })
  return result.success ? { status: 200, body: result.data } : bad('Cannot report the full checklist.', 500)
}
