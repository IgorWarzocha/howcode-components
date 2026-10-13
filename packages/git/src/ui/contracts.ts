import type { DirectoryFileWriteResult, GitOpsMode } from '../contracts.js'

export type {
  DirectoryCommitEntry,
  DirectoryDiffBaseline,
  DirectoryDiffDefaultBaseline,
  DirectoryDiffFileContentIssue,
  DirectoryDiffFileContentsRequest,
  DirectoryDiffFileContentsResult,
  DirectoryDiffImagePreview,
  DirectoryDiffImageSide,
  DirectoryDiffPreferences,
  DirectoryDiffRenderMode,
  DirectoryDiffResolvedBaseline,
  DirectoryDiffResult,
  DirectoryDiffStatsResult,
  DirectoryDiffStreamEvent,
  DirectoryDiffStreamStartResult,
  DirectoryDiffTextFile,
  DirectoryFileWriteRequest,
  DirectoryFileWriteResult,
  DirectoryGitState,
  DirectoryGitWorktreeEntry,
  GitOpsMode,
} from '../contracts.js'

export type GitSettings = {
  gitOpsDefaultMode: GitOpsMode
  gitDiffFileTreeDefaultVisible: boolean
  gitDiffIncludeUntrackedDefault: boolean
}
export type GitWorkspaceInput = {
  appSettings: GitSettings
  directories: Array<{
    id: string
    worktree?: { parentBranchName?: string | null | undefined } | null | undefined
  }>
}
export type GitActionResult = {
  ok: boolean
  result?: {
    error?: string | undefined
    committed?: boolean | undefined
    previewed?: boolean | undefined
    pushed?: boolean | undefined
    message?: string | null | undefined
    fileWrite?: DirectoryFileWriteResult | undefined
  } | null
}
export type GitActionInvoker = (
  action: 'git.commit' | 'git.commit-options' | 'git.write-file',
  payload?: {
    directoryId?: string | undefined
    filePath?: string | undefined
    fileContents?: string | undefined
    expectedRevision?: string | undefined
    gitOpsMode?: GitOpsMode | null | undefined
    repoUrl?: string | undefined
    includeUnstaged?: boolean | undefined
    includeUntracked?: boolean | undefined
    message?: string | null | undefined
    preview?: boolean | undefined
    push?: boolean | undefined
  },
) => Promise<GitActionResult | null>
export type GitCloseConfirmation = {
  open: boolean
  setOpen: (open: boolean) => void
}

export type GitDiffEvent = {
  type: 'directory-diff-stream'
  event: import('../contracts.js').DirectoryDiffStreamEvent
}
