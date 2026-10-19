import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Bot, decodeBot } from './contracts.js'
import { decodeResident, type Resident } from './resident-contracts.js'

export function botStorage(dataDirectory: string) {
  const directory = join(dataDirectory, 'bots')
  const path = join(directory, 'identities.json')
  let loaded: Bot[] | undefined
  let loading: Promise<Bot[]> | undefined
  async function readSnapshot() {
    try {
      const value: unknown = JSON.parse(await readFile(path, 'utf8'))
      if (!Array.isArray(value)) throw new Error('Invalid bot identity snapshot.')
      const snapshot = value.map(decodeBot)
      if (new Set(snapshot.map((bot) => bot.workspaceId)).size !== snapshot.length)
        throw new Error('Duplicate workspace bots.')
      loaded = snapshot
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
      loaded = []
    }
    return loaded
  }
  function load(): Promise<Bot[]> {
    if (loaded) return Promise.resolve(loaded)
    if (!loading)
      loading = readSnapshot().catch((error: unknown) => {
        loading = undefined
        throw error
      })
    return loading
  }
  return {
    load,
    async save(bot: Bot) {
      const next = (await load()).filter((item) => item.workspaceId !== bot.workspaceId).concat(bot)
      await mkdir(directory, { recursive: true })
      await writeFile(`${path}.tmp`, JSON.stringify(next), { mode: 0o600 })
      await rename(`${path}.tmp`, path)
      loaded = next
    },
  }
}

/** Installation identity and chat bindings only; Notes and Board own their content. */
export function residentStorage(dataDirectory: string) {
  const directory = join(dataDirectory, 'bots')
  const path = join(directory, 'resident.json')
  let loaded: Resident | null | undefined
  let loading: Promise<Resident | null> | undefined
  async function readSnapshot() {
    try {
      loaded = decodeResident(JSON.parse(await readFile(path, 'utf8')))
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
      loaded = null
    }
    return loaded
  }
  function load(): Promise<Resident | null> {
    if (loaded !== undefined) return Promise.resolve(loaded)
    if (!loading)
      loading = readSnapshot().catch((error: unknown) => {
        loading = undefined
        throw error
      })
    return loading
  }
  return {
    load,
    async save(resident: Resident) {
      await mkdir(directory, { recursive: true })
      await writeFile(`${path}.tmp`, JSON.stringify(resident), { mode: 0o600 })
      await rename(`${path}.tmp`, path)
      loaded = resident
    },
  }
}
