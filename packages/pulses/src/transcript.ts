import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import type { EntryRecord, Harness } from '@earendil-works/pi-durable'
import type { PluginConversations, PluginTranscriptMessage } from '@howaboua/howcode-sdk/plugins'
import type { createPulses } from '@howaboua/pi-durable-pulses'
import { nativeId } from './configuration.js'
import { object, string } from './contracts.js'

function messages(entry: EntryRecord): PluginTranscriptMessage[] {
  return (entry.model ?? []).map((message, index) => ({
    id: `${entry.id}:${index}`,
    role: message.role === 'toolResult' ? 'tool' : message.role,
    text:
      typeof message.content === 'string'
        ? message.content
        : message.content
            .map((part) => {
              switch (part.type) {
                case 'text':
                  return part.text
                case 'thinking':
                  return part.redacted ? '[Redacted thinking]' : part.thinking
                case 'image':
                  return `[Image: ${part.mimeType}]`
                case 'toolCall':
                  return `${part.name}(${JSON.stringify(part.arguments)})`
                default:
                  throw new Error('Unsupported Pulse transcript content.')
              }
            })
            .join('\n'),
  }))
}

export async function pulseTranscript(
  harness: Harness,
  pulses: ReturnType<typeof createPulses>,
  conversations: PluginConversations,
  payload: unknown,
): Promise<readonly PluginTranscriptMessage[]> {
  const input = object(payload)
  const workspaceId = string(input.workspaceId, 'workspace ID')
  const pulseId = string(input.pulseId, 'pulse ID')
  const conversationId = nativeId(string(input.conversationId, 'conversation ID'))
  const observed = (await pulses.observe(BACKGROUND_CONTEXT)).find(
    (item) => item.key === JSON.stringify([workspaceId, pulseId]),
  )
  const reference = observed?.history.find((item) => item.conversationId === conversationId)
  if (!reference) throw new Error('Conversation does not belong to this workspace’s Pulse.')
  if (reference.target !== 'resident') return conversations.transcript(String(conversationId))

  const execution = await pulses.execution(
    { bindingKey: workspaceId, pulseId, conversationId },
    BACKGROUND_CONTEXT,
  )
  const receipt = execution?.submission
  if (!receipt) return []
  if (receipt.type !== 'input') throw new Error('Pulse execution has no native input receipt.')
  // A resident's conversation is shared. Only this job's native input and answer belong here.
  const ids = [
    ...(receipt.entry === undefined ? [] : [receipt.entry]),
    ...(receipt.status === 'done' ? [receipt.answer] : []),
  ]
  const entries = await harness.commit(async (tx) => {
    return Promise.all(
      ids.map(async (id) => {
        const entry = await tx.entry(id)
        if (!entry || entry.conversationId !== conversationId)
          throw new Error('Pulse execution transcript entry is unavailable.')
        return entry
      }),
    )
  }, BACKGROUND_CONTEXT)
  return entries.flatMap(messages)
}
