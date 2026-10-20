import { Schema } from 'effect'

export const BoardThreadSchema = Schema.Struct({ boardId: Schema.String, threadId: Schema.String })
const target = { conversationId: Schema.optionalKey(Schema.String) }
export const ReminderOperationSchema = Schema.Union([
  Schema.Struct({
    action: Schema.Literal('create'),
    ...target,
    requestId: Schema.String,
    text: Schema.String,
    dueAt: Schema.String,
    boardThread: Schema.optionalKey(BoardThreadSchema),
  }),
  Schema.Struct({ action: Schema.Literal('list'), ...target }),
  Schema.Struct({
    action: Schema.Literals(['acknowledge', 'cancel']),
    ...target,
    id: Schema.String,
  }),
])
export type ReminderOperation = typeof ReminderOperationSchema.Type
export const decodeOperation = Schema.decodeUnknownSync(ReminderOperationSchema, {
  onExcessProperty: 'error',
})

const timestamp = Schema.Finite.check(
  Schema.isBetween({ minimum: -8_640_000_000_000_000, maximum: 8_640_000_000_000_000 }),
)

const reminderView = Schema.Struct({
  id: Schema.String,
  workspaceId: Schema.String,
  text: Schema.String,
  dueAt: timestamp,
  conversationId: Schema.String,
  boardThread: Schema.optionalKey(BoardThreadSchema),
  status: Schema.Literals(['scheduled', 'delivered', 'acknowledged', 'cancelled']),
  deliveredAt: Schema.optionalKey(timestamp),
  acknowledgedAt: Schema.optionalKey(timestamp),
  error: Schema.optionalKey(Schema.String),
})
export type ReminderView = typeof reminderView.Type
export const decodeView = Schema.decodeUnknownSync(
  Schema.Struct({ reminders: Schema.Array(reminderView), error: Schema.NullOr(Schema.String) }),
)
export const decodeWorkspace = Schema.decodeUnknownSync(
  Schema.Struct({ workspaceId: Schema.String }),
)
export const decodeIdentity = Schema.decodeUnknownSync(
  Schema.Struct({ workspaceId: Schema.String, id: Schema.String }),
)

export function nonempty(value: string, label: string, limit: number) {
  if (!value.trim() || value.length > limit)
    throw new Error(`${label} must contain 1–${limit} characters.`)
  return value
}

const absoluteTime =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/i
export function deadline(value: string) {
  // Require an absolute instant; a server-local date must not silently mean browser-local time.
  if (!absoluteTime.test(value))
    throw new Error('dueAt must be an ISO date and time with a timezone offset.')
  const instant = Date.parse(value)
  if (!Number.isFinite(instant)) throw new Error('Invalid reminder dueAt.')
  return instant
}
