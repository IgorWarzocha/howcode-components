import type {
  DirectoryDiffBaseline,
  DirectoryDiffRenderMode,
  DirectoryGitState,
} from '../contracts.js'

export type GitOpsDirectory = {
  id: string
  gitState: DirectoryGitState | null
  parentBranchName?: string | null | undefined
  conversationId: string | null
}

export type GitOpsDiff = {
  baseline: DirectoryDiffBaseline
  renderMode: DirectoryDiffRenderMode
  loadError: string | null
  includeUntracked: boolean
  setBaseline: (baseline: DirectoryDiffBaseline) => void
  setRenderMode: (mode: DirectoryDiffRenderMode) => void
  toggleIncludeUntracked: () => void
}

export type GitOpsFileTreeControl = {
  visible: boolean
  toggle: () => void
}
