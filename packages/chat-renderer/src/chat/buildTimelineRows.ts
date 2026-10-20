import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import { isToolCallMessage, type TimelineRow, type TimelineTurnItem } from './timeline-row.js'

type BuildTimelineRowsInput = {
  messages: Message[]
  previousMessageCount: number
}

function isSummaryMessage(
  message: Message,
): message is Extract<Message, { role: 'branchSummary' | 'compactionSummary' }> {
  return message.role === 'branchSummary' || message.role === 'compactionSummary'
}

function isUserMessage(
  message: Message,
): message is Extract<Message, { role: 'assistant' | 'user' }> & { role: 'user' } {
  return message.role === 'user'
}

function isStandaloneStatusMessage(message: Message) {
  if (
    message.role === 'system' &&
    (message.label === 'Model changed' || message.label === 'Reasoning changed')
  ) {
    return true
  }

  return message.role === 'custom'
}

function getOperationalInputIds(messages: Message[]) {
  return new Set(
    messages
      .filter(
        (message) => message.role === 'user' && message.input?.semantics?.kind === 'operational',
      )
      .map((message) => message.id),
  )
}

function isWorkMessage(message: Message, operationalInputIds: Set<string>) {
  return (
    isToolCallMessage(message) ||
    operationalInputIds.has(message.id) ||
    (Boolean(message.inputEntryIds?.length) &&
      message.inputEntryIds?.every((id) => operationalInputIds.has(id)))
  )
}

export function buildTimelineRows({
  messages,
  previousMessageCount,
}: BuildTimelineRowsInput): TimelineRow[] {
  const nextRows: TimelineRow[] = []
  let pendingWorkMessages: Message[] = []
  let currentTurn: Extract<TimelineRow, { kind: 'turn' }> | null = null
  let pendingImplicitTurnId: string | null = null
  let workTurnAnchor = 'start'
  let workSegmentIndex = 0
  const operationalInputIds = getOperationalInputIds(messages)

  const flushPendingWorkMessages = () => {
    if (pendingWorkMessages.length === 0) {
      return
    }

    const workGroup: Extract<TimelineTurnItem, { kind: 'work-group' }> = {
      kind: 'work-group',
      // Parallel results commit in completion order; no tool member can anchor a group.
      id: `work-group:${workTurnAnchor}:${workSegmentIndex}`,
      messages: pendingWorkMessages,
    }

    if (currentTurn) {
      currentTurn.items.push(workGroup)
    } else {
      currentTurn = {
        kind: 'turn',
        id: pendingImplicitTurnId ?? `turn:implicit:${workTurnAnchor}`,
        userMessage: null,
        items: [workGroup],
      }
      pendingImplicitTurnId = null
    }

    pendingWorkMessages = []
    workSegmentIndex += 1
  }

  const flushCurrentTurn = () => {
    if (!currentTurn) {
      return
    }

    nextRows.push(currentTurn)
    currentTurn = null
  }

  const appendStandaloneMessage = (
    timelineMessage: Extract<TimelineTurnItem, { kind: 'message' }>,
  ) => {
    const { message } = timelineMessage
    if (isSummaryMessage(message)) {
      flushCurrentTurn()
      nextRows.push({
        kind: 'summary',
        id: `summary:${message.id}`,
        message,
      })
      pendingImplicitTurnId =
        message.role === 'compactionSummary' ? `turn:post-summary:${message.id}` : null
      return true
    }

    if (isStandaloneStatusMessage(message)) {
      flushCurrentTurn()
      nextRows.push(timelineMessage)
      pendingImplicitTurnId = null
      return true
    }

    return false
  }

  if (previousMessageCount > 0) {
    nextRows.push({
      kind: 'history-divider',
      id: `history-divider:${previousMessageCount}`,
      hiddenCount: previousMessageCount,
    })
  }

  for (const message of messages) {
    if (isUserMessage(message)) {
      flushPendingWorkMessages()
      flushCurrentTurn()
      pendingImplicitTurnId = null
      workTurnAnchor = message.id
      workSegmentIndex = 0
      // Preserve the native turn identity and attachment owner without showing an automated prompt as a human bubble.
      currentTurn = { kind: 'turn', id: `turn:${message.id}`, userMessage: message, items: [] }
      if (isWorkMessage(message, operationalInputIds)) pendingWorkMessages.push(message)
      continue
    }

    if (isWorkMessage(message, operationalInputIds)) {
      pendingWorkMessages.push(message)
      continue
    }

    flushPendingWorkMessages()

    const timelineMessage: Extract<TimelineTurnItem, { kind: 'message' }> = {
      kind: 'message',
      id: message.id,
      message,
    }

    if (appendStandaloneMessage(timelineMessage)) {
      workTurnAnchor = message.id
      workSegmentIndex = 0
      continue
    }

    if (currentTurn) {
      currentTurn.items.push(timelineMessage)
    } else {
      currentTurn = {
        kind: 'turn',
        id: pendingImplicitTurnId ?? `turn:implicit:${workTurnAnchor}`,
        userMessage: null,
        items: [timelineMessage],
      }
      pendingImplicitTurnId = null
    }
  }

  flushPendingWorkMessages()
  flushCurrentTurn()

  return nextRows
}
