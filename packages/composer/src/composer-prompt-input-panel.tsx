import { ComposerTextField } from '@howaboua/howcode-sdk/composer/composer-text-field'
import type { ComposerSendMode, KeybindingOverrides } from '@howaboua/howcode-sdk/keybindings'
import { appTypeSmallClass } from '@howaboua/howcode-sdk/ui/typography-scale'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { AlertTriangle } from 'lucide-react'
import type { ClipboardEvent, ReactNode, RefObject } from 'react'
import { ComposerFileMentionPanel } from './composer-file-mention-panel.js'
import {
  getComposerAttachmentsFromClipboardData,
  hasAttachmentHintInClipboardData,
} from './composer-paste-attachments.js'
import { ComposerSkillMentionPanel } from './composer-skill-mention-panel.js'
import { handleComposerTextKeyDown } from './composer-text-keydown.js'
import { ComposerDictationControls } from './dictation.js'
import type { SettingsOpenTarget } from './host-contracts.js'
import type { ComposerFileMentions } from './useComposerFileMentions.js'
import type { ComposerSkillMentions } from './useComposerSkillMentions.js'
import type { ComposerSlashCommands } from './useComposerSlashCommands.js'

type ComposerPromptInputPanelProps = {
  clearError: () => void
  dictationActive: boolean
  dictationMissingModel: boolean
  dictationSupported: boolean
  dictationTranscribing: boolean
  draft: string
  errorMessage: string | null
  inputLocked: boolean
  hoverToFocus: boolean
  hoverToBlur: boolean
  composerSendMode: ComposerSendMode
  keybindings: KeybindingOverrides
  hoverBoundaryRef: RefObject<HTMLElement | null>
  placeholderText: string
  promptPopover?: ReactNode
  slashCommands: ComposerSlashCommands
  fileMentionPanelRef: RefObject<HTMLDivElement | null>
  fileMentions: ComposerFileMentions
  skillMentionPanelRef: RefObject<HTMLDivElement | null>
  skillMentions: ComposerSkillMentions
  showDictationButton: boolean
  cancelDictation: () => Promise<void>
  handlePaste: (payload: {
    clipboardData: DataTransfer | ClipboardEvent<HTMLTextAreaElement>['clipboardData']
    textarea: HTMLTextAreaElement
  }) => Promise<void>
  onOpenSettingsView: (target?: SettingsOpenTarget) => void
  onArrowNavigationOverride?: ((direction: 'previous' | 'next') => boolean) | undefined
  onEscapeOverride?: (() => boolean) | undefined
  onSubmitOverride?: (() => boolean) | undefined
  setDraft: (value: string) => void
  toggleDictation: Parameters<typeof ComposerDictationControls>[0]['toggleDictation']
}

function isBranchGuardError(errorMessage: string | null) {
  return Boolean(errorMessage?.includes('then resend your prompt.'))
}

function getComposerStatusMessage(input: {
  draft: string
  errorMessage: string | null
  showBranchGuardPopup: boolean
}) {
  if (!(input.errorMessage && input.draft.length > 0)) return null
  return input.showBranchGuardPopup ? null : input.errorMessage
}

function BranchGuardPopup({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div className="pointer-events-none absolute right-4 bottom-full left-[1.1rem] z-[5] mb-2 flex justify-center">
      <div
        className={cn(
          'border border-[color:var(--border-strong)] bg-[color:var(--panel)] shadow-[0_12px_34px_rgba(0,0,0,0.34)] inline-flex h-7 max-w-full shrink-0 items-center gap-1.5 rounded-full px-3 text-[color:var(--danger)]',
          appTypeSmallClass,
        )}
      >
        <AlertTriangle size={12} className="shrink-0" />
        <span className="truncate">{message}</span>
      </div>
    </div>
  )
}

