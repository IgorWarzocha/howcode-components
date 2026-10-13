import { useLatestRef } from '@howaboua/howcode-sdk/hooks/useLatestRef'
import { useRef, useState } from 'react'
import type { Artifact, ArtifactVersion } from '../contracts.js'
import type { ArtifactView } from './artifact-panel-model.js'
import { useArtifactCollection } from './useArtifactCollection.js'
import { useArtifactDerivedState } from './useArtifactDerivedState.js'
import { useArtifactDownload } from './useArtifactDownload.js'
import { useArtifactDraft } from './useArtifactDraft.js'
import { useArtifactSave } from './useArtifactSave.js'
import { useArtifactSelection, useArtifactUpdateEvents } from './useArtifactSelection.js'
import { useArtifactVersions } from './useArtifactVersions.js'

export type { ArtifactView } from './artifact-panel-model.js'

export function useArtifactPanelState(conversationId: string | null) {
  const [artifacts, setArtifacts] = useState<Artifact[]>([])
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(null)
  const [view, setView] = useState<ArtifactView>('preview')
  const [draft, setDraft] = useState('')
  const [versions, setVersions] = useState<ArtifactVersion[]>([])
  const [selectedVersion, setSelectedVersion] = useState<number | 'latest'>('latest')
  const previousSelectedArtifactSlugRef = useRef<string | null>(null)

  const derivedState = useArtifactDerivedState({
    artifacts,
    draft,
    selectedArtifactId,
    selectedVersion,
    versions,
    view,
  })
  const {
    displayedContent,
    draftDirty,
    markdownPreviewEditable,
    selectedArtifact,
    selectedArtifactSlug,
    selectedArtifactVersion,
    showingHistoricalVersion,
  } = derivedState
  const displayedContentRef = useLatestRef(displayedContent)
  const draftDirtyRef = useLatestRef(draftDirty)
  const { artifactLoadError, loadingArtifacts, setArtifactLoadError } = useArtifactCollection({
    conversationId,
    setArtifacts,
    setSelectedArtifactId,
    setSelectedVersion,
    setVersions,
  })

  useArtifactUpdateEvents({
    conversationId,
    draftDirtyRef,
    setArtifactLoadError,
    setArtifacts,
    setSelectedArtifactId,
    setSelectedVersion,
    setView,
  })
  useArtifactSelection({
    displayedContentRef,
    draftDirtyRef,
    previousSelectedArtifactSlugRef,
    selectedArtifactSlug,
    selectedVersion,
    setDraft,
    setSelectedVersion,
  })

  useArtifactVersions({
    selectedArtifactSlug,
    selectedArtifactVersion,
    setVersions,
    setError: setArtifactLoadError,
  })
  useArtifactDraft({ displayedContent, draftDirtyRef, setDraft })
  const [previewError, setPreviewError] = useState('')

  const { saveDraft, saving } = useArtifactSave({
    conversationId,
    displayedContent,
    draft,
    selectedArtifact,
    showingHistoricalVersion,
    setArtifacts,
    setSelectedVersion,
    setView,
    setError: setPreviewError,
  })
  const saveDisabled =
    !selectedArtifact ||
    saving ||
    view === 'list' ||
    (!showingHistoricalVersion && draft === selectedArtifact.content)

  const { downloadArtifact, downloadStatus } = useArtifactDownload({
    displayedContent,
    draft,
    selectedArtifact,
    selectedArtifactSlug,
    showingHistoricalVersion,
  })

  return {
    artifacts,
    artifactLoadError,
    loadingArtifacts,
    selectedArtifact,
    selectedVersion,
    versions,
    view,
    draft,
    displayedContent,
    showingHistoricalVersion,
    markdownPreviewEditable,
    previewError,
    saveDisabled,
    downloadStatus,
    saveDraft,
    downloadArtifact,
    setDraft,
    setPreviewError,
    setSelectedArtifactId,
    setSelectedVersion,
    setView,
  }
}
