import type { Context } from '@earendil-works/chord'
import { defineTask, type TaskId, type TaskRuntime } from '@earendil-works/pi-durable'
import { Initiative, type InitiativeState } from './state.js'

export const PolicyDeadline = defineTask<number, { phase: 'wait' } | { phase: 'due' }, null>({
  name: 'howcode.initiative.policy-deadline',
  version: 1,
  initial: () => ({ phase: 'wait' }),
  phases: {
    wait: (task, runtime, context) => runtime.sleepUntil(task.input, { phase: 'due' }, context),
    due: (_task, runtime, context) =>
      runtime.commit(
        () => ({ status: 'terminal', outcome: { status: 'completed', result: null } }),
        context,
      ),
  },
  abort: (_task, runtime, context) =>
    runtime.commit(() => ({ status: 'terminal', outcome: { status: 'aborted' } }), context),
})

/** Watches accelerate source reconciliation; an absolute deadline is always recomputed after recovery. */
export async function waitForPolicyDeadline<I, S extends { phase: string }, R, H extends object>(
  runtime: TaskRuntime<I, S, R, H>,
  select: (state: Readonly<InitiativeState>) => number | null,
  context: Context,
) {
  const watch = await runtime.watchDoc(Initiative, context)
  if (!watch?.value) throw new Error('Initiative policy is unavailable.')
  let timer: TaskId | undefined
  let changed: (() => void) | undefined
  let cancelled: ((reason: unknown) => void) | undefined
  const policyChanged = new Promise<'policy'>((resolve) => {
    changed = () => resolve('policy')
  })
  const aborted = new Promise<never>((_resolve, reject) => {
    cancelled = reject
  })
  const abort = () => {
    cancelled?.(runtime.signal.reason)
  }
  runtime.signal.addEventListener('abort', abort, { once: true })
  watch.start(async () => {
    changed?.()
  })
  try {
    runtime.signal.throwIfAborted()
    const deadline = select(watch.value)
    // Rejoin a surviving sleep after recovery; policy changes cancel only this observer's child.
    for (const owned of await runtime.ownedTasks(context)) {
      if (owned.kind !== PolicyDeadline.definition.name) continue
      if (
        timer === undefined &&
        deadline !== null &&
        owned.input === deadline &&
        !owned.abortRequested
      )
        timer = owned.id
      else await runtime.abortOwned(owned.id, context)
    }
    if (deadline !== null && timer === undefined) {
      await runtime.commit(async (tx) => {
        timer = await tx.createTask(PolicyDeadline, deadline, {
          ownership: { kind: 'task', taskId: runtime.taskId },
        })
      }, context)
    }
    const due =
      timer === undefined
        ? policyChanged
        : runtime.waitForTask(timer, context).then((receipt) => {
            if (receipt.state.outcome?.status !== 'completed')
              throw new Error('Initiative policy deadline stopped before it was due.')
            return 'due' as const
          })
    return await Promise.race([
      policyChanged,
      due,
      aborted,
      watch.closed.then((): never => {
        throw new Error('Initiative policy observer closed.')
      }),
    ])
  } finally {
    runtime.signal.removeEventListener('abort', abort)
    await watch.stop()
    if (timer !== undefined && !runtime.signal.aborted) await runtime.abortOwned(timer, context)
  }
}
