export type Usage = {
  tool: string
  model: string
  calls: number
  nested: number
  success: number
  error: number
  active: number
  interrupted: number
  unknown: number
}
export type View = {
  extensions: { name: string; tools: string[]; selected: boolean }[]
  usage: Usage[]
  unattributed: number
  observedAt: number
}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected an object.')
  return value as Record<string, unknown>
}
export function string(value: unknown): string {
  if (typeof value !== 'string' || !value) throw new Error('Expected a nonempty string.')
  return value
}
function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw new Error('Expected a nonnegative integer.')
  return value
}
function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('Expected an array.')
  return value
}
export function decodeView(value: unknown): View {
  const input = object(value)
  return {
    observedAt: count(input.observedAt),
    unattributed: count(input.unattributed),
    extensions: array(input.extensions).map((entry) => {
      const extension = object(entry)
      if (typeof extension.selected !== 'boolean') throw new Error('Expected selection state.')
      return {
        name: string(extension.name),
        tools: array(extension.tools).map(string),
        selected: extension.selected,
      }
    }),
    usage: array(input.usage).map((entry) => {
      const row = object(entry)
      return {
        tool: string(row.tool),
        model: string(row.model),
        calls: count(row.calls),
        nested: count(row.nested),
        success: count(row.success),
        error: count(row.error),
        active: count(row.active),
        interrupted: count(row.interrupted),
        unknown: count(row.unknown),
      }
    }),
  }
}
