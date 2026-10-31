import * as Schema from 'effect/Schema'

const CatalogEntrySchema = Schema.Struct({
  package: Schema.String,
  version: Schema.String,
  description: Schema.String,
})
const InstalledSchema = Schema.Struct({
  name: Schema.String,
  version: Schema.String,
  source: Schema.String,
  managed: Schema.Boolean,
  enabled: Schema.Boolean,
  activation: Schema.Struct({
    status: Schema.Literals(['active', 'pending', 'inactive', 'failed']),
    reason: Schema.optional(Schema.String),
  }),
})
export const ReviewSchema = Schema.Struct({
  token: Schema.String,
  name: Schema.String,
  version: Schema.String,
  kind: Schema.String,
  permissions: Schema.Array(Schema.String),
  integrity: Schema.String,
  reasons: Schema.Array(Schema.String),
})
const StateSchema = Schema.Struct({
  catalogUrl: Schema.String,
  catalogError: Schema.NullOr(Schema.String),
  catalog: Schema.NullOr(
    Schema.Struct({ name: Schema.String, components: Schema.Array(CatalogEntrySchema) }),
  ),
  installed: Schema.Array(InstalledSchema),
  available: Schema.Boolean,
})
export type MarketplaceState = typeof StateSchema.Type
export type PackageReview = typeof ReviewSchema.Type
export type CatalogEntry = typeof CatalogEntrySchema.Type
export const decodeState = Schema.decodeUnknownSync(StateSchema)
export const decodeReview = Schema.decodeUnknownSync(ReviewSchema)
export const decodeSource = Schema.decodeUnknownSync(Schema.Struct({ catalogUrl: Schema.String }))
export const decodePackage = Schema.decodeUnknownSync(
  Schema.Struct({ package: Schema.String, version: Schema.String }),
)
export const decodeDisable = Schema.decodeUnknownSync(
  Schema.Struct({ package: Schema.String, version: Schema.String, requestId: Schema.String }),
)
export const decodeApproval = Schema.decodeUnknownSync(
  Schema.Struct({ token: Schema.String, trust: Schema.Literal(true), requestId: Schema.String }),
)
