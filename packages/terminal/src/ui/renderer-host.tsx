import { useLatestRef } from '@howaboua/howcode-sdk/hooks/useLatestRef'
import { createContext, type ReactNode, useContext, useEffect } from 'react'
import type { TerminalClient } from './desktop-terminal.js'

export type TerminalRendererHost = {
  enabled: boolean
  client: TerminalClient
  subscribeCommand: (
    command: 'terminal.clear' | 'terminal.focus',
    listener: (event: Event) => void,
  ) => () => void
  subscribeTheme: (listener: () => void) => () => void
  openExternal: (uri: string) => Promise<boolean>
}
const TerminalRendererContext = createContext<TerminalRendererHost | null>(null)
export function TerminalRendererProvider({
  host,
  children,
}: {
  host: TerminalRendererHost
  children: ReactNode
}) {
  return <TerminalRendererContext value={host}>{children}</TerminalRendererContext>
}
export function useTerminalRendererHost() {
  const host = useContext(TerminalRendererContext)
  if (!host) throw new Error('Terminal renderer requires its shell adapter.')
  return host
}
export function useTerminalCommand(
  command: 'terminal.clear' | 'terminal.focus',
  listener: (event: Event) => void,
) {
  const { subscribeCommand } = useTerminalRendererHost()
  const listenerRef = useLatestRef(listener)
  useEffect(
    () => subscribeCommand(command, (event) => listenerRef.current(event)),
    [command, listenerRef, subscribeCommand],
  )
}
