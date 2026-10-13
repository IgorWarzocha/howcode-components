import { useLatestRef } from '@howaboua/howcode-sdk/hooks/useLatestRef'
import {
  type SetStateAction,
  useCallback,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useComposerDraftStore } from '../composer-draft-provider.js'
import { getComposerDraftChatId } from '../composerDraftStore.js'
import type { ComposerAttachment } from '../host-contracts.js'

export function useComposerDraftState({
  composerProfile,
  directoryId,
  conversationId,
  openMenu,
  setOpenMenu,
  setErrorMessage,
}: {
  composerProfile: 'general' | 'coding'
  directoryId: string
  conversationId: string | null
  openMenu: 'model' | 'picker' | null
  setOpenMenu: (value: SetStateAction<'model' | 'picker' | null>) => void
  setErrorMessage: (value: SetStateAction<string | null>) => void
}) {
  const composerDraftStore = useComposerDraftStore()
  const draftChatId = useMemo(
    () => getComposerDraftChatId({ composerProfile, directoryId, conversationId }),
    [composerProfile, directoryId, conversationId],
  )
  const [draft, setDraft] = useState('')
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([])
  const composerScopeKey = useMemo(
    () => `${composerProfile}::${directoryId}::${conversationId ?? ''}::${draftChatId ?? ''}`,
    [composerProfile, draftChatId, directoryId, conversationId],
  )
  const activeComposerScopeKeyRef = useLatestRef(composerScopeKey)
  const activeDraftChatIdRef = useLatestRef(draftChatId)
  const skipNextDraftPersistenceRef = useRef<string | null>(null)
  const attachmentsRef = useRef<ComposerAttachment[]>([])
  const draftValueRef = useRef('')
  const resetParentComposerState = useEffectEvent((pickerOpen: boolean) => {
    setOpenMenu(pickerOpen ? 'picker' : null)
    setErrorMessage(null)
  })

  const setDraftValue = useCallback(
    (value: SetStateAction<string>) => {
      if (!composerDraftStore.isActive()) return
      const nextValue =
        typeof value === 'function'
          ? (value as (current: string) => string)(draftValueRef.current)
          : value
      draftValueRef.current = nextValue
      if (draftChatId) composerDraftStore.setPrompt(draftChatId, nextValue)
      setDraft(nextValue)
    },
    [composerDraftStore, draftChatId],
  )

  const setAttachmentValue = useCallback(
    (value: SetStateAction<ComposerAttachment[]>) => {
      if (!composerDraftStore.isActive()) return
      const nextValue =
        typeof value === 'function'
          ? (value as (current: ComposerAttachment[]) => ComposerAttachment[])(
              attachmentsRef.current,
            )
          : value
      attachmentsRef.current = nextValue
      if (draftChatId) composerDraftStore.setAttachments(draftChatId, nextValue)
      setAttachments(nextValue)
    },
    [composerDraftStore, draftChatId],
  )

  useLayoutEffect(() => {
    skipNextDraftPersistenceRef.current = draftChatId

    const persistedDraft = draftChatId ? composerDraftStore.getDraft(draftChatId) : null
    draftValueRef.current = persistedDraft?.prompt ?? ''
    attachmentsRef.current = persistedDraft?.attachments ?? []
    setDraft(draftValueRef.current)
    setAttachments(attachmentsRef.current)
    resetParentComposerState(persistedDraft?.pickerOpen === true)
  }, [composerDraftStore, draftChatId])

  useLayoutEffect(() => {
    if (!draftChatId) {
      return
    }

    if (skipNextDraftPersistenceRef.current === draftChatId) {
      skipNextDraftPersistenceRef.current = null
      return
    }

    composerDraftStore.setDraft(draftChatId, {
      prompt: draft,
      attachments,
      pickerOpen: openMenu === 'picker',
    })
  }, [attachments, composerDraftStore, draft, draftChatId, openMenu])

  return {
    activeComposerScopeKeyRef,
    activeDraftChatIdRef,
    attachments,
    attachmentsRef,
    composerScopeKey,
    draft,
    draftChatId,
    draftValueRef,
    setAttachmentValue,
    setDraftValue,
    skipNextDraftPersistenceRef,
  }
}
