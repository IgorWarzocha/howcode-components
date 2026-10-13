import type { ComposerSendMode, KeybindingOverrides } from '@howaboua/howcode-sdk/keybindings'
import type {
  ComposerCommandInvoker,
  ComposerContextUsage,
  ComposerFilePickerState,
  ComposerModel,
  ComposerStreamingBehavior,
  ComposerThinkingLevel,
  SettingsOpenTarget,
} from '../host-contracts.js'
import type { InboxComposerChat } from './inbox-contract.js'
import type { InboxReplyController } from './useInboxReplyController.js'

export type InboxComposerOpenMenu = 'model' | 'picker' | null

export type InboxComposerModelState = {
  availableModels: ComposerModel[]
  availableThinkingLevels: ComposerThinkingLevel[]
  contextUsage: ComposerContextUsage | null
  currentModel: ComposerModel | null
  currentThinkingLevel: ComposerThinkingLevel
}

export type InboxComposerHostProps = {
  appSettings: {
    favoriteFolders: string[]
    hoverToFocus: boolean
    hoverToBlur: boolean
    composerSendMode: ComposerSendMode
    composerStreamingBehavior: ComposerStreamingBehavior
    keybindings: KeybindingOverrides
  }
  isCompacting: boolean
  modelState: InboxComposerModelState
  chat: InboxComposerChat
  onAction: ComposerCommandInvoker
  onDismiss: () => void
  onListAttachmentEntries: (request: {
    directoryId?: string | null
    path?: string | null
    rootPath?: string | null
  }) => Promise<ComposerFilePickerState | null>
  onOpenChat: () => void
  onOpenSettingsView: (target?: SettingsOpenTarget) => void
  onStartNewSession: () => void
}

export type InboxComposerProps = InboxComposerHostProps & { reply: InboxReplyController }
