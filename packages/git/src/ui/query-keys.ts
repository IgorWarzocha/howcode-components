import type { DirectoryDiffBaseline } from '../contracts.js'

export const gitQueryKeys = {
  directoryGitState: (directoryId: string) =>
    ['desktop', 'directoryGitState', directoryId] as const,
  directoryDiffStatsPrefix: (directoryId: string) =>
    ['desktop', 'directoryDiffStats', directoryId] as const,
  directoryDiffStats: (
    directoryId: string,
    baseline: DirectoryDiffBaseline | null = null,
    includeUntracked = false,
  ) =>
    [
      'desktop',
      'directoryDiffStats',
      directoryId,
      baseline?.kind ?? 'head',
      baseline ?? null,
      includeUntracked,
    ] as const,
  directoryDiffImagePreview: (
    directoryId: string,
    path: string,
    side: 'old' | 'new',
    baseline: DirectoryDiffBaseline | null = null,
  ) =>
    [
      'desktop',
      'directoryDiffImagePreview',
      directoryId,
      path,
      side,
      baseline?.kind ?? 'head',
      baseline ?? null,
    ] as const,
  directoryDiffImagePreviewPrefix: (directoryId: string) =>
    ['desktop', 'directoryDiffImagePreview', directoryId] as const,
  directoryCommitsPrefix: (directoryId: string) =>
    ['desktop', 'directoryCommits', directoryId] as const,
  directoryCommits: (directoryId: string, limit = 50) =>
    ['desktop', 'directoryCommits', directoryId, limit] as const,
}
