import type { Dispatch, SetStateAction } from 'react'
import { useState } from 'react'
import type { Artifact } from '../contracts.js'

import { useArtifactQueries } from '../query.js'
import type { ArtifactView } from './artifact-panel-model.js'

export function useArtifactSave(input: {
  conversationId: string | null
  displayedContent: string
  draft: string
  selectedArtifact: Artifact | null
  showingHistoricalVersion: boolean
  setArtifacts: Dispatch<SetStateAction<Artifact[]>>
  setSelectedVersion: Dispatch<SetStateAction<number | 'latest'>>
  setError: (message: string) => void
  setView: Dispatch<SetStateAction<ArtifactView>>
}) {
  const { updateArtifactQuery } = useArtifactQueries()
  const [saving, setSaving] = useState(false)
  const saveDraft = async () => {
    if (!input.selectedArtifact) return
    const content = input.showingHistoricalVersion ? input.displayedContent : input.draft
    if (!input.showingHistoricalVersion && content === input.selectedArtifact.content) return
    setSaving(true)
    try {
      const updated = await updateArtifactQuery(input.selectedArtifact.slug, content)
      if (!updated) return
      input.setArtifacts((current) =>
        current.map((artifact) => (artifact.slug === updated.slug ? updated : artifact)),
      )
      input.setSelectedVersion('latest')
      input.setView('preview')
    } catch (error) {
      input.setError(error instanceof Error ? error.message : 'Could not save markdown artifact.')
    } finally {
      setSaving(false)
    }
  }

  return { saveDraft, saving }
}
