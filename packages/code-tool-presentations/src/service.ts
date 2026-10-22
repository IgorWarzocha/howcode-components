import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import type { ConversationId, Harness } from '@earendil-works/pi-durable'
import type { ToolResultMessage } from '@howaboua/howcode-sdk/chat-renderer'
import { createServiceWork } from '@howaboua/howcode-sdk/node/service-work'
import type {
  PluginServiceContribution,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
import { readForwardedToolCalls } from '@howaboua/pi-durable-notebook/history'

function historicalCell(message: ToolResultMessage) {
  const details = message.details
  if (!details || typeof details !== 'object' || Array.isArray(details)) return null
  if ('forwardedToolCalls' in details || !('cell_id' in details)) return null
  return typeof details.cell_id === 'string' ? { message, details, cellId: details.cell_id } : null
}

function nativeConversationId(value: string): ConversationId {
  const id = Number(value)
  if (!Number.isSafeInteger(id) || id <= 0 || String(id) !== value)
    throw new Error('Invalid tool presentation conversation ID.')
  return id as ConversationId
}

function create(): PluginServiceInstance {
  let binding: { harness: Harness; work: ReturnType<typeof createServiceWork> } | undefined
  return {
    requests: {},
    async bindRuntime({ harness }) {
      const current = { harness, work: createServiceWork('Tool presentation history') }
      binding = current
      return async () => {
        if (binding === current) binding = undefined
        await current.work.stop()
      }
    },
    toolPresentationHistory: {
      toolNames: ['exec', 'wait'],
      async readDetails(conversationId, messages) {
        const cells = messages.flatMap((message) => {
          const cell = historicalCell(message)
          return cell ? [cell] : []
        })
        if (cells.length === 0) return new Map()
        const current = binding
        if (!current) throw new Error('Tool presentation history is not bound to the runtime.')
        return current.work.run(async () => {
          const receipts = await readForwardedToolCalls(
            current.harness,
            {
              conversationId: nativeConversationId(conversationId),
              cellIds: [...new Set(cells.map((cell) => cell.cellId))],
            },
            BACKGROUND_CONTEXT,
          )
          const details = new Map<string, unknown>()
          for (const cell of cells) {
            const forwardedToolCalls = receipts.get(cell.cellId)
            if (forwardedToolCalls)
              details.set(cell.message.id, { ...cell.details, forwardedToolCalls })
          }
          return details
        })
      },
    },
    async dispose() {
      const current = binding
      binding = undefined
      await current?.work.stop()
    },
  }
}

export default { create } satisfies PluginServiceContribution
