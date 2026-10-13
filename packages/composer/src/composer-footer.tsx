import { ToolbarButton } from '@howaboua/howcode-sdk/common/toolbar-button'
import {
  notifyComposerPopoverOpened,
  useComposerPopoverDismissSignal,
} from '@howaboua/howcode-sdk/composer/composer-popover-coordination'
import {
  workspaceFooterRowClass,
  workspaceFooterTextClass,
  workspaceFooterTrailingGroupClass,
} from '@howaboua/howcode-sdk/ui/footer-primitives'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { Bot } from 'lucide-react'
import type { Dispatch, ReactNode, RefObject, SetStateAction } from 'react'
import { ComposerContextMeter } from './composer-context-meter.js'
import { ComposerModelPopover } from './composer-model-popover.js'
import type {
  ComposerContextUsage,
  ComposerModel,
  ComposerThinkingLevel,
  Message,
} from './host-contracts.js'

type ComposerFooterProps = {
  leadingFooter?: ReactNode
  trailingFooter?: ReactNode
  conversationActions?: ReactNode
  availableModels: ComposerModel[]
  availableThinkingLevels: ComposerThinkingLevel[]
  model: ComposerModel | null
  contextUsage: ComposerContextUsage | null
  messages?: Message[] | undefined
  compactDisabled: boolean
  isCompacting: boolean
  modelButtonRef: RefObject<HTMLButtonElement | null>
  modelMenuOpen: boolean
  modelMenuRef: RefObject<HTMLDivElement | null>
  preferPortalModelPopover?: boolean | undefined
  onCompact: () => void
  onSelectModel: (model: ComposerModel) => void
  onSelectThinkingLevel: (level: ComposerThinkingLevel) => void
  onSetOpenMenu: Dispatch<SetStateAction<'model' | 'picker' | null>>
  thinkingLevel: ComposerThinkingLevel
  thinkingLevelLabels: Record<ComposerThinkingLevel, string>
}

export function ComposerFooter({
  leadingFooter,
  trailingFooter,
  conversationActions,
  availableModels,
  availableThinkingLevels,
  model,
  contextUsage,
  messages,
  compactDisabled,
  isCompacting,
  modelButtonRef,
  modelMenuOpen,
  modelMenuRef,
  preferPortalModelPopover = false,
  onCompact,
  onSelectModel,
  onSelectThinkingLevel,
  onSetOpenMenu,
  thinkingLevel,
  thinkingLevelLabels,
}: ComposerFooterProps) {
  const contextDismissSignal = useComposerPopoverDismissSignal({
    ignoreSource: 'model',
    onDismiss: () => onSetOpenMenu((current) => (current === 'model' ? null : current)),
  })

  return (
    <div className={workspaceFooterRowClass}>
      {leadingFooter}
      <div className="relative inline-flex h-7 items-center">
        <ToolbarButton
          ref={modelButtonRef}
          label="Agent"
          tooltip="Model settings"
          icon={<Bot size={14} />}
          className={cn(workspaceFooterTextClass, 'pr-8')}
          onClick={() => {
            onSetOpenMenu((current) => {
              if (current === 'model') return null
              notifyComposerPopoverOpened('model')
              return 'model'
            })
          }}
          aria-haspopup="menu"
          aria-expanded={modelMenuOpen}
          aria-controls="composer-model-menu"
        />
        <div className="absolute top-0 right-0">
          <ComposerContextMeter
            contextUsage={contextUsage}
            dismissSignal={contextDismissSignal}
            messages={messages}
            compactDisabled={compactDisabled}
            isCompacting={isCompacting}
            onCompact={onCompact}
            onPreviewOpen={() => onSetOpenMenu((current) => (current === 'model' ? null : current))}
          />
        </div>
        {modelMenuOpen ? (
          <ComposerModelPopover
            anchorRef={modelButtonRef}
            availableModels={availableModels}
            availableThinkingLevels={availableThinkingLevels}
            currentModel={model}
            currentThinkingLevel={thinkingLevel}
            panelRef={modelMenuRef}
            preferPortalPlacement={preferPortalModelPopover}
            thinkingLevelLabels={thinkingLevelLabels}
            onSelectModel={onSelectModel}
            onSelectThinkingLevel={onSelectThinkingLevel}
          />
        ) : null}
      </div>
      <div className={workspaceFooterTrailingGroupClass}>
        {conversationActions}
        {trailingFooter}
      </div>
    </div>
  )
}
