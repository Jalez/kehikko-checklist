import { findWorkQueueWith } from '../workQueue.ts'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join } from 'node:path'

import { trackerRowSchema, type RunResult, type TrackerRow } from 'kehikot-module-protocol'
import { fakeKehikot, type FakeKehikot } from 'kehikot-module-protocol/testing'
import type { GherkinWorld } from 'kehikot-module-protocol/testing/gherkin'

import { MANIFEST, TICKET, answer } from '../doors.ts'
import type { Held, ItemInFront } from '../list/checklists.ts'
import { rolesFromMine, typeOfRow, type Angle, type ItemType, type RefsRead, type Role } from '../list/standing.ts'
import type { UndecidedRef } from '../list/standing.ts'
import type { Finished, Plan } from '../list/storage.ts'
import { ASK } from '../project.ts'
import { finishedOf } from '../src/view/storage.tsx'

/**
 * The world of one scenario: the real Checklist in-process, in a temporary project, against the protocol's stand-in
 * Kehikot (`fakeKehikot`, held to Checklist's manifest as Kehikot holds it).
 *
 * The door is the module's `answer` (`doors.ts`), called as the host relays an agent's MCP call. The page is what
 * `src/app.tsx` and `src/store/ask.ts` do, without React: it reads the host's tracker for the refs in front
 * (`tracker.get`, made into types and roles with the page's own `typeOfRow` and `rolesFromMine`), asks this module's
 * routes with the same query the page's wire builds (`whatIsHere`), and writes with the ticket the page is served.
 * Every project path is put to the stand-in host first, as Kehikot vouches for it.
 */

export interface Told {
  text: string
  failed: boolean
}

export interface Here {
  instances: Held[]
  items: ItemInFront[]
  undecided: UndecidedRef[]
  nowhere: boolean
  trouble: string | null
}

export class ChecklistWorld implements GherkinWorld {
  front?: import('../list/aim.ts').InFront
  readonly dir: string
  /** A folder beside the project that no project holds: what a path out of the project reaches. */
  readonly outside: string
  readonly host: FakeKehikot
  /** The refs the person has picked on the canvas, in order. */
  picked: string[] = []
  /** The epic whose paper is in front, and the place in it the reader is at. */
  epic: string | null = null
  reading: { path: string; from: number | null; to: number | null } | null = null
  /** A module's container in a space, in front. */
  following: { space: string[]; modules: string[] } | null = null
  angle: Angle = 'auto'
  /** What the agent was told last at the door. */
  told: Told | null = null
  /** What the page was answered last for a press. */
  answered: Record<string, unknown> | null = null
  /** The reading page, as last read. */
  here: Here | null = null
  /** What a module that runs things has published in the project. */
  readonly runs: RunResult[] = []
  /** Storage, as the page last read it, and the purge last previewed. */
  storage: Record<string, unknown> | null = null
  plan: Plan | null = null
  /** Other modules standing in on this computer: how each mints a pass and answers for it, and what one was answered last. */
  readonly modules = new Map<string, { mint: () => string; answering: (url: unknown) => Promise<Response> }>()
  module: Record<string, unknown> | null = null
  /** The last news the page heard from this module's own announcements. */
  heard = 0
  /** Names the scenario gave things, to their ids: checklists, lines. */
  readonly ids = new Map<string, string>()
  private readonly kept = ASK.options

  constructor() {
    this.dir = realpathSync(mkdtempSync(join(tmpdir(), 'kehikko-checklist-project-')))
    this.outside = realpathSync(mkdtempSync(join(tmpdir(), 'kehikko-checklist-outside-')))
    this.host = fakeKehikot({ project: this.dir, projectName: 'Shop', projectId: 'shop-0001', modules: [MANIFEST] })
  }

  /** The stand-in host listens, and the door puts every project to it. */
  private async vouching(): Promise<void> {
    if (ASK.options !== this.kept) return
    ASK.options = { env: await this.host.env() }
  }

