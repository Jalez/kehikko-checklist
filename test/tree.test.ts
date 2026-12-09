import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { change, checklists } from '../list/checklists.ts'
import { dataDir } from '../store.ts'

/**
 * On the tree of spaces checklists are the whole project's, so they are Root's: `.kehikot/modules/checklist/`.
 * The flat `.kehikot/checklist/` moves there once, on the first read after the host moved the project, and is kept.
 */

let project = ''
beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'checklist-tree-'))
})
afterEach(() => rmSync(project, { recursive: true, force: true }))

/** What the host's own move leaves: Root's switch (`modules/host/space.json`) and a folder per space. */
function moveToTree(spaces: string[][] = []): void {
  mkdirSync(join(project, '.kehikot', 'modules', 'host'), { recursive: true })
  writeFileSync(join(project, '.kehikot', 'modules', 'host', 'space.json'), '{}')
  for (const ids of spaces) mkdirSync(join(project, '.kehikot', ...ids.flatMap((id) => ['spaces', id])), { recursive: true })
}

const flat = () => join(project, '.kehikot', 'checklist')
const root = () => join(project, '.kehikot', 'modules', 'checklist')
const names = () => checklists(project).lists.map((one) => one.name).sort()

describe('on the tree of spaces', () => {
  test('the flat folder moves to Root once, on the first read, and the old folder is kept as it was', () => {
    const made = change({ op: 'create', name: 'What a change owes', by: 'a test' }, project)
    expect(made.ok).toBe(true)
    const before = readFileSync(join(flat(), 'lists.json'), 'utf8')
    moveToTree([['auth'], ['auth', 'login']])

    expect(names()).toEqual(['What a change owes'])
    expect(readFileSync(join(root(), 'lists.json'), 'utf8')).toBe(before)
    expect(existsSync(join(root(), 'moved.json'))).toBe(true)

    /* Once: a later write goes to Root only, and the flat folder is never read or written again. */
    expect(change({ op: 'create', name: 'Release', by: 'a test' }, project).ok).toBe(true)
    expect(readFileSync(join(flat(), 'lists.json'), 'utf8')).toBe(before)
    writeFileSync(join(flat(), 'lists.json'), before.replace('What a change owes', 'Edited by hand in the old folder'))
    expect(names()).toEqual(['Release', 'What a change owes'])
    expect(dataDir(project).dir).toBe(join(realpathSync(project), '.kehikot', 'modules', 'checklist'))
  })

  test('a project with nothing to move writes Root’s folder from the start, never the flat one', () => {
    moveToTree()
    expect(change({ op: 'create', name: 'Fresh', by: 'a test' }, project).ok).toBe(true)
    expect(existsSync(join(root(), 'lists.json'))).toBe(true)
    expect(existsSync(flat())).toBe(false)
  })

  test('a Root folder that already holds something without the switch is refused, and nothing is written', () => {
    change({ op: 'create', name: 'Old', by: 'a test' }, project)
    moveToTree()
    mkdirSync(root(), { recursive: true })
    writeFileSync(join(root(), 'lists.json'), '{}')
    const made = change({ op: 'create', name: 'New', by: 'a test' }, project)
    expect(made.ok).toBe(false)
    expect(readFileSync(join(root(), 'lists.json'), 'utf8')).toBe('{}')
  })

  test('before the host moves the project, the flat folder is the store exactly as before', () => {
    expect(change({ op: 'create', name: 'Flat', by: 'a test' }, project).ok).toBe(true)
    expect(existsSync(join(flat(), 'lists.json'))).toBe(true)
    expect(existsSync(join(project, '.kehikot', 'modules'))).toBe(false)
  })
})

describe('a paper moved into the tree of spaces', () => {
  /* The paper module's move: its epic folder copied to the epic's space, `moved.json` naming it. */
  function paperMoved(): void {
    moveToTree([['thesis']])
    const at = join(project, '.kehikot', 'spaces', 'thesis', 'modules', 'paper', 'chapters')
    mkdirSync(at, { recursive: true })
    writeFileSync(join(at, '3_methods.tex'), '\\section{Design}\\label{sec:design}\n')
    mkdirSync(join(project, '.kehikot', 'modules', 'paper'), { recursive: true })
    writeFileSync(
      join(project, '.kehikot', 'modules', 'paper', 'moved.json'),
      JSON.stringify({ version: 1, at: '2026-12-09T00:00:00.000Z', moved: [{ from: '.kehikot/paper/thesis', to: '.kehikot/spaces/thesis/modules/paper' }] }),
    )
  }

  test('an id stored before the move names the file where it is now', async () => {
    const { filesNamed } = await import('../file/open.ts')
    paperMoved()
    expect(filesNamed(project, '.kehikot:paper:thesis:chapters:3_methods')).toEqual(['.kehikot/spaces/thesis/modules/paper/chapters/3_methods.tex'])
  })

  test('a path spelled from the paper is looked for in the epic space’s module folders', async () => {
    const { placeIn, placeNamed } = await import('../file/open.ts')
    paperMoved()
    expect(placeIn(project, 'thesis', 'chapters/3_methods.tex', null, null)?.file).toBe('.kehikot/spaces/thesis/modules/paper/chapters/3_methods.tex')
    expect(placeNamed(project, 'thesis', '.kehikot:paper:thesis:chapters:3_methods#sec:design')).toEqual({
      section: '.kehikot:spaces:thesis:modules:paper:chapters:3_methods#sec:design',
      other: null,
    })
  })
})
