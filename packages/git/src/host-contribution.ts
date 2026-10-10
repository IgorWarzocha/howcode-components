import type { PluginHostContribution, PluginRequest } from '@howaboua/howcode-sdk/plugins'
import type { GitRequestHandlers, GitRequestMap } from './host/contracts.js'

function create({ request }: { request: PluginRequest }): GitRequestHandlers {
  const invoke = <Method extends keyof GitRequestMap>(
    method: Method,
    payload: GitRequestMap[Method]['params'],
  ) => request<GitRequestMap[Method]['response']>(method, payload)
  return {
    getDirectoryGitState: (payload) => invoke('getDirectoryGitState', payload),
    startDirectoryDiffStream: (payload) => invoke('startDirectoryDiffStream', payload),
    cancelDirectoryDiffStream: (payload) => invoke('cancelDirectoryDiffStream', payload),
    getDirectoryDiffStats: (payload) => invoke('getDirectoryDiffStats', payload),
    getDirectoryDiffImagePreview: (payload) => invoke('getDirectoryDiffImagePreview', payload),
    getDirectoryDiffFileContents: (payload) => invoke('getDirectoryDiffFileContents', payload),
    captureDirectoryDiffBaseline: (payload) => invoke('captureDirectoryDiffBaseline', payload),
    listDirectoryCommits: (payload) => invoke('listDirectoryCommits', payload),
  }
}

export default { create } satisfies PluginHostContribution
