import type { ComponentType } from 'react'
import type { ToolResultMessage } from './chat-renderer.js'
import type { PluginRendererHost } from './plugins.js'

export type ToolPresentationSummary = {
  title: string
  activityTitle?: string
  description?: string
}
export type ToolPresentationProps = {
  message: ToolResultMessage
  mode: 'preview' | 'detail'
  labelStyle?: 'literal' | 'activity'
  conversationId?: string | null
}

/** A component interprets its own receipts; the chat renderer owns disclosure and status chrome. */
export type ToolPresentationContribution = {
  /** Null leaves unrecognized or incomplete receipts on the generic transcript path. */
  summarize: (message: ToolResultMessage) => ToolPresentationSummary | null
  Content: ComponentType<ToolPresentationProps & { host: PluginRendererHost }>
}

export type ToolPresentationContributions = Readonly<Record<string, ToolPresentationContribution>>
export type ToolPresentationResolution =
  | { status: 'ready'; owner: string; summary: ToolPresentationSummary }
  | { status: 'error'; message: string }

export function isToolPresentationContributions(
  value: unknown,
): value is ToolPresentationContributions {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.entries(value).every(([name, entry]) => {
    if (!(name.trim() && entry) || typeof entry !== 'object') return false
    if (Object.keys(entry).some((key) => key !== 'summarize' && key !== 'Content')) return false
    if (!('summarize' in entry) || typeof entry.summarize !== 'function') return false
    if (!('Content' in entry)) return false
    return (
      typeof entry.Content === 'function' ||
      (entry.Content !== null && typeof entry.Content === 'object' && '$$typeof' in entry.Content)
    )
  })
}
