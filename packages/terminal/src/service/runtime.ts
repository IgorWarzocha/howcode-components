import * as Effect from 'effect/Effect'
import * as Fiber from 'effect/Fiber'
import * as ManagedRuntime from 'effect/ManagedRuntime'
import * as Stream from 'effect/Stream'
import type { TerminalEvent, TerminalService } from '../contracts.js'
import type { TerminalServiceHost } from './host.js'
import { remoteLayer } from './remote.js'
import { liveLayer, Service } from './service.js'

export function createTerminalRuntime(host: TerminalServiceHost) {
  const {
    HOWCODE_DEV_RUNTIME: devRuntime,
    HOWCODE_DEV_TERMINAL_URL: terminalUrl,
    HOWCODE_DEV_TERMINAL_TOKEN: terminalToken,
  } = process.env
  const externallyOwned = Boolean(terminalUrl)
  if (terminalUrl && !terminalToken) throw new Error('Missing dev terminal owner token.')
  if (terminalUrl && devRuntime !== '1') throw new Error('External terminal ownership is dev-only.')
  const runtime = ManagedRuntime.make(
    terminalUrl && terminalToken ? remoteLayer(terminalUrl, terminalToken, host) : liveLayer(host),
  )
  let demanded = false

  function run<A, E>(evaluate: (service: Service['Service']) => Effect.Effect<A, E>) {
    demanded = true
    return runtime.runPromise(Effect.flatMap(Service, evaluate))
  }

  const closeAllTerminals = (includeUndemandedOwner = false): Promise<void> =>
    demanded || includeUndemandedOwner ? run((service) => service.closeAll()) : Promise.resolve()

  const closeTerminal: TerminalService['closeTerminal'] = (request) =>
    run((service) => service.close(request))

  const getTerminalStatus: TerminalService['getTerminalStatus'] = (sessionId) =>
    run((service) => service.status(sessionId))

  const listTerminals: TerminalService['listTerminals'] = () => run((service) => service.list())

  const openTerminal: TerminalService['openTerminal'] = (request) =>
    run((service) => service.open(request))

  const resizeTerminal: TerminalService['resizeTerminal'] = (sessionId, cols, rows) =>
    run((service) => service.resize(sessionId, cols, rows))

  const writeTerminal: TerminalService['writeTerminal'] = (sessionId, data) =>
    run((service) => service.write(sessionId, data))

  function subscribeTerminalEvents(listener: (event: TerminalEvent) => void) {
    demanded = true
    const fiber = runtime.runFork(
      Effect.flatMap(Service, (service) =>
        service.events.pipe(Stream.runForEach((event) => Effect.sync(() => listener(event)))),
      ),
    )
    return () => {
      runtime.runFork(Fiber.interrupt(fiber))
    }
  }

  function getTerminalEffectService() {
    return run((service) => Effect.succeed(service))
  }

  function disposeTerminalRuntime() {
    return runtime.dispose()
  }

  return {
    closeAllTerminals,
    closeTerminal,
    getTerminalStatus,
    listTerminals,
    openTerminal,
    resizeTerminal,
    writeTerminal,
    subscribeTerminalEvents,
    getTerminalEffectService,
    disposeTerminalRuntime,
    externallyOwned,
  }
}
export type TerminalRuntime = ReturnType<typeof createTerminalRuntime>
