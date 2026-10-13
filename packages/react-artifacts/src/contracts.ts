export type Artifact = {
  slug: string
  conversationId: string
  kind: 'react'
  content: string
  version: number
  createdAt: string
  updatedAt: string
}
export type CompileResult =
  | { ok: true; js: string; warnings: string[] }
  | { ok: false; error: string; warnings: string[] }

export function object(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('Expected an object.')
  return Object.fromEntries(Object.entries(input))
}
export function text(input: unknown, name: string, maximum = 1_000_000) {
  if (typeof input !== 'string' || input.length > maximum)
    throw new Error(`${name} must be a string of at most ${maximum} characters.`)
  return input
}
export function identity(input: unknown, name: string) {
  const value = text(input, name, 500)
  if (!value) throw new Error(`${name} must not be empty.`)
  return value
}
export function version(input: unknown) {
  if (typeof input !== 'number' || !Number.isSafeInteger(input) || input < 1)
    throw new Error('Invalid version.')
  return input
}
export function decodeArtifact(input: unknown): Artifact {
  const value = object(input)
  if (value.kind !== 'react') throw new Error('Invalid React artifact kind.')
  return {
    slug: identity(value.slug, 'slug'),
    conversationId: identity(value.conversationId, 'conversationId'),
    kind: 'react',
    content: text(value.content, 'content'),
    version: version(value.version),
    createdAt: identity(value.createdAt, 'createdAt'),
    updatedAt: identity(value.updatedAt, 'updatedAt'),
  }
}
