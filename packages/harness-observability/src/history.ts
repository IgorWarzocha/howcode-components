import type { JsonValue } from '@earendil-works/chord'
import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import type {
  ConversationId,
  Cursor,
  EntryId,
  EntryRecord,
  Storage,
  TaskId,
  TaskRecord,
} from '@earendil-works/pi-durable'
import type { Usage } from './contracts.js'

type RecordTask = TaskRecord<JsonValue, JsonValue, JsonValue>
const executionKinds = new Set([
  'howaboua.execution.nested-tool.notebook',
  'howaboua.execution.nested-tool.code',
  'howaboua.execution.nested-tool.worker-code',
])
function fields(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}
function numericId(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

async function recordOutcome(
  row: Usage,
  task: RecordTask,
  entry: (id: number) => Promise<EntryRecord | undefined>,
) {
  const state = task.state
  if (state.status !== 'terminal' && state.status !== 'completing') {
    row.active++
    return
  }
  if (state.outcome.status !== 'completed') {
    row.interrupted++
    return
  }
  if (executionKinds.has(task.kind)) {
    const result = fields(state.outcome.result)
    if (state.outcome.result === null || typeof state.outcome.result !== 'object') row.unknown++
    else if (result.isError) row.error++
    else row.success++
    return
  }
  // Nested semantic results retire with their caller. Scheduler completion proves neither success nor failure.
  const resultId = numericId(fields(state.outcome.result).entryId)
  const result =
    resultId === undefined
      ? undefined
      : (await entry(resultId))?.model?.find((item) => item.role === 'toolResult')
  if (!result) row.unknown++
  else if (result.isError) row.error++
  else row.success++
}

async function retainedTasks(storage: Storage, conversationId: ConversationId) {
  const tasks = new Map<number, RecordTask>()
  let cursor: Cursor | undefined
  do {
    const page = await storage.scanTasks({ conversationId }, 256, cursor, BACKGROUND_CONTEXT)
    for (const task of page.items) {
      if (task.kind === 'pi.tool' || executionKinds.has(task.kind)) tasks.set(task.id, task)
    }
    cursor = page.next
  } while (cursor)
  return tasks
}

/** One row per retained native task, not per replay, live event, or printed tool output. */
export async function readHistory(storage: Storage, conversationId: ConversationId) {
  const tasks = await retainedTasks(storage, conversationId)
  const entries = new Map<number, EntryRecord | undefined>()
  async function entry(id: number) {
    // Native numeric IDs are checked before restoring their erased nominal type.
    if (!entries.has(id))
      entries.set(id, (await storage.entry(id as EntryId, BACKGROUND_CONTEXT))?.entry)
    return entries.get(id)
  }
  async function assistant(task: RecordTask): Promise<EntryRecord | undefined> {
    let current: RecordTask | undefined = task
    const seen = new Set<number>()
    while (current && !seen.has(current.id)) {
      seen.add(current.id)
      const input = fields(current.input)
      const id = numericId(input.assistant)
      if (id !== undefined) return entry(id)
      const parent: number | undefined =
        numericId(fields(input.parent).taskId) ?? numericId(input.parent) ?? current.owner
      if (parent === undefined) return undefined
      current = tasks.get(parent) ?? (await storage.task(parent as TaskId, BACKGROUND_CONTEXT))
    }
    return undefined
  }
  const rows = new Map<string, Usage>()
  let unattributed = 0
  async function record(task: RecordTask) {
    const input = fields(task.input)
    const execution = executionKinds.has(task.kind)
    const nested = execution || input.kind === 'nested'
    const source = await assistant(task)
    const message = source?.model?.find((item) => item.role === 'assistant')
    const call = nested
      ? fields(input.call)
      : message?.content.find((block) => block.type === 'toolCall' && block.id === input.callId)
    const name = execution ? input.name : fields(call).name
    if (typeof name !== 'string' || !name) {
      unattributed++
      return
    }
    const model = message ? `${message.provider}/${message.model}` : 'Unknown model'
    const key = JSON.stringify([name, model])
    const row = rows.get(key) ?? {
      tool: name,
      model,
      calls: 0,
      nested: 0,
      success: 0,
      error: 0,
      active: 0,
      interrupted: 0,
      unknown: 0,
    }
    rows.set(key, row)
    row.calls++
    if (nested) row.nested++
    await recordOutcome(row, task, entry)
  }
  const retained = [...tasks.values()]
  // Bound independent record reads; pagination and parent ancestry stay sequential.
  for (let offset = 0; offset < retained.length; offset += 16) {
    const batch = await Promise.allSettled(retained.slice(offset, offset + 16).map(record))
    const failure = batch.find((item) => item.status === 'rejected')
    if (failure) throw failure.reason
  }
  return {
    usage: [...rows.values()].sort((a, b) => b.calls - a.calls || a.tool.localeCompare(b.tool)),
    unattributed,
  }
}
