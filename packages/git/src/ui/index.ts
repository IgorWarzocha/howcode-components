export { GitComposerControls } from './composer-controls.js'
export { BranchSwitchPopover } from './gitops/branch-switch-popover.js'
export { ComposerDiffBaselineSelector } from './gitops/composer-diff-baseline-selector.js'
export { defaultDiffBaseline } from './gitops/diff-baseline.js'
export { DiffPanel } from './gitops/diff-panel.js'
export type { GitOpsFileActions } from './gitops/edit/gitops-file-actions.js'
export { getGitOpsEntryButtonClass } from './gitops/git-ops.js'
export { GitReviewPanel } from './gitops/git-review-panel.js'
export type { GitOpsReviewController } from './gitops/review/review-controller.js'
export type {
  DiffPoint,
  DiffSide,
  FileReviewTarget,
  LineRangeReviewTarget,
  ReviewDraft,
  ReviewTarget,
  SavedReviewComment,
} from './gitops/review/review-model.js'
export { buildReviewPrompt } from './gitops/review/review-prompt.js'
export {
  createReviewStore,
  decodePersistedReviewContext,
  getReviewContextId,
  type ReviewContext,
  type ReviewStore,
  reviewStore,
} from './gitops/review/review-store.js'
export { sendReviewCommentsToComposer } from './gitops/review/review-submission.js'
export {
  notifyDirectoryDiffInvalidated,
  useDirectoryDiffInvalidationVersion,
} from './hooks/directory-diff-invalidation.js'
export { createGitClient, type GitBridge, type GitClient } from './query.js'
export { type GitRendererHost, GitRendererProvider } from './renderer-host.js'
export { useGitDetailLayout } from './workspace/detail-layout.js'
export { GitDetailLayoutControls } from './workspace/detail-layout-controls.js'
export { GitDiffPresentationProvider } from './workspace/diff-presentation.js'
export { useGitWorkspacePresentation } from './workspace/use-git-workspace-presentation.js'
export { useGitOpsFileActions } from './workspace/use-gitops-file-actions.js'
