import type { ConversationId, Storage } from '@earendil-works/pi-durable'
import type {
  PluginServiceContribution,
  PluginServiceHost,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
import { object, string, type View } from './contracts.js'
import { readHistory } from './history.js'

function create(host: PluginServiceHost): PluginServiceInstance {
  if (!host.conversations) throw new Error('Tool usage requires conversation ports.')
  const conversations = host.conversations
  let runtime: { storage: Storage; pending: Set<Promise<unknown>> } | undefined
  let disposed = false
  let release: (() => Promise<void>) | undefined
  let pendingCount = 0
  function request<T>(operation: (storage: Storage) => Promise<T>): Promise<T> {
    const bound = runtime
    if (disposed || !bound) return Promise.reject(new Error('Tool usage runtime is unavailable.'))
    const flight = operation(bound.storage)
    bound.pending.add(flight)
    pendingCount++
    const finish = () => {
      bound.pending.delete(flight)
      pendingCount--
    }
    void flight.then(finish, finish)
    return flight
  }
  async function target(payload: unknown) {
    const input = object(payload)
    const id = string(input.conversationId)
    const numeric = Number(id)
    if (!Number.isSafeInteger(numeric) || numeric < 0 || String(numeric) !== id)
      throw new Error('Invalid conversation ID.')
    await conversations.get(id)
    return { input, id, nativeId: numeric as ConversationId }
  }
  return {
    bindRuntime: async (binding) => {
      if (disposed || release) throw new Error('Tool usage cannot bind this runtime.')
      const bound = { storage: binding.storage, pending: new Set<Promise<unknown>>() }
      const unsubscribe = binding.harness.subscribeCommits((publication) => {
        const changed = new Set<string>()
        for (const change of publication.changes) {
          if (change.type === 'task' || change.type === 'entry')
            changed.add(String(change.value.conversationId))
        }
        for (const conversationId of changed)
          host.publishEvent({ type: 'tool-usage', conversationId })
      })
      runtime = bound
      const cleanup = async () => {
        if (runtime === bound) runtime = undefined
        unsubscribe()
        await Promise.allSettled([...bound.pending])
        if (release === cleanup) release = undefined
      }
      release = cleanup
      return cleanup
    },
    requests: {
      view: (payload: unknown): Promise<View> =>
        request(async (storage) => {
          const { id, nativeId } = await target(payload)
          const [inventoryRead, historyRead] = await Promise.allSettled([
            conversations.extensions(id),
            readHistory(storage, nativeId),
          ])
          if (inventoryRead.status === 'rejected') throw inventoryRead.reason
          if (historyRead.status === 'rejected') throw historyRead.reason
          const inventory = inventoryRead.value
          const history = historyRead.value
          const selected = new Set(inventory.selected)
          return {
            ...history,
            observedAt: Date.now(),
            extensions: inventory.available.map((extension) => ({
              name: extension.name,
              tools: [...extension.tools],
              selected: selected.has(extension.name),
            })),
          }
        }),
      select: (payload: unknown) =>
        request(async () => {
          const bound = runtime
          const { id, input } = await target(payload)
          const name = string(input.extension)
          if (typeof input.enabled !== 'boolean') throw new Error('Expected enabled state.')
          const inventory = await conversations.extensions(id)
          if (!inventory.available.some((extension) => extension.name === name))
            throw new Error('Capability is no longer available.')
          await conversations.selectExtension(id, name, input.enabled)
          if (!disposed && runtime === bound)
            host.publishEvent({ type: 'tool-usage', conversationId: id })
        }),
    },
    isBusy: () => pendingCount > 0,
    dispose: async () => {
      disposed = true
      await release?.()
    },
  } satisfies PluginServiceInstance
}
export default { create } satisfies PluginServiceContribution
