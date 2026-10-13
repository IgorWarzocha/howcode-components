import type { SavedReviewComment } from './review-model.js'

export type GitOpsReviewController = {
  comments: readonly SavedReviewComment[]
  error: string | null
  preparing: boolean
  canPrepare: boolean
  hasPendingReview: boolean
  selection: {
    commentId: string | null
    jumpKey: number
  }
  discard: () => void
  select: (commentId: string) => void
  prepare: () => Promise<boolean>
}
