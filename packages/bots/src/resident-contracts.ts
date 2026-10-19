import type { PluginConversation } from '@howaboua/howcode-sdk/plugins'
import { decodeConversation, identityPatch, object, revision, string } from './contracts.js'

export type Resident = {
  name: string
  instructions: string
  avatar: string
  revision: number
  currentConversationId: string
  conversationIds: string[]
  extensions: string[]
}
export type ResidentView = {
  resident: Resident | null
  current: PluginConversation | null
  history: PluginConversation[]
  busy: boolean
  status: 'ready' | 'working' | 'unavailable'
  warnings: string[]
  availableExtensions: { name: string; tools: string[] }[]
  selectedExtensions: string[]
}
export const RESIDENT_EXTENSION = 'installation-resident-identity'
export const RESIDENT_DEFAULT_EXTENSIONS = [
  RESIDENT_EXTENSION,
  'howaboua.context',
  'howaboua.agents',
  'howcode.app-control',
]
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
    current: item.current === null ? null : decodeConversation(item.current),
    history: item.history.map(decodeConversation),
    busy: item.busy,
    status: item.status,
    warnings: strings(item.warnings, 'warnings'),
    selectedExtensions: strings(item.selectedExtensions, 'selected extensions'),
    availableExtensions: item.availableExtensions.map((entry) => {
      const extension = object(entry)
      return { name: string(extension.name, 'extension'), tools: strings(extension.tools, 'tools') }
    }),
  }
}
