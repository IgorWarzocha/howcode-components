import { useCallback, useEffect, useRef, useState } from 'react'
import type { GitOpsCommitOutcome } from './git-commit-action.js'

type GitOpsMessageStatus = {
  errorMessage: string | null
  setErrorMessage: (message: string | null) => void
  setStatusMessage: (message: string | null) => void
  statusMessage: string | null
}

export function useGitOpsMessage({
  isTreeClean,
  directoryId,
  setPreviewPending,
  status,
}: {
  isTreeClean: boolean
  directoryId: string | null
  setPreviewPending: (pending: boolean) => void
  status: GitOpsMessageStatus
}) {
  const { errorMessage, setErrorMessage, setStatusMessage, statusMessage } = status
  const [value, setValue] = useState('')
  const [persistedCleanMessage, setPersistedCleanMessage] = useState<string | null>(null)
  const previousDirectoryIdRef = useRef<string | null>(directoryId)

  useEffect(() => {
    if (previousDirectoryIdRef.current === directoryId) return
    previousDirectoryIdRef.current = directoryId
    setValue('')
    setPersistedCleanMessage(null)
    setPreviewPending(false)
    setStatusMessage(null)
  }, [directoryId, setPreviewPending, setStatusMessage])

  if (!isTreeClean && persistedCleanMessage && value === persistedCleanMessage) {
    setValue('')
    setPersistedCleanMessage(null)
    setStatusMessage(null)
  }

  const onChange = useCallback(
    (nextValue: string) => {
      setValue(nextValue)
      if (errorMessage) setErrorMessage(null)
      if (statusMessage) setStatusMessage(null)
      if (nextValue.trim().length === 0) setPreviewPending(false)
      if (persistedCleanMessage && nextValue !== persistedCleanMessage) {
        setPersistedCleanMessage(null)
      }
    },
    [
      errorMessage,
      persistedCleanMessage,
      setErrorMessage,
      setPreviewPending,
      setStatusMessage,
      statusMessage,
    ],
  )

  const applyCommitOutcome = useCallback(
    (outcome: GitOpsCommitOutcome) => {
      if (outcome.nextMessage) {
        setValue(outcome.nextMessage)
      }
      if (outcome.previewed) setPreviewPending(true)
      if (outcome.committed) {
        setPreviewPending(false)
        if (outcome.persistedMessage) {
          setValue(outcome.persistedMessage)
          setPersistedCleanMessage(outcome.persistedMessage)
        }
        setStatusMessage(outcome.statusMessage)
      }
      setErrorMessage(outcome.errorMessage)
    },
    [setErrorMessage, setPreviewPending, setStatusMessage],
  )

  return {
    applyCommitOutcome,
    field: {
      onChange,
      value,
    },
    trimmedValue: value.trim(),
  }
}
