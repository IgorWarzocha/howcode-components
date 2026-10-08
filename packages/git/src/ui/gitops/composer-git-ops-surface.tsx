import { composerTextActionButtonClass } from '@howaboua/howcode-sdk/ui/classes'
import { type RefObject, useEffect } from 'react'
import type {
  GitActionInvoker,
  GitCloseConfirmation,
  GitDraftInput,
  GitSettings,
  RenderGitDraftInput,
} from '../contracts.js'
import { ComposerGitOpsFooter } from './composer-git-ops-footer.js'
import { ComposerGitOpsMessageField } from './composer-git-ops-message-field.js'
import { ComposerGitOpsTopBar } from './composer-git-ops-top-bar.js'
import type { GitOpsComposerDiff, GitOpsComposerDirectory } from './git-ops-composer-contracts.js'
import type { GitOpsReviewController } from './review/review-controller.js'
import { UntrackedScopePopover } from './untracked-scope-popover.js'
import { useComposerGitOpsState } from './useComposerGitOpsState.js'

type ComposerGitOpsSurfaceProps = {
  appSettings: GitSettings
  composerPanelRef: RefObject<HTMLDivElement | null>
  diff: GitOpsComposerDiff
  onAction: GitActionInvoker
  onActionErrorMessageChange?: (message: string | null) => void
  onBack: () => void
  onLayoutChange: () => void
  renderDraftInput?: RenderGitDraftInput | undefined
  onReviewSent: () => void
  directory: GitOpsComposerDirectory
  review: GitOpsReviewController
  closeConfirmation: GitCloseConfirmation
}

export function ComposerGitOpsSurface({
  appSettings,
  composerPanelRef,
  diff,
  onAction,
  onActionErrorMessageChange,
  onBack,
  onLayoutChange,
  renderDraftInput = renderPlainInput,
  onReviewSent,
  directory,
  review,
  closeConfirmation,
}: ComposerGitOpsSurfaceProps) {
  const state = useComposerGitOpsState({
    appSettings,
    diffComments: review.comments,
    diffCommentsSending: review.sending,
    includeUntracked: diff.includeUntracked,
    onAction,
    onSendDiffComments: async (instruction) => {
      if (await review.send(instruction)) onReviewSent()
    },
    directoryGitState: directory.gitState,
  })
  const { message, options, primaryAction, repository, status } = state
  const hasDiffComments = state.review.hasComments
  const inputLocked = primaryAction.running || review.sending
  const hiddenUntrackedFileCount = diff.includeUntracked
    ? 0
    : (directory.gitState?.untrackedFileCount ?? 0)

  useEffect(() => {
    onActionErrorMessageChange?.(status.errorMessage)
  }, [onActionErrorMessageChange, status.errorMessage])

  const trailingActions = (
    <div className="inline-flex items-center gap-2">
      {hiddenUntrackedFileCount > 0 ? (
        <UntrackedScopePopover
          count={hiddenUntrackedFileCount}
          onInclude={diff.toggleIncludeUntracked}
        />
      ) : null}
      <button
        type="button"
        className={`${composerTextActionButtonClass} border-0 bg-[color:var(--surface-hover)] hover:bg-[color:var(--surface-hover)]`}
        onClick={() => void primaryAction.run()}
        disabled={
          hasDiffComments
            ? review.sending
            : primaryAction.running || (repository.isGitRepo ? !primaryAction.canCommit : false)
        }
        aria-label={primaryAction.label}
        data-tooltip={primaryAction.label}
      >
        {primaryAction.label}
      </button>
    </div>
  )

  return renderDraftInput({
    directoryId: directory.id,
    conversationId: directory.conversationId,
    draftChatId: `gitops:${directory.id}`,
    composerPanelRef,
    inputLocked,
    setDraftValue: message.setValue,
    setErrorMessage: status.setErrorMessage,
    children: (voice) => {
      const messageField = (
        <ComposerGitOpsMessageField
          actionErrorMessage={null}
          actionStatusMessage={status.statusMessage}
          commitFocused={message.focused}
          diffCommentError={review.error ?? diff.loadError}
          hasDiffComments={hasDiffComments}
          isGitRepo={repository.isGitRepo}
          hoverToFocus={appSettings.hoverToFocus}
          hoverToBlur={appSettings.hoverToBlur}
          hoverBoundaryRef={composerPanelRef}
          onBlur={() => message.setFocused(false)}
          onChange={message.onChange}
          onFocus={() => message.setFocused(true)}
          onInput={() => {
            if (status.errorMessage) status.setErrorMessage(null)
          }}
          onKeyDown={voice.onKeyDown}
          onLayoutChange={onLayoutChange}
          leadingAdornment={voice.leadingAdornment}
          trailingAccessory={trailingActions}
          value={message.value}
        />
      )
      return (
        <div
          className="grid gap-0"
          data-feature-id="feature:composer.git-ops"
          data-feature-status="partial"
        >
          <div className="relative">
            {hasDiffComments ? (
              <ComposerGitOpsTopBar
                commentCards={state.review.commentCards}
                onSelectDiffComment={review.select}
              />
            ) : (
              messageField
            )}
          </div>
          {hasDiffComments ? messageField : null}
          <ComposerGitOpsFooter
            composerPanelRef={composerPanelRef}
            diff={diff}
            onBack={onBack}
            closeConfirmation={closeConfirmation}
            options={options}
            directory={directory}
            repository={repository}
            review={review}
          />
        </div>
      )
    },
  })
}

function renderPlainInput(input: GitDraftInput) {
  return input.children({ leadingAdornment: null, onKeyDown: () => undefined })
}
