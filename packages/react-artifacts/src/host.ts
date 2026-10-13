import type { PluginHostContribution, PluginRequest } from '@howaboua/howcode-sdk/plugins'

function create(host: { request: PluginRequest }) {
  return {
    read: (payload: unknown) => host.request('read', payload),
    list: (payload: unknown) => host.request('list', payload),
    update: (payload: unknown) => host.request('update', payload),
    versions: (payload: unknown) => host.request('versions', payload),
    compile: (payload: unknown) => host.request('compile', payload),
  }
}
export default { create } satisfies PluginHostContribution
