import type { PluginTheme } from '@howaboua/howcode-sdk/plugins'
import type { Diagnostic, Document, Source } from './contracts.js'

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid persisted visualise record.')
  return value as Record<string, unknown>
}
function string(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Invalid persisted visualise string.')
  return value
}
function integer(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw new Error('Invalid persisted visualise integer.')
  return value
}
function source(value: unknown): Source {
  const fields = record(value)
  return { html: string(fields.html), css: string(fields.css), js: string(fields.js) }
}
function palette(value: unknown): Record<string, string> {
  return Object.fromEntries(
    Object.entries(record(value)).map(([key, entry]) => [key, string(entry)]),
  )
}
export function decodeTheme(value: unknown): PluginTheme {
  const fields = record(value)
  const colorScheme = string(fields.colorScheme)
  if (colorScheme !== 'dark' && colorScheme !== 'light')
    throw new Error('Invalid persisted visualise color scheme.')
  return {
    name: string(fields.name),
    colors: palette(fields.colors),
    cssVars: palette(fields.cssVars),
    colorScheme,
  }
}
function diagnostics(value: unknown): Diagnostic[] {
  if (!Array.isArray(value)) throw new Error('Invalid persisted visualise diagnostics.')
  return value.map((entry: unknown) => {
    const fields = record(entry)
    if (fields.level !== 'error' && fields.level !== 'warning')
      throw new Error('Invalid persisted visualise diagnostic level.')
    return {
      level: fields.level,
      message: string(fields.message),
      file: string(fields.file),
      line: integer(fields.line),
      column: integer(fields.column),
    }
  })
}
export function decodeDocument(value: unknown, expectedRef: string): Document {
  const fields = record(value)
  const ref = string(fields.ref)
  if (ref !== expectedRef || typeof fields.frozen !== 'boolean')
    throw new Error('Invalid persisted visualise identity.')
  const revision = integer(fields.revision)
  const savedWorking = fields.working === null ? null : record(fields.working)
  const working =
    savedWorking === null
      ? null
      : {
          source: source(savedWorking.source),
          revision: integer(savedWorking.revision),
          theme: decodeTheme(savedWorking.theme),
        }
  if (working !== null && working.revision > revision)
    throw new Error('Invalid persisted visualise working revision.')
  return {
    ref,
    id: string(fields.id),
    name: string(fields.name),
    conversationId: string(fields.conversationId),
    turnId: string(fields.turnId),
    revision,
    frozen: fields.frozen,
    source: source(fields.source),
    working,
    diagnostics: diagnostics(fields.diagnostics),
    theme: decodeTheme(fields.theme),
  }
}
