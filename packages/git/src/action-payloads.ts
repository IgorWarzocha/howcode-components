import type {
  DirectoryDiffBaseline,
  DirectoryDiffRenderMode,
  DirectoryFileWriteRequest,
  GitOpsMode,
} from './contracts.js'
export type GitActionPayload = {
  directoryId?: unknown
  conversationId?: unknown
  filePath?: unknown
  fileContents?: unknown
  expectedRevision?: unknown
  message?: unknown
  includeUnstaged?: unknown
  includeUntracked?: unknown
  push?: unknown
  preview?: unknown
  repoUrl?: unknown
  gitOpsMode?: unknown
  diffBaseline?: unknown
  diffRenderMode?: unknown
  value?: unknown
}
export function getDirectoryFileWriteRequest(
  payload: GitActionPayload,
): DirectoryFileWriteRequest | null {
  if (
    typeof payload.directoryId !== 'string' ||
    typeof payload.filePath !== 'string' ||
    typeof payload.fileContents !== 'string' ||
    typeof payload.expectedRevision !== 'string' ||
    payload.directoryId.length === 0 ||
    payload.filePath.length === 0 ||
    payload.expectedRevision.length === 0
  ) {
    return null
  }

  return {
    directoryId: payload.directoryId,
    path: payload.filePath,
    contents: payload.fileContents,
    expectedRevision: payload.expectedRevision,
  }
}

export function getGitCommitMessage(payload: GitActionPayload) {
  const message = typeof payload.message === 'string' ? payload.message.trim() : ''
  return message.length > 0 ? message : null
}

export function getGitIncludeUnstaged(payload: GitActionPayload) {
  return typeof payload.includeUnstaged === 'boolean' ? payload.includeUnstaged : true
}

export function getGitIncludeUntracked(payload: GitActionPayload) {
  return typeof payload.includeUntracked === 'boolean' ? payload.includeUntracked : false
}

export function getGitPush(payload: GitActionPayload) {
  return typeof payload.push === 'boolean' ? payload.push : false
}

export function getGitPreview(payload: GitActionPayload) {
  return payload.preview === true
}

export function getGitRepoUrl(payload: GitActionPayload) {
  const repoUrl = typeof payload.repoUrl === 'string' ? payload.repoUrl.trim() : ''
  return repoUrl.length > 0 ? repoUrl : null
}

export function getGitOpsMode(
  payload: GitActionPayload,
): GitOpsMode | null | undefined | 'invalid' {
  if (!('gitOpsMode' in payload) || payload.gitOpsMode === undefined) {
    return undefined
  }

  if (payload.gitOpsMode === null) {
    return null
  }

  return payload.gitOpsMode === 'commit' || payload.gitOpsMode === 'commit-push'
    ? payload.gitOpsMode
    : 'invalid'
}

export function isDirectoryDiffBaseline(value: unknown): value is DirectoryDiffBaseline {
  if (!value || typeof value !== 'object') {
    return false
  }

  const baseline = value as { branchName?: unknown; kind?: unknown; rev?: unknown; sha?: unknown }
  switch (baseline.kind) {
    case 'head':
    case 'previous':
    case 'main-branch':
    case 'dev-branch':
      return true
    case 'parent-branch':
    case 'branch':
      return typeof baseline.branchName === 'string' && baseline.branchName.trim().length > 0
    case 'last-opened':
      return typeof baseline.rev === 'string' && baseline.rev.trim().length > 0
    case 'commit':
      return typeof baseline.sha === 'string' && baseline.sha.trim().length > 0
    default:
      return false
  }
}

export function getDirectoryDiffBaselinePreference(
  payload: GitActionPayload,
): DirectoryDiffBaseline | null | undefined | 'invalid' {
  if (!('diffBaseline' in payload) || payload.diffBaseline === undefined) {
    return undefined
  }

  if (payload.diffBaseline === null) {
    return null
  }

  return isDirectoryDiffBaseline(payload.diffBaseline) ? payload.diffBaseline : 'invalid'
}

export function getDirectoryDiffRenderModePreference(
  payload: GitActionPayload,
): DirectoryDiffRenderMode | null | undefined | 'invalid' {
  if (!('diffRenderMode' in payload) || payload.diffRenderMode === undefined) {
    return undefined
  }

  if (payload.diffRenderMode === null) {
    return null
  }

  return payload.diffRenderMode === 'stacked' || payload.diffRenderMode === 'split'
    ? payload.diffRenderMode
    : 'invalid'
}
