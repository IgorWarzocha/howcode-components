import type { PluginServiceContribution, PluginServiceHost } from '@howaboua/howcode-sdk/plugins'
import * as Effect from 'effect/Effect'
import type { GitActionPayload } from './action-payloads.js'
import { createGitHandlers } from './host/index.js'
import { type GitActionHost, handleGitAction } from './service/actions.js'
import { createGitService, type GitServiceHost } from './service/index.js'
import { purgeLegacyCheckpointRefsForDirectory } from './service/legacy-checkpoints.js'
import { workspaceProgress } from './service/workspace-progress.js'

export type GitServiceOptions = GitServiceHost & {
  actionHost: (payload: GitActionPayload) => GitActionHost
}

function create(host: PluginServiceHost) {
  const peers = host.git
  if (!peers) throw new Error('Git requires directory metadata and completion host ports.')
  const options: GitServiceOptions = {
    getDirectoryGitOpsMode: peers.getDirectoryGitOpsMode,
    emitDiffEvent: (event) => {
      peers.publishDiffEvent(event)
      host.publishEvent(event)
    },
    actionHost: peers.actionHost,
  }
  const component = createGitService(options)
  const legacyCleanup = component
    .run(() =>
      peers.cleanupLegacyState((id) =>
        Effect.runPromise(purgeLegacyCheckpointRefsForDirectory(id)),
      ),
    )
    .catch((error) => console.warn('Legacy Git cleanup failed.', error))
  return {
    service: component.service,
    gitProgress: (path: string) => component.run(() => workspaceProgress(path)),
    requests: {
      ...createGitHandlers(component.service),
      handleAction: ({ action, payload }: { action: string; payload: GitActionPayload }) =>
        component.run(() => handleGitAction(action, payload, options.actionHost(payload))),
    },
    async dispose() {
      await legacyCleanup
      await component.dispose()
    },
  }
}

export default { create } satisfies PluginServiceContribution
