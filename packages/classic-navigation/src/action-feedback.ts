import { cleanUserErrorMessage } from '@howaboua/howcode-sdk/errors'
import type { SidebarActionResult } from '@howaboua/howcode-sdk/sidebar-worktrees'

export function publishSidebarActionFeedback(
  notify: (message: string) => void,
  action: string,
  outcome: SidebarActionResult | null,
) {
  const error = outcome?.result?.error
  if (
    error &&
    ![
      'git.switch-branch',
      'worktrees.merge-worktree',
      'worktrees.merge-completed-worktrees',
    ].includes(action)
  )
    notify(cleanUserErrorMessage(error))
  const supportsNotice = [
    'worktrees.create-worktree',
    'worktrees.remove-worktree',
    'worktrees.merge-worktree',
    'worktrees.merge-completed-worktrees',
    'worktrees.remove-completed-worktrees',
    'worktrees.prune-branch',
  ].includes(action)
  if (supportsNotice && outcome?.ok && !error) {
    const message = outcome.result?.message?.trim()
    if (message) notify(message)
  }
}
