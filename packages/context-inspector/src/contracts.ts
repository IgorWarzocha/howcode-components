export type InspectionEntry = {
  id: string
  parentId: string | null
  label: string
  category: string
  revision: string
  estimatedTokens: number
}
export type InspectionSnapshot = {
  entries: InspectionEntry[]
  estimatedTokens: number
  capacity: number | null
}
export type ContentPage = {
  text: string
  offset: number
  nextOffset: number | null
  characters: number
}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid inspector payload.')
  return value as Record<string, unknown>
}
export function string(value: unknown): string {
  if (typeof value !== 'string' || value.length > 500)
    throw new Error('Invalid inspector reference.')
  return value
}
function integer(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw new Error('Invalid inspector count.')
  return value
}
export function decodeSnapshot(value: unknown): InspectionSnapshot {
  const data = object(value)
  if (!Array.isArray(data.entries)) throw new Error('Invalid context entries.')
  const entries = data.entries.map((raw): InspectionEntry => {
    const entry = object(raw)
    return {
      id: string(entry.id),
      parentId: entry.parentId === null ? null : string(entry.parentId),
      label: string(entry.label),
      category: string(entry.category),
      revision: string(entry.revision),
      estimatedTokens: integer(entry.estimatedTokens),
    }
  })
  return {
    entries,
    estimatedTokens: integer(data.estimatedTokens),
    capacity: data.capacity === null ? null : integer(data.capacity),
  }
}
export function decodePage(value: unknown): ContentPage {
  const data = object(value)
  if (typeof data.text !== 'string') throw new Error('Invalid context content.')
  return {
    text: data.text,
    offset: integer(data.offset),
    nextOffset: data.nextOffset === null ? null : integer(data.nextOffset),
    characters: integer(data.characters),
  }
}
export function contentRequest(value: unknown) {
  const data = object(value)
  return { id: string(data.id), revision: string(data.revision), offset: integer(data.offset) }
}
