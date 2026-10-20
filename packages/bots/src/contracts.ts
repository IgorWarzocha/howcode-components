import type { PluginConversation } from '@howaboua/howcode-sdk/plugins'

export type Bot = {
  workspaceId: string
  name: string
  instructions: string
  avatar: string
  active: boolean
  registered: boolean
  /** Board owns membership; this anchor survives replacement of the current main. */
  familyAnchorConversationId: string | null
  mainConversationId: string | null
  revision: number
}
export type BotView = { bot: Bot | null; isMain: boolean }
export function decodeView(value: unknown): BotView {
  const item = object(value)
  if (typeof item.isMain !== 'boolean') throw new Error('Invalid bot view.')
  return { bot: item.bot === null ? null : decodeBot(item.bot), isMain: item.isMain }
}
export function decodeConversation(value: unknown): PluginConversation {
  const item = object(value)
  return {
    id: string(item.id, 'conversation'),
    workspaceId: item.workspaceId === null ? null : string(item.workspaceId, 'workspace'),
    directoryId: string(item.directoryId, 'directory'),
  }
}
export function identityPatch(
  value: unknown,
): Partial<Pick<Bot, 'name' | 'instructions' | 'avatar'>> {
  const patch = object(value)
  const result: Partial<Pick<Bot, 'name' | 'instructions' | 'avatar'>> = {}
  for (const key of Object.keys(patch)) {
    if (key !== 'name' && key !== 'instructions' && key !== 'avatar')
      throw new Error('Only name, instructions and avatar can be edited.')
    result[key] = string(patch[key], key, key !== 'name')
  }
  return result
}
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected an object.')
  return value as Record<string, unknown>
}
export function string(value: unknown, label: string, allowEmpty = false): string {
  if (typeof value !== 'string' || !(allowEmpty || value.trim()))
    throw new Error(`Invalid ${label}.`)
  return value
}
export function revision(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1)
    throw new Error('Invalid revision.')
  return value
}
export function decodeBot(value: unknown): Bot {
  const item = object(value)
  if (typeof item.active !== 'boolean' || typeof item.registered !== 'boolean')
    throw new Error('Invalid bot lifecycle.')
  return {
    workspaceId: string(item.workspaceId, 'workspace'),
    name: string(item.name, 'name'),
    instructions: string(item.instructions, 'instructions', true),
    avatar: string(item.avatar, 'avatar', true),
    active: item.active,
    registered: item.registered,
    familyAnchorConversationId:
      item.familyAnchorConversationId === undefined || item.familyAnchorConversationId === null
        ? null
        : string(item.familyAnchorConversationId, 'family anchor conversation'),
    mainConversationId:
      item.mainConversationId === null
        ? null
        : string(item.mainConversationId, 'main conversation'),
    revision: revision(item.revision),
  }
}
