import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { SERVER_PASS_PATH, SERVICE_CALLER_HEADER, SERVICE_PASS_HEADER } from 'kehikot-module-protocol'
import { beforeInfo, vouchCaller } from 'kehikot-module-protocol/serve'
import { defineSteps } from 'kehikot-module-protocol/testing/gherkin'

import { forRefBefore, type Vouch } from '../forRef.ts'
import { FOR_REF_ANSWER_PATH, FOR_REF_PATH } from '../list/for-ref-paths.ts'

import type { ChecklistWorld } from './world.ts'

/**
 * Another module that shows one change, reading the ref's standing checklist and sending the person's answers. It is
 * a stand-in of that module's server. Checklist's route is its own (`forRefBefore`), and the proof of the sender is the
 * protocol's (`vouchCaller`); only the sender's reply about its pass is stood in for.
 */

interface Said {
  ref: string
  standing: { id: string; name: string; items: { id: string; text: string; state: string | null; byPerson: boolean }[] } | null
  error?: string
}

/**
 * The stand-in module, registered in this run's registry at its own address. Asked there whether it minted a pass, as
 * every module's server is (`SERVER_PASS_PATH`), it answers for the passes it minted; the protocol's `vouchCaller` asks
 * it through `answering` instead of over a socket.
 */
function running(w: ChecklistWorld, module: string): void {
  const minted = new Set<string>()
  const origin = 'http://127.0.0.1:7999'
  writeFileSync(join(process.env.KEHIKOT_MODULES_DIR!, `${module}.json`), JSON.stringify({ url: `${origin}/app`, dir: '' }))
  w.modules.set(module, {
    mint: () => {
      const pass = randomBytes(24).toString('base64url')
      minted.add(pass)
      return pass
    },
    answering: async (asked) => {
      const url = new URL(String(asked))
      const vouched = url.origin === origin && url.pathname === SERVER_PASS_PATH && minted.delete(url.searchParams.get('pass') ?? '')
      return Response.json({ ok: true, minted: vouched })
    },
  })
}

/** Checklist's proof of who sent an answer: the protocol's, asking the sender where it is registered. */
const vouch = (w: ChecklistWorld): Vouch => async (headers) => {
  const module = headers.get(SERVICE_CALLER_HEADER) ?? ''
  const answering = w.modules.get(module)?.answering
  const who = await vouchCaller(headers, answering ? { fetch: answering as typeof fetch } : { fetch: (async () => Response.json({ ok: false })) as unknown as typeof fetch })
  return who.ok ? { ok: true, module: who.module, name: who.module } : who
}

/** One answer sent to Checklist's route, as a module's server sends it: its id and a pass in the headers. */
async function send(w: ChecklistWorld, module: string, pass: string, line: string, state: string, ref: string): Promise<void> {
  const read = await w.get(FOR_REF_PATH, { project: w.dir, ref, type: 'mr' })
  const standing = (read as unknown as Said).standing
  const item = standing?.items.find((one) => one.text === line)
  const url = `http://127.0.0.1:7860${FOR_REF_ANSWER_PATH}`
  const request = new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', [SERVICE_CALLER_HEADER]: module, [SERVICE_PASS_HEADER]: pass },
    body: JSON.stringify({ project: w.dir, ref, type: 'mr', checklist: standing?.id ?? 'none', item: item?.id ?? 'none', state }),
  })
  const response = await forRefBefore(vouch(w))(request, beforeInfo(request))
  w.module = (await response?.json()) as Record<string, unknown>
}

export const moduleSteps = defineSteps<ChecklistWorld>((define) => {
  define('the module {string} is running on this computer', (w, module) => running(w, String(module)))
  define('{string} reads the standing checklist for the merge request {string}', async (w, _module, ref) => {
    w.module = await w.get(FOR_REF_PATH, { project: w.dir, ref: String(ref), type: 'mr' })
  })
  define('it is told {string} uses {string} with {string} unanswered', (w, ref, list, line) => {
    const said = w.module as unknown as Said
    const item = said.standing?.items.find((one) => one.text === line)
    if (said.ref !== ref || said.standing?.name !== list || !item || item.state !== null) throw new Error(`it was told ${JSON.stringify(said)}`)
  })
  define("{string} sends the person's answer {word} to {string} for the merge request {string}", async (w, module, state, line, ref) => {
    const mint = w.modules.get(String(module))?.mint
    if (!mint) throw new Error(`${module} is not running`)
    await send(w, String(module), mint(), String(line), String(state), String(ref))
  })
  define('it is told {string} is {word} by the person', (w, line, state) => {
    const item = (w.module as unknown as Said).standing?.items.find((one) => one.text === line)
    if (!item || item.state !== state || !item.byPerson) throw new Error(`it was told ${JSON.stringify(w.module)}`)
  })
  define('something sends an answer {word} to {string} for the merge request {string} with a pass nobody minted', (w, state, line, ref) =>
    send(w, 'kehikot.references', randomBytes(24).toString('base64url'), String(line), String(state), String(ref)),
  )
  define('it is refused with {string}', (w, said) => {
    if (w.module?.ok !== false || !String(w.module.error).includes(String(said))) throw new Error(`it was answered ${JSON.stringify(w.module)}`)
  })
})
