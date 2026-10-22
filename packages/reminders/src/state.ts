import { defineDoc, type TaskId } from '@earendil-works/pi-durable'
import type { ReminderView } from './contracts.js'

type ReminderStatus =
  | { status: 'scheduled'; error?: string }
  | { status: 'delivered'; deliveredAt: number }
  | { status: 'acknowledged'; deliveredAt: number; acknowledgedAt: number }
  | { status: 'cancelled'; cancelledAt: number }

export type ReminderRecord = {
  id: string
  workspaceId: string
  conversationId: string
  text: string
  dueAt: number
  boardThread?: { boardId: string; threadId: string }
  createdAt: number
  createdBy: 'agent' | 'mcp' | 'host'
  taskId: TaskId
  delivery: ReminderStatus
}

export const Reminders = defineDoc<{ records: Record<string, ReminderRecord> }>({
  kind: 'howcode.reminders.records',
  version: 1,
  scope: 'session',
  checkpointWhen: (_value, _ops, { deltasSinceBase }) => deltasSinceBase >= 64,
  initial: () => ({ records: {} }),
})

export function settleReminder(
  record: ReminderRecord,
  action: 'acknowledge' | 'cancel',
  now: number,
) {
  const delivery = record.delivery
  if (action === 'cancel') {
    if (delivery.status === 'cancelled') return
    if (delivery.status !== 'scheduled')
      throw new Error('Delivered reminders must be acknowledged, not cancelled.')
    record.delivery = { status: 'cancelled', cancelledAt: now }
    return
  }
  if (delivery.status === 'acknowledged') return
  if (delivery.status !== 'delivered')
    throw new Error('Only a delivered reminder can be acknowledged.')
  record.delivery = {
    status: 'acknowledged',
    deliveredAt: delivery.deliveredAt,
    acknowledgedAt: now,
  }
}

export function reminderView(record: ReminderRecord): ReminderView {
  const boardThread = record.boardThread
  return {
    id: record.id,
    workspaceId: record.workspaceId,
    text: record.text,
    dueAt: record.dueAt,
    conversationId: record.conversationId,
    ...(boardThread
      ? { boardThread: { boardId: boardThread.boardId, threadId: boardThread.threadId } }
      : {}),
    ...record.delivery,
  }
}
