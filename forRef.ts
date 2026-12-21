import { CHECKLIST_REF_TYPES, checklistAnswerParams, type ChecklistForRef } from 'kehikot-module-protocol'
import {
  beforeDoors,
  beforeHandler,
  readJsonRequest,
  readNeighbour,
  vouchCaller,
  type Before,
  type DoorHandler,
  type Reply,
} from 'kehikot-module-protocol/serve'

import { noChoiceLine } from './list/choices.ts'
import { change, inFront } from './list/checklists.ts'
import { evaluateObjective } from './objective.ts'
import { EVALUATE_PATH, FOR_REF_ANSWER_PATH } from './list/for-ref-paths.ts'
import { stateOf } from './list/shapes.ts'
import { NOTHING_READ, type ItemType } from './list/standing.ts'
import { MAX_TARGET_PART, part } from './list/targets.ts'
import { resolveProject } from './project.ts'

/**
 * The person's standing checklist for one ref, worked from another module's page: `checklist.holder`'s
 * `forRef` (protocol 2.190.0). A module that shows one change reads the list here and sends back what the
 * person pressed. Checklist never knows which module that is.
 *
 * ## Whose answer it is
 *
 * The person's: an agent cannot change it over MCP afterwards. So this is judged by WHERE the call came in,
 * and by nothing a caller can write in it:
 *
 * - Only a module's SERVER that proves who it is (`vouchCaller`: that module, asked at the address it is
 *   registered at, says it minted the pass). An agent, a page or any other program is refused.
 * - `answer` in doors.ts answers this path 404, ticket or not, and there is no MCP tool for it.
 *
 * That proves the module and not the person. The module's half is to post only what was pressed on its own
 * page, so the record says exactly what is known: "pressed in <that module>".
 */

const bad = (why: string, status = 400): Reply => ({ status, body: { ok: false, error: why } })

const typeFrom = (value: unknown): ItemType | null => ((CHECKLIST_REF_TYPES as readonly unknown[]).includes(value) ? (value as ItemType) : null)

const NOT_A_REF = `that did not say which item: a ref like "gh#105" or "!44", at most ${MAX_TARGET_PART} characters, with no space or slash.`

/**
 * The one standing checklist the project chose for this ref's type, with each line as it stands for the ref.
 * None: null, with how the person makes one. A kehikko that keeps choices of its own is not seen here: the
 * host keeps those for the Checklist container alone.
 */
export function standingFor(where: string, ref: string, type: ItemType | null): { ok: true; said: ChecklistForRef } | { ok: false; error: string } {
  const read = { ...NOTHING_READ, types: type ? { [ref]: type } : {} }
  const { instances, items, undecided, trouble } = inFront({ ladders: [], selection: [ref], read }, where)
  if (trouble) return { ok: false, error: trouble }
  const chosen = items[0]?.chosen
  const held = chosen ? instances.find((one) => one.checklist.id === chosen.id && one.target?.kind === 'ref' && one.target.ref === ref) : undefined
  if (!held) {
    const kind = type ?? items[0]?.type ?? null
    const why = !kind || undecided.length
      ? `What kind of item ${ref} is has not been said, so which checklist it uses is not known.`
      : `${noChoiceLine(kind)} You can write one there too.`
    return { ok: true, said: { ref, standing: null, why } }
  }
  return {
    ok: true,
    said: {
      ref,
      standing: {
        id: held.checklist.id,
        name: held.checklist.name,
        items: held.rows.map(({ item, done }) => {
          const state = stateOf(done)
          return {
            id: item.id,
            text: item.text,
            state: state === 'unchecked' ? null : state,
            byPerson: done ? !done.viaMcp : false,
            ...(done ? { by: done.by } : {}),
            ...(done?.note ? { note: done.note } : {}),
          }
        }),
      },
      why: '',
    },
  }
}

