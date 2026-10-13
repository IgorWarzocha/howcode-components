import {
  getDirectoryDiffBaselinePreference,
  getDirectoryDiffRenderModePreference,
} from '../../action-payloads.js'
import type { DirectoryDiffPreferences } from '../../contracts.js'
import type { ActionPayload } from './contracts.js'

export type DiffPreferencesPatch = {
  hasBaseline: boolean
  hasRenderMode: boolean
  nextBaseline: DirectoryDiffPreferences['baseline']
  nextRenderMode: DirectoryDiffPreferences['renderMode']
}

export function applyDiffPreferencesToChat<
  Chat extends { diffPreferences?: DirectoryDiffPreferences | null | undefined },
>(current: Chat | null | undefined, input: DiffPreferencesPatch) {
  if (!current) return current
  return {
    ...current,
    diffPreferences: {
      baseline: input.hasBaseline
        ? input.nextBaseline
        : (current.diffPreferences?.baseline ?? null),
      renderMode: input.hasRenderMode
        ? input.nextRenderMode
        : (current.diffPreferences?.renderMode ?? null),
    },
  }
}

export function getDiffPreferencesPatch(payload: ActionPayload): DiffPreferencesPatch | null {
  if (typeof payload.conversationId !== 'string') return null
  const baseline = getDirectoryDiffBaselinePreference(payload)
  const renderMode = getDirectoryDiffRenderModePreference(payload)
  if (baseline === 'invalid' || renderMode === 'invalid') return null
  return {
    hasBaseline: baseline !== undefined,
    hasRenderMode: renderMode !== undefined,
    nextBaseline: baseline ?? null,
    nextRenderMode: renderMode ?? null,
  }
}

/** Host owns conversation caches; Git owns validation, patching and reconciliation order. */
export async function applyDiffPreferencesPostEffect(input: {
  contextualPayload: ActionPayload
  updateConversation: (conversationId: string, patch: DiffPreferencesPatch) => void
  invalidateConversation: (conversationId: string) => Promise<unknown>
}) {
  const conversationId = input.contextualPayload.conversationId
  if (typeof conversationId !== 'string' || !conversationId) return
  const patch = getDiffPreferencesPatch(input.contextualPayload)
  if (!patch) return
  input.updateConversation(conversationId, patch)
  await input.invalidateConversation(conversationId)
}
