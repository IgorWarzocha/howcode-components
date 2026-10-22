import { stat } from 'node:fs/promises'
import path from 'node:path'
import type { SkillsPathsHost } from '@howaboua/howcode-sdk/skills-host'
import type { SkillsScanSource } from '../contracts.js'
import { createSkillsPreferences } from './preferences.js'

export type { SkillsPathsHost } from '@howaboua/howcode-sdk/skills-host'

export async function pathExists(targetPath: string) {
  try {
    await stat(targetPath)
    return true
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      (error.code === 'ENOENT' || error.code === 'ENOTDIR')
    )
      return false
    throw error
  }
}

export type SkillsPaths = ReturnType<typeof createSkillsPaths>

function resolveSourcePath(
  source: ReturnType<SkillsPathsHost['sources']>[number],
  directoryPath?: string | null,
): SkillsScanSource {
  if (source.scope === 'user') {
    if (!path.isAbsolute(source.path))
      throw new Error(`Skill user root must be absolute: ${source.id}`)
    return { ...source, path: path.resolve(source.path), projectRelativePath: null }
  }
  if (path.isAbsolute(source.path) || !source.path.trim())
    throw new Error(`Skill directory root must be relative: ${source.id}`)
  if (!directoryPath?.trim()) return { ...source, path: null, projectRelativePath: source.path }
  const root = path.resolve(directoryPath)
  const resolved = path.resolve(root, source.path)
  if (!isPathWithinRootDescendant(resolved, root))
    throw new Error(`Skill directory root must stay inside its folder: ${source.id}`)
  return { ...source, path: resolved, projectRelativePath: source.path }
}

export function createSkillsPaths(host: SkillsPathsHost) {
  const preferences = createSkillsPreferences(host)

  function sources(directoryPath?: string | null): SkillsScanSource[] {
    const ids = new Set<string>()
    return host.sources().map((source) => {
      if (ids.has(source.id)) throw new Error(`Duplicate skill source: ${source.id}`)
      ids.add(source.id)
      return resolveSourcePath(source, directoryPath)
    })
  }

  function getScanRoots(directoryPath?: string | null) {
    const selected = new Set(preferences.read().scanSourceIds)
    return sources(directoryPath).filter(
      (source): source is SkillsScanSource & { path: string } =>
        selected.has(source.id) && source.path !== null,
    )
  }

  function getInstallRoot(scope: 'user' | 'directory', directoryPath?: string | null) {
    const id = preferences.read().installSourceIds[scope]
    return sources(directoryPath).find((source) => source.id === id)?.path ?? null
  }

  return {
    preferences,
    sources,
    getScanRoots,
    getInstallRoot,
  }
}

export function isValidSkillSlug(slug: string) {
  const trimmedSlug = slug.trim()

  return (
    trimmedSlug.length > 0 &&
    trimmedSlug !== '.' &&
    trimmedSlug !== '..' &&
    !trimmedSlug.includes('/') &&
    !trimmedSlug.includes('\\')
  )
}

export function isPathWithinRoot(candidatePath: string, rootPath: string) {
  const relativePath = path.relative(rootPath, candidatePath)
  return (
    relativePath.length === 0 || !(relativePath.startsWith('..') || path.isAbsolute(relativePath))
  )
}

export function isPathWithinRootDescendant(candidatePath: string, rootPath: string) {
  const relativePath = path.relative(rootPath, candidatePath)
  return relativePath.length > 0 && !relativePath.startsWith('..') && !path.isAbsolute(relativePath)
}
