import { join } from 'node:path'
import type {
  PluginServiceContribution,
  PluginServiceHost,
  PluginToolContext,
} from '@howaboua/howcode-sdk/plugins'
import { type Document, help, parseAction } from './contracts.js'
import { mutate } from './mutation.js'
import { createStore, qualifiedId } from './store.js'
import { createValidator } from './validation.js'

function existingDocument(
  action: 'read' | 'render',
  existing: Document | null,
  ref: string,
  context: PluginToolContext,
) {
  if (!existing) throw new Error(`Document not found: ${ref}`)
  if (action === 'render' && !existing.frozen && existing.conversationId !== context.conversationId)
    throw new Error('This document is still a draft. Render it after its author turn ends.')
  return action === 'read'
    ? {
        text: JSON.stringify({
          id: existing.ref,
          name: existing.name,
          revision: existing.revision,
          frozen: existing.frozen,
          source: existing.source,
          diagnostics: existing.diagnostics,
        }),
      }
    : { text: `Attached ${ref}` }
}

function create(host: PluginServiceHost) {
  if (!host.agent)
    throw new Error(
      'Intelligent UI requires the agent data-directory and current-theme host ports.',
    )
  const agent = host.agent
  const store = createStore(join(agent.dataDirectory, 'intelligent-ui'))
  const validator = createValidator()
  let queue: Promise<unknown> = Promise.resolve()
  let closed = false
  const serialize = <T>(run: () => Promise<T>) => {
    if (closed) return Promise.reject<T>(new Error('Intelligent UI is closed.'))
    const next = queue.then(run)
    queue = next.catch(() => undefined)
    return next
  }
  async function execute(input: string, context: PluginToolContext) {
    if (closed) throw new Error('Intelligent UI is closed.')
    if (input.length > 1_000_000)
      throw new Error(
        'visualise input exceeds 1,000,000 characters. Use smaller complete revisions and targeted edits.',
      )
    if (!input.trim()) return { text: help }
    const action = parseAction(input)
    const theme = await agent.theme(context.conversationId)
    if (action.action === 'theme') return { text: JSON.stringify(theme) }
    const ref = action.id.startsWith('visualise:')
      ? action.id
      : qualifiedId(context.conversationId, context.turnId, action.id)
    const existing = await store.read(ref)
    if (action.action === 'read') return existingDocument('read', existing, ref, context)
    if (action.action === 'render') {
      const result = existingDocument('render', existing, ref, context)
      await store.attach(context.conversationId, context.turnId, ref)
      host.publishEvent({
        type: 'attachments',
        conversationId: context.conversationId,
        turnId: context.turnId,
      })
      return result
    }
    return mutate(
      { store, validator, publish: host.publishEvent },
      action,
      existing,
      ref,
      theme,
      context,
    )
  }

  return {
    outputs: {
      sync: (cursor: number) => serialize(() => store.sync(cursor)),
      revisions: (id: string) => serialize(() => store.revisions(id)),
      remove: (id: string) =>
        serialize(async () => {
          await store.remove(id)
          host.publishEvent({ type: 'document', id })
          host.publishEvent({ type: 'outputs' })
        }),
      keepLatest: (id: string) =>
        serialize(async () => {
          await store.keepLatest(id)
          host.publishEvent({ type: 'document', id })
          host.publishEvent({ type: 'outputs' })
        }),
    },
    tools: [
      {
        name: 'visualise',
        description: 'Create and refine inline HTML/CSS/JS views. Empty input returns help.',
        execute: (input: string, context: PluginToolContext) =>
          serialize(() => execute(input, context)),
      },
    ],
    freezeTurn: (conversationId: string) =>
      serialize(async () => {
        for (const document of await store.freeze(conversationId))
          host.publishEvent({ type: 'document', id: document.ref })
        host.publishEvent({ type: 'outputs' })
      }),
    requests: {
      attachments(payload: unknown) {
        if (
          !payload ||
          typeof payload !== 'object' ||
          !('conversationId' in payload) ||
          typeof payload.conversationId !== 'string' ||
          !('turnId' in payload) ||
          typeof payload.turnId !== 'string'
        )
          throw new Error('Conversation and turn ids required.')
        const { conversationId, turnId } = payload
        return serialize(() => store.attachments(conversationId, turnId))
      },
      async read(payload: unknown) {
        if (
          !payload ||
          typeof payload !== 'object' ||
          !('id' in payload) ||
          typeof payload.id !== 'string'
        )
          throw new Error('Document id required.')
        const { id } = payload
        if ('revision' in payload) {
          if (typeof payload.revision !== 'number') throw new Error('Revision number required.')
          const revision = payload.revision
          return serialize(() => store.readRevision(id, revision))
        }
        return serialize(() => store.read(id))
      },
    },
    async dispose() {
      closed = true
      await queue
      await validator.dispose()
    },
  }
}
export default { create } satisfies PluginServiceContribution
