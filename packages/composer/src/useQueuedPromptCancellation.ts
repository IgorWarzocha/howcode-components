import { getErrorMessage } from '@howaboua/howcode-sdk/errors'
import { useMemo, useRef, useState } from 'react'
import { getComposerCommandErrorMessage } from './command-results.js'
import type { ComposerCommandInvoker, ComposerQueuedPrompt } from './host-contracts.js'

export function useQueuedPromptCancellation({
  composerDirectoryId,
  handleAction,
  terminalConversationId,
}: {
  composerDirectoryId: string
  handleAction: ComposerCommandInvoker
  terminalConversationId: string | null
}) {
  const [pendingIds, setPendingIds] = useState<string[]>([])
  const pendingRef = useRef(new Set<string>())
  const [failure, setFailure] = useState<{ scope: string; message: string } | null>(null)
  const scopePrefix = `${composerDirectoryId}:${terminalConversationId ?? ''}:`
  const pendingQueuedPromptIdsForSession = useMemo(
    () =>
      pendingIds.flatMap((key) =>
        key.startsWith(scopePrefix) ? [key.slice(scopePrefix.length)] : [],
      ),
    [pendingIds, scopePrefix],
  )
  const handleRemoveQueuedPrompt = async (prompt: ComposerQueuedPrompt) => {
    const key = `${scopePrefix}${prompt.id}`
    if (pendingRef.current.has(key)) return
    pendingRef.current.add(key)
    setPendingIds((current) => [...current, key])
    setFailure(null)
    try {
      const result = await handleAction('composer.dequeue', {
        directoryId: composerDirectoryId,
        conversationId: terminalConversationId,
        queueId: prompt.id,
      })
      const message = getComposerCommandErrorMessage(result, 'Could not cancel queued message.')
      if (message) setFailure({ scope: scopePrefix, message })
    } catch (error) {
      setFailure({
        scope: scopePrefix,
        message: getErrorMessage(error, 'Could not cancel queued message.'),
      })
    } finally {
      pendingRef.current.delete(key)
      setPendingIds((current) => current.filter((id) => id !== key))
    }
  }
  return {
    handleRemoveQueuedPrompt,
    pendingQueuedPromptIdsForSession,
    queuedPromptError: failure?.scope === scopePrefix ? failure.message : null,
  }
}
