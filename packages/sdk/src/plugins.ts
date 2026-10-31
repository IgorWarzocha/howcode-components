import type { Models } from '@earendil-works/pi-ai'
import type {
  AgentChange,
  Extension,
  Harness,
  SettledSubmissionRecord,
  Storage,
} from '@earendil-works/pi-durable'
import type { ComponentType, ReactNode } from 'react'
import type { ArtifactRendererContribution } from './artifacts-renderer.js'
import type { PluginBoardFamily } from './board-family.js'
import type { ChatRendererProps } from './chat-renderer.js'
import type { ComposerActionContext, ComposerRendererApi } from './composer-renderer.js'
import type { DictationHost } from './dictation-host.js'
import type { DraftInputApi } from './draft-input.js'
import type { FeatureOperation } from './feature-operations.js'
import type { FixedInitiative } from './fixed-initiative.js'
import type { GitHost } from './git-host.js'
import type { PluginGitProgress } from './git-progress.js'
import type { PluginInitiativeConfiguration } from './initiative-configuration.js'
import type {
  InputAdmissionPolicy,
  InputDelivery,
  InputDeliverySource,
  InputTaskAuthorization,
} from './input-delivery.js'
import type { MarketplaceHost } from './marketplace-host.js'
import type { NavigationProps } from './navigation.js'
import type { NotebookStorageHost, NotebookStoragePolicy } from './notebook-storage.js'
import type { OutputPreviewProps, OutputProducer, OutputProducers } from './outputs.js'
import type { PeopleInput, PeopleRenderer, PeopleStorage } from './people.js'
import type { PluginSetupHost } from './setup-host.js'
import type { SidebarServiceHost } from './sidebar-host.js'
import type { SidebarBranchSwitcherProps, SidebarHistoryProps } from './sidebar-worktrees.js'
import type { SkillsPathsHost } from './skills-host.js'
import type { SkillsRendererPort } from './skills-renderer.js'
import type {
  TerminalComposerControlProps,
  TerminalDrawerProps,
  TerminalPanelProps,
  TerminalRendererPort,
} from './terminal-renderer.js'
import type { ToolPresentationContributions, ToolPresentationHistory } from './tool-renderer.js'
import type { PluginWorkspaceHost } from './workspace-host.js'
import type { PluginWorkspaceLayout } from './workspace-layout-host.js'

