import { defineDoc, type TaskId, type Tx } from '@earendil-works/pi-durable'
import type { SnoozeCard } from './contracts.js'
import { defaultTimingPreferences, type TimingPreferences } from './timing.js'

export type ScopeState = {
  snoozedUntil: number | null
  resumedEpoch: number
  mode: 'off' | 'adaptive'
  level: TimingPreferences['level']
  configuredAt: number
  requestedAt: number | null
  lastProactiveAt: number | null
  card: SnoozeCard | null
  wakeTaskId: TaskId | null
}
export type InitiativeState = {
  timing: TimingPreferences
  appSnoozedUntil: number | null
  haltEpoch: number
  lastPromptAt: number | null
  slots: number[]
  scopes: Record<string, ScopeState>
  restrictionTaskId: TaskId | null
}
export const Initiative = defineDoc<InitiativeState>({
  kind: 'howcode.initiative.policy',
  version: 1,
  scope: 'session',
  checkpointWhen: (_value, _ops, { deltasSinceBase }) => deltasSinceBase >= 64,
  initial: () => ({
    timing: { ...defaultTimingPreferences },
    appSnoozedUntil: null,
    haltEpoch: 0,
    lastPromptAt: null,
    slots: [],
    scopes: {},
    restrictionTaskId: null,
  }),
})

export async function scopeState(tx: Tx, workspaceId: string, now: number) {
  const state = await tx.doc(Initiative)
  state.scopes[workspaceId] ??= {
    snoozedUntil: null,
    resumedEpoch: 0,
    mode: 'off',
    level: 'normal',
    configuredAt: now,
    requestedAt: null,
    lastProactiveAt: null,
    card: null,
    wakeTaskId: null,
  }
  const scope = state.scopes[workspaceId]
  if (!scope) throw new Error('Initiative scope could not be created.')
  return { state, scope }
}

export type Restriction = { allowed: true } | { allowed: false; reason: string; retryAt?: number }

export function restriction(
  state: Readonly<InitiativeState>,
  scope: Readonly<ScopeState>,
  now: number,
): Restriction {
  if (scope.resumedEpoch < state.haltEpoch)
    return {
      allowed: false,
      reason: 'Proactive work is halted. Resume this workspace individually.',
    }
  const until = Math.max(scope.snoozedUntil ?? 0, state.appSnoozedUntil ?? 0)
  if (until > now) return { allowed: false, reason: 'Proactive work is snoozed.', retryAt: until }
  return { allowed: true }
}
