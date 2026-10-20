import type { WorkspaceLayoutOperation, WorkspaceLayoutSnapshot } from './workspace-layout-state.js'

export type ChatWorkspaceLayout = {
  conversationId: string
  workspaceId: string | null
  revision: number
  layout: WorkspaceLayoutSnapshot
}

export type WorkspaceLayoutRequest =
  | { action: 'read'; conversationId: string }
  | {
      action: 'save'
      conversationId: string
      revision: number
      layout: WorkspaceLayoutSnapshot
    }
  | {
      action: 'operate'
      conversationId: string
      revision: number
      operation: WorkspaceLayoutOperation
    }
  | { action: 'save-default'; conversationId: string; revision: number }

export type WorkspaceLayoutResponse =
  | { status: 'saved'; state: ChatWorkspaceLayout }
  | { status: 'conflict'; state: ChatWorkspaceLayout }

/** Host-owned per-chat persistence and workspace defaults, independent of agent access. */
export type PluginWorkspaceLayout = (
  request: WorkspaceLayoutRequest,
) => Promise<WorkspaceLayoutResponse>
