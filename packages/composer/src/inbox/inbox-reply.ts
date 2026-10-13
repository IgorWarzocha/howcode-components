import { isCompactSlashCommand } from '@howaboua/howcode-sdk/composer-slash-commands'
import { getComposerCommandErrorMessage } from '../command-results.js'
import type {
  ComposerAttachment,
  ComposerCommandResult,
  ComposerStreamingBehavior,
} from '../host-contracts.js'
import type { InboxComposerChat } from './inbox-contract.js'
import { getInboxChatComposerProfile } from './inbox-contract.js'

export function createInboxReplySubmission(input: {
  attachments: ComposerAttachment[]
  draft: string
  isCompacting: boolean
  isSending: boolean
  streamingBehavior: ComposerStreamingBehavior
  chat: InboxComposerChat
}) {
  const text = input.draft.trim()
  if (
    input.isSending ||
    input.isCompacting ||
    (text.length === 0 && input.attachments.length === 0)
  ) {
    return null
  }

  const isCompactCommand = isCompactSlashCommand(text)
  return {
    isCompactCommand,
    payload: {
      directoryId: input.chat.directoryId,
      conversationId: input.chat.conversationId,
      text,
      attachments: isCompactCommand ? [] : input.attachments,
      suppressInbox: true,
      streamingBehavior: input.streamingBehavior,
      composerProfile: getInboxChatComposerProfile(input.chat),
      branchName: input.chat.branchName,
    },
  }
}

export type InboxReplyOutcome =
  | { kind: 'error'; message: string }
  | { kind: 'stopped' }
  | { kind: 'compact-sent' }
  | { kind: 'reply-sent' }

export function getInboxReplyOutcome(input: {
  isCompactCommand: boolean
  result: ComposerCommandResult | null
}): InboxReplyOutcome {
  const errorMessage = getComposerCommandErrorMessage(input.result, 'Could not send follow-up.')
  if (errorMessage) return { kind: 'error', message: errorMessage }
  if (input.result?.result?.composerSendOutcome === 'stopped') return { kind: 'stopped' }
  return { kind: input.isCompactCommand ? 'compact-sent' : 'reply-sent' }
}
