/** Read-only Git-owned progress. Neither commit metadata nor dirty files establish human activity. */
export type PluginGitProgress = (path: string) => Promise<
  | {
      status: 'available'
      branch: string | null
      changedFiles: number
      lastCommit: { id: string; at: string } | null
    }
  | { status: 'not-repository' }
>