/** `GET /api/for-ref`, below the project check in doors.ts. */
export function readForRef(where: string | null, query: URLSearchParams): Reply {
  if (!where) return bad('this needs project: the absolute path of the project folder.')
  const ref = part(query.get('ref'))
  if (!ref) return bad(NOT_A_REF)
  const got = standingFor(where, ref, typeFrom(query.get('type')))
  return got.ok ? { status: 200, body: got.said } : bad(got.error, 500)
}

/** One answer, pressed in `module`, whose server proved itself. `named` is what that module is called. */
export async function answerForRef(named: string, body: Record<string, unknown> | null): Promise<Reply> {
  const read = checklistAnswerParams.safeParse(body)
  if (!read.success) {
    const issue = read.error.issues[0]
    return bad(`That answer does not read${issue?.path.length ? ` (${issue.path.join('.')})` : ''}: ${issue?.message ?? 'it is not one'}. Nothing was changed.`)
  }
  const { checklist, item, state, note, type } = read.data
  const ref = part(read.data.ref)
  if (!ref) return bad(NOT_A_REF)
  const at = await resolveProject(read.data.project)
  if (!at.ok) return bad(at.error)
  const before = standingFor(at.path, ref, type ?? null)
  if (!before.ok) return bad(before.error, 500)
  if (before.said.standing?.id !== checklist) return bad(`That is no longer the checklist ${ref} uses, so nothing was changed. Read it again.`, 409)
  const out = change(
    {
      op: 'tick',
      id: checklist,
      item,
      target: { kind: 'ref', ref },
      done: state !== null,
      ...(state ? { state } : {}),
      ...(note?.trim() ? { note } : {}),
      by: `pressed in ${named}`,
    },
    at.path,
  )
  if (!out.ok) return bad(out.error, 409)
  const after = standingFor(at.path, ref, type ?? null)
  return after.ok ? { status: 200, body: after.said } : bad(after.error, 500)
}

/** Proves which module's server sent a request, and says what that module is called; the protocol's unless a test says. */
export type Vouch = (headers: Headers) => Promise<{ ok: true; module: string; name: string } | { ok: false; why: string }>

const VOUCH: Vouch = async (headers) => {
  const who = await vouchCaller(headers)
  if (!who.ok) return who
  const found = await readNeighbour(who.module).catch(() => null)
  return { ok: true, module: who.module, name: found?.found ? found.manifest.name : who.module }
}

const json = (answer: Reply): Response =>
  new Response(JSON.stringify(answer.body), {
    status: answer.status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })

/**
 * The answering route as one function, asked before the protocol's doors on both servers (`run({ before })` in
 * serve.ts, `forRefDoor()` on Vite), because `answer` is not given the headers the proof is in.
 */
export function forRefBefore(vouch: Vouch = VOUCH): Before {
  return async (request, { asker, url }) => {
    const evaluate = url.pathname === EVALUATE_PATH
    if (!evaluate && url.pathname !== FOR_REF_ANSWER_PATH) return undefined
    if (asker !== 'program') return json(bad('This route answers another module’s server on this computer, and nothing in a browser.', 403))
    if (request.method.toUpperCase() !== 'POST') return json(bad('This route takes POST.', 405))
    if (evaluate) {
      const read = await readJsonRequest(request)
      return json(read.ok ? await evaluateObjective(read.body) : bad(read.error, read.status))
    }
    const who = await vouch(request.headers)
    if (!who.ok) return json(bad(`Nothing was changed: the sender did not prove which module it is. ${who.why}`, 403))
    const read = await readJsonRequest(request)
    return json(read.ok ? await answerForRef(who.name, read.body) : bad(read.error, read.status))
  }
}

/** The same route as node middleware: what Vite mounts. */
export const forRefHandler = (vouch: Vouch = VOUCH): DoorHandler => beforeHandler(forRefBefore(vouch))

/** The Vite plugin, before `doors()` in vite.config.ts. */
export const forRefDoor = () => beforeDoors(forRefBefore(), { name: 'kehikot-checklist-for-ref-door' })
