import type { PluginHostContribution, PluginRequest } from '@howaboua/howcode-sdk/plugins'

/** Browser-host transport; the service remains the sole document authority. */
function create(host: { request: PluginRequest }) {
  return {
    read: (payload: unknown) => host.request('read', payload),
    attachments: (payload: unknown) => host.request('attachments', payload),
  }
}
export default { create } satisfies PluginHostContribution
