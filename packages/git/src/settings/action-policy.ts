import * as Schema from 'effect/Schema'
import { composerThinkingLevels, type GitSettings } from './contracts.js'

const thinkingLevel = Schema.is(Schema.Literals(composerThinkingLevels))
const defaultBaseline = Schema.is(
  Schema.Struct({ kind: Schema.Literals(['head', 'previous', 'main-branch', 'dev-branch']) }),
)

function getModelSettingsPatch(
  settings: GitSettings,
  payload: Record<string, unknown>,
): Partial<GitSettings> | null {
  switch (payload.key) {
    case 'gitCommitMessageModel':
      return {
        gitCommitMessageModel:
          payload.reset === true
            ? null
            : typeof payload.provider === 'string' && typeof payload.modelId === 'string'
              ? { provider: payload.provider, id: payload.modelId }
              : settings.gitCommitMessageModel,
      }
    case 'gitCommitMessageThinkingLevel':
      return {
        gitCommitMessageThinkingLevel: thinkingLevel(payload.value)
          ? payload.value
          : settings.gitCommitMessageThinkingLevel,
      }
    default:
      return null
  }
}

/** Host retains storage; Git owns accepted mutations and optimistic interpretation. */
export function getOptimisticGitSettingsPatch(
  settings: GitSettings,
  payload: Record<string, unknown>,
): Partial<GitSettings> | null {
  const modelPatch = getModelSettingsPatch(settings, payload)
  if (modelPatch) return modelPatch
  switch (payload.key) {
    case 'gitOpsDefaultMode':
      return {
        gitOpsDefaultMode:
          payload.value === 'commit' || payload.value === 'commit-push'
            ? payload.value
            : settings.gitOpsDefaultMode,
      }
    case 'gitDiffBaselineDefault':
      return {
        gitDiffBaselineDefault: defaultBaseline(payload.value)
          ? { kind: payload.value.kind }
          : settings.gitDiffBaselineDefault,
      }
    case 'gitDiffRenderModeDefault':
      return {
        gitDiffRenderModeDefault:
          payload.value === 'stacked' || payload.value === 'split'
            ? payload.value
            : settings.gitDiffRenderModeDefault,
      }
    case 'gitDiffFileTreeDefaultVisible':
      return {
        gitDiffFileTreeDefaultVisible:
          typeof payload.value === 'boolean'
            ? payload.value
            : settings.gitDiffFileTreeDefaultVisible,
      }
    case 'gitDiffIncludeUntrackedDefault':
      return {
        gitDiffIncludeUntrackedDefault:
          typeof payload.value === 'boolean'
            ? payload.value
            : settings.gitDiffIncludeUntrackedDefault,
      }
    default:
      return null
  }
}

export function handlesGitActionError(action: string) {
  return (
    action === 'git.commit' || action === 'git.commit-options' || action === 'git.diff-preferences'
  )
}

/** An unowned action returns null so host and peer preparation stay independent. */
export function prepareGitActionPayload(
  action: string,
  payload: Record<string, unknown>,
  context: {
    composerDirectoryId: string
    activeView: string
    selectedConversationId: string | null
    composerProfile?: string
    workspaceId?: string | null
  },
) {
  if (!handlesGitActionError(action)) return null
  return {
    directoryId: context.composerDirectoryId,
    conversationId:
      context.activeView === 'chat' || context.activeView === 'directory'
        ? context.selectedConversationId
        : typeof payload.conversationId === 'string'
          ? payload.conversationId
          : null,
    composerProfile: context.composerProfile ?? 'general',
    workspaceId: context.workspaceId,
    ...payload,
  }
}
