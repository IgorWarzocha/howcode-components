import type { SidebarActionPayload } from '@howaboua/howcode-sdk/sidebar-worktrees'

const trimmed = (value: unknown) => (typeof value === 'string' ? value.trim() || null : null)
export const getBranchName = (payload: SidebarActionPayload) => trimmed(payload.branchName)
export const getRootDirectoryId = (payload: SidebarActionPayload) =>
  trimmed(payload.rootDirectoryId)
export const getWorktreeDirectory = (payload: SidebarActionPayload) =>
  trimmed(payload.worktreeDirectory)
export const getWorktreePath = (payload: SidebarActionPayload) => trimmed(payload.worktreePath)
export type WorktreeActionTarget = { worktreePath: string }
export function getWorktreeActionTargets(payload: SidebarActionPayload): WorktreeActionTarget[] {
  return (payload.worktrees ?? []).flatMap((target) => {
    const worktreePath = trimmed(target.worktreePath)
    return worktreePath ? [{ worktreePath }] : []
  })
}
