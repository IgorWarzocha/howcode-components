import type { QueryClient } from '@tanstack/react-query'
import type { WorkspaceAction } from './contracts.js'
import { invalidateDirectoryWorktreeQueries } from './diff-cache.js'

export function createGitWorkspaceCommands({
  composerDirectoryId,
  dispatch,
  queryClient,
}: {
  composerDirectoryId: string
  dispatch: (action: WorkspaceAction) => void
  queryClient: QueryClient
}) {
  const handleOpenGitOpsView = (options: { filePath?: string | null } = {}) => {
    if (composerDirectoryId) {
      invalidateDirectoryWorktreeQueries({ queryClient, directoryId: composerDirectoryId })
    }

    dispatch({ type: 'open-gitops', filePath: options.filePath ?? null })
  }

  const handleCloseGitOpsView = () => {
    dispatch({ type: 'close-gitops' })
  }

  const handleOpenWorktreeDiffFile = (filePath: string) => {
    handleOpenGitOpsView({ filePath })
  }

  return { handleOpenGitOpsView, handleCloseGitOpsView, handleOpenWorktreeDiffFile }
}
