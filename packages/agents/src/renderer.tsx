import type { PluginRendererContribution, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Button, Field, Input } from '@howaboua/howcode-sdk/ui/controls'
import { useEffect, useId, useRef, useState } from 'react'
import { decodeTranscript, decodeWorkers, type Worker } from './contracts.js'
import './agents.css'

function useView<T>(
  host: PluginRendererHost,
  method: string,
  conversationId: string,
  workerId: string | undefined,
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
        const next = decode(await host.request<unknown>(method, { conversationId, workerId }))
        if (closed) return
        setValue(next)
        setError('')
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
      if (event && typeof event === 'object' && 'type' in event && event.type === 'agents')
        void refresh()
    })
    void refresh()
    return () => {
      closed = true
      unsubscribe()
    }
  }, [host, method, conversationId, workerId, decode])
  return { value, error }
}

function Transcript({
  host,
  conversationId,
  workerId,
}: {
  host: PluginRendererHost
  conversationId: string
  workerId: string
}) {
  const { value, error } = useView(host, 'transcript', conversationId, workerId, decodeTranscript)
  return (
    <section className="agents-transcript" aria-label="Worker transcript">
      {error && <p role="alert">{error}</p>}
      {value ? (
        value.length === 0 ? (
          <p>No messages yet.</p>
        ) : (
          value.map((entry) => (
            <div className="agents-entry" key={entry.id}>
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

function WorkerRow({
  host,
  conversationId,
  worker,
}: {
  host: PluginRendererHost
  conversationId: string
  worker: Worker
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<'stop' | 'message' | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const operation = useRef(false)
  const messageReceipt = useRef<{ text: string; id: string } | null>(null)
  const inputId = useId()
  async function perform(method: 'stop' | 'message') {
    if (operation.current) return
    operation.current = true
    setBusy(method)
    setError('')
    setNotice('')
    try {
      if (method === 'message' && messageReceipt.current?.text !== text)
        messageReceipt.current = {
          text,
          id: `agents:ui:${Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
            byte.toString(16).padStart(2, '0'),
          ).join('')}`,
        }
      await host.request(method, {
        conversationId,
        workerId: worker.id,
        text,
        requestId: messageReceipt.current?.id,
      })
      if (method === 'message') {
        setText('')
        messageReceipt.current = null
        setNotice('Message submitted.')
      } else setNotice('Stop requested; background workers remain independent.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      operation.current = false
      setBusy(null)
    }
  }
  return (
    <li className="agents-worker">
      <details onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>
          <span className="agents-label">{worker.label || worker.name}</span>
          <span className="agents-state">{worker.status === 'working' ? 'Working' : 'Idle'}</span>
        </summary>
        {open && (
          <div className="agents-detail">
            <div className="agents-controls">
              <span>
                {worker.name} · #{worker.id}
              </span>
              <Button
                disabled={busy !== null || worker.status !== 'working'}
                onClick={() => void perform('stop')}
              >
                {busy === 'stop' ? 'Stopping…' : 'Stop'}
              </Button>
            </div>
            <Transcript host={host} conversationId={conversationId} workerId={worker.id} />
            <ConversationContent host={host} conversationId={worker.id} />
            <form
              className="agents-message"
              onSubmit={(event) => {
                event.preventDefault()
                void perform('message')
              }}
            >
              <Field htmlFor={inputId}>Message worker</Field>
              <div className="agents-controls">
                <Input
                  id={inputId}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  disabled={busy !== null}
                  required
                />
                <Button type="submit" disabled={busy !== null || !text.trim()}>
                  {busy === 'message' ? 'Sending…' : 'Send'}
                </Button>
              </div>
            </form>
            <p role="status">{notice}</p>
            {error && <p role="alert">{error}</p>}
          </div>
        )}
      </details>
    </li>
  )
}

function Workers({ host, conversationId }: { host: PluginRendererHost; conversationId: string }) {
  const { value, error } = useView(host, 'view', conversationId, undefined, decodeWorkers)
  if (!(value?.length || error)) return null
  return (
    <section className="agents-content" aria-label="Workers">
      {error && <p role="alert">{error}</p>}
      {value && value.length > 0 && (
        <details open>
          <summary>Workers ({value.length})</summary>
          <ul>
            {value.map((worker) => (
              <WorkerRow
                key={worker.id}
                host={host}
                conversationId={conversationId}
                worker={worker}
              />
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

function ConversationContent(props: { host: PluginRendererHost; conversationId: string }) {
  return <Workers key={props.conversationId} {...props} />
}

export default { ConversationContent } satisfies PluginRendererContribution
