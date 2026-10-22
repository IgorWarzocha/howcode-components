import { PersonSchema } from '@howaboua/howcode-sdk/people'
import * as Schema from 'effect/Schema'

export type { Person } from '@howaboua/howcode-sdk/people'
export { PersonSchema, personInputKind } from '@howaboua/howcode-sdk/people'

export const PeopleSchema = Schema.Array(PersonSchema)
export const PeopleUpdateSchema = Schema.Union([
  Schema.Struct({
    operation: Schema.Literal('upsert'),
    person: Schema.Struct({
      id: Schema.optionalKey(PersonSchema.fields.id),
      name: PersonSchema.fields.name,
      description: PersonSchema.fields.description,
    }),
  }),
  Schema.Struct({ operation: Schema.Literal('remove'), id: Schema.String }),
])
export type PeopleUpdate = typeof PeopleUpdateSchema.Type
