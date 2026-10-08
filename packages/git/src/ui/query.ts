import type { GitService } from '../service/contracts.js'
import type {
  DirectoryCommitEntry,
  DirectoryDiffBaseline,
  DirectoryDiffFileContentsRequest,
  DirectoryDiffFileContentsResult,
  DirectoryDiffImagePreview,
  DirectoryDiffImageSide,
  DirectoryDiffStatsResult,
  DirectoryGitState,
} from './contracts.js'

export type GitBridge = {
  getDirectoryGitState?: GitService['loadDirectoryGitState'] | undefined
  startDirectoryDiffStream?: GitService['startDirectoryDiffStream'] | undefined
  cancelDirectoryDiffStream?: GitService['cancelDirectoryDiffStream'] | undefined
  getDirectoryDiffStats?: GitService['loadDirectoryDiffStats'] | undefined
  getDirectoryDiffImagePreview?: GitService['loadDirectoryDiffImagePreview'] | undefined
  getDirectoryDiffFileContents?: GitService['loadDirectoryDiffFileContents'] | undefined
  listDirectoryCommits?: GitService['listDirectoryCommits'] | undefined
}

export function createGitClient(getBridge: () => GitBridge | undefined) {
  async function getDirectoryGitStateQuery(directoryId: string): Promise<DirectoryGitState | null> {
    return (await getBridge()?.getDirectoryGitState?.(directoryId)) ?? null
  }

  async function startDirectoryDiffStreamQuery(
    directoryId: string,
    baseline: DirectoryDiffBaseline | null = null,
    streamId: string | null = null,
    includeUntracked = false,
  ) {
    return (
      (await getBridge()?.startDirectoryDiffStream?.(
        directoryId,
        baseline,
        streamId,
        includeUntracked,
      )) ?? null
    )
  }

  function canStartDirectoryDiffStreamQuery() {
    return typeof getBridge()?.startDirectoryDiffStream === 'function'
  }

  async function cancelDirectoryDiffStreamQuery(streamId: string): Promise<void> {
    await getBridge()?.cancelDirectoryDiffStream?.(streamId)
  }

  async function getDirectoryDiffStatsQuery(
    directoryId: string,
    baseline: DirectoryDiffBaseline | null = null,
    includeUntracked = false,
  ): Promise<DirectoryDiffStatsResult | null> {
    return (
      (await getBridge()?.getDirectoryDiffStats?.(directoryId, baseline, includeUntracked)) ?? null
    )
  }

  async function getDirectoryDiffImagePreviewQuery(request: {
    directoryId: string
    baseline?: DirectoryDiffBaseline | null | undefined
    path: string
    side: DirectoryDiffImageSide
  }): Promise<DirectoryDiffImagePreview> {
    return (await getBridge()?.getDirectoryDiffImagePreview?.(request)) ?? null
  }

  async function getDirectoryDiffFileContentsQuery(
    request: DirectoryDiffFileContentsRequest,
  ): Promise<DirectoryDiffFileContentsResult | null> {
    return (await getBridge()?.getDirectoryDiffFileContents?.(request)) ?? null
  }

  async function listDirectoryCommitsQuery(
    directoryId: string,
    limit = 50,
  ): Promise<DirectoryCommitEntry[]> {
    return (await getBridge()?.listDirectoryCommits?.(directoryId, limit)) ?? []
  }

  return {
    getDirectoryGitStateQuery,
    startDirectoryDiffStreamQuery,
    canStartDirectoryDiffStreamQuery,
    cancelDirectoryDiffStreamQuery,
    getDirectoryDiffStatsQuery,
    getDirectoryDiffImagePreviewQuery,
    getDirectoryDiffFileContentsQuery,
    listDirectoryCommitsQuery,
  }
}

export type GitClient = ReturnType<typeof createGitClient>
