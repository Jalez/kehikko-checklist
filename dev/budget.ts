/**
 * The cost budget of a big folder: `bun run check:budget`, run by CI.
 *
 * A list may be held against any number of targets (layout 2, `list/book.ts`), and that is only true while a read
 * pays for what is in front and a tick rewrites one bucket. This builds one list held against fifty thousand refs —
 * through the migration from a layout-1 file, with a tick on every tenth, which is what the old cap guarded against —
 * and holds a context, the list of every checklist, a tick and a hold to bounds that are generous for a slow CI machine
 * and an order of magnitude under reading the whole store. It prints what it measured and exits 1 over a bound.
 *
 * A measurement, not a behaviour: what the module does is walked by the scenarios in `behaviour/`.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { KEHIKOT_DIR, moduleFolder } from 'kehikot-module-protocol'

import { change, checklists, inFront } from '../list/checklists.ts'
import { ID } from '../manifest.ts'

const N = 50_000
const BUDGET_MS = { context: 25, list: 25, tick: 50, hold: 50 }

/** Every file under a folder, path and bytes, as one string per file. */
function files(dir: string): string[] {
  if (!existsSync(dir)) return []
  const out: string[] = []
  const walk = (at: string, rel: string) => {
    for (const name of readdirSync(at).sort()) {
      const path = join(at, name)
      if (statSync(path).isDirectory()) walk(path, `${rel}${name}/`)
      else out.push(`${rel}${name}\n${readFileSync(path, 'utf8')}`)
    }
  }
  walk(dir, '')
  return out
}

const time = (run: () => void, times = 20): number => {
  const start = performance.now()
  for (let i = 0; i < times; i += 1) run()
  return (performance.now() - start) / times
}

const dir = mkdtempSync(join(tmpdir(), 'checklist-budget-'))
const problems: string[] = []
try {
  const folder = join(dir, KEHIKOT_DIR, moduleFolder(ID))
  const keys = Array.from({ length: N }, (_, n) => `ref:gh#${n + 1}`)
  const ticks: Record<string, Record<string, unknown>> = {}
  for (let n = 0; n < N; n += 10) ticks[keys[n]!] = { i1: { at: '2026-02-01T00:00:00.000Z', by: 'claude', viaMcp: true } }
  const item = { id: 'i1', text: 'x', at: '2026-01-01T00:00:00.000Z', by: 'somebody' }
  const legacy = { checklists: { abc: { id: 'abc', name: 'Old', at: '2026-01-01T00:00:00.000Z', by: 'somebody', origin: null, items: [item], targets: keys } }, ticks: { abc: ticks } }
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'checklists.json'), JSON.stringify(legacy))

  let t = performance.now()
  const held = checklists(dir).lists[0]?.targets
  const migrated = performance.now() - t
  if (held !== N) problems.push(`the migrated list is held against ${held} targets, not ${N}`)

  const context = time(() => {
    const got = inFront({ ladders: [], selection: ['gh#12345', 'gh#41'] }, dir)
    if (got.instances.length !== 2) throw new Error('both refs are held')
  })
  const list = time(() => checklists(dir))

  const before = new Set(files(folder))
  t = performance.now()
  const ticked = change({ op: 'tick', id: 'abc', item: 'i1', target: { kind: 'ref', ref: 'gh#777' }, done: true, by: 'the budget' }, dir)
  const tick = performance.now() - t
  if (!ticked.ok) problems.push(`the tick was refused: ${ticked.error}`)
  const changed = files(folder).filter((one) => !before.has(one)).map((one) => one.split('\n')[0])
  if (changed.length !== 1 || !/^targets\/abc\/[0-9a-f]{2}\.json$/.test(changed[0] ?? '')) problems.push(`a tick changed ${JSON.stringify(changed)}, not one bucket`)

  const hold = time(() => {
    const out = change({ op: 'hold', id: 'abc', target: { kind: 'ref', ref: `gh#${N + 1 + Math.floor(Math.random() * 1e9)}` }, by: 'the budget' }, dir)
    if (!out.ok) throw new Error(out.error)
  }, 10)

  const measured = { context, list, tick, hold }
  console.log(
    `${N} targets, ${N / 10} ticks: migration ${migrated.toFixed(0)} ms; context ${context.toFixed(2)} ms; `
    + `every checklist ${list.toFixed(2)} ms; tick ${tick.toFixed(2)} ms; hold ${hold.toFixed(2)} ms`,
  )
  for (const [name, ms] of Object.entries(measured)) {
    const bound = BUDGET_MS[name as keyof typeof BUDGET_MS]
    if (ms >= bound) problems.push(`${name} took ${ms.toFixed(2)} ms, over its ${bound} ms`)
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}

if (problems.length) {
  console.error(`check:budget fails:\n  - ${problems.join('\n  - ')}`)
  process.exit(1)
}
console.log('check:budget: within budget.')
