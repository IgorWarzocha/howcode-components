import type { UserInput } from '@earendil-works/pi-durable'
import * as Schema from 'effect/Schema'
import type { ComponentType } from 'react'
import type { PluginRendererHost } from './plugins.js'

/** Persisted author snapshots remain readable when People is not installed. */
export const PersonSchema = Schema.Struct({
  id: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(128)),
  name: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(100)),
  description: Schema.String.check(Schema.isMaxLength(200)),
})
export type Person = typeof PersonSchema.Type
export const personInputKind = 'howcode.person-input'
const PersonInputDataSchema = Schema.Struct({
  author: PersonSchema,
  modelContextBlocks: Schema.Literal(1),
})
export function getPersonInputData(entry: { kind: string; data?: unknown }) {
  if (entry.kind !== personInputKind) return undefined
  return Schema.decodeUnknownSync(PersonInputDataSchema)(entry.data)
}

/** The feature owns validation and mutation; the host owns the existing persistence location. */
export type PeopleStorage = { read: () => unknown; write: (value: unknown) => void }
export type PeopleInput = {
  prepareInput: (input: {
    conversationId: string
    personId?: string | undefined
    content: UserInput
  }) => Promise<{
    content: UserInput
    entry?: { kind: string; data: { author: Person; modelContextBlocks: 1 } }
  }>
}
export type PeopleRenderer = {
  ComposerControl: ComponentType<{ host: PluginRendererHost; onManage: () => void }>
  selectedPersonId: () => string | undefined
}
