import type { ItemType } from '../../list/standing.ts'
import { AskFailed, PAGE_STALE, ask, replied } from 'kehikot-module-protocol/client'

import type { Held, ItemInFront, RuleInput, Summary } from '../../list/checklists.ts'
import type { Outline, OutlineFile, OutlineSection } from '../../file/outline.ts'
import type { Placed } from '../../list/scope.ts'
import type { Target } from '../../list/targets.ts'
import type { Following } from '../../list/holding.ts'
import type { Evidence, Fact } from '../../list/evidence.ts'
import type { TickState } from '../../list/shapes.ts'
import type { Shown } from '../../list/aim.ts'
import type { Angle, RefsRead, UndecidedRef } from '../../list/standing.ts'
import type { Finished, Plan, Report, Scope } from '../../list/storage.ts'
import type { RunItem } from '../../list/runs.ts'

/**
 * Talking to this app's own server, which is the same origin this page came
 * from.
 *
 * ## Why these are plain relative fetches and it is worth saying so
 *
 * `/api/here`, `/api/checklists` and `/api/checklist` are relative paths, so
 * the browser resolves them against the document — which is
 * `http://127.0.0.1:7860/app`, framed or not, because this module declares
 * `storage: true` and therefore keeps its origin. Every request below is an
 * ordinary same-origin request: no preflight, no CORS header offered to
 * anybody, and no way for a page in another tab to make one of them. The essay
 * in `manifest.ts` is why that was worth the declaration.
 *
 * ## The types come from the server's own files
 *
 * `Held`, `Summary` and `Target` are imported from `list/` above the `src/`
 * boundary, AS TYPES, and are erased at build. That is deliberate rather than
 * lazy: these shapes are decided in one place and drawn in another, and a
 * hand-written copy on this side would be a second definition that silently
 * disagrees the first time a row grows a field. The wire between this page and
 * this server is not a wire between two programs — it is one program with a
 * socket in the middle.
 *
 * `import type` and not a value import, and that is load-bearing rather than
 * tidy: `list/checklists.ts` imports `node:fs`, and a value import would drag it
 * into the browser bundle. `tsc` would say nothing, `bun test` would say nothing,
 * and the only symptom would be a page that loads and never answers the host's
 * greeting. `list/targets.ts`, `list/scope.ts` and `list/holding.ts` touch no
 * node module at all and are imported for their functions on purpose — target
 * identity has to be spelled the same on both sides of that socket or the page
 * asks about a target the server does not have.
 */

/*
 * Every read below is the protocol's `replied(await ask(…))`. These doors say what is wrong IN the
 * body — `nowhere`, `trouble`, an `error` beside `ok: false` — so a body the server sent is handed
 * back whether or not the server called it a success, and each reader takes what it understands
 * from it. What is thrown, as the protocol's `AskFailed`, is the other thing entirely: nothing
 * answered (`down`), or this page is older than its server (`stale`). `ask()` has by then told
 * `useServerStanding`, which is what draws the cover in `App`.
 */

/** Whether a failed read was the server not being there (or being a newer one), rather than an answer. */
export function unanswered(caught: unknown): boolean {
  return caught instanceof AskFailed && caught.kind !== 'refused'
}

export type { Held, ItemInFront, Outline, OutlineFile, OutlineSection, Placed, RuleInput, Shown, Summary, Target }

/**
 * Which project every request below is about.
 *
 * ## Why it is on the wire at all, when the server is on this machine too
 *
 * Because the server cannot know it. This app's store moved into the project —
 * `<projectPath>/.kehikot/checklist/` (`lists.json` and `targets/`, see `list/book.ts`) — and the only thing that says which
 * project a container is showing is `kehikot.context.projectPath`, which arrives at
 * THIS page over the frame. The server has no host, no canvas and no way to ask;
 * a server that guessed would be answering about some other folder.
 *
 * So it rides on every request, read and write alike — `project` in each query below — and a
 * request without one is answered with a sentence rather than with somebody else's lists.
 */

/**
 * What comes back when there is no project to read from.
 *
 * Carried as its own field rather than as an empty list, all the way from
 * `list/checklists.ts`, because "this project has no checklists" and "nothing
 * said which project" draw two different screens and send a reader to two
 * different places. Flattening them is the failure this app argues against
 * everywhere else.
 */
export interface Everything {
  lists: Summary[]
  trouble: string | null
  nowhere: boolean
}

