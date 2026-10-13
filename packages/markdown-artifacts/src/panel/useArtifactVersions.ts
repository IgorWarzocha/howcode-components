import type { Dispatch, SetStateAction } from 'react'
import { useEffect } from 'react'
import type { ArtifactVersion } from '../contracts.js'

import { useArtifactQueries } from '../query.js'

export function useArtifactVersions(input: {
  selectedArtifactSlug: string | null
  selectedArtifactVersion: number | null
  setError: (message: string) => void
  setVersions: Dispatch<SetStateAction<ArtifactVersion[]>>
}) {
  const { listArtifactVersionsQuery } = useArtifactQueries()
  const { selectedArtifactSlug, selectedArtifactVersion, setVersions, setError } = input
  useEffect(() => {
    let cancelled = false
    if (!selectedArtifactSlug) {
      setVersions([])
      return
    }
    void selectedArtifactVersion
    void listArtifactVersionsQuery(selectedArtifactSlug)
      .then((nextVersions) => {
        if (!cancelled) setVersions(nextVersions)
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setVersions([])
          setError(error instanceof Error ? error.message : 'Could not load markdown versions.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [
    listArtifactVersionsQuery,
    selectedArtifactSlug,
    selectedArtifactVersion,
    setVersions,
    setError,
  ])
}
