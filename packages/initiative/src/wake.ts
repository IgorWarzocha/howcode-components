import type { Context } from '@earendil-works/chord'
import { defineTask, type TaskRuntime } from '@earendil-works/pi-durable'
import type { InputDelivery } from '@howaboua/howcode-sdk/input-delivery'
import type { PluginConversations } from '@howaboua/howcode-sdk/plugins'
import { waitForPolicyDeadline } from './deadline.js'
import { nextOpportunity } from './policy.js'
import { restriction } from './state.js'

const retryMs = 60_000
const prompt =
  'This is an optional initiative opportunity, not a backlog or an order to manufacture work. Follow standing instructions. Consult the workspace overview when available before suggesting cross-workspace work; speak to the workspace resident rather than taking over its tasks. Continue useful accepted work or do nothing when appropriate.'

type WakeInput = { workspaceId: string }
type WakeState =
  | {
      phase: 'wait'
      sequence: number
      revision: number
      retryAt: number | null
      problem: string | null
    }
  | { phase: 'dispatch'; sequence: number; revision: number }
type WakeRuntime = TaskRuntime<WakeInput, WakeState, null, object>

/** Source state and absolute deadlines are authoritative; the watch only accelerates reconciliation. */
async function waitForOpportunity(
  runtime: WakeRuntime,
  workspaceId: string,
  retryAt: number | null,
  context: Context,
) {
  return waitForPolicyDeadline(
    runtime,
    (state) => {
      const scope = state.scopes[workspaceId]
      const now = runtime.now()
      const restricted = scope ? restriction(state, scope, now) : null
      const eligibleAt = scope?.mode === 'adaptive' ? nextOpportunity(state, scope, now) : null
      const deadline = restricted?.allowed === false ? (restricted.retryAt ?? null) : eligibleAt
      return deadline === null ? null : Math.max(deadline, retryAt ?? 0)
    },
    context,
  )
}

export function createWakeTask(conversations: PluginConversations, delivery: InputDelivery) {
  return defineTask<WakeInput, WakeState, null>({
    name: 'howcode.initiative.wake',
    version: 1,
    initial: () => ({ phase: 'wait', sequence: 0, revision: 0, retryAt: null, problem: null }),
    phases: {
      wait: async (task, runtime, context) => {
        const checkpoint = task.state.checkpoint
        const cause = await waitForOpportunity(
          runtime,
          task.input.workspaceId,
          checkpoint.retryAt,
          context,
        )
        await runtime.commit(
          () => ({
            status: 'running',
            checkpoint:
              cause === 'due'
                ? {
                    phase: 'dispatch',
                    sequence: checkpoint.sequence,
                    revision: checkpoint.revision + 1,
                  }
                : { ...checkpoint, revision: checkpoint.revision + 1, retryAt: null },
          }),
          context,
        )
      },
      dispatch: async (task, runtime, context) => {
        const checkpoint = task.state.checkpoint
        let sequence = checkpoint.sequence
        let problem: string | null = null
        let retryAt: number | null = null
        try {
          const resident = await conversations.workspaceAgent(task.input.workspaceId)
          if (!resident?.acceptsNewWork)
            throw new Error('Workspace has no active resident for initiative.')
          const result = await delivery.start({
            source: 'howcode.initiative',
            scopeId: task.input.workspaceId,
            occurrenceId: `initiative:${task.id}:${sequence}`,
            conversationId: resident.mainConversationId,
            kind: 'generic',
            content: prompt,
            semantics: { kind: 'operational', label: 'Initiative' },
          })
          if (result.status === 'blocked') {
            problem = result.reason
            retryAt = result.retryAt ?? runtime.now() + retryMs
          }
          sequence += 1
        } catch (error) {
          runtime.signal.throwIfAborted()
          runtime.report(error)
          problem = error instanceof Error ? error.message : String(error)
          retryAt = runtime.now() + retryMs
          // An uncertain response retains its occurrence across every policy change and restart.
        }
        await runtime.commit(
          () => ({
            status: 'running',
            checkpoint: {
              phase: 'wait',
              sequence,
              revision: checkpoint.revision + 1,
              retryAt,
              problem,
            },
          }),
          context,
        )
      },
    },
    abort: (_task, runtime, context) =>
      runtime.commit(() => ({ status: 'terminal', outcome: { status: 'aborted' } }), context),
  })
}
