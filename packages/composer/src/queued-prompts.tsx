import type { QueuedPromptsProps } from '@howaboua/howcode-sdk/composer-renderer'
import { QueuedPromptsCard } from './queued-prompts-card.js'
import { useQueuedPromptCancellation } from './useQueuedPromptCancellation.js'

export function QueuedPrompts({
  prompts,
  directoryId,
  conversationId,
  onAction,
}: QueuedPromptsProps) {
  const queue = useQueuedPromptCancellation({
    composerDirectoryId: directoryId,
    terminalConversationId: conversationId,
    handleAction: onAction,
  })
  return (
    <QueuedPromptsCard
      prompts={prompts}
      pendingPromptIds={queue.pendingQueuedPromptIdsForSession}
      errorMessage={queue.queuedPromptError}
      onRemovePrompt={(prompt) => {
        void queue.handleRemoveQueuedPrompt(prompt)
      }}
    />
  )
}
