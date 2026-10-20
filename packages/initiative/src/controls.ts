import { randomUUID } from 'node:crypto'
import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import type { Harness } from '@earendil-works/pi-durable'
import type { PluginConversations } from '@howaboua/howcode-sdk/plugins'
import { object, positive, snoozeChoices, string, timestamp } from './contracts.js'
import { Initiative, scopeState } from './state.js'
import { validateTimingPreferences } from './timing.js'

export function createControls(
  runtime: () => Harness,
  conversations: PluginConversations,
  changed: () => void,
  reconcile: () => Promise<void>,
) {
  async function workspace(payload: unknown): Promise<string> {
    const input = object(payload)
    const id =
      input.workspaceId === undefined
        ? (await conversations.get(string(input.conversationId, 'conversation ID'))).workspaceId
        : string(input.workspaceId, 'workspace ID')
    if (!(id && (await conversations.workspaces()).some((item) => item.id === id)))
      throw new Error('Initiative requires an existing workspace.')
    return id
  }
  async function mutateScope(
    payload: unknown,
    change: (
      scope: Awaited<ReturnType<typeof scopeState>>['scope'],
      state: Awaited<ReturnType<typeof scopeState>>['state'],
    ) => void,
  ) {
    const id = await workspace(payload)
    await runtime().commit(async (tx) => {
      const { state, scope } = await scopeState(tx, id, Date.now())
      change(scope, state)
    }, BACKGROUND_CONTEXT)
    changed()
    return { workspaceId: id }
  }
  async function presentCard(payload: unknown) {
    const card = { id: randomUUID(), choices: snoozeChoices(Date.now()) }
    const result = await mutateScope(payload, (scope) => {
      scope.card = card
    })
    return { ...result, card }
  }
  function until(input: Record<string, unknown>) {
    const supplied = [input.until, input.durationHours, input.durationDays].filter(
      (value) => value !== undefined,
    )
    if (supplied.length !== 1) throw new Error('Choose one snooze deadline, hours or days.')
    const deadline =
      input.until === undefined
        ? Date.now() +
          (input.durationHours === undefined
            ? positive(input.durationDays, 'days') * 24 * 60 * 60_000
            : positive(input.durationHours, 'hours') * 60 * 60_000)
        : timestamp(input.until)
    if (!Number.isFinite(new Date(deadline).getTime()) || deadline <= Date.now())
      throw new Error('Choose a snooze deadline in the future.')
    return deadline
  }
  return {
    workspace,
    presentCard,
    snooze: async (payload: unknown) => {
      const input = object(payload)
      const deadline = until(input)
      return mutateScope(payload, (scope) => {
        if (input.cardId !== undefined && scope.card?.id !== input.cardId)
          throw new Error('This snooze card was replaced. Reload the current card.')
        scope.snoozedUntil = deadline
        scope.card = null
      })
    },
    resume: async (payload: unknown) => {
      const input = object(payload)
      if (input.endSnooze !== undefined && typeof input.endSnooze !== 'boolean')
        throw new Error('Expected endSnooze to be a boolean.')
      const result = await mutateScope(payload, (scope, state) => {
        // Releasing an indefinite halt never consumes an independently ageing local snooze.
        if (input.endSnooze === true) scope.snoozedUntil = null
        scope.resumedEpoch = state.haltEpoch
      })
      await reconcile()
      return result
    },
    dismissCard: (payload: unknown) => {
      const id = string(object(payload).cardId, 'card ID')
      return mutateScope(payload, (scope) => {
        if (scope.card?.id === id) scope.card = null
      })
    },
    settings: async (payload: unknown) => {
      const timing = validateTimingPreferences(object(payload).timing)
      await runtime().commit(async (tx) => {
        const state = await tx.doc(Initiative)
        state.timing = { ...timing }
      }, BACKGROUND_CONTEXT)
      changed()
      return { timing }
    },
    appSnooze: async (payload: unknown) => {
      const deadline = until(object(payload))
      await runtime().commit(async (tx) => {
        const state = await tx.doc(Initiative)
        state.appSnoozedUntil = deadline
      }, BACKGROUND_CONTEXT)
      changed()
      return { until: deadline }
    },
    clearAppSnooze: async () => {
      await runtime().commit(async (tx) => {
        const state = await tx.doc(Initiative)
        state.appSnoozedUntil = null
      }, BACKGROUND_CONTEXT)
      changed()
      await reconcile()
    },
    halt: async () => {
      await runtime().commit(async (tx) => {
        const state = await tx.doc(Initiative)
        state.haltEpoch += 1
      }, BACKGROUND_CONTEXT)
      changed()
    },
    nextCheckin: async (payload: unknown) => {
      const requestedAt = timestamp(object(payload).at)
      return mutateScope(payload, (scope) => {
        scope.requestedAt = requestedAt
      })
    },
  }
}
