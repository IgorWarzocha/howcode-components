import type { ChatRendererProps } from '@howaboua/howcode-sdk/chat-renderer'
import { createContext, useContext, useEffect, useEffectEvent } from 'react'

type RendererHost = Pick<ChatRendererProps, 'host' | 'conversationRenderer'>
export const RendererHostContext = createContext<RendererHost | null>(null)

export function useRendererHost() {
  const context = useContext(RendererHostContext)
  if (!context) throw new Error('Chat Renderer host is unavailable')
  return context
}

export function useRendererCommand(command: string, listener: (event: Event) => void) {
  const { host } = useRendererHost()
  const onCommand = useEffectEvent(listener)
  useEffect(() => host.subscribeCommand(command, onCommand), [command, host])
}

export function TurnAttachments(props: { conversationId: string; turnId: string }) {
  const {
    conversationRenderer: { TurnAttachments: Content },
  } = useRendererHost()
  return <Content {...props} />
}

export function ConversationContent(props: { conversationId: string }) {
  const {
    conversationRenderer: { ConversationContent: Content },
  } = useRendererHost()
  return <Content {...props} />
}
