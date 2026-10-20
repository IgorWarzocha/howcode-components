import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { useCallback, useEffect, useRef, useState } from 'react'
import { type AwarenessConfig, decodeConfig } from './contracts.js'

function errorMessage(failure: unknown) {
  return failure instanceof Error ? failure.message : String(failure)
}

export function useConfiguration(host: PluginRendererHost) {
  const [config, setConfig] = useState<AwarenessConfig | null>(null)
  const [readError, setReadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [pending, setPending] = useState('')
  const operation = useRef<AbortSignal | null>(null)
  const generation = useRef(0)
  const scope = useRef<AbortController | null>(null)
  const refresh = useCallback(async () => {
    const version = ++generation.current
    try {
      const next = decodeConfig(await host.request<unknown>('config', {}))
      if (version === generation.current) {
        setConfig(next)
        setReadError('')
      }
    } catch (failure) {
      if (version === generation.current) setReadError(errorMessage(failure))
    }
  }, [host])
  useEffect(() => {
    const controller = new AbortController()
    scope.current = controller
    setPending('')
    void refresh()
    const unsubscribe = host.subscribe((event) => {
      if (event && typeof event === 'object' && 'type' in event && event.type === 'awareness')
        void refresh()
    })
    return () => {
      controller.abort()
      if (operation.current === controller.signal) operation.current = null
      ++generation.current
      unsubscribe()
    }
  }, [host, refresh])

  async function perform<T>(method: string, payload: unknown, decode: (value: unknown) => T) {
    const signal = scope.current?.signal
    if (operation.current || !signal || signal.aborted) return undefined
    operation.current = signal
    setPending(method)
    setActionError('')
    try {
      let result: T | undefined
      try {
        result = decode(await host.request<unknown>(method, payload))
      } catch (failure) {
        if (!signal.aborted) setActionError(errorMessage(failure))
      }
      if (signal.aborted) return undefined
      // Rejected revisions refresh saved values, never either editor's draft.
      await refresh()
      return signal.aborted ? undefined : result
    } finally {
      if (operation.current === signal) {
        operation.current = null
        setPending('')
      }
    }
  }
  return { config, error: actionError || readError, pending, refresh, perform }
}
export type Configuration = ReturnType<typeof useConfiguration>