/** Every checklist in the open project: the screen behind `All checklists`. */
export async function everyChecklist(projectPath: string | null): Promise<Everything> {
  const body = replied(
    await ask<{ lists?: unknown; trouble?: unknown; nowhere?: unknown }>('/api/checklists', { query: { project: projectPath || null } }),
  )
  return {
    lists: Array.isArray(body.lists) ? (body.lists as Summary[]) : [],
    trouble: typeof body.trouble === 'string' ? body.trouble : null,
    nowhere: body.nowhere === true,
  }
}

/**
 * Where the reader is pointing, as this page holds it: the wire's flattened
 * string, parsed once.
 *
 * The parse lives here rather than in `use-kehikot.ts` because this is the file
 * that spells it back onto a request, and a value that is flattened in one file
 * and re-inflated in another is a format with two owners. See the essay on
 * `passage` in the hook for why it travels flat at all.
 */
export interface Pointing {
  path: string
  from: number | null
  to: number | null
}

export function pointing(passage: string): Pointing | null {
  if (!passage) return null
  const [path, , from, to] = passage.split('\t')
  if (!path) return null
  const start = from === '' || from === undefined ? null : Number(from)
  const end = to === '' || to === undefined ? null : Number(to)
  const ranged = start !== null && end !== null && Number.isFinite(start) && Number.isFinite(end) && end > start
  return { path, from: ranged ? start : null, to: ranged ? end : null }
}

/**
 * What is in front of the reader: every checklist held against where they
 * are or what they have selected, each with the ticks for that target.
 */
export interface Here {
  /** Where the reader's document turned out to be, as the server read it. Null when nothing narrowed. */
  placed: Placed | null
  /** Every place asked about, resolved, in the order asked — the reader's own first. For labelling rows. */
  positions: (Placed | null)[]
  /** One entry per (checklist, target) pairing in front of the reader. `held.target` is never null here. */
  instances: Held[]
  /**
   * The items picked — each ref, and the paper when it is one — with the type
   * and the angle each is read from, in the order the pane draws a section for
   * each. Absent from an older server.
   */
  items?: ItemInFront[]
  /**
   * Refs in front a list that applies by type × role could not be decided for
   * — the tracker has not said what they are — with those lists' names. Said
   * on the pane, never guessed (`list/standing.ts`).
   */
  undecided?: UndecidedRef[]
  trouble: string | null
  nowhere: boolean
  /**
   * Which question this answers: every list of the epic's paper (`whole`), or
   * the lists under the places asked about. Said back by the server so the
   * page can tell an answer to the question it is asking NOW from the one it
   * asked before the picked parts changed — see `settled` in `src/app.tsx`.
   */
  whole: boolean
}

/**
 * The reading page's one request: what is in front in, instances out.
 *
 * `documents` is every place in a document that is in front of the reader —
 * their own passage first, then whatever the containers on the kehikko say
 * they show; see `list/aim.ts`. Each goes as one `doc`, flattened the way the
 * wire holds a passage. Sent only with an epic: a checklist held against a
 * paper needs an epic to name the paper, so a place with no epic narrows
 * nothing, and sending it would be asking the server to open a file in order
 * to answer a question that does not involve one.
 */
