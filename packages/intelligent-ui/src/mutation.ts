import type {
  PluginServiceHost,
  PluginTheme,
  PluginToolContext,
} from '@howaboua/howcode-sdk/plugins'
import { type Action, applyEdits, type Document, type Source } from './contracts.js'
import type { createStore } from './store.js'
import type { createValidator } from './validation.js'

type Mutation = Extract<Action, { action: 'create' | 'edit' }>
type MutationHost = {
  store: ReturnType<typeof createStore>
  validator: ReturnType<typeof createValidator>
  publish: PluginServiceHost['publishEvent']
}

function draft(
  action: Mutation,
  existing: Document | null,
  ref: string,
  theme: PluginTheme,
  context: PluginToolContext,
): Document {
  let source: Source
  if (action.action === 'create') source = { html: action.html, css: action.css, js: action.js }
  else {
    if (!existing) throw new Error(`Draft not found: ${action.id}. Retry create with this id.`)
    source = applyEdits(existing.source, action.edits)
  }
  return {
    ref,
    id: action.id,
    name: action.action === 'create' ? action.name : (existing?.name ?? action.id),
    conversationId: context.conversationId,
    turnId: context.turnId,
    revision: (existing?.revision ?? 0) + 1,
    frozen: false,
    source,
    working: existing?.working ?? null,
    diagnostics: [
      { level: 'error', message: 'Validation pending', file: 'preview', line: 0, column: 0 },
    ],
    theme,
  }
}

export async function mutate(
  host: MutationHost,
  action: Mutation,
  existing: Document | null,
  ref: string,
  theme: PluginTheme,
  context: PluginToolContext,
) {
  if (action.id.startsWith('visualise:') || existing?.frozen)
    throw new Error('Historical documents are immutable. Create a new local id to fork.')
  const document = draft(action, existing, ref, theme, context)
  await host.store.freeze(context.conversationId, context.turnId)
  // Failed, interrupted and runtime-unavailable mutations retain their exact author files.
  await host.store.save(document)
  host.publish({ type: 'document', id: ref })
  host.publish({ type: 'outputs' })
  try {
    document.diagnostics = await host.validator.validate(document.source, theme, context.signal)
  } catch (error) {
    document.diagnostics = [
      {
        level: 'error',
        message: error instanceof Error ? error.message : String(error),
        file: 'preview',
        line: 0,
        column: 0,
      },
    ]
  }
  const failed = document.diagnostics.some((diagnostic) => diagnostic.level === 'error')
  if (!failed) {
    document.working = { source: document.source, revision: document.revision, theme }
  }
  await host.store.save(document)
  host.publish({ type: 'document', id: ref })
  host.publish({ type: 'outputs' })
  return {
    text: JSON.stringify({
      id: ref,
      revision: document.revision,
      status: failed ? 'failed' : 'working',
      sourceState: 'retained',
      display: failed ? (document.working ? 'stale' : 'unavailable') : 'current',
      diagnostics: document.diagnostics,
      validation:
        'Chromium startup console (500ms observation); not a guarantee against later interaction errors',
      ...(failed
        ? {
            retry: `Retry create with id ${action.id} to replace source, or edit with id ${action.id} to repair targeted blocks.`,
          }
        : {}),
    }),
    isError: failed,
  }
}
