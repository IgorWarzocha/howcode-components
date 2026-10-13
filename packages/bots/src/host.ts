import type { PluginHostContribution, PluginRequest } from '@howaboua/howcode-sdk/plugins'

function create(host: { request: PluginRequest }) {
  return Object.fromEntries(
    ['view', 'create', 'edit', 'lifecycle', 'main', 'memorise'].map((method) => [
      method,
      (payload: unknown) => host.request(method, payload),
    ]),
  )
}
export default { create } satisfies PluginHostContribution