export async function whatIsHere(
  projectPath: string | null,
  epic: string | null,
  documents: readonly Pointing[],
  refs: readonly string[],
  /** Every list held against the epic's paper, wherever in it: what is asked while parts are picked. See `byParts` in `list/aim.ts`. */
  whole = false,
  /**
   * The space this container's instance is in, the modules whose containers
   * are in front, and the kehikko showing them: what a list held against one
   * module's instance in the space is asked by, and an older release's hold on
   * the kehikko read through (`following` in `list/holding.ts`).
   */
  following: Following | null = null,
  /**
   * What the host's tracker reading said about those refs: each one's type,
   * the person's roles on it, and which of them the epics a rule names name.
   * What a list that applies by type × role is asked by (`list/standing.ts`).
   */
  read: RefsRead | null = null,
  /** The angle the items are read from: the person's own roles (`auto`), one role, or any. */
  angle: Angle = 'auto',
  /** Whether the paper the epic is aimed at is a picked item: a reader is in it, or parts of it are picked. */
  paper = false,
  /** This kehikko's own choice of checklist per type, over the project's (`list/choices.ts`). */
  choices: Partial<Record<ItemType, string>> = {},
): Promise<Here> {
  const body = replied(
    await ask<{ placed?: unknown; positions?: unknown; instances?: unknown; items?: unknown; undecided?: unknown; trouble?: unknown; nowhere?: unknown; whole?: unknown }>('/api/here', {
      query: {
        epic: epic || null,
        doc: epic ? documents.map((at) => (at.from !== null && at.to !== null ? `${at.path}\t${at.from}\t${at.to}` : at.path)) : [],
        refs: refs.length ? refs.join(' ') : null,
        whole: whole && epic ? '1' : null,
        space: following && following.modules.length ? following.space.join('/') : null,
        kehikko: following && following.modules.length ? following.kehikko : null,
        module: following ? [...following.modules] : [],
        type: read ? Object.entries(read.types).map(([ref, type]) => `${ref}\t${type}`) : [],
        roles: read ? Object.entries(read.roles).map(([ref, roles]) => `${ref}\t${roles.join(',')}`) : [],
        angle: angle === 'auto' ? null : angle,
        paper: paper && epic ? '1' : null,
        choices: Object.keys(choices).length ? JSON.stringify(choices) : null,
        'epic-read': read ? Object.keys(read.epics) : [],
        'in-epic': read ? Object.entries(read.epics).flatMap(([epic, refs]) => refs.map((ref) => `${epic}\t${ref}`)) : [],
        project: projectPath || null,
      },
    }),
  )
  return {
    placed: (body.placed as Placed | null) ?? null,
    positions: Array.isArray(body.positions) ? (body.positions as (Placed | null)[]) : [],
    instances: Array.isArray(body.instances) ? (body.instances as Held[]) : [],
    items: Array.isArray(body.items) ? (body.items as ItemInFront[]) : [],
    undecided: Array.isArray(body.undecided) ? (body.undecided as UndecidedRef[]) : [],
    trouble: typeof body.trouble === 'string' ? body.trouble : null,
    nowhere: body.nowhere === true,
    whole: body.whole === true,
  }
}

/**
 * The host's list of containers, inflated from the string the wire holds.
 *
 * The parse lives here beside `pointing` for the same reason: one file spells
 * it onto the page and one file flattened it, and a format with two owners is
 * a format that drifts. `''` — no host, or a host too old to say — is no
 * containers, which `list/aim.ts` answers as the page always did.
 */
export function shown(containers: string): Shown[] {
  if (!containers) return []
  try {
    const parsed: unknown = JSON.parse(containers)
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((one): Shown[] => {
      if (typeof one !== 'object' || one === null) return []
      const row = one as { module?: unknown; selected?: unknown; refs?: unknown; documents?: unknown }
      if (typeof row.module !== 'string' || !row.module) return []
      const refs = Array.isArray(row.refs) ? row.refs.filter((r): r is string => typeof r === 'string' && r !== '') : []
      const documents = Array.isArray(row.documents)
        ? row.documents.flatMap((d): Pointing[] => {
            const place = typeof d === 'string' ? pointing(d) : null
            return place ? [place] : []
          })
        : []
      return [{ module: row.module, selected: row.selected === true, refs, documents }]
    })
  } catch {
    return []
  }
}

export interface Opened {
  /** The list on its own: `target` null, nothing ticked, because the edit page ticks nothing. */
  held: Held
  /** The targets this list is held against, with how much is ticked on each — the most recent ones, past a few hundred. */
  targets: { target: Target; done: number }[]
  /** How many it is held against in all. */
  heldTotal: number
}

/**
 * One checklist, on its own, for the edit page.
 *
 * Refused rather than empty when the list is gone — the server says so in a
 * sentence, and this hands the sentence on rather than turning it into an
 * empty list. "This list has no items" and "that checklist is not here" are two
 * different answers with two different remedies.
 */
export async function openChecklist(id: string, projectPath: string | null): Promise<Opened | { error: string }> {
  const body = replied(
    await ask<{ ok?: unknown; held?: unknown; targets?: unknown; heldTotal?: unknown; error?: unknown }>('/api/checklist', {
      query: { id, project: projectPath || null },
    }),
  )
  if (body.ok === true && body.held) {
    return {
      held: body.held as Held,
      targets: Array.isArray(body.targets) ? (body.targets as { target: Target; done: number }[]) : [],
      heldTotal: typeof body.heldTotal === 'number' ? body.heldTotal : Array.isArray(body.targets) ? body.targets.length : 0,
    }
  }
  return { error: typeof body.error === 'string' ? body.error : 'this app could not read that checklist.' }
}

