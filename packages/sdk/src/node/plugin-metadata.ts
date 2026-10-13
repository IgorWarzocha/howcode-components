import { readFile, realpath, stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'

export type HowcodeMetadata = {
  renderer?: string
  host?: string
  service?: string
  navigation?: boolean
  durable: string[]
}
type Manifest = { name?: unknown; version?: unknown; dependencies?: unknown; howcode?: unknown }
const publicExportPattern = /^\.\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/u
const packageNamePattern = /^(?:@[a-zA-Z0-9_-]+\/)?[a-zA-Z0-9_.-]+$/u
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
export async function readPackageManifest(root: string): Promise<Manifest> {
  const value: unknown = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  if (!record(value)) throw new Error(`Invalid package.json: ${root}`)
  return value
}
function durableNames(value: unknown, manifest: Manifest, root: string): string[] {
  if (value === undefined) return []
  if (
    !(Array.isArray(value) && value.every((name) => typeof name === 'string')) ||
    new Set(value).size !== value.length
  )
    throw new Error(`Invalid howcode.durable: ${root}`)
  for (const name of value) {
    if (!record(manifest.dependencies) || typeof manifest.dependencies[name] !== 'string')
      throw new Error(`Linked Durable package ${name} must be an ordinary dependency of ${root}`)
  }
  return value
}
export function howcodeMetadata(manifest: Manifest, root: string): HowcodeMetadata | undefined {
  if (manifest.howcode === undefined) return undefined
  const value = manifest.howcode
  if (
    !record(value) ||
    Object.keys(value).some(
      (key) => !['renderer', 'host', 'service', 'durable', 'navigation'].includes(key),
    )
  )
    throw new Error(`Invalid howcode metadata: ${root}`)
  const result: HowcodeMetadata = { durable: durableNames(value.durable, manifest, root) }
  if (value.navigation !== undefined) {
    if (typeof value.navigation !== 'boolean' || (value.navigation && !value.renderer))
      throw new Error(`Invalid howcode.navigation: ${root}`)
    result.navigation = value.navigation
  }
  for (const key of ['renderer', 'host', 'service'] as const) {
    const entry = value[key]
    if (entry === undefined) continue
    if (typeof entry !== 'string' || !(entry === '.' || publicExportPattern.test(entry)))
      throw new Error(`Invalid howcode.${key} public export: ${root}`)
    result[key] = entry
  }
  return result
}
export async function resolvePackageRoot(name: string, from: string) {
  if (!packageNamePattern.test(name) || name === '.' || name === '..')
    throw new Error(`Invalid package name: ${name}`)
  const require = createRequire(join(from, 'package.json'))
  for (const directory of require.resolve.paths(name) ?? []) {
    const root = join(directory, name)
    try {
      if ((await stat(join(root, 'package.json'))).isFile()) return realpath(root)
    } catch (error) {
      if (
        !(
          error instanceof Error &&
          'code' in error &&
          (error.code === 'ENOENT' || error.code === 'ENOTDIR')
        )
      )
        throw error
    }
  }
  throw new Error(`Missing installed dependency ${name} from ${from}`)
}
export function publicEntrypoint(name: string, subpath: string) {
  return subpath === '.' ? name : `${name}/${subpath.slice(2)}`
}

/** Use the owner's actual dependency resolution, never another installation or Pi settings. */
export async function linkedDurablePackages(root: string) {
  const metadata = howcodeMetadata(await readPackageManifest(root), root)
  return Promise.all(
    (metadata?.durable ?? []).map(async (name) => {
      const dependencyRoot = await resolvePackageRoot(name, root)
      const manifest = await readPackageManifest(dependencyRoot)
      if (manifest.name !== name || typeof manifest.version !== 'string')
        throw new Error(`Invalid linked dependency identity: ${dependencyRoot}`)
      return { name, root: dependencyRoot, version: manifest.version }
    }),
  )
}
