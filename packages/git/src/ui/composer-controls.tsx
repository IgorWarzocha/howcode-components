import { compactIconButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { GitBranch } from 'lucide-react'
import type { ComponentProps } from 'react'
import { ComposerDiffBaselineSelector, getGitOpsEntryButtonClass } from './gitops/index.js'
import { useGitEnabled } from './renderer-host.js'
import { useGitDiffSummary } from './workspace/diff-presentation.js'

function GitOpsEntryButton({
  gitVisualMode,
}: {
  gitVisualMode: Parameters<typeof getGitOpsEntryButtonClass>[0]
}) {
  const { requestDetail } = useGitDiffSummary()
  return (
    <button
      type="button"
      className={cn(
        compactIconButtonClass,
        'composer-gitops-control h-7 w-7',
        getGitOpsEntryButtonClass(gitVisualMode),
      )}
      onClick={requestDetail}
      aria-label="Git ops"
      data-tooltip="Git ops"
    >
      <GitBranch size={14} />
    </button>
  )
}

export function GitComposerControls({
  selector,
  showGitOps,
}: {
  selector: Omit<
    ComponentProps<typeof ComposerDiffBaselineSelector>,
    'branch' | 'directoryGitState'
  > & {
    directoryGitState:
      | ComponentProps<typeof ComposerDiffBaselineSelector>['directoryGitState']
      | null
  }
  showGitOps: boolean
}) {
  const enabled = useGitEnabled()
  if (!enabled) return null
  const gitState = selector.directoryGitState
  const gitVisualMode = gitState?.isGitRepo
    ? gitState.fileCount > 0
      ? 'dirty'
      : 'clean'
    : 'not-git'
  return (
    <>
      {gitState?.isGitRepo ? (
        <ComposerDiffBaselineSelector
          {...selector}
          branch={gitState.branch}
          directoryGitState={gitState}
        />
      ) : null}
      {showGitOps ? <GitOpsEntryButton gitVisualMode={gitVisualMode} /> : null}
    </>
  )
}