/**
 * The paper the reader is standing in, so the edit page can offer its files and
 * headings as targets rather than a box to spell an id into.
 *
 * ## Asked when the edit page opens, and not on every context
 *
 * This opens every `.tex` of a paper. `whatIsHere` above runs on every context
 * — and a context arrives after every selection change anywhere on the canvas
 * — so folding this into that request would read the whole thesis several
 * times a second to answer a question nobody has asked. `src/app.tsx` asks when
 * somebody is editing a list and holds the answer until they move to another
 * file, which is the point at which it would be about a different paper.
 *
 * ## Null is an ordinary answer and not a failure
 *
 * No project open, no document under the reader, a path the fence refused, a
 * directory that will not list: every one of those is the same instruction to
 * the screen — offer no files, say one short line, and leave the box that types
 * a reference exactly where it was. Distinguishing them here would be the
 * existence oracle `file/confine.ts` refuses, one question at a time.
 */
export async function paperOutline(projectPath: string | null, path: string): Promise<Outline | null> {
  const body = replied(await ask<{ outline?: unknown }>('/api/outline', { query: { path, project: projectPath || null } }))
  const outline = body.outline as Outline | null | undefined
  return outline && Array.isArray(outline.files) ? outline : null
}

export type Edit =
  /* `rule`: what the new list applies to, said at once — the pane's "Add a checklist for <type> as <role>". */
  | { op: 'create'; name: string; rule?: RuleInput }
  /** Adopt a starter: a standing checklist made from its lines and kinds (`list/starters.ts`). */
  | { op: 'adopt'; starter: string }
  /** Every rule the list applies by, whole: types × roles, and the epic each is narrowed to. */
  | { op: 'applies'; id: string; rules: RuleInput[] }
  /** A line for one item alone — a ref, or a paper — on top of the lists that apply to it. */
  | { op: 'add-for'; target: Target; text: string }
  /** The ONE checklist every item of a type uses in this project: a list, a starter adopted for it, or none. */
  | { op: 'choose'; type: ItemType; id: string | null; starter?: string }
  /**
   * Copy a list out of another project into the open one.
   *
   * `from` is the other project's absolute path and `id` is the list's id
   * THERE — the only place in this file where an id is not about the open
   * project. `from` came out of `pickProject`, which is to say out of a dialog
   * the host drew and a person pressed; this page has no other source for one
   * and must never grow one.
   */
  | { op: 'import'; from: string; id: string }
  | { op: 'rename'; id: string; name: string }
  | { op: 'forget'; id: string }
  /** Hold this list against one more target, or stop. The edit page's two presses; see `list/checklists.ts`. */
  | { op: 'hold'; id: string; target: Target }
  | { op: 'release'; id: string; target: Target }
  | { op: 'add'; id: string; text: string }
  | { op: 'reword'; id: string; item: string; text: string }
  | { op: 'move'; id: string; item: string; to: number }
  | { op: 'drop'; id: string; item: string }
  | { op: 'cite'; id: string; item: string; fact: Fact | null }
  /* `present` is the modules the host says are on this kehikko, which the server has no way to see. */
  | { op: 'for'; id: string; module: string | null; present?: string[] }
  /* `evidence` is what the tracker's fact said as the reader pressed — see
     `list/evidence.ts`. Sent as it is; the server parses it or drops it. */
  | { op: 'tick'; id: string; item: string; target: Target; done: boolean; state?: TickState; evidence?: Evidence }

export type Answer = { ok: true; said: string; id: string; lists: Summary[]; held: Held | null } | { ok: false; error: string }

/**
 * Every change the owner makes, through the one door the server decides at.
 *
 * Answered with the whole list rather than with the one row, and the page
 * repaints from that rather than toggling itself. The server holds the order and
 * the ticks, and a page that reordered itself optimistically would show an order
 * the file does not have the moment a write is refused.
 */
export async function edit(change: Edit, projectPath: string | null): Promise<Answer> {
  /* The target is flattened into the body here rather than being sent as a
     nested object, because the server reads a ref, an epic and a section as
     three bounded strings — the same three the MCP door reads. One spelling of a
     target across both doors is what stops the page and an agent naming the same
     work two ways. */
  const target =
    change.op === 'tick' || change.op === 'hold' || change.op === 'release' || change.op === 'add-for'
      ? change.target.kind === 'ref'
        ? { ref: change.target.ref }
        : change.target.kind === 'instance'
          ? { instance: change.target.instance }
          : change.target.kind === 'kehikko'
          ? { kehikko: change.target.kehikko, module: change.target.module, ...(change.target.epic ? { epic: change.target.epic } : {}) }
          : change.target.kind === 'rule'
            ? { types: change.target.types, roles: change.target.roles, ...(change.target.epic ? { epic: change.target.epic } : {}) }
            : { epic: change.target.epic, ...(change.target.section ? { section: change.target.section } : {}) }
      : {}
  const { ...sent } = change as Record<string, unknown>
  delete sent.target
  /* The protocol's `ask` carries the page's ticket and turns every failure into a sentence: the
     server said no (its own words), nothing answered, or this page is older than its server. */
  const asked = await ask<{ said?: unknown; id?: unknown; lists?: unknown; held?: unknown }>('/api/checklist', {
    body: { ...sent, ...target, project: projectPath },
  })
  /* A stale refusal keeps the sentence this page has always drawn for it: protocol 1.0.0 shortened
     `error` to `PAGE_OLD`, and the line under the lists would have changed its words with the pin. */
  if (!asked.ok) return { ok: false, error: asked.kind === 'stale' ? PAGE_STALE : asked.error }
  const body = asked.body ?? {}
  return {
    ok: true,
    said: typeof body.said === 'string' ? body.said : '',
    id: typeof body.id === 'string' ? body.id : '',
    lists: Array.isArray(body.lists) ? (body.lists as Summary[]) : [],
    held: (body.held as Held | null) ?? null,
  }
}

