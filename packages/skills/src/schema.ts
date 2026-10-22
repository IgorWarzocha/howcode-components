import * as Schema from 'effect/Schema'

export const SkillsPreferencesSchema = Schema.Struct({
  scanSourceIds: Schema.Array(Schema.String),
  installSourceIds: Schema.Struct({ user: Schema.String, directory: Schema.String }),
})

export const SkillsPreferencesUpdateSchema = Schema.Struct({
  scanSourceIds: Schema.optionalKey(Schema.Array(Schema.String)),
  installSourceIds: Schema.optionalKey(
    Schema.Struct({ user: Schema.String, directory: Schema.String }),
  ),
})

export const PiConfiguredSkillSchema = Schema.Struct({
  source: Schema.String,
  identityKey: Schema.String,
  displayName: Schema.String,
  description: Schema.NullOr(Schema.String),
  scope: Schema.Literals(['user', 'directory']),
  provenance: Schema.Literals(['skills.sh', 'local']),
  installedPath: Schema.String,
  skillFilePath: Schema.String,
  sourceRepo: Schema.NullOr(Schema.String),
  sourceUrl: Schema.NullOr(Schema.String),
})

export const PiSkillMutationResultSchema = Schema.Struct({
  source: Schema.String,
  normalizedSource: Schema.String,
  configuredSkills: Schema.mutable(Schema.Array(PiConfiguredSkillSchema)),
})
