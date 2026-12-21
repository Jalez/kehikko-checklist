import { mintTicket, establishBuild, type Reply, refuseTicket } from 'kehikot-module-protocol/serve'
import { MANIFEST, VERSION, ID } from './manifest.ts'
import { bad, ok, unknownPath } from './door/request.ts'
import { resolveProject } from './project.ts'
import { mcp, type Rpc } from './door/rpc.ts'
import { pageRead } from './door/page-read.ts'
import { pageWrite } from './door/page-write.ts'
import { announcementsStream } from './list/outbox.ts'
export { PURGE_IS_A_PERSONS } from './door/rpc.ts'

/**
 * The ticket a write has to carry.
 *
 * Minted once per process and printed into the page this server serves. It dies
 * with this process, the way a host's own send ticket does, because a secret
 * that outlives the thing that issued it is one nobody can revoke by restarting.
 *
 * What it separates is "this app's own page pressed something" from "something
 * else on this machine guessed the port and posted", and on a loopback server
 * that separation is not otherwise available. Reads are not gated on it — a
 * checklist is not a secret, and gating reads would only mean an agent's curl
 * needs a ticket to look at a page it can already open.
 *
 * ## Why it is worth more here than it was in Journeys, and it is the manifest
 *
 * Journeys wrote, honestly, that its ticket separated less than it looked like:
 * the page was framed opaque, so the server answered every origin with
 * permissive CORS, so any page in any tab could read `/app` and take the ticket
 * off loopback. This module declares `storage: true` and sets no `server.cors`,
 * which is the fix rather than a mitigation — the page has a real origin, its
 * own fetches are same-origin, no CORS header is offered to anybody, and
 * `/app` is unreadable from another origin.
 *
 * It is still not an authorization check, and under the new model there is
 * nothing here it is the last line of defence for: every item on every list is
 * one somebody typed, an agent may tick any of them, and what makes that safe is
 * that the tick says who made it and can be taken back with one press. See the
 * essay on `tickSchema` in `list/checklists.ts` for what happened to the gate
 * that used to be the answer to this paragraph.
 */
export const TICKET = mintTicket()

/**
 * What this process is built from: this module's version, the checkout's commit, and when the
 * process started. `doors()` says it in the manifest, at `/healthz`, in the page and on every
 * answer, which is how a page notices that the server answering it is not the one that served it.
 */
export const BUILD = establishBuild({ version: VERSION, dir: import.meta.dirname })

/* A status and a document — the protocol's `Reply`. Nothing here writes bytes; `doors()` does that. */
export type { Reply }

/**
 * Every door but the page, as one function.
 *
 * `null` means "this path is not ours", and the caller passes it on to Vite —
 * which is how the page, the client module and Vite's own hot-reload socket keep
 * working without being enumerated here.
 */
/**
 * The door. Every project path in a request — `project` in the query, in the body or in a
 * tool's arguments, and the `from` of an import — is put to the host first
 * (`resolveProject`); what is worked on is the path it gives back, never the one that was
 * sent, and a folder the host does not vouch for is refused before anything is read or made.
 * A move that was followed is said in the answer.
 */