export function ComposerPromptInputPanel({
  clearError,
  dictationActive,
  dictationMissingModel,
  dictationSupported,
  dictationTranscribing,
  draft,
  errorMessage,
  inputLocked,
  hoverToFocus,
  hoverToBlur,
  composerSendMode,
  keybindings,
  hoverBoundaryRef,
  placeholderText,
  promptPopover,
  slashCommands,
  fileMentionPanelRef,
  fileMentions,
  skillMentionPanelRef,
  skillMentions,
  showDictationButton,
  cancelDictation,
  handlePaste,
  onOpenSettingsView,
  onArrowNavigationOverride,
  onEscapeOverride,
  onSubmitOverride,
  setDraft,
  toggleDictation,
}: ComposerPromptInputPanelProps) {
  const showBranchGuardPopup = isBranchGuardError(errorMessage)
  const statusMessage = getComposerStatusMessage({ draft, errorMessage, showBranchGuardPopup })
  const dictationEnabled = true
  const dictationButtonVisible = dictationEnabled && showDictationButton && !inputLocked

  return (
    <div className="relative grid content-end pr-4 pl-[1.1rem] pt-4 pb-1">
      <BranchGuardPopup message={showBranchGuardPopup ? errorMessage : null} />
      <div className="flex items-end justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-end gap-2">
          <div className="min-w-0 flex-1">
            {promptPopover}
            <ComposerTextField
              value={draft}
              onChange={setDraft}
              onInput={() => {
                if (errorMessage) {
                  clearError()
                }
              }}
              onKeyDown={(event) =>
                handleComposerTextKeyDown(event, {
                  cancelDictation,
                  clearError,
                  dictationActive,
                  dictationTranscribing,
                  fileMentions,
                  inputLocked,
                  composerSendMode,
                  keybindings,
                  onArrowNavigationOverride,
                  onEscapeOverride,
                  onSubmitOverride,
                  setDraft,
                  slashCommands,
                  skillMentions,
                })
              }
              onPaste={(event: ClipboardEvent<HTMLTextAreaElement>) => {
                if (inputLocked) {
                  event.preventDefault()
                  return
                }

                const clipboardData = event.clipboardData
                const directAttachments = getComposerAttachmentsFromClipboardData(clipboardData)
                const shouldInterceptPaste =
                  directAttachments.length > 0 || hasAttachmentHintInClipboardData(clipboardData)

                if (!shouldInterceptPaste) {
                  return
                }

                event.preventDefault()
                void handlePaste({
                  clipboardData,
                  textarea: event.currentTarget,
                })
              }}
              ariaLabel="Prompt composer"
              ariaActiveDescendant={
                slashCommands.activeDescendantId ??
                fileMentions.activeDescendantId ??
                skillMentions.activeDescendantId
              }
              ariaControls={
                slashCommands.open
                  ? slashCommands.listboxId
                  : fileMentions.open
                    ? fileMentions.listboxId
                    : skillMentions.open
                      ? skillMentions.listboxId
                      : undefined
              }
              placeholder={placeholderText}
              readOnly={inputLocked}
              hoverToFocus={hoverToFocus}
              hoverToBlur={hoverToBlur}
              hoverBoundaryRef={hoverBoundaryRef}
              placeholderTone={errorMessage ? 'error' : 'muted'}
              statusMessage={statusMessage}
              reservedLineCount={1}
              inlinePopover={
                fileMentions.open ? (
                  <ComposerFileMentionPanel
                    fileMentions={fileMentions}
                    panelRef={fileMentionPanelRef}
                  />
                ) : skillMentions.open ? (
                  <ComposerSkillMentionPanel
                    panelRef={skillMentionPanelRef}
                    skillMentions={skillMentions}
                  />
                ) : null
              }
              trailingAdornmentEnabled={dictationButtonVisible}
              trailingAdornment={
                <ComposerDictationControls
                  dictationActive={dictationActive}
                  dictationMissingModel={dictationMissingModel}
                  dictationSupported={dictationSupported}
                  dictationTranscribing={dictationTranscribing}
                  placement="trailing"
                  onOpenSettingsView={onOpenSettingsView}
                  showDictationButton={dictationButtonVisible}
                  toggleDictation={toggleDictation}
                />
              }
            />
          </div>
        </div>
      </div>
    </div>
  )
}
