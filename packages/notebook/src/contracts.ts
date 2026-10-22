import * as Schema from 'effect/Schema'

export const NotebookSettingsSchema = Schema.Struct({
  journals: Schema.Literals(['off', 'week', 'on']),
  checkpointCleanup: Schema.Literals(['never', 'month', 'week']),
})
export type NotebookSettings = typeof NotebookSettingsSchema.Type
export const defaultSettings: NotebookSettings = { journals: 'week', checkpointCleanup: 'never' }
export const NotebookSettingsStateSchema = Schema.Struct({
  settings: NotebookSettingsSchema,
  available: Schema.Boolean,
  maintenanceError: Schema.NullOr(Schema.String),
})
export type NotebookSettingsState = typeof NotebookSettingsStateSchema.Type
export const decodeSettings = Schema.decodeUnknownSync(NotebookSettingsSchema)
export const decodeSettingsState = Schema.decodeUnknownSync(NotebookSettingsStateSchema)
