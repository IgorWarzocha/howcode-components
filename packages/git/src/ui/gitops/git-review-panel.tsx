import {
  compactIconButtonClass,
  composerTextActionButtonClass,
} from '@howaboua/howcode-sdk/ui/classes'
import { FolderGit2 } from 'lucide-react'
import { useRef } from 'react'
import type { GitActionInvoker, GitCloseConfirmation, GitSettings } from '../contracts.js'
import { GitCommitMessage } from './git-commit-message.js'
import type { GitOpsDiff, GitOpsDirectory, GitOpsFileTreeControl } from './git-ops-contracts.js'
import { GitOpsToolbar } from './git-ops-toolbar.js'
import type { GitOpsReviewController } from './review/review-controller.js'
import { ReviewCommentSummary } from './review-comment-summary.js'
import { UntrackedScopePopover } from './untracked-scope-popover.js'
import { useGitCommitState } from './useGitCommitState.js'

type GitReviewPanelProps = {
  appSettings: GitSettings
  diff: GitOpsDiff
  fileTree: GitOpsFileTreeControl
  onAction: GitActionInvoker
  onBack: () => void
  onLayoutChange: () => void
  onReviewPrepared: () => void
  directory: GitOpsDirectory
  review: GitOpsReviewController
  closeConfirmation: GitCloseConfirmation
}

export function GitReviewPanel({
  appSettings,
  diff,
  fileTree,
  onAction,
  onBack,
  onLayoutChange,
  onReviewPrepared,
  directory,
  review,
  closeConfirmation,
}: GitReviewPanelProps) {
  const controlsRef = useRef<HTMLDivElement>(null)
  const { message, options, primaryAction, repository, status } = useGitCommitState({
    appSettings,
    includeUntracked: diff.includeUntracked,
    onAction,
    directoryGitState: directory.gitState,
  })
  const hiddenUntracked = diff.includeUntracked ? 0 : (directory.gitState?.untrackedFileCount ?? 0)
  const hasComments = review.comments.length > 0
  const errorMessage = status.errorMessage ?? review.error ?? diff.loadError
  const commitDisabled = primaryAction.running || (repository.isGitRepo && !primaryAction.canCommit)
  const fileTreeLabel = fileTree.visible ? 'Hide changed files' : 'Show changed files'
  return (
    <div ref={controlsRef} className="git-review-panel grid min-w-0 gap-1">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <GitOpsToolbar
          controlsRef={controlsRef}
          diff={diff}
          onBack={onBack}
          closeConfirmation={closeConfirmation}
          options={options}
          directory={directory}
          repository={repository}
          review={review}
        />
        <button
          type="button"
          className={compactIconButtonClass}
          onClick={fileTree.toggle}
          aria-label={fileTreeLabel}
          data-tooltip={fileTreeLabel}
        >
          <FolderGit2 size={15} />
        </button>
        {hiddenUntracked > 0 ? (
          <UntrackedScopePopover count={hiddenUntracked} onInclude={diff.toggleIncludeUntracked} />
        ) : null}
        {repository.isGitRepo ? (
          <GitCommitMessage
            message={message}
            action={primaryAction}
            onLayoutChange={onLayoutChange}
          />
        ) : null}
        <button
          type="button"
          className={composerTextActionButtonClass}
          disabled={commitDisabled}
          onClick={() => void primaryAction.run()}
        >
          {primaryAction.running ? 'Working…' : primaryAction.label}
        </button>
      </div>
      {hasComments ? (
        <ReviewCommentSummary review={review} onReviewPrepared={onReviewPrepared} />
      ) : null}
      {status.statusMessage ? (
        <p role="status" className="px-2 text-xs text-[color:var(--muted)]">
          {status.statusMessage}
        </p>
      ) : null}
      {errorMessage ? (
        <p role="alert" className="px-2 text-xs text-[color:var(--danger)]">
          {errorMessage}
        </p>
      ) : null}
    </div>
  )
}
