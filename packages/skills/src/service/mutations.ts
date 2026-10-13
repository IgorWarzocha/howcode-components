import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { PiSkillMutationResult } from '../contracts.js'
import { downloadSkillApi } from './api.js'
import type { SkillDownloadApiFile } from './api-schema.js'
import { listConfiguredPiSkills } from './configured-skills.js'
import {
  isPathWithinRoot,
  isPathWithinRootDescendant,
  isValidSkillSlug,
  pathExists,
  type SkillsPaths,
} from './paths.js'
import { parseSkillSource } from './source.js'

type DownloadedSkillTarget = {
  targetFilePath: string
  contents: string
}

function getDownloadedSkillTargets(targetDirPath: string, files: SkillDownloadApiFile[]) {
  const targets: DownloadedSkillTarget[] = []

  for (const file of files) {
    if (typeof file.path !== 'string' || typeof file.contents !== 'string') {
      continue
    }

    const targetFilePath = path.resolve(targetDirPath, file.path)
    if (!isPathWithinRoot(targetFilePath, targetDirPath)) {
      throw new Error('Downloaded skill contains an invalid file path.')
    }

    targets.push({
      targetFilePath,
      contents: file.contents,
    })
  }

  return targets
}

async function writeDownloadedSkill(targetDirPath: string, targets: DownloadedSkillTarget[]) {
  await mkdir(targetDirPath, { recursive: true })

  for (const target of targets) {
    await mkdir(path.dirname(target.targetFilePath), { recursive: true })
    await writeFile(target.targetFilePath, target.contents, 'utf8')
  }
}

export function createSkillMutations(paths: SkillsPaths) {
  function getInstallTargetRootPath(request: {
    local?: boolean | undefined
    directoryPath?: string | undefined | null | undefined
    chat?: boolean | undefined
  }) {
    if (request.chat) return paths.getActiveChatSkillsRoot()
    return request.local
      ? paths.getActiveDirectorySkillsRoot(request.directoryPath)
      : paths.getActiveGlobalSkillsRoot()
  }

  async function replaceSkillDirectoryWithDownload(
    targetRootPath: string,
    slug: string,
    files: SkillDownloadApiFile[],
  ) {
    const targetDirPath = path.resolve(targetRootPath, slug)
    if (!isPathWithinRoot(targetDirPath, targetRootPath)) {
      throw new Error('That skill resolves outside the skills directory.')
    }

    if (await pathExists(targetDirPath)) {
      throw new Error(`A skill already exists at ${slug}. Remove or rename it first.`)
    }

    await mkdir(targetRootPath, { recursive: true })
    const temporaryTargetDirPath = await mkdtemp(path.join(targetRootPath, `.tmp-${slug}-`))

    try {
      const targets = getDownloadedSkillTargets(temporaryTargetDirPath, files)
      if (targets.length === 0) {
        throw new Error('Could not download that skill.')
      }

      await writeDownloadedSkill(temporaryTargetDirPath, targets)
      await rename(temporaryTargetDirPath, targetDirPath)
    } catch (error) {
      await rm(temporaryTargetDirPath, { recursive: true, force: true })
      throw error
    }
  }

  async function installPiSkill(request: {
    source: string
    local?: boolean | undefined
    directoryPath?: string | undefined | null | undefined
    chat?: boolean | undefined
  }): Promise<PiSkillMutationResult> {
    const parsedSource = parseSkillSource(request.source)
    if (!parsedSource) {
      throw new Error(
        'Enter a skill source like owner/repo@skill or https://skills.sh/owner/repo/skill.',
      )
    }

    const download = await downloadSkillApi(parsedSource.repo, parsedSource.slug)
    const files = Array.isArray(download.files) ? download.files : []

    if (files.length === 0) {
      throw new Error('Could not download that skill.')
    }

    const targetRootPath = getInstallTargetRootPath(request)
    if (!targetRootPath) {
      throw new Error('Select a folder before installing a folder-scoped skill.')
    }

    if (!isValidSkillSlug(parsedSource.slug)) {
      throw new Error('That skill has an invalid slug.')
    }

    await replaceSkillDirectoryWithDownload(targetRootPath, parsedSource.slug, files)

    return {
      source: request.source,
      normalizedSource: parsedSource.normalizedSource,
      configuredSkills: await listConfiguredPiSkills(paths, {
        directoryPath: request.directoryPath ?? null,
        chat: request.chat,
      }),
    }
  }

  async function removePiSkill(request: {
    installedPath: string
    directoryPath?: string | undefined | null | undefined
    chat?: boolean | undefined
  }): Promise<PiSkillMutationResult> {
    const globalRootPaths = paths.getGlobalSkillsDirs()
    const directoryRootPaths = paths.getDirectorySkillsDirs(request.directoryPath)
    const chatRootPaths = paths.getChatSkillsDirs()
    const installedPath = resolveRemovableSkillPath(request.installedPath, [
      ...globalRootPaths,
      ...directoryRootPaths,
      ...chatRootPaths,
    ])

    const isGlobalSkill = globalRootPaths.some((rootPath) =>
      isPathWithinRootDescendant(installedPath, rootPath),
    )
    const isDirectorySkill = directoryRootPaths.some((rootPath) =>
      isPathWithinRootDescendant(installedPath, rootPath),
    )
    const isChatSkill = chatRootPaths.some((rootPath) =>
      isPathWithinRootDescendant(installedPath, rootPath),
    )

    if (!(isGlobalSkill || isDirectorySkill || isChatSkill)) {
      throw new Error('That skill cannot be removed from here.')
    }

    await rm(installedPath, { recursive: true, force: true })

    return {
      source: installedPath,
      normalizedSource: installedPath,
      configuredSkills: await listConfiguredPiSkills(paths, {
        directoryPath: request.directoryPath ?? null,
        chat: request.chat,
      }),
    }
  }

  function resolveRemovableSkillPath(installedPath: string, allowedRoots: string[]) {
    const resolvedPath = path.resolve(installedPath)
    if (!allowedRoots.some((rootPath) => isPathWithinRootDescendant(resolvedPath, rootPath))) {
      throw new Error('That skill cannot be removed from here.')
    }
    return resolvedPath
  }

  return { installPiSkill, removePiSkill }
}
