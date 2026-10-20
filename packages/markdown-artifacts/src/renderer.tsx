import type {
  ArtifactComposerControlProps,
  ArtifactPanelProps,
} from '@howaboua/howcode-sdk/artifacts-renderer'
import type { OutputPreviewProps } from '@howaboua/howcode-sdk/outputs'
import type { PluginRendererContribution, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { compactIconButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import {
  RetainedWorkspaceSurface,
  WorkspaceSurfaceHeader,
} from '@howaboua/howcode-sdk/workspace-surfaces'
import { FileText } from 'lucide-react'
import { useEffect, useState } from 'react'
import { type Artifact, decodeArtifact } from './contracts.js'
import { HistoricalMarkdownPreview } from './markdown/artifact-markdown-preview.js'
import { ArtifactPanel } from './panel/artifact-panel.js'
import { ArtifactHostProvider } from './query.js'
import { markdownToolPresentation } from './tool-presentation.js'
import './style.css'

function Panel({ host, ...props }: ArtifactPanelProps & { host: PluginRendererHost }) {
  return (
    <ArtifactHostProvider host={host} conversationId={props.conversationId}>
      <ArtifactPanel key={props.conversationId} {...props} />
    </ArtifactHostProvider>
  )
}
function ComposerControl({
  available,
  visible,
  onToggle,
  host,
}: ArtifactComposerControlProps & { host: PluginRendererHost }) {
  if (!host.enabled) return null
  return (
    <button
      type="button"
      aria-label="Markdown artifacts"
      aria-pressed={visible}
      className={compactIconButtonClass}
      disabled={!(available && onToggle)}
      onClick={onToggle}
    >
      <FileText size={14} />
    </button>
  )
}
function OutputPreview({ host, id, surfaceId, revision, onClose }: OutputPreviewProps) {
  const [artifact, setArtifact] = useState<Artifact | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    let ticket = 0
    const refresh = () => {
      const current = ++ticket
      void host
        .request<unknown>('readOutput', { id, ...(revision === undefined ? {} : { revision }) })
        .then((value) => {
          const received = value === null ? null : decodeArtifact(value)
          if (alive && current === ticket) {
            setArtifact(received)
            setError(received ? '' : 'Markdown revision unavailable.')
          }
        })
        .catch((failure: unknown) => {
          if (alive && current === ticket) {
            setArtifact(null)
            setError(failure instanceof Error ? failure.message : String(failure))
          }
        })
    }
    refresh()
    const unsubscribe = host.subscribe(refresh)
    return () => {
      alive = false
      unsubscribe()
    }
  }, [host, id, revision])
  return (
    <RetainedWorkspaceSurface
      id={surfaceId}
      title={artifact?.slug ?? 'Markdown'}
      initialPlacement="main"
      content={
        <section className="flex h-full min-h-0 flex-col bg-[color:var(--workspace)]">
          <WorkspaceSurfaceHeader id={surfaceId} title={artifact?.slug ?? 'Markdown'}>
            <button type="button" onClick={onClose} aria-label="Close markdown preview">
              Close
            </button>
          </WorkspaceSurfaceHeader>
          {error ? <p role="alert">{error}</p> : null}
          {artifact ? <HistoricalMarkdownPreview content={artifact.content} /> : null}
        </section>
      }
    />
  )
}
export default {
  toolPresentations: { markdown_artifact: markdownToolPresentation },
  artifacts: { Panel, ComposerControl },
  OutputPreview,
} satisfies PluginRendererContribution
