import { type Reply } from 'kehikot-module-protocol/serve'
import { ok, project, NO_PROJECT, str } from './request.ts'
import { ID, VERSION } from '../manifest.ts'
import { elsewhere, tools } from './tools.ts'
import { readTarget, instanceOf, targetName, part, MAX_TARGET_PART } from '../list/targets.ts'
import { announce } from '../list/outbox.ts'
import { usageText } from '../list/storage.ts'
import { MAX_ID } from '../list/checklists.ts'
import { CHECKLIST_JSON } from 'kehikot-module-protocol'
import { jsonAnswer, appliesText, listsText, listText } from './answers.ts'
import { aimed } from './targets.ts'
import { call } from './agent-edit.ts'

/**
 * A tool name that asks to purge, restore or delete storage. There is no such tool, and the
 * refusal says why rather than "no tool": an agent that went looking for one should learn
 * that this is a person's decision, and where the person makes it.
 */
const PERSON_ONLY = /purge|restore|discard|delete_?backup|clean_?up|prune/i

export const PURGE_IS_A_PERSONS =
  'Purging checklist storage is a person’s decision, so no tool here does it and none ever will. Read what the '
  + 'folder takes up with the storage tool, and tell the person: they purge, with a preview first, on the '
  + 'Checklist page under View → Storage.'

export interface Rpc {
  id?: number | string
  method?: string
  params?: { name?: string; arguments?: Record<string, unknown> }
}

export function mcp(rpc: Rpc): Reply {
  const reply = (result: unknown) => ok({ jsonrpc: '2.0', id: rpc.id ?? null, result })
  const text = (s: string, isError = false) =>
    reply({ content: [{ type: 'text', text: s }], ...(isError ? { isError } : {}) })

  if (rpc.method === 'initialize') {
    return reply({
      protocolVersion: '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: ID, version: VERSION },
      instructions:
        'The person\'s standing checklists for kinds of item — what every pull request, merge request, issue or paper '
        + 'owes: good practice, patterns, their general expectations — and what has been answered against each one. '
        + 'Agents answer lines (check_item: working while on it, then passed, failed or na with a note); only the '
        + 'person makes or changes a standing checklist. Nothing here ships a list. '
        + elsewhere(),
    })
  }
  /* A notification carries no id and is answered with nothing. */
  if (typeof rpc.method === 'string' && rpc.method.startsWith('notifications/')) {
    return { status: 202, body: null }
  }
  if (rpc.method === 'tools/list') return reply({ tools: tools() })

  if (rpc.method === 'tools/call') {
    const name = String(rpc.params?.name ?? '')
    const args = (rpc.params?.arguments ?? {}) as Record<string, unknown>
    announceTool(name, args)
    return dispatch(name, args, text)
  }

  return {
    status: 404,
    body: { jsonrpc: '2.0', id: rpc.id ?? null, error: { code: -32601, message: String(rpc.method) } },
  }
}

function announceTool(name: string, args: Record<string, unknown>) {
  /*
   * Every tool call is written down for this app's own page to announce.
   *
   * Here rather than inside each tool, and BEFORE the call is made, for one
   * reason: what is being announced is that an agent reached through this
   * door, which is true whether the tool went on to succeed, refuse or throw.
   * A record written only on success would be a notification panel that shows
   * an agent's wins and is silent about the eight refusals in between, which
   * is the least useful half of what happened.
   *
   * The wording therefore says what was CALLED, not what resulted. This app
   * is not going to relay somebody's refusal message onto a shared panel —
   * that sentence names who may do the thing instead, and it belongs to the
   * agent that asked, not to whoever is looking at a canvas.
   *
   * `announce` cannot throw and must not: the work may already be done by the
   * time anything below runs, and an exception here would turn a recorded tick
   * into a transport error the agent retries.
   *
   * The epic is the one the CALL named, where it named one.
   * `kehikot.notifications@1` files every line under an epic, and a call about
   * a paper knows which one — a better answer than the canvas's, because an
   * agent working one paper while somebody reads another would otherwise file
   * a true sentence under the wrong heading. A call about a ref names no epic
   * and falls back to the canvas's in `src/wire/emit.ts`.
   */
  const named = readTarget(args)
  const ref = named?.kind === 'ref' ? named.ref : ''
  announce({
    tool: name,
    refs: ref ? [ref] : [],
    epic: named?.kind === 'paper' ? named.epic : named?.kind === 'kehikko' ? named.epic : named?.kind === 'instance' ? (instanceOf(named).space[0] ?? null) : null,
    message: named
      ? `an agent called ${name.slice(0, 60)} on a checklist for ${targetName(named)}`
      : `an agent called ${name.slice(0, 60)} on a checklist`,
    /* `info`. A tool call is a thing that happened and not a thing that needs
       anybody. `attention` on every one of them would be a panel where the
       loud level means nothing. */
    level: 'info',
  })
}

