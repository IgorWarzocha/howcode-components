import type { ComponentPackage } from '@howaboua/pi-durable-components'

export type MarketplaceInstalled = {
  readonly name: string
  readonly version: string
  /** Renderer-safe provenance label, never a filesystem path. */
  readonly source: string
  /** False for linked/direct installs not owned by the descriptor marketplace flow. */
  readonly managed: boolean
  readonly enabled: boolean
  readonly activation: {
    readonly status: 'active' | 'pending' | 'inactive' | 'failed'
    readonly reason?: string
  }
}

export type MarketplacePreflight = {
  /** Host-owned immutable verified-byte/grant preview. Never persist in feature preferences. */
  readonly token: string
  readonly package: ComponentPackage
  readonly integrity: string
  readonly reasons: readonly string[]
}

/** Core's existing inventory, verified installer and generation admission; no renderer paths. */
export type MarketplaceHost = {
  inventory: () => Promise<readonly MarketplaceInstalled[]>
  /** Reads verified exact-npm metadata without importing package code. */
  preflight: (input: { package: string; version: string }) => Promise<MarketplacePreflight>
  /** Installs disabled. A request ID identifies one mutation, including retries after lost replies. */
  install: (input: { token: string; trust: true; requestId: string }) => Promise<void>
  /** Explicitly enables the reviewed installed version, using the token's manifest and grants. */
  enable: (input: { token: string; trust: true; requestId: string }) => Promise<void>
  disable: (input: { package: string; version: string; requestId: string }) => Promise<void>
}
