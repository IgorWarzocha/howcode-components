import { useGitRendererInput, usePublishGitPresentation } from '@howaboua/howcode-sdk/git-renderer'
import * as Schema from 'effect/Schema'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useGitDiffPreferences } from './controller/useGitDiffPreferences.js'
import { type GitWorkspaceRendererPort, GitWorkspaceRendererPortSchema } from './renderer-port.js'
import {
  DiffPanel,
  GitDetailLayoutControls,
  GitDiffPresentationProvider,
  GitReviewPanel,
  useGitDetailLayout,
  useGitOpsFileActions,
  useGitWorkspacePresentation,
} from './ui/index.js'
import './workspace-renderer.css'
import { useGitRepositoryState } from './ui/hooks/useGitRepositoryState.js'

type DetailProps = {
  port: GitWorkspaceRendererPort & {
    baseline: import('./contracts.js').DirectoryDiffBaseline
    renderMode: 'stacked' | 'split'
    onSetBaseline: (baseline: import('./contracts.js').DirectoryDiffBaseline) => void
    onSetRenderMode: (mode: 'stacked' | 'split') => void
  }
  presentation: ReturnType<typeof useGitWorkspacePresentation>
  layout: ReturnType<typeof useGitDetailLayout>
  close: () => void
  confirmation: { open: boolean; setOpen: (open: boolean) => void }
  onLayoutChange: () => void
}

function GitDetail({
  port,
  presentation,
  layout,
  close,
  confirmation,
  onLayoutChange,
}: DetailProps) {
  const fileActions = useGitOpsFileActions(port.onAction)
  const viewportRef = useRef<HTMLDivElement>(null)
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setNarrow(entry.contentRect.width < 680)
    })
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [])
  return (
    <>
      <GitDetailLayoutControls {...layout} />
      <div ref={viewportRef} className="git-detail-viewport min-h-0 min-w-0 flex-1 overflow-hidden">
        <DiffPanel
          fileActions={fileActions}
          directoryId={port.directoryId}
          isGitRepo={port.directoryGitState?.isGitRepo ?? false}
          baseline={port.baseline}
          selectedFilePath={port.selectedFilePath}
          selectedCommentId={presentation.gitOpsReview.selection.commentId}
          selectedCommentJumpKey={presentation.gitOpsReview.selection.jumpKey}
          diffRenderMode={narrow ? 'stacked' : port.renderMode}
          layoutMode="main"
          showFileTree={presentation.gitOpsFileTreeVisible}
          includeUntracked={presentation.includeUntrackedDiffFiles}
          loading={port.loading}
          onLoadErrorChange={presentation.setDiffLoadError}
        />
      </div>
      <div className="git-detail-review shrink-0 border-t border-[color:var(--border)] p-2">
        <GitReviewPanel
          appSettings={port.shellState.appSettings}
          directory={{
            id: port.directoryId,
            gitState: port.directoryGitState,
            parentBranchName: presentation.parentBranchName,
            conversationId: port.conversationId,
          }}
          diff={{
            baseline: port.baseline,
            renderMode: port.renderMode,
            loadError: presentation.diffLoadError,
            includeUntracked: presentation.includeUntrackedDiffFiles,
            setBaseline: port.onSetBaseline,
            setRenderMode: port.onSetRenderMode,
            toggleIncludeUntracked: presentation.toggleIncludeUntrackedDiffFiles,
          }}
          fileTree={{
            visible: presentation.gitOpsFileTreeVisible,
            toggle: presentation.toggleGitOpsFileTree,
          }}
          review={presentation.gitOpsReview}
          onReviewSent={close}
          onLayoutChange={onLayoutChange}
          onAction={port.onAction}
          onBack={close}
          closeConfirmation={confirmation}
          renderDraftInput={port.renderDraftInput}
        />
      </div>
    </>
  )
}

