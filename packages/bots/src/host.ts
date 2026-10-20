import type { PluginHostContribution, PluginRequest } from '@howaboua/howcode-sdk/plugins'

function create(host: { request: PluginRequest }) {
  return Object.fromEntries(
    [
      'view',
      'create',
      'edit',
      'lifecycle',
      'main',
      'memorise',
      'resident-view',
      'resident-setup',
      'resident-edit',
      'resident-new',
      'resident-open',
      'resident-resolve',
    ].map((method) => [method, (payload: unknown) => host.request(method, payload)]),
  )
}
export default { create } satisfies PluginHostContribution
