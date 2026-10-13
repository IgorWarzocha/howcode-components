import type { PluginRendererHost } from './plugins.js'
export type Chat = {
  composerProfile?: 'general' | 'coding' | undefined
  id: string
  title: string
  age: string
  lastModifiedMs?: number | undefined
  conversationId?: string | undefined
  summary?: string | undefined
  running?: boolean | undefined
  unread?: boolean | undefined
  pinned?: boolean | undefined
  branchName?: string | null | undefined
}

export type DirectoryWorktreeInfo = {
  rootDirectoryId: string
  branchName: string | null
  parentBranchName?: string | null | undefined
  isMain: boolean
  source: 'howcode' | 'imported'
  completed?: boolean | undefined
}

export type WorkingDirectory = {
  id: string
  resolvedId?: string | undefined
  name: string
  chats: Chat[]
  latestModifiedMs?: number | undefined
  pinned?: boolean | undefined
  collapsed?: boolean | undefined
  chatsLoaded?: boolean | undefined
  chatCount?: number | undefined
  repoOriginUrl?: string | undefined | null
  repoOriginChecked?: boolean | undefined
  worktreeDirectory?: string | undefined
  worktree?: DirectoryWorktreeInfo | undefined
}

export type DirectoryGitState = {
  directoryId: string
  isGitRepo: boolean
  branch: string | null
  branches: string[]
  defaultBranchName: string | null
  devBranchName: string | null
  mainBranchName: string | null
  fileCount: number
  stagedFileCount: number
  unstagedFileCount: number
  untrackedFileCount: number
  insertions: number
  deletions: number
  hasOrigin: boolean
  originName: string | null
  originUrl: string | null
  gitOpsModeOverride: 'commit' | 'commit-push' | null
  worktrees: DirectoryGitWorktreeEntry[]
}

export type DirectoryGitWorktreeEntry = {
  path: string
  branch: string | null
  head: string | null
  detached: boolean
}

export type SidebarSettings = {
  preferredDirectoryLocation: string | null
  hideSidebarSessionCounts: boolean
}
export type SidebarSettingsTarget = {
  category?: 'general' | 'chat' | 'shortcuts' | 'components' | undefined
  componentId?: string | undefined
  settingId?: string | undefined
}
export type SidebarActionResult = {
  ok: boolean
  result?: {
    didMutate?: boolean | undefined
    rootDirectoryId?: string | undefined
    removedWorktreeIds?: string[] | undefined
    parentBranchName?: string | null | undefined
    worktreeRemoved?: boolean | undefined
    worktreeCompleted?: boolean | undefined
    message?: string | null | undefined
    error?: string | undefined
    directoryId?: string | undefined
    branchName?: string | null | undefined
    failedWorktreeBranchName?: string | null | undefined
    failedWorktreePath?: string | undefined
  } | null
}
export type SidebarActionPayload = {
  worktrees?: { worktreePath: string; branchName?: string | null | undefined }[] | undefined
  directoryId?: string | undefined
  directoryIds?: string[] | undefined
  directoryName?: string | undefined
  directoryPath?: string | undefined
  createIfMissing?: boolean | undefined
  repoUrl?: string | undefined
  parentPath?: string | undefined
  rootDirectoryId?: string | undefined
  worktreePath?: string | undefined
  worktreeDirectory?: string | undefined
  branchName?: string | null | undefined
  conversationId?: string | undefined
  composerProfile?: 'general' | 'coding' | undefined
  chatId?: string | undefined
  chatIds?: string[] | undefined
  value?: string | undefined
}
export type SidebarActionInvoker = (
  action:
    | 'chat.assign-branch'
    | 'chat.delete'
    | 'chat.delete-many'
    | 'chat.new'
    | 'chat.pin'
    | 'chat.rename'
    | 'directory.add'
    | 'directory.edit-name'
    | 'directory.pin'
    | 'directory.remove'
    | 'directory.select'
    | 'directory.sidebar-scope'
    | 'git.switch-branch'
    | 'worktrees.mark-worktree-complete'
    | 'worktrees.create-worktree'
    | 'worktrees.merge-completed-worktrees'
    | 'worktrees.merge-worktree'
    | 'worktrees.prune-branch'
    | 'worktrees.remove-completed-worktrees'
    | 'worktrees.remove-worktree'
    | 'worktrees.mark-worktree-incomplete'
    | 'worktrees.set-worktree-directory',
  payload?: SidebarActionPayload | undefined,
) => Promise<SidebarActionResult | null>
export type SidebarFolderListing = {
  homePath: string
  currentPath: string
  parentPath: string | null
  entries: { path: string; name: string; kind: 'directory' }[]
}
export type SidebarQueries = {
  getFavicon: (directoryId: string) => Promise<string | null>
  listFolders: (request: {
    path?: string | null | undefined
  }) => Promise<SidebarFolderListing | null>
}
export type SidebarBranchSwitcherProps = {
  branchLabel: string
  gitState: DirectoryGitState
  directory: WorkingDirectory
}
export type SidebarDirectoryTools = {
  notify: (message: string) => void
  host: PluginRendererHost
  queries: SidebarQueries
  activeView: string
  loading: boolean
  directories: WorkingDirectory[]
  composerDirectoryId: string
  projection: SidebarProjection
  activity: {
    subscribeDesktop: (listener: (event: unknown) => void) => () => void
    listTerminals: () => Promise<unknown>
    subscribeTerminal: (listener: (event: unknown) => void) => () => void
  }
  collapsedDirectoryIds: Record<string, boolean>
  initialVisibleDirectoryIds: string[] | null | undefined
  selectedDirectoryId: string
  selectedChatId: string | null
  terminalRunningWorkspaceIds: ReadonlySet<string>
  terminalRunningConversationIds: ReadonlySet<string>
  onAction: SidebarActionInvoker
  onLoadDirectoryChats: (
    directoryId: string,
    options?: { replaceLocalDraftConversationId?: string | null | undefined },
  ) => Promise<unknown>
  appSettings: SidebarSettings
  onOpenSettingsPanel: (target?: SidebarSettingsTarget) => void
  onDirectorySelect: (directoryId: string) => void
  onDirectoryPrimeSelection: (directoryId: string) => void
  onDirectoryTargetSelected: () => void
  onChatOpen: (directoryId: string, chatId: string, conversationId: string) => void
  onShowView: (view: string) => void
  onToggleDirectoryCollapse: (directoryId: string) => void
}
export type SidebarHistoryProps = {
  onClose: () => void
  onOpenChat: (directoryId: string, chatId: string, conversationId: string) => void
}
export type SidebarProjection = {
  upsertWorktree: (input: {
    rootDirectoryId: string
    worktreeDirectoryId: string
    branchName: string | null
    parentBranchName: string | null
  }) => void
  removeWorktree: (directoryId: string) => void
  setWorktreeCompleted: (directoryId: string, completed: boolean) => void
  setWorktreeDirectory: (directoryId: string, worktreeDirectory: string) => void
  repositoryChanged: (directoryId: string) => void
  refreshFolders: () => Promise<unknown>
}
