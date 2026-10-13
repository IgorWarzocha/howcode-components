/** Shell transport callbacks; the terminal component decodes its own snapshots and events. */
export type TerminalRendererPort = {
  client: {
    listDesktopTerminals: () => Promise<unknown>
    openDesktopTerminal: (request: {
      directoryId: string
      conversationId?: string | null
      cwd?: string | null
      cols: number
      rows: number
      env?: Record<string, string>
    }) => Promise<unknown>
    writeDesktopTerminal: (sessionId: string, data: string) => Promise<void>
    resizeDesktopTerminal: (request: {
      sessionId: string
      cols: number
      rows: number
    }) => Promise<void>
    closeDesktopTerminal: (request: {
      sessionId: string
      deleteHistory?: boolean
      force?: boolean
    }) => Promise<void>
    subscribeDesktopTerminal: (listener: (event: unknown) => void) => () => void
  }
  subscribeTheme: (listener: () => void) => () => void
  openExternal: (uri: string) => Promise<boolean>
}

export type TerminalPanelProps = {
  directoryId: string
  conversationId: string | null
  onClose: () => void
  hoverToFocus?: boolean
  hoverToBlur?: boolean
}
export type TerminalDrawerProps = TerminalPanelProps & {
  drawerPresent: boolean
  drawerVisible: boolean
  compactMode: boolean
}
export type TerminalComposerControlProps = { visible: boolean; onToggle: () => void }