export type PluginRequest = <Result>(method: string, payload: unknown) => Promise<Result>
export type PluginRendererHost = {
  revision?: string
  terminal?: TerminalRendererPort
  skills?: SkillsRendererPort
  enabled: boolean
  retain: boolean
  request: PluginRequest
  subscribe: (listener: (event: unknown) => void) => () => void
  subscribeCommand: (command: string, listener: (event: Event) => void) => () => void
}
export type PluginRendererContribution = {
  people?: PeopleRenderer
  composer?: ComposerRendererApi
  draftInput?: DraftInputApi
  ChatRenderer?: ComponentType<ChatRendererProps>
  toolPresentations?: ToolPresentationContributions
  artifacts?: ArtifactRendererContribution
  /** Git owns this concrete public renderer contract; the shell validates it before admission. */
  git?: unknown
  TerminalPanel?: ComponentType<TerminalPanelProps & { host: PluginRendererHost }>
  TerminalDrawer?: ComponentType<TerminalDrawerProps & { host: PluginRendererHost }>
  TerminalComposerControl?: ComponentType<
    TerminalComposerControlProps & { host: PluginRendererHost }
  >
  /** Component-owned controls and persistence, reached through the existing request boundary. */
  settings?: {
    label: string
    description: string
    /** Omit for the package catalogue; `tab` creates a package-owned settings tab. */
    placement?: 'general' | 'chat' | 'shortcuts' | 'tab'
    keywords?: string
    Content: ComponentType<{ host: PluginRendererHost }>
  }
  navigation?: {
    label: string
    Content: ComponentType<NavigationProps>
    History?: ComponentType<SidebarHistoryProps>
    BranchSwitcher?: ComponentType<SidebarBranchSwitcherProps>
  }
  ConversationContent?: ComponentType<{
    host: PluginRendererHost
    conversationId: string
  }>
  WorkspaceSidebar?: ComponentType<{
    host: PluginRendererHost
    workspaceId: string
    onOpenConversation: (conversation: PluginConversation) => void
  }>
  SidebarActions?: ComponentType<{
    host: PluginRendererHost
    conversationId: string | null
    onOpenConversation: (conversation: PluginConversation) => void
  }>
  WorkspaceActions?: ComponentType<{
    host: PluginRendererHost
    workspaceId: string
    onClose: () => void
    onOpenConversation: (conversation: PluginConversation) => void
  }>
  ComposerActions?: ComponentType<{
    host: PluginRendererHost
    composer: ComposerActionContext
  }>
  OutputThumbnail?: ComponentType<{ host: PluginRendererHost; id: string }>
  sidebarView?: {
    label: string
    Content: ComponentType<{
      host: PluginRendererHost
      onOpenWorkspace: () => void
      onOpenConversation: (conversation: PluginConversation) => void
    }>
  }
  OutputPreview?: ComponentType<OutputPreviewProps>
  TurnAttachments?: ComponentType<{ conversationId: string; turnId: string }>
  component?: {
    id: string
    views: readonly string[]
    selectedConversationViews: readonly string[]
    utilityViews: readonly string[]
    keybindings: readonly {
      id: string
      renderer?: boolean
      layer?: 'modal' | 'settings'
      allowFromTextInput?: (context: {
        composerTarget: boolean
        activeView: string
        terminalVisible: boolean
      }) => boolean
    }[]
  }
  Provider?: ComponentType<{ host: PluginRendererHost; children: ReactNode }>
}
export type PluginTheme = {
  name: string
  colors: Record<string, string>
  cssVars: Record<string, string>
  colorScheme: 'dark' | 'light'
}
export type PluginToolContext = {
  conversationId: string
  taskId: string
  turnId: string
  signal?: AbortSignal
}
/** Supplied only by the renderer-action ingress, never decoded from a request payload. */
export type PluginRequestContext = { readonly inputAuthorization?: InputTaskAuthorization }
export type PluginAgentTool = {
  name: string
  description: string
  execute: (
    input: string,
    context: PluginToolContext,
  ) => Promise<{ text: string; details?: { [key: string]: string }; isError?: boolean }>
}
export type PluginWorkspace = { id: string; name: string; directoryId: string | null }
export type PluginWorkspaceAgent = {
  mainConversationId: string
  acceptsNewWork: boolean
  name: string
  role: 'installation' | 'workspace'
  familyAnchorConversationId: string
}
export type PluginSkillResource = {
  name: string
  description: string
  filePath: string
  extensionName: string
}
export type PluginConversation = {
  id: string
  workspaceId: string | null
  directoryId: string
}
/** Host-owned conversation persistence; feature policy remains in the component. */
export type PluginConversations = {
  extensions: (conversationId?: string) => Promise<{
    available: readonly { name: string; tools: readonly string[] }[]
    selected: readonly string[]
  }>
  /** Admit new external input; in-turn tool work and settlement reports retain their admission. */
  admitInput: (conversationId: string) => Promise<void>
  /** Read-only native transcript, including task-owned conversations outside app navigation. */
  transcript: (conversationId: string) => Promise<readonly PluginTranscriptMessage[]>
  workspaces: () => Promise<readonly PluginWorkspace[]>
  workspaceAgent: (workspaceId?: string) => Promise<PluginWorkspaceAgent | undefined>
  /** Native defaults only; never creates an ordinary chat or navigation entry. */
  defaultAgent: (workspaceId: string) => Promise<AgentChange>
  list: (workspaceId: string) => Promise<readonly PluginConversation[]>
  get: (conversationId: string) => Promise<PluginConversation>
  create: (workspaceId: string, options?: { purpose: 'resident' }) => Promise<PluginConversation>
  selectExtension: (
    conversationId: string,
    extensionName: string,
    enabled: boolean,
  ) => Promise<void>
  compactContext: (conversationId: string) => Promise<string>
  writeContext: (input: {
    conversationId: string
    sourceConversationId: string
    label: string
    text: string
    requestId?: string
    signal?: AbortSignal
  }) => Promise<SettledSubmissionRecord>
}
export type PluginServiceHost = {
  peopleStorage?: PeopleStorage
  setup?: PluginSetupHost
  fixedInitiative?: FixedInitiative
  initiativeConfiguration?: PluginInitiativeConfiguration
  inputDelivery?: InputDelivery
  board?: PluginBoardFamily
  workspaces?: PluginWorkspaceHost
  workspaceLayout?: PluginWorkspaceLayout
  /** Server-only authenticated model access. Never expose credentials to renderers. */
  models?: () => Promise<Models>
  sidebar?: SidebarServiceHost
  dictation?: DictationHost
  git?: GitHost
  terminal?: {
    dataDirectory: string
    withDirectoryActivity: <T>(directoryId: string, operation: () => Promise<T>) => Promise<T>
    send: (message: unknown) => void
  }
  skillsPaths?: SkillsPathsHost
  notebookStorage?: NotebookStorageHost
  marketplace?: MarketplaceHost
  conversations?: PluginConversations
  outputs?: OutputProducers
  publishEvent: (event: unknown) => void
  agent?: { dataDirectory: string; theme: (conversationId: string) => Promise<PluginTheme> }
}
export type PluginServiceInstance = {
  /** Live feature-owned preferences; the host supplies these to installed Notebook factories. */
  notebookStoragePolicy?: () => NotebookStoragePolicy
  people?: PeopleInput
  toolPresentationHistory?: ToolPresentationHistory
  /** Enrol a new ordinary conversation before input/presentation; never reparent native ownership. */
  conversationCreated?: (conversation: PluginConversation) => Promise<void>
  fixedInitiative?: FixedInitiative
  initiativeConfiguration?: PluginInitiativeConfiguration
  gitProgress?: PluginGitProgress
  /** Exactly one policy owner; missing policy visibly blocks proactive work. */
  inputPolicy?: InputAdmissionPolicy
  inputSource?: InputDeliverySource
  board?: PluginBoardFamily
  /** Deliberate semantic operations only; raw renderer requests remain private. */
  operations?: readonly FeatureOperation[]
  /** Remove feature-owned records before host conversation deletion commits. */
  deleteConversations?: (ids: readonly string[]) => Promise<void>
  terminal?: {
    write: (message: unknown) => Promise<void>
    listTerminals: () => Promise<
      readonly { sessionId: string; directoryId: string; status: string }[]
    >
    hasActiveWorkspaceTerminal: (directoryId: string) => Promise<boolean>
    closeWorkspaceTerminals: (directoryId: string) => Promise<void>
  }
  /** Synchronous activity read. Passive watches/timers are not busy; release when work settles. */
  isBusy?: () => boolean
  /** Read existing association only; absence means no registered workspace agent. */
  workspaceAgent?: (workspaceId?: string) => Promise<PluginWorkspaceAgent | undefined>
  /** Feature-owned native association; must not recurse through conversations.get. */
  conversationAssociation?: (conversationId: string) => Promise<PluginConversation | undefined>
  skills?: readonly PluginSkillResource[]
  /** Bind before recovery resumes; cleanup completes before retirement. Clean partial acquisition on rejection. */
  bindRuntime?: (runtime: {
    harness: Harness
    storage: Storage
  }) => Promise<() => Promise<void> | void>
  extensions?: readonly Extension[]
  /** Installed capabilities omitted from new chats unless explicitly selected. */
  defaultExtensionExclusions?: readonly Extension[]
  beforeInput?: (conversationId: string) => Promise<void>
  outputs?: OutputProducer
  tools?: readonly PluginAgentTool[]
  freezeTurn?: (conversationId: string) => Promise<void>
  requests: object
  dispose: (reason?: 'retire' | 'shutdown') => Promise<void> | void
}
export type PluginTranscriptMessage = {
  id: string
  role: 'user' | 'assistant' | 'tool' | 'system'
  text: string
}
export type PluginServiceContribution = {
  create: (host: PluginServiceHost) => PluginServiceInstance | Promise<PluginServiceInstance>
}
export type PluginHostContribution = {
  create: (host: { request: PluginRequest }) => object
}

/** Trusted plugin dispatch. The plugin owns payload validation and its public protocol. */
export async function invokePluginRequest(
  handlers: object,
  method: string,
  payload: unknown,
  context?: PluginRequestContext,
) {
  if (!Object.hasOwn(handlers, method)) throw new Error(`Unknown plugin request: ${method}`)
  const target: unknown = Reflect.get(handlers, method)
  if (typeof target !== 'function') throw new Error(`Invalid plugin request: ${method}`)
  return target(payload, context)
}
