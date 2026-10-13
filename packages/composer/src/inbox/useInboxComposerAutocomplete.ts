import { useComposerFileMentions } from '../useComposerFileMentions.js'
import { useComposerActiveOptionScroll } from '../useComposerPromptSurfaceEffects.js'
import { useComposerSkillMentions } from '../useComposerSkillMentions.js'
import { useComposerSlashCommands } from '../useComposerSlashCommands.js'
import type { InboxComposerProps } from './inbox-composer-types.js'
import type { InboxComposerActions } from './useInboxComposerActions.js'
import type { InboxComposerInput } from './useInboxComposerInput.js'
import { useInboxComposerMentionDismiss } from './useInboxComposerMentionDismiss.js'
import type { InboxComposerOverlayState } from './useInboxComposerOverlayState.js'

export function useInboxComposerAutocomplete(
  props: Pick<InboxComposerProps, 'onOpenSettingsView' | 'onStartNewSession' | 'reply' | 'chat'>,
  input: Pick<InboxComposerInput, 'attachPickerAttachments' | 'setDraftValue'>,
  actions: Pick<InboxComposerActions, 'composerProfile' | 'send'>,
  overlay: InboxComposerOverlayState,
) {
  const slashCommands = useComposerSlashCommands({
    draft: props.reply.draft,
    directoryId: props.chat.directoryId,
    conversationId: props.chat.conversationId,
    setDraft: input.setDraftValue,
    send: () => void actions.send(),
    composerProfile: actions.composerProfile,
    onOpenSettingsView: props.onOpenSettingsView,
    onStartNewSession: props.onStartNewSession,
  })
  const skillMentions = useComposerSkillMentions({
    draft: props.reply.draft,
    directoryId: props.chat.directoryId,
    conversationId: props.chat.conversationId,
    composerProfile: actions.composerProfile,
    setDraft: input.setDraftValue,
  })
  const fileMentions = useComposerFileMentions({
    draft: props.reply.draft,
    directoryId: props.chat.directoryId,
    setDraft: input.setDraftValue,
    attachAttachments: input.attachPickerAttachments,
  })

  useInboxComposerMentionDismiss({
    composerSurfaceRef: overlay.composerSurfaceRef,
    fileMentionPanelRef: overlay.fileMentionPanelRef,
    fileMentions,
    setOpenMenu: overlay.setOpenMenu,
    skillMentionPanelRef: overlay.skillMentionPanelRef,
    skillMentions,
    slashCommandPanelRef: overlay.slashCommandPanelRef,
    slashCommands,
  })
  useComposerActiveOptionScroll({
    forceTopForFirstOption: true,
    listSignature: slashCommands.commands
      .map((command) => `${command.source}:${command.name}`)
      .join('|'),
    panelRef: overlay.slashCommandPanelRef,
    state: slashCommands,
  })
  useComposerActiveOptionScroll({
    forceTopForFirstOption: false,
    listSignature: fileMentions.files.map((file) => `${file.kind}:${file.path}`).join('|'),
    panelRef: overlay.fileMentionPanelRef,
    state: fileMentions,
  })
  useComposerActiveOptionScroll({
    forceTopForFirstOption: false,
    listSignature: skillMentions.skills.map((skill) => `${skill.name}:${skill.filePath}`).join('|'),
    panelRef: overlay.skillMentionPanelRef,
    state: skillMentions,
  })

  return { fileMentions, skillMentions, slashCommands }
}

export type InboxComposerAutocomplete = ReturnType<typeof useInboxComposerAutocomplete>
