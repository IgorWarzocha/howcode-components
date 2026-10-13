import type { TerminalRpcResponse } from '../rpc.js'
import { createTerminalHostComponent } from './host-component.js'
import type { TerminalRuntime } from './runtime.js'

export function createTerminalServiceComponent(
  runtime: TerminalRuntime,
  send: (message: TerminalRpcResponse) => void,
) {
  const rpc = createTerminalHostComponent(runtime, send)
  let disposal: Promise<void> | undefined
  return {
    write: rpc.write,
    dispose(reason: 'retire' | 'shutdown' = 'shutdown') {
      disposal ??= (async () => {
        const failures: unknown[] = []
        const captureFailure = (error: unknown) => {
          failures.push(error)
        }
        // RPC drain precedes sessions. Scoped runtime disposal is always last.
        await rpc.dispose().catch(captureFailure)
        if (reason === 'retire' || !runtime.externallyOwned)
          await runtime.closeAllTerminals(reason === 'retire').catch(captureFailure)
        await runtime.disposeTerminalRuntime().catch(captureFailure)
        if (failures.length > 0)
          throw new AggregateError(failures, 'Failed to dispose terminal component.')
      })()
      return disposal
    },
  }
}
