import type { SidebarServiceHost } from '@howaboua/howcode-sdk/sidebar-host'
import type { SidebarActionPayload } from '@howaboua/howcode-sdk/sidebar-worktrees'

export type {
  SidebarServiceHost,
  StoredDirectoryWorktree,
} from '@howaboua/howcode-sdk/sidebar-host'

export type SidebarActionData = {
  error?: string | undefined
  message?: string | null | undefined
  didMutate?: boolean | undefined
  directoryId?: string | undefined
  rootDirectoryId?: string | undefined
  branchName?: string | null | undefined
  parentBranchName?: string | null | undefined
  failedWorktreeBranchName?: string | null | undefined
  failedWorktreePath?: string | undefined
  removedWorktreeIds?: string[] | undefined
  failedChatIds?: string[] | undefined
  affectedDirectoryIds?: string[] | undefined
  worktreeCompleted?: boolean | undefined
  worktreeRemoved?: boolean | undefined
}
export type ActionHandlerResult =
  | { handled: true; result?: SidebarActionData | null | undefined }
  | { handled: false }
export function handledAction(result?: SidebarActionData | null): ActionHandlerResult {
  return { handled: true, result }
}
export function unhandledAction(): ActionHandlerResult {
  return { handled: false }
}

const hostMethods = [
  'getDesktopWorkingDirectory',
  'listDirectories',
  'ensureDirectory',
  'setDirectoryImportState',
  'setDirectoryRepoOrigin',
  'deleteDirectoryWorktreeMetadata',
  'upsertDirectoryWorktree',
  'getDirectoryWorktree',
  'listDirectoryWorktreePaths',
  'getDirectoryWorktreeDirectory',
  'setDirectoryWorktreeDirectory',
  'setDirectoryWorktreeCompleted',
  'registerManagedWorktree',
  'deleteDirectory',
  'hasRunningDirectoryChat',
  'listDirectoryFamilyBranchChatIds',
  'listDirectoryChatIds',
  'listDirectoryConversationIds',
  'abortWorkspaceConversations',
  'setChatRunningState',
  'deletePersistedChats',
  'withDirectoryTeardown',
  'closeWorkspaceTerminals',
  'hasActiveWorkspaceTerminal',
  'assignChatBranch',
] as const satisfies readonly (keyof SidebarServiceHost)[]
export function isSidebarServiceHost(value: unknown): value is SidebarServiceHost {
  return (
    typeof value === 'object' &&
    value !== null &&
    hostMethods.every((name) => typeof Reflect.get(value, name) === 'function')
  )
}

export type SidebarActionRequest = { action: string; payload: SidebarActionPayload }
