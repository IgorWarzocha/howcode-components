import type { PluginServiceContribution, PluginServiceHost } from '@howaboua/howcode-sdk/plugins'
import { createSidebarService } from './service.js'
import { isSidebarServiceHost } from './service-contracts.js'

function create(host: PluginServiceHost) {
  const sidebar = 'sidebar' in host ? host.sidebar : undefined
  if (!isSidebarServiceHost(sidebar))
    throw new Error('Sidebar requires workspace persistence and activity ports.')
  return createSidebarService(sidebar)
}
export default { create } satisfies PluginServiceContribution
