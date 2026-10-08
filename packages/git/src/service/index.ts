import { createServiceWork } from '@howaboua/howcode-sdk/node/service-work'
import type { DirectoryDiffStreamEvent, GitOpsMode } from '../contracts.js'
import type { GitService } from './contracts.js'
import { disposeDirectoryDiffStreams } from './directory-git/commit-context.js'
import * as git from './directory-git.js'
import { disposeWorkspaceOperations } from './keyed-workspace-operations.js'

export type GitServiceHost = {
  getDirectoryGitOpsMode: (directoryId: string) => GitOpsMode | null
  emitDiffEvent: (event: { type: 'directory-diff-stream'; event: DirectoryDiffStreamEvent }) => void
}

export function createGitService(host: GitServiceHost) {
  const work = createServiceWork('Git')
  const run = work.run
  let disposal: Promise<void> | undefined
  const service: GitService = {
    loadDirectoryGitState: (id) =>
      run(() => git.loadDirectoryGitState(id, host.getDirectoryGitOpsMode(id))),
    startDirectoryDiffStream: (...args) =>
      run(() => git.startDirectoryDiffStream(host.emitDiffEvent, ...args)),
    cancelDirectoryDiffStream: (id) => run(() => git.cancelDirectoryDiffStream(id)),
    loadDirectoryDiffStats: (...args) => run(() => git.loadDirectoryDiffStats(...args)),
    loadDirectoryDiffImagePreview: (request) =>
      run(() => git.loadDirectoryDiffImagePreview(request)),
    loadDirectoryDiffFileContents: (request) =>
      run(() => git.loadDirectoryDiffFileContents(request)),
    captureDirectoryDiffBaseline: (id) => run(() => git.captureDirectoryDiffBaseline(id)),
    listDirectoryCommits: (...args) => run(() => git.listDirectoryCommits(...args)),
  }
  return {
    service,
    run,
    dispose() {
      disposal ??= (async () => {
        await work.stop()
        await disposeDirectoryDiffStreams()
        await disposeWorkspaceOperations()
      })()
      return disposal
    },
  }
}

export { getActiveBranch, getOriginUrl, isGitRepository } from './directory-git/directory-state.js'
export {
  formatGitCommandError,
  getNonInteractiveGitEnv,
  runGitWithOptions,
} from './directory-git/git-runner.js'
export {
  captureGitCommonDirectoryIdentity,
  captureGitRepositoryIdentity,
  loadGitRepositoryIdentity,
} from './directory-git/repository-identity.js'
export { type GitWorktreeEntry, loadGitWorktrees } from './directory-git/worktrees.js'
export {
  createDirectoryWorktree,
  getMainWorktreePath,
  initializeDirectoryGit,
  mergeDirectoryBranch,
  pruneDirectoryBranch,
  removeDirectoryWorktree,
} from './directory-git.js'
export { withRootGitMutation } from './directory-worktrees/root-git-mutation-gate.js'
