import type {
  DirectoryDiffDefaultBaseline,
  DirectoryDiffRenderMode,
  GitOpsMode,
} from '../contracts.js'

export const composerThinkingLevels = [
  'off',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max',
] as const
export type ComposerThinkingLevel = (typeof composerThinkingLevels)[number]
export type ComposerModel = { provider: string; id: string; name: string; reasoning: boolean }
export type GitSettings = {
  gitOpsDefaultMode: GitOpsMode
  gitDiffBaselineDefault: DirectoryDiffDefaultBaseline
  gitDiffRenderModeDefault: DirectoryDiffRenderMode
  gitDiffFileTreeDefaultVisible: boolean
  gitDiffIncludeUntrackedDefault: boolean
  gitCommitMessageModel: { provider: string; id: string } | null
  gitCommitMessageThinkingLevel: ComposerThinkingLevel
}
export type GitSettingsPort = {
  appSettings: GitSettings
  availableModels: ComposerModel[]
  availableThinkingLevels: ComposerThinkingLevel[]
  currentModel: ComposerModel | null
  update: (payload: GitSettingsUpdatePayload) => Promise<unknown>
}

export type GitSettingsUpdatePayload =
  | { key: 'gitCommitMessageModel'; provider: string; modelId: string }
  | { key: 'gitCommitMessageModel'; reset: true }
  | {
      key: Exclude<keyof GitSettings, 'gitCommitMessageModel'>
      value: GitSettings[Exclude<keyof GitSettings, 'gitCommitMessageModel'>]
    }

/** Model selection uses the host's established provider/modelId mutation contract. */
export function formatGitSettingsUpdate(
  key: keyof GitSettings,
  value: GitSettings[keyof GitSettings],
): GitSettingsUpdatePayload {
  if (key === 'gitCommitMessageModel') {
    if (value === null) return { key, reset: true }
    if (typeof value === 'object' && 'provider' in value && 'id' in value) {
      return { key, provider: value.provider, modelId: value.id }
    }
    throw new TypeError('Invalid Git commit model selection.')
  }
  if (value === null || (typeof value === 'object' && 'provider' in value)) {
    throw new TypeError('Invalid Git setting value.')
  }
  return { key, value }
}
