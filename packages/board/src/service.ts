import type {
  PluginServiceContribution,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
import { createBoard } from '@howaboua/pi-durable-board'

function create(): PluginServiceInstance {
  const board = createBoard()
  let release: (() => void) | undefined
  return {
    extensions: [board.extension],
    bindRuntime: async ({ harness, storage }) => {
      if (release) throw new Error('Board already has a bound runtime.')
      board.bind(harness, storage)
      const cleanup = () => {
        if (release !== cleanup) return
        board.unbind(harness)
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
