import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import { type Harness, LiveDoc } from '@earendil-works/pi-durable'
import type { createPulses, PulseCatalogItem } from '@howaboua/pi-durable-pulses'
import { object, type PulseView, string } from './contracts.js'

export function workspaceFromKey(value: string): string {
  const identity: unknown = JSON.parse(value)
  if (!Array.isArray(identity) || identity.length !== 2 || typeof identity[1] !== 'string')
    throw new Error('Invalid pulse workspace reference.')
  return string(identity[0], 'pulse workspace reference')
}
function definitionFields(definition: PulseCatalogItem) {
  if (definition.status === 'invalid')
    return {
      body: '',
      schedule: '',
      quietHours: null,
      enabled: false,
      error: definition.error,
    }
  const time = (minute: number) =>
    `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
  return {
    body: definition.body,
    schedule: definition.scheduleText,
    quietHours: definition.quietHours
      ? `${time(definition.quietHours.startMinute)}–${time(definition.quietHours.endMinute)}`
      : null,
    enabled: definition.enabled,
    error: null,
  }
}
type Observation = Awaited<ReturnType<ReturnType<typeof createPulses>['observe']>>[number]
function activity(task: Observation['task'], working: boolean, observed?: Observation) {
  if (working) return 'Running'
  if (observed?.blocked) return `Waiting · ${observed.blocked.reason}`
  if (observed?.pending) return `Queued · ${observed.pending.count} scheduled occurrences`
  if (observed?.disposition && observed.disposition.at >= (observed.lastRunAt ?? 0))
    return `${observed.disposition.status} · ${observed.disposition.reason}`
  if (task?.state.status === 'terminal') {
    const outcome = task.state.outcome
    if (outcome.status !== 'completed') return outcome.status
    const receipt = object(outcome.result)
    if (receipt.status === 'done') return 'Completed'
    if (receipt.status === 'aborted') return 'Aborted'
    if (receipt.status === 'unanswered')
      return `Unanswered · ${string(receipt.reason, 'native outcome reason')}`
    throw new Error('Invalid native pulse outcome.')
  }
  return 'Not run yet'
}

function appendObsolete(views: PulseView[], observed: Observation[], workspaceId: string) {
  for (const item of observed) {
    if (workspaceFromKey(item.key) !== workspaceId || !item.disposition) continue
    const identity: unknown = JSON.parse(item.key)
    if (!Array.isArray(identity)) throw new Error('Invalid pulse reference.')
    const id = string(identity[1], 'pulse ID')
    if (views.some((existing) => existing.id === id)) continue
    const working = Boolean(item.task && item.task.state.status !== 'terminal')
    views.push({
      id,
      title: id,
      path: item.current ? `${item.current.pulseHome}/PULSE.md` : `pulses/${id}/PULSE.md`,
      body: 'The definition is no longer available. Existing conversations and files are preserved.',
      schedule: 'Not scheduled',
      quietHours: null,
      enabled: false,
      error: null,
      conversationId: item.current ? String(item.current.conversationId) : null,
      history: item.history.map((reference) => String(reference.conversationId)),
      activity: activity(item.task, working, item),
      working,
    })
  }
}

export async function workspaceView(
  harness: Harness,
  pulses: ReturnType<typeof createPulses>,
  workspaceId: string,
) {
  const [catalog, observed] = await Promise.all([
    pulses.catalog(BACKGROUND_CONTEXT),
    pulses.observe(BACKGROUND_CONTEXT),
  ])
  const key = (id: string) => JSON.stringify([workspaceId, id])
  const views: PulseView[] = await Promise.all(
    catalog
      .filter((definition) => definition.bindingKey === workspaceId)
      .map(async (definition) => {
        const observedPulse = observed.find((item) => item.key === key(definition.id))
        const conversationId = observedPulse?.current?.conversationId
        const live =
          conversationId === undefined
            ? undefined
            : await harness.snapshot(LiveDoc, conversationId, BACKGROUND_CONTEXT)
        const task = observedPulse?.task
        const working = Boolean(live?.run || (task && task.state.status !== 'terminal'))
        return {
          id: definition.id,
          title: definition.title,
          path: definition.path,
          ...definitionFields(definition),
          conversationId: conversationId === undefined ? null : String(conversationId),
          history: (observedPulse?.history ?? []).map((item) => String(item.conversationId)),
          activity: activity(task, working, observedPulse),
          working,
        }
      }),
  )
  appendObsolete(views, observed, workspaceId)
  return {
    pulses: views,
    scheduling: observed
      .filter((item) => workspaceFromKey(item.key) === workspaceId)
      .map((item) => ({
        key: item.key,
        pending: item.pending ?? null,
        blocked: item.blocked ?? null,
        disposition: item.disposition ?? null,
      })),
  }
}
