import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { useCallback, useEffect, useRef, useState } from 'react'
import { decodeView, type View } from './contracts.js'

export function useUsage(host: PluginRendererHost, conversationId: string) {
  const [view, setView] = useState<View | null>(null)
  const [error, setError] = useState('')
  const refresher = useRef<(() => void) | null>(null)
  const refresh = useCallback(() => refresher.current?.(), [])
  useEffect(() => {
    let closed = false
    let loading = false
    let dirty = false
    function failed(failure: unknown) {
      if (closed) return
      setError(failure instanceof Error ? failure.message : String(failure))
    }
    async function load() {
      if (closed) return
      try {
        const next = decodeView(await host.request('view', { conversationId }))
        if (!closed) {
          setView(next)
          setError('')
        }
      } catch (failure) {
        failed(failure)
      }
    }
    async function update() {
      dirty = true
      if (loading) return
      loading = true
      while (dirty && !closed) {
        dirty = false
        await load()
      }
      loading = false
    }
    refresher.current = () => {
      void update()
    }
    const unsubscribe = host.subscribe((event) => {
      if (
        event &&
        typeof event === 'object' &&
        'type' in event &&
        event.type === 'tool-usage' &&
        'conversationId' in event &&
        event.conversationId === conversationId
      )
        void update()
    })
    void update()
    return () => {
      closed = true
      refresher.current = null
      unsubscribe()
    }
  }, [host, conversationId])
  return { view, error, refresh }
}
