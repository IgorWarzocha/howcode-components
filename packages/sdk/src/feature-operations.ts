import * as Schema from 'effect/Schema'

/** Transport identity supplied by the host, never decoded from operation arguments. */
export type FeatureOperationCaller = (
  | {
      kind: 'native'
      conversationId: string
      taskId: string
      /** Request this turn end after publishing the result, e.g. after retaining an activation continuation. */
      yield: () => void
    }
  | { kind: 'mcp' }
  | { kind: 'host' }
) & { signal?: AbortSignal }

export type FeatureOperationResult = Schema.Json

export type FeatureOperation = {
  readonly name: string
  readonly description: string
  /** Native callers must have this extension selected on their actual conversation. */
  readonly capability: string
  /** MCP access is independent of native extension selection and defaults to unavailable. */
  readonly mcp?: true
  readonly inputSchema: FeatureOperationResult
  readonly execute: (
    input: unknown,
    caller: FeatureOperationCaller,
  ) => Promise<FeatureOperationResult>
}

/** One feature-owned schema supplies discovery and strict validation for every adapter. */
export function defineFeatureOperation<Input>(definition: {
  name: string
  description: string
  capability: string
  mcp?: true
  schema: Schema.Codec<Input, unknown>
  execute: (input: Input, caller: FeatureOperationCaller) => Promise<FeatureOperationResult>
}): FeatureOperation {
  const document = Schema.toJsonSchemaDocument(definition.schema)
  const jsonSchema = { ...document.schema }
  if (Object.keys(document.definitions).length > 0) jsonSchema.$defs = document.definitions
  const inputSchema = Schema.decodeUnknownSync(Schema.Json)(jsonSchema)
  const decode = Schema.decodeUnknownPromise(definition.schema, { onExcessProperty: 'error' })
  return Object.freeze({
    name: definition.name,
    description: definition.description,
    capability: definition.capability,
    ...(definition.mcp ? { mcp: definition.mcp } : {}),
    inputSchema,
    async execute(input, caller) {
      caller.signal?.throwIfAborted()
      const decoded = await decode(input)
      caller.signal?.throwIfAborted()
      return definition.execute(decoded, caller)
    },
  })
}
