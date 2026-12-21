import { type Finished, usage, type Rule, preview, purge, restore, discard, SCOPES } from '../list/storage.ts'
import { MAX_FINISHED, project, bad, NO_PROJECT, str, ok } from './request.ts'
import { part, readTarget, MAX_TARGET_PART } from '../list/targets.ts'
import { type Reply } from 'kehikot-module-protocol/serve'
import { setHidden } from '../list/runs.ts'
import { MAX_ID, MAX_TEXT, change, MAX_NAME, MAX_NOTE } from '../list/checklists.ts'
import { type ItemType } from '../list/standing.ts'
import { ruleBody, heard, modulesHere, settle } from './targets.ts'
import { FACTS, type Fact, evidenceSchema } from '../list/evidence.ts'
import { stateFrom, STATE_REFUSAL } from './answers.ts'

/** The word a change is filed under when the page made it. */
const OWNER = 'the owner, on this app’s own page'

/** The host's tracker reading as the page hands it over: closed or merged refs, and when. Bounded, never trusted. */
function finishedFrom(value: unknown): Finished[] | null {
  if (!Array.isArray(value)) return null
  return value.slice(0, MAX_FINISHED).flatMap((one) => {
    const row = (typeof one === 'object' && one !== null ? one : {}) as { ref?: unknown; at?: unknown }
    const ref = part(row.ref)
    if (!ref) return []
    const at = typeof row.at === 'string' && !Number.isNaN(Date.parse(row.at)) ? new Date(row.at).toISOString() : null
    return [{ ref, at }]
  })
}

export function pageWrite(path: string, body: Record<string, unknown>): Reply {
  /*
   * Storage: usage with the tracker's reading, a purge's preview, the purge,
   * and a backup put back or deleted. Behind the ticket like every write, so
   * only this app's own page can reach it — the MCP door is `/mcp`, and no
   * tool there purges (`PURGE_IS_A_PERSONS`).
   */
  if (path === '/api/storage') {
    const where = project(body.project)
    if (!where) return bad(NO_PROJECT)
    const op = str(body.op, 16)
    const finished = finishedFrom(body.finished)
    if (op === 'usage') return ok({ ok: true, ...usage(where, finished) })
    const rule = { scope: str(body.scope, 16) as Rule['scope'], days: typeof body.days === 'number' ? body.days : Number.NaN }
    if (op === 'preview') {
      const out = preview(where, rule, finished)
      return ok(out.ok ? { ok: true, plan: out.value } : out)
    }
    if (op === 'purge') {
      if (body.confirm !== true) return bad('a purge has to be confirmed, after its preview. Nothing was purged.')
      const out = purge(where, { rule, digest: str(body.digest, 64), keep: body.keep !== false }, finished)
      return ok(out.ok ? { ok: true, said: out.value.said, backup: out.value.backup, ...usage(where, finished) } : out)
    }
    if (op === 'restore' || op === 'discard') {
      const name = str(body.name, 64)
      const out = op === 'restore' ? restore(where, name) : discard(where, name)
      return ok(out.ok ? { ok: true, said: out.value, ...usage(where, finished) } : out)
    }
    return bad(`there is no "${op}" in Storage — it is usage, preview, purge, restore or discard. Scopes: ${SCOPES.join(', ')}.`)
  }

  /*
   * Hide an automatic item, or show it again — the one thing a person does to one. There is no
   * tick here and no op for one: a run's item is ticked by the run (`list/runs.ts`).
   */
  if (path === '/api/runs') {
    const where = project(body.project)
    if (!where) return bad(NO_PROJECT)
    const op = str(body.op, 16)
    const ref = part(body.ref)
    const label = str(body.label, 200)
    if (!ref || !label) return bad('that did not say which item: a ref and the run’s label.')
    if (op !== 'hide' && op !== 'show') {
      return bad(`there is no "${op}" for a test run’s item — it is hide or show. It is ticked by the run, never by hand.`)
    }
    return ok(setHidden(where, ref, label, op === 'hide'))
  }

  if (path === '/api/checklist') return writeChecklist(body)
  return bad('not here', 404)
}

