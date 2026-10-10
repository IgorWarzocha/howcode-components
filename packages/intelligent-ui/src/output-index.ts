import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { OutputChange, OutputMetadata, OutputSync } from '@howaboua/howcode-sdk/outputs'

type Index = { cursor: number; entries: OutputChange[] }
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function decodeMetadata(value: unknown): OutputMetadata {
  if (
    !record(value) ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    typeof value.kind !== 'string' ||
    typeof value.conversationId !== 'string' ||
    typeof value.revision !== 'number' ||
    !Number.isSafeInteger(value.revision) ||
    !record(value.path) ||
    typeof value.path.value !== 'string' ||
    value.path.kind !== 'directory'
  )
    throw new Error('Invalid visualiser output metadata.')
  return {
    id: value.id,
    name: value.name,
    updatedAt: value.updatedAt,
    kind: value.kind,
    conversationId: value.conversationId,
    revision: value.revision,
    path: { value: value.path.value, kind: 'directory' },
  }
}
function decodeChange(value: unknown): OutputChange {
  if (
    !record(value) ||
    typeof value.id !== 'string' ||
    typeof value.sequence !== 'number' ||
    !Number.isSafeInteger(value.sequence) ||
    value.sequence < 1
  )
    throw new Error('Invalid visualiser output index entry.')
  const metadata = value.metadata === null ? null : decodeMetadata(value.metadata)
  if (metadata && metadata.id !== value.id) throw new Error('Output index identity mismatch.')
  return { id: value.id, sequence: value.sequence, metadata }
}
function decode(value: unknown): Index {
  if (
    !record(value) ||
    typeof value.cursor !== 'number' ||
    !Number.isSafeInteger(value.cursor) ||
    value.cursor < 0 ||
    !Array.isArray(value.entries)
  )
    throw new Error('Invalid visualiser output index.')
  const entries = value.entries.map(decodeChange)
  const cursor = value.cursor
  if (entries.some((entry) => entry.sequence > cursor))
    throw new Error('Output index sequence exceeds its cursor.')
  if (new Set(entries.map((entry) => entry.id)).size !== entries.length)
    throw new Error('Duplicate output index identity.')
  return { cursor, entries }
}
async function optionalFile(path: string) {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null
    throw error
  }
}

/** Dirty markers make cross-file interruption recoverable without rescanning each launch. */
export function createOutputIndex(root: string, discover: () => Promise<OutputMetadata[]>) {
  const path = join(root, '.outputs.json')
  const dirty = join(root, '.outputs-dirty')
  let index: Index | undefined
  async function persist(next: Index) {
    await writeFile(`${path}.tmp`, JSON.stringify(next))
    await rename(`${path}.tmp`, path)
    await rm(dirty, { force: true })
    index = next
  }
  async function recover(previous: Index): Promise<Index> {
    const discovered = await discover()
    const current = new Map(discovered.map((metadata) => [metadata.id, metadata]))
    const entries = new Map(previous.entries.map((entry) => [entry.id, entry]))
    let cursor = previous.cursor
    for (const id of new Set([...entries.keys(), ...current.keys()])) {
      entries.set(id, { id, sequence: ++cursor, metadata: current.get(id) ?? null })
    }
    return { cursor, entries: [...entries.values()] }
  }
  async function load() {
    if (index) return index
    await mkdir(root, { recursive: true })
    const raw = await optionalFile(path)
    const previous = raw === null ? null : decode(JSON.parse(raw))
    const interrupted = (await optionalFile(dirty)) !== null
    const next =
      previous === null || interrupted
        ? await recover(previous ?? { cursor: 0, entries: [] })
        : previous
    if (previous === null || interrupted) await persist(next)
    else index = next
    return next
  }
  return {
    async deleted(id: string) {
      return (await load()).entries.some((entry) => entry.id === id && entry.metadata === null)
    },
    async begin() {
      await load()
      await writeFile(dirty, '')
    },
    async commit(id: string, metadata: OutputMetadata | null) {
      const current = await load()
      const change = { id, sequence: current.cursor + 1, metadata }
      await persist({
        cursor: change.sequence,
        entries: [...current.entries.filter((entry) => entry.id !== id), change],
      })
    },
    async sync(cursor: number): Promise<OutputSync> {
      const current = await load()
      if (!Number.isSafeInteger(cursor) || cursor < 0 || cursor > current.cursor)
        throw new Error('Invalid visualiser output cursor.')
      return {
        cursor: current.cursor,
        changes: current.entries.filter((entry) => entry.sequence > cursor),
      }
    },
    invalidate() {
      index = undefined
    },
  }
}
