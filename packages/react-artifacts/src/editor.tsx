import { ToolbarButton } from '@howaboua/howcode-sdk/common/toolbar-button'
import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { Code2, Download, Eye, Save } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { type Artifact, type CompileResult, decodeArtifact } from './contracts.js'
import { buildReactPreview } from './preview.js'

function failure(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}
export function ReadOnlyPreview({ host, content }: { host: PluginRendererHost; content: string }) {
  const [html, setHtml] = useState('')
  const [error, setError] = useState('')
  const frame = useRef<HTMLIFrameElement>(null)
  useEffect(() => {
    let alive = true
    void host
      .request<CompileResult>('compile', { content })
      .then((result) => {
        if (!alive) return
        setHtml(result.ok ? buildReactPreview(result.js) : '')
        setError(result.ok ? result.warnings.join('\n') : result.error)
      })
      .catch((problem: unknown) => {
        if (alive) {
          setHtml('')
          setError(failure(problem))
        }
      })
    return () => {
      alive = false
    }
  }, [host, content])
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (
        event.source !== frame.current?.contentWindow ||
        event.data?.source !== 'howcode-artifact-preview'
      )
        return
      setError(
        [event.data.phase, event.data.message, event.data.stack]
          .filter((value: unknown) => typeof value === 'string')
          .join('\n'),
      )
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])
  return (
    <>
      {error ? (
        <pre role="alert" style={{ whiteSpace: 'pre-wrap' }}>
          {error}
        </pre>
      ) : null}
      <iframe
        ref={frame}
        title="React artifact preview"
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        srcDoc={html}
        style={{ width: '100%', flex: 1, minHeight: 240, border: 0 }}
      />
    </>
  )
}

export function Editor({
  host,
  artifact,
  onSaved,
  historical = false,
}: {
  host: PluginRendererHost
  artifact: Artifact
  onSaved: (artifact: Artifact) => void
  historical?: boolean
}) {
  const draftKey = `howcode:react-artifacts:${artifact.slug}:${artifact.version}`
  const [draft, setDraft] = useState(() => sessionStorage.getItem(draftKey) ?? artifact.content)
  const viewKey = `howcode:react-artifacts:view:${artifact.slug}`
  const [view, setView] = useState<'code' | 'preview'>(() =>
    sessionStorage.getItem(viewKey) === 'code' ? 'code' : 'preview',
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  async function save() {
    setSaving(true)
    try {
      const saved = decodeArtifact(
        await host.request('update', {
          conversationId: artifact.conversationId,
          slug: artifact.slug,
          content: draft,
          ...(historical ? {} : { expectedVersion: artifact.version }),
        }),
      )
      if (alive.current) {
        sessionStorage.removeItem(draftKey)
        onSaved(saved)
        setError('')
      }
    } catch (problem) {
      if (alive.current) setError(failure(problem))
    } finally {
      if (alive.current) setSaving(false)
    }
  }
  const download = () => {
    const url = URL.createObjectURL(new Blob([draft], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${artifact.slug.split(':').at(-1) ?? 'artifact'}.tsx`
    link.click()
    URL.revokeObjectURL(url)
  }
  return (
    <section aria-label="React artifact" className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-1 border-b border-[color:var(--border)]/60 px-2 py-1.5">
        <ToolbarButton
          icon={view === 'preview' ? <Code2 size={14} /> : <Eye size={14} />}
          label={view === 'preview' ? 'Code' : 'Preview'}
          onClick={() => {
            const next = view === 'preview' ? 'code' : 'preview'
            sessionStorage.setItem(viewKey, next)
            setView(next)
          }}
        />
        <ToolbarButton
          icon={<Save size={14} />}
          label={saving ? 'Saving…' : historical ? 'Restore as latest' : 'Save'}
          className="disabled:cursor-not-allowed disabled:opacity-40"
          onClick={() => void save()}
          disabled={saving || (!historical && draft === artifact.content)}
        />
        <ToolbarButton icon={<Download size={14} />} label="Download" onClick={download} />
        <span className="hc-type-small ml-auto px-1 text-[color:var(--muted)]">
          v{artifact.version}
        </span>
      </div>
      {error ? <p role="alert">{error}</p> : null}
      {view === 'code' ? (
        <textarea
          aria-label="React artifact source"
          value={draft}
          onChange={(event) => {
            sessionStorage.setItem(draftKey, event.target.value)
            setDraft(event.target.value)
          }}
          spellCheck={false}
          className="m-2 rounded-lg border border-[color:var(--border)] p-3 outline-none focus:border-[color:var(--accent-border)]"
          style={{
            flex: 1,
            minHeight: 240,
            resize: 'vertical',
            background: 'var(--bg)',
            color: 'var(--text)',
            fontFamily: 'monospace',
          }}
        />
      ) : (
        <ReadOnlyPreview host={host} content={draft} />
      )}
    </section>
  )
}
