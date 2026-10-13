import * as Cause from 'effect/Cause'
import * as Deferred from 'effect/Deferred'
import * as Effect from 'effect/Effect'
import * as FetchHttpClient from 'effect/http/FetchHttpClient'
import * as HttpClient from 'effect/http/HttpClient'
import * as HttpClientRequest from 'effect/http/HttpClientRequest'
import * as Layer from 'effect/Layer'
import * as PubSub from 'effect/PubSub'
import * as RpcClient from 'effect/rpc/RpcClient'
import * as RpcSerialization from 'effect/rpc/RpcSerialization'
import * as Stream from 'effect/Stream'
import { TerminalError, type TerminalEvent, type TerminalOperation } from '../contracts.js'
import { TerminalRpcGroup } from '../rpc.js'
import type { TerminalServiceHost } from './host.js'
import { Service } from './service.js'

/** Connection scopes retire with a backend generation; the owner retains its PTYs. */
export function remoteLayer(url: string, token: string, host: TerminalServiceHost) {
  const protocol = RpcClient.layerProtocolHttp({
    url,
    transformClient: (client) =>
      HttpClient.mapRequest(
        client,
        HttpClientRequest.setHeader('authorization', `Bearer ${token}`),
      ),
  }).pipe(Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson]))
  return Layer.effect(
    Service,
    Effect.gen(function* () {
      const client = yield* RpcClient.make(TerminalRpcGroup)
      const events = yield* PubSub.unbounded<TerminalEvent>()
      const ready = yield* Deferred.make<void, TerminalError>()
      const operation = <A, E>(name: TerminalOperation, effect: Effect.Effect<A, E>) =>
        effect.pipe(
          Effect.mapError(
            (error) => new TerminalError({ operation: name, message: String(error) }),
          ),
        )
      yield* client['terminal.events']({}).pipe(
        Stream.runForEach((message) =>
          message._tag === 'Ready'
            ? Deferred.succeed(ready, undefined)
            : PubSub.publish(events, message.event),
        ),
        Effect.catchCause((cause) =>
          Cause.hasInterrupts(cause)
            ? Effect.interrupt
            : Effect.gen(function* () {
                const error = new TerminalError({
                  operation: 'subscribeEvents',
                  message: String(cause),
                })
                yield* Deferred.fail(ready, error)
                yield* Effect.logError('Dev terminal event connection stopped', cause)
              }),
        ),
        Effect.andThen(
          Deferred.fail(
            ready,
            new TerminalError({
              operation: 'subscribeEvents',
              message: 'Dev terminal event stream ended before becoming ready.',
            }),
          ),
        ),
        Effect.forkScoped,
      )
      yield* Deferred.await(ready).pipe(Effect.timeout('15 seconds'))
      return Service.of({
        events: Stream.fromPubSub(events),
        eventSubscription: PubSub.subscribe(events),
        closeAll: () => operation('closeAll', client['terminal.closeAll']({})),
        close: (request) => operation('close', client['terminal.close'](request)),
        list: () => operation('list', client['terminal.list']({})),
        open: (request) =>
          operation(
            'open',
            Effect.tryPromise({
              try: () =>
                host.withDirectoryActivity(request.directoryId, () =>
                  Effect.runPromise(client['terminal.open'](request)),
                ),
              catch: (error) => error,
            }),
          ),
        resize: (sessionId, cols, rows) =>
          operation('resize', client['terminal.resize']({ sessionId, cols, rows })),
        status: (sessionId) => operation('status', client['terminal.status']({ sessionId })),
        write: (sessionId, data) =>
          operation('write', client['terminal.write']({ sessionId, data })),
      })
    }),
  ).pipe(Layer.provide(protocol))
}
