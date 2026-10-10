import type { OutputSync } from '@howaboua/howcode-sdk/outputs'
import { type Catalogue, metadata } from './contracts.js'

export function producerCursor(catalogue: Catalogue, producer: string) {
  return Object.hasOwn(catalogue.cursors, producer) ? (catalogue.cursors[producer] ?? 0) : 0
}

/** Metadata and cursor commit together; organisation survives producer refreshes. */
export function reconcileProducer(
  current: Catalogue,
  producer: string,
  delta: OutputSync,
): Catalogue {
  const cursor = producerCursor(current, producer)
  if (!Number.isSafeInteger(delta.cursor) || delta.cursor < cursor)
    throw new Error('Producer cursor moved backwards.')
  const entries = new Map(
    current.entries.map((entry) => [JSON.stringify([entry.producer, entry.metadata.id]), entry]),
  )
  let sequence = cursor
  for (const change of delta.changes) {
    if (
      !Number.isSafeInteger(change.sequence) ||
      change.sequence <= sequence ||
      change.sequence > delta.cursor ||
      typeof change.id !== 'string'
    )
      throw new Error('Invalid producer change sequence or identity.')
    sequence = change.sequence
    const key = JSON.stringify([producer, change.id])
    const previous = entries.get(key)
    if (change.metadata === null) entries.delete(key)
    else {
      const received = metadata(change.metadata)
      if (received.id !== change.id) throw new Error('Producer metadata identity mismatch.')
      entries.set(key, { producer, metadata: received, collection: previous?.collection ?? '' })
    }
  }
  return {
    ...current,
    entries: [...entries.values()],
    cursors: { ...current.cursors, [producer]: delta.cursor },
  }
}
