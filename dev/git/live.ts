import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'

export async function liveRequest<Result>(method: string, payload: unknown): Promise<Result> {
  const response = await fetch('/api/request', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ method, payload }),
  })
  const body: unknown = await response.json()
  if (!body || typeof body !== 'object') throw new Error('Invalid Git service response.')
  if ('error' in body) throw new Error(String(body.error))
  if (!(response.ok && 'result' in body)) throw new Error('Git service request failed.')
  // Result is the public contribution's typed protocol, not a second transport DTO.
  return body.result as Result
}

export function createLiveHost() {
  const listeners = new Set<(event: unknown) => void>()
  let ready: Promise<void> | null = null
  return {
    host: {
      enabled: true,
      retain: false,
      async request<Result>(method: string, payload: unknown) {
        if (method === 'startDirectoryDiffStream') {
          if (!ready) throw new Error('Live Git event transport is not connected.')
          await ready
        }
        return liveRequest<Result>(method, payload)
      },
      subscribe(listener) {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
      subscribeCommand: () => () => undefined,
    } satisfies PluginRendererHost,
    connect(onError: (message: string) => void) {
      const source = new EventSource('/api/events')
      ready = new Promise<void>((resolve, reject) => {
        source.onopen = () => resolve()
        source.onerror = () => {
          const message = 'Live Git event connection lost. Check the service and reload.'
          onError(message)
          reject(new Error(message))
        }
      })
      // Report a connection failure even when no stream has requested readiness yet.
      void ready.catch(() => undefined)
      source.onmessage = (message) => {
        try {
          const event: unknown = JSON.parse(message.data)
          for (const listener of listeners) listener(event)
        } catch (error) {
          onError(error instanceof Error ? error.message : 'Invalid Git event.')
        }
      }
      return () => {
        source.close()
        ready = null
        listeners.clear()
      }
    },
  }
}
