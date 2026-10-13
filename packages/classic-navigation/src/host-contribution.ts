import type { PluginHostContribution, PluginRequest } from '@howaboua/howcode-sdk/plugins'
import type { DirectoryGitState } from '@howaboua/howcode-sdk/sidebar-worktrees'
import type { createSidebarService, StoredDirectoryWorktree } from './service.js'
import type { SidebarActionData, SidebarActionRequest } from './service-contracts.js'

type Requests = ReturnType<typeof createSidebarService>['requests']
export type SidebarMaintenance = {
  recordRootProvenance: (payload: { directoryId: string }) => Promise<void>
  scanDirectories: (payload: {
    directoryIds: string[]
  }) => ReturnType<Requests['sidebar.scanDirectories']>
  importDirectories: (payload: {
    directoryIds: string[]
  }) => ReturnType<Requests['sidebar.importDirectories']>
  fullClean: (payload: {
    rootDirectoryId: string
    rootWorktree: StoredDirectoryWorktree | null
    worktrees: StoredDirectoryWorktree[]
  }) => ReturnType<Requests['sidebar.fullClean']>
}

export type SidebarHost = SidebarMaintenance & {
  getGitState: (payload: { directoryId: string }) => Promise<DirectoryGitState>
  action: (
    payload: SidebarActionRequest,
  ) => Promise<{ ok: boolean; result: SidebarActionData | null }>
}
function create({ request }: { request: PluginRequest }): SidebarHost {
  return {
    recordRootProvenance: (payload) => request('sidebar.recordRootProvenance', payload),
    scanDirectories: (payload) => request('sidebar.scanDirectories', payload),
    importDirectories: (payload) => request('sidebar.importDirectories', payload),
    fullClean: (payload) => request('sidebar.fullClean', payload),
    getGitState: (payload) => request('sidebar.getGitState', payload),
    action: (payload) => request('sidebar.action', payload),
  }
}
export default { create } satisfies PluginHostContribution
