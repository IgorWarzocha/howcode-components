import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import type {
  DirectoryGitState,
  SidebarActionPayload,
  SidebarActionResult,
} from '@howaboua/howcode-sdk/sidebar-worktrees'
export function getSidebarGitState(host: PluginRendererHost, directoryId: string) {
  return host.request<DirectoryGitState | null>('getGitState', { directoryId })
}
export function invokeSidebarAction(
  host: PluginRendererHost,
  action: string,
  payload: SidebarActionPayload | undefined,
) {
  return host.request<SidebarActionResult>('action', { action, payload: payload ?? {} })
}
export function isSidebarMutation(action: string) {
  return (
    action.startsWith('worktrees.') ||
    action === 'git.switch-branch' ||
    action === 'chat.assign-branch'
  )
}
