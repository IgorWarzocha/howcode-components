import { isCompactSlashCommand } from '@howaboua/howcode-sdk/composer-slash-commands'
import { getErrorMessage } from '@howaboua/howcode-sdk/errors'
import { getComposerCommandErrorMessage } from './command-results.js'
import type {
  ComposerAttachment,
  ComposerCommandInvoker,
  ComposerStreamingBehavior,
} from './host-contracts.js'

type SubmitComposerDraftResult =
  | { status: 'skipped' }
  | { status: 'sent'; text: string }
  | { status: 'stopped'; text: string }
  | { status: 'error'; errorMessage: string; text: string }

type SubmitComposerDraftOptions = {
  draft: string
  attachments: ComposerAttachment[]
  isSending: boolean
  directoryId: string
  workspaceId?: string | null
  conversationId: string | null
  streamingBehaviorPreference: ComposerStreamingBehavior
  onAction: ComposerCommandInvoker
}

export async function submitComposerDraft({
  draft,
  attachments,
  isSending,
  directoryId,
  workspaceId = null,
  conversationId,
  streamingBehaviorPreference,
  onAction,
}: SubmitComposerDraftOptions): Promise<SubmitComposerDraftResult> {
  const text = draft.trim()
  if ((text.length === 0 && attachments.length === 0) || isSending) {
    return { status: 'skipped' }
  }

  try {
    const sendAttachments = isCompactSlashCommand(text) ? [] : attachments
    const actionResult = await onAction('composer.send', {
      text,
      attachments: sendAttachments,
      directoryId,
      workspaceId,
      conversationId,
      streamingBehavior: streamingBehaviorPreference,
    })

    const actionErrorMessage = getComposerCommandErrorMessage(
      actionResult,
      'Could not send prompt.',
    )
    if (actionErrorMessage) {
      return {
        status: 'error',
        errorMessage: actionErrorMessage,
        text,
      }
    }

    if (actionResult?.result?.composerSendOutcome === 'stopped') {
      return { status: 'stopped', text }
    }

    return { status: 'sent', text }
  } catch (error) {
    return {
      status: 'error',
      errorMessage: getErrorMessage(error, 'Could not send prompt.'),
      text,
    }
  }
}
