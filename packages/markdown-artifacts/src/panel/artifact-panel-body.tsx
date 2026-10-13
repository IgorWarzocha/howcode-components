import {
  appToneDangerClass,
  appToneMutedClass,
  appToneSubtleClass,
  appTypeSmallStrongClass,
  appTypeTinyClass,
} from '@howaboua/howcode-sdk/ui/typography-scale'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { Component, lazy, type ReactNode, Suspense } from 'react'
import {
  artifactCenteredStateClass,
  artifactCodeEditorClass,
  artifactErrorStripClass,
  artifactListClass,
  artifactListRowClass,
} from '../classes.js'
import { HistoricalMarkdownPreview } from '../markdown/artifact-markdown-preview.js'
import { formatArtifactSlug } from './artifactFormat.js'
import type { useArtifactPanelState } from './useArtifactPanelState.js'

const ArtifactMarkdownEditor = lazy(async () => {
  const { default: Prism } = await import('prismjs')
  // @mdxeditor/@lexical code highlighting expects Prism on the browser global.
  Object.assign(globalThis, { Prism, prism: Prism })
  const module = await import('../markdown/index.js')
  return { default: module.ArtifactMarkdownEditor }
})

class ArtifactMarkdownEditorBoundary extends Component<
  { children: ReactNode },
  { error: string | null }
> {
  override state = { error: null }

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) }
  }

  override render() {
    if (this.state.error) {
      return <pre className={artifactErrorStripClass}>{this.state.error}</pre>
    }

    return this.props.children
  }
}

type ArtifactPanelState = ReturnType<typeof useArtifactPanelState>

function ArtifactListView({ panel }: { panel: ArtifactPanelState }) {
  const { artifacts, selectedArtifact, setSelectedArtifactId, setView } = panel
  return (
    <div className={artifactListClass}>
      <div className="grid gap-0.5">
        {artifacts.map((artifact) => (
          <button
            key={artifact.slug}
            type="button"
            className={cn(
              artifactListRowClass,
              artifact.slug === selectedArtifact?.slug &&
                'bg-[color:var(--folded-row-bg)] text-[color:var(--text)]',
            )}
            onClick={() => {
              setSelectedArtifactId(artifact.slug)
              setView('preview')
            }}
          >
            <div className={`truncate ${appTypeSmallStrongClass}`}>
              {formatArtifactSlug(artifact.slug)}
            </div>
            <div
              className={`mt-0.5 ${appTypeTinyClass} tracking-[0.12em] ${appToneSubtleClass} uppercase`}
            >
              {artifact.kind} · v{artifact.version}
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

export function ArtifactPanelBody({
  fullscreen,
  panel,
}: {
  fullscreen: boolean
  panel: ArtifactPanelState
}) {
  const {
    artifactLoadError,
    previewError,
    artifacts,
    displayedContent,
    draft,
    loadingArtifacts,
    markdownPreviewEditable,
    selectedArtifact,
    setDraft,
    setPreviewError,
    showingHistoricalVersion,
    view,
  } = panel

  if (artifactLoadError) {
    return (
      <div className={`${artifactCenteredStateClass} ${appToneDangerClass}`}>
        {artifactLoadError}
      </div>
    )
  }
  if (loadingArtifacts) {
    return (
      <div className={`${artifactCenteredStateClass} ${appToneMutedClass}`}>Loading artifacts…</div>
    )
  }
  if (artifacts.length === 0) {
    return (
      <div className={`${artifactCenteredStateClass} ${appToneMutedClass}`}>No artifacts yet.</div>
    )
  }
  if (view === 'list') return <ArtifactListView panel={panel} />
  if (view === 'code') {
    return (
      <textarea
        aria-label="Artifact source"
        className={artifactCodeEditorClass}
        value={draft}
        spellCheck={false}
        readOnly={showingHistoricalVersion}
        onChange={(event) => setDraft(event.target.value)}
      />
    )
  }
  if (markdownPreviewEditable) {
    return (
      <ArtifactMarkdownEditorBoundary>
        {previewError ? (
          <pre role="alert" className={artifactErrorStripClass}>
            {previewError}
          </pre>
        ) : null}
        <Suspense
          fallback={
            <div className={`${artifactCenteredStateClass} ${appToneMutedClass}`}>
              Loading markdown editor…
            </div>
          }
        >
          <ArtifactMarkdownEditor
            artifactKey={`${selectedArtifact?.slug}:${selectedArtifact?.version}`}
            content={draft}
            diffMarkdown={selectedArtifact?.content ?? ''}
            fullscreen={fullscreen}
            onChange={setDraft}
            onError={setPreviewError}
          />
        </Suspense>
      </ArtifactMarkdownEditorBoundary>
    )
  }
  if (view === 'preview' && selectedArtifact?.kind === 'markdown' && showingHistoricalVersion) {
    return <HistoricalMarkdownPreview content={displayedContent} />
  }
  return null
}
