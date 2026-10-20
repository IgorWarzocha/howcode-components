import { createHash } from 'node:crypto'
import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import {
  type ConversationId,
  defineExtension,
  type Harness,
  type TaskId,
} from '@earendil-works/pi-durable'
import {
  defineFeatureOperation,
  type FeatureOperationCaller,
} from '@howaboua/howcode-sdk/feature-operations'
import type {
  PluginServiceContribution,
  PluginServiceHost,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
import { Schema } from 'effect'
import {
  deadline,
  decodeIdentity,
  decodeOperation,
  decodeWorkspace,
  nonempty,
  type ReminderOperation,
  ReminderOperationSchema,
} from './contracts.js'
import { createReminderTask } from './deadline-task.js'
import { Reminders, reminderView, settleReminder } from './state.js'

const capability = '@howaboua/howcode-reminders.reminders'
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error))
const json = Schema.decodeUnknownSync(Schema.Json)

function nativeId(value: string): ConversationId {
  const id = Number(value)
  if (!Number.isSafeInteger(id) || id < 0 || String(id) !== value)
    throw new Error('Invalid native conversation ID.')
  return id as ConversationId
}

function create(host: PluginServiceHost): PluginServiceInstance {
  if (!host.conversations) throw new Error('Reminders requires conversation ports.')
  const conversations = host.conversations
  let harness: Harness | undefined
  let release: (() => void) | undefined
  let closed = false
  const runtime = () => {
    if (!harness || closed) throw new Error('Reminders runtime is unavailable.')
    return harness
  }
  const Due = createReminderTask(async (tx, reminder) => {
    if (!host.inputDelivery)
      return { status: 'blocked', reason: 'Reminder delivery policy is unavailable.' }
    return host.inputDelivery.admitPassive(tx, {
      source: 'howcode.reminders',
      scopeId: reminder.workspaceId,
      occurrenceId: reminder.id,
      conversationId: reminder.conversationId,
      kind: 'reminder',
    })
  })
  const extension = defineExtension({ name: 'howcode.reminders.deadlines', tasks: [Due] })

  async function view(workspaceId?: string) {
    return runtime().commit(async (tx) => {
      const state = await tx.doc(Reminders)
      const reminders = await Promise.all(
        Object.values(state.records)
          .filter((record) =>
            workspaceId === undefined
              ? record.delivery.status === 'delivered'
              : record.workspaceId === workspaceId,
          )
          .sort((left, right) => left.dueAt - right.dueAt)
          .map(async (record) => {
            const result = reminderView(record)
            if (record.delivery.status !== 'scheduled') return result
            const task = await tx.task(record.taskId)
            if (!task) return { ...result, error: 'Reminder deadline task is missing.' }
            if (task.state.status === 'terminal') {
              const outcome = task.state.outcome
              return {
                ...result,
                error: `Reminder deadline stopped: ${outcome.status}. ${outcome.error?.message ?? outcome.reason ?? ''}`,
              }
            }
            return result
          }),
      )
      return { reminders, error: null }
    }, BACKGROUND_CONTEXT)
  }

  async function settle(workspaceId: string, id: string, action: 'acknowledge' | 'cancel') {
    const value = runtime()
    const result = await value.commit(async (tx) => {
      const record = (await tx.doc(Reminders)).records[id]
      if (!record || record.workspaceId !== workspaceId) throw new Error('Reminder not found.')
      settleReminder(record, action, Date.now())
      return { view: reminderView(record), taskId: record.taskId }
    }, BACKGROUND_CONTEXT)
    if (action === 'cancel') {
      await value.abortTask(result.taskId, BACKGROUND_CONTEXT)
      await value.waitForTask(result.taskId, BACKGROUND_CONTEXT)
    }
    return result.view
  }

  async function execute(
    input: ReminderOperation,
    caller: {
      kind: FeatureOperationCaller['kind']
      conversationId?: string
      signal?: AbortSignal
    },
  ) {
    caller.signal?.throwIfAborted()
    const conversationId =
      input.conversationId ?? (caller.kind === 'native' ? caller.conversationId : undefined)
    if (!conversationId) throw new Error('conversationId is required outside a conversation.')
    const conversation = await conversations.get(conversationId)
    const workspaceId = conversation.workspaceId
    if (!workspaceId) throw new Error('Reminder target has no workspace.')
    if (input.action === 'list') return json(await view(workspaceId))
    if (input.action !== 'create') return json(await settle(workspaceId, input.id, input.action))
    const text = nonempty(input.text, 'Reminder text', 4_000)
    const requestId = nonempty(input.requestId, 'requestId', 200)
    const dueAt = deadline(input.dueAt)
    const boardThread = input.boardThread
      ? {
          boardId: nonempty(input.boardThread.boardId, 'Board ID', 300),
          threadId: nonempty(input.boardThread.threadId, 'Board thread ID', 300),
        }
      : undefined
    const id = `reminder-${createHash('sha256')
      .update(JSON.stringify([workspaceId, requestId]))
      .digest('hex')
      .slice(0, 24)}`
    const value = runtime()
    const result = await value.commit(async (tx) => {
      const state = await tx.doc(Reminders)
      const previous = state.records[id]
      if (previous) {
        if (
          previous.text !== text ||
          previous.dueAt !== dueAt ||
          previous.conversationId !== conversationId ||
          JSON.stringify(previous.boardThread) !== JSON.stringify(boardThread)
        )
          throw new Error('requestId already identifies a different reminder; use a new requestId.')
        return reminderView(previous)
      }
      const taskId = await tx.createTask(
        Due,
        { id, dueAt },
        {
          ownership: { kind: 'conversation' },
          conversationId: nativeId(conversationId),
          background: true,
        },
      )
      const record = {
        id,
        workspaceId,
        conversationId,
        text,
        dueAt,
        ...(boardThread ? { boardThread } : {}),
        createdAt: Date.now(),
        createdBy: caller.kind === 'native' ? ('agent' as const) : caller.kind,
        taskId,
        delivery: { status: 'scheduled' as const },
      }
      state.records[id] = record
      return reminderView(record)
    }, BACKGROUND_CONTEXT)
    value.resume()
    return json(result)
  }
  const operation = defineFeatureOperation({
    name: 'reminders.manage',
    description:
      'Create, inspect, acknowledge or cancel one-shot passive reminders; dueAt is an ISO time with timezone offset',
    capability,
    mcp: true,
    schema: ReminderOperationSchema,
    execute,
  })
  return {
    extensions: [extension],
    operations: [operation],
    tools: [
      {
        name: 'reminders',
        description:
          'One-shot passive reminders. JSON: {action:"create",text,dueAt,requestId,boardThread?} | {action:"list"} | {action:"acknowledge"|"cancel",id}. dueAt: ISO time with timezone offset. Delivery never starts work.',
        execute: async (input, context) => {
          try {
            return {
              text: JSON.stringify(
                await execute(decodeOperation(JSON.parse(input)), {
                  kind: 'native',
                  conversationId: context.conversationId,
                  ...(context.signal ? { signal: context.signal } : {}),
                }),
              ),
            }
          } catch (error) {
            return { text: errorMessage(error), isError: true }
          }
        },
      },
    ],
    bindRuntime: async ({ harness: value }) => {
      if (harness || closed) throw new Error('Reminders cannot bind this runtime.')
      harness = value
      const unsubscribe = value.subscribeCommits((publication) => {
        if (
          publication.changes.some(
            (change) =>
              (change.type === 'document' && change.record.kind === Reminders.definition.kind) ||
              (change.type === 'task' && change.value.kind === Due.definition.name),
          )
        )
          host.publishEvent({ type: 'reminders' })
      })
      const cleanup = () => {
        if (release !== cleanup) return
        unsubscribe()
        harness = undefined
        release = undefined
      }
      release = cleanup
      return cleanup
    },
    requests: {
      attention: () => view(),
      view: (payload: unknown) => view(decodeWorkspace(payload).workspaceId),
      acknowledge: (payload: unknown) => {
        const input = decodeIdentity(payload)
        return settle(input.workspaceId, input.id, 'acknowledge')
      },
      cancel: (payload: unknown) => {
        const input = decodeIdentity(payload)
        return settle(input.workspaceId, input.id, 'cancel')
      },
      open: async (payload: unknown) => {
        const input = decodeIdentity(payload)
        const record = (await runtime().snapshot(Reminders, BACKGROUND_CONTEXT))?.records[input.id]
        if (!record || record.workspaceId !== input.workspaceId)
          throw new Error('Reminder not found.')
        return conversations.get(record.conversationId)
      },
    },
    deleteConversations: async (ids) => {
      if (!harness) return
      const value = runtime()
      const tasks = await value.commit(async (tx) => {
        const state = await tx.doc(Reminders)
        const cancelled: TaskId[] = []
        for (const record of Object.values(state.records)) {
          if (!ids.includes(record.conversationId) || record.delivery.status !== 'scheduled')
            continue
          record.delivery = { status: 'cancelled', cancelledAt: Date.now() }
          cancelled.push(record.taskId)
        }
        return cancelled
      }, BACKGROUND_CONTEXT)
      for (const task of tasks) {
        await value.abortTask(task, BACKGROUND_CONTEXT)
        await value.waitForTask(task, BACKGROUND_CONTEXT)
      }
    },
    dispose: () => {
      release?.()
      closed = true
    },
  } satisfies PluginServiceInstance
}

export default { create } satisfies PluginServiceContribution
