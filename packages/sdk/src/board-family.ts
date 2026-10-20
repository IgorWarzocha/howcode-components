import type { ConversationId, Tx } from '@earendil-works/pi-durable'

export type PluginBoardFamilyIdentity = {
  boardId: string
  anchorConversationId: string
  residentConversationId: string | null
}

export type PluginBoardThread = {
  boardId: string
  threadId: string
  title: string
  status: 'open' | 'completed' | 'abandoned'
  updatedAt: string
}
export type PluginBoardThreadQuery = {
  status?: PluginBoardThread['status']
  order?: 'oldest' | 'recent'
  limit?: number
}
export type PluginBoardThreadPage = {
  threads: readonly PluginBoardThread[]
  truncated: boolean
}

/** Board owns membership, authority and records. The host only composes this capability. */
export type PluginBoardFamily = {
  family: (conversationId: string) => Promise<PluginBoardFamilyIdentity | null>
  enrol: (input: { conversationId: string; anchorConversationId: string }) => Promise<void>
  designateResident: (input: {
    anchorConversationId: string
    conversationId: string | null
  }) => Promise<void>
  grantParticipation: (input: {
    anchorConversationId: string
    conversationId: string
    agentName: string
  }) => Promise<void>
  revokeParticipation: (input: {
    anchorConversationId: string
    conversationId: string
  }) => Promise<void>
  ensureSetupThread: (input: {
    conversationId: string
  }) => Promise<{ boardId: string; threadId: string }>
  recordSetup: (input: {
    conversationId: string
    body: string
    updateId: string
  }) => Promise<{ boardId: string; threadId: string }>
  threads: (
    conversationId: string,
    query?: PluginBoardThreadQuery,
  ) => Promise<PluginBoardThreadPage>
  /** Agents calls this within its own spawn commit, before accepting owned work. */
  threadReference: (tx: Tx, conversationId: ConversationId, threadId: string) => Promise<string>
}
