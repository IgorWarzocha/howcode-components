import { cleanUserErrorMessage } from '@howaboua/howcode-sdk/errors'
import type { GitActionResult } from './contracts.js'

export function getGitActionErrorMessage(
  actionResult: GitActionResult | null,
  fallbackMessage: string,
) {
  if (actionResult === null) return cleanUserErrorMessage(null, fallbackMessage)
  if (typeof actionResult.result?.error === 'string')
    return cleanUserErrorMessage(actionResult.result.error, fallbackMessage)
  return actionResult.ok === false ? cleanUserErrorMessage(null, fallbackMessage) : null
}
