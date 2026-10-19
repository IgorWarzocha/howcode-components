import { normalizeComposerAttachments } from '@howaboua/howcode-sdk/composer-attachments'
import type { ComposerActionContext, ComposerProps } from '@howaboua/howcode-sdk/composer-renderer'
import { getPersistedConversationId } from '@howaboua/howcode-sdk/conversation-ids'
import { useLatestRef } from '@howaboua/howcode-sdk/hooks/useLatestRef'
import { type Dispatch, type RefObject, type SetStateAction, useLayoutEffect, useMemo } from 'react'
import { useComposerDraftStore } from './composer-draft-provider.js'
import type { ComposerAttachment } from './host-contracts.js'

export function useComposerActionContext(input: {
  directoryId: string
  workspaceId: string | null
  conversationId: string | null
  renderer: ComposerProps['composerActions']
  draft: string
  attachments: ComposerAttachment[]
  inputLocked: boolean
  isStreaming: boolean
  sendLockRef: RefObject<boolean>
  setDraft: Dispatch<SetStateAction<string>>
  setAttachments: Dispatch<SetStateAction<ComposerAttachment[]>>
}): ComposerActionContext {
  const store = useComposerDraftStore()
  const latest = useLatestRef(input)
  // Each admitted surface owns its delegates, including callbacks retained after removal.
  const hasRenderer = Boolean(input.renderer)
  const scope = JSON.stringify([input.directoryId, input.workspaceId, input.conversationId])
  const lease = useMemo(
    () => ({ active: false, scope, available: hasRenderer, store }),
    [scope, hasRenderer, store],
  )
  useLayoutEffect(() => {
    lease.active = lease.available
    return () => {
      lease.active = false
    }
  }, [lease])
  const mutations = useMemo(() => {
    const accepts = () =>
      lease.active &&
      lease.store.isActive() &&
      !latest.current.inputLocked &&
      !latest.current.sendLockRef.current
    return {
      appendText(text: string) {
        if (!(accepts() && text.trim())) return false
        latest.current.setDraft((current) => (current ? `${current}\n\n${text}` : text))
        return true
      },
      addAttachments(attachments: readonly ComposerAttachment[]) {
        if (!accepts() || attachments.length === 0) return false
        const normalized = normalizeComposerAttachments(attachments.map((item) => ({ ...item })))
        if (normalized.length === 0) return false
        latest.current.setAttachments((current) => {
          const existing = new Set(current.map((item) => item.path))
          return [...current, ...normalized.filter((item) => !existing.has(item.path))]
        })
        return true
      },
    }
  }, [lease, latest])
  return {
    directoryId: input.directoryId,
    workspaceId: input.workspaceId,
    conversationId: getPersistedConversationId(input.conversationId),
    inputLocked: input.inputLocked,
    isStreaming: input.isStreaming,
    draft: {
      text: input.draft,
      attachments: input.attachments.map((attachment) => ({ ...attachment })),
    },
    ...mutations,
  }
}
