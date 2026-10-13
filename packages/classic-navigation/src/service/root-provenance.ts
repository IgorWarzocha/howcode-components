import { resolveDirectoryIdentity } from '@howaboua/howcode-sdk/node/directory-identity'
import type { SidebarServiceHost } from '../service-contracts.js'
import { captureGitRepositoryIdentity, getMainWorktreePath } from './repository.js'

export async function recordRootGitProvenance(host: SidebarServiceHost, directoryId: string) {
  const repositoryIdentity = await captureGitRepositoryIdentity(directoryId)
  if (!repositoryIdentity) return

  const [directoryIdentity, mainWorktreePath] = await Promise.all([
    resolveDirectoryIdentity(directoryId),
    getMainWorktreePath(directoryId).catch(() => null),
  ])
  if (!mainWorktreePath) return

  const mainWorktreeIdentity = await resolveDirectoryIdentity(mainWorktreePath)
  if (
    directoryIdentity !== mainWorktreeIdentity ||
    repositoryIdentity.topLevelIdentity !== mainWorktreeIdentity
  ) {
    return
  }

  host.upsertDirectoryWorktree({
    cwd: directoryId,
    rootCwd: directoryId,
    branchName: null,
    gitCommonDirectoryIdentity: repositoryIdentity.commonDirectoryIdentity,
    isMain: true,
    source: 'howcode',
  })
}
