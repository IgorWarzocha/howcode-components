import type { ComponentType, ReactNode } from 'react'
import { createContext, createElement, useContext } from 'react'
import type { PluginRendererHost } from './plugins.js'

export type OutputMetadata = {
  id: string
  name: string
  kind: string
  conversationId: string
  revision: number
  updatedAt: string
  path: { value: string; kind: 'file' | 'directory' } | null
}
export type OutputChange = { sequence: number; id: string; metadata: OutputMetadata | null }
export type OutputSync = { cursor: number; changes: OutputChange[] }
export type OutputRevision = { revision: number; preview: 'available' | 'unavailable' }
/** Changes are ordered by sequence; producers may compact earlier changes per id.
 * sync(0) reconstructs every current item and retained tombstones. Cursors are monotonic
 * and persisted with producer content, never regenerated on normal startup.
 * Producers own content, validation, rendering and physical lifecycle. */
export type OutputProducer = {
  sync: (cursor: number) => Promise<OutputSync>
  revisions?: (id: string) => Promise<OutputRevision[]>
  remove?: (id: string) => Promise<void>
  keepLatest?: (id: string) => Promise<void>
}
export type OutputProducers = {
  list: () => readonly string[]
  get: (name: string) => OutputProducer | undefined
  subscribe: (listener: () => void) => () => void
}
export type OutputRenderer = {
  name: string
  host: PluginRendererHost
  Preview: ComponentType<OutputPreviewProps>
  /** Read-only visual recognition, without registering a panel or exposing author input. */
  Thumbnail?: ComponentType<{ host: PluginRendererHost; id: string }>
}
export type OutputPreviewProps = {
  host: PluginRendererHost
  id: string
  surfaceId: string
  revision?: number
  onClose: () => void
}
const OutputsContext = createContext<readonly OutputRenderer[]>([])
export function OutputRenderersProvider({
  renderers,
  children,
}: {
  renderers: readonly OutputRenderer[]
  children: ReactNode
}) {
  return createElement(OutputsContext.Provider, { value: renderers }, children)
}
export function useOutputRenderers() {
  return useContext(OutputsContext)
}
