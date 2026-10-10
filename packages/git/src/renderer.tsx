import type { PluginRendererContribution, PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { type ReactNode, useMemo } from 'react'
import type { DirectoryDiffStreamEvent } from './contracts.js'
import type { GitRequestMap } from './host/contracts.js'
import { gitComponent } from './ui/component.js'
import { createGitClient } from './ui/query.js'
import { GitRendererProvider } from './ui/renderer-host.js'
import { GitWorkspacePreferencesProvider } from './ui/workspace/workspace-preferences.js'

function Provider({ host, children }: { host: PluginRendererHost; children: ReactNode }) {
  const gitHost = useMemo(() => {
    const request = <Method extends keyof GitRequestMap>(
      method: Method,
      payload: GitRequestMap[Method]['params'],
    ) => host.request<GitRequestMap[Method]['response']>(method, payload)
    return {
      enabled: host.enabled,
      client: createGitClient(() => ({
        getDirectoryGitState: (directoryId) => request('getDirectoryGitState', { directoryId }),
        startDirectoryDiffStream: (directoryId, baseline, streamId, includeUntracked) =>
          request('startDirectoryDiffStream', {
            directoryId,
            baseline: baseline ?? null,
            streamId: streamId ?? null,
            includeUntracked: includeUntracked ?? false,
          }),
        cancelDirectoryDiffStream: (streamId) => request('cancelDirectoryDiffStream', { streamId }),
        getDirectoryDiffStats: (directoryId, baseline, includeUntracked) =>
          request('getDirectoryDiffStats', {
            directoryId,
            baseline: baseline ?? null,
            includeUntracked: includeUntracked ?? false,
          }),
        getDirectoryDiffImagePreview: (payload) => request('getDirectoryDiffImagePreview', payload),
        getDirectoryDiffFileContents: (payload) => request('getDirectoryDiffFileContents', payload),
        listDirectoryCommits: (directoryId, limit) =>
          request('listDirectoryCommits', { directoryId, limit }),
      })),
      subscribeDiffEvents: (
        listener: (event: {
          type: 'directory-diff-stream'
          event: DirectoryDiffStreamEvent
        }) => void,
      ) =>
        host.subscribe((event) => {
          if (
            typeof event === 'object' &&
            event !== null &&
            'type' in event &&
            event.type === 'directory-diff-stream' &&
            'event' in event
          )
            listener(event as { type: 'directory-diff-stream'; event: DirectoryDiffStreamEvent })
        }),
      subscribeCommand: host.subscribeCommand,
    }
  }, [host])
  return (
    <GitRendererProvider host={gitHost}>
      <GitWorkspacePreferencesProvider retain={host.retain}>
        {children}
      </GitWorkspacePreferencesProvider>
    </GitRendererProvider>
  )
}

export default { component: gitComponent, Provider } satisfies PluginRendererContribution
