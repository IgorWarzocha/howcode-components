import type { ComponentType, ReactNode } from 'react'

export type PluginRequest = <Result>(method: string, payload: unknown) => Promise<Result>
export type PluginRendererHost = {
  enabled: boolean
  retain: boolean
  request: PluginRequest
  subscribe: (listener: (event: unknown) => void) => () => void
  subscribeCommand: (command: string, listener: (event: Event) => void) => () => void
}
export type PluginRendererContribution = {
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
export type PluginServiceHost = { publishEvent: (event: unknown) => void }
export type PluginServiceInstance = {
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
