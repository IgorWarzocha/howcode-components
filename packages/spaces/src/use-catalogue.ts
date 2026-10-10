import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { useEffect, useRef, useState } from 'react'
import { decodeBatch, decodeListing, type Listing, type Target } from './contracts.js'

export function useCatalogue(host: PluginRendererHost) {
  const [catalogue, setCatalogue] = useState<Listing>({ entries: [], collections: [], errors: [] })
  const [error, setError] = useState('')
  const [loadState, setLoadState] = useState<
    { phase: 'loading' | 'ready' } | { phase: 'error'; message: string }
  >({ phase: 'loading' })
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const refreshCounter = useRef(0)
  useEffect(() => {
    let alive = true
    const refresh = () => {
      const ticket = ++refreshCounter.current
      void host
        .request<unknown>('list', {})
        .then((value) => {
          const received = decodeListing(value)
          if (alive && ticket === refreshCounter.current) {
            setCatalogue(received)
            setLoadState({ phase: 'ready' })
          }
        })
        .catch((failure: unknown) => {
          if (alive && ticket === refreshCounter.current) {
            setLoadState({
              phase: 'error',
              message: failure instanceof Error ? failure.message : String(failure),
            })
          }
        })
    }
    refresh()
    const unsubscribe = host.subscribe(refresh)
    return () => {
      alive = false
      unsubscribe()
    }
  }, [host])
  async function perform(run: () => Promise<void>) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await run()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  async function batch(operation: 'remove' | 'keepLatest', targets: Target[]) {
    const result = decodeBatch(await host.request<unknown>('batch', { operation, targets }))
    // An event-triggered listing started before this response must not overwrite its batch outcome.
    ++refreshCounter.current
    const failures = result.results.filter((item) => item.error !== null)
    setCatalogue(result.listing)
    setStatus(`${result.results.length - failures.length} succeeded. ${failures.length} failed.`)
    setError(failures.map((item) => `${item.id}: ${item.error}`).join('\n'))
    return new Set(failures.map((item) => JSON.stringify([item.producer, item.id])))
  }
  return {
    catalogue,
    loading: loadState.phase === 'loading',
    error: [loadState.phase === 'error' ? loadState.message : '', error].filter(Boolean).join('\n'),
    status,
    busy,
    perform,
    batch,
    setStatus,
  }
}
