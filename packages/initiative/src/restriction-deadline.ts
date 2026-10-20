import { defineTask } from '@earendil-works/pi-durable'
import type { InputDelivery } from '@howaboua/howcode-sdk/input-delivery'
import { waitForPolicyDeadline } from './deadline.js'

type DeadlineState = { phase: 'wait'; checkedAt: number; revision: number; retryAt: number | null }

export function createRestrictionDeadline(delivery: InputDelivery) {
  return defineTask<null, DeadlineState, null>({
    name: 'howcode.initiative.restriction-deadline',
    version: 1,
    initial: () => ({ phase: 'wait', checkedAt: Date.now(), revision: 0, retryAt: null }),
    phases: {
      wait: async (task, runtime, context) => {
        const checkpoint = task.state.checkpoint
        const cause = await waitForPolicyDeadline(
          runtime,
          (state) => {
            const deadlines = [
              state.appSnoozedUntil,
              ...Object.values(state.scopes).map((scope) => scope.snoozedUntil),
            ].filter((at): at is number => at !== null && at > checkpoint.checkedAt)
            if (deadlines.length === 0) return null
            return Math.max(Math.min(...deadlines), checkpoint.retryAt ?? 0)
          },
          context,
        )
        let checkedAt = checkpoint.checkedAt
        let retryAt: number | null = null
        if (cause === 'due') {
          try {
            const reconciledAt = runtime.now()
            await delivery.reconcileSources()
            checkedAt = reconciledAt
          } catch (error) {
            runtime.signal.throwIfAborted()
            runtime.report(error)
            retryAt = runtime.now() + 60_000
          }
        }
        await runtime.commit(
          () => ({
            status: 'running',
            checkpoint: { phase: 'wait', checkedAt, revision: checkpoint.revision + 1, retryAt },
          }),
          context,
        )
      },
    },
    abort: (_task, runtime, context) =>
      runtime.commit(() => ({ status: 'terminal', outcome: { status: 'aborted' } }), context),
  })
}
