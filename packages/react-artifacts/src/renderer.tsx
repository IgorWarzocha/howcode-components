import type {
  ArtifactComposerControlProps,
  ArtifactPanelProps,
} from '@howaboua/howcode-sdk/artifacts-renderer'
import type { OutputPreviewProps } from '@howaboua/howcode-sdk/outputs'
import type { PluginRendererContribution, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { compactIconButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import { InlineSelect } from '@howaboua/howcode-sdk/ui/inline-select'
import { appTypeGroupTitleClass } from '@howaboua/howcode-sdk/ui/typography-scale'
import {
  RetainedWorkspaceSurface,
  WorkspaceSurfaceHeader,
} from '@howaboua/howcode-sdk/workspace-surfaces'
import { FileCode2, Maximize2, Minimize2, PanelRightClose } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { type Artifact, decodeArtifact } from './contracts.js'
import { Editor, ReadOnlyPreview } from './editor.js'

function failure(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

function ArtifactCollection({
  host,
  conversationId,
}: {
  host: PluginRendererHost
  conversationId: string
}) {
  const [artifacts, setArtifacts] = useState<Artifact[]>([])
  const selectionKey = `howcode:react-artifacts:selection:${conversationId}`
  const [selected, setSelected] = useState<string | null>(() =>
    sessionStorage.getItem(selectionKey),
  )
  const [snapshots, setSnapshots] = useState<Artifact[]>([])
  const revisionKey = `howcode:react-artifacts:revision:${conversationId}`
  const [revision, setRevision] = useState<number | null>(() => {
    const stored = Number(sessionStorage.getItem(revisionKey))
    return Number.isSafeInteger(stored) && stored > 0 ? stored : null
  })
  const [error, setError] = useState('')
  const refresh = useCallback(async () => {
    const value: unknown = await host.request('list', { conversationId })
    if (!Array.isArray(value)) throw new Error('Invalid React artifact collection.')
    return value.map(decodeArtifact)
  }, [host, conversationId])
  useEffect(() => {
    let alive = true
    let ticket = 0
    const update = () => {
      const current = ++ticket
      void refresh()
        .then((received) => {
          if (alive && current === ticket) {
            setArtifacts(received)
            setError('')
          }
        })
        .catch((problem: unknown) => {
          if (alive && current === ticket) setError(failure(problem))
        })
    }
    update()
    const unsubscribe = host.subscribe(update)
    return () => {
      alive = false
      unsubscribe()
    }
  }, [host, refresh])
  const latest = artifacts.find((entry) => entry.slug === selected) ?? artifacts[0]
  const activeSlug = latest?.slug
  const activeVersion = latest?.version
  useEffect(() => {
    let alive = true
    if (!(activeSlug && activeVersion)) return
    void host
      .request<unknown>('versions', { conversationId, slug: activeSlug })
      .then((value) => {
        if (!Array.isArray(value)) throw new Error('Invalid React artifact versions.')
        if (alive) setSnapshots(value.map(decodeArtifact))
      })
      .catch((problem: unknown) => {
        if (alive) setError(failure(problem))
      })
    return () => {
      alive = false
    }
  }, [host, conversationId, activeSlug, activeVersion])
  const artifact =
    revision === null
      ? latest
      : snapshots.find(
          (snapshot) => snapshot.slug === latest?.slug && snapshot.version === revision,
        )
  if (artifacts.length === 0 && !error) return null
  return (
    <section aria-label="React artifacts" className="flex h-full min-h-0 flex-col">
      {error ? <p role="alert">{error}</p> : null}
      <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--border)]/60 px-3 py-2">
        <InlineSelect
          id={`react-artifact-${conversationId}`}
          label="React artifact"
          value={latest?.slug ?? ''}
          options={artifacts.map((entry) => ({
            value: entry.slug,
            label: entry.slug.split(':').at(-1) ?? entry.slug,
          }))}
          onChange={(value) => {
            sessionStorage.setItem(selectionKey, value)
            sessionStorage.removeItem(revisionKey)
            setSelected(value)
            setRevision(null)
          }}
        />
        {latest ? (
          <InlineSelect
            id={`react-artifact-version-${conversationId}`}
            label="Artifact version"
            value={String(revision ?? 'latest')}
            options={[
              { value: 'latest', label: `Latest v${latest.version}` },
              ...snapshots
                .filter((entry) => entry.slug === latest.slug && entry.version !== latest.version)
                .map((entry) => ({ value: String(entry.version), label: `v${entry.version}` })),
            ]}
            onChange={(value) => {
              sessionStorage.setItem(selectionKey, latest.slug)
              if (value === 'latest') sessionStorage.removeItem(revisionKey)
              else sessionStorage.setItem(revisionKey, value)
              setSelected(latest.slug)
              setRevision(value === 'latest' ? null : Number(value))
            }}
          />
        ) : null}
      </div>
      {artifact ? (
        <Editor
          key={`${artifact.slug}:${artifact.version}`}
          host={host}
          artifact={artifact}
          historical={revision !== null}
          onSaved={(saved) => {
            sessionStorage.removeItem(revisionKey)
            setArtifacts((current) =>
              current.map((entry) => (entry.slug === saved.slug ? saved : entry)),
            )
            setRevision(null)
          }}
        />
      ) : null}
    </section>
  )
}

function OutputPreview({ host, id, surfaceId, revision, onClose }: OutputPreviewProps) {
  const [artifact, setArtifact] = useState<Artifact | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    let ticket = 0
    const read = () => {
      const current = ++ticket
      const conversationId = decodeURIComponent(id.split(':')[1] ?? '')
      void host
        .request<unknown>('read', {
          slug: id,
          conversationId,
          ...(revision === undefined ? {} : { version: revision }),
        })
        .then((value) => {
          if (alive && current === ticket) {
            setArtifact(value === null ? null : decodeArtifact(value))
            setError(value === null ? 'Artifact deleted or unavailable.' : '')
          }
        })
        .catch((problem: unknown) => {
          if (alive && current === ticket) setError(failure(problem))
        })
    }
    read()
    const unsubscribe = host.subscribe((event) => {
      if (event && typeof event === 'object' && 'id' in event && event.id === id) read()
    })
    return () => {
      alive = false
      unsubscribe()
    }
  }, [host, id, revision])
  return (
    <RetainedWorkspaceSurface
      id={surfaceId}
      initialPlacement="main"
      title={id.split(':').at(-1) ?? 'React artifact'}
      content={
        <section
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            background: 'var(--bg)',
            color: 'var(--text)',
          }}
        >
          <WorkspaceSurfaceHeader id={surfaceId} title="React artifact">
            <button type="button" onClick={onClose}>
              Close
            </button>
          </WorkspaceSurfaceHeader>
          {error ? <p role="alert">{error}</p> : null}
          {artifact ? <ReadOnlyPreview host={host} content={artifact.content} /> : null}
        </section>
      }
    />
  )
}
function Panel({
  host,
  conversationId,
  visible,
  fullscreen,
  onToggleFullscreen,
  onClose,
}: ArtifactPanelProps & { host: PluginRendererHost }) {
  if (!(visible && conversationId)) return null
  return (
    <section
      aria-label="React artifacts drawer"
      className="flex h-full min-h-0 flex-1 flex-col overflow-hidden border-l border-[color:var(--border)]/60 bg-[color:var(--workspace)]"
    >
      <div className="flex items-center gap-2 border-b border-[color:var(--border)] p-2">
        <FileCode2 size={15} className="shrink-0 text-[color:var(--muted)]" />
        <span className={`min-w-0 flex-1 truncate ${appTypeGroupTitleClass}`}>React artifacts</span>
        <button
          type="button"
          className={compactIconButtonClass}
          onClick={onToggleFullscreen}
          aria-label={fullscreen ? 'Exit React artifacts fullscreen' : 'React artifacts fullscreen'}
        >
          {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        </button>
        <button
          type="button"
          className={compactIconButtonClass}
          onClick={onClose}
          aria-label="Hide React artifacts"
        >
          <PanelRightClose size={14} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <ArtifactCollection key={conversationId} host={host} conversationId={conversationId} />
      </div>
    </section>
  )
}
function ComposerControl({
  host,
  available,
  visible,
  onToggle,
}: ArtifactComposerControlProps & { host: PluginRendererHost }) {
  if (!host.enabled) return null
  return (
    <button
      type="button"
      className={compactIconButtonClass}
      aria-label="React artifacts"
      aria-pressed={visible}
      disabled={!(available && onToggle)}
      onClick={onToggle}
    >
      <FileCode2 size={14} />
    </button>
  )
}
export default {
  artifacts: { Panel, ComposerControl },
  OutputPreview,
} satisfies PluginRendererContribution
