import type { ComponentType, ReactNode, RefObject } from 'react'
import type {
  ComposerAttachment,
  ComposerContextUsage,
  ComposerFilePickerState,
  ComposerFileSearchEntry,
  ComposerModel,
  ComposerQueuedPrompt,
  ComposerSkillReference,
  ComposerSlashCommand,
  ComposerStateRequest,
  ComposerStreamingBehavior,
  ComposerThinkingLevel,
} from './desktop-composer-contracts.js'
import type { DraftInputApi } from './draft-input.js'
import type { ComposerSendMode, KeybindingOverrides } from './keybindings.js'
import type { PluginRendererHost } from './plugins.js'

export type ComposerCommand =
  | 'composer.set-extensions'
  | 'chat.new'
  | 'composer.model'
  | 'composer.thinking'
  | 'composer.send'
  | 'composer.stop'
  | 'composer.dequeue'
  | 'composer.reload-settings'
  | 'composer.conversation.fork'
  | 'settings.update'

export type ComposerCommandPayload = {
  extensions?: string[] | undefined
  directoryId?: string | undefined
  branchName?: string | null | undefined
  workspaceId?: string | null | undefined
  conversationId?: string | null | undefined

  provider?: string | undefined
  modelId?: string | undefined
  level?: ComposerThinkingLevel | undefined
  key?: string | undefined
  value?: unknown
  text?: string | undefined
  attachments?: ComposerAttachment[] | undefined
  streamingBehavior?: ComposerStreamingBehavior | undefined
  targetEntryId?: string | undefined
  queueId?: string | undefined
}

export type ComposerCommandResult = {
  ok: boolean
  result?:
    | {
        error?: string | undefined
        composerSendOutcome?: 'sent' | 'stopped' | undefined
        queueCancelOutcome?: 'aborted' | 'already_placed' | 'already_settled' | undefined
      }
    | null
    | undefined
}

export type ComposerCommandInvoker = (
  command: ComposerCommand,
  payload?: ComposerCommandPayload | undefined,
) => Promise<ComposerCommandResult | null>

export type ComposerSettingsTarget = import('./settings-navigation.js').SettingsOpenTarget

export type ComposerRuntimeModel = {
  availableModels: ComposerModel[]
  availableThinkingLevels: ComposerThinkingLevel[]
  contextUsage: ComposerContextUsage | null
  currentModel: ComposerModel | null
  currentThinkingLevel: ComposerThinkingLevel
  isCompacting: boolean
}

export type ComposerUsageMessage = {
  role: string
  usage?:
    | {
        input: number
        output: number
        cacheRead: number
        cacheWrite: number
        totalTokens: number
        costTotal: number
      }
    | undefined
}

/** A mounted Composer accepts draft text without submitting or replacing existing input. */
export type ComposerDraftReceiver = {
  directoryId: string
  conversationId: string | null
  append: (text: string) => boolean
}

export type RegisterComposerDraftReceiver = (receiver: ComposerDraftReceiver) => () => void

/** Draft-only actions. Mutation returns false when the editor or action surface is unavailable. */
export type ComposerActionContext = {
  directoryId: string
  workspaceId: string | null
  /** Persisted conversation identity; null for an unsent local draft. */
  conversationId: string | null
  inputLocked: boolean
  isStreaming: boolean
  draft: { text: string; attachments: readonly Readonly<ComposerAttachment>[] }
  appendText: (text: string) => boolean
  addAttachments: (attachments: readonly ComposerAttachment[]) => boolean
}

/** Transport and peer presentation are supplied by the shell; all editor state is owned here. */
export type ComposerServices = {
  getComposerSkills: (request?: ComposerStateRequest) => Promise<ComposerSkillReference[]>
  getComposerSlashCommands: (request?: ComposerStateRequest) => Promise<ComposerSlashCommand[]>
  searchAttachments: (request: {
    directoryId?: string | null
    query?: string | null
    limit?: number | null
  }) => Promise<ComposerFileSearchEntry[]>
  getConversationEntries: (conversationId: string) => Promise<{
    entries: { id: string; role: string; preview: string }[]
  } | null>
  canUploadFiles: () => boolean
  uploadFiles: (files: File[]) => Promise<ComposerAttachment[]>
  openExternal: (url: string) => Promise<boolean>
  draftInput: { api: DraftInputApi; host: PluginRendererHost } | null
}

export type ComposerProps = {
  availableExtensions: { name: string; tools: string[] }[]
  selectedExtensions: string[]
  services: ComposerServices
  registerDraftReceiver?: RegisterComposerDraftReceiver | undefined
  activeView: string

  runtime: ComposerRuntimeModel
  messages?: ComposerUsageMessage[] | undefined
  isStreaming: boolean
  replyActivityKey: string
  streamingBehaviorPreference: ComposerStreamingBehavior
  directoryId: string
  workspaceId?: string | null
  conversationId: string | null
  favoriteFolders: string[]
  hoverToFocus: boolean
  hoverToBlur: boolean
  composerSendMode: ComposerSendMode
  keybindings: KeybindingOverrides
  onOpenSettingsView: (target?: ComposerSettingsTarget) => void
  onOverlayHeightChange?: (height: number) => void
  preferPortalModelPopover?: boolean
  workspaceFooterRef: RefObject<HTMLElement | null>
  leadingFooter?: ReactNode
  trailingFooter?: (panelRef: RefObject<HTMLDivElement | null>) => ReactNode
  composerActions?: (context: ComposerActionContext) => ReactNode
  onListAttachmentEntries: (request: {
    directoryId?: string | null
    path?: string | null
    rootPath?: string | null
  }) => Promise<ComposerFilePickerState | null>
  onAction: ComposerCommandInvoker
}

export type ComposerRendererApi = {
  Composer: ComponentType<ComposerProps>
  InboxComposer: ComponentType<InboxComposerProps>
  QueuedPrompts: ComponentType<QueuedPromptsProps>
  ModelPicker: ComponentType<ComposerModelPickerProps>
}

export type InboxComposerChat = {
  chatId: string
  directoryId: string
  conversationId: string
  running: boolean
  branchName?: string | null | undefined
}

export type InboxComposerModelState = Omit<ComposerRuntimeModel, 'isCompacting'>

export type InboxComposerProps = {
  services: ComposerServices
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
  onOpenSettingsView: (target?: ComposerSettingsTarget) => void
  onStartNewSession: () => void
}

export type QueuedPromptsProps = {
  prompts: ComposerQueuedPrompt[]
  directoryId: string
  conversationId: string | null
  onAction: ComposerCommandInvoker
}

export type ComposerModelPickerProps = {
  availableModels: ComposerModel[]
  availableThinkingLevels: ComposerThinkingLevel[]
  className?: string | undefined
  contextUsage: ComposerContextUsage | null
  model: ComposerModel | null
  directoryId: string
  conversationId: string | null
  thinkingLevel: ComposerThinkingLevel
  onAction: ComposerCommandInvoker
}
