import type {
  SidebarActionPayload,
  SidebarActionResult,
  SidebarDirectoryTools,
} from '@howaboua/howcode-sdk/sidebar-worktrees'

type ResultData = NonNullable<SidebarActionResult['result']>

function projectWorktreeIdentity(tools: SidebarDirectoryTools, action: string, result: ResultData) {
  if (action === 'worktrees.create-worktree' && result.rootDirectoryId && result.directoryId) {
    tools.projection.upsertWorktree({
      rootDirectoryId: result.rootDirectoryId,
      worktreeDirectoryId: result.directoryId,
      branchName: result.branchName ?? null,
      parentBranchName: result.parentBranchName ?? null,
    })
  }
  const removed = new Set(result.removedWorktreeIds ?? [])
  if (result.worktreeRemoved && result.directoryId) removed.add(result.directoryId)
  for (const id of removed) tools.projection.removeWorktree(id)
}
function projectWorktreeMetadata(
  tools: SidebarDirectoryTools,
  action: string,
  payload: SidebarActionPayload | undefined,
  rootId: string | undefined,
  result: ResultData,
) {
  if (result.directoryId) {
    if (result.worktreeCompleted || action === 'worktrees.mark-worktree-complete')
      tools.projection.setWorktreeCompleted(result.directoryId, true)
    if (action === 'worktrees.mark-worktree-incomplete')
      tools.projection.setWorktreeCompleted(result.directoryId, false)
  }
  if (rootId && action === 'worktrees.set-worktree-directory' && payload?.worktreeDirectory)
    tools.projection.setWorktreeDirectory(rootId, payload.worktreeDirectory)
}
/** Canonical service results own identity. Project immediately, before asynchronous reconciliation. */
export async function reconcileSidebarAction(
  tools: SidebarDirectoryTools,
  action: string,
  payload: SidebarActionPayload | undefined,
  outcome: SidebarActionResult | null,
) {
  const result = outcome?.result
  if (!outcome || ((!outcome.ok || result?.error) && result?.didMutate !== true)) return
  const rootId = result?.rootDirectoryId ?? payload?.rootDirectoryId ?? payload?.directoryId
  if (result) {
    projectWorktreeIdentity(tools, action, result)
    projectWorktreeMetadata(tools, action, payload, rootId, result)
  }
  if (rootId) tools.projection.repositoryChanged(rootId)
  await tools.projection.refreshFolders()
  const affectedIds = new Set(
    [rootId, result?.directoryId, payload?.directoryId].filter((id): id is string => Boolean(id)),
  )
  await Promise.all([...affectedIds].map((id) => tools.onLoadDirectoryChats(id)))
}
