import { stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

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

export type SkillsPathsHost = {
  agentDirectory: () => string
  agentsSkillsPathsEnabled: () => boolean
}
export type SkillsPaths = ReturnType<typeof createSkillsPaths>
export function createSkillsPaths(host: SkillsPathsHost) {
  function getGlobalNativeSkillsDir() {
    return path.join(host.agentDirectory(), 'skills')
  }

  function getGlobalInteropSkillsDir() {
    return path.join(os.homedir(), '.agents', 'skills')
  }

  function getDirectoryNativeSkillsDir(directoryPath?: string | undefined | null | undefined) {
    if (!directoryPath?.trim()) {
      return null
    }

    return path.join(path.resolve(directoryPath), '.pi', 'skills')
  }

  function getDirectoryInteropSkillsDir(directoryPath?: string | undefined | null | undefined) {
    if (!directoryPath?.trim()) {
      return null
    }

    return path.join(path.resolve(directoryPath), '.agents', 'skills')
  }

  function getGlobalSkillsDirs() {
    return [getGlobalNativeSkillsDir(), getGlobalInteropSkillsDir()]
  }

  function getDirectorySkillsDirs(directoryPath?: string | undefined | null | undefined) {
    return [
      getDirectoryNativeSkillsDir(directoryPath),
      getDirectoryInteropSkillsDir(directoryPath),
    ].filter((skillsDirPath): skillsDirPath is string => Boolean(skillsDirPath))
  }

  function getActiveGlobalSkillsRoot() {
    return host.agentsSkillsPathsEnabled()
      ? getGlobalInteropSkillsDir()
      : getGlobalNativeSkillsDir()
  }

  function getActiveDirectorySkillsRoot(directoryPath?: string | undefined | null | undefined) {
    return host.agentsSkillsPathsEnabled()
      ? getDirectoryInteropSkillsDir(directoryPath)
      : getDirectoryNativeSkillsDir(directoryPath)
  }

  return {
    getGlobalSkillsDirs,
    getDirectorySkillsDirs,
    getActiveGlobalSkillsRoot,
    getActiveDirectorySkillsRoot,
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
