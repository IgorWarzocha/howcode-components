import type { Dispatch, KeyboardEventHandler, ReactNode, RefObject, SetStateAction } from 'react'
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
  hoverToFocus: boolean
  hoverToBlur: boolean
  gitOpsDefaultMode: GitOpsMode
  gitDiffFileTreeDefaultVisible: boolean
  gitDiffIncludeUntrackedDefault: boolean
  composerStreamingBehavior: GitReviewStreamingBehavior
}
export type GitReviewStreamingBehavior = 'steer' | 'followUp' | 'stop'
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
    composerSendOutcome?: 'sent' | 'stopped'
  } | null
}
export type GitActionInvoker = (
  action: 'git.commit' | 'git.commit-options' | 'git.write-file' | 'composer.send',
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
    text?: string | undefined
    streamingBehavior?: GitReviewStreamingBehavior | undefined
  },
) => Promise<GitActionResult | null>
export type GitCloseConfirmation = {
  open: boolean
  setOpen: (open: boolean) => void
}

/** Optional host input enhancement. Git owns the field and message state. */
export type GitDraftInput = {
  directoryId: string
  conversationId: string | null
  draftChatId: string
  composerPanelRef: RefObject<HTMLElement | null>
  inputLocked: boolean
  setDraftValue: Dispatch<SetStateAction<string>>
  setErrorMessage: Dispatch<SetStateAction<string | null>>
  children: (input: {
    leadingAdornment: ReactNode
    onKeyDown: KeyboardEventHandler<HTMLTextAreaElement>
  }) => ReactNode
}
export type RenderGitDraftInput = (input: GitDraftInput) => ReactNode

export type GitDiffEvent = {
  type: 'directory-diff-stream'
  event: import('../contracts.js').DirectoryDiffStreamEvent
}
