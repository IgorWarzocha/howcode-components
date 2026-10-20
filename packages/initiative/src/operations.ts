import { defineFeatureOperation } from '@howaboua/howcode-sdk/feature-operations'
import type { PluginInitiativeConfiguration } from '@howaboua/howcode-sdk/initiative-configuration'
import type { PluginConversations } from '@howaboua/howcode-sdk/plugins'
import * as Schema from 'effect/Schema'
import type { createControls } from './controls.js'

export function createOperations({
  controls,
  configure,
  inspect,
  conversations,
}: {
  controls: ReturnType<typeof createControls>
  configure: PluginInitiativeConfiguration['configure']
  inspect: PluginInitiativeConfiguration['inspect']
  conversations: PluginConversations
}) {
  const capability = 'howcode.initiative'
  return [
    defineFeatureOperation({
      name: 'initiative.configure',
      description:
        'Configure durable adaptive initiative or turn generic check-ins off for one workspace',
      capability,
      schema: Schema.Struct({
        workspaceId: Schema.NonEmptyString,
        mode: Schema.Literals(['off', 'adaptive']),
        level: Schema.optionalKey(Schema.Literals(['off', 'low', 'normal', 'high'])),
      }),
      execute: async (input) => ({ ...(await configure(input)) }),
    }),
    defineFeatureOperation({
      name: 'initiative.inspect',
      description: 'Inspect the actual initiative configuration and durable source status',
      capability,
      schema: Schema.Struct({ workspaceId: Schema.NonEmptyString }),
      execute: async (input) => ({ ...(await inspect(input)) }),
    }),
    defineFeatureOperation({
      name: 'initiative.snooze_card',
      description: 'Present a snooze choice for one workspace; deadlines use the server timezone',
      capability,
      schema: Schema.Struct({ workspaceId: Schema.NonEmptyString }),
      execute: async (input) => {
        const { workspaceId, card } = await controls.presentCard(input)
        return { workspaceId, status: 'awaiting-user-choice', cardId: card.id }
      },
    }),
    defineFeatureOperation({
      name: 'initiative.resume',
      description: 'Release a workspace halt; preserve timed snoozes unless endSnooze is requested',
      capability,
      schema: Schema.Struct({
        workspaceId: Schema.NonEmptyString,
        endSnooze: Schema.optionalKey(Schema.Boolean),
      }),
      execute: (input) => controls.resume(input),
    }),
    defineFeatureOperation({
      name: 'initiative.next_checkin',
      description:
        'Adjust your next internal generic check-in; user timing limits and restrictions still win',
      capability,
      schema: Schema.Struct({ at: Schema.Number }),
      execute: async (input, caller) => {
        if (caller.kind !== 'native')
          throw new Error('The internal check-in tool requires a native conversation.')
        const workspaceId = (await conversations.get(caller.conversationId)).workspaceId
        if (!workspaceId) throw new Error('Conversation has no workspace.')
        const result = await controls.nextCheckin({ ...input, workspaceId })
        return { ...result, status: 'requested-within-user-limits' }
      },
    }),
  ]
}
