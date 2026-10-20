import type { PluginBoardFamily } from '@howaboua/howcode-sdk/board-family'
import { defineFeatureOperation } from '@howaboua/howcode-sdk/feature-operations'
import * as Schema from 'effect/Schema'

/** The same Board projection serves awareness and selected agent/MCP access. */
export function createBoardOperations(board: PluginBoardFamily) {
  return [
    defineFeatureOperation({
      name: 'board.threads',
      description: 'List Board threads by status and activity for a conversation family',
      capability: 'howaboua.board',
      mcp: true,
      schema: Schema.Struct({
        conversationId: Schema.optionalKey(Schema.String),
        status: Schema.optionalKey(Schema.Literals(['open', 'completed', 'abandoned'])),
        order: Schema.optionalKey(Schema.Literals(['oldest', 'recent'])),
        limit: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 }))),
      }),
      execute: async (input, caller) => {
        const { conversationId, ...query } = input
        const id = conversationId ?? (caller.kind === 'native' ? caller.conversationId : undefined)
        if (id === undefined) throw new Error('conversationId is required outside a conversation.')
        const page = await board.threads(id, query)
        return { threads: [...page.threads], truncated: page.truncated }
      },
    }),
  ]
}
