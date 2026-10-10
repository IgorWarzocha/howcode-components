import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PluginServiceContribution, PluginServiceHost } from '@howaboua/howcode-sdk/plugins'
import { producerCursor, reconcileProducer } from './catalogue.js'
import {
  type BatchResult,
  type Catalogue,
  decodeCatalogue,
  type Listing,
  object,
  target,
} from './contracts.js'

function create(host: PluginServiceHost) {
  if (!(host.agent && host.outputs))
    throw new Error('Spaces requires output producer and data-directory ports.')
  const outputs = host.outputs
  const root = join(host.agent.dataDirectory, 'spaces')
  const path = join(root, 'catalogue.json')
  let catalogue: Catalogue | undefined
  let queue: Promise<unknown> = Promise.resolve()
  let closed = false
  const serialize = <T>(run: () => Promise<T>) => {
    if (closed) return Promise.reject<T>(new Error('Spaces is closed.'))
    const next = queue.then(run)
    queue = next.catch(() => undefined)
    return next
  }
  async function load() {
    if (catalogue) return catalogue
    try {
      catalogue = decodeCatalogue(JSON.parse(await readFile(path, 'utf8')))
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
      catalogue = { entries: [], collections: [], cursors: {} }
    }
    return catalogue
  }
  async function persist(next: Catalogue) {
    await mkdir(root, { recursive: true })
    await writeFile(`${path}.tmp`, JSON.stringify(next))
    await rename(`${path}.tmp`, path)
    catalogue = next
  }
  async function reconcile(): Promise<Listing> {
    let current = await load()
    const errors: string[] = []
    const failed = new Set<string>()
    for (const name of outputs.list()) {
      const producer = outputs.get(name)
      if (!producer) continue
      try {
        const cursor = producerCursor(current, name)
        const delta = await producer.sync(cursor)
        const next = reconcileProducer(current, name, delta)
        if (delta.cursor === cursor) continue
        await persist(next)
        current = next
      } catch (error) {
        failed.add(name)
        errors.push(`${name}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    return {
      entries: current.entries.map((entry) => ({
        ...entry,
        available: !failed.has(entry.producer) && Boolean(outputs.get(entry.producer)),
        capabilities: (['remove', 'keepLatest', 'revisions'] as const).filter((method) =>
          Boolean(outputs.get(entry.producer)?.[method]),
        ),
      })),
      collections: current.collections,
      errors,
    }
  }
  // Events invalidate the browser listing; reconciliation is serialized and demand-driven.
  const unsubscribe = outputs.subscribe(() => host.publishEvent({ type: 'catalogue' }))
  async function applyLifecycle(
    selected: { producer: string; id: string },
    operation: 'remove' | 'keepLatest',
  ): Promise<BatchResult> {
    try {
      const producer = outputs.get(selected.producer)
      if (!producer) throw new Error('Producer is not installed; content has not been removed.')
      const action = producer[operation]
      if (!action) throw new Error(`Producer does not support ${operation}.`)
      await action.call(producer, selected.id)
      return { ...selected, error: null }
    } catch (error) {
      return { ...selected, error: error instanceof Error ? error.message : String(error) }
    }
  }
  return {
    requests: {
      list() {
        return serialize(reconcile)
      },
      revisions(payload: unknown) {
        const selected = target(payload)
        return serialize(async () => {
          const producer = outputs.get(selected.producer)
          if (!producer) throw new Error('Producer is not installed.')
          if (!producer.revisions) throw new Error('Producer does not support revision previews.')
          return producer.revisions(selected.id)
        })
      },
      batch(payload: unknown) {
        if (
          !object(payload) ||
          (payload.operation !== 'remove' && payload.operation !== 'keepLatest') ||
          !Array.isArray(payload.targets) ||
          payload.targets.length > 500
        )
          throw new Error('Invalid batch operation (maximum 500 outputs).')
        const operation = payload.operation
        const targets = payload.targets.map(target)
        return serialize(async () => {
          const results: BatchResult[] = []
          for (const selected of targets) {
            results.push(await applyLifecycle(selected, operation))
          }
          const listing = await reconcile()
          host.publishEvent({ type: 'catalogue' })
          return { results, listing }
        })
      },
      collection(payload: unknown) {
        if (
          !object(payload) ||
          typeof payload.name !== 'string' ||
          !payload.name.trim() ||
          payload.name.trim().length > 100
        )
          throw new Error('Collection name must contain 1 to 100 characters.')
        const name = payload.name.trim()
        return serialize(async () => {
          const current = await load()
          await persist({ ...current, collections: [...new Set([...current.collections, name])] })
          host.publishEvent({ type: 'catalogue' })
        })
      },
      organise(payload: unknown) {
        if (
          !object(payload) ||
          typeof payload.collection !== 'string' ||
          !Array.isArray(payload.targets)
        )
          throw new Error('Collection and targets required.')
        const collection = payload.collection
        const selected = new Set(
          payload.targets.map(target).map((item) => JSON.stringify([item.producer, item.id])),
        )
        return serialize(async () => {
          const current = await load()
          if (collection && !current.collections.includes(collection))
            throw new Error('Unknown collection.')
          await persist({
            ...current,
            entries: current.entries.map((entry) =>
              selected.has(JSON.stringify([entry.producer, entry.metadata.id]))
                ? { ...entry, collection }
                : entry,
            ),
          })
          host.publishEvent({ type: 'catalogue' })
        })
      },
    },
    async dispose() {
      closed = true
      unsubscribe()
      await queue
    },
  }
}
export default { create } satisfies PluginServiceContribution
