import * as Effect from 'effect/Effect'
import * as Exit from 'effect/Exit'
import * as HttpEffect from 'effect/http/HttpEffect'
import * as RpcSerialization from 'effect/rpc/RpcSerialization'
import * as RpcServer from 'effect/rpc/RpcServer'
import * as Scope from 'effect/Scope'
import { TerminalRpcGroup } from '../rpc.js'
import type { TerminalServiceHost } from './host.js'
import { createTerminalRpcHandlers } from './rpc-handlers.js'
import { createTerminalRuntime } from './runtime.js'

export async function createDevTerminalOwner(host: TerminalServiceHost) {
  const runtime = createTerminalRuntime(host)
  const scope = Scope.makeUnsafe()
  try {
    const terminal = await runtime.getTerminalEffectService()
    const handler = await Effect.runPromise(
      RpcServer.toHttpEffect(TerminalRpcGroup).pipe(
        Effect.provide(TerminalRpcGroup.toLayer(createTerminalRpcHandlers(terminal))),
        Effect.provide(RpcSerialization.layerNdjson),
        Effect.provideService(Scope.Scope, scope),
      ),
    )
    return {
      handle: HttpEffect.toWebHandler(handler),
      async dispose() {
        try {
          await Effect.runPromise(Scope.close(scope, Exit.void))
        } finally {
          await runtime.disposeTerminalRuntime()
        }
      },
    }
  } catch (error) {
    await Effect.runPromise(Scope.close(scope, Exit.void))
    await runtime.disposeTerminalRuntime()
    throw error
  }
}
