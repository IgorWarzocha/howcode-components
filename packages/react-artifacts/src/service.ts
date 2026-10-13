import { join } from 'node:path'
import type {
  PluginServiceContribution,
  PluginServiceHost,
  PluginToolContext,
} from '@howaboua/howcode-sdk/plugins'
import { compileReactArtifact } from './compiler.js'
import { identity, object, text, version } from './contracts.js'
import { applyArtifactEdits } from './edits.js'
import { createStore } from './store.js'

const slugPattern = /^[a-z0-9][a-z0-9-]{0,79}$/
function create(host: PluginServiceHost) {
  if (!host.agent) throw new Error('React Artifacts requires the agent data directory.')
  const store = createStore(join(host.agent.dataDirectory, 'react-artifacts'))
  let queue: Promise<unknown> = Promise.resolve()
  let closed = false
  const serialize = <T>(run: () => Promise<T>) => {
    if (closed) return Promise.reject<T>(new Error('React Artifacts is closed.'))
    const next = queue.then(run)
    queue = next.catch(() => undefined)
    return next
  }
  const publish = (id: string, conversationId?: string) => {
    host.publishEvent({
      type: 'react-artifact-update',
      id,
      ...(conversationId ? { conversationId } : {}),
    })
    host.publishEvent({ type: 'outputs' })
  }
  async function scoped(payload: unknown) {
    const input = object(payload)
    const conversationId = identity(input.conversationId, 'conversationId')
    const slug = identity(input.slug, 'slug')
    const current = await store.read(slug)
    if (current && current.conversationId !== conversationId)
      throw new Error('Artifact belongs to another conversation.')
    const artifact = await store.read(
      slug,
      input.version === undefined ? undefined : version(input.version),
    )
    return { input, conversationId, slug, artifact }
  }
  async function createArtifact(payload: unknown) {
    const input = object(payload)
    const conversationId = identity(input.conversationId, 'conversationId')
    const localSlug = identity(input.slug, 'slug')
    if (!slugPattern.test(localSlug))
      throw new Error('Slug must contain 1 to 80 lowercase letters, digits or hyphens.')
    const slug = `react:${encodeURIComponent(conversationId)}:${localSlug}`
    if (await store.read(slug)) throw new Error('Artifact already exists.')
    const now = new Date().toISOString()
    const artifact = {
      slug,
      conversationId,
      kind: 'react' as const,
      content: text(input.content, 'content'),
      version: 1,
      createdAt: now,
      updatedAt: now,
    }
    await store.save(artifact)
    publish(slug, conversationId)
    return artifact
  }
  async function update(payload: unknown) {
    const { input, artifact, slug } = await scoped(payload)
    if (!artifact) throw new Error('Artifact not found.')
    const latest = await store.read(slug)
    if (!latest) throw new Error('Artifact not found.')
    if (input.expectedVersion !== undefined && version(input.expectedVersion) !== latest.version)
      throw new Error('Artifact changed since this draft. Read the latest version before saving.')
    const next = {
      ...latest,
      content: text(input.content, 'content'),
      version: latest.version + 1,
      updatedAt: new Date().toISOString(),
    }
    await store.save(next)
    publish(slug, next.conversationId)
    return next
  }
  const requests = {
    list: (payload: unknown) =>
      serialize(() => store.list(identity(object(payload).conversationId, 'conversationId'))),
    read: (payload: unknown) => serialize(async () => (await scoped(payload)).artifact),
    create: (payload: unknown) => serialize(() => createArtifact(payload)),
    update: (payload: unknown) => serialize(() => update(payload)),
    versions: (payload: unknown) =>
      serialize(async () => {
        const { slug } = await scoped(payload)
        return store.history(slug)
      }),
    compile: (payload: unknown) =>
      serialize(() => compileReactArtifact(text(object(payload).content, 'content'))),
  }
  async function edit(payload: unknown) {
    const { input, artifact, slug } = await scoped(payload)
    if (!artifact) throw new Error('Artifact not found.')
    if (!Array.isArray(input.edits)) throw new Error('edits must be an array.')
    const edits = input.edits.map((replacement: unknown) => {
      const value = object(replacement)
      return { oldText: text(value.oldText, 'oldText'), newText: text(value.newText, 'newText') }
    })
    return update({ ...input, content: applyArtifactEdits(artifact.content, edits, slug) })
  }
  async function execute(input: string, context: PluginToolContext) {
    if (!input.trim())
      return {
        text: 'React artifacts: JSON {action:"create",slug,content} or {action:"read"|"update"|"versions",slug,content?}, {action:"edit",slug,edits:[{oldText,newText}]}, or {action:"list"}. Use a self-contained default-exported React component; React is provided, other imports are unavailable. Create returns the qualified slug. Revisions are retained; update a prior snapshot to restore it.',
      }
    const action = object(JSON.parse(text(input, 'input')))
    const payload = { ...action, conversationId: context.conversationId }
    switch (action.action) {
      case 'create':
        return { text: JSON.stringify(await createArtifact(payload)) }
      case 'read':
        return { text: JSON.stringify((await scoped(payload)).artifact) }
      case 'update':
        return { text: JSON.stringify(await update(payload)) }
      case 'edit':
        return { text: JSON.stringify(await edit(payload)) }
      case 'versions': {
        const { slug } = await scoped(payload)
        return { text: JSON.stringify(await store.history(slug)) }
      }
      case 'list':
        return { text: JSON.stringify(await store.list(context.conversationId)) }
      default:
        throw new Error('Unknown React artifact action.')
    }
  }
  return {
    requests,
    deleteConversations: (ids: readonly string[]) =>
      serialize(async () => {
        const deleted = await store.deleteConversations(ids)
        for (const artifact of deleted) publish(artifact.slug, artifact.conversationId)
      }),
    outputs: {
      sync: (cursor: number) => serialize(() => store.sync(cursor)),
      revisions: (id: string) =>
        serialize(async () =>
          (await store.history(id)).map((artifact) => ({
            revision: artifact.version,
            preview: 'available' as const,
          })),
        ),
      remove: (id: string) =>
        serialize(async () => {
          await store.remove(id)
          publish(id)
        }),
      keepLatest: (id: string) =>
        serialize(async () => {
          await store.keepLatest(id)
          publish(id)
        }),
    },
    tools: [
      {
        name: 'react_artifact',
        description:
          'Create, read and revise self-contained React artifacts. Empty input returns help.',
        execute: (input: string, context: PluginToolContext) =>
          serialize(() => execute(input, context)),
      },
    ],
    async dispose() {
      closed = true
      await queue
    },
  }
}
export default { create } satisfies PluginServiceContribution
