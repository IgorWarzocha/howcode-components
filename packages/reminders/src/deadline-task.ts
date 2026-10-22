import { defineTask, type Tx } from '@earendil-works/pi-durable'
import type { InputAdmissionDecision } from '@howaboua/howcode-sdk/input-delivery'
import { type ReminderRecord, Reminders } from './state.js'

const completed = { status: 'terminal', outcome: { status: 'completed', result: null } } as const

/** Policy and passive publication commit together; this task never submits an agent input. */
export function createReminderTask(
  check: (tx: Tx, reminder: ReminderRecord) => Promise<InputAdmissionDecision>,
) {
  return defineTask<
    { id: string; dueAt: number },
    { phase: 'wait'; after: number } | { phase: 'deliver' },
    null
  >({
    name: 'howcode.reminders.deadline',
    version: 1,
    initial: (input) => ({ phase: 'wait', after: input.dueAt }),
    phases: {
      wait: async (task, runtime, context) => {
        await runtime.sleepUntil(
          Math.max(0, task.state.checkpoint.after),
          { phase: 'deliver' },
          context,
        )
      },
      deliver: async (task, runtime, context) => {
        await runtime.commit(async (tx) => {
          const reminder = (await tx.doc(Reminders)).records[task.input.id]
          if (reminder?.delivery.status !== 'scheduled') return completed
          const now = runtime.now()
          const decision = await check(tx, reminder)
          if (decision.status === 'blocked') {
            reminder.delivery.error = decision.reason
            return {
              status: 'running',
              checkpoint: {
                phase: 'wait',
                // Recheck early explicit resume as well as the original restriction deadline.
                after: Math.max(
                  now + 1_000,
                  Math.min(decision.retryAt ?? now + 60_000, now + 60_000),
                ),
              },
            }
          }
          reminder.delivery = { status: 'delivered', deliveredAt: now }
          return completed
        }, context)
      },
    },
    abort: async (task, runtime, context) => {
      await runtime.commit(async (tx) => {
        const reminder = (await tx.doc(Reminders)).records[task.input.id]
        if (reminder?.delivery.status === 'scheduled')
          reminder.delivery = { status: 'cancelled', cancelledAt: runtime.now() }
        return { status: 'terminal', outcome: { status: 'aborted' } }
      }, context)
    },
  })
}
