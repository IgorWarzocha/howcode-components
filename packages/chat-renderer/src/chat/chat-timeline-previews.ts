import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import { getAssistantPreview } from '../utils/chat-previews.js'
import type { TimelineRow, TimelineTurnItem } from './timeline-row.js'

export function getMessagePreview(message: Message) {
  switch (message.role) {
    case 'user':
      if (message.input?.semantics?.kind === 'operational')
        return message.input.semantics.label ?? 'Operational input'
      return [message.author?.name, message.content.join(' ').trim()].filter(Boolean).join(' — ')
    case 'branchSummary':
    case 'compactionSummary':
      return message.content.join(' ').trim()
    case 'assistant':
      return getAssistantPreview(message) ?? message.content.join(' ').trim()
    case 'toolResult':
      return [message.toolName, message.content.join(' ')].filter(Boolean).join(' — ')
    case 'custom':
      return [message.customType, message.content.join(' ')].filter(Boolean).join(' — ')
    case 'system':
      return [message.label, message.content.join(' ')].filter(Boolean).join(' — ')
    case 'bashExecution':
      return `$ ${message.command}`.trim()
    default:
      return ''
  }
}

function getWorkGroupPreview(item: Extract<TimelineTurnItem, { kind: 'work-group' }>) {
  const firstMessage = item.messages[0]
  if (!firstMessage) {
    return 'Tool call'
  }

  return getMessagePreview(firstMessage)
}

export function getCollapsedTurnPreview(row: Extract<TimelineRow, { kind: 'turn' }>) {
  if (row.userMessage) {
    const primary = getMessagePreview(row.userMessage)
    const firstAssistantMessage = row.items.find(
      (item) => item.kind === 'message' && item.message.role === 'assistant',
    ) as Extract<TimelineTurnItem, { kind: 'message' }> | undefined

    return {
      label: primary,
      secondary: firstAssistantMessage ? getMessagePreview(firstAssistantMessage.message) : null,
      italicLabel: false,
    }
  }

  const firstItem = row.items[0]
  if (!firstItem) {
    return { label: 'Continued turn', secondary: null, italicLabel: false }
  }

  if (firstItem.kind === 'work-group') {
    return { label: getWorkGroupPreview(firstItem), secondary: null, italicLabel: false }
  }

  if (firstItem.message.role === 'custom') {
    return {
      label: firstItem.message.customType,
      secondary: firstItem.message.content.join(' ').trim() || null,
      italicLabel: false,
      mutedLabel: true,
    }
  }

  if (firstItem.message.role === 'system') {
    return {
      label: firstItem.message.label,
      secondary: firstItem.message.content.join(' ').trim() || null,
      italicLabel: false,
      mutedLabel: true,
    }
  }

  return {
    label: getMessagePreview(firstItem.message),
    secondary: null,
    italicLabel: firstItem.message.role === 'assistant',
  }
}
