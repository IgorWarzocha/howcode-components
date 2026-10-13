import type { TerminalService } from '../contracts.js'

export { TerminalRpcServiceClient } from './rpc-client.js'

export type TerminalRequestHandlers = {
  listTerminals: () => ReturnType<TerminalService['listTerminals']>
  terminalOpen: TerminalService['openTerminal']
  terminalWrite: (request: { sessionId: string; data: string }) => Promise<{ ok: true }>
  terminalResize: (request: {
    sessionId: string
    cols: number
    rows: number
  }) => Promise<{ ok: true }>
  terminalClose: (request: Parameters<TerminalService['closeTerminal']>[0]) => Promise<{ ok: true }>
  terminalStatus: (request: {
    sessionId: string
  }) => ReturnType<TerminalService['getTerminalStatus']>
}

export function createTerminalHandlers(terminalManager: TerminalService): TerminalRequestHandlers {
  return {
    listTerminals: () => terminalManager.listTerminals(),
    terminalOpen: (request) => terminalManager.openTerminal(request),
    terminalWrite: async ({ sessionId, data }) => {
      await terminalManager.writeTerminal(sessionId, data)
      return { ok: true }
    },
    terminalResize: async ({ sessionId, cols, rows }) => {
      await terminalManager.resizeTerminal(sessionId, cols, rows)
      return { ok: true }
    },
    terminalClose: async (request) => {
      await terminalManager.closeTerminal(request)
      return { ok: true }
    },
    terminalStatus: ({ sessionId }) => terminalManager.getTerminalStatus(sessionId),
  }
}