export type { Finished, Plan, Report, Scope }

/** What the store says back about storage: the report, a plan, or the sentence a refusal carries. */
export type StorageAnswer =
  | { ok: true; report: Report; said: string | null; plan: Plan | null }
  | { ok: false; error: string }

const noReport = (body: Record<string, unknown>): Report => ({
  lists: Array.isArray(body.lists) ? (body.lists as Report['lists']) : [],
  total: typeof body.total === 'number' ? body.total : 0,
  listsFile: typeof body.listsFile === 'number' ? body.listsFile : 0,
  backups: Array.isArray(body.backups) ? (body.backups as Report['backups']) : [],
  other: typeof body.other === 'number' ? body.other : 0,
  trouble: typeof body.trouble === 'string' ? body.trouble : null,
  nowhere: body.nowhere === true,
})

/**
 * Storage's one door, `POST /api/storage`: usage with the tracker's reading, a purge's preview,
 * the purge itself, and a backup put back or deleted. A POST because it carries the reading and
 * because a purge is a write — and so it carries this page's ticket, which no agent holds.
 */
export async function storage(
  projectPath: string | null,
  request:
    | { op: 'usage' }
    | { op: 'preview'; scope: Scope; days: number }
    | { op: 'purge'; scope: Scope; days: number; digest: string; keep: boolean; confirm: true }
    | { op: 'restore' | 'discard'; name: string },
  finished: Finished[] | null,
): Promise<StorageAnswer> {
  const asked = await ask<Record<string, unknown>>('/api/storage', {
    body: { ...request, project: projectPath, ...(finished ? { finished } : {}) },
  })
  if (!asked.ok) return { ok: false, error: asked.kind === 'stale' ? PAGE_STALE : asked.error }
  const body = asked.body ?? {}
  if (body.ok === false) return { ok: false, error: typeof body.error === 'string' ? body.error : 'that could not be done.' }
  return {
    ok: true,
    report: noReport(body),
    said: typeof body.said === 'string' ? body.said : null,
    plan: (body.plan as Plan | undefined) ?? null,
  }
}

export type { RunItem }

/**
 * The automatic "Tests pass" items for the refs in front, read by this app's server off every
 * module's published run results (`list/runs.ts`). An empty map for no refs, no project, or a
 * read that came back unusable: these items are an addition to the page, never a reason to cover it.
 */
export async function runsInFront(projectPath: string | null, refs: readonly string[]): Promise<Record<string, RunItem[]>> {
  if (!projectPath || !refs.length) return {}
  const body = replied(await ask<{ runs?: unknown }>('/api/runs', { query: { project: projectPath, refs: refs.join(' ') } }))
  return body.runs && typeof body.runs === 'object' && !Array.isArray(body.runs) ? (body.runs as Record<string, RunItem[]>) : {}
}

/** Hide one automatic item (ref, label), or show it again. Carries this page's ticket, as every write does. */
export async function hideRun(projectPath: string | null, ref: string, label: string, hide: boolean): Promise<{ ok: true; said: string } | { ok: false; error: string }> {
  const asked = await ask<{ ok?: unknown; said?: unknown; error?: unknown }>('/api/runs', {
    body: { op: hide ? 'hide' : 'show', ref, label, project: projectPath },
  })
  if (!asked.ok) return { ok: false, error: asked.kind === 'stale' ? PAGE_STALE : asked.error }
  const body = asked.body ?? {}
  if (body.ok === false) return { ok: false, error: typeof body.error === 'string' ? body.error : 'that could not be done.' }
  return { ok: true, said: typeof body.said === 'string' ? body.said : '' }
}
