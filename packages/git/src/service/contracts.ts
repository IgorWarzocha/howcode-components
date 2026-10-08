import type {
  DirectoryCommitEntry,
  DirectoryDiffBaseline,
  DirectoryDiffFileContentsRequest,
  DirectoryDiffFileContentsResult,
  DirectoryDiffImagePreview,
  DirectoryDiffImageSide,
  DirectoryDiffResolvedBaseline,
  DirectoryDiffStatsResult,
  DirectoryDiffStreamStartResult,
  DirectoryGitState,
} from '../contracts.js'

export type GitService = {
  loadDirectoryGitState: (directoryId: string) => Promise<DirectoryGitState | null>
  startDirectoryDiffStream: (
    directoryId: string,
    baseline?: DirectoryDiffBaseline | null,
    streamId?: string | null,
    includeUntracked?: boolean | null,
  ) => Promise<DirectoryDiffStreamStartResult>
  cancelDirectoryDiffStream: (streamId: string) => Promise<void>
  loadDirectoryDiffStats: (
    directoryId: string,
    baseline?: DirectoryDiffBaseline | null,
    includeUntracked?: boolean | null,
  ) => Promise<DirectoryDiffStatsResult | null>
  loadDirectoryDiffImagePreview: (request: {
    directoryId: string
    baseline?: DirectoryDiffBaseline | null | undefined
    path: string
    side: DirectoryDiffImageSide
  }) => Promise<DirectoryDiffImagePreview>
  loadDirectoryDiffFileContents: (
    request: DirectoryDiffFileContentsRequest,
  ) => Promise<DirectoryDiffFileContentsResult>
  captureDirectoryDiffBaseline: (
    directoryId: string,
  ) => Promise<DirectoryDiffResolvedBaseline | null>
  listDirectoryCommits: (
    directoryId: string,
    limit?: number | null | undefined,
  ) => Promise<DirectoryCommitEntry[]>
}