function dispatch(name: string, args: Record<string, unknown>, text: (s: string, error?: boolean) => Reply): Reply {
  try {
    /* Every tool here reads or writes a store that lives inside a project, so
       the project is checked once, above the dispatch, rather than seven times
       inside it. Refused rather than defaulted — see `project()` above for why
       every available default is wrong. */
    const where = project(args.project)
    if (!where) return text(NO_PROJECT, true)

    if (name === 'storage') return text(usageText(where))
    if (PERSON_ONLY.test(name)) return text(PURGE_IS_A_PERSONS, true)
    if (name === 'checklists') {
      const id = str(args.checklist, MAX_ID)
      const ref = part(args.ref)
      const epic = part(args.epic)
      if (args.format !== undefined && args.format !== null) {
        if (args.format !== CHECKLIST_JSON) return text(`format is "${CHECKLIST_JSON}" or left out. Nothing was read.`, true)
        const json = jsonAnswer(where, id, args)
        return text(json.said, json.error)
      }
      if (!id && (ref || epic)) {
        /* No checklist and an item: what applies to it, from the angle. */
        return text(appliesText(where, ref ? { kind: 'ref', ref } : { kind: 'paper', epic: epic as string, section: null }, args))
      }
      if (!id) return text(listsText(where))
      /* A target is optional here and refused only when it was GIVEN and is
         not a name. Asking about a list with no target is a perfectly good
         question — "what does this list say" — and answering it with a
         complaint about a ref nobody sent would be a refusal of the wrong
         thing. */
      const gave = args.ref !== undefined || args.epic !== undefined || args.kehikko !== undefined || args.instance !== undefined
      const aim = gave ? aimed(args, where, id, false) : null
      if (gave && !aim) {
        return text(
          'checklists was given something that is not a target. It takes a ref like "gh#105" or "!44", or an epic '
          + `slug with an optional section — no spaces, no slashes, no more than ${MAX_TARGET_PART} characters — or `
          + 'nothing at all, in which case it answers with the list and no ticks.',
          true,
        )
      }
      return text(`${aim?.also ? `${aim.also}\n\n` : ''}${listText(id, aim?.target ?? null, where)}`)
    }
    if (
      name === 'create_checklist'
      || name === 'hold_checklist'
      || name === 'checklist_for'
      || name === 'add_checklist_item'
      || name === 'add_item_for'
      || name === 'check_item'
      || name === 'reword_checklist_item'
      || name === 'move_checklist_item'
      || name === 'drop_checklist_item'
    ) {
      return text(call(name, args, where))
    }
  } catch (e) {
    /* A refusal is an answer, and the sentence is the useful half — every one
       of them names what to do instead. So it comes back as a tool error the
       agent reads, not as a transport failure it retries. */
    return text(e instanceof Error ? e.message : String(e), true)
  }
  const shown = name.length > 60 ? `${name.slice(0, 60)}…` : name
  return text(`no tool "${shown}" here`, true)
}
