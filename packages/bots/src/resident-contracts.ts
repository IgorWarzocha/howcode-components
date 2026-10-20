import { isComposerThinkingLevel } from '@howaboua/howcode-sdk/composer-thinking-level'
import type { ComposerThinkingLevel } from '@howaboua/howcode-sdk/desktop-composer-contracts'
import type { PluginConversation } from '@howaboua/howcode-sdk/plugins'
import type { SetupModel as AvailableSetupModel } from '@howaboua/howcode-sdk/setup-host'
import { decodeConversation, identityPatch, object, revision, string } from './contracts.js'

export type LaunchChoice = {
  mode: 'manual' | 'login' | 'boot'
  autoRestart: boolean
  surviveLogout: boolean
}
export type InitiativeChoice =
  | { mode: 'sidequests' }
  | { mode: 'fixed'; everyMinutes: number }
  | { mode: 'adaptive'; level: 'low' | 'normal' | 'high' }
export type SetupProgress = {
  conversationPrepared: boolean
  kickoffStarted: boolean
  model: SetupModel | null
  launch: LaunchChoice
  initiative: InitiativeChoice
  thread: { boardId: string; threadId: string } | null
  launchStatus: 'pending' | 'complete' | 'blocked'
  initiativeStatus: 'pending' | 'complete' | 'blocked'
  blocker: string | null
}
export type SetupModel = {
  provider: string
  modelId: string
  thinkingLevel?: ComposerThinkingLevel
}
export function decodeSetupModel(value: unknown): SetupModel {
  const item = object(value)
  if (item.thinkingLevel !== undefined && !isComposerThinkingLevel(item.thinkingLevel))
    throw new Error('Invalid reasoning level.')
  return {
    provider: string(item.provider, 'model provider'),
    modelId: string(item.modelId, 'model'),
    ...(item.thinkingLevel === undefined ? {} : { thinkingLevel: item.thinkingLevel }),
  }
}
export type ResidentSetupInput = {
  homeDirectory: string
  revision?: number
  model?: SetupModel
  extensions?: string[]
  launch: LaunchChoice
  initiative: InitiativeChoice
}
export type Resident = {
  name: string
  instructions: string
  avatar: string
  revision: number
  currentConversationId: string
  conversationIds: string[]
  extensions: string[]
  homeWorkspaceId: string | null
  familyAnchorConversationId: string | null
  pendingConversationId: string | null
  setup: SetupProgress | null
}
export type ResidentView = {
  resident: Resident | null
  homeDirectory: string | null
  current: PluginConversation | null
  history: PluginConversation[]
  busy: boolean
  status: 'ready' | 'working' | 'unavailable'
  warnings: string[]
  availableExtensions: { name: string; tools: string[] }[]
  selectedExtensions: string[]
  setupRequired: boolean
  setupModels: { available: AvailableSetupModel[]; selected: SetupModel | null }
}
export const RESIDENT_EXTENSION = 'installation-resident-identity'
export const RESIDENT_DEFAULT_EXTENSIONS = [
  RESIDENT_EXTENSION,
  'howaboua.context',
  'howaboua.agents',
  'howaboua.board',
  'howcode.app-control',
  'coding-tools',
  'howcode.initiative',
  'workspace-awareness',
  '@howaboua/howcode-bots.resident_setup',
  '@howaboua/howcode-pulses.workspace_pulses',
  '@howaboua/howcode-reminders.reminders',
]
export function decodeLaunch(value: unknown): LaunchChoice {
  const item = object(value)
  if (item.mode !== 'manual' && item.mode !== 'login' && item.mode !== 'boot')
    throw new Error('Choose manual launch, login startup or boot startup.')
  if (typeof item.autoRestart !== 'boolean' || typeof item.surviveLogout !== 'boolean')
    throw new Error('Choose restart and logout behaviour.')
  return { mode: item.mode, autoRestart: item.autoRestart, surviveLogout: item.surviveLogout }
}
export function decodeInitiative(value: unknown): InitiativeChoice {
  const item = object(value)
  if (item.mode === 'sidequests') return { mode: 'sidequests' }
  if (item.mode === 'fixed') {
    if (
      typeof item.everyMinutes !== 'number' ||
      !Number.isSafeInteger(item.everyMinutes) ||
      item.everyMinutes < 1
    )
      throw new Error('Choose a positive whole-minute interval.')
    return { mode: 'fixed', everyMinutes: item.everyMinutes }
  }
  if (
    item.mode === 'adaptive' &&
    (item.level === 'low' || item.level === 'normal' || item.level === 'high')
  )
    return { mode: 'adaptive', level: item.level }
  throw new Error('Choose conversational sidequests, fixed timing or adaptive initiative.')
}
function decodeProgress(value: unknown): SetupProgress {
  const item = object(value)
  const status = (input: unknown) => {
    if (input !== 'pending' && input !== 'complete' && input !== 'blocked')
      throw new Error('Invalid setup status.')
    return input
  }
  const thread = item.thread === null ? null : object(item.thread)
  return {
    conversationPrepared: item.conversationPrepared !== false,
    kickoffStarted: item.kickoffStarted === true,
    model: item.model == null ? null : decodeSetupModel(item.model),
    launch: decodeLaunch(item.launch),
    initiative: decodeInitiative(item.initiative),
    thread: thread
      ? {
          boardId: string(thread.boardId, 'setup Board'),
          threadId: string(thread.threadId, 'setup thread'),
        }
      : null,
    launchStatus: status(item.launchStatus),
    initiativeStatus: status(item.initiativeStatus),
    blocker: item.blocker === null ? null : string(item.blocker, 'setup blocker'),
  }
}
export function strings(value: unknown, label: string): string[] {
  if (!Array.isArray(value)) throw new Error(`Invalid ${label}.`)
  const result = value.map((item) => string(item, label))
  if (new Set(result).size !== result.length) throw new Error(`Duplicate ${label}.`)
  return result
}
export function decodeResident(value: unknown): Resident {
  const item = object(value)
  const identity = identityPatch({
    name: item.name,
    instructions: item.instructions,
    avatar: item.avatar,
  })
  const currentConversationId = string(item.currentConversationId, 'current conversation')
  const conversationIds = strings(item.conversationIds, 'conversation IDs')
  if (!conversationIds.includes(currentConversationId))
    throw new Error('Current conversation is missing from resident history.')
  return {
    name: string(identity.name, 'name'),
    instructions: string(identity.instructions, 'instructions', true),
    avatar: string(identity.avatar, 'avatar', true),
    revision: revision(item.revision),
    currentConversationId,
    conversationIds,
    extensions: strings(item.extensions, 'extensions'),
    homeWorkspaceId:
      item.homeWorkspaceId == null ? null : string(item.homeWorkspaceId, 'assistant home'),
    familyAnchorConversationId:
      item.familyAnchorConversationId == null
        ? null
        : string(item.familyAnchorConversationId, 'assistant family'),
    pendingConversationId:
      item.pendingConversationId == null
        ? null
        : string(item.pendingConversationId, 'pending conversation'),
    setup: item.setup == null ? null : decodeProgress(item.setup),
  }
}
export function decodeResidentView(value: unknown): ResidentView {
  const item = object(value)
  if (
    typeof item.busy !== 'boolean' ||
    !Array.isArray(item.history) ||
    !Array.isArray(item.availableExtensions)
  )
    throw new Error('Invalid resident view.')
  if (item.status !== 'ready' && item.status !== 'working' && item.status !== 'unavailable')
    throw new Error('Invalid resident status.')
  return {
    resident: item.resident === null ? null : decodeResident(item.resident),
    homeDirectory:
      item.homeDirectory === null ? null : string(item.homeDirectory, 'assistant home folder'),
    current: item.current === null ? null : decodeConversation(item.current),
    history: item.history.map(decodeConversation),
    busy: item.busy,
    status: item.status,
    warnings: strings(item.warnings, 'warnings'),
    selectedExtensions: strings(item.selectedExtensions, 'selected extensions'),
    setupRequired: item.setupRequired === true,
    setupModels: decodeSetupModels(item.setupModels),
    availableExtensions: item.availableExtensions.map((entry) => {
      const extension = object(entry)
      return { name: string(extension.name, 'extension'), tools: strings(extension.tools, 'tools') }
    }),
  }
}
export function decodeSetupModels(value: unknown): ResidentView['setupModels'] {
  const item = object(value)
  if (!Array.isArray(item.available)) throw new Error('Invalid setup model list.')
  const thinkingLevels = (input: unknown) =>
    strings(input, 'reasoning levels').map((level) => {
      if (!isComposerThinkingLevel(level)) throw new Error('Invalid reasoning level.')
      return level
    })
  return {
    available: item.available.map((entry) => ({
      ...decodeSetupModel(entry),
      name: string(object(entry).name, 'model name'),
      thinkingLevels: thinkingLevels(object(entry).thinkingLevels),
    })),
    selected: item.selected === null ? null : decodeSetupModel(item.selected),
  }
}
