import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { useCallback, useEffect, useRef, useState } from 'react'
import { decodeResidentView, type ResidentView } from './resident-contracts.js'

export function useResident(host: PluginRendererHost) {
  const [view, setView] = useState<ResidentView | null>(null)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const mutation = useRef(false)
  const version = useRef(0)
  const refresh = useCallback(async () => {
    const request = ++version.current
    try {
      const next = decodeResidentView(await host.request<unknown>('resident-view', {}))
      if (request === version.current) {
        setView(next)
        setLoadError('')
      }
    } catch (failure) {
      if (request === version.current)
        setLoadError(failure instanceof Error ? failure.message : String(failure))
    }
  }, [host])
  useEffect(() => {
    void refresh()
    const unsubscribe = host.subscribe(() => void refresh())
    return () => {
      ++version.current
      unsubscribe()
    }
  }, [host, refresh])

  async function perform<T>(method: string, payload: unknown, decode: (value: unknown) => T) {
    if (mutation.current) return undefined
    mutation.current = true
    setPending(true)
    setError('')
    try {
      const result = decode(await host.request<unknown>(method, payload))
      await refresh()
      return result
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
      await refresh()
      return undefined
    } finally {
      mutation.current = false
      setPending(false)
    }
  }
  function reload() {
    setError('')
    return refresh()
  }
  return { view, error: error || loadError, pending, perform, refresh: reload }
}
