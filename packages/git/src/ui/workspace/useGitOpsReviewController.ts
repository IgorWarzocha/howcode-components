import { useCallback, useEffect, useMemo, useState } from 'react'
import type { DirectoryDiffBaseline } from '../contracts.js'
import {
  type GitOpsReviewController,
  getReviewContextId,
  prepareReviewCommentsForComposer,
  type ReviewContext,
  reviewStore,
  type SavedReviewComment,
} from '../gitops/index.js'
import { useGitEnabled } from '../renderer-host.js'

function hasSavedComments(context: ReviewContext | null): context is ReviewContext {
  return Boolean(context && context.comments.length > 0)
}

export function useGitOpsReviewController({
  baseline,
  composerDirectoryId,
  prepareReview,
  handleOpenWorktreeDiffFile,
  includeUntracked,
}: {
  baseline: DirectoryDiffBaseline | null
  composerDirectoryId: string
  prepareReview: ((text: string) => boolean) | undefined
  handleOpenWorktreeDiffFile: (filePath: string) => void
  includeUntracked: boolean
}): GitOpsReviewController {
  const enabled = useGitEnabled()
  const [comments, setComments] = useState<SavedReviewComment[]>([])
  const [hasPendingReview, setHasPendingReview] = useState(false)
  const [selectedCommentId, setSelectedCommentId] = useState<string | null>(null)
  const [selectedCommentJumpKey, setSelectedCommentJumpKey] = useState(0)
  const [preparing, setPreparing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const contextId = useMemo(
    () => getReviewContextId({ baseline, includeUntracked, directoryId: composerDirectoryId }),
    [baseline, composerDirectoryId, includeUntracked],
  )

  useEffect(() => {
    if (!enabled) return
    const syncReview = () => {
      if (!contextId) {
        setComments([])
        setHasPendingReview(false)
        return
      }

      const context = reviewStore.getContext(contextId)
      setComments(context?.comments ?? [])
      setHasPendingReview(Boolean(context && (context.comments.length > 0 || context.draft)))
    }

    setSelectedCommentId(null)
    setSelectedCommentJumpKey(0)
    syncReview()
    return reviewStore.subscribe(syncReview)
  }, [contextId, enabled])

  const prepare = useCallback(async () => {
    if (!contextId || preparing) return false
    const context = reviewStore.getContext(contextId)
    if (!hasSavedComments(context)) return false

    setPreparing(true)
    setError(null)
    setSelectedCommentId(null)
    try {
      const result = await prepareReviewCommentsForComposer({
        context,
        contextId,
        prepareReview,
        store: reviewStore,
      })
      setError(result.error)
      return result.ok
    } finally {
      setPreparing(false)
    }
  }, [contextId, prepareReview, preparing])

  const select = useCallback(
    (commentId: string) => {
      const selected = comments.find((comment) => comment.id === commentId)
      if (!selected) return
      setSelectedCommentId(commentId)
      setSelectedCommentJumpKey((current) => current + 1)
      handleOpenWorktreeDiffFile(selected.target.filePath)
    },
    [comments, handleOpenWorktreeDiffFile],
  )

  const discard = useCallback(() => {
    if (contextId) reviewStore.clearContext(contextId)
  }, [contextId])

  return useMemo(
    () => ({
      comments,
      error,
      preparing,
      canPrepare: Boolean(prepareReview),
      hasPendingReview,
      selection: { commentId: selectedCommentId, jumpKey: selectedCommentJumpKey },
      discard,
      select,
      prepare,
    }),
    [
      comments,
      discard,
      error,
      hasPendingReview,
      select,
      selectedCommentId,
      selectedCommentJumpKey,
      prepare,
      prepareReview,
      preparing,
    ],
  )
}
