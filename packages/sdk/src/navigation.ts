import type { ReactNode, RefObject } from 'react'
import type { PluginConversation, PluginRendererHost } from './plugins.js'
import type { SidebarDirectoryTools } from './sidebar-worktrees.js'

export const DEFAULT_WORKSPACE_ID = 'howcode:default-workspace'
export type NavigationChat = {
  id: string
  title: string
  age: string
  conversationId?: string | undefined
  running?: boolean | undefined
  unread?: boolean | undefined
  pinned?: boolean | undefined
  workspaceId: string | null
  directoryId: string
  composerProfile: 'general' | 'coding'
}
export type Workspace = {
  id: string
  name: string
  collapsed: boolean
  directoryId?: string | null
  chats: NavigationChat[]
}
export type NavigationWorkspaceState = {
  workspaces: Workspace[]
  unassignedChats: NavigationChat[]
}
export type NavigationInboxChat = {
  chatId: string
  title: string
  directoryId: string
  directoryName: string
  conversationId: string
  age: string
  lastActivityMs?: number | undefined
  preview: string | null
  running: boolean
  unread: boolean
  composerProfile?: 'general' | 'coding' | undefined
}
export type NavigationActionPayloads = {
  'workspace.collapse': { workspaceId: string; value: boolean }
  'workspace.reorder': { workspaceIds: string[] }
  'workspace.rename': { workspaceId: string; value: string }
  'directory.edit-name': { directoryId: string; directoryName: string }
  'chat.move': { conversationId: string; workspaceId: string | null }
  'chat.archive': { chatId: string }
  'chat.pin': { chatId: string }
  'chat.rename': {
    directoryId: string
    conversationId: string | undefined
    chatId: string
    value: string
  }
  'inbox.clear-read': { olderThanDays: number | null }
}
export type NavigationActionInvoker = <Action extends keyof NavigationActionPayloads>(
  action: Action,
  payload: NavigationActionPayloads[Action],
) => Promise<unknown>
export type NavigationWorkspaceSlot = {
  workspaceId: string
  onOpenConversation: (conversation: PluginConversation) => void
}
/** Shell-owned domain state and capabilities; navigation owns its presentation and transient UI. */
export type NavigationProps = {
  host: PluginRendererHost
  activeView: string
  pageViews: readonly { name: string; id: string; label: string }[]
  workspaceNavigationState: NavigationWorkspaceState | null
  workspaceNavigationLoading?: boolean
  inboxChats: NavigationInboxChat[]
  inboxLoading?: boolean
  appLaunchedAtMs: number
  terminalRunningConversationIds: ReadonlySet<string>
  selectedInboxConversationId: string | null
  selectedChatId: string | null
  selectedWorkspaceId: string | null
  directoryScopeLockActive: boolean
  compactMode?: boolean
  onAction: NavigationActionInvoker
  onShowView: (view: string) => void
  onShowWorkspace: () => void
  onToggleSidebar: () => void
  onCreateWorkspace: (name: string) => Promise<unknown>
  onSelectWorkspace: (workspaceId: string | null) => void
  onNewChat: (workspaceId: string | null) => void
  onChatOpen: (
    directoryId: string,
    chatId: string,
    conversationId: string,
    composerProfile?: 'general' | 'coding',
  ) => void
  onDismissInboxChat: (chat: NavigationInboxChat) => void
  onSelectInboxChat: (chat: NavigationInboxChat) => void
  directoryTools: SidebarDirectoryTools
  renderWorkspaceSidebar: (slot: NavigationWorkspaceSlot) => ReactNode
  renderWorkspaceActions: (slot: NavigationWorkspaceSlot & { onClose: () => void }) => ReactNode
  layoutActions: { conversationId: string; saveDefault: () => void } | null
  renderSettingsMenu: (slot: {
    menuId: string
    open: boolean
    panelRef: RefObject<HTMLDivElement | null>
    onClose: () => void
  }) => ReactNode
}
