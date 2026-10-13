import type { WorkingDirectory } from './sidebar-worktrees.js'

export type StoredDirectoryWorktree = {
  cwd: string
  rootCwd: string
  branchName: string | null
  parentBranchName?: string | null | undefined
  gitCommonDirectoryIdentity: string | null
  isMain: boolean
  source: 'howcode' | 'imported'
  completed: boolean
}
/** Core identity, persisted facts and admission; no Git decisions enter through these ports. */
export type SidebarServiceHost = {
  getDesktopWorkingDirectory: () => string
  listDirectories: (cwd: string) => WorkingDirectory[]
  ensureDirectory: (cwd: string) => unknown
  setDirectoryImportState: (imported: boolean) => unknown
  setDirectoryRepoOrigin: (id: string, origin: string | null) => unknown
  deleteDirectoryWorktreeMetadata: (id: string) => unknown
  upsertDirectoryWorktree: (input: Omit<StoredDirectoryWorktree, 'completed'>) => unknown
  getDirectoryWorktree: (id: string) => StoredDirectoryWorktree | null
  listDirectoryWorktreePaths: (id: string) => string[]
  getDirectoryWorktreeDirectory: (id: string) => string
  setDirectoryWorktreeDirectory: (id: string, value: string) => void
  setDirectoryWorktreeCompleted: (id: string, completed: boolean) => boolean
  registerManagedWorktree: (input: {
    branchName: string
    parentBranchName: string
    directoryId: string
    rootDirectoryId: string
    gitCommonDirectoryIdentity: string | null
  }) => void
  deleteDirectory: (id: string) => unknown
  hasRunningDirectoryChat: (id: string) => boolean
  listDirectoryFamilyBranchChatIds: (id: string, branch: string) => string[]
  listDirectoryChatIds: (id: string) => string[]
  listDirectoryConversationIds: (id: string) => string[]
  abortWorkspaceConversations: (ids: string[]) => Promise<void>
  setChatRunningState: (id: string, running: boolean) => unknown
  deletePersistedChats: (ids: string[]) => Promise<{ failedChatIds: string[] }>
  withDirectoryTeardown: <A>(id: string, operation: () => Promise<A>) => Promise<A>
  closeWorkspaceTerminals: (id: string) => Promise<void>
  hasActiveWorkspaceTerminal: (id: string) => Promise<boolean>
  assignChatBranch: (
    id: string,
    branch: string | null,
    directory: string | null,
  ) => { directoryId?: string | undefined; affectedDirectoryIds: string[] }
}
