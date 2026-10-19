import type {
  PluginServiceContribution,
  PluginServiceHost,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
import { createContextManagement } from '@howaboua/pi-durable-context'

async function create(host: PluginServiceHost): Promise<PluginServiceInstance> {
  if (!host.models) throw new Error('Context requires host model access.')
  const context = createContextManagement({
    models: await host.models(),
    automaticIdleRollover: false,
  })
  let release: (() => void) | undefined
  return {
    extensions: [context.extension],
    defaultExtensionExclusions: [context.extension],
    bindRuntime: async ({ harness, storage }) => {
      if (release) throw new Error('Context already has a bound runtime.')
      context.bind(harness, storage)
      const cleanup = () => {
        if (release !== cleanup) return
        context.unbind(harness)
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
