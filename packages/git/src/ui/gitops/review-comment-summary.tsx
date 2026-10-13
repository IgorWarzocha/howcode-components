import { Tooltip } from '@howaboua/howcode-sdk/common/tooltip'
import { composerTextActionButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import {
  appToneMutedClass,
  appToneTextClass,
  appTypeTinyClass,
} from '@howaboua/howcode-sdk/ui/typography-scale'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { buildGitOpsCommentCards } from './review/review-comment-card.js'
import type { GitOpsReviewController } from './review/review-controller.js'

type ReviewCommentSummaryProps = {
  review: GitOpsReviewController
  onReviewPrepared: () => void
}

export function ReviewCommentSummary({ review, onReviewPrepared }: ReviewCommentSummaryProps) {
  const commentCards = buildGitOpsCommentCards(review.comments)
  return (
    <div className="grid min-w-0 gap-1">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          className={composerTextActionButtonClass}
          disabled={!review.canPrepare || review.preparing}
          title="Add saved comments to the Composer draft without sending"
          onClick={async () => {
            if (await review.prepare()) onReviewPrepared()
          }}
        >
          {review.preparing ? 'Adding…' : 'Add to Composer'}
        </button>
        <div className="min-w-0 overflow-x-auto px-1 py-1">
          <div className="flex min-w-max items-center gap-2">
            {commentCards.map((comment) => (
              <Tooltip key={comment.id} content={comment.body || 'Open comment'}>
                <button
                  type="button"
                  className={cn(
                    'inline-flex h-7 min-w-0 shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-0 transition-colors duration-150 hover:bg-[color:var(--surface-hover)] hover:text-[color:var(--text)]',
                    appTypeTinyClass,
                    appToneMutedClass,
                  )}
                  onClick={() => review.select(comment.id)}
                  aria-label={`Open comment on ${comment.filePath} ${comment.linesLabel}`}
                >
                  <span className={cn('max-w-40 truncate', appTypeTinyClass, appToneTextClass)}>
                    {comment.fileName}
                  </span>
                  <span className={cn('shrink-0', appTypeTinyClass)}>{comment.linesLabel}</span>
                </button>
              </Tooltip>
            ))}
          </div>
        </div>
      </div>
      {review.canPrepare ? null : (
        <p className="px-2 text-xs text-[color:var(--muted)]">
          Composer is unavailable. Saved comments are kept.
        </p>
      )}
    </div>
  )
}
