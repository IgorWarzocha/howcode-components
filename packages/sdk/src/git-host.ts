/** Host-owned metadata and model completion consumed by the Git component. */
export type GitHost = {
  cleanupLegacyState: (purge: (directoryId: string) => Promise<boolean>) => Promise<void>
  getDirectoryGitOpsMode: (directoryId: string) => 'commit' | 'commit-push' | null
  publishDiffEvent: (event: unknown) => void
  actionHost: (payload: Record<string, unknown>) => {
    setDirectoryGitOpsMode: (id: string, mode: 'commit' | 'commit-push' | null) => unknown
    setDirectoryRepoOrigin: (id: string, origin: string | null) => unknown
    persistedConversationId: string | null
    saveDiffPreferences: (
      id: string,
      value: {
        baseline?: GitDiffBaseline | null
        renderMode?: 'stacked' | 'split' | null
      },
    ) => unknown
    completeCommitMessage: (prompt: string) => Promise<string | null>
  }
}

export type GitDiffBaseline =
  | { kind: 'head' }
  | { kind: 'previous' }
  | { kind: 'main-branch' }
  | { kind: 'dev-branch' }
  | { kind: 'last-opened'; rev: string; capturedAt?: string | null | undefined }
  | { kind: 'parent-branch'; branchName: string }
  | { kind: 'branch'; branchName: string }
  | { kind: 'commit'; sha: string }
