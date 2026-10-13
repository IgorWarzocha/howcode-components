import type { SidebarResumeRequest } from '@howaboua/howcode-sdk/sidebar-renderer'
import type {
  SidebarActionInvoker,
  SidebarDirectoryTools,
} from '@howaboua/howcode-sdk/sidebar-worktrees'
import { getSidebarGitState } from './sidebar-client.js'

/** Only the owning Sidebar guards root-workspace branch resumption; worktree chats keep their checkout. */
export async function guardBranchResume(
  tools: SidebarDirectoryTools,
  onAction: SidebarActionInvoker,
  request: SidebarResumeRequest,
) {
  const directory = tools.directories.find((candidate) => candidate.id === request.directoryId)
  if (!directory || directory.worktree?.isMain === false) return null
  const chat = directory.chats.find(
    (candidate) => candidate.conversationId === request.conversationId,
  )
  const targetBranch = (request.branchName ?? chat?.branchName)?.trim()
  if (!targetBranch) return null
  const state = await getSidebarGitState(tools.host, directory.id)
  if (state?.branch?.trim() === targetBranch) return null
  const result = await onAction('git.switch-branch', {
    directoryId: directory.id,
    value: targetBranch,
  })
  if (result?.ok && !result.result?.error) return null
  return `${state?.branch?.trim() || 'the current branch'} has uncommitted changes. Commit them first, then resend your prompt.`
}
