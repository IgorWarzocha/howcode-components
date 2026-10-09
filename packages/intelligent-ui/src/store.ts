import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Document } from './contracts.js'
import { decodeDocument } from './document-codec.js'

const localId = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/
export function qualifiedId(conversationId: string, turnId: string, id: string) {
  if (!localId.test(id))
    throw new Error('Local id must use 1 to 80 letters, digits, hyphens or underscores.')
  return `visualise:${encodeURIComponent(conversationId)}:${encodeURIComponent(turnId)}:${id}`
}

export function createStore(root: string) {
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
  async function save(document: Document) {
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
    await writeFile(join(path, 'document.tmp'), JSON.stringify(document))
    await rename(join(path, 'document.tmp'), join(path, 'document.json'))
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
  return { read, save, freeze, attach, attachments }
}
