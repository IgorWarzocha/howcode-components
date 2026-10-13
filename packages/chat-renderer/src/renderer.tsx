import './styles.css'
import type { ChatRendererProps } from '@howaboua/howcode-sdk/chat-renderer'
import type { PluginRendererContribution } from '@howaboua/howcode-sdk/plugins'
import { ChatView } from './chat/chat-view.js'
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
} satisfies PluginRendererContribution
