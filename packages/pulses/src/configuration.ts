import type { Context } from '@earendil-works/chord'
import type { AgentChange, ConversationId, Harness } from '@earendil-works/pi-durable'
import { NodeExecutionEnv } from '@earendil-works/pi-durable/env/node'
import type { PluginConversations } from '@howaboua/howcode-sdk/plugins'
import type { PulseBinding, PulseDefinition } from '@howaboua/pi-durable-pulses'

export type PreparedConfiguration = AgentChange & {
  cwd: string
  instructions: string
}

export function nativeId(value: string): ConversationId {
  const id = Number(value)
  if (!Number.isSafeInteger(id) || id < 0 || String(id) !== value)
    throw new Error('Invalid native conversation ID.')
  return id as ConversationId
}

/** Environment preparation only. Shared policy and execution credit commit with the native task. */
export async function prepareConfiguration(
  conversations: PluginConversations,
  harness: Harness,
  binding: PulseBinding,
  definition: PulseDefinition,
  context: Context,
): Promise<PreparedConfiguration | undefined> {
  const workspace = (await conversations.workspaces()).find((item) => item.id === binding.key)
  if (workspace?.directoryId !== binding.root)
    throw new Error('Workspace directory changed. Try running again.')
  const owner = await conversations.workspaceAgent(binding.key)
  if (owner?.acceptsNewWork === false)
    throw new Error('Workspace bot is inactive. Activate it before running pulses.')
  const parentId = owner ? nativeId(owner.mainConversationId) : undefined
  if (parentId !== binding.parentConversationId)
    throw new Error('Workspace bot association changed. Try running again.')
  if (definition.target === 'resident') return undefined
  let defaults: AgentChange
  if (owner) {
    const parent = await harness.conversation(nativeId(owner.mainConversationId), context)
    if (!parent) throw new Error('Pulse parent conversation is unavailable.')
    defaults = {
      instructions: (await parent.agent(context)).instructions ?? null,
    }
  } else defaults = await conversations.defaultAgent(binding.key)
  const env = new NodeExecutionEnv({ cwd: binding.root })
  const local = await env.readTextFile(`${definition.pulseHome}/AGENTS.md`, context)
  if (!local.ok && local.error.code !== 'not_found') throw local.error
  const localInstructions = local.ok
    ? `Instructions from ${definition.pulseHome}/AGENTS.md:\n${local.value}`
    : ''
  return {
    ...defaults,
    cwd: binding.root,
    instructions: [defaults.instructions, localInstructions].filter(Boolean).join('\n\n'),
  }
}