function writeChecklist(body: Record<string, unknown>): Reply {
  /* The project comes off the body on a write and off the query on a read,
     which is the ordinary split rather than a special case: a POST already
     carries a document, and putting one field of it in the URL would make
     the same fact arrive two ways. Refused here rather than deep inside the
     store, so that "which project" is answered before "what edit". */
  const where = project(body.project)
  if (!where) return bad(NO_PROJECT)
  const op = str(body.op, 16)
  const id = str(body.id, MAX_ID)
  const item = str(body.item, MAX_ID)
  const text = str(body.text, MAX_TEXT)
  const by = OWNER

  /* Which checklist every item of a type uses: the person's, so only ever from this page. */
  if (op === 'choose') {
    const type = str(body.type, 16) as ItemType
    const starter = str(body.starter, MAX_ID)
    const chose = body.id === null || body.id === undefined || body.id === '' ? null : str(body.id, MAX_ID)
    return ok(change({ op: 'choose', type, id: chose, ...(starter ? { starter } : {}), by }, where))
  }
  /* A starter, adopted with one press: the person's, so only ever from this page. */
  if (op === 'adopt') return ok(change({ op: 'adopt', starter: str(body.starter, MAX_ID), by }, where))
  if (op === 'create') {
    const rule = ruleBody(body.rule)
    return ok(change({ op: 'create', name: str(body.name, MAX_NAME), ...(rule ? { rule } : {}), by }, where))
  }
  /* A line for one item alone: the item is the target the body names, a ref or a paper. */
  if (op === 'add-for') {
    const target = readTarget(body)
    if (!target) return bad('that did not say which item the line is for: a ref, or an epic for its paper.')
    return ok(change({ op: 'add-for', target, text, by }, where))
  }
  /*
   * An import, which is the one write that names two projects.
   *
   * Answered above the "which checklist" check below, because its `id` names
   * a list in the OTHER project rather than in this one — the same reason
   * the store answers it above its own lookup.
   *
   * `from` goes through `project()` exactly as `where` does, and that is the
   * point rather than a convenience. This door has no idea that a person
   * picked `from` out of the host's dialog, and must not behave as though it
   * did: a path from a picker and a path from a context are the same kind of
   * string, get the same bounds here, and meet the same fence in `store.ts`.
   * A door that trusted one of them more would be a fence with a gate in it.
   */
  if (op === 'import') {
    const from = project(body.from)
    if (!from) {
      return bad(
        'that import did not say which project to copy from. This app cannot work it out on its own — it is '
        + 'told one project and may read what it was told, so the project a list comes from is one somebody '
        + 'picked.',
      )
    }
    if (!id) return bad('that import did not say which checklist to copy.')
    return ok(change({ op: 'import', from, id, by }, where))
  }
  return editChecklist({ body, where, op, id, item, text, by })
}

interface PageEdit {
  body: Record<string, unknown>
  where: string
  op: string
  id: string
  item: string
  text: string
  by: string
}

