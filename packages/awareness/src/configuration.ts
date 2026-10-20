import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type AwarenessConfig, decodeConfig } from './contracts.js'
import { normaliseRoot } from './folder-intent.js'

export function configuration(dataDirectory: string) {
  const path = join(dataDirectory, 'awareness.json')
  let loaded: Promise<AwarenessConfig> | undefined
  async function read(): Promise<AwarenessConfig> {
    try {
      const config = decodeConfig(JSON.parse(await readFile(path, 'utf8')))
      return { ...config, roots: config.roots.map(normaliseRoot) }
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
      return { version: 1, revision: 0, roots: [], comments: [] }
    }
  }
  function load() {
    loaded ??= read().catch((error: unknown) => {
      loaded = undefined
      throw error
    })
    return loaded
  }
  return {
    load,
    async save(next: AwarenessConfig) {
      const validated = decodeConfig(next)
      await mkdir(dataDirectory, { recursive: true })
      await writeFile(`${path}.tmp`, JSON.stringify(validated), { mode: 0o600 })
      await rename(`${path}.tmp`, path)
      loaded = Promise.resolve(validated)
      return validated
    },
  }
}
