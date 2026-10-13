import type { PluginTranscriptMessage } from '@howaboua/howcode-sdk/plugins'

export type PulseView = {
  id: string
  title: string
  path: string
  body: string
  schedule: string
  quietHours: string | null
  enabled: boolean
  error: string | null
  conversationId: string | null
  history: string[]
  activity: string
  working: boolean
}
export type WorkspaceView = { pulses: PulseView[]; error: string | null }
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected an object.')
  return Object.fromEntries(Object.entries(value))
}
export function string(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Expected ${label}.`)
  return value
}
function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Expected text.')
  return value
}
function nullableText(value: unknown): string | null {
  return value === null ? null : text(value)
}
export function decodeView(value: unknown): WorkspaceView {
  const result = object(value)
  if (!Array.isArray(result.pulses)) throw new Error('Expected pulses.')
  return {
    error: nullableText(result.error),
    pulses: result.pulses.map((item: unknown) => {
      const pulse = object(item)
      if (
        typeof pulse.enabled !== 'boolean' ||
        typeof pulse.working !== 'boolean' ||
        !Array.isArray(pulse.history)
      )
        throw new Error('Invalid pulse state.')
      return {
        id: string(pulse.id, 'pulse ID'),
        title: text(pulse.title),
        path: text(pulse.path),
        body: text(pulse.body),
        schedule: text(pulse.schedule),
        quietHours: nullableText(pulse.quietHours),
        enabled: pulse.enabled,
        error: nullableText(pulse.error),
        conversationId: nullableText(pulse.conversationId),
        history: pulse.history.map(text),
        activity: text(pulse.activity),
        working: pulse.working,
      }
    }),
  }
}
export function decodeTranscript(value: unknown): PluginTranscriptMessage[] {
  if (!Array.isArray(value)) throw new Error('Expected transcript.')
  return value.map((item: unknown) => {
    const entry = object(item)
    if (
      entry.role !== 'user' &&
      entry.role !== 'assistant' &&
      entry.role !== 'tool' &&
      entry.role !== 'system'
    )
      throw new Error('Invalid transcript role.')
    return { id: string(entry.id, 'entry ID'), role: entry.role, text: text(entry.text) }
  })
}
