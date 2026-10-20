import type { Tx } from '@earendil-works/pi-durable'
import type { InputAdmissionPolicy, InputPolicyRequest } from '@howaboua/howcode-sdk/input-delivery'
import {
  Initiative,
  type InitiativeState,
  restriction,
  type ScopeState,
  scopeState,
} from './state.js'
import { genericDeadline, recordPrompt } from './timing.js'

export function nextOpportunity(
  state: Readonly<InitiativeState>,
  scope: Readonly<ScopeState>,
  now: number,
) {
  if (scope.mode !== 'adaptive') return null
  return genericDeadline({
    preferences: { ...state.timing, level: scope.level },
    activity: { lastPromptAt: state.lastPromptAt, slots: state.slots },
    lastProactiveAt: scope.lastProactiveAt ?? scope.configuredAt,
    requestedAt: scope.requestedAt,
    now,
  })
}

async function evaluate(tx: Tx, request: InputPolicyRequest) {
  const { state, scope } = await scopeState(tx, request.scopeId, request.now)
  const restricted = restriction(state, scope, request.now)
  if (!restricted.allowed)
    return {
      status: 'blocked' as const,
      reason: restricted.reason,
      ...('retryAt' in restricted ? { retryAt: restricted.retryAt } : {}),
    }
  if (request.kind !== 'generic') return { status: 'accepted' as const }
  if (request.residentBusy)
    return {
      status: 'blocked' as const,
      reason: 'The resident is already working.',
      retryAt: request.now + 60_000,
    }
  if (request.explicitReady)
    return {
      status: 'blocked' as const,
      reason: 'Explicit scheduled work has priority.',
      retryAt: request.now + 60_000,
    }
  const eligibleAt = nextOpportunity(state, scope, request.now)
  if (eligibleAt === null)
    return { status: 'blocked' as const, reason: 'Generic initiative is off.' }
  if (eligibleAt > request.now)
    return {
      status: 'blocked' as const,
      reason: 'Generic initiative is postponed.',
      retryAt: eligibleAt,
    }
  return { status: 'accepted' as const }
}

const accepted: InputAdmissionPolicy['accepted'] = async (tx, request) => {
  if (request.kind === 'reminder') return
  const { scope } = await scopeState(tx, request.scopeId, request.now)
  const receiptId = `task:${request.taskId}`
  // Native receipt rejoin is authoritative; this guard also makes repeated composed callbacks harmless.
  if (scope.lastReceiptId === receiptId) return
  scope.lastReceiptId = receiptId
  scope.lastProactiveAt = Math.max(scope.lastProactiveAt ?? 0, request.now)
}

export const inputPolicy = {
  evaluate,
  accepted,
  humanPrompt: async (tx, prompt) => {
    const state = await tx.doc(Initiative)
    const activity = recordPrompt(
      { lastPromptAt: state.lastPromptAt, slots: state.slots },
      prompt.at,
    )
    state.lastPromptAt = activity.lastPromptAt
    state.slots = [...activity.slots]
  },
} satisfies InputAdmissionPolicy
