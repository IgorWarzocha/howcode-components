import type { PluginRendererHost } from '@howaboua/howcode-sdk/plugins'
import { useCallback, useEffect, useRef, useState } from 'react'
import { type InitiativeView, object, type ScopeView, string, timestamp } from './contracts.js'
import { type TimingPreferences, validateTimingPreferences } from './timing.js'

export type Perform = (method: string, payload: unknown) => Promise<boolean>

export function decodeLevel(value: unknown): TimingPreferences['level'] {
  if (value !== 'off' && value !== 'low' && value !== 'normal' && value !== 'high')
    throw new Error('Invalid initiative level.')
  return value
}
function nullableTime(value: unknown) {
  return value === null ? null : timestamp(value)
}
function decodeCard(value: unknown): ScopeView['card'] {
  if (value === null) return null
  const card = object(value)
  if (!Array.isArray(card.choices)) throw new Error('Invalid snooze choices.')
  const choices = card.choices.map((entry: unknown) => {
    const choice = object(entry)
    return {
      id: string(choice.id, 'snooze choice'),
      label: string(choice.label, 'snooze label'),
      until: timestamp(choice.until),
      resolved: string(choice.resolved, 'resolved snooze date'),
    }
  })
  if (new Set(choices.map((choice) => choice.id)).size !== choices.length)
    throw new Error('Duplicate snooze choices.')
  return { id: string(card.id, 'snooze card'), choices }
}
function decodeScope(value: unknown): ScopeView {
  const scope = object(value)
  if (typeof scope.halted !== 'boolean' || (scope.mode !== 'off' && scope.mode !== 'adaptive'))
    throw new Error('Invalid workspace initiative policy.')
  return {
    workspaceId: string(scope.workspaceId, 'workspace'),
    name: string(scope.name, 'workspace name'),
    snoozedUntil: nullableTime(scope.snoozedUntil),
    halted: scope.halted,
    mode: scope.mode,
    level: decodeLevel(scope.level),
    card: decodeCard(scope.card),
  }
}
function decodeView(value: unknown): InitiativeView {
  const view = object(value)
  if (
    typeof view.haltEpoch !== 'number' ||
    !Number.isSafeInteger(view.haltEpoch) ||
    view.haltEpoch < 0
  )
    throw new Error('Invalid initiative halt generation.')
  const timezone = string(view.timezone, 'server timezone')
  new Intl.DateTimeFormat(undefined, { timeZone: timezone }).format(0)
  if (!Array.isArray(view.scopes)) throw new Error('Invalid initiative scopes.')
  const scopes = view.scopes.map(decodeScope)
  if (new Set(scopes.map((scope) => scope.workspaceId)).size !== scopes.length)
    throw new Error('Duplicate initiative scopes.')
  return {
    timing: validateTimingPreferences(view.timing),
    appSnoozedUntil: nullableTime(view.appSnoozedUntil),
    haltEpoch: view.haltEpoch,
    timezone,
    scopes,
  }
}
export function resolvedDate(until: number, timezone: string) {
  return `${new Intl.DateTimeFormat(undefined, {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: timezone,
  }).format(until)} · ${timezone}`
}

export function useInitiative(
  host: PluginRendererHost,
  workspaceId?: string,
  conversationId?: string,
) {
  const [view, setView] = useState<InitiativeView | null>(null)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const operation = useRef(false)
  const requestVersion = useRef(0)
  const refresh = useCallback(async () => {
    const version = ++requestVersion.current
    try {
      const next = decodeView(await host.request<unknown>('view', { workspaceId, conversationId }))
      if (version === requestVersion.current) {
        setView(next)
        setLoadError('')
      }
    } catch (failure) {
      if (version === requestVersion.current) {
        setView(null)
        setLoadError(failure instanceof Error ? failure.message : String(failure))
      }
    }
  }, [host, workspaceId, conversationId])
  useEffect(() => {
    const unsubscribe = host.subscribe((event) => {
      if (event && typeof event === 'object' && 'type' in event && event.type === 'initiative')
        void refresh()
    })
    void refresh()
    return () => {
      ++requestVersion.current
      unsubscribe()
    }
  }, [host, refresh])
  useEffect(() => {
    if (!view) return
    const now = Date.now()
    const deadlines = [
      view.appSnoozedUntil,
      ...view.scopes.map((scope) => scope.snoozedUntil),
    ].filter((at): at is number => at !== null && at > now)
    if (deadlines.length === 0) return
    const expiry = setTimeout(
      () => void refresh(),
      Math.min(2_147_483_647, Math.max(1, Math.min(...deadlines) - now + 1)),
    )
    return () => clearTimeout(expiry)
  }, [view, refresh])
  const perform: Perform = async (method, payload) => {
    if (operation.current) return false
    operation.current = true
    setBusy(true)
    setActionError('')
    try {
      await host.request<unknown>(method, payload)
      await refresh()
      return true
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : String(failure))
      return false
    } finally {
      operation.current = false
      setBusy(false)
    }
  }
  return {
    view,
    error: actionError || loadError,
    busy,
    perform,
    retry: () => {
      void refresh()
    },
  }
}
