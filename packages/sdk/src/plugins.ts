import type { ComponentType, ReactNode } from 'react'
import type { OutputPreviewProps, OutputProducer, OutputProducers } from './outputs.js'

export type PluginRequest = <Result>(method: string, payload: unknown) => Promise<Result>
export type PluginRendererHost = {
  enabled: boolean
  retain: boolean
  request: PluginRequest
  subscribe: (listener: (event: unknown) => void) => () => void
  subscribeCommand: (command: string, listener: (event: Event) => void) => () => void
}
export type PluginRendererContribution = {
  OutputThumbnail?: ComponentType<{ host: PluginRendererHost; id: string }>
  sidebarView?: {
    label: string
    Content: ComponentType<{ host: PluginRendererHost; onOpenWorkspace: () => void }>
  }
  OutputPreview?: ComponentType<OutputPreviewProps>
  TurnAttachments?: ComponentType<{ conversationId: string; turnId: string }>
  component?: {
    id: string
    views: readonly string[]
    selectedConversationViews: readonly string[]
    utilityViews: readonly string[]
    keybindings: readonly {
      id: string
      renderer?: boolean
      layer?: 'modal' | 'settings'
      allowFromTextInput?: (context: {
        composerTarget: boolean
        activeView: string
        terminalVisible: boolean
      }) => boolean
    }[]
  }
  Provider?: ComponentType<{ host: PluginRendererHost; children: ReactNode }>
}
export type PluginTheme = {
  name: string
  colors: Record<string, string>
  cssVars: Record<string, string>
  colorScheme: 'dark' | 'light'
}
export type PluginToolContext = { conversationId: string; turnId: string; signal?: AbortSignal }
export type PluginAgentTool = {
  name: string
  description: string
  execute: (
    input: string,
    context: PluginToolContext,
  ) => Promise<{ text: string; details?: { [key: string]: string }; isError?: boolean }>
}
export type PluginServiceHost = {
  outputs?: OutputProducers
  publishEvent: (event: unknown) => void
  agent?: { dataDirectory: string; theme: (conversationId: string) => Promise<PluginTheme> }
}
export type PluginServiceInstance = {
  outputs?: OutputProducer
  tools?: readonly PluginAgentTool[]
  freezeTurn?: (conversationId: string) => Promise<void>
  requests: object
  dispose: () => Promise<void> | void
}
export type PluginServiceContribution = {
  create: (host: PluginServiceHost) => PluginServiceInstance
}
export type PluginHostContribution = {
  create: (host: { request: PluginRequest }) => object
}

/** Trusted plugin dispatch. The plugin owns payload validation and its public protocol. */
export async function invokePluginRequest(handlers: object, method: string, payload: unknown) {
  if (!Object.hasOwn(handlers, method)) throw new Error(`Unknown plugin request: ${method}`)
  const target: unknown = Reflect.get(handlers, method)
  if (typeof target !== 'function') throw new Error(`Invalid plugin request: ${method}`)
  return target(payload)
}
