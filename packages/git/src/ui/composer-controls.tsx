import { useGitPresentation } from '@howaboua/howcode-sdk/git-renderer'
import { compactIconButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { GitBranch } from 'lucide-react'
import type { ComponentProps } from 'react'
import { isGitDiffPreferences } from '../diff-preferences-port.js'
import { ComposerDiffBaselineSelector, getGitOpsEntryButtonClass } from './gitops/index.js'
import { useGitRepositoryState } from './hooks/useGitRepositoryState.js'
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
    'branch' | 'directoryGitState' | 'selectedBaseline' | 'onSelectBaseline'
  > & {
    directoryGitState:
      | ComponentProps<typeof ComposerDiffBaselineSelector>['directoryGitState']
      | null
  }
  showGitOps: boolean
}) {
  const enabled = useGitEnabled()
  const repository = useGitRepositoryState(selector.directoryId)
  const presentation = useGitPresentation()
  const preferences = isGitDiffPreferences(presentation?.preferences)
    ? presentation.preferences
    : null
  if (!enabled) return null
  const gitState = repository.data ?? null
  const gitVisualMode = gitState?.isGitRepo
    ? gitState.fileCount > 0
      ? 'dirty'
      : 'clean'
    : 'not-git'
  return (
    <>
      {gitState?.isGitRepo && preferences ? (
        <ComposerDiffBaselineSelector
          {...selector}
          branch={gitState.branch}
          directoryGitState={gitState}
          selectedBaseline={preferences.baseline}
          onSelectBaseline={preferences.onSetBaseline}
        />
      ) : null}
      {showGitOps ? <GitOpsEntryButton gitVisualMode={gitVisualMode} /> : null}
    </>
  )
}
