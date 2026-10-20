import type { ToolResultMessage } from '@howaboua/howcode-sdk/chat-renderer'
import type {
  ToolPresentationContribution,
  ToolPresentationProps,
} from '@howaboua/howcode-sdk/tool-renderer'
import { decodeArtifact } from './contracts.js'
import { HistoricalMarkdownPreview } from './markdown/artifact-markdown-preview.js'

function receipt(message: ToolResultMessage) {
  if (message.running || message.isError) return null
  try {
    return decodeArtifact(JSON.parse(message.content.join('\n\n')))
  } catch {
    // Usage, list results and incomplete/older receipts retain the generic tool display.
    return null
  }
}

function MarkdownToolResult({ message }: ToolPresentationProps) {
  const artifact = receipt(message)
  return artifact ? <HistoricalMarkdownPreview content={artifact.content} /> : null
}

export const markdownToolPresentation = {
  summarize(message) {
    const artifact = receipt(message)
    return artifact
      ? {
          title: 'Markdown artifact',
          description: `${artifact.slug} · Version ${artifact.version}`,
        }
      : null
  },
  Content: MarkdownToolResult,
} satisfies ToolPresentationContribution
