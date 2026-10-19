import { getErrorMessage } from '@howaboua/howcode-sdk/errors'
import { type Dispatch, type MutableRefObject, type SetStateAction, useCallback } from 'react'
import { getComposerCommandErrorMessage } from './command-results.js'
import { useComposerDraftStore } from './composer-draft-provider.js'
import { clearPendingSubmitted, runComposerSendSubmission } from './composer-submission-runner.js'
import { withComposerSendLock } from './composerSendLock.js'
import type {
  ComposerAttachment,
  ComposerCommandInvoker,
  ComposerStreamingBehavior,
} from './host-contracts.js'
import { submitComposerDraft } from './submitComposerDraft.js'

type UseComposerSubmissionProps = {
  composerScopeKey: string
  draftChatId: string | null
  isSending: boolean
  isStreaming: boolean
  isCompacting: boolean
  onAction: ComposerCommandInvoker
  directoryId: string
  workspaceId?: string | null
  conversationId: string | null
  setAttachments: Dispatch<SetStateAction<ComposerAttachment[]>>
  setDraftValue: Dispatch<SetStateAction<string>>
  setErrorMessage: Dispatch<SetStateAction<string | null>>
  setIsSending: Dispatch<SetStateAction<boolean>>
  setPendingSubmittedDraft: Dispatch<SetStateAction<string | null>>
  pendingSubmittedReplyActivityKeyRef: MutableRefObject<string | null>
  replyActivityKey: string
  setOpenMenu: Dispatch<SetStateAction<'model' | 'picker' | null>>
  stopDictationAndFlush: () => Promise<void>
  streamingBehaviorPreference: ComposerStreamingBehavior
  activeComposerScopeKeyRef: MutableRefObject<string>
  activeDraftChatIdRef: MutableRefObject<string | null>
  attachmentsRef: MutableRefObject<ComposerAttachment[]>
  draftValueRef: MutableRefObject<string>
  sendLockRef: MutableRefObject<boolean>
  skipNextDraftPersistenceRef: MutableRefObject<string | null>
}

export function useComposerSubmission({
  composerScopeKey,
  draftChatId,
  isSending,
  isStreaming,
  isCompacting,
  onAction,
  directoryId,
  workspaceId = null,
  conversationId,
  setAttachments,
  setDraftValue,
  setErrorMessage,
  setIsSending,
  setPendingSubmittedDraft,
  pendingSubmittedReplyActivityKeyRef,
  replyActivityKey,
  setOpenMenu,
  stopDictationAndFlush,
  streamingBehaviorPreference,
  activeComposerScopeKeyRef,
  activeDraftChatIdRef,
  attachmentsRef,
  draftValueRef,
  sendLockRef,
  skipNextDraftPersistenceRef,
}: UseComposerSubmissionProps) {
  const composerDraftStore = useComposerDraftStore()
  const send = useCallback(async () => {
    if (isSending || isCompacting || sendLockRef.current) {
      return
    }

    await withComposerSendLock(sendLockRef, async () => {
      setIsSending(true)
      try {
        await runComposerSendSubmission({
          composerDraftStore,
          activeComposerScopeKeyRef,
          activeDraftChatIdRef,
          attachmentsRef,
          workspaceId,
          composerScopeKey,
          draftChatId,
          draftValueRef,
          isStreaming,
          onAction,
          pendingSubmittedReplyActivityKeyRef,
          directoryId,
          replyActivityKey,
          conversationId,
          setAttachments,
          setDraftValue,
          setErrorMessage,
          setOpenMenu,
          setPendingSubmittedDraft,
          skipNextDraftPersistenceRef,
          stopDictationAndFlush,
          streamingBehaviorPreference,
        })
      } catch (error) {
        if (activeDraftChatIdRef.current === draftChatId)
          clearPendingSubmitted({ pendingSubmittedReplyActivityKeyRef, setPendingSubmittedDraft })
        if (composerDraftStore.isActive() && activeComposerScopeKeyRef.current === composerScopeKey)
          setErrorMessage(getErrorMessage(error, 'Could not send prompt.'))
      } finally {
        setIsSending(false)
      }
    })
  }, [
    composerDraftStore,
    activeComposerScopeKeyRef,
    activeDraftChatIdRef,
    attachmentsRef,
    workspaceId,
    composerScopeKey,
    draftChatId,
    draftValueRef,
    isCompacting,
    isSending,
    isStreaming,
    onAction,
    pendingSubmittedReplyActivityKeyRef,
    directoryId,
    replyActivityKey,
    sendLockRef,
    conversationId,
    setAttachments,
    setDraftValue,
    setErrorMessage,
    setIsSending,
    setPendingSubmittedDraft,
    setOpenMenu,
    skipNextDraftPersistenceRef,
    stopDictationAndFlush,
    streamingBehaviorPreference,
  ])

  const stop = useCallback(async () => {
    if (!isStreaming || isSending || !conversationId) return

    setIsSending(true)
    setErrorMessage(null)

    try {
      const result = await onAction('composer.stop', {
        directoryId,
        conversationId,
      })

      const actionErrorMessage = getComposerCommandErrorMessage(result, 'Could not stop Pi.')
      if (actionErrorMessage) {
        setErrorMessage(actionErrorMessage)
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error, 'Could not stop Pi.'))
    } finally {
      setIsSending(false)
    }
  }, [isSending, isStreaming, onAction, directoryId, conversationId, setErrorMessage, setIsSending])

  const compact = useCallback(async () => {
    const isCurrent = () =>
      composerDraftStore.isActive() && activeComposerScopeKeyRef.current === composerScopeKey
    if (isSending || isStreaming || isCompacting || !conversationId || sendLockRef.current) {
      return
    }

    await withComposerSendLock(sendLockRef, async () => {
      setIsSending(true)
      setErrorMessage(null)

      try {
        await stopDictationAndFlush()
        if (!isCurrent()) return

        const result = await submitComposerDraft({
          draft: '/compact',
          attachments: [],
          isSending: false,
          directoryId,
          workspaceId,
          conversationId,
          streamingBehaviorPreference,
          onAction,
        })

        if (result.status === 'error' && isCurrent()) {
          setErrorMessage(result.errorMessage)
        }
      } catch (error) {
        if (isCurrent()) setErrorMessage(getErrorMessage(error, 'Could not compact conversation.'))
      } finally {
        setIsSending(false)
      }
    })
  }, [
    composerDraftStore,
    activeComposerScopeKeyRef,
    composerScopeKey,
    isCompacting,
    isSending,
    isStreaming,
    workspaceId,
    onAction,
    directoryId,
    sendLockRef,
    conversationId,
    setErrorMessage,
    setIsSending,
    stopDictationAndFlush,
    streamingBehaviorPreference,
  ])

  return {
    compact,
    send,
    stop,
  }
}
