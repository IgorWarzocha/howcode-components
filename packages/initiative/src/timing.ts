export type TimingPreferences = {
  level: 'off' | 'low' | 'normal' | 'high'
  lowMs: number
  normalMs: number
  highMs: number
  promptQuietMs: number
}

declare const validatedPreferences: unique symbol
export type ValidatedTimingPreferences = Readonly<TimingPreferences> & {
  readonly [validatedPreferences]: true
}

export type TimingActivity = {
  lastPromptAt: number | null
  /** Distinct occupied epoch-hour starts, not prompt counts or contents. */
  slots: readonly number[]
}

const hourMs = 60 * 60 * 1_000
const dayMs = 24 * hourMs
const historyHours = 28 * 24
const maxTimestamp = 8_640_000_000_000_000

// These learning thresholds are internal tuning, separate from user frequency limits.
const policy = {
  absenceMs: 90 * 60 * 1_000,
  weeklyWeight: 0.6,
  monthlyWeight: 0.4,
  activeProbability: 0.4,
  quietProbability: 0.1,
  weeklyActiveDays: { weekday: 3, weekend: 2 },
  monthlyActiveDays: { weekday: 6, weekend: 3 },
}

function positiveDuration(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

export function validateTimingPreferences(value: unknown): ValidatedTimingPreferences {
  if (typeof value !== 'object' || value === null) {
    throw new TypeError('Timing preferences must be an object')
  }
  if (!('level' in value)) {
    throw new TypeError('Timing level must be off, low, normal or high')
  }
  const { level } = value
  if (level !== 'off' && level !== 'low' && level !== 'normal' && level !== 'high') {
    throw new TypeError('Timing level must be off, low, normal or high')
  }
  if (
    !(
      'lowMs' in value &&
      positiveDuration(value.lowMs) &&
      'normalMs' in value &&
      positiveDuration(value.normalMs) &&
      'highMs' in value &&
      positiveDuration(value.highMs) &&
      'promptQuietMs' in value &&
      positiveDuration(value.promptQuietMs)
    )
  ) {
    throw new TypeError('Timing gaps and prompt quiet period must be positive finite milliseconds')
  }
  const { lowMs, normalMs, highMs, promptQuietMs } = value
  if (lowMs < normalMs || normalMs < highMs) {
    throw new RangeError('Timing gaps must satisfy Low >= Normal >= High')
  }
  return Object.freeze({
    level,
    lowMs,
    normalMs,
    highMs,
    promptQuietMs,
  }) as ValidatedTimingPreferences
}

export const defaultTimingPreferences = validateTimingPreferences({
  level: 'normal',
  lowMs: 2 * hourMs,
  normalMs: hourMs,
  highMs: hourMs / 2,
  promptQuietMs: hourMs / 2,
})

function timestamp(value: number): number {
  if (!Number.isFinite(value) || value < 0 || value > maxTimestamp) {
    throw new RangeError('Timing timestamps must be finite non-negative epoch milliseconds')
  }
  return value
}

function occupiedSlots(slots: readonly number[], at: number): number[] {
  const latest = Math.floor(at / hourMs) * hourMs
  const earliest = latest - (historyHours - 1) * hourMs
  const occupied = new Set<number>()
  for (const slot of slots) {
    if (
      Number.isSafeInteger(slot) &&
      slot % hourMs === 0 &&
      slot >= 0 &&
      slot >= earliest &&
      slot <= latest
    ) {
      occupied.add(slot)
    }
  }
  return [...occupied].sort((left, right) => left - right)
}

export function recordPrompt(activity: TimingActivity, at: number): TimingActivity {
  timestamp(at)
  const lastPromptAt = Math.max(
    at,
    activity.lastPromptAt === null ? at : timestamp(activity.lastPromptAt),
  )
  const slots = occupiedSlots(activity.slots, lastPromptAt)
  const slot = Math.floor(at / hourMs) * hourMs
  // A delayed observation must neither resurrect expired slots nor move retention backwards.
  if (slot >= Math.floor(lastPromptAt / hourMs) * hourMs - (historyHours - 1) * hourMs) {
    return { lastPromptAt, slots: occupiedSlots([...slots, slot], lastPromptAt) }
  }
  return { lastPromptAt, slots }
}

function calendarSlot(at: number) {
  const date = new Date(at)
  const day = date.getDay()
  return {
    day: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`,
    group: day === 0 || day === 6 ? ('weekend' as const) : ('weekday' as const),
    hour: date.getHours(),
  }
}

function windowPattern(slots: readonly number[], now: number, days: 7 | 28): number | null {
  const current = calendarSlot(now)
  const since = Math.max(now - days * dayMs, slots[0] ?? now)
  const activeDays = new Set<string>()
  const occupiedDays = new Set<string>()
  const opportunityDays = new Set<string>()
  const occupied = new Set(slots)
  const completedHour = Math.floor(now / hourMs) * hourMs
  // Server-local calendar hours preserve weekday/weekend habits through timezone/DST changes.
  // Sets prevent a repeated DST hour from giving a day extra weight.
  for (let slot = Math.ceil(since / hourMs) * hourMs; slot < completedHour; slot += hourMs) {
    const calendar = calendarSlot(slot)
    if (calendar.group !== current.group) continue
    if (occupied.has(slot)) activeDays.add(calendar.day)
    if (calendar.hour !== current.hour) continue
    opportunityDays.add(calendar.day)
    if (occupied.has(slot)) occupiedDays.add(calendar.day)
  }
  const minimumDays = days === 7 ? policy.weeklyActiveDays : policy.monthlyActiveDays
  if (activeDays.size < minimumDays[current.group]) return null
  return opportunityDays.size === 0 ? null : occupiedDays.size / opportunityDays.size
}

function habitualActivity(activity: TimingActivity, now: number): 'active' | 'quiet' | 'unknown' {
  const slots = occupiedSlots(activity.slots, now)
  const weekly = windowPattern(slots, now, 7)
  const monthly = windowPattern(slots, now, 28)
  // Sparse or stale observations do not establish habitual absence.
  if (weekly === null || monthly === null) return 'unknown'
  const probability = weekly * policy.weeklyWeight + monthly * policy.monthlyWeight
  if (probability >= policy.activeProbability) return 'active'
  if (probability <= policy.quietProbability) return 'quiet'
  return 'unknown'
}

function adaptiveGap(
  preferences: TimingPreferences,
  activity: TimingActivity,
  now: number,
): number {
  const habit = habitualActivity(activity, now)
  const absenceMs = activity.lastPromptAt === null ? 0 : now - activity.lastPromptAt
  const longAbsence =
    absenceMs >=
    Math.max(
      policy.absenceMs,
      preferences.promptQuietMs + policy.absenceMs - defaultTimingPreferences.promptQuietMs,
    )
  const learnedGap = longAbsence
    ? habit === 'quiet'
      ? preferences.highMs
      : preferences.normalMs
    : habit === 'active'
      ? preferences.lowMs
      : preferences.normalMs
  const selectedGap =
    preferences.level === 'low'
      ? preferences.lowMs
      : preferences.level === 'high'
        ? preferences.highMs
        : preferences.normalMs
  return Math.max(selectedGap, learnedGap)
}

function after(at: number, gap: number): number {
  const deadline = at + gap
  if (deadline > maxTimestamp)
    throw new RangeError('Timing deadline exceeds the supported date range')
  return deadline
}

export function genericDeadline(input: {
  preferences: TimingPreferences
  activity: TimingActivity
  lastProactiveAt: number | null
  requestedAt: number | null
  now: number
}): number | null {
  const { preferences, activity, lastProactiveAt, requestedAt, now } = input
  if (preferences.level === 'off') return null
  timestamp(now)
  if (activity.lastPromptAt !== null) timestamp(activity.lastPromptAt)
  const gap = adaptiveGap(preferences, activity, now)
  // Clamp a missed opportunity to now: adaptive checks are never a backlog of obligations.
  return Math.max(
    now,
    lastProactiveAt === null ? now : after(timestamp(lastProactiveAt), gap),
    activity.lastPromptAt === null ? now : after(activity.lastPromptAt, preferences.promptQuietMs),
    requestedAt === null ? now : timestamp(requestedAt),
  )
}
