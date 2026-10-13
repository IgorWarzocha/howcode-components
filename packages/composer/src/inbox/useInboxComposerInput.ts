import { useComposerDictation } from '../dictation.js'
import { useComposerAttachmentPicker } from '../useComposerAttachmentPicker.js'
import { useComposerClipboardHandlers } from '../useComposerClipboardHandlers.js'
import type { InboxComposerProps } from './inbox-composer-types.js'
import type { InboxComposerOverlayState } from './useInboxComposerOverlayState.js'
import { useInboxComposerStateRefs } from './useInboxComposerStateRefs.js'

export function useInboxComposerInput(
  props: Pick<InboxComposerProps, 'appSettings' | 'onListAttachmentEntries' | 'reply' | 'chat'>,
  overlay: InboxComposerOverlayState,
) {
  const { attachmentsRef, draftValueRef, setAttachmentValue, setDraftValue } =
    useInboxComposerStateRefs({
      attachments: props.reply.attachments,
      draft: props.reply.draft,
      onChangeAttachments: props.reply.setAttachments,
      onChangeDraft: props.reply.setDraft,
    })

  const attachmentPicker = useComposerAttachmentPicker({
    openMenu: overlay.openMenu,
    pickerRootPath: props.chat.directoryId,
    pickerSessionKey: props.chat.conversationId,
    setAttachments: setAttachmentValue,
    setErrorMessage: props.reply.setErrorMessage,
    setOpenMenu: overlay.setOpenMenu,
    onListAttachmentEntries: props.onListAttachmentEntries,
  })

  const dictation = useComposerDictation({
    activeView: 'inbox',
    draftChatId: props.chat.chatId,
    directoryId: props.chat.directoryId,
    conversationId: props.chat.conversationId,
    setDraftValue,
    setErrorMessage: props.reply.setErrorMessage,
  })

  const { handlePaste } = useComposerClipboardHandlers({
    setAttachments: setAttachmentValue,
    setDraftValue,
    setErrorMessage: props.reply.setErrorMessage,
  })

  return {
    ...attachmentPicker,
    ...dictation,
    attachmentsRef,
    draftValueRef,
    handlePaste,
    setAttachmentValue,
    setDraftValue,
  }
}

export type InboxComposerInput = ReturnType<typeof useInboxComposerInput>
