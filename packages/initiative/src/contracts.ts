import type { TimingPreferences } from './timing.js'

export type SnoozeChoice = {
  id: string
  label: string
  until: number
  resolved: string
}
export type SnoozeCard = { id: string; choices: SnoozeChoice[] }
export type ScopeView = {
  workspaceId: string
  name: string
  snoozedUntil: number | null
  halted: boolean
  mode: 'off' | 'adaptive'
  level: TimingPreferences['level']
  card: SnoozeCard | null
}
export type InitiativeView = {
  timing: TimingPreferences
  appSnoozedUntil: number | null
  haltEpoch: number
  timezone: string
  scopes: ScopeView[]
}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected an initiative request object.')
  return value as Record<string, unknown>
}
export function string(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) throw new Error(`Expected ${label}.`)
  return value
}
export function positive(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
    throw new Error(`Expected positive ${label}.`)
  return value
}
export function timestamp(value: unknown): number {
  const result = positive(value, 'snooze deadline')
  if (!Number.isFinite(new Date(result).getTime())) throw new Error('Invalid snooze deadline.')
  return result
}

export function snoozeChoices(now: number): SnoozeChoice[] {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const resolved = (at: number) =>
    `${new Intl.DateTimeFormat(undefined, {
      dateStyle: 'full',
      timeStyle: 'short',
      timeZone: timezone,
    }).format(at)} · ${timezone}`
  const morning = new Date(now)
  morning.setDate(morning.getDate() + 1)
  morning.setHours(9, 0, 0, 0)
  const evening = new Date(now)
  evening.setHours(18, 0, 0, 0)
  if (evening.getTime() <= now) evening.setDate(evening.getDate() + 1)
  return [
    { id: 'morning', label: 'Tomorrow morning', until: morning.getTime() },
    { id: 'evening', label: 'Evening', until: evening.getTime() },
    { id: 'hours', label: '2 hours', until: now + 2 * 60 * 60_000 },
    { id: 'days', label: '1 day', until: now + 24 * 60 * 60_000 },
  ].map((choice) => ({ ...choice, resolved: resolved(choice.until) }))
}
