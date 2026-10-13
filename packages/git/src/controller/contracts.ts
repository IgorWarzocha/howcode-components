import type { DirectoryDiffDefaultBaseline, DirectoryDiffPreferences } from '../contracts.js'

export type {
  DirectoryDiffBaseline,
  DirectoryDiffRenderMode,
  DirectoryGitState,
} from '../contracts.js'

export type ChatData = {
  conversationId: string
  messages: readonly unknown[]
  diffPreferences?: DirectoryDiffPreferences | null | undefined
}
export type ShellState = {
  appSettings: {
    gitDiffBaselineDefault: DirectoryDiffDefaultBaseline
    gitDiffRenderModeDefault: 'stacked' | 'split'
  }
}
export type DesktopActionInvoker = (
  action: 'git.diff-preferences',
  payload: {
    diffBaseline?: import('../contracts.js').DirectoryDiffBaseline | null
    diffRenderMode?: 'stacked' | 'split' | null
  },
) => Promise<unknown>
export type WorkspaceState = {
  selectedDirectoryId: string
  gitDetailDirectoryId: string | null
  selectedDiffFilePath: string | null
}
export type WorkspaceAction =
  | { type: 'open-gitops'; filePath?: string | null }
  | { type: 'close-gitops' }