  /* ---------------------------------------------------------------- what the host knows */

  /** The tracker's reading of one ref, as the host's shared reading has it. */
  track(ref: string, over: Record<string, unknown>): void {
    const number = Number(ref.replace(/\D/g, '')) || 1
    const row = trackerRowSchema.parse({
      ref,
      tracker: 'github',
      host: 'github.com',
      repo: 'shop/app',
      number,
      kind: 'issue',
      state: 'open',
      title: `Item ${ref}`,
      url: `https://github.com/shop/app/issues/${number}`,
      readAt: '2026-12-10T08:00:00.000Z',
      ...over,
    })
    const all = this.host.held.get('') ?? []
    this.host.held.set('', [...all.filter((one) => one.ref !== ref), row])
  }

  /** A file of the project, written as it is. */
  write(path: string, text: string): void {
    const at = join(this.dir, path)
    mkdirSync(dirname(at), { recursive: true })
    writeFileSync(at, text)
  }

  /** A file in the folder outside the project. */
  writeOutside(path: string, text: string): void {
    const at = join(this.outside, path)
    mkdirSync(dirname(at), { recursive: true })
    writeFileSync(at, text)
  }

  /** `link` in the project made a symlink to `target` in the folder outside (`.` is that folder itself). */
  link(link: string, target: string): void {
    const at = join(this.dir, link)
    mkdirSync(dirname(at), { recursive: true })
    symlinkSync(target === '.' ? this.outside : join(this.outside, target), at)
  }

  /**
   * A path or an id as a scenario spells an attack on the fence. `ELSEWHERE` is the name of the folder outside, so
   * `../ELSEWHERE/secret.tex` climbs out of the project into it, and `/OUTSIDE` is that folder's absolute path.
   */
  spelled(path: string): string {
    return path
      .replaceAll('/OUTSIDE', this.outside)
      .replaceAll('ELSEWHERE', basename(this.outside))
  }

  /** A path the page is handed as a passage: absolute, under the project unless it says otherwise. */
  passagePath(path: string): string {
    const spelled = this.spelled(path)
    return isAbsolute(spelled) ? spelled : join(this.dir, spelled)
  }

  /** The tracker's row for one ref. */
  row(ref: string): TrackerRow {
    const found = (this.host.held.get('') ?? []).find((one) => one.ref === ref)
    if (!found) throw new Error(`the tracker has not read ${ref}`)
    return found
  }

  /** The refs the tracker reads as finished, as the page's Storage takes them from the host's reading (`finishedOf`). */
  finished(): Finished[] | null {
    return finishedOf({ at: '2026-12-10T08:00:00.000Z', rows: this.host.held.get('') ?? [] } as never)
  }

  read(path: string): string | null {
    const at = join(this.dir, path)
    return existsSync(at) ? readFileSync(at, 'utf8') : null
  }

  /* ---------------------------------------------------------------- the door */

