import type { ComponentType } from 'react'
import type { PluginRendererHost } from './plugins.js'

export type ArtifactPanelProps = {
  conversationId: string | null
  visible: boolean
  fullscreen: boolean
  onToggleFullscreen: () => void
  onClose: () => void
}
export type ArtifactComposerControlProps = {
  available: boolean
  visible: boolean
  onToggle?: (() => void) | undefined
}
export type ArtifactRendererContribution = {
  Panel: ComponentType<ArtifactPanelProps & { host: PluginRendererHost }>
  ComposerControl: ComponentType<ArtifactComposerControlProps & { host: PluginRendererHost }>
}
