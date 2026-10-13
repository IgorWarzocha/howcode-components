import { cleanUserErrorMessage } from '@howaboua/howcode-sdk/errors'
import type { ComposerCommandResult } from './host-contracts.js'

export function getComposerCommandErrorMessage(
  actionResult: ComposerCommandResult | null,
  fallbackMessage: string,
) {
  if (actionResult === null) {
    return cleanUserErrorMessage(null, fallbackMessage)
  }

  if (actionResult?.ok === false && typeof actionResult.result?.error === 'string') {
    return cleanUserErrorMessage(actionResult.result.error, fallbackMessage)
  }

  if (typeof actionResult?.result?.error === 'string') {
    return cleanUserErrorMessage(actionResult.result.error, fallbackMessage)
  }

  return actionResult.ok === false ? cleanUserErrorMessage(null, fallbackMessage) : null
}
