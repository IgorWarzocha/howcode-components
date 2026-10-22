import type { Message } from '@howaboua/howcode-sdk/chat-renderer'
import type {
  ToolPresentationProps,
  ToolPresentationResolution,
} from '@howaboua/howcode-sdk/tool-renderer'
import { ChatMessage } from '../common/chat-message.js'
import { useRendererHost } from '../renderer-host.js'
import type { ToolDensity } from './chat-presentation-settings.js'
import { isToolCallMessage } from './timeline-row.js'
import { ToolCallBody } from './tool-call-body.js'

export function WorkActionBody({
  message,
  presentation,
  labelStyle,
  density,
  conversationId,
  previewing,
  findActive,
  findQuery,
  onInteract,
}: {
  message: Message
  presentation: ToolPresentationResolution | null
  labelStyle: NonNullable<ToolPresentationProps['labelStyle']>
  density: ToolDensity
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
    return (
      <ToolCallBody
        message={message}
        previewing={previewing}
        findActive={findActive}
        onInteract={onInteract}
      />
    )
  }

  return (
    <>
      <ToolPresentation
        owner={presentation.owner}
        message={message}
        mode={previewing ? 'preview' : 'detail'}
        labelStyle={labelStyle}
        {...(conversationId === undefined ? {} : { conversationId })}
      />
      {previewing || density === 'compact' ? null : (
        <details
          open={findActive || undefined}
          onToggle={onInteract}
          className="thread-tool-raw-output"
        >
          <summary className="thread-meta-text cursor-pointer py-1 text-[color:var(--muted)]">
            Raw output
          </summary>
          <ToolCallBody message={message} rawArguments />
        </details>
      )}
    </>
  )
}
