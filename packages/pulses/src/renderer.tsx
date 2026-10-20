import type { PluginRendererContribution, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button, Select } from '@howaboua/howcode-sdk/ui/controls'
import { useEffect, useId, useRef, useState } from 'react'
import { decodeTranscript, decodeView, object, type PulseView } from './contracts.js'
import './pulses.css'

function useResource<T>(
  host: PluginRendererHost,
  method: string,
  workspaceId: string,
  conversationId: string | null,
  pulseId: string | null,
  decode: (value: unknown) => T,
) {
  const [value, setValue] = useState<T | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let closed = false
    let loading = false
    let dirty = false
    async function load() {
      try {
        const result = decode(
          await host.request<unknown>(method, { workspaceId, conversationId, pulseId }),
        )
        if (!closed) {
          setValue(result)
          setError('')
        }
      } catch (failure) {
        if (!closed) setError(failure instanceof Error ? failure.message : String(failure))
      }
    }
    async function refresh() {
      dirty = true
      if (loading) return
      loading = true
      while (dirty && !closed) {
        dirty = false
        await load()
      }
      loading = false
    }
    const unsubscribe = host.subscribe((event) => {
      if (event && typeof event === 'object' && 'type' in event && event.type === 'pulses')
        void refresh()
    })
    void refresh()
    return () => {
      closed = true
      unsubscribe()
    }
  }, [host, method, workspaceId, conversationId, pulseId, decode])
  return { value, error }
}

function Transcript({
  host,
  workspaceId,
  conversationId,
  pulseId,
}: {
  host: PluginRendererHost
  workspaceId: string
  conversationId: string
  pulseId: string
}) {
  const { value, error } = useResource(
    host,
    'transcript',
    workspaceId,
    conversationId,
    pulseId,
    decodeTranscript,
  )
  return (
    <section className="pulses-transcript" aria-label="Pulse transcript">
      {error && <p role="alert">{error}</p>}
      {value ? (
        value.length === 0 ? (
          <p>No messages yet.</p>
        ) : (
          value.map((entry) => (
            <div className="pulses-entry" key={entry.id}>
              <strong>{entry.role}</strong>
              <pre>{entry.text}</pre>
            </div>
          ))
        )
      ) : (
        !error && <p role="status">Loading transcript…</p>
      )}
    </section>
  )
}

