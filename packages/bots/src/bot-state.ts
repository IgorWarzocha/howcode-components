import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { useCallback, useEffect, useRef, useState } from 'react'
import { type BotView, decodeView } from './contracts.js'

export function useBot(
  host: PluginRendererHost,
  target: { workspaceId: string } | { conversationId: string },
) {
  const [view, setView] = useState<BotView | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const mutation = useRef(false)
  const loadVersion = useRef(0)
  const workspaceId = 'workspaceId' in target ? target.workspaceId : undefined
  const conversationId = 'conversationId' in target ? target.conversationId : undefined
  const refresh = useCallback(async () => {
    const version = ++loadVersion.current
    try {
      const next = decodeView(await host.request<unknown>('view', { workspaceId, conversationId }))
      if (version === loadVersion.current) {
        setView(next)
        setError('')
      }
    } catch (failure) {
      if (version === loadVersion.current)
        setError(failure instanceof Error ? failure.message : String(failure))
    }
  }, [host, workspaceId, conversationId])
  useEffect(() => {
    void refresh()
    const unsubscribe = host.subscribe(() => {
      void refresh()
    })
    return () => {
      ++loadVersion.current
      unsubscribe()
    }
  }, [host, refresh])
  async function perform<T>(method: string, payload: unknown, decode: (value: unknown) => T) {
    if (mutation.current) return undefined
    mutation.current = true
    setBusy(true)
    setError('')
    try {
      const result = decode(await host.request<unknown>(method, payload))
      await refresh()
      return result
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
      return undefined
    } finally {
      mutation.current = false
      setBusy(false)
    }
  }
  return { view, error, busy, perform }
}
