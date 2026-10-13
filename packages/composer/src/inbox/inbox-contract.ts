export type InboxComposerChat = {
  chatId: string
  directoryId: string
  conversationId: string
  running: boolean
  branchName?: string | null | undefined
  composerProfile?: 'general' | 'coding' | undefined
}

export function getInboxChatComposerProfile(
  chat: Pick<InboxComposerChat, 'composerProfile'> | null | undefined,
): 'general' | 'coding' {
  return chat?.composerProfile ?? 'coding'
}
