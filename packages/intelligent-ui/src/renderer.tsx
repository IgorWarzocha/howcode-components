import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import {
  RetainedWorkspaceSurface,
  WorkspaceSurfaceHeader,
} from '@howaboua/howcode-sdk/workspace-surfaces'
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react'
import type { Document } from './contracts.js'
import { decodeDocument, decodeTheme } from './document-codec.js'
import { previewHtml, protectedPreviewHtml } from './preview.js'

const HostContext = createContext<PluginRendererHost | null>(null)
function Provider({ host, children }: { host: PluginRendererHost; children: ReactNode }) {
  return <HostContext value={host}>{children}</HostContext>
}

function Preview({
  id,
  surfaceId,
  host,
}: {
  id: string
  surfaceId: string
  host: PluginRendererHost
}) {
  const [document, setDocument] = useState<Document | null>(null)
  const [error, setError] = useState('')
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    let alive = true
    const refresh = () => {
      void host
        .request<unknown>('read', { id })
        .then((value) => {
          const received = value === null ? null : decodeDocument(value, id)
          if (alive) {
            setDocument(received)
            setError(received ? '' : 'Document unavailable')
          }
        })
        .catch((failure: unknown) => {
          if (alive) setError(failure instanceof Error ? failure.message : String(failure))
        })
    }
    refresh()
    const unsubscribe = host.subscribe((event) => {
      if (event && typeof event === 'object' && 'id' in event && event.id === id) refresh()
    })
    return () => {
      alive = false
      unsubscribe()
    }
  }, [host, id])
  const source = document?.working?.source
  const html = source?.html
  const css = source?.css
  const js = source?.js
  const theme = JSON.stringify(document?.working?.theme ?? null)
  useEffect(() => {
    const element = frame.current
    if (!element || html === undefined || css === undefined || js === undefined || theme === 'null')
      return
    element.srcdoc = protectedPreviewHtml(
      previewHtml({ html, css, js }, decodeTheme(JSON.parse(theme))),
    )
  }, [html, css, js, theme])
  return (
    <RetainedWorkspaceSurface
      id={surfaceId}
      title={document?.name ?? 'View'}
      content={
        <section
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            background: 'var(--bg)',
            color: 'var(--text)',
            border: '1px solid var(--border)',
            borderRadius: 8,
            overflow: 'hidden',
          }}
        >
          <WorkspaceSurfaceHeader id={surfaceId} title={document?.name ?? 'View'} />
          <div style={{ display: 'flex', gap: 8, padding: '4px 8px', fontSize: 12 }}>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard
                  .writeText(id)
                  .catch((failure: unknown) => setError(String(failure)))
              }}
            >
              Copy ID
            </button>
            {document?.working && document.working.revision !== document.revision ? (
              <span role="status">Stale: showing last working revision</span>
            ) : null}
            {document && !document.working ? (
              <span role="status">No working preview. Repair the source.</span>
            ) : null}
            {document?.frozen ? <span>Historical attachment</span> : null}
          </div>
          {error ? <p role="alert">{error}</p> : null}
          {document?.diagnostics.some((diagnostic) => diagnostic.level === 'error') ? (
            <details style={{ padding: '4px 8px' }}>
              <summary>Preview errors</summary>
              <pre style={{ whiteSpace: 'pre-wrap' }}>
                {document.diagnostics
                  .map(
                    (diagnostic) =>
                      `${diagnostic.file}:${diagnostic.line}:${diagnostic.column} ${diagnostic.message}`,
                  )
                  .join('\n')}
              </pre>
            </details>
          ) : null}
          <iframe
            ref={frame}
            title={document?.name ?? 'Intelligent view'}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            style={{ flex: 1, width: '100%', minHeight: 0, border: 0 }}
          />
        </section>
      }
    />
  )
}

function TurnAttachments({ conversationId, turnId }: { conversationId: string; turnId: string }) {
  const host = useContext(HostContext)
  const [refs, setRefs] = useState<string[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    if (!host) return
    let alive = true
    let revision = 0
    const refresh = () => {
      const current = ++revision
      void host
        .request<unknown>('attachments', { conversationId, turnId })
        .then((value) => {
          if (
            !(
              Array.isArray(value) &&
              value.every((ref: unknown) => typeof ref === 'string' && ref.startsWith('visualise:'))
            )
          )
            throw new Error('Invalid turn attachments response.')
          if (alive && current === revision) {
            setRefs(value)
            setError('')
          }
        })
        .catch((failure: unknown) => {
          if (alive && current === revision)
            setError(failure instanceof Error ? failure.message : String(failure))
        })
    }
    const prefix = `visualise:${encodeURIComponent(conversationId)}:${encodeURIComponent(turnId)}:`
    const unsubscribe = host.subscribe((event) => {
      if (!event || typeof event !== 'object') return
      if (
        ('id' in event && typeof event.id === 'string' && event.id.startsWith(prefix)) ||
        ('conversationId' in event &&
          event.conversationId === conversationId &&
          'turnId' in event &&
          event.turnId === turnId)
      )
        refresh()
    })
    refresh()
    return () => {
      alive = false
      unsubscribe()
    }
  }, [host, conversationId, turnId])
  if (!host) return null
  return (
    <>
      {error ? <p role="alert">{error}</p> : null}
      {refs.map((id) => {
        const surfaceId = `${conversationId}:${turnId}:${id}`
        return <Preview key={id} id={id} surfaceId={surfaceId} host={host} />
      })}
    </>
  )
}

export default { Provider, TurnAttachments }