function stateLabel(pulse: PulseView) {
  if (pulse.error) return 'Invalid'
  if (pulse.working) return 'Running'
  return pulse.enabled ? pulse.schedule : 'Paused'
}
function runNotice(value: unknown) {
  const result = object(value)
  if (result.taskId !== null && typeof result.taskId !== 'string')
    throw new Error('Invalid run receipt.')
  return result.taskId === null ? 'No new run admitted. Check the Pulse status.' : 'Run admitted.'
}
function ConversationHistory({
  host,
  workspaceId,
  pulse,
}: {
  host: PluginRendererHost
  workspaceId: string
  pulse: PulseView
}) {
  const [selectedHistory, setSelectedHistory] = useState<string | null>(null)
  const historyId = useId()
  const selected = pulse.history.includes(selectedHistory ?? '')
    ? selectedHistory
    : pulse.conversationId
  return (
    <>
      {pulse.history.length > 1 && (
        <div className="pulses-history">
          <label htmlFor={historyId}>Conversation</label>
          <Select
            id={historyId}
            value={selected ?? ''}
            onChange={(event) => setSelectedHistory(event.target.value)}
          >
            {pulse.history.map((id) => (
              <option value={id} key={id}>
                {id === pulse.conversationId ? 'Current' : 'Previous owner'} · {id}
              </option>
            ))}
          </Select>
        </div>
      )}
      {selected && (
        <Transcript
          key={selected}
          host={host}
          workspaceId={workspaceId}
          conversationId={selected}
          pulseId={pulse.id}
        />
      )}
    </>
  )
}
function PulseRow({
  host,
  workspaceId,
  pulse,
}: {
  host: PluginRendererHost
  workspaceId: string
  pulse: PulseView
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<'run' | 'stop' | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [uncertainRun, setUncertainRun] = useState(false)
  const operation = useRef(false)
  const runReceipt = useRef<string | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const titleId = useId()
  useEffect(() => {
    if (!open) return
    const element = dialog.current
    element?.showModal()
    return () => {
      element?.close()
      trigger.current?.focus()
    }
  }, [open])
  async function act(action: 'run' | 'stop') {
    if (operation.current) return
    operation.current = true
    setBusy(action)
    setError('')
    setNotice('')
    try {
      if (action === 'run' && !runReceipt.current)
        runReceipt.current = Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) =>
          part.toString(16).padStart(8, '0'),
        ).join('')
      const result = await host.request<unknown>(action, {
        workspaceId,
        pulseId: pulse.id,
        requestId: runReceipt.current,
      })
      if (action === 'run') {
        const admittedNotice = runNotice(result)
        runReceipt.current = null
        setUncertainRun(false)
        setNotice(admittedNotice)
      } else setNotice('Stopped.')
    } catch (failure) {
      if (action === 'run') setUncertainRun(true)
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      operation.current = false
      setBusy(null)
    }
  }
  return (
    <li className="pulses-row">
      <Button
        variant="ghost"
        className="pulses-toggle"
        ref={trigger}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span className="pulses-title">{pulse.title}</span>
        <span className="pulses-state">{stateLabel(pulse)}</span>
      </Button>
      {open && (
        <dialog
          ref={dialog}
          className="pulses-detail"
          aria-labelledby={titleId}
          onCancel={(event) => {
            event.preventDefault()
            event.stopPropagation()
            setOpen(false)
          }}
        >
          <header>
            <h2 id={titleId}>{pulse.title}</h2>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Close
            </Button>
          </header>
          <p className="pulses-path">{pulse.path}</p>
          {pulse.error ? (
            <p role="alert">{pulse.error}</p>
          ) : (
            <>
              <p className="pulses-activity">
                {pulse.activity} · {pulse.enabled ? pulse.schedule : `Paused · ${pulse.schedule}`}
              </p>
              {pulse.quietHours && (
                <p className="pulses-hint">
                  Quiet hours: {pulse.quietHours}. Run now bypasses these.
                </p>
              )}
              <pre className="pulses-definition">{pulse.body}</pre>
            </>
          )}
          <p className="pulses-hint">
            Edit PULSE.md in this folder to change its instructions or schedule. Local AGENTS.md,
            journals and artifacts stay here.
          </p>
          <div className="pulses-controls">
            <Button
              disabled={Boolean(
                busy || pulse.error || pulse.working || !(pulse.enabled || uncertainRun),
              )}
              onClick={() => {
                void act('run')
              }}
            >
              {busy === 'run' ? 'Starting…' : 'Run now'}
            </Button>
            <Button
              disabled={Boolean(busy) || !pulse.working}
              onClick={() => {
                void act('stop')
              }}
            >
              {busy === 'stop' ? 'Stopping…' : 'Stop'}
            </Button>
          </div>
          {error && <p role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
          <ConversationHistory host={host} workspaceId={workspaceId} pulse={pulse} />
        </dialog>
      )}
    </li>
  )
}

function WorkspaceSidebarContent({
  host,
  workspaceId,
}: {
  host: PluginRendererHost
  workspaceId: string
}) {
  const { value, error } = useResource(host, 'view', workspaceId, null, null, decodeView)
  const [expanded, setExpanded] = useState(false)
  const sectionId = useId()
  if (!(error || value?.error || value?.pulses.length)) return null
  return (
    <section className="pulses-sidebar" aria-label="Workspace pulses">
      <Button
        variant="ghost"
        className="pulses-section-toggle"
        aria-expanded={expanded}
        aria-controls={sectionId}
        onClick={() => setExpanded(!expanded)}
      >
        <span aria-hidden="true">{expanded ? '⌄' : '›'}</span>
        <span>Pulses</span>
        <span className="pulses-count">{value?.pulses.length ?? 0}</span>
      </Button>
      {(error || value?.error) && <p role="alert">{error || value?.error}</p>}
      {expanded && value && (
        <ul id={sectionId}>
          {value.pulses.map((pulse) => (
            <PulseRow key={pulse.id} host={host} workspaceId={workspaceId} pulse={pulse} />
          ))}
        </ul>
      )}
    </section>
  )
}
function WorkspaceSidebar(props: Parameters<typeof WorkspaceSidebarContent>[0]) {
  return <WorkspaceSidebarContent key={props.workspaceId} {...props} />
}
export default { WorkspaceSidebar } satisfies PluginRendererContribution