function editChecklist(edit: PageEdit): Reply {
  const { body, where, op, id, item, text, by } = edit
  if (!id) return bad('that edit did not say which checklist it was about.')
  if (op === 'rename') return ok(change({ op: 'rename', id, name: str(body.name, MAX_NAME), by }, where))
  if (op === 'forget') return ok(change({ op: 'forget', id, by }, where))
  if (op === 'applies') {
    if (!Array.isArray(body.rules)) return bad('that did not say what the list applies to: a list of types × roles.')
    const rules = body.rules.slice(0, 16).map(ruleBody)
    if (rules.some((one) => one === null)) return bad('one of those rules was not types × roles. Nothing was changed.')
    return ok(change({ op: 'applies', id, rules: rules as NonNullable<ReturnType<typeof ruleBody>>[], by }, where))
  }
  if (op === 'for') {
    /* `null` says the list is every module's again. Anything else has to
       be a module's id, and an empty one is refused rather than read as
       null, so a page that lost the id cannot quietly clear it. */
    const module = body.module === null ? null : str(body.module, MAX_TARGET_PART)
    if (module === '') return bad('that did not say which module the list is for. It is a module’s id, or null.')
    return ok(change({ op: 'for', id, module, present: [...heard(body.present), ...modulesHere()], by }, where))
  }
  if (op === 'add') return ok(change({ op: 'add', id, text, by }, where))
  if (op === 'reword') return ok(change({ op: 'reword', id, item, text, by }, where))
  if (op === 'drop') return ok(change({ op: 'drop', id, item, by }, where))
  if (op === 'cite') {
    /* `null` says the line names no fact any more; anything else has to be
       one of the facts the page offers, and a word that is not one is
       refused rather than dropped, so a typo cannot quietly clear one. */
    const fact = body.fact === null ? null : (FACTS as readonly unknown[]).includes(body.fact) ? (body.fact as Fact) : undefined
    if (fact === undefined) {
      return bad(`that did not name a tracker fact. It is one of ${FACTS.join(', ')}, or nothing.`)
    }
    return ok(change({ op: 'cite', id, item, fact, by }, where))
  }
  if (op === 'move') {
    const to = typeof body.to === 'number' && Number.isFinite(body.to) ? body.to : null
    if (to === null) return bad('a move needs a position to move to, and nothing was moved.')
    return ok(change({ op: 'move', id, item, to, by }, where))
  }
  return editTarget(edit)
}

function editTarget({ body, where, op, id, item, by }: PageEdit): Reply {
  /*
   * The page's targets meet the agent's standard (`settle`): a file or a
   * heading has to be one this list is already held against or one that is
   * on disk, so this door cannot mint a target the other refuses. The page
   * makes three kinds — a reference, the whole paper, and a file or heading
   * off the outline, which was read off disk — so its own presses pass. A
   * release is not held to it: letting go of a name mints nothing.
   */
  if (op === 'hold' || op === 'release') {
    const named = readTarget(body)
    if (!named) {
      return bad(
        `that ${op} did not say which target. A checklist is held against an issue, a merge request, a pull `
        + 'request, types of item × roles, or a paper, one of its files or one heading in it.',
      )
    }
    let target = named
    if (op === 'hold') {
      try {
        target = settle(named, where, id, true, 'project').target
      } catch (refusal) {
        return bad(refusal instanceof Error ? refusal.message : String(refusal))
      }
    }
    return ok(change({ op, id, target, by }, where))
  }
  if (op === 'tick') {
    const named = readTarget(body)
    if (!named) {
      return bad(
        'that tick did not say what it was against. A tick belongs to a checklist, an item and a target '
        + 'together — the same list held against two pieces of work keeps two separate sets of ticks.',
      )
    }
    let target = named
    try {
      target = settle(named, where, id, false, 'project').target
    } catch (refusal) {
      return bad(refusal instanceof Error ? refusal.message : String(refusal))
    }
    const state = stateFrom(body.state)
    if (state === null) return bad(`that tick named a state that is not one: ${STATE_REFUSAL}`)
    return ok(
      change(
        {
          op: 'tick',
          id,
          item,
          target,
          done: body.done !== false,
          ...(state ? { state } : {}),
          by,
          note: str(body.note, MAX_NOTE) || undefined,
          /* Parsed, and dropped when it does not parse: evidence is a record
             the page offers beside a tick, and a tick is not refused for
             a malformed record of what the tracker said. */
          evidence: evidenceSchema.safeParse(body.evidence).data,
        },
        where,
      ),
    )
  }
  /* Named rather than shrugged at, because the page and this store are one
     program: an op this door does not know is this app's own bug and the
     next person to read a log is the one who has to find it. */
  return bad(
    `there is no "${op}" to do to a checklist — it is create, adopt, import, rename, applies, for, forget, hold, release, add, add-for, reword, cite, move, drop or tick.`,
  )
}
