import type { ComponentType } from 'react'
import type { ToolResultMessage } from './chat-renderer.js'
import type { PluginRendererHost } from './plugins.js'

/** A provider-owned unit count for grouping adjacent activities, never a guessed file count. */
export type ToolActivityGroup = {
  key: string
  verb: string
  pluralNoun: string
  count: number
}

export type ToolPresentationSummary = {
  title: string
  activityTitle?: string
  activityGroup?: ToolActivityGroup
  description?: string
}
export type ToolPresentationProps = {
  message: ToolResultMessage
  mode: 'preview' | 'detail'
  labelStyle?: 'literal' | 'activity'
  conversationId?: string | null
}

export type ForwardedToolMessage = ToolResultMessage & {
  toolCallId: string
  executionStatus: NonNullable<ToolResultMessage['executionStatus']>
}

/** A wrapper's actual calls, not inferred operations or additional transcript entries. */
export type ToolCallForwarding = {
  calls: readonly ForwardedToolMessage[]
  omittedCalls: number
}

/** Read-only display enrichment from a component's retained execution records. */
export type ToolPresentationHistory = {
  toolNames: readonly string[]
  readDetails: (
    conversationId: string,
    messages: readonly ToolResultMessage[],
  ) => Promise<ReadonlyMap<string, unknown>>
}

/** A component interprets its own receipts; the chat renderer owns disclosure and status chrome. */
export type ToolPresentationContribution = {
  /** Null leaves unrecognized or incomplete receipts on the generic transcript path. */
  summarize: (message: ToolResultMessage) => ToolPresentationSummary | null
  forwardCalls?: (message: ToolResultMessage) => ToolCallForwarding | null
  Content: ComponentType<ToolPresentationProps & { host: PluginRendererHost }>
}

export type ToolPresentationContributions = Readonly<Record<string, ToolPresentationContribution>>
export type ToolPresentationResolution =
  | {
      status: 'ready'
      owner: string
      summary: ToolPresentationSummary
      forwarded?: ToolCallForwarding
    }
  | { status: 'error'; message: string }

const presentationKeys = new Set(['summarize', 'Content', 'forwardCalls'])
const executionStatuses: readonly NonNullable<ToolResultMessage['executionStatus']>[] = [
  'pending',
  'running',
  'completed',
  'failed',
  'aborted',
  'interrupted',
]

export function isToolActivityGroup(value: unknown): value is ToolActivityGroup {
  if (!value || typeof value !== 'object') return false
  return (
    'key' in value &&
    typeof value.key === 'string' &&
    Boolean(value.key.trim()) &&
    'verb' in value &&
    typeof value.verb === 'string' &&
    Boolean(value.verb.trim()) &&
    'pluralNoun' in value &&
    typeof value.pluralNoun === 'string' &&
    Boolean(value.pluralNoun.trim()) &&
    'count' in value &&
    typeof value.count === 'number' &&
    Number.isSafeInteger(value.count) &&
    value.count > 0
  )
}

function isForwardedMessage(value: unknown): value is ForwardedToolMessage {
  if (!value || typeof value !== 'object') return false
  if (!('role' in value) || value.role !== 'toolResult') return false
  if (!('id' in value) || typeof value.id !== 'string' || !value.id) return false
  if (!('toolCallId' in value) || typeof value.toolCallId !== 'string' || !value.toolCallId)
    return false
  if (!('toolName' in value) || typeof value.toolName !== 'string' || !value.toolName) return false
  if (!('isError' in value) || typeof value.isError !== 'boolean') return false
  if (
    !(
      'content' in value &&
      Array.isArray(value.content) &&
      value.content.every((part: unknown) => typeof part === 'string')
    )
  )
    return false
  return (
    'executionStatus' in value &&
    executionStatuses.some((status) => status === value.executionStatus)
  )
}

export function isToolCallForwarding(value: unknown): value is ToolCallForwarding {
  if (!value || typeof value !== 'object' || !('calls' in value) || !Array.isArray(value.calls))
    return false
  if (
    !('omittedCalls' in value && Number.isSafeInteger(value.omittedCalls)) ||
    typeof value.omittedCalls !== 'number' ||
    value.omittedCalls < 0
  )
    return false
  if (!value.calls.every(isForwardedMessage)) return false
  return (
    new Set(value.calls.map((call: ForwardedToolMessage) => call.toolCallId)).size ===
    value.calls.length
  )
}

function isPresentationBody(value: unknown) {
  return (
    typeof value === 'function' ||
    (value !== null && typeof value === 'object' && '$$typeof' in value)
  )
}

export function isToolPresentationContributions(
  value: unknown,
): value is ToolPresentationContributions {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.entries(value).every(([name, entry]) => {
    if (!(name.trim() && entry) || typeof entry !== 'object') return false
    if (Object.keys(entry).some((key) => !presentationKeys.has(key))) return false
    if (!('summarize' in entry) || typeof entry.summarize !== 'function') return false
    if ('forwardCalls' in entry && typeof entry.forwardCalls !== 'function') return false
    if (!('Content' in entry)) return false
    return isPresentationBody(entry.Content)
  })
}
