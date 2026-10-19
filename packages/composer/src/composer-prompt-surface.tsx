import { composerPanelClass } from '@howaboua/howcode-sdk/ui/classes'
import { cn } from '@howaboua/howcode-sdk/utils/cn'
import { type RefObject, useRef } from 'react'

const WORKSPACE_RAIL_GRID_CLASS = 'grid-cols-[2rem_minmax(0,1fr)_2rem] gap-x-2'

import type { ComposerProps } from './composer-contract.js'
import { ComposerPromptFooter } from './composer-prompt-footer.js'
import { ComposerPromptInputPanel } from './composer-prompt-input-panel.js'
import { ComposerPromptOverlays } from './composer-prompt-overlays.js'
import { getComposerPlaceholderText } from './composer-prompt-surface-helpers.js'
import { ComposerAttachmentRail, ComposerStopRail } from './composer-side-controls.js'
import { ComposerToolsSelector } from './composer-tools-selector.js'
import { useComposerController } from './controller/useComposerController.js'
import { useComposerChatOverlayHeight } from './useComposerChatOverlayHeight.js'
import { useComposerDraftReceiver } from './useComposerDraftReceiver.js'
import { useComposerGlobalCommands } from './useComposerGlobalCommands.js'
import { useComposerPromptAutocomplete } from './useComposerPromptAutocomplete.js'
import { useComposerEscapeEffects } from './useComposerPromptSurfaceEffects.js'
import { useGlobalComposerFileDrop } from './useGlobalComposerFileDrop.js'

type ComposerPromptSurfaceProps = ComposerProps & {
  composerPanelRef: RefObject<HTMLDivElement | null>
}

function hasComposerOverlayAbove(...visibleFlags: boolean[]) {
  return visibleFlags.some(Boolean)
}