export async function answer(
  method: string,
  path: string,
  query: URLSearchParams,
  body: Record<string, unknown> | null,
  ticket: string | null,
): Promise<Reply | null> {
  const notes: string[] = []
  const refuse = (why: string): Reply =>
    path === '/mcp' ? mcpRefusal(body, why) : bad(why)
  const resolve = async (named: unknown): Promise<{ path: unknown } | Reply> => {
    if (typeof named !== 'string' || !named.trim()) return { path: named }
    const at = await resolveProject(named)
    if (!at.ok) return refuse(at.error)
    if (at.followed) notes.push(at.followed)
    return { path: at.path }
  }

  let asked = query
  let sent = body
  if (path.startsWith('/api/') && query.has('project')) {
    const got = await resolve(query.get('project'))
    if (!('path' in got)) return got
    asked = new URLSearchParams(query)
    asked.set('project', got.path as string)
  }
  if (path.startsWith('/api/') && sent) {
    for (const key of ['project', 'from']) {
      if (!(key in sent)) continue
      const got = await resolve(sent[key])
      if (!('path' in got)) return got
      sent = { ...sent, [key]: got.path }
    }
  }
  if (path === '/mcp' && method === 'POST' && sent?.method === 'tools/call') {
    const params = (sent.params ?? {}) as { arguments?: Record<string, unknown> }
    if (params.arguments && 'project' in params.arguments) {
      const got = await resolve(params.arguments.project)
      if (!('path' in got)) return got
      sent = { ...sent, params: { ...params, arguments: { ...params.arguments, project: got.path } } }
    }
  }

  const reply = answerAt(method, path, asked, sent, ticket)
  if (!reply || notes.length === 0) return reply
  const said = reply.body as Record<string, unknown> | null
  if (path === '/mcp' && said && typeof said === 'object') {
    const result = said.result as { content?: { type: string; text: string }[] } | undefined
    if (result?.content) result.content = [...result.content, ...notes.map((text) => ({ type: 'text', text }))]
  } else if (said && typeof said === 'object' && !Array.isArray(said)) {
    said.movedFrom = notes
  }
  return reply
}

function mcpRefusal(body: Record<string, unknown> | null, why: string): Reply {
  return {
    status: 200,
    body: { jsonrpc: '2.0', id: (body?.id as number | string | undefined) ?? null, result: { content: [{ type: 'text', text: why }], isError: true } },
  }
}

/** The door below the check: `where` and `from` are already paths the host vouched for. Tests of what the doors DO start here. */
export function answerAt(
  method: string,
  path: string,
  query: URLSearchParams,
  body: Record<string, unknown> | null,
  ticket: string | null,
): Reply | null {
  /*
   * The health check, which no longer counts anything.
   *
   * It used to answer with how many checklists were in the store, because there
   * was one store and this process owned it. There is no such store now: the
   * lists live in whichever project somebody is looking at, and a number here
   * would have to be a number for SOME project — a project this door was not
   * told about and would have to pick. A health check that picked one would be
   * reporting on a folder nobody asked about, and would report `ok: false` for a
   * project that simply has no checklists yet.
   *
   * So it answers about the PROGRAM, which is the only thing it can vouch for:
   * this app is running, here is its id and its version. Whether a particular
   * project's file is readable is a question `/api/checklists?project=…` answers
   * honestly, with the path in the sentence.
   */
  if (path === '/healthz') {
    return ok({ ok: true, id: ID, version: VERSION })
  }

  if (path === '/mcp') {
    if (method !== 'POST') return bad('the MCP door takes POST', 405)
    if (!body || typeof body.method !== 'string') {
      return { status: 400, body: { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'not a request' } } }
    }
    return mcp(body as Rpc)
  }

  if (method === 'GET') return pageRead(path, query)
  if (method === 'POST' && path.startsWith('/api/')) {
    /* The gate on every write, and it is one line because the whole argument for
       it is in `TICKET` above. An agent's door is `/mcp` and is deliberately
       above this check: an MCP client is not a browser, has no page to have been
       handed a ticket, and requiring one there would mean the door could never be
       opened by the thing it exists for. */
    /* `refuseTicket` marks the refusal, so a page that is merely older than this process — the
       server restarted under it — is told so by its own `ask()` instead of being called a stranger. */
    const refused = refuseTicket(ticket, TICKET, 'that press did not come from this app’s own page')
    if (refused) return refused
    if (!body) return bad('that was not a request')
    return pageWrite(path, body)
  }
  return unknownPath(path)
}

export { MANIFEST }

/**
 * The doors' stream option: the page's announcements, told as the MCP door
 * writes them down (`list/outbox.ts`), so the page never asks on a clock.
 */
export const stream = announcementsStream
