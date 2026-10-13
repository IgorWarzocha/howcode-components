import { join } from 'node:path'
import type {
  PluginServiceContribution,
  PluginServiceHost,
  PluginToolContext,
} from '@howaboua/howcode-sdk/plugins'
import * as Schema from 'effect/Schema'
import { IdentitySchema, RequestSchema, ToolSchema, WriteSchema } from './contracts.js'
import { applyArtifactEdits } from './edits.js'
import { createStore } from './store.js'

function create(host: PluginServiceHost) {
  if (!host.agent)
    throw new Error('Markdown Artifacts requires the agent data-directory host port.')
  const store = createStore(join(host.agent.dataDirectory, 'markdown-artifacts'))
  let queue: Promise<unknown> = Promise.resolve()
  let closed = false
  let pending = 0
  function serialize<T>(run: () => Promise<T>): Promise<T> {
    if (closed) return Promise.reject(new Error('Markdown Artifacts is closed.'))
    pending += 1
    const task = queue.then(run).finally(() => {
      pending -= 1
    })
    queue = task.catch(() => undefined)
    return task
  }
  async function write(conversationId: string, slug: string, content: string, createNew: boolean) {
    const artifact = await store.write(conversationId, slug, content, createNew)
    host.publishEvent({ type: 'markdown-artifact-update', conversationId, artifact })
    host.publishEvent({ type: 'outputs' })
    return artifact
  }
  async function execute(input: string, context: PluginToolContext) {
    if (!input.trim())
      return {
        text: 'Use JSON: {action:"create",slug,content}, {action:"update",slug,content}, {action:"edit",slug,edits:[{oldText,newText}]}, {action:"read",slug}, or {action:"list"}. Markdown artifacts belong to this conversation; every write creates a saved version.',
      }
    const action = Schema.decodeUnknownSync(ToolSchema)(JSON.parse(input))
    const conversationId = context.conversationId
    if (action.action === 'list') return { text: JSON.stringify(await store.list(conversationId)) }
    if (action.action === 'read')
      return { text: JSON.stringify(await store.read(conversationId, action.slug)) }
    if (action.action === 'edit') {
      const current = await store.read(conversationId, action.slug)
      if (!current) throw new Error('Markdown artifact not found.')
      return {
        text: JSON.stringify(
          await write(
            conversationId,
            action.slug,
            applyArtifactEdits(current.content, [...action.edits], action.slug),
            false,
          ),
        ),
      }
    }
    return {
      text: JSON.stringify(
        await write(conversationId, action.slug, action.content, action.action === 'create'),
      ),
    }
  }
  return {
    isBusy: () => pending > 0,
    deleteConversations: (ids: readonly string[]) =>
      serialize(async () => {
        for (const conversationId of ids) {
          for (const artifact of await store.list(conversationId)) {
            const id = `${encodeURIComponent(conversationId)}:${artifact.slug}`
            await store.remove(id)
            host.publishEvent({ type: 'markdown-artifact-removed', id })
          }
        }
        host.publishEvent({ type: 'outputs' })
      }),
    tools: [
      {
        name: 'markdown_artifact',
        description:
          'Create, read and edit versioned Markdown artifacts. Empty input returns usage.',
        execute: (input: string, context: PluginToolContext) =>
          serialize(() => execute(input, context)),
      },
    ],
    outputs: {
      sync: (cursor: number) => serialize(() => store.sync(cursor)),
      revisions: (id: string) => serialize(() => store.revisions(id)),
      remove: (id: string) =>
        serialize(async () => {
          await store.remove(id)
          host.publishEvent({ type: 'outputs' })
          host.publishEvent({ type: 'markdown-artifact-removed', id })
        }),
      keepLatest: (id: string) =>
        serialize(async () => {
          await store.keepLatest(id)
          host.publishEvent({ type: 'outputs' })
        }),
    },
    requests: {
      list(payload: unknown) {
        const { conversationId } = Schema.decodeUnknownSync(RequestSchema)(payload)
        return serialize(() => store.list(conversationId))
      },
      read(payload: unknown) {
        const { conversationId, slug } = Schema.decodeUnknownSync(IdentitySchema)(payload)
        return serialize(() => store.read(conversationId, slug))
      },
      versions(payload: unknown) {
        const { conversationId, slug } = Schema.decodeUnknownSync(IdentitySchema)(payload)
        return serialize(() => store.versions(conversationId, slug))
      },
      update(payload: unknown) {
        const { conversationId, slug, content } = Schema.decodeUnknownSync(WriteSchema)(payload)
        return serialize(() => write(conversationId, slug, content, false))
      },
      readOutput(payload: unknown) {
        const { id, revision } = Schema.decodeUnknownSync(
          Schema.Struct({
            id: Schema.NonEmptyString,
            revision: Schema.optional(Schema.Int.check(Schema.isGreaterThan(0))),
          }),
        )(payload)
        return serialize(() => store.readOutput(id, revision))
      },
    },
    async dispose() {
      closed = true
      await queue
    },
  }
}
export default { create } satisfies PluginServiceContribution
