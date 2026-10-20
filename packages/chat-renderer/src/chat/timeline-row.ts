import type { Message } from '@howaboua/howcode-sdk/chat-renderer'

export type ToolCallMessage = Extract<Message, { role: 'toolResult' | 'bashExecution' }>

export type TimelineTurnItem =
  | {
      kind: 'work-group'
      id: string
      messages: Message[]
    }
  | {
      kind: 'message'
      id: string
      message: Message
    }

export type TimelineRow =
  | {
      kind: 'history-divider'
      id: string
      hiddenCount: number
    }
  | {
      kind: 'turn'
      id: string
      userMessage: (Extract<Message, { role: 'assistant' | 'user' }> & { role: 'user' }) | null
      items: TimelineTurnItem[]
    }
  | {
      kind: 'summary'
      id: string
      message: Extract<Message, { role: 'branchSummary' | 'compactionSummary' }>
    }
  | TimelineTurnItem

export function isToolCallMessage(message: Message): message is ToolCallMessage {
  return message.role === 'toolResult' || message.role === 'bashExecution'
}

/** Live tool slots and committed entries share a call ID, not a transcript message ID. */
export function getWorkDisclosureId(message: Message) {
  return message.role === 'toolResult' && message.toolCallId
    ? `tool:${message.toolCallId}`
    : `message:${message.id}`
}

export function isTurnRowCollapsible(row: Extract<TimelineRow, { kind: 'turn' }>) {
  if (row.userMessage) {
    return row.items.length > 0
  }

  if (row.items.length === 0) {
    return false
  }

  if (row.items.length > 1) {
    return true
  }

  const [onlyItem] = row.items
  if (!onlyItem) {
    return false
  }

  if (onlyItem.kind === 'work-group') {
    return true
  }

  if (onlyItem.message.role !== 'assistant') {
    return true
  }

  return (onlyItem.message.thinkingContent?.length ?? 0) > 0
}
