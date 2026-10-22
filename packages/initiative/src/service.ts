import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import { defineExtension, type Harness, ROOT_CONVERSATION_ID } from '@earendil-works/pi-durable'
import type { PluginInitiativeConfiguration } from '@howaboua/howcode-sdk/initiative-configuration'
import type {
  PluginServiceContribution,
  PluginServiceHost,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
import { type InitiativeView, object } from './contracts.js'
import { createControls } from './controls.js'
import { PolicyDeadline } from './deadline.js'
import { createOperations } from './operations.js'
import { inputPolicy } from './policy.js'
import { createRestrictionDeadline } from './restriction-deadline.js'
import { Initiative, scopeState } from './state.js'
import { createWakeTask } from './wake.js'

function create(host: PluginServiceHost): PluginServiceInstance {
  if (!(host.conversations && host.inputDelivery))
    throw new Error('Initiative requires conversation and native input-delivery ports.')
  const conversations = host.conversations
  const Wake = createWakeTask(conversations, host.inputDelivery)
  const RestrictionDeadline = createRestrictionDeadline(host.inputDelivery)
  const delivery = host.inputDelivery
  let harness: Harness | undefined
  let release: (() => Promise<void>) | undefined
  const runtime = () => {
    if (!harness) throw new Error('Initiative runtime is unavailable.')
    return harness
  }
  const changed = () => host.publishEvent({ type: 'initiative' })
  const reconcile = async () => {
    try {
      await delivery.reconcileSources()
    } catch (error) {
      throw new Error('Initiative policy was saved, but scheduled sources could not reconcile.', {
        cause: error,
      })
    }
  }
  const controls = createControls(runtime, conversations, changed, reconcile)
  const inspect: PluginInitiativeConfiguration['inspect'] = async ({ workspaceId }) => {
    const id = await controls.workspace({ workspaceId })
    const state = await runtime().snapshot(Initiative, BACKGROUND_CONTEXT)
    const scope = state?.scopes[id]
    if (!scope || scope.mode === 'off')
      return {
        mode: 'off',
        level: scope?.level ?? 'normal',
        operational: true,
        detail: 'No scheduled generic initiative.',
      }
    const resident = await conversations.workspaceAgent(id)
    if (!resident?.acceptsNewWork)
      return {
        mode: scope.mode,
        level: scope.level,
        operational: false,
        detail: 'An active resident is required.',
      }
    const task =
      scope.wakeTaskId === null
        ? undefined
        : await runtime().getTask(scope.wakeTaskId, BACKGROUND_CONTEXT)
    const operational =
      task !== undefined && task.state.status !== 'terminal' && !task.abortRequested
    return {
      mode: scope.mode,
      level: scope.level,
      operational,
      detail: operational
        ? 'Durable adaptive initiative is active; restrictions and user activity still apply.'
        : 'Adaptive deadline source is not running. Configure it again to recover.',
    }
  }
  const configure: PluginInitiativeConfiguration['configure'] = async (input) => {
    const workspaceId = await controls.workspace(input)
    if (input.mode !== 'off' && input.mode !== 'adaptive')
      throw new Error('Expected off or adaptive initiative.')
    const level = input.level ?? 'normal'
    if (!['off', 'low', 'normal', 'high'].includes(level))
      throw new Error('Invalid initiative level.')
    if (input.mode === 'adaptive') {
      const resident = await conversations.workspaceAgent(workspaceId)
      if (!resident?.acceptsNewWork)
        throw new Error('Adaptive initiative requires an active workspace resident.')
    }
    await runtime().commit(async (tx) => {
      const { scope } = await scopeState(tx, workspaceId, Date.now())
      const previous = scope.wakeTaskId === null ? undefined : await tx.task(scope.wakeTaskId)
      if (scope.mode !== input.mode) scope.configuredAt = Date.now()
      scope.mode = input.mode
      scope.level = level
      if (
        input.mode === 'adaptive' &&
        (!previous || previous.state.status === 'terminal' || previous.abortRequested)
      )
        scope.wakeTaskId = await tx.createTask(
          Wake,
          { workspaceId },
          {
            conversationId: ROOT_CONVERSATION_ID,
            ownership: { kind: 'conversation' },
            background: true,
          },
        )
    }, BACKGROUND_CONTEXT)
    changed()
    return inspect({ workspaceId })
  }
  const initiativeConfiguration = { configure, inspect } satisfies PluginInitiativeConfiguration
  async function view(payload: unknown): Promise<InitiativeView> {
    const input = object(payload)
    const selected =
      input.workspaceId !== undefined || input.conversationId !== undefined
        ? await controls.workspace(input)
        : undefined
    const workspaces = (await conversations.workspaces()).filter(
      (item) => !selected || item.id === selected,
    )
    await runtime().commit(async (tx) => {
      for (const workspace of workspaces) await scopeState(tx, workspace.id, Date.now())
    }, BACKGROUND_CONTEXT)
    const state = await runtime().snapshot(Initiative, BACKGROUND_CONTEXT)
    if (!state) throw new Error('Initiative policy is unavailable.')
    return {
      timing: state.timing,
      appSnoozedUntil: state.appSnoozedUntil,
      haltEpoch: state.haltEpoch,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      scopes: workspaces.map((workspace) => {
        const scope = state.scopes[workspace.id]
        if (!scope) throw new Error('Initiative scope is unavailable.')
        return {
          workspaceId: workspace.id,
          name: workspace.name,
          snoozedUntil: scope.snoozedUntil,
          halted: scope.resumedEpoch < state.haltEpoch,
          mode: scope.mode,
          level: scope.level,
          card: scope.card,
        }
      }),
    }
  }
  return {
    extensions: [
      defineExtension({
        name: 'howcode.initiative',
        tasks: [Wake, RestrictionDeadline, PolicyDeadline],
      }),
    ],
    inputPolicy,
    initiativeConfiguration,
    operations: createOperations({ controls, configure, inspect, conversations }),
    bindRuntime: async ({ harness: value }) => {
      if (harness) throw new Error('Initiative already has a bound runtime.')
      harness = value
      try {
        await value.commit(async (tx) => {
          const state = await tx.doc(Initiative)
          const previous =
            state.restrictionTaskId === null ? undefined : await tx.task(state.restrictionTaskId)
          if (!previous || previous.state.status === 'terminal' || previous.abortRequested)
            state.restrictionTaskId = await tx.createTask(RestrictionDeadline, null, {
              conversationId: ROOT_CONVERSATION_ID,
              ownership: { kind: 'conversation' },
              background: true,
            })
        }, BACKGROUND_CONTEXT)
      } catch (error) {
        harness = undefined
        throw error
      }
      const unsubscribe = value.subscribeCommits((publication) => {
        if (
          publication.changes.some(
            (change) =>
              'record' in change &&
              'kind' in change.record &&
              change.record.kind === Initiative.definition.kind,
          )
        )
          changed()
      })
      const cleanup = async () => {
        if (release !== cleanup) return
        unsubscribe()
        harness = undefined
        release = undefined
      }
      release = cleanup
      return cleanup
    },
    requests: { ...controls, view, configure, inspect },
    dispose: async () => {
      await release?.()
    },
  } satisfies PluginServiceInstance
}

export default { create } satisfies PluginServiceContribution
