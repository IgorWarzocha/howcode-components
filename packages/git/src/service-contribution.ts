import type { PluginServiceContribution, PluginServiceHost } from '@howaboua/howcode-sdk/plugins'
import type { GitActionPayload } from './action-payloads.js'
import { createGitHandlers } from './host/index.js'
import { type GitActionHost, handleGitAction } from './service/actions.js'
import { createGitService, type GitServiceHost } from './service/index.js'

export type GitServiceOptions = GitServiceHost & {
  actionHost: (payload: GitActionPayload) => GitActionHost
}

function create(_host: PluginServiceHost, options?: GitServiceOptions) {
  if (!options) throw new Error('Git requires its directory metadata and completion host adapter.')
  const component = createGitService(options)
  return {
    service: component.service,
    requests: createGitHandlers(component.service),
    handleAction: (action: string, payload: GitActionPayload) =>
      component.run(() => handleGitAction(action, payload, options.actionHost(payload))),
    dispose: component.dispose,
  }
}

export default { create } satisfies PluginServiceContribution
