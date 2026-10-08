import {
  type GitActionPayload,
  getDirectoryDiffBaselinePreference,
  getDirectoryDiffRenderModePreference,
  getDirectoryFileWriteRequest,
  getGitCommitMessage,
  getGitIncludeUnstaged,
  getGitIncludeUntracked,
  getGitOpsMode,
  getGitPreview,
  getGitPush,
  getGitRepoUrl,
} from '../action-payloads.js'
import type {
  DirectoryDiffBaseline,
  DirectoryDiffRenderMode,
  DirectoryFileWriteResult,
  GitOpsMode,
} from '../contracts.js'
import {
  commitDirectoryChanges,
  getDirectoryFileWriteError,
  getMainWorktreePath,
  initializeDirectoryGit,
  setDirectoryOrigin,
  switchDirectoryBranch,
  writeDirectoryTextFile,
} from './directory-git.js'
import { withRootGitMutation } from './directory-worktrees/root-git-mutation-gate.js'
import { generateGitCommitMessage } from './git-commit-message.js'
export type GitActionHost = {
  setDirectoryGitOpsMode: (id: string, mode: GitOpsMode | null) => unknown
  setDirectoryRepoOrigin: (id: string, origin: string | null) => unknown
  persistedConversationId: string | null
  saveDiffPreferences: (
    id: string,
    value: { baseline?: DirectoryDiffBaseline | null; renderMode?: DirectoryDiffRenderMode | null },
  ) => unknown
  completeCommitMessage: (prompt: string) => Promise<string | null>
}
export type GitActionResult = {
  error?: string | undefined
  didMutate?: boolean
  directoryId?: string
  fileWrite?: DirectoryFileWriteResult
  committed?: boolean | undefined
  previewed?: boolean | undefined
  pushed?: boolean | undefined
  pushFailed?: boolean | undefined
  message?: string | null | undefined
}
export type GitActionHandlerResult =
  | { handled: true; result?: GitActionResult | null | undefined }
  | { handled: false }
function handledAction(result?: GitActionResult | null | undefined): GitActionHandlerResult {
  return { handled: true, result }
}
function unhandledAction(): GitActionHandlerResult {
  return { handled: false }
}
function getDirectoryId(payload: GitActionPayload) {
  return typeof payload.directoryId === 'string' ? payload.directoryId : null
}
async function handleGitFileWriteAction(payload: GitActionPayload) {
  const request = getDirectoryFileWriteRequest(payload)
  if (!request) return handledAction({ error: 'Invalid project file write request.' })
  const fileWrite = await writeDirectoryTextFile(request)
  return fileWrite.kind === 'written'
    ? handledAction({ didMutate: true, directoryId: request.directoryId, fileWrite })
    : handledAction({ error: getDirectoryFileWriteError(fileWrite), fileWrite })
}
async function handleCommitWorkspaceAction(payload: GitActionPayload, peers: GitActionHost) {
  const directoryId = getDirectoryId(payload)
  if (!directoryId) return handledAction()

  return handledAction(
    await commitDirectoryChanges(directoryId, {
      includeUnstaged: getGitIncludeUnstaged(payload),
      includeUntracked: getGitIncludeUntracked(payload),
      message: getGitCommitMessage(payload),
      preview: getGitPreview(payload),
      push: getGitPush(payload),
      // AI commit messages are intentionally wired here: when Git Ops sends no explicit
      // message, commitDirectoryChanges calls this generator before falling back to defaults.
      generateMessage: (context) =>
        generateGitCommitMessage(context, (prompt) => peers.completeCommitMessage(prompt)),
    }),
  )
}

async function handleCommitOptionsWorkspaceAction(payload: GitActionPayload, peers: GitActionHost) {
  const directoryId = getDirectoryId(payload)
  if (!directoryId) return handledAction()

  const repoUrl = getGitRepoUrl(payload)
  const gitOpsMode = getGitOpsMode(payload)

  if (gitOpsMode === 'invalid') return handledAction({ error: 'Invalid GitOps mode.' })
  if (gitOpsMode !== undefined && repoUrl) {
    return handledAction({ error: 'GitOps mode and repository URL must be saved separately.' })
  }
  if (gitOpsMode !== undefined) {
    peers.setDirectoryGitOpsMode(directoryId, gitOpsMode)
    return handledAction()
  }
  if (repoUrl) {
    await setDirectoryOrigin(directoryId, repoUrl)
    peers.setDirectoryRepoOrigin(directoryId, repoUrl)
    return handledAction()
  }

  await initializeDirectoryGit(directoryId)
  peers.setDirectoryRepoOrigin(directoryId, null)
  return handledAction()
}

function handleDiffPreferencesWorkspaceAction(payload: GitActionPayload, peers: GitActionHost) {
  const conversationId = peers.persistedConversationId
  if (!conversationId) {
    return handledAction({ error: 'Diff preferences can only be saved for persisted sessions.' })
  }

  const baseline = getDirectoryDiffBaselinePreference(payload)
  const renderMode = getDirectoryDiffRenderModePreference(payload)
  if (baseline === 'invalid') return handledAction({ error: 'Invalid diff baseline.' })
  if (renderMode === 'invalid') return handledAction({ error: 'Invalid diff render mode.' })

  const saved = peers.saveDiffPreferences(conversationId, {
    ...(baseline === undefined ? {} : { baseline }),
    ...(renderMode === undefined ? {} : { renderMode }),
  })
  return saved
    ? handledAction()
    : handledAction({ error: 'Could not save diff preferences for this session.' })
}

export async function handleGitAction(
  action: string,
  payload: GitActionPayload,
  peers: GitActionHost,
): Promise<GitActionHandlerResult> {
  switch (action) {
    case 'git.commit':
      return handleCommitWorkspaceAction(payload, peers)
    case 'git.commit-options':
      return handleCommitOptionsWorkspaceAction(payload, peers)
    case 'git.diff-preferences':
      return handleDiffPreferencesWorkspaceAction(payload, peers)
    case 'git.write-file':
      return handleGitFileWriteAction(payload)
    case 'git.switch-branch': {
      const directoryId = getDirectoryId(payload)
      if (!directoryId) return handledAction()
      const rootDirectoryId = await getMainWorktreePath(directoryId)
      return handledAction(
        await withRootGitMutation(rootDirectoryId, () =>
          switchDirectoryBranch(directoryId, String(payload.value ?? '')),
        ),
      )
    }
    default:
      return unhandledAction()
  }
}
