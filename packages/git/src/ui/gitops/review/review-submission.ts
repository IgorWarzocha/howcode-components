import { getErrorMessage } from '@howaboua/howcode-sdk/errors'
import { getGitActionErrorMessage } from '../../action-results.js'
import type { GitActionInvoker, GitReviewStreamingBehavior } from '../../contracts.js'
import { buildReviewPrompt } from './review-prompt.js'
import type { ReviewContext, ReviewStore } from './review-store.js'

export async function sendReviewCommentsToComposer({
  context,
  contextId,
  handleAction,
  instruction,
  store,
  streamingBehavior,
}: {
  context: ReviewContext
  contextId: string
  handleAction: GitActionInvoker
  instruction?: string | null | undefined
  store: ReviewStore
  streamingBehavior: GitReviewStreamingBehavior
}): Promise<{ ok: boolean; error: string | null }> {
  try {
    const result = await handleAction('composer.send', {
      text: buildReviewPrompt({ comments: context.comments, instruction }),
      streamingBehavior,
    })
    const actionError = getGitActionErrorMessage(result, 'Could not send comments to the agent.')
    if (actionError) return { ok: false, error: actionError }
    if (result?.result?.composerSendOutcome === 'stopped') return { ok: false, error: null }

    const sentCommentIds = new Set(context.comments.map((comment) => comment.id))
    const latestContext = store.getContext(contextId)
    if (latestContext) {
      store.setContext(contextId, {
        comments: latestContext.comments.filter((comment) => !sentCommentIds.has(comment.id)),
        draft: latestContext.draft,
      })
    }
    return { ok: true, error: null }
  } catch (error) {
    return { ok: false, error: getErrorMessage(error, 'Could not send comments to the agent.') }
  }
}
