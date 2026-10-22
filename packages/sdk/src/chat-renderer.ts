import type { ToolDiagnostic } from '@earendil-works/pi-durable'
import * as Schema from 'effect/Schema'
import type { ComponentType } from 'react'
import type { InputOrigin, InputSemantics } from './input-delivery.js'
import type { PluginRendererHost } from './plugins.js'
import type { ToolPresentationProps, ToolPresentationResolution } from './tool-renderer.js'
export type MessageAuthor = {
  id: string
  name: string
  description: string
}

export type ProseMessage = {
  id: string
  role: 'assistant' | 'user'
  /** Saved attribution, independent of subsequent changes to the person. */
  author?: MessageAuthor | undefined
  format?: 'prose' | 'list' | undefined
  content: string[]
  isError?: boolean | undefined
  stopReason?: 'length' | 'error' | 'aborted' | undefined
  usage?: AssistantUsageSummary | undefined
  thinkingContent?: string[] | undefined
  thinkingHeaders?: string[] | undefined
  thinkingRedacted?: boolean | undefined
}

export type AssistantUsageSummary = {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  totalTokens: number
  costTotal: number
}

export type ToolResultMessage = {
  id: string
  role: 'toolResult'
  toolCallId?: string | undefined
  toolName: string
  content: string[]
  images?: ToolResultImage[] | undefined
  isError: boolean
  args?: string | undefined
  rawArgs?: unknown | undefined
  details?: unknown | undefined
  /** A display-only component failure; never changes the native tool outcome. */
  presentationError?: string | undefined
  diagnostics?: readonly ToolDiagnostic[] | undefined
  running?: boolean | undefined
  executionStatus?:
    | 'pending'
    | 'running'
    | 'completed'
    | 'failed'
    | 'aborted'
    | 'interrupted'
    | undefined
}

export type ToolResultImage = {
  src: string
  mimeType: string
  alt: string
}

export type BashExecutionMessage = {
  id: string
  role: 'bashExecution'
  command: string
  output: string[]
  exitCode: number | null
  cancelled: boolean
  truncated: boolean
}

export type CustomChatMessage = {
  id: string
  role: 'custom'
  customType: string
  content: string[]
  isError?: boolean | undefined
  details?: unknown | undefined
}

export type SystemChatMessage = {
  id: string
  role: 'system'
  label: string
  content: string[]
  collapsible?: boolean
}

export type SummaryChatMessage = {
  id: string
  role: 'branchSummary' | 'compactionSummary'
  content: string[]
}

export type ChatMessageContext = {
  /** Native request-to-result span for work presentation, not a tool-duration sum or turn clock. */
  workTiming?: { startedAtMs: number; finishedAtMs?: number }
  /** Present only on an input with host-validated, persisted provenance. */
  input?: { origin: InputOrigin; semantics?: InputSemantics }
  /** Exact native receipt relations only; absence does not imply unrelated work. */
  inputEntryIds?: readonly string[]
}

export type Message = (
  | ProseMessage
  | ToolResultMessage
  | BashExecutionMessage
  | CustomChatMessage
  | SystemChatMessage
  | SummaryChatMessage
) &
  ChatMessageContext

export const ChatSearchMatchSchema = Schema.Struct({
  messageId: Schema.String,
  messageIndex: Schema.Number,
  revealHistoryCompactions: Schema.optionalKey(Schema.Number),
  role: Schema.Literals([
    'user',
    'assistant',
    'toolResult',
    'bashExecution',
    'custom',
    'system',
    'branchSummary',
    'compactionSummary',
  ]),
  snippet: Schema.String,
  matchStart: Schema.Number,
  matchEnd: Schema.Number,
})

export const ChatSearchResultSchema = Schema.Struct({
  matches: Schema.mutable(Schema.Array(ChatSearchMatchSchema)),
  searchedMessageCount: Schema.Number,
})

export type ChatSearchMatch = typeof ChatSearchMatchSchema.Type
export type ChatSearchResult = typeof ChatSearchResultSchema.Type
export type ConversationRendererPort = {
  searchChat: (conversationId: string, query: string) => Promise<ChatSearchResult>
  openExternal: (url: string) => Promise<unknown>
  TurnAttachments: ComponentType<{ conversationId: string; turnId: string }>
  ConversationContent: ComponentType<{ conversationId: string }>
  describeTool?: (message: ToolResultMessage) => ToolPresentationResolution | null
  ToolPresentation?: ComponentType<ToolPresentationProps & { owner: string }>
}
export type ChatRendererProps = {
  host: PluginRendererHost
  conversationRenderer: ConversationRendererPort
  messages: Message[]
  previousMessageCount: number
  isStreaming: boolean
  /** Host wall clock at projection, for locally advancing unfinished work without client clock skew. */
  hostObservedAtMs?: number
  isCompacting: boolean
  composerLayoutVersion: number
  composerOverlayHeight?: number
  conversationId?: string | null | undefined
  loading?: boolean
  onLoadEarlierMessages: () => void
  onLoadAroundMessage?: ((targetHistoryCompactions: number) => void) | undefined
}
