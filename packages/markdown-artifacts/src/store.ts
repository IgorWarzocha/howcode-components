import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { OutputChange, OutputMetadata } from '@howaboua/howcode-sdk/outputs'
import * as Schema from 'effect/Schema'
import { type Artifact, ArtifactSchema } from './contracts.js'

const CheckpointSchema = Schema.Struct({
  cursor: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  records: Schema.Array(
    Schema.Struct({ current: ArtifactSchema, versions: Schema.Array(ArtifactSchema) }),
  ),
  changes: Schema.Array(
    Schema.Struct({
      sequence: Schema.Int,
      id: Schema.String,
      artifact: Schema.NullOr(ArtifactSchema),
    }),
  ),
})
type Checkpoint = typeof CheckpointSchema.Type
const slugPattern = /^[a-z0-9][a-z0-9-]{0,79}$/
export function createStore(root: string) {
  const path = join(root, 'artifacts.json')
  let state: Checkpoint | undefined
  async function load() {
    if (state) return state
    try {
      state = Schema.decodeUnknownSync(CheckpointSchema)(JSON.parse(await readFile(path, 'utf8')))
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
      state = { cursor: 0, records: [], changes: [] }
    }
    return state
  }
  const identity = (conversationId: string, slug: string) =>
    `${encodeURIComponent(conversationId)}:${slug}`
  function metadata(artifact: Artifact): OutputMetadata {
    return {
      id: identity(artifact.conversationId, artifact.slug),
      name: artifact.slug,
      kind: 'Markdown',
      conversationId: artifact.conversationId,
      revision: artifact.version,
      updatedAt: artifact.updatedAt,
      path: { value: path, kind: 'file' },
    }
  }
  async function commit(records: Checkpoint['records'], id: string, artifact: Artifact | null) {
    const previous = await load()
    const cursor = previous.cursor + 1
    const next = {
      records,
      cursor,
      changes: [
        ...previous.changes.filter((change) => change.id !== id),
        { sequence: cursor, id, artifact },
      ],
    }
    await mkdir(root, { recursive: true })
    await writeFile(`${path}.tmp`, JSON.stringify(next))
    await rename(`${path}.tmp`, path)
    state = next
  }
  async function read(conversationId: string, slug: string) {
    return (
      (await load()).records.find(
        (record) =>
          record.current.conversationId === conversationId && record.current.slug === slug,
      )?.current ?? null
    )
  }
  async function write(conversationId: string, slug: string, content: string, create: boolean) {
    if (!slugPattern.test(slug))
      throw new Error('Slug must use 1 to 80 lowercase letters, digits or hyphens.')
    const previous = await load()
    const current = await read(conversationId, slug)
    if (create && current) throw new Error(`Artifact already exists: ${slug}`)
    if (!(create || current)) throw new Error(`Artifact not found: ${slug}`)
    if (create && previous.changes.some((change) => change.id === identity(conversationId, slug)))
      throw new Error('This artifact was deleted. Choose a new slug.')
    const now = new Date().toISOString()
    const artifact: Artifact = {
      slug,
      conversationId,
      kind: 'markdown',
      content,
      version: (current?.version ?? 0) + 1,
      createdAt: current?.createdAt ?? now,
      updatedAt: now,
    }
    const oldRecord = previous.records.find((entry) => entry.current === current)
    const record = { current: artifact, versions: [...(oldRecord?.versions ?? []), artifact] }
    await commit(
      [...previous.records.filter((entry) => entry !== oldRecord), record],
      identity(conversationId, slug),
      artifact,
    )
    return artifact
  }
  async function versions(conversationId: string, slug: string) {
    return [
      ...((await load()).records.find(
        (record) =>
          record.current.conversationId === conversationId && record.current.slug === slug,
      )?.versions ?? []),
    ].reverse()
  }
  async function outputRecord(id: string) {
    const record = (await load()).records.find(
      (entry) => identity(entry.current.conversationId, entry.current.slug) === id,
    )
    if (!record) throw new Error('Markdown artifact is unavailable.')
    return record
  }
  return {
    read,
    write,
    versions,
    list: async (conversationId: string) =>
      (await load()).records
        .map((record) => record.current)
        .filter((artifact) => artifact.conversationId === conversationId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    async sync(cursor: number) {
      if (!Number.isSafeInteger(cursor) || cursor < 0) throw new Error('Invalid output cursor.')
      const checkpoint = await load()
      const changes: OutputChange[] = checkpoint.changes
        .filter((change) => change.sequence > cursor)
        .map((change) => ({
          sequence: change.sequence,
          id: change.id,
          metadata: change.artifact ? metadata(change.artifact) : null,
        }))
      return { cursor: checkpoint.cursor, changes }
    },
    async revisions(id: string) {
      return (await outputRecord(id)).versions.map((artifact) => ({
        revision: artifact.version,
        preview: 'available' as const,
      }))
    },
    async readOutput(id: string, revision?: number) {
      const record = await outputRecord(id)
      return revision === undefined
        ? record.current
        : (record.versions.find((artifact) => artifact.version === revision) ?? null)
    },
    async remove(id: string) {
      const record = await outputRecord(id)
      await commit(
        (await load()).records.filter((entry) => entry !== record),
        id,
        null,
      )
    },
    async keepLatest(id: string) {
      const record = await outputRecord(id)
      await commit(
        (await load()).records.map((entry) =>
          entry === record ? { current: entry.current, versions: [entry.current] } : entry,
        ),
        id,
        record.current,
      )
    },
  }
}
