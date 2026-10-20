import type { Context } from '@earendil-works/chord'
import type { TaskRuntime } from '@earendil-works/pi-durable'
import { Initiative, type InitiativeState } from './state.js'

type DeadlineRuntime = Pick<
  TaskRuntime<unknown, { phase: string }, unknown, object>,
  'watchDoc' | 'sleep' | 'signal'
>

/** Watches accelerate source reconciliation; an absolute deadline is always recomputed after recovery. */
export async function waitForPolicyDeadline(
  runtime: DeadlineRuntime,
  select: (state: Readonly<InitiativeState>) => number | null,
  context: Context,
) {
  const watch = await runtime.watchDoc(Initiative, context)
  if (!watch?.value) throw new Error('Initiative policy is unavailable.')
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
    const timer =
      deadline === null
        ? policyChanged
        : runtime.sleep(deadline, context).then(() => 'due' as const)
    return await Promise.race([
      policyChanged,
      timer,
      aborted,
      watch.closed.then((): never => {
        throw new Error('Initiative policy observer closed.')
      }),
    ])
  } finally {
    runtime.signal.removeEventListener('abort', abort)
    await watch.stop()
  }
}
