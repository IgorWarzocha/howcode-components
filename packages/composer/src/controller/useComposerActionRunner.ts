import { getErrorMessage } from '@howaboua/howcode-sdk/errors'
import { useCallback } from 'react'
import { getComposerCommandErrorMessage } from '../command-results.js'
import type { ComposerCommand, ComposerCommandInvoker } from '../host-contracts.js'

type ComposerOpenMenu = 'model' | 'picker' | null

export function useComposerActionRunner(input: {
  onAction: ComposerCommandInvoker
  setErrorMessage: (message: string | null) => void
  setOpenMenu: React.Dispatch<React.SetStateAction<ComposerOpenMenu>>
}) {
  const { onAction, setErrorMessage, setOpenMenu } = input

  const invokeComposerAction = useCallback(
    async (
      action: ComposerCommand,
      payload: NonNullable<Parameters<ComposerCommandInvoker>[1]>,
    ) => {
      try {
        const result = await onAction(action, payload)
        const actionErrorMessage = getComposerCommandErrorMessage(
          result,
          'Could not update the composer.',
        )
        if (actionErrorMessage) {
          setErrorMessage(actionErrorMessage)
          return null
        }
        setErrorMessage(null)
        return result
      } catch (error) {
        setErrorMessage(getErrorMessage(error, 'Could not update the composer.'))
        return null
      }
    },
    [onAction, setErrorMessage],
  )

  const runComposerAction = useCallback(
    async (
      action: ComposerCommand,
      payload: NonNullable<Parameters<ComposerCommandInvoker>[1]>,
      options?: { closeMenu?: boolean } | undefined,
    ) => {
      const result = await invokeComposerAction(action, payload)
      if (!result) return false

      if (options?.closeMenu ?? true) setOpenMenu(null)
      return true
    },
    [invokeComposerAction, setOpenMenu],
  )

  return { invokeComposerAction, runComposerAction }
}
