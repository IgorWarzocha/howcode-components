import { defineFeatureOperation } from '@howaboua/howcode-sdk/feature-operations'
import * as Schema from 'effect/Schema'

const folderPolicy = Schema.Literals(['normal', 'observation-only', 'off-limits'])
const root = Schema.Struct({
  path: Schema.String,
  role: Schema.String,
  priority: Schema.Number,
  policy: folderPolicy,
  nested: Schema.Array(Schema.Struct({ path: Schema.String, policy: folderPolicy })),
})
const schemas = {
  config: Schema.Struct({}),
  overview: Schema.Struct({
    workspaceId: Schema.optional(Schema.String),
    offset: Schema.optional(Schema.Number),
    limit: Schema.optional(Schema.Number),
  }),
  configure: Schema.Struct({ revision: Schema.Number, roots: Schema.Array(root) }),
  comment: Schema.Struct({
    revision: Schema.Number,
    workspaceId: Schema.String,
    text: Schema.String,
  }),
  discover: Schema.Struct({ root: Schema.String, maxDepth: Schema.optional(Schema.Number) }),
  enrol: Schema.Struct({
    root: Schema.String,
    path: Schema.String,
    name: Schema.optional(Schema.String),
  }),
}
const descriptions = {
  config: 'Read chosen discovery roots, folder intent and workspace comments',
  overview:
    'List workspace residents, advisory policies and separate human, Howcode, Git and Board signals on demand',
  configure:
    'Explicitly choose discovery roots, roles, priorities and nested folder policies; removing a root preserves workspaces and files',
  comment: 'Maintain a short workspace reminder without changing its resident or Board',
  discover: 'Propose folders beneath one chosen root without enrolling workspaces or creating bots',
  enrol: 'Explicitly enrol one proposed folder as a classic workspace; never creates a resident',
}
export type AwarenessRequests = Record<keyof typeof schemas, (input: unknown) => Promise<unknown>>

export function operations(requests: AwarenessRequests) {
  return (Object.keys(schemas) as (keyof typeof schemas)[]).map((action) =>
    defineFeatureOperation({
      name: `awareness.${action}`,
      description: descriptions[action],
      capability: 'workspace-awareness',
      schema: schemas[action],
      execute: async (input) =>
        Schema.decodeUnknownSync(Schema.Json)(await requests[action](input)),
    }),
  )
}
