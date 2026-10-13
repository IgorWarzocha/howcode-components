import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { OutputChange, OutputMetadata } from '@howaboua/howcode-sdk/outputs'
import { type Artifact, decodeArtifact, object } from './contracts.js'

type State = {
  cursor: number
  records: Artifact[][]
  deleted: { id: string; sequence: number }[]
  sequences: Record<string, number>
}
const empty = (): State => ({ cursor: 0, records: [], deleted: [], sequences: {} })
function sequence(input: unknown) {
  if (typeof input !== 'number' || !Number.isSafeInteger(input) || input < 0)
    throw new Error('Invalid React artifact checkpoint sequence.')
  return input
}
function decodeState(input: unknown): State {
  const value = object(input)
  if (!(Array.isArray(value.records) && Array.isArray(value.deleted)))
    throw new Error('Invalid React artifact checkpoint.')
  const records = value.records.map((record: unknown) => {
    if (!Array.isArray(record) || record.length === 0) throw new Error('Invalid artifact history.')
    const snapshots = record.map(decodeArtifact)
    const first = snapshots[0]
    if (
      !first ||
      snapshots.some(
        (snapshot, index) =>
          snapshot.slug !== first.slug ||
          snapshot.conversationId !== first.conversationId ||
          (index > 0 && snapshot.version <= (snapshots[index - 1]?.version ?? 0)),
      )
    )
      throw new Error('Inconsistent React artifact history.')
    return snapshots
  })
  const deleted = value.deleted.map((entry: unknown) => {
    const deletion = object(entry)
    if (typeof deletion.id !== 'string') throw new Error('Invalid artifact tombstone.')
    return { id: deletion.id, sequence: sequence(deletion.sequence) }
  })
  const sequences = Object.fromEntries(
    Object.entries(object(value.sequences)).map(([id, number]) => [id, sequence(number)]),
  )
  const cursor = sequence(value.cursor)
  const ids = records.map((record) => record[0]?.slug)
  if (
    new Set(ids).size !== ids.length ||
    deleted.some((entry) => ids.includes(entry.id) || entry.sequence > cursor) ||
    ids.some((id) => !id || sequences[id] === undefined || (sequences[id] ?? 0) > cursor)
  )
    throw new Error('Inconsistent React artifact checkpoint.')
  return { cursor, records, deleted, sequences }
}

/** Service queue is the sole writer; one atomic checkpoint commits source and versions together. */
export function createStore(root: string) {
  const path = join(root, 'artifacts.json')
  let state: State | null = null
  async function load() {
    if (state) return state
    try {
      state = decodeState(JSON.parse(await readFile(path, 'utf8')))
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
      state = empty()
    }
    return state
  }
  async function commit(next: State) {
    await mkdir(root, { recursive: true })
    await writeFile(`${path}.tmp`, JSON.stringify(next))
    await rename(`${path}.tmp`, path)
    state = next
  }
  async function list(conversationId?: string) {
    return (await load()).records
      .flatMap((snapshots) => {
        const latest = snapshots.at(-1)
        return latest && (!conversationId || latest.conversationId === conversationId)
          ? [latest]
          : []
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }
  async function history(id: string) {
    return (await load()).records.find((record) => record[0]?.slug === id) ?? []
  }
  async function read(id: string, revision?: number) {
    const records = await history(id)
    return (
      (revision === undefined
        ? records.at(-1)
        : records.find((record) => record.version === revision)) ?? null
    )
  }
  const metadata = (artifact: Artifact): OutputMetadata => ({
    id: artifact.slug,
    name: artifact.slug,
    kind: 'React',
    conversationId: artifact.conversationId,
    revision: artifact.version,
    updatedAt: artifact.updatedAt,
    path: { value: path, kind: 'file' },
  })
  async function save(artifact: Artifact) {
    const current = await load()
    if (current.deleted.some((entry) => entry.id === artifact.slug))
      throw new Error('Artifact was deleted; choose another slug.')
    const previous = await history(artifact.slug)
    const latest = previous.at(-1)
    if ((latest?.version ?? 0) + 1 !== artifact.version)
      throw new Error('Artifact version conflict.')
    const cursor = current.cursor + 1
    await commit({
      ...current,
      cursor,
      records: [
        ...current.records.filter((record) => record[0]?.slug !== artifact.slug),
        [...previous, artifact],
      ],
      sequences: { ...current.sequences, [artifact.slug]: cursor },
    })
  }
  async function lifecycle(id: string, remove: boolean) {
    const current = await load()
    const latest = await read(id)
    if (!latest) {
      if (remove && current.deleted.some((entry) => entry.id === id)) return
      throw new Error('Artifact not found.')
    }
    const cursor = current.cursor + 1
    const records = current.records.filter((record) => record[0]?.slug !== id)
    await commit({
      ...current,
      cursor,
      records: remove ? records : [...records, [latest]],
      deleted: remove ? [...current.deleted, { id, sequence: cursor }] : current.deleted,
      sequences: { ...current.sequences, [id]: cursor },
    })
  }
  async function sync(cursor: number) {
    const current = await load()
    if (!Number.isSafeInteger(cursor) || cursor < 0 || cursor > current.cursor)
      throw new Error('Invalid output cursor.')
    const changes: OutputChange[] = (await list()).map((artifact) => ({
      sequence: current.sequences[artifact.slug] ?? 0,
      id: artifact.slug,
      metadata: metadata(artifact),
    }))
    changes.push(...current.deleted.map((entry) => ({ ...entry, metadata: null })))
    return {
      cursor: current.cursor,
      changes: changes
        .filter((entry) => entry.sequence > cursor)
        .sort((a, b) => a.sequence - b.sequence),
    }
  }
  async function deleteConversations(ids: readonly string[]) {
    const current = await load()
    const deleting = (await list()).filter((artifact) => ids.includes(artifact.conversationId))
    if (deleting.length === 0) return []
    const deletedIds = new Set(deleting.map((artifact) => artifact.slug))
    let cursor = current.cursor
    const tombstones = deleting.map((artifact) => ({ id: artifact.slug, sequence: ++cursor }))
    await commit({
      ...current,
      cursor,
      records: current.records.filter((snapshots) => !deletedIds.has(snapshots[0]?.slug ?? '')),
      deleted: [...current.deleted, ...tombstones],
      sequences: {
        ...current.sequences,
        ...Object.fromEntries(tombstones.map((entry) => [entry.id, entry.sequence])),
      },
    })
    return deleting
  }
  return {
    list,
    history,
    read,
    save,
    sync,
    deleteConversations,
    remove: (id: string) => lifecycle(id, true),
    keepLatest: (id: string) => lifecycle(id, false),
  }
}
