import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import type { ConversationId, Harness, Tx } from '@earendil-works/pi-durable'
import type { PluginBoardFamily } from '@howaboua/howcode-sdk/board-family'
import type {
  PluginServiceContribution,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
import { createBoard } from '@howaboua/pi-durable-board'
import { createBoardOperations } from './operations.js'

function conversationId(value: string): ConversationId {
  const id = Number(value)
  if (!Number.isSafeInteger(id) || id < 0 || String(id) !== value)
    throw new Error('Invalid native conversation ID.')
  return id as ConversationId
}

function create(): PluginServiceInstance {
  // Preserve Howcode's existing close-thread summaries now that portable Board is opt-in.
  const board = createBoard({ summary: {} })
  let runtime: Harness | undefined
  let release: (() => void) | undefined
  function requireHarness() {
    if (!runtime) throw new Error('Board runtime is unavailable.')
    return runtime
  }
  function commit<T>(run: (tx: Tx) => Promise<T>) {
    return requireHarness().commit(run, BACKGROUND_CONTEXT)
  }
  function setupThread(tx: Tx, id: ConversationId) {
    return board.ensureThread(tx, {
      conversationId: id,
      key: 'howcode.setup',
      channel: 'Howcode setup',
      text: 'Howcode setup\n\nRecord chosen settings, actual operating conditions, completed configuration and blockers here. Keep launch and initiative outcomes separate; unfinished setup stays incomplete.',
    })
  }
  const capability = {
    family: async (id) => {
      const family = await commit((tx) => board.family(tx, conversationId(id)))
      return {
        boardId: family.boardId,
        anchorConversationId: String(family.anchorConversationId),
        residentConversationId:
          family.residentConversationId === null ? null : String(family.residentConversationId),
      }
    },
    enrol: async ({ conversationId: id, anchorConversationId: anchor }) => {
      await commit((tx) =>
        board.enrol(tx, {
          conversationId: conversationId(id),
          anchorConversationId: conversationId(anchor),
        }),
      )
    },
    designateResident: async ({ conversationId: id, anchorConversationId: anchor }) => {
      await commit((tx) =>
        board.designateResident(tx, {
          conversationId: id === null ? null : conversationId(id),
          anchorConversationId: conversationId(anchor),
        }),
      )
    },
    grantParticipation: async ({ conversationId: id, anchorConversationId: anchor, agentName }) => {
      await commit((tx) =>
        board.grantParticipation(tx, {
          conversationId: conversationId(id),
          anchorConversationId: conversationId(anchor),
          agentName,
        }),
      )
    },
    revokeParticipation: async ({ conversationId: id, anchorConversationId: anchor }) => {
      await commit((tx) =>
        board.revokeParticipation(tx, {
          conversationId: conversationId(id),
          anchorConversationId: conversationId(anchor),
        }),
      )
    },
    ensureSetupThread: ({ conversationId: id }) =>
      commit((tx) => setupThread(tx, conversationId(id))),
    recordSetup: ({ conversationId: id, body, updateId }) =>
      commit(async (tx) => {
        const caller = conversationId(id)
        const reference = await setupThread(tx, caller)
        await board.post(tx, {
          conversationId: caller,
          threadId: reference.threadId,
          text: body,
          requestId: `howcode.setup:${updateId}`,
        })
        return reference
      }),
    threads: (id, query) => commit((tx) => board.threads(tx, conversationId(id), query)),
    threadReference: (tx, id, threadId) => {
      requireHarness()
      return board.threadReference(tx, id, threadId)
    },
  } satisfies PluginBoardFamily
  return {
    extensions: [board.extension],
    board: capability,
    operations: createBoardOperations(capability),
    bindRuntime: async ({ harness, storage }) => {
      if (release) throw new Error('Board already has a bound runtime.')
      board.bind(harness, storage)
      runtime = harness
      const cleanup = () => {
        if (release !== cleanup) return
        board.unbind(harness)
        runtime = undefined
        release = undefined
      }
      release = cleanup
      return cleanup
    },
    requests: {},
    dispose: () => release?.(),
  } satisfies PluginServiceInstance
}

export default { create } satisfies PluginServiceContribution
