import type { ComposerRuntimeModel } from '@howaboua/howcode-sdk/composer-renderer'
import { getPersistedConversationId } from '@howaboua/howcode-sdk/conversation-ids'
import type { Dispatch, ReactNode, RefObject, SetStateAction } from 'react'
import { ComposerFooter } from './composer-footer.js'
import { isConversationComposerView } from './composer-prompt-surface-helpers.js'
import type { ComposerCommand, ComposerCommandInvoker, Message, View } from './host-contracts.js'

const thinkingLevelLabels = {
  off: 'Off',
  minimal: 'Minimal',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'X-High',
  max: 'Max',
} as const

type RunComposerAction = (
  action: ComposerCommand,
  payload: NonNullable<Parameters<ComposerCommandInvoker>[1]>,
  options?: { closeMenu?: boolean } | undefined,
) => Promise<boolean>

export function ComposerPromptFooter({
  leadingFooter,
  trailingFooter,
  conversationActions,
  activeView,
  composerProfile = 'coding',
  compact,
  isStreaming,
  messages,
  modelButtonRef,
  modelMenuOpen,
  modelMenuRef,
  preferPortalModelPopover,
  directoryId,
  runComposerAction,
  runtime,
  conversationId,
  setOpenMenu,
}: {
  leadingFooter?: ReactNode
  trailingFooter?: ReactNode
  conversationActions?: ReactNode
  activeView: View
  composerProfile?: 'general' | 'coding'
  compact: () => Promise<void>
  isStreaming: boolean
  messages?: Message[] | undefined
  modelButtonRef: RefObject<HTMLButtonElement | null>
  modelMenuOpen: boolean
  modelMenuRef: RefObject<HTMLDivElement | null>
  preferPortalModelPopover: boolean
  directoryId: string
  runComposerAction: RunComposerAction
  runtime: ComposerRuntimeModel
  conversationId: string | null
  setOpenMenu: Dispatch<SetStateAction<'model' | 'picker' | null>>
}) {
  const persistedConversationId = getPersistedConversationId(conversationId)

  return (
    <ComposerFooter
      leadingFooter={leadingFooter}
      trailingFooter={trailingFooter}
      conversationActions={conversationActions}
      availableModels={runtime.availableModels}
      availableThinkingLevels={runtime.availableThinkingLevels}
      model={runtime.currentModel}
      contextUsage={runtime.contextUsage}
      messages={messages}
      compactDisabled={isStreaming || runtime.isCompacting || !conversationId}
      isCompacting={runtime.isCompacting}
      modelButtonRef={modelButtonRef}
      modelMenuOpen={modelMenuOpen}
      modelMenuRef={modelMenuRef}
      preferPortalModelPopover={preferPortalModelPopover}
      onSelectModel={(availableModel) => {
        if (isConversationComposerView(activeView) && !persistedConversationId) {
          return runComposerAction(
            'settings.update',
            {
              key: composerProfile === 'general' ? 'chatModel' : 'codeModel',
              provider: availableModel.provider,
              modelId: availableModel.id,
            },
            { closeMenu: false },
          )
        }

        return runComposerAction(
          'composer.model',
          {
            provider: availableModel.provider,
            modelId: availableModel.id,
            directoryId,
            conversationId,
          },
          { closeMenu: false },
        )
      }}
      onSelectThinkingLevel={(level) => {
        if (isConversationComposerView(activeView) && !persistedConversationId) {
          return runComposerAction('settings.update', {
            key: composerProfile === 'general' ? 'chatThinkingLevel' : 'codeThinkingLevel',
            value: level,
          })
        }

        return runComposerAction('composer.thinking', {
          level,
          directoryId,
          conversationId,
        })
      }}
      onCompact={() => void compact()}
      onSetOpenMenu={setOpenMenu}
      thinkingLevel={runtime.currentThinkingLevel}
      thinkingLevelLabels={thinkingLevelLabels}
    />
  )
}
