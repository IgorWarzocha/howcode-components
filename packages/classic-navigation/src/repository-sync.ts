import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import type { SidebarRepositorySnapshot } from '@howaboua/howcode-sdk/sidebar-renderer'
import type { SidebarDirectoryTools } from '@howaboua/howcode-sdk/sidebar-worktrees'
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react'
import { getSidebarGitState } from './sidebar-client.js'

function terminalIdentity(value: unknown) {
  if (!value || typeof value !== 'object') return null
  const sessionId = Reflect.get(value, 'sessionId')
  const directoryId = Reflect.get(value, 'directoryId')
  const status = Reflect.get(value, 'status')
  return typeof sessionId === 'string' &&
    typeof directoryId === 'string' &&
    typeof status === 'string'
    ? { sessionId, directoryId, running: status === 'starting' || status === 'running' }
    : null
}

function observeTerminalActivity(
  terminals: Map<string, string>,
  observedSessions: Set<string>,
  event: unknown,
) {
  if (!event || typeof event !== 'object') return null
  const identity = terminalIdentity(Reflect.get(event, 'snapshot'))
  const sessionId = identity?.sessionId ?? Reflect.get(event, 'sessionId')
  if (typeof sessionId !== 'string') return null
  observedSessions.add(sessionId)
  const directoryId = identity?.directoryId ?? terminals.get(sessionId) ?? null
  if (identity?.running) terminals.set(sessionId, identity.directoryId)
  else if (identity || ['exited', 'error', 'cleared'].includes(Reflect.get(event, 'type')))
    terminals.delete(sessionId)
  return directoryId
}

/** A managed Provider owns subscriptions, debounce timers and in-flight publication cancellation. */
export function useSidebarRepositorySync(
  host: PluginRendererHost,
  tools: SidebarDirectoryTools | undefined,
  revision: number,
): SidebarRepositorySnapshot {
  const [snapshot, setSnapshot] = useState<SidebarRepositorySnapshot>({
    state: null,
    loading: false,
  })
  const directoryId = tools?.composerDirectoryId
  const activity = tools?.activity
  const repositoryChanged = useEffectEvent((id: string) => tools?.projection.repositoryChanged(id))
  useEffect(() => {
    if (!(host.enabled && directoryId && activity)) {
      setSnapshot({ state: null, loading: false })
      return
    }
    let disposed = false
    let sequence = revision
    let timer: ReturnType<typeof setTimeout> | undefined
    const terminals = new Map<string, string>()
    const observedSessions = new Set<string>()
    const refresh = () => {
      const request = ++sequence
      setSnapshot((current) => ({
        state: current.state?.directoryId === directoryId ? current.state : null,
        loading: true,
      }))
      void getSidebarGitState(host, directoryId)
        .then((state) => {
          if (!disposed && sequence === request) setSnapshot({ state, loading: false })
        })
        .catch((error) => {
          if (!disposed && sequence === request) {
            setSnapshot({ state: null, loading: false })
            console.warn('Unable to refresh Sidebar repository state.', error)
          }
        })
    }
    const schedule = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = undefined
        repositoryChanged(directoryId)
        refresh()
      }, 900)
    }
    const unsubscribePlugin = host.subscribe(refresh)
    const unsubscribeDesktop = activity.subscribeDesktop((event) => {
      if (!event || typeof event !== 'object') return
      if (
        Reflect.get(event, 'type') === 'chat-update' &&
        Reflect.get(event, 'directoryId') === directoryId &&
        ['end', 'external'].includes(Reflect.get(event, 'reason'))
      ) {
        repositoryChanged(directoryId)
        refresh()
      }
    })
    const unsubscribeTerminal = activity.subscribeTerminal((event) => {
      const terminalDirectoryId = observeTerminalActivity(terminals, observedSessions, event)
      if (terminalDirectoryId === directoryId) schedule()
    })
    void activity
      .listTerminals()
      .then((value) => {
        if (disposed || !Array.isArray(value)) return
        for (const item of value) {
          const identity = terminalIdentity(item)
          if (identity?.running && !observedSessions.has(identity.sessionId))
            terminals.set(identity.sessionId, identity.directoryId)
        }
      })
      .catch((error) => {
        if (!disposed)
          console.warn('Unable to subscribe Sidebar terminal repository activity.', error)
      })
    refresh()
    return () => {
      disposed = true
      if (timer) clearTimeout(timer)
      unsubscribePlugin()
      unsubscribeDesktop()
      unsubscribeTerminal()
      terminals.clear()
    }
  }, [host, directoryId, activity, revision])
  const updateRepository = useCallback(
    (next: import('react').SetStateAction<SidebarRepositorySnapshot['state']>) => {
      setSnapshot((current) => {
        const state = typeof next === 'function' ? next(current.state) : next
        if (state && state.directoryId !== directoryId) return current
        return current.state === state ? current : { ...current, state }
      })
    },
    [directoryId],
  )
  const setLoading = useCallback(
    (next: import('react').SetStateAction<boolean>) =>
      setSnapshot((current) => {
        const loading = typeof next === 'function' ? next(current.loading) : next
        return current.loading === loading ? current : { ...current, loading }
      }),
    [],
  )
  return useMemo(
    () => ({ ...snapshot, updateRepository, setLoading }),
    [snapshot, updateRepository, setLoading],
  )
}