function BoundGitWorkspace({
  port: input,
  children,
  revision,
}: {
  port: GitWorkspaceRendererPort
  children: ReactNode
  revision: string | undefined
}) {
  const preferences = useGitDiffPreferences({
    activeChatId: input.activeChatId,
    composerDirectoryId: input.directoryId,
    controller: input.preferencesHost,
    parentBranchName:
      input.shellState.directories.find((directory) => directory.id === input.directoryId)?.worktree
        ?.parentBranchName ?? null,
    terminalConversationId: input.conversationId,
  })
  const port = {
    ...input,
    baseline: preferences.diffBaseline,
    renderMode: preferences.diffRenderMode,
    onSetBaseline: preferences.handleSetDiffBaseline,
    onSetRenderMode: preferences.handleSetDiffRenderMode,
  }
  const repository = useGitRepositoryState(input.directoryId)
  port.directoryGitState = repository.data ?? null
  port.loading = repository.isPending && repository.fetchStatus === 'fetching'
  const layout = useGitDetailLayout()
  const presentation = useGitWorkspacePresentation({
    detailOpen: port.detailOpen,
    composerDirectoryId: port.directoryId,
    terminalConversationId: port.conversationId,
    shellState: port.shellState,
    diffBaseline: port.baseline,
    handleAction: port.onAction,
    handleOpenWorktreeDiffFile: port.onOpenWorktreeFile,
  })
  const [confirmationId, setConfirmationId] = useState<string | null>(null)
  const [layoutRevision, setLayoutRevision] = useState(0)
  const close = () => {
    setConfirmationId(null)
    port.onCloseDetail()
  }
  const toggle = () => {
    if (!port.detailOpen) port.onOpenDetail()
    else if (presentation.gitOpsReview.hasPendingReview) setConfirmationId(port.directoryId)
    else close()
  }
  const confirmation = {
    open: port.detailOpen && confirmationId === port.directoryId,
    setOpen: (open: boolean) => setConfirmationId(open ? port.directoryId : null),
  }
  const detail =
    port.detailOpen && repository.isError ? (
      <div role="alert" className="p-3">
        {repository.error.message}
      </div>
    ) : port.detailOpen ? (
      <GitDetail
        port={port}
        presentation={presentation}
        layout={layout}
        close={close}
        confirmation={confirmation}
        onLayoutChange={() => setLayoutRevision((current) => current + 1)}
      />
    ) : null
  const snapshot = useMemo(
    () => ({
      revision,
      layout: layout.layout,
      updateLayout: layout.updateLayout,
      detail,
      detailOpen: port.detailOpen,
      layoutRevision,
      preferences: {
        baseline: port.baseline,
        renderMode: port.renderMode,
        onSetBaseline: port.onSetBaseline,
        onSetRenderMode: port.onSetRenderMode,
      },
    }),
    [
      layout.layout,
      layout.updateLayout,
      detail,
      port.detailOpen,
      layoutRevision,
      revision,
      port.baseline,
      port.renderMode,
      port.onSetBaseline,
      port.onSetRenderMode,
    ],
  )
  usePublishGitPresentation(snapshot)
  return (
    <GitDiffPresentationProvider
      directoryId={port.directoryId}
      baseline={port.baseline}
      includeUntracked={presentation.includeUntrackedDiffFiles}
      directoryGitState={port.directoryGitState}
      detailEnabled={port.detailOpen}
      onOpenDetail={toggle}
    >
      {children}
    </GitDiffPresentationProvider>
  )
}

export function GitWorkspaceRenderer({
  children,
  revision,
}: {
  children: ReactNode
  revision: string | undefined
}) {
  const input = useGitRendererInput()
  const port = useMemo(
    () =>
      input === undefined
        ? undefined
        : Schema.decodeUnknownSync(GitWorkspaceRendererPortSchema)(input),
    [input],
  )
  return port ? (
    <BoundGitWorkspace port={port} revision={revision}>
      {children}
    </BoundGitWorkspace>
  ) : (
    children
  )
}
