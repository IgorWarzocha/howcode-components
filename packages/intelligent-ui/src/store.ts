import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { OutputMetadata } from '@howaboua/howcode-sdk/outputs'
import type { Document } from './contracts.js'
import { decodeDocument } from './document-codec.js'
import { createOutputIndex } from './output-index.js'

const localId = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/
const revisionName = /^[1-9]\d*$/
function missingFile(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}
function legacyWorkingRevision(current: Document, revision: number): Document | null {
  // Legacy source files lack historical themes/diagnostics. Only the recorded
  // working snapshot retains the exact source and palette needed for a preview.
  const working = current.working
  if (!working || working.revision !== revision) return null
  return { ...current, revision, source: working.source, theme: working.theme, diagnostics: [] }
}
export function qualifiedId(conversationId: string, turnId: string, id: string) {
  if (!localId.test(id))
    throw new Error('Local id must use 1 to 80 letters, digits, hyphens or underscores.')
  return `visualise:${encodeURIComponent(conversationId)}:${encodeURIComponent(turnId)}:${id}`
}

export function createStore(root: string) {
  const deletingRoot = join(root, '.deleting')
  const directory = (ref: string) => {
    if (!ref.startsWith('visualise:') || ref.length > 500)
      throw new Error('Invalid qualified visualise id.')
    return join(root, Buffer.from(ref).toString('base64url'))
  }
  async function read(ref: string): Promise<Document | null> {
    try {
      const value: unknown = JSON.parse(
        await readFile(join(directory(ref), 'document.json'), 'utf8'),
      )
      return decodeDocument(value, ref)
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null
      throw error
    }
  }
  const metadata = (document: Document, updatedAt: string): OutputMetadata => ({
    id: document.ref,
    name: document.name,
    kind: 'Applet',
    conversationId: document.conversationId,
    revision: document.revision,
    updatedAt,
    path: { value: directory(document.ref), kind: 'directory' },
  })
  const index = createOutputIndex(root, async () => {
    // These are interrupted, explicitly requested removals, not retained backups.
    await mkdir(deletingRoot, { recursive: true })
    for (const entry of await readdir(deletingRoot))
      await rm(join(deletingRoot, entry), { recursive: true })
    const documents: OutputMetadata[] = []
    for (const entry of await readdir(root)) {
      const ref = Buffer.from(entry, 'base64url').toString()
      if (!ref.startsWith('visualise:')) continue
      const document = await read(ref)
      if (document)
        documents.push(
          metadata(
            document,
            (await stat(join(directory(ref), 'document.json'))).mtime.toISOString(),
          ),
        )
    }
    return documents
  })
  async function save(document: Document) {
    if (await index.deleted(document.ref))
      throw new Error('This applet was deleted. Create a new local id.')
    await index.begin()
    try {
      const path = directory(document.ref)
      const revision = join(path, 'revisions', String(document.revision))
      await mkdir(revision, { recursive: true })
      await Promise.all(
        Object.entries(document.source).map(([file, source]) =>
          writeFile(
            join(
              revision,
              file === 'html' ? 'index.html' : file === 'css' ? 'style.css' : 'script.js',
            ),
            source,
          ),
        ),
      )
      await writeFile(join(revision, 'document.tmp'), JSON.stringify(document))
      await rename(join(revision, 'document.tmp'), join(revision, 'document.json'))
      await writeFile(join(path, 'document.tmp'), JSON.stringify(document))
      await rename(join(path, 'document.tmp'), join(path, 'document.json'))
      await index.commit(document.ref, metadata(document, new Date().toISOString()))
    } catch (error) {
      index.invalidate()
      throw error
    }
  }
  async function freeze(conversationId: string, exceptTurn?: string) {
    const frozen: Document[] = []
    await mkdir(root, { recursive: true })
    for (const entry of await readdir(root)) {
      const ref = Buffer.from(entry, 'base64url').toString()
      if (!ref.startsWith('visualise:')) continue
      const document = await read(ref)
      if (
        document &&
        !document.frozen &&
        document.conversationId === conversationId &&
        document.turnId !== exceptTurn
      ) {
        const attachment = { ...document, frozen: true }
        await save(attachment)
        frozen.push(attachment)
      }
    }
    return frozen
  }
  const linksDirectory = join(root, '.turn-attachments')
  const linksPath = (conversationId: string, turnId: string) =>
    join(
      linksDirectory,
      `${Buffer.from(JSON.stringify([conversationId, turnId])).toString('base64url')}.json`,
    )
  async function readLinks(conversationId: string, turnId: string): Promise<string[]> {
    try {
      const value: unknown = JSON.parse(await readFile(linksPath(conversationId, turnId), 'utf8'))
      if (
        !(
          Array.isArray(value) &&
          value.every((ref: unknown) => typeof ref === 'string' && ref.startsWith('visualise:'))
        )
      )
        throw new Error('Invalid persisted turn attachments.')
      return value
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return []
      throw error
    }
  }
  async function attach(conversationId: string, turnId: string, ref: string) {
    const refs = new Set(await readLinks(conversationId, turnId))
    refs.add(ref)
    await mkdir(linksDirectory, { recursive: true })
    const path = linksPath(conversationId, turnId)
    await writeFile(`${path}.tmp`, JSON.stringify([...refs]))
    await rename(`${path}.tmp`, path)
  }
  async function attachments(conversationId: string, turnId: string) {
    const refs = new Set(await readLinks(conversationId, turnId))
    const prefix = `visualise:${encodeURIComponent(conversationId)}:${encodeURIComponent(turnId)}:`
    await mkdir(root, { recursive: true })
    for (const entry of await readdir(root)) {
      const ref = Buffer.from(entry, 'base64url').toString()
      if (!ref.startsWith(prefix)) continue
      const document = await read(ref)
      if (document?.conversationId === conversationId && document.turnId === turnId) refs.add(ref)
    }
    return [...refs].sort()
  }
  async function revisions(ref: string) {
    const document = await read(ref)
    if (!document) throw new Error('Applet was deleted or is unavailable.')
    const entries = await readdir(join(directory(ref), 'revisions'))
    return Promise.all(
      entries
        .filter((entry) => revisionName.test(entry))
        .map(async (entry) => {
          const historical = await readRevision(ref, Number(entry))
          return {
            revision: Number(entry),
            preview:
              historical?.working?.revision === Number(entry)
                ? ('available' as const)
                : ('unavailable' as const),
          }
        }),
    )
  }
  async function readRevision(ref: string, revision: number): Promise<Document | null> {
    if (!Number.isSafeInteger(revision) || revision < 1) throw new Error('Invalid revision.')
    const current = await read(ref)
    if (!current) return null
    if (current.revision === revision) return current
    try {
      const historical = decodeDocument(
        JSON.parse(
          await readFile(
            join(directory(ref), 'revisions', String(revision), 'document.json'),
            'utf8',
          ),
        ),
        ref,
      )
      if (historical.revision !== revision) throw new Error('Persisted revision identity mismatch.')
      return historical
    } catch (error) {
      if (!missingFile(error)) throw error
      return legacyWorkingRevision(current, revision)
    }
  }
  async function prune(document: Document) {
    const path = directory(document.ref)
    const revisionRoot = join(path, 'revisions')
    // Remove embedded older working source before pruning its files.
    if (document.working && document.working.revision !== document.revision) document.working = null
    await writeFile(join(path, 'document.tmp'), JSON.stringify(document))
    await rename(join(path, 'document.tmp'), join(path, 'document.json'))
    const snapshot = join(revisionRoot, String(document.revision), 'document.json')
    await writeFile(`${snapshot}.tmp`, JSON.stringify(document))
    await rename(`${snapshot}.tmp`, snapshot)
    for (const entry of await readdir(revisionRoot)) {
      if (revisionName.test(entry) && Number(entry) !== document.revision)
        await rm(join(revisionRoot, entry), { recursive: true })
    }
  }
  async function lifecycle(ref: string, operation: 'remove' | 'keepLatest') {
    // Recovery completes already-requested physical removals before deciding whether to retry.
    if (await index.deleted(ref)) {
      if (operation === 'remove') return
      throw new Error('Applet was deleted.')
    }
    const document = await read(ref)
    if (!document) throw new Error('Applet was deleted or is unavailable.')
    if (!document.frozen)
      throw new Error('Applet is still a draft. Wait until its author turn ends.')
    // Preserve producing and explicit rendering references independently of content storage.
    await attach(document.conversationId, document.turnId, ref)
    await index.begin()
    try {
      if (operation === 'remove') {
        await mkdir(deletingRoot, { recursive: true })
        const pending = join(deletingRoot, Buffer.from(ref).toString('base64url'))
        await rename(directory(ref), pending)
        await rm(pending, { recursive: true })
        await index.commit(ref, null)
      } else {
        await prune(document)
        await index.commit(ref, metadata(document, new Date().toISOString()))
      }
    } catch (error) {
      index.invalidate()
      throw error
    }
  }
  return {
    read,
    save,
    freeze,
    attach,
    attachments,
    readRevision,
    revisions,
    sync: index.sync,
    remove: (ref: string) => lifecycle(ref, 'remove'),
    keepLatest: (ref: string) => lifecycle(ref, 'keepLatest'),
  }
}