export function ComposerPromptSurface({
  availableExtensions,
  selectedExtensions,
  registerDraftReceiver,
  leadingFooter,
  trailingFooter,
  composerActions,
  activeView,

  composerPanelRef,
  runtime,
  messages,
  isStreaming,
  replyActivityKey,
  streamingBehaviorPreference,
  directoryId,
  workspaceId,
  conversationId,
  favoriteFolders,
  hoverToFocus,
  hoverToBlur,
  composerSendMode,
  keybindings,
  onOpenSettingsView,
  onListAttachmentEntries,
  onAction,
  preferPortalModelPopover = false,
  onOverlayHeightChange,
}: ComposerPromptSurfaceProps) {
  const { isCompacting } = runtime
  const {
    composerActionContext,
    attachments,
    cancelDictation,
    clearAttachments,
    clearError,
    draft,
    dictationActive,
    dictationInterimText,
    dictationMissingModel,
    dictationSupported,
    errorMessage,
    inputLocked,
    isSending,
    isStreaming: composerIsStreaming,
    pickerButtonRef,
    pickerLoading,
    pickerOpen,
    pickerPanelRef,
    pickerState,
    modelButtonRef,
    modelMenuOpen,
    modelMenuRef,
    pickAttachments,
    openPickerDirectory,
    openPickerRoot,
    removeAttachment,
    runComposerAction,
    compact,
    send,
    setDraft,
    setOpenMenu,
    stop,
    toggleDictation,
    hasDictationSession,
    attachPickerAttachments,
    handleDrop,
    togglePendingPickerAttachment,
    handlePaste,
  } = useComposerController({
    composerActions,
    activeView,

    directoryId,
    workspaceId,
    conversationId,
    isStreaming,
    replyActivityKey,
    isCompacting,
    streamingBehaviorPreference,
    onAction,
    onListAttachmentEntries,
  })
  const dictationTranscribing = dictationInterimText.length > 0
  useComposerDraftReceiver({
    register: registerDraftReceiver,
    directoryId,
    conversationId,
    inputLocked,
    setDraft,
    panelRef: composerPanelRef,
  })
  const stopButtonBoundaryRef = useRef<HTMLDivElement>(null)
  const composerOverlayStackRef = useRef<HTMLDivElement>(null)
  const attachmentsTopRounded = true
  const inputPopoversTopRounded = !pickerOpen
  const startNewSession = () => {
    void runComposerAction('chat.new', { directoryId, workspaceId })
  }
  const {
    composerPopoverStackRef,
    dismissConversationFork,
    fileMentionPanelRef,
    fileMentions,
    openConversationFork,
    conversationForkOpen,
    conversationForkPanelRef,
    skillMentionPanelRef,
    skillMentions,
    slashCommandPanelRef,
    slashCommands,
  } = useComposerPromptAutocomplete({
    attachAttachments: attachPickerAttachments,

    composerPanelRef,
    draft,
    onOpenSettingsView,
    onStartNewSession: startNewSession,
    directoryId,
    send,
    conversationId,
    setDraft,
    stopButtonBoundaryRef,
  })

  const closeConversationFork = dismissConversationFork

  useComposerEscapeEffects({
    cancelDictation,
    dictationActive,
    dictationTranscribing,
    pickerOpen,
    conversationForkOpen,
    onCloseConversationFork: closeConversationFork,
    setOpenMenu,
  })

  useGlobalComposerFileDrop(handleDrop)

  const placeholderText = getComposerPlaceholderText({
    activeView,
    composerSendMode,
    errorMessage,
    showAskQuestions: false,
  })
  const attachmentButtonLabel = attachments.length > 0 ? 'Manage attachments' : 'Add attachment'
  const forkDisabled = !conversationId || isSending || isCompacting
  const handleFork = async (targetEntryId: string) => {
    const ok = await runComposerAction(
      'composer.conversation.fork',
      { directoryId, conversationId: conversationId, workspaceId, targetEntryId },
      { closeMenu: false },
    )
    if (ok) closeConversationFork()
    return ok
  }
  const showPromptOverlays = conversationForkOpen || slashCommands.open
  useComposerChatOverlayHeight({
    overlayRef: composerOverlayStackRef,
    overlayVisible: hasComposerOverlayAbove(pickerOpen, showPromptOverlays),
    popoverStackRef: composerPopoverStackRef,
    popoverStackVisible: false,
    onOverlayHeightChange,
  })

  const composerWorking = composerIsStreaming
  const canStopComposer = composerWorking && !isSending && !!conversationId
  useComposerGlobalCommands({
    showDictationButton: true,
    closeConversationFork,
    composerPanelRef,
    composerWorking,
    fileMentions,
    inputLocked,
    openConversationFork,
    send,
    setOpenMenu,
    skillMentions,
    slashCommands,
    toggleDictation,
    hasDictationSession,
  })

  return (
    <div
      className={cn('relative grid w-full items-end overflow-visible', WORKSPACE_RAIL_GRID_CLASS)}
      data-composer-root="true"
    >
      <ComposerAttachmentRail
        attachmentCount={attachments.length}
        attachmentButtonLabel={attachmentButtonLabel}
        pickerButtonRef={pickerButtonRef}
        onClearAttachments={clearAttachments}
        onPickAttachments={() => {
          if (slashCommands.open) {
            slashCommands.dismiss({ clearDraft: true })
          }
          pickAttachments()
        }}
      />

      <div className="relative grid gap-0 overflow-visible [container-type:inline-size]">
        <ComposerPromptOverlays
          stackRef={composerOverlayStackRef}
          attachments={{
            visible: pickerOpen,
            topRounded: attachmentsTopRounded,
            anchorRef: pickerButtonRef,
            attachments,
            errorMessage,
            favoriteFolders,
            loading: pickerLoading,
            picker: pickerState,
            panelRef: pickerPanelRef,
            directoryRootPath: directoryId,
            onAttachAttachments: attachPickerAttachments,
            onOpenRoot: openPickerRoot,
            onOpenDirectory: openPickerDirectory,
            onRemoveAttachment: removeAttachment,
            onToggleFile: togglePendingPickerAttachment,
          }}
          prompts={{
            visible: showPromptOverlays,
            conversationId,
            conversationForkOpen,
            onCloseConversationFork: closeConversationFork,
            conversationForkPanelRef,
            popoverStackRef: composerPopoverStackRef,
            forkDisabled,
            onFork: handleFork,
            slashCommandPanelRef,
            slashCommands,
            topRounded: inputPopoversTopRounded,
          }}
        />
        <section
          ref={composerPanelRef}
          className={cn(
            composerPanelClass,
            'motion-composer-panel-pulse',
            composerWorking && 'motion-composer-panel-pulse-active',
          )}
          aria-label="Composer panel"
        >
          {/* Let the prompt column size itself to one line by default, then grow upward naturally as
              the textarea expands. */}
          <div className="relative">
            {/* The prompt surface keeps prompt text and trailing controls in one shared block so it
                still mirrors the git-ops composer shell while attachments live beside it. */}
            <ComposerPromptInputPanel
              showDictationButton={true}
              clearError={clearError}
              dictationActive={dictationActive}
              dictationMissingModel={dictationMissingModel}
              dictationSupported={dictationSupported}
              dictationTranscribing={dictationTranscribing}
              draft={draft}
              errorMessage={errorMessage}
              inputLocked={inputLocked}
              placeholderText={placeholderText}
              slashCommands={slashCommands}
              fileMentionPanelRef={fileMentionPanelRef}
              fileMentions={fileMentions}
              skillMentionPanelRef={skillMentionPanelRef}
              skillMentions={skillMentions}
              cancelDictation={cancelDictation}
              handlePaste={handlePaste}
              hoverToFocus={hoverToFocus}
              hoverToBlur={hoverToBlur}
              composerSendMode={composerSendMode}
              keybindings={keybindings}
              hoverBoundaryRef={composerPanelRef}
              onOpenSettingsView={onOpenSettingsView}
              setDraft={(next) => {
                if (conversationForkOpen) closeConversationFork()
                setDraft(next)
              }}
              toggleDictation={toggleDictation}
            />
          </div>
          {errorMessage ? (
            <output className="sr-only" aria-live="polite">
              {errorMessage}
            </output>
          ) : null}
          <ComposerPromptFooter
            leadingFooter={
              <>
                {leadingFooter}
                <ComposerToolsSelector
                  key={`${directoryId}:${conversationId ?? ''}`}
                  availableExtensions={availableExtensions}
                  selectedExtensions={selectedExtensions}
                  disabled={inputLocked || isStreaming}
                  onSelect={(extensions) =>
                    runComposerAction('composer.set-extensions', {
                      extensions,
                      directoryId,
                      conversationId,
                      workspaceId,
                    })
                  }
                />
              </>
            }
            trailingFooter={trailingFooter?.(composerPanelRef)}
            composerActions={composerActions?.(composerActionContext)}
            activeView={activeView}
            compact={compact}
            isStreaming={isStreaming}
            messages={messages}
            modelButtonRef={modelButtonRef}
            modelMenuOpen={modelMenuOpen}
            modelMenuRef={modelMenuRef}
            preferPortalModelPopover={preferPortalModelPopover}
            directoryId={directoryId}
            runComposerAction={runComposerAction}
            runtime={runtime}
            conversationId={conversationId}
            setOpenMenu={setOpenMenu}
          />
        </section>
      </div>

      <ComposerStopRail
        boundaryRef={stopButtonBoundaryRef}
        canStopComposer={canStopComposer}
        onStop={() => void stop()}
      />
    </div>
  )
}
