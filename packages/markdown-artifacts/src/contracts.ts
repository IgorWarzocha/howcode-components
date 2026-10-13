import * as Schema from 'effect/Schema'

export const ArtifactSchema = Schema.Struct({
  slug: Schema.String,
  conversationId: Schema.String,
  kind: Schema.Literal('markdown'),
  content: Schema.String,
  version: Schema.Int.check(Schema.isGreaterThan(0)),
  createdAt: Schema.String,
  updatedAt: Schema.String,
})
export type Artifact = typeof ArtifactSchema.Type
export type ArtifactVersion = { slug: string; version: number; content: string; createdAt: string }
export const decodeArtifact = Schema.decodeUnknownSync(ArtifactSchema)
export const RequestSchema = Schema.Struct({ conversationId: Schema.NonEmptyString })
export const IdentitySchema = Schema.Struct({
  conversationId: Schema.NonEmptyString,
  slug: Schema.NonEmptyString,
})
export const WriteSchema = Schema.Struct({
  conversationId: Schema.NonEmptyString,
  slug: Schema.NonEmptyString,
  content: Schema.String,
})
export const ToolSchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal('create'),
    slug: Schema.NonEmptyString,
    content: Schema.String,
  }),
  Schema.Struct({
    action: Schema.Literal('update'),
    slug: Schema.NonEmptyString,
    content: Schema.String,
  }),
  Schema.Struct({
    action: Schema.Literal('edit'),
    slug: Schema.NonEmptyString,
    edits: Schema.Array(Schema.Struct({ oldText: Schema.NonEmptyString, newText: Schema.String })),
  }),
  Schema.Struct({ action: Schema.Literal('read'), slug: Schema.NonEmptyString }),
  Schema.Struct({ action: Schema.Literal('list') }),
])

export function decodeArtifactEvent(
  value: unknown,
): { type: 'update'; artifact: Artifact } | { type: 'remove'; id: string } | null {
  if (!value || typeof value !== 'object' || !('type' in value)) return null
  if (value.type === 'markdown-artifact-update' && 'artifact' in value) {
    return { type: 'update', artifact: decodeArtifact(value.artifact) }
  }
  if (value.type === 'markdown-artifact-removed' && 'id' in value && typeof value.id === 'string') {
    return { type: 'remove', id: value.id }
  }
  return null
}