  async call(tool: string, args: Record<string, unknown>): Promise<Told> {
    await this.vouching()
    const said = await answer(
      'POST',
      '/mcp',
      new URLSearchParams(),
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: { project: this.dir, agent: 'Claude', ...args } } },
      null,
    )
    const result = (said?.body as { result?: { content?: { text: string }[]; isError?: boolean } } | null)?.result
    this.told = { text: result?.content?.map((one) => one.text).join('\n') ?? '', failed: result?.isError === true }
    return this.told
  }

  /** The tools the door lists to an agent. */
  async tools(): Promise<string[]> {
    const said = await answer('POST', '/mcp', new URLSearchParams(), { jsonrpc: '2.0', id: 1, method: 'tools/list' }, null)
    return ((said?.body as { result?: { tools?: { name: string }[] } } | null)?.result?.tools ?? []).map((one) => one.name)
  }

  /* ---------------------------------------------------------------- the page */

  /** A GET of this module's own route, as the page's `ask` makes it. */
  async get(path: string, query: Record<string, string | string[] | null>): Promise<Record<string, unknown>> {
    await this.vouching()
    const asked = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value === null) continue
      for (const one of Array.isArray(value) ? value : [value]) asked.append(key, one)
    }
    const said = await answer('GET', path, asked, null, null)
    return (said?.body ?? {}) as Record<string, unknown>
  }

  /** A press on the page: a POST with the page's ticket, or (`ticket: null`) one from anywhere else. */
  async press(path: string, body: Record<string, unknown>, ticket: string | null = TICKET): Promise<Record<string, unknown>> {
    await this.vouching()
    const said = await answer('POST', path, new URLSearchParams(), { project: this.dir, ...body }, ticket)
    this.answered = (said?.body ?? {}) as Record<string, unknown>
    return this.answered
  }

  /** What the page knows of the refs in front from the host's tracker reading: their types and the person's roles. */
  async tracked(): Promise<RefsRead | null> {
    if (!this.picked.length) return null
    const reading = (await this.host.request('tracker.get', { refs: this.picked })) as { rows: TrackerRow[] }
    const types: Record<string, ItemType> = Object.create(null)
    const roles: Record<string, Role[]> = Object.create(null)
    for (const row of reading.rows) {
      if (!this.picked.includes(row.ref)) continue
      types[row.ref] = typeOfRow(row)
      const own = rolesFromMine(row.myRoles)
      if (own) roles[row.ref] = own
    }
    return { types, roles, epics: {} }
  }

  /** The reading page reads what is in front, as `whatIsHere` asks it. */
  async look(): Promise<Here> {
    const read = await this.tracked()
    const at = this.reading
    const body = await this.get('/api/here', {
      project: this.dir,
      epic: this.epic,
      doc: this.epic && at ? [at.from !== null && at.to !== null ? `${at.path}\t${at.from}\t${at.to}` : at.path] : [],
      refs: this.picked.length ? this.picked.join(' ') : null,
      space: this.following ? this.following.space.join('/') : null,
      module: this.following ? this.following.modules : [],
      type: read ? Object.entries(read.types).map(([ref, type]) => `${ref}\t${type}`) : [],
      roles: read ? Object.entries(read.roles).map(([ref, roles]) => `${ref}\t${roles.join(',')}`) : [],
      angle: this.angle === 'auto' ? null : this.angle,
      paper: this.epic && at ? '1' : null,
    })
    this.here = {
      instances: Array.isArray(body.instances) ? (body.instances as Held[]) : [],
      items: Array.isArray(body.items) ? (body.items as ItemInFront[]) : [],
      undecided: Array.isArray(body.undecided) ? (body.undecided as UndecidedRef[]) : [],
      nowhere: body.nowhere === true,
      trouble: typeof body.trouble === 'string' ? body.trouble : null,
    }
    return this.here
  }

  /** A checklist's id by the name it was given. */
  listId(name: string): string {
    const known = this.ids.get(`list:${name}`)
    if (known) return known
    throw new Error(`no checklist called ${JSON.stringify(name)} was made in this scenario`)
  }

  /** A line's id by its words, on the list named. */
  async itemId(list: string, text: string): Promise<string> {
    const body = await this.get('/api/checklist', { project: this.dir, id: this.listId(list) })
    const held = body.held as Held | undefined
    const row = held?.rows.find((one) => one.item.text === text)
    if (!row) throw new Error(`${list} has no line ${JSON.stringify(text)}; it has ${JSON.stringify(held?.rows.map((one) => one.item.text) ?? [])}`)
    return row.item.id
  }

  async end(): Promise<void> {
    await findWorkQueueWith(null)
    ASK.options = this.kept
    await this.host.close()
    rmSync(this.dir, { recursive: true, force: true })
    rmSync(this.outside, { recursive: true, force: true })
  }
}
