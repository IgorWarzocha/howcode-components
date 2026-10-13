import type { PluginServiceContribution } from '@howaboua/howcode-sdk/plugins'
import * as Schema from 'effect/Schema'
import { createTerminalServiceComponent } from './component.js'
import { createTerminalRuntime } from './runtime.js'
import { createWorkspaceTerminalOperations } from './workspace-terminals.js'

const requestId = Schema.Union([Schema.String, Schema.Number])
const requestSchema = Schema.TaggedUnion({
  Request: {
    id: requestId,
    tag: Schema.String,
    payload: Schema.Unknown,
    headers: Schema.Array(Schema.mutable(Schema.Tuple([Schema.String, Schema.String]))),
    isNotification: Schema.optionalKey(Schema.Literal(true)),
    traceId: Schema.optionalKey(Schema.String),
    spanId: Schema.optionalKey(Schema.String),
    sampled: Schema.optionalKey(Schema.Boolean),
  },
  Ack: { requestId },
  Interrupt: { requestId },
  Ping: {},
  Eof: {},
})

export const terminalServiceContribution = {
  create(host) {
    if (!host.terminal)
      throw new Error('Terminal service requires host storage and transport ports.')
    const runtime = createTerminalRuntime(host.terminal)
    const component = createTerminalServiceComponent(runtime, host.terminal.send)
    return {
      requests: {},
      terminal: {
        write: async (message: unknown) =>
          component.write(await Schema.decodeUnknownPromise(requestSchema)(message)),
        listTerminals: runtime.listTerminals,
        ...createWorkspaceTerminalOperations(runtime),
      },
      dispose: component.dispose,
    }
  },
} satisfies PluginServiceContribution

export default terminalServiceContribution
