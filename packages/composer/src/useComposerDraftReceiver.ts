import type { RegisterComposerDraftReceiver } from '@howaboua/howcode-sdk/composer-renderer'
import { type Dispatch, type RefObject, type SetStateAction, useLayoutEffect } from 'react'
import { useComposerDraftStore } from './composer-draft-provider.js'

export function useComposerDraftReceiver({
  register,
  directoryId,
  conversationId,
  inputLocked,
  setDraft,
  panelRef,
}: {
  register: RegisterComposerDraftReceiver | undefined
  directoryId: string
  conversationId: string | null
  inputLocked: boolean
  setDraft: Dispatch<SetStateAction<string>>
  panelRef: RefObject<HTMLDivElement | null>
}) {
  const store = useComposerDraftStore()
  useLayoutEffect(() => {
    if (!register) return
    let active = true
    const release = register({
      directoryId,
      conversationId,
      append(text) {
        if (!(active && store.isActive()) || inputLocked || !text.trim()) return false
        setDraft((current) => (current.length > 0 ? `${current}\n\n${text}` : text))
        panelRef.current?.querySelector('textarea')?.focus()
        return true
      },
    })
    return () => {
      active = false
      release()
    }
  }, [register, directoryId, conversationId, inputLocked, setDraft, panelRef, store])
}
