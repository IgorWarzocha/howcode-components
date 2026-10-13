import type {
  TerminalCloseRequest,
  TerminalEvent,
  TerminalOpenRequest,
  TerminalResizeRequest,
  TerminalSessionSnapshot,
} from '../contracts.js'

export type TerminalBridge = {
  listTerminals?: () => Promise<TerminalSessionSnapshot[]>
  openTerminal?: (request: TerminalOpenRequest) => Promise<TerminalSessionSnapshot>
  writeTerminal?: (sessionId: string, data: string) => Promise<void>
  resizeTerminal?: (request: TerminalResizeRequest) => Promise<void>
  closeTerminal?: (request: TerminalCloseRequest) => Promise<void>
  subscribeTerminal?: (listener: (event: TerminalEvent) => void) => () => void
}

export function createTerminalClient(bridge: () => TerminalBridge | undefined) {
  return {
    listDesktopTerminals: async () => (await bridge()?.listTerminals?.()) ?? [],
    openDesktopTerminal: async (request: TerminalOpenRequest) =>
      (await bridge()?.openTerminal?.(request)) ?? null,
    writeDesktopTerminal: async (sessionId: string, data: string) => {
      await bridge()?.writeTerminal?.(sessionId, data)
    },
    resizeDesktopTerminal: async (request: TerminalResizeRequest) => {
      await bridge()?.resizeTerminal?.(request)
    },
    closeDesktopTerminal: async (request: TerminalCloseRequest) => {
      await bridge()?.closeTerminal?.(request)
    },
    subscribeDesktopTerminal: (listener: (event: TerminalEvent) => void) =>
      bridge()?.subscribeTerminal?.(listener) ?? (() => undefined),
  }
}
export type TerminalClient = ReturnType<typeof createTerminalClient>
