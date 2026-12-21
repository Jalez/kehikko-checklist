import { useEffect, useRef, useState } from 'react'
import { objectiveStatus, type ObjectiveControlParams, type ObjectiveStatus } from 'kehikot-module-protocol'
import type { Host } from 'kehikot-module-protocol/client/react'
import type { Choices } from '../../list/choices.ts'
import type { ItemInFront } from '../../list/checklists.ts'

type Action = ObjectiveControlParams['action']

export function objectiveCommand(action: Action, { mr, pr }: Choices): ObjectiveControlParams {
  if (action !== 'start') return { action }
  return mr || pr ? { action, overrides: { mr, pr } } : { action }
}

export function ObjectiveLine({ status, item, press, busy }: {
  status: ObjectiveStatus
  item?: ItemInFront
  press: (action: Action) => void
  busy: boolean
}) {
  const change = item?.type === 'mr' || item?.type === 'pr'
  const ref = item?.target.kind === 'ref' ? item.target.ref : null
  const current = status.items.find(one => one.ref === ref)
  const off = status.state === 'off'
  if (off && !change) return null
  const button = (action: Action, label: string) => (
    <button type="button" className="rounded border bg-background px-2 py-1 hover:bg-muted disabled:opacity-50"
      disabled={busy} onClick={event => { if (event.isTrusted) press(action) }}>{label}</button>
  )
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b px-2 py-1.5 text-xs">
      {off ? item?.chosen ? button('start', 'Keep satisfied') : <span>Choose a checklist in the Checklist menu to keep it satisfied.</span>
        : <>
          <strong>{status.state === 'paused' ? 'Maintenance paused' : 'Maintenance active'}</strong>
          <span>{status.checkedAt ? 'Last checked ' + new Date(status.checkedAt).toLocaleString() : 'Not checked yet'}</span>
          {status.state === 'paused' ? button('resume', 'Resume') : button('pause', 'Pause')}
          {button('stop', 'Stop')}
        </>}
      <span className="text-muted-foreground">Your open changes in this space and its descendants</span>
      {!off && change && !item?.chosen && <span>Choose a checklist in the Checklist menu.</span>}
      {!off && current && <span className="basis-full break-words">{current.state} · {current.reason}</span>}
    </div>
  )
}

export function Objective({ request, item, choices, trackerAt }: {
  request: Host['request']
  item?: ItemInFront
  choices: Choices
  trackerAt: string
}) {
  const [status, setStatus] = useState<ObjectiveStatus>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const writing = useRef(false)
  const generation = useRef(0)
  useEffect(() => {
    const read = async () => {
      if (writing.current || document.hidden) return
      const token = ++generation.current
      try {
        const next = objectiveStatus.parse(await request('objective.status', {}))
        if (generation.current === token) {
          setStatus(next)
          setFailed(false)
        }
      } catch {
        if (generation.current === token) setFailed(true)
      }
    }
    void read()
    const timer = window.setInterval(read, 60000)
    document.addEventListener('visibilitychange', read)
    return () => {
      generation.current++
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [request, trackerAt])

  async function press(action: Action) {
    if (writing.current) return
    writing.current = true
    generation.current++
    setBusy(true)
    try {
      setStatus(objectiveStatus.parse(await request('objective.control', objectiveCommand(action, choices))))
      setFailed(false)
    } catch {
      setFailed(true)
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  return <>
    {failed && <p role="alert" className="px-2 text-xs">Could not confirm maintenance status. Check host permissions.</p>}
    {status && <ObjectiveLine status={status} item={item} press={press} busy={busy} />}
  </>
}
