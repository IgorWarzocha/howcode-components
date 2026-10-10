import type { OutputMetadata } from '@howaboua/howcode-sdk/outputs'

export type Entry = { producer: string; metadata: OutputMetadata; collection: string }
export type Catalogue = { entries: Entry[]; collections: string[]; cursors: Record<string, number> }
export type Listing = {
  entries: (Entry & { available: boolean; capabilities: OutputCapability[] })[]
  collections: string[]
  errors: string[]
}
export type OutputCapability = 'remove' | 'keepLatest' | 'revisions'
export type Target = { producer: string; id: string }
export type BatchResult = Target & { error: string | null }
export type BatchResponse = { results: BatchResult[]; listing: Listing }
export function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
export function target(value: unknown): Target {
  if (!object(value) || typeof value.producer !== 'string' || typeof value.id !== 'string')
    throw new Error('Producer and output id required.')
  return { producer: value.producer, id: value.id }
}
export function metadata(value: unknown): OutputMetadata {
  if (
    !object(value) ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.kind !== 'string' ||
    typeof value.conversationId !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    typeof value.revision !== 'number' ||
    !Number.isSafeInteger(value.revision) ||
    !validPath(value.path)
  )
    throw new Error('Invalid output metadata.')
  return {
    id: value.id,
    name: value.name,
    kind: value.kind,
    conversationId: value.conversationId,
    updatedAt: value.updatedAt,
    revision: value.revision,
    path: value.path,
  }
}
function validPath(value: unknown): value is OutputMetadata['path'] {
  return (
    value === null ||
    (object(value) &&
      typeof value.value === 'string' &&
      (value.kind === 'directory' || value.kind === 'file'))
  )
}
export function decodeCatalogue(value: unknown): Catalogue {
  if (
    !(
      object(value) &&
      Array.isArray(value.entries) &&
      Array.isArray(value.collections) &&
      value.collections.every((name: unknown) => typeof name === 'string') &&
      object(value.cursors)
    )
  )
    throw new Error('Invalid Spaces catalogue.')
  const cursors = Object.fromEntries(
    Object.entries(value.cursors).map(([name, cursor]) => {
      if (typeof cursor !== 'number' || !Number.isSafeInteger(cursor) || cursor < 0)
        throw new Error('Invalid Spaces cursor.')
      return [name, cursor]
    }),
  )
  const entries = value.entries.map((entry: unknown) => {
    if (
      !object(entry) ||
      typeof entry.producer !== 'string' ||
      typeof entry.collection !== 'string'
    )
      throw new Error('Invalid Spaces entry.')
    return {
      producer: entry.producer,
      collection: entry.collection,
      metadata: metadata(entry.metadata),
    }
  })
  return { entries, cursors, collections: value.collections }
}
function capability(value: unknown): value is OutputCapability {
  return value === 'remove' || value === 'keepLatest' || value === 'revisions'
}
export function decodeListing(value: unknown): Listing {
  const catalogue = decodeCatalogue({ ...(object(value) ? value : {}), cursors: {} })
  if (
    !(
      object(value) &&
      Array.isArray(value.errors) &&
      value.errors.every((item: unknown) => typeof item === 'string') &&
      Array.isArray(value.entries)
    )
  )
    throw new Error('Invalid Spaces listing.')
  const entries = value.entries
  return {
    collections: catalogue.collections,
    errors: value.errors,
    entries: catalogue.entries.map((entry, index) => {
      const original: unknown = entries[index]
      if (
        !object(original) ||
        typeof original.available !== 'boolean' ||
        !Array.isArray(original.capabilities) ||
        !original.capabilities.every(capability)
      )
        throw new Error('Invalid producer availability or capabilities.')
      return { ...entry, available: original.available, capabilities: original.capabilities }
    }),
  }
}
export function decodeBatch(value: unknown): BatchResponse {
  if (!(object(value) && Array.isArray(value.results))) throw new Error('Invalid batch response.')
  const results = value.results.map((item: unknown): BatchResult => {
    if (!object(item) || (item.error !== null && typeof item.error !== 'string'))
      throw new Error('Invalid batch result.')
    return { ...target(item), error: item.error }
  })
  return { results, listing: decodeListing(value.listing) }
}
