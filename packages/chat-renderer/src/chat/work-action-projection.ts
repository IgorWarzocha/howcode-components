import type { ConversationRendererPort, Message } from '@howaboua/howcode-sdk/chat-renderer'
import type {
  ForwardedToolMessage,
  ToolPresentationResolution,
} from '@howaboua/howcode-sdk/tool-renderer'
import type { TimelineRow, TimelineTurnItem } from './timeline-row.js'
import { getWorkAttention } from './work-activity.js'

export type ProjectedWorkAction = {
  kind: 'action'
  message: Message
  presentation: ToolPresentationResolution | null
  nativeMessageId: string | null
  omittedCalls: number
}

export type WorkExecution = {
  kind: 'execution'
  message: Extract<Message, { role: 'toolResult' }>
  presentation: ToolPresentationResolution
  omittedCalls: number
}

type WorkDraft = { actions: ProjectedWorkAction[]; executions: WorkExecution[] }
type ChildPosition = { actions: ProjectedWorkAction[]; index: number }
type WorkGroup = Extract<TimelineTurnItem, { kind: 'work-group' }>
export type WorkProjection = ReturnType<typeof finishProjection>

function appendForwardedCalls(
  calls: readonly ForwardedToolMessage[],
  actions: ProjectedWorkAction[],
  positions: Map<string, ChildPosition>,
  describeTool: ConversationRendererPort['describeTool'],
) {
  for (const child of calls) {
    const action: ProjectedWorkAction = {
      kind: 'action',
      message: child,
      presentation: describeTool?.(child) ?? null,
      nativeMessageId: null,
      omittedCalls: 0,
    }
    const position = positions.get(child.toolCallId)
    if (position) {
      position.actions[position.index] = action
    } else {
      positions.set(child.toolCallId, { actions, index: actions.length })
      actions.push(action)
    }
  }
}

function projectWorkGroup(
  messages: Message[],
  describeTool: ConversationRendererPort['describeTool'],
  positions: Map<string, ChildPosition>,
): WorkDraft {
  const actions: ProjectedWorkAction[] = []
  const executions: WorkExecution[] = []

  for (const message of messages) {
    const presentation = message.role === 'toolResult' ? (describeTool?.(message) ?? null) : null
    const forwarding = presentation?.status === 'ready' ? presentation.forwarded : undefined
    if (
      message.role === 'toolResult' &&
      presentation &&
      forwarding &&
      forwarding.calls.length > 0
    ) {
      appendForwardedCalls(forwarding.calls, actions, positions, describeTool)
      executions.push({
        kind: 'execution',
        message,
        presentation,
        omittedCalls: forwarding.omittedCalls,
      })
    } else {
      actions.push({
        kind: 'action',
        message,
        presentation,
        nativeMessageId: message.id,
        omittedCalls: forwarding?.omittedCalls ?? 0,
      })
    }
  }

  return { actions, executions }
}

function finishProjection({ actions, executions }: WorkDraft) {
  const attentionActions = [...actions, ...executions].filter(
    ({ message }) => getWorkAttention(message) !== null,
  )
  const statusMessages = [
    ...actions.map(({ message }) => message),
    ...executions
      .filter(({ message }) => getWorkAttention(message) !== null)
      .map(({ message }) => message),
  ]
  const hasOmissions = [...actions, ...executions].some(({ omittedCalls }) => omittedCalls > 0)
  return { actions, executions, attentionActions, statusMessages, hasOmissions }
}

function workGroups(row: TimelineRow): WorkGroup[] {
  if (row.kind === 'turn')
    return row.items.filter((item): item is WorkGroup => item.kind === 'work-group')
  return row.kind === 'work-group' ? [row] : []
}

export function projectTimelineWork(
  rows: TimelineRow[],
  describeTool: ConversationRendererPort['describeTool'],
) {
  const positions = new Map<string, ChildPosition>()
  const drafts = new Map<string, WorkDraft>()
  for (const group of rows.flatMap(workGroups)) {
    drafts.set(group.id, projectWorkGroup(group.messages, describeTool, positions))
  }
  // Finalize after all snapshots: later Work blocks may update a call admitted in an earlier block.
  const projections = new Map<string, WorkProjection>()
  for (const [id, draft] of drafts) projections.set(id, finishProjection(draft))
  return projections
}
