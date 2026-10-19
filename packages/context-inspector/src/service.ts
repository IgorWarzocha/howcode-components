import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import type { ConversationId, Harness } from '@earendil-works/pi-durable'
import type {
  PluginServiceContribution,
  PluginServiceHost,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
import { contentRequest, object, string } from './contracts.js'
import { inspect, readContent } from './inspection.js'

async function create(host: PluginServiceHost): Promise<PluginServiceInstance> {
  if (!host.conversations) throw new Error('Context inspector requires conversation access.')
  const conversations = host.conversations
  const models = await host.models?.()
  let runtime: { harness: Harness; pending: Set<Promise<unknown>> } | undefined
  let disposed = false
  let release: (() => Promise<void>) | undefined

  function read<T>(
    payload: unknown,
    operation: (view: Awaited<ReturnType<typeof load>>) => T,
  ): Promise<T> {
    const bound = runtime
    if (disposed || !bound) return Promise.reject(new Error('Context inspector is not bound.'))
    const flight = load(payload, bound.harness).then(operation)
    bound.pending.add(flight)
    void flight.then(
      () => bound.pending.delete(flight),
      () => bound.pending.delete(flight),
    )
    return flight
  }
  async function load(payload: unknown, harness: Harness) {
    const id = string(object(payload).conversationId)
    await conversations.get(id)
    const numeric = Number(id)
    if (!Number.isSafeInteger(numeric) || numeric < 0 || String(numeric) !== id)
      throw new Error('Invalid conversation ID.')
    // Durable IDs are erased nominal numbers; the app grant and canonical wire ID are validated above.
    const conversation = await harness.conversation(numeric as ConversationId, BACKGROUND_CONTEXT)
    if (!conversation) throw new Error('Conversation not found.')
    const [view, agent] = await Promise.all([
      conversation.context(BACKGROUND_CONTEXT),
      conversation.agent(BACKGROUND_CONTEXT),
    ])
    return { view, agent }
  }
  return {
    bindRuntime: async ({ harness }) => {
      if (disposed || release) throw new Error('Context inspector cannot bind this runtime.')
      const bound = { harness, pending: new Set<Promise<unknown>>() }
      runtime = bound
      const cleanup = async () => {
        if (runtime === bound) runtime = undefined
        await Promise.allSettled([...bound.pending])
        if (release === cleanup) release = undefined
      }
      release = cleanup
      return cleanup
    },
    requests: {
      snapshot: (payload: unknown) =>
        read(payload, ({ view, agent }) => ({
          ...inspect(view, agent),
          capacity: agent.model
            ? (models?.getModel(agent.model.provider, agent.model.modelId)?.contextWindow ?? null)
            : null,
        })),
      content: (payload: unknown) =>
        read(payload, ({ view, agent }) => readContent(view, agent, contentRequest(payload))),
    },
    isBusy: () => Boolean(runtime?.pending.size),
    dispose: async () => {
      disposed = true
      await release?.()
    },
  } satisfies PluginServiceInstance
}

export default { create } satisfies PluginServiceContribution
