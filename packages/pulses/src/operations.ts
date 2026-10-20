import { defineFeatureOperation } from '@howaboua/howcode-sdk/feature-operations'
import * as Schema from 'effect/Schema'

export function cadenceOperations(handlers: {
  configure: (payload: unknown) => Promise<Schema.Json>
  inspect: () => Promise<Schema.Json>
  concurrency: (payload: unknown) => Promise<Schema.Json>
}) {
  const capability = '@howaboua/howcode-pulses.workspace_pulses'
  return [
    defineFeatureOperation({
      name: 'pulses.configure-fixed',
      description:
        'Configure or disable fixed initiative in the main assistant home. Uses the managed PULSE.md definition and continuing resident, without changing other Pulse jobs.',
      capability,
      schema: Schema.Struct({
        everyMinutes: Schema.NullOr(Schema.Number),
        catchUpConcurrency: Schema.optionalKey(Schema.Number),
      }),
      execute: (input) => handlers.configure(input),
    }),
    defineFeatureOperation({
      name: 'pulses.inspect-fixed',
      description:
        'Read the actual main assistant fixed initiative definition and catch-up execution limit.',
      capability,
      schema: Schema.Struct({}),
      execute: () => handlers.inspect(),
    }),
    defineFeatureOperation({
      name: 'pulses.configure-concurrency',
      description:
        'Set the persistent maximum number of concurrently executing Pulse jobs (1 to 32). Does not cancel work already accepted.',
      capability,
      schema: Schema.Struct({ catchUpConcurrency: Schema.Number }),
      execute: (input) => handlers.concurrency(input),
    }),
  ]
}
