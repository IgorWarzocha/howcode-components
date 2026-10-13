import type { PluginTranscriptMessage } from '@howaboua/howcode-sdk/plugins'

export type Worker = {
  id: string
  name: string
  label: string
  status: 'idle' | 'working'
}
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
export function decodeWorkers(value: unknown): Worker[] {
  if (!Array.isArray(value)) throw new Error('Expected workers.')
  return value.map((item: unknown) => {
    const worker = object(item)
    if (worker.status !== 'idle' && worker.status !== 'working')
      throw new Error('Invalid worker status.')
    return {
      id: string(worker.id, 'worker ID'),
      name: text(worker.name),
      label: text(worker.label),
      status: worker.status,
    }
  })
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
