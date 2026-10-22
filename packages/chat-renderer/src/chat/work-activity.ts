import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import type {
  ToolPresentationProps,
  ToolPresentationResolution,
} from '@howaboua/howcode-sdk/tool-renderer'
import { getToolCallPreview, getToolCallTitle } from '../utils/chat-previews.js'
import { isToolCallMessage } from './timeline-row.js'
import { getToolDiffs } from './tool-diff.js'

export function hasWorkActionBody(message: Message) {
  if (message.role === 'bashExecution') return true
  if (message.role === 'toolResult') {
    return Boolean(
      message.args ||
        message.content.length > 0 ||
        message.images?.length ||
        message.diagnostics?.length ||
        getToolDiffs(message).length > 0,
    )
  }
  return (
    message.content.length > 0 ||
    (message.role === 'assistant' &&
      Boolean(message.thinkingContent?.length || message.thinkingRedacted))
  )
}

export function isFailedWork(message: Message) {
  if (message.role === 'bashExecution') {
    return message.exitCode !== null && message.exitCode !== 0 && !message.cancelled
  }
  return (
    ('isError' in message && Boolean(message.isError)) ||
    (message.role === 'assistant' && message.stopReason === 'error') ||
    (message.role === 'toolResult' && message.executionStatus === 'failed')
  )
}

export function getWorkAttention(message: Message) {
  if (isFailedWork(message)) return 'error'
  if (message.role !== 'toolResult') return null
  if (message.diagnostics?.some((diagnostic) => diagnostic.severity === 'error')) return 'error'
  if (message.executionStatus === 'aborted' || message.executionStatus === 'interrupted')
    return 'warn'
  if (message.diagnostics?.some((diagnostic) => diagnostic.severity === 'warn')) return 'warn'
  return null
}

export function isWorkRunning(message: Message) {
  if (message.role !== 'toolResult') return false
  return message.executionStatus === undefined
    ? Boolean(message.running)
    : message.executionStatus === 'running'
}

export function getWorkActionTitle(message: Message) {
  if (isToolCallMessage(message)) return getToolCallTitle(message)
  if (message.role === 'user') return message.input?.semantics?.label ?? 'Operational input'
  if (message.role === 'assistant') return 'Response'
  if (message.role === 'system') return message.label
  if (message.role === 'custom') return message.customType
  return 'Summary'
}

export function getWorkActionLabel(
  message: Message,
  presentation: ToolPresentationResolution | null,
  describeToolActivity: boolean,
): {
  title: string
  labelStyle: NonNullable<ToolPresentationProps['labelStyle']>
} {
  const summary = presentation?.status === 'ready' ? presentation.summary : undefined
  if (describeToolActivity && summary?.activityTitle) {
    return { title: summary.activityTitle, labelStyle: 'activity' }
  }
  return { title: summary?.title ?? getWorkActionTitle(message), labelStyle: 'literal' }
}

export function getWorkActionPreview(message: Message) {
  if (message.role === 'toolResult') {
    const diagnostic =
      message.diagnostics?.find((item) => item.severity === 'error') ??
      message.diagnostics?.find((item) => item.severity === 'warn')
    if (diagnostic) return diagnostic.message
    if (message.isError && message.content[0]) return message.content[0]
  }
  if (isToolCallMessage(message)) return getToolCallPreview(message)
  return message.content[0] ?? ''
}

export function getWorkStatus(messages: Message[]) {
  const errors = messages.filter((message) => getWorkAttention(message) === 'error')
  const warnings = messages.filter((message) => getWorkAttention(message) === 'warn')
  const runningCount = messages.filter(isWorkRunning).length
  const pendingCount = messages.filter(
    (message) => message.role === 'toolResult' && message.executionStatus === 'pending',
  ).length
  const toolCount = messages.filter(isToolCallMessage).length
  const entryCount = messages.length - toolCount
  const attentionStatus = [
    errors.length > 0 ? `${errors.length} with errors` : '',
    warnings.length > 0 ? `${warnings.length} with warnings` : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const status = [
    toolCount > 0 ? `${toolCount} ${toolCount === 1 ? 'action' : 'actions'}` : '',
    entryCount > 0 ? `${entryCount} ${entryCount === 1 ? 'entry' : 'entries'}` : '',
    attentionStatus,
    runningCount > 0 ? `${runningCount} running` : '',
    pendingCount > 0 ? `${pendingCount} pending` : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return { errors, runningCount, pendingCount, attentionStatus, status }
}
