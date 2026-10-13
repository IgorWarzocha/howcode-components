import { getErrorMessage } from '@howaboua/howcode-sdk/errors'
import { useRef, useState } from 'react'
import { getComposerCommandErrorMessage } from '../command-results.js'
import { withComposerSendLock } from '../composerSendLock.js'
import { useDictationCommand } from '../dictation.js'
import type { ComposerModel, ComposerThinkingLevel } from '../host-contracts.js'
import type { InboxComposerProps } from './inbox-composer-types.js'
import { getInboxChatComposerProfile } from './inbox-contract.js'
import type { InboxComposerInput } from './useInboxComposerInput.js'
import type { InboxComposerOverlayState } from './useInboxComposerOverlayState.js'

export function useInboxComposerActions(
  props: Pick<InboxComposerProps, 'appSettings' | 'isCompacting' | 'onAction' | 'reply' | 'chat'>,
  input: Pick<
    InboxComposerInput,
    | 'attachmentsRef'
    | 'draftValueRef'
    | 'stopDictationAndFlush'
    | 'toggleDictation'
    | 'hasDictationSession'
  >,
  overlay: Pick<InboxComposerOverlayState, 'setOpenMenu' | 'composerSurfaceRef'>,
) {
  const sendLockRef = useRef(false)
  const [localActionPending, setLocalActionPending] = useState(false)
  const composerProfile = getInboxChatComposerProfile(props.chat)
  const inputLocked = props.reply.isSending || localActionPending

  useDictationCommand({
    composerPanelRef: overlay.composerSurfaceRef,
    inputLocked,
    showDictationButton: true,
    toggleDictation: input.toggleDictation,
    hasDictationSession: input.hasDictationSession,
    defaultDictationTarget: true,
  })

  const send = async () => {
    if (props.reply.isSending || props.isCompacting || localActionPending || sendLockRef.current)
      return

    setLocalActionPending(true)
    try {
      await withComposerSendLock(sendLockRef, async () => {
        await input.stopDictationAndFlush()
        await props.reply.send({
          draft: input.draftValueRef.current,
          attachments: input.attachmentsRef.current,
        })
      })
    } finally {
      setLocalActionPending(false)
    }
  }

  const compact = async () => {
    if (
      props.reply.isSending ||
      props.chat.running ||
      props.isCompacting ||
      localActionPending ||
      !props.chat.conversationId ||
      sendLockRef.current
    ) {
      return
    }

    setLocalActionPending(true)
    props.reply.setErrorMessage(null)
    try {
      await withComposerSendLock(sendLockRef, async () => {
        await input.stopDictationAndFlush()
        const result = await props.onAction('composer.send', {
          directoryId: props.chat.directoryId,
          conversationId: props.chat.conversationId,
          text: '/compact',
          attachments: [],
          streamingBehavior: props.appSettings.composerStreamingBehavior,
          composerProfile,
          branchName: props.chat.branchName,
        })
        const actionErrorMessage = getComposerCommandErrorMessage(
          result,
          'Could not compact context.',
        )
        if (actionErrorMessage) props.reply.setErrorMessage(actionErrorMessage)
      })
    } catch (error) {
      props.reply.setErrorMessage(getErrorMessage(error, 'Could not compact context.'))
    } finally {
      setLocalActionPending(false)
    }
  }

  const updateComposerOption = async (
    action: 'composer.model' | 'composer.thinking',
    payload: NonNullable<Parameters<InboxComposerProps['onAction']>[1]>,
  ) => {
    props.reply.setErrorMessage(null)
    try {
      const result = await props.onAction(action, payload)
      const actionErrorMessage = getComposerCommandErrorMessage(
        result,
        'Could not update the composer.',
      )
      if (actionErrorMessage) {
        props.reply.setErrorMessage(actionErrorMessage)
        return
      }
      overlay.setOpenMenu(null)
    } catch (error) {
      props.reply.setErrorMessage(getErrorMessage(error, 'Could not update the composer.'))
    }
  }

  const selectModel = (model: ComposerModel) =>
    updateComposerOption('composer.model', {
      provider: model.provider,
      modelId: model.id,
      directoryId: props.chat.directoryId,
      conversationId: props.chat.conversationId,
      composerProfile,
    })

  const selectThinkingLevel = (level: ComposerThinkingLevel) =>
    updateComposerOption('composer.thinking', {
      level,
      directoryId: props.chat.directoryId,
      conversationId: props.chat.conversationId,
      composerProfile,
    })

  return {
    compact,
    composerProfile,
    inputLocked,
    localActionPending,
    selectModel,
    selectThinkingLevel,
    send,
  }
}

export type InboxComposerActions = ReturnType<typeof useInboxComposerActions>
