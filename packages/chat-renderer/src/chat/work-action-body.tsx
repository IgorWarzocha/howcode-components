import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import type { ToolPresentationResolution } from '@howaboua/howcode-sdk/tool-renderer'
import { ChatMessage } from '../common/chat-message.js'
import { useRendererHost } from '../renderer-host.js'
import { isToolCallMessage } from './timeline-row.js'
import { ToolCallBody } from './tool-call-body.js'

export function WorkActionBody({
  message,
  presentation,
  conversationId,
  previewing,
  findActive,
  findQuery,
  onInteract,
}: {
  message: Message
  presentation: ToolPresentationResolution | null
  conversationId: string | null | undefined
  previewing: boolean
  findActive: boolean
  findQuery: string
  onInteract: () => void
}) {
  const {
    conversationRenderer: { ToolPresentation },
  } = useRendererHost()
  if (!isToolCallMessage(message)) {
    return (
      <ChatMessage
        message={message}
        findActive={findActive}
        findQuery={findQuery}
        onToggleExpanded={onInteract}
      />
    )
  }
  if (message.role !== 'toolResult' || presentation?.status !== 'ready' || !ToolPresentation) {
    return <ToolCallBody message={message} />
  }

  return (
    <>
      <ToolPresentation
        owner={presentation.owner}
        message={message}
        mode={previewing ? 'preview' : 'detail'}
        {...(conversationId === undefined ? {} : { conversationId })}
      />
      <details
        open={findActive || undefined}
        onToggle={onInteract}
        className="thread-tool-raw-output"
      >
        <summary className="cursor-pointer py-2 text-[color:var(--muted)]">
          Raw output and arguments
        </summary>
        <ToolCallBody message={message} />
      </details>
    </>
  )
}
