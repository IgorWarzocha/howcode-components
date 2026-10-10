import type { PluginHostContribution, PluginRequest } from '@howaboua/howcode-sdk/plugins'

function create(host: { request: PluginRequest }) {
  return Object.fromEntries(
    ['list', 'revisions', 'batch', 'organise', 'collection'].map((method) => [
      method,
      (payload: unknown) => host.request(method, payload),
    ]),
  )
}
export default { create } satisfies PluginHostContribution
