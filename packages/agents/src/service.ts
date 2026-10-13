import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import {
  type ConversationId,
  type Cursor,
  type Harness,
  LiveDoc,
  type Storage,
} from '@earendil-works/pi-durable'
import type {
  PluginServiceContribution,
  PluginServiceHost,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
import { createAgents } from '@howaboua/pi-durable-agents'
import { object, string } from './contracts.js'

function conversationId(value: unknown): ConversationId {
  const source = string(value, 'conversation ID')
  const id = Number(source)
  if (!Number.isSafeInteger(id) || id < 0 || String(id) !== source)
    throw new Error('Invalid conversation ID.')
  // Durable IDs are erased nominal numbers; validate the wire representation here.
  return id as ConversationId
}

function create(host: PluginServiceHost): PluginServiceInstance {
  if (!host.conversations) throw new Error('Agents requires conversation ports.')
  const conversations = host.conversations
  const agents = createAgents({
    profiles: {
      worker: {
        description: 'General-purpose worker; inherits the parent configuration.',
        agent: {},
      },
    },
  })
  let bound = false
  let runtimeStorage: Storage | undefined
  let runtimeHarness: Harness | undefined
  let release: (() => void) | undefined
  async function children(id: ConversationId) {
    await conversations.get(String(id))
    if (!(runtimeHarness && runtimeStorage)) throw new Error('Agents runtime is unavailable.')
    const harness = runtimeHarness
    const names = new Map(
      (await agents.roster(BACKGROUND_CONTEXT)).map((worker) => [worker.target, worker]),
    )
    const active = new Set(
      (await harness.inspect(BACKGROUND_CONTEXT)).tasks.map((task) => task.record.conversationId),
    )
    const workers: {
      target: ConversationId
      name: string
      label: string
      state: { status: 'working' | 'idle' }
    }[] = []
    let cursor: Cursor | undefined
    do {
      const page = await runtimeStorage.scanConversations(
        { ownerConversationId: id },
        100,
        cursor,
        BACKGROUND_CONTEXT,
      )
      for (const record of page.items) {
        const known = names.get(record.id)
        const live = await harness.snapshot(LiveDoc, record.id, BACKGROUND_CONTEXT)
        workers.push({
          target: record.id,
          name: known?.name ?? `Worker ${record.id}`,
          label: known?.label ?? '',
          state: { status: live?.run || active.has(record.id) ? 'working' : 'idle' },
        })
      }
      cursor = page.next
    } while (cursor)
    return workers
  }
  async function target(payload: unknown) {
    const input = object(payload)
    const parent = conversationId(input.conversationId)
    const id = conversationId(input.workerId)
    if (!runtimeStorage) throw new Error('Agents runtime is unavailable.')
    await conversations.get(String(parent))
    const worker = await runtimeStorage.conversation(id, BACKGROUND_CONTEXT)
    if (worker?.owner?.conversationId !== parent)
      throw new Error('Worker does not belong to this conversation.')
    return { input, parent, id }
  }
  return {
    extensions: [agents.extension],
    bindRuntime: async ({ harness, storage }) => {
      if (bound) throw new Error('Agents already has a bound runtime.')
      agents.bind(harness, storage)
      bound = true
      runtimeStorage = storage
      runtimeHarness = harness
      const unsubscribe = harness.subscribeCommits(() => host.publishEvent({ type: 'agents' }))
      const cleanup = () => {
        if (release !== cleanup) return
        unsubscribe()
        agents.unbind(harness)
        bound = false
        runtimeStorage = undefined
        runtimeHarness = undefined
        release = undefined
      }
      release = cleanup
      return cleanup
    },
    requests: {
      view: async (payload: unknown) =>
        (await children(conversationId(object(payload).conversationId))).map((worker) => ({
          id: String(worker.target),
          name: worker.name,
          label: worker.label,
          status: worker.state.status,
        })),
      transcript: async (payload: unknown) => {
        const { id } = await target(payload)
        return conversations.transcript(String(id))
      },
      stop: async (payload: unknown) => {
        const { id } = await target(payload)
        // Ordinary stop preserves native background-subtree boundaries.
        const worker = await runtimeHarness?.conversation(id, BACKGROUND_CONTEXT)
        if (!worker) throw new Error('Worker is unavailable.')
        await worker.abort(BACKGROUND_CONTEXT)
      },
      message: async (payload: unknown) => {
        const { input, parent, id } = await target(payload)
        const requestId = string(input.requestId, 'request ID')
        const message = string(input.text, 'message')
        if (!runtimeStorage) throw new Error('Agents runtime is unavailable.')
        // A retry joins its native receipt, even if workspace admission changed afterwards.
        if (!(await runtimeStorage.submissionByRequest(id, requestId, BACKGROUND_CONTEXT)))
          await conversations.admitInput(String(id))
        const worker = await runtimeHarness?.conversation(id, BACKGROUND_CONTEXT)
        if (!worker) throw new Error('Worker is unavailable.')
        const submission = await worker.submit(
          {
            type: 'input',
            content: `[Message from conversation ${parent}]\n${message}`,
            whenBusy: 'steer',
            requestId,
          },
          BACKGROUND_CONTEXT,
        )
        return { submissionId: String(submission.id) }
      },
    },
    dispose: () => release?.(),
  } satisfies PluginServiceInstance
}

export default { create } satisfies PluginServiceContribution
