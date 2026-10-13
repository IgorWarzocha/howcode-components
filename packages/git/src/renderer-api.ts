import {
  getDirectoryDiffBaselinePreference,
  getDirectoryDiffRenderModePreference,
} from './action-payloads.js'
import * as controller from './controller.js'
import { isGitDiffPreferences } from './diff-preferences-port.js'
import {
  getOptimisticGitSettingsPatch,
  handlesGitActionError,
  prepareGitActionPayload,
} from './settings/action-policy.js'
import { GitComposerControls, notifyDirectoryDiffInvalidated } from './ui/index.js'

/** Feature execution stays in the admitted renderer generation, never the shell bundle. */
export const gitRendererApi = {
  ...controller,
  getOptimisticGitSettingsPatch,
  handlesGitActionError,
  prepareGitActionPayload,
  isGitDiffPreferences,
  GitComposerControls,
  notifyDirectoryDiffInvalidated,
  getDirectoryDiffBaselinePreference,
  getDirectoryDiffRenderModePreference,
}

export type GitRendererApi = typeof gitRendererApi
