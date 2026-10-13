import type { Context } from '@earendil-works/chord'
import type { ExecutionEnv } from '@earendil-works/pi-durable/env'
import type { PulseSource } from '@howaboua/pi-durable-pulses'

/** Only definitions are catalogued; journals and artifacts remain agent-owned files. */
export async function readDefinitions(
  env: ExecutionEnv,
  root: string,
  context: Context,
): Promise<PulseSource[]> {
  const path = await env.joinPath([root, 'pulses'], context)
  if (!path.ok) throw path.error
  const entries = await env.listDir(path.value, context)
  if (!entries.ok) {
    if (entries.error.code === 'not_found') return []
    throw entries.error
  }
  return Promise.all(
    entries.value
      .filter((entry) => entry.kind === 'directory')
      .map(async (entry) => {
        const definition = await env.joinPath([entry.path, 'PULSE.md'], context)
        if (!definition.ok) return { id: entry.name, text: '', error: definition.error.message }
        const content = await env.readTextFile(definition.value, context)
        return content.ok
          ? { id: entry.name, text: content.value }
          : { id: entry.name, text: '', error: content.error.message }
      }),
  )
}
