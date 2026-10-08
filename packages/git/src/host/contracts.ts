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

export type GitRequestMap = {
  getDirectoryGitState: { params: { directoryId: string }; response: DirectoryGitState | null }
  startDirectoryDiffStream: {
    params: {
      directoryId: string
      baseline?: DirectoryDiffBaseline | null
      streamId?: string | null
      includeUntracked?: boolean | null
    }
    response: DirectoryDiffStreamStartResult
  }
  cancelDirectoryDiffStream: {
    params: { streamId: string }
    response: undefined
  }
  getDirectoryDiffStats: {
    params: {
      directoryId: string
      baseline?: DirectoryDiffBaseline | null
      includeUntracked?: boolean | null
    }
    response: DirectoryDiffStatsResult | null
  }
  getDirectoryDiffImagePreview: {
    params: {
      directoryId: string
      baseline?: DirectoryDiffBaseline | null | undefined
      path: string
      side: DirectoryDiffImageSide
    }
    response: DirectoryDiffImagePreview
  }
  getDirectoryDiffFileContents: {
    params: DirectoryDiffFileContentsRequest
    response: DirectoryDiffFileContentsResult
  }
  captureDirectoryDiffBaseline: {
    params: { directoryId: string }
    response: DirectoryDiffResolvedBaseline | null
  }
  listDirectoryCommits: {
    params: { directoryId: string; limit?: number | undefined | null | undefined }
    response: DirectoryCommitEntry[]
  }
}

export type GitRequestHandlers = {
  [K in keyof GitRequestMap]: (
    params: GitRequestMap[K]['params'],
  ) => Promise<GitRequestMap[K]['response']> | GitRequestMap[K]['response']
}
