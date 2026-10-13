import { getErrorMessage } from '@howaboua/howcode-sdk/errors'
import { buildReviewPrompt } from './review-prompt.js'
import type { ReviewContext, ReviewStore } from './review-store.js'

export async function prepareReviewCommentsForComposer({
  context,
  contextId,
  prepareReview,
  store,
}: {
  context: ReviewContext
  contextId: string
  prepareReview: ((text: string) => boolean) | undefined
  store: ReviewStore
}): Promise<{ ok: boolean; error: string | null }> {
  try {
    if (!prepareReview?.(buildReviewPrompt({ comments: context.comments }))) {
      return { ok: false, error: 'Composer is unavailable. Comments have not been added.' }
    }

    const transferredCommentIds = new Set(context.comments.map((comment) => comment.id))
    const latestContext = store.getContext(contextId)
    if (latestContext) {
      store.setContext(contextId, {
        comments: latestContext.comments.filter(
          (comment) => !transferredCommentIds.has(comment.id),
        ),
        draft: latestContext.draft,
      })
    }
    return { ok: true, error: null }
  } catch (error) {
    return { ok: false, error: getErrorMessage(error, 'Could not add comments to Composer.') }
  }
}
