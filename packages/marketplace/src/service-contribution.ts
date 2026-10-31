import { getErrorMessage } from '@howaboua/howcode-sdk/errors'
import { createServiceWork } from '@howaboua/howcode-sdk/node/service-work'
import type { PluginServiceContribution, PluginServiceHost } from '@howaboua/howcode-sdk/plugins'
import type { ComponentCatalog } from '@howaboua/pi-durable-components'
import { loadCatalog } from './catalog.js'
import {
  decodeApproval,
  decodeDisable,
  decodePackage,
  decodeSource,
  type MarketplaceState,
  type PackageReview,
} from './contracts.js'
import { createPreferences } from './preferences.js'

function create(host: PluginServiceHost) {
  if (!host.agent) throw new Error('Marketplace requires a preferences data directory.')
  const preferences = createPreferences(host.agent.dataDirectory)
  const work = createServiceWork('Marketplace')
  const cancellation = new AbortController()
  let catalog: ComponentCatalog | null = null
  let catalogError: string | null = null
  let queue: Promise<unknown> = Promise.resolve()
  const run = <A>(operation: () => Promise<A>) =>
    work.run(() => {
      const task = queue.then(operation)
      queue = task.catch(() => undefined)
      return task
    })
  const port = () => {
    if (!host.marketplace) throw new Error('Package installation is unavailable in this host.')
    return host.marketplace
  }
  const getState = async (): Promise<MarketplaceState> => ({
    catalogUrl: preferences.read(),
    catalogError,
    catalog,
    installed: host.marketplace ? await host.marketplace.inventory() : [],
    available: Boolean(host.marketplace),
  })
  const refresh = async () => {
    const source = preferences.read()
    catalogError = null
    catalog = null
    try {
      catalog = await loadCatalog(source, cancellation.signal)
    } catch (failure) {
      catalogError = getErrorMessage(
        failure,
        'Could not load the catalogue. Check the source and refresh.',
      )
    }
    return getState()
  }
  const review = async (payload: unknown): Promise<PackageReview> => {
    const input = decodePackage(payload)
    if (
      !catalog?.components.some(
        (entry) => entry.package === input.package && entry.version === input.version,
      )
    )
      throw new Error('This package version is not in the loaded catalogue. Refresh the catalogue.')
    const prepared = await port().preflight(input)
    const manifest = prepared.package
    if (manifest.name !== input.package || manifest.version !== input.version)
      throw new Error('Verified package identity does not match the catalogue.')
    return {
      token: prepared.token,
      name: manifest.name,
      version: manifest.version,
      kind: manifest.durable.kind,
      permissions: manifest.durable.permissions,
      integrity: prepared.integrity,
      reasons: prepared.reasons,
    }
  }
  return {
    requests: {
      getState: () => run(getState),
      refresh: () => run(refresh),
      setSource: (payload: unknown) =>
        run(async () => {
          const next = decodeSource(payload)
          preferences.save(next.catalogUrl)
          catalog = null
          return refresh()
        }),
      review: (payload: unknown) => run(() => review(payload)),
      install: (payload: unknown) =>
        run(async () => {
          await port().install(decodeApproval(payload))
          return getState()
        }),
      enable: (payload: unknown) =>
        run(async () => {
          await port().enable(decodeApproval(payload))
          return getState()
        }),
      disable: (payload: unknown) =>
        run(async () => {
          await port().disable(decodeDisable(payload))
          return getState()
        }),
    },
    dispose: async () => {
      cancellation.abort(new Error('Marketplace is shutting down.'))
      await work.stop()
      catalog = null
    },
  }
}

export default { create } satisfies PluginServiceContribution
