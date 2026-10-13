import { MarkdownContent as SharedMarkdownContent } from '@howaboua/howcode-sdk/markdown/markdown-content'
import type { ComponentProps } from 'react'
import { useRendererHost } from '../renderer-host.js'

export function MarkdownContent(props: ComponentProps<typeof SharedMarkdownContent>) {
  const { conversationRenderer } = useRendererHost()
  return <SharedMarkdownContent {...props} openExternal={conversationRenderer.openExternal} />
}
