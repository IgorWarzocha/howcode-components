import './styles.css'
import type { ChatRendererProps } from '@howaboua/howcode-sdk/chat-renderer'
import type { PluginRendererContribution } from '@howaboua/howcode-sdk/plugins'
import { ChatView } from './chat/chat-view.js'
import { ChatRendererSettings } from './chat/tool-density.js'
import { RendererHostContext } from './renderer-host.js'

function ChatRenderer({ host, conversationRenderer, ...props }: ChatRendererProps) {
  return (
    <RendererHostContext value={{ host, conversationRenderer }}>
      <ChatView {...props} />
    </RendererHostContext>
  )
}

export default {
  ChatRenderer,
  settings: {
    label: 'Chat',
    description: 'Tool activity and output detail.',
    placement: 'chat',
    keywords: 'tool detail compact balanced detailed activity output',
    Content: ChatRendererSettings,
  },
} satisfies PluginRendererContribution
