import { compactIconButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import {
  workspaceFooterRowClass,
  workspaceFooterTrailingGroupClass,
} from '@howaboua/howcode-sdk/ui/footer-primitives'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { Columns2, Rows3 } from 'lucide-react'
import type { RefObject } from 'react'
import type { GitCloseConfirmation } from '../contracts.js'
import { DiffBaselineSelector } from './diff-baseline-selector.js'
import { GitOpsBackButton } from './git-ops-back-button.js'
import type { GitOpsDiff, GitOpsDirectory } from './git-ops-contracts.js'
import { GitOpsSettings } from './git-ops-settings.js'
import type { GitOpsReviewController } from './review/review-controller.js'
import type { GitCommitState } from './useGitCommitState.js'

type GitOpsToolbarProps = {
  controlsRef: RefObject<HTMLDivElement | null>
  diff: GitOpsDiff
  onBack: () => void
  closeConfirmation: GitCloseConfirmation
  options: GitCommitState['options']
  directory: GitOpsDirectory
  repository: GitCommitState['repository']
  review: Pick<GitOpsReviewController, 'discard' | 'hasPendingReview'>
}

function DiffLayoutControls({ diff }: { diff: GitOpsDiff }) {
  return (
    <>
      <button
        type="button"
        className={cn(
          compactIconButtonClass,
          'h-7 w-7',
          diff.renderMode === 'stacked' &&
            'bg-[color:var(--surface-hover)] text-[color:var(--text)]',
        )}
        onClick={() => diff.setRenderMode('stacked')}
        aria-label="Unified diff view"
        data-tooltip="Unified diff view"
      >
        <Rows3 size={14} />
      </button>
      <button
        type="button"
        className={cn(
          compactIconButtonClass,
          'h-7 w-7',
          diff.renderMode === 'split' && 'bg-[color:var(--surface-hover)] text-[color:var(--text)]',
        )}
        onClick={() => diff.setRenderMode('split')}
        aria-label="Split diff view"
        data-tooltip="Split diff view"
      >
        <Columns2 size={14} />
      </button>
    </>
  )
}

export function GitOpsToolbar({
  controlsRef,
  diff,
  onBack,
  closeConfirmation,
  options,
  directory,
  repository,
  review,
}: GitOpsToolbarProps) {
  return (
    <div className={cn(workspaceFooterRowClass, 'min-w-0 flex-[1_1_24rem] flex-wrap')}>
      {repository.isGitRepo ? (
        <div className="inline-flex items-center gap-1.5">
          <GitOpsSettings
            controlsRef={controlsRef}
            hasOrigin={repository.hasOrigin}
            includeUntracked={diff.includeUntracked}
            onToggleIncludeUntracked={diff.toggleIncludeUntracked}
            options={options}
            usesAppDefault={directory.gitState?.gitOpsModeOverride === null}
          />
          <DiffLayoutControls diff={diff} />
        </div>
      ) : null}

      <div className={cn(workspaceFooterTrailingGroupClass, 'relative min-w-0 flex-wrap')}>
        {repository.isGitRepo ? (
          <DiffBaselineSelector
            controlsRef={controlsRef}
            branch={directory.gitState?.branch ?? null}
            parentBranchName={directory.parentBranchName}
            directoryId={directory.gitState?.directoryId ?? ''}
            directoryGitState={directory.gitState}
            selectedBaseline={diff.baseline}
            onSelectBaseline={diff.setBaseline}
          />
        ) : null}
        <GitOpsBackButton
          hasPendingReview={review.hasPendingReview}
          onBack={onBack}
          closeConfirmation={closeConfirmation}
          onDiscardReview={review.discard}
        />
      </div>
    </div>
  )
}
