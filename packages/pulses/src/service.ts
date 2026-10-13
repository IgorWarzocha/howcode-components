import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import { configure, type Harness, LiveDoc, type Storage } from '@earendil-works/pi-durable'
import { NodeExecutionEnv } from '@earendil-works/pi-durable/env/node'
import type {
  PluginConversation,
  PluginServiceContribution,
  PluginServiceHost,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
import { createPulses, type PulseCatalogItem, pulsesSkill } from '@howaboua/pi-durable-pulses'
import { readDefinitions } from './catalog.js'
import { createCatalogWatch } from './catalog-watch.js'
import { nativeId, type PreparedConfiguration, prepareConfiguration } from './configuration.js'
import { object, type PulseView, string } from './contracts.js'

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}
function workspaceFromKey(value: string): string {
  const identity: unknown = JSON.parse(value)
  if (!Array.isArray(identity) || identity.length !== 2 || typeof identity[1] !== 'string')
    throw new Error('Invalid pulse workspace reference.')
  return string(identity[0], 'pulse workspace reference')
}
function definitionFields(definition: PulseCatalogItem) {
  if (definition.status === 'invalid')
    return { body: '', schedule: '', quietHours: null, enabled: false, error: definition.error }
  const time = (minute: number) =>
    `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
  return {
    body: definition.body,
    schedule: definition.scheduleText,
    quietHours: definition.quietHours
      ? `${time(definition.quietHours.startMinute)}–${time(definition.quietHours.endMinute)}`
      : null,
    enabled: definition.enabled,
    error: null,
  }
}
type Observation = Awaited<ReturnType<ReturnType<typeof createPulses>['observe']>>[number]
function activity(task: Observation['task'], working: boolean) {
  if (working) return 'Running'
  if (task?.state.status === 'terminal') {
    const outcome = task.state.outcome
    if (outcome.status !== 'completed') return outcome.status
    const receipt = object(outcome.result)
    if (receipt.status === 'done') return 'Completed'
    if (receipt.status === 'aborted') return 'Aborted'
    if (receipt.status === 'unanswered')
      return `Unanswered · ${string(receipt.reason, 'native outcome reason')}`
    throw new Error('Invalid native pulse outcome.')
  }
  return 'Not run yet'
}

function create(host: PluginServiceHost): PluginServiceInstance {
  if (!host.conversations) throw new Error('Pulses requires conversation ports.')
  const conversations = host.conversations
  let harness: Harness | undefined
  let runtimeStorage: Storage | undefined
  let closed = false
  let scanError: string | null = null
  let release: (() => Promise<void>) | undefined
  let catalogWatch: ReturnType<typeof createCatalogWatch> | undefined
  let scanTimer: ReturnType<typeof setTimeout> | undefined
  let catalogFlight: Promise<void> | undefined
  let catalogDirty = false
  const reportCatalogError = (error: unknown) => {
    scanError = message(error)
    host.publishEvent({ type: 'pulses' })
  }
  function catalogChanged() {
    if (closed || !catalogWatch) return
    catalogDirty = true
    if (scanTimer) clearTimeout(scanTimer)
    scanTimer = setTimeout(() => {
      scanTimer = undefined
      if (catalogFlight) return
      catalogFlight = (async () => {
        while (catalogDirty && catalogWatch) {
          catalogDirty = false
          try {
            await pulses.scan(BACKGROUND_CONTEXT)
            scanError = null
            host.publishEvent({ type: 'pulses' })
          } catch (error) {
            reportCatalogError(error)
          }
        }
      })().finally(() => {
        catalogFlight = undefined
      })
    }, 100)
  }
  const prepared = new Map<string, PreparedConfiguration>()
  const ownerErrors = new Map<string, string>()
  const key = (workspaceId: string, pulseId: string) => JSON.stringify([workspaceId, pulseId])
  const runtime = () => {
    if (!harness || closed) throw new Error('Pulses runtime is unavailable.')
    return harness
  }
  const pulses = createPulses({
    getBindings: async () => {
      const workspaces = (await conversations.workspaces()).filter(
        (workspace) => workspace.directoryId !== null,
      )
      catalogWatch?.reconcile(
        workspaces.map((workspace) => string(workspace.directoryId, 'workspace directory')),
      )
      return Promise.all(
        workspaces.map(async (workspace) => {
          // Broken Bot associations block admission, not inspection of the user's definitions.
          ownerErrors.delete(workspace.id)
          const owner = await conversations.workspaceAgent(workspace.id).catch((error) => {
            ownerErrors.set(workspace.id, message(error))
            return undefined
          })
          if (owner?.acceptsNewWork === false)
            ownerErrors.set(
              workspace.id,
              'Workspace bot is inactive. Activate it before running pulses.',
            )
          return {
            key: workspace.id,
            root: string(workspace.directoryId, 'workspace directory'),
            ...(owner ? { parentConversationId: nativeId(owner.mainConversationId) } : {}),
          }
        }),
      )
    },
    // Howcode's actual runtime is local Node; this adapter makes that capability explicit.
    readDefinitions: (binding, context) =>
      readDefinitions(new NodeExecutionEnv({ cwd: binding.root }), binding.root, context),
    admit: async (binding, definition, _trigger, context) => {
      prepared.set(
        key(binding.key, definition.id),
        await prepareConfiguration(conversations, runtime(), binding, definition, context),
      )
    },
    configure: async (tx, id, binding, definition, { created }) => {
      const config = prepared.get(key(binding.key, definition.id))
      if (!config) throw new Error('Pulse configuration was not prepared before admission.')
      await configure(
        tx,
        id,
        created ? config : { cwd: config.cwd, instructions: config.instructions },
      )
    },
    writeResult: async (delivery) => {
      return conversations.writeContext({
        conversationId: String(delivery.parentConversationId),
        sourceConversationId: String(delivery.conversationId),
        label: `Pulse result · ${delivery.title}`,
        text: delivery.text,
        requestId: delivery.requestId,
      })
    },
    onError: reportCatalogError,
  })
  async function view(workspaceId: string) {
    runtime()
    const [catalog, observed] = await Promise.all([
      pulses.catalog(BACKGROUND_CONTEXT),
      pulses.observe(BACKGROUND_CONTEXT),
    ])
    const views: PulseView[] = await Promise.all(
      catalog
        .filter((definition) => definition.bindingKey === workspaceId)
        .map(async (definition) => {
          const observedPulse = observed.find(
            (item) => item.key === key(workspaceId, definition.id),
          )
          const conversationId = observedPulse?.current?.conversationId
          const live =
            conversationId === undefined
              ? undefined
              : await runtime().snapshot(LiveDoc, conversationId, BACKGROUND_CONTEXT)
          const task = observedPulse?.task
          const working = Boolean(live?.run || (task && task.state.status !== 'terminal'))
          return {
            id: definition.id,
            title: definition.title,
            path: definition.path,
            ...definitionFields(definition),
            conversationId: conversationId === undefined ? null : String(conversationId),
            history: (observedPulse?.history ?? []).map((item) => String(item.conversationId)),
            activity: activity(task, working),
            working,
          }
        }),
    )
    return { pulses: views, error: ownerErrors.get(workspaceId) ?? scanError }
  }
  async function ownedConversation(payload: unknown) {
    runtime()
    const input = object(payload)
    const workspaceId = string(input.workspaceId, 'workspace ID')
    const id = string(input.conversationId, 'conversation ID')
    const refs = await pulses.observe(BACKGROUND_CONTEXT)
    if (
      !refs.some(
        (item) =>
          workspaceFromKey(item.key) === workspaceId &&
          item.history.some((ref) => String(ref.conversationId) === id),
      )
    )
      throw new Error('Conversation does not belong to this workspace’s pulses.')
    return id
  }
  async function run(payload: unknown) {
    const input = object(payload)
    runtime()
    const task = await pulses.run(
      {
        bindingKey: string(input.workspaceId, 'workspace ID'),
        pulseId: string(input.pulseId, 'pulse ID'),
        requestId: string(input.requestId, 'request ID'),
      },
      BACKGROUND_CONTEXT,
    )
    return { taskId: task === undefined ? null : String(task) }
  }
  async function stop(payload: unknown) {
    const input = object(payload)
    runtime()
    await pulses.stop(
      {
        bindingKey: string(input.workspaceId, 'workspace ID'),
        pulseId: string(input.pulseId, 'pulse ID'),
      },
      BACKGROUND_CONTEXT,
    )
  }
  async function assertStopOutsideCaller(workspaceId: string, pulseId: string, caller: string) {
    // Joining abort also waits for passive delivery. A tool in either subtree can block that boundary.
    const storage = runtimeStorage
    if (!storage) throw new Error('Pulses runtime is unavailable.')
    const reference = (await pulses.observe(BACKGROUND_CONTEXT)).find(
      (item) => item.key === key(workspaceId, pulseId),
    )?.current
    const seen = new Set<number>()
    let cursor = nativeId(caller)
    while (!seen.has(cursor)) {
      if (reference?.conversationId === cursor)
        throw new Error(
          'Cannot stop your own executing pulse from inside its work. Use Pulses Stop or another conversation.',
        )
      if (reference?.parentConversationId === cursor)
        throw new Error(
          'Cannot join pulse Stop from its result recipient or a descendant. Use Pulses Stop or an independent conversation.',
        )
      seen.add(cursor)
      const record = await storage.conversation(cursor, BACKGROUND_CONTEXT)
      if (!record?.owner) return
      cursor = record.owner.conversationId
    }
    throw new Error('Cycle in native pulse ownership.')
  }
  const skillPath = fileURLToPath(
    new URL('../skills/pulses-ops/SKILL.md', import.meta.resolve('@howaboua/pi-durable-pulses')),
  )
  const skill = pulsesSkill(skillPath, dirname(skillPath))
  return {
    extensions: [pulses.extension],
    skills: [
      {
        name: skill.name,
        description: skill.description,
        filePath: skill.filePath,
        extensionName: pulses.extension.name,
      },
    ],
    tools: [
      {
        name: 'workspace_pulses',
        description:
          'List, manually run or stop folder-owned pulses in your workspace. JSON: {action:"list"} or {action:"run",pulseId,requestId} or {action:"stop",pulseId}. Reuse the same requestId after an uncertain run response; manual runs bypass quiet hours without overlapping native work.',
        execute: async (input, context) => {
          try {
            const request = object(JSON.parse(input))
            const workspaceId = (await conversations.get(context.conversationId)).workspaceId
            if (!workspaceId) throw new Error('Conversation has no workspace.')
            if (request.action === 'list') {
              const result = await view(workspaceId)
              return {
                text: JSON.stringify({
                  ...result,
                  pulses: result.pulses.map(({ body: _body, ...summary }) => summary),
                }),
              }
            }
            if (request.action === 'run')
              return { text: JSON.stringify(await run({ ...request, workspaceId })) }
            if (request.action !== 'stop') throw new Error('Expected list, run or stop.')
            await assertStopOutsideCaller(
              workspaceId,
              string(request.pulseId, 'pulse ID'),
              context.conversationId,
            )
            await stop({ ...request, workspaceId })
            return { text: 'Stopped.' }
          } catch (error) {
            return { text: message(error), isError: true }
          }
        },
      },
    ],
    conversationAssociation: async (id: string): Promise<PluginConversation | undefined> => {
      if (!harness || closed) return undefined
      for (const item of await pulses.observe(BACKGROUND_CONTEXT)) {
        const reference = item.history.find((ref) => String(ref.conversationId) === id)
        if (!reference) continue
        return {
          id,
          workspaceId: workspaceFromKey(item.key),
          directoryId: reference.root,
          composerProfile: 'general',
        }
      }
      return undefined
    },
    bindRuntime: async ({ harness: value, storage }) => {
      if (harness) throw new Error('Pulses already has a bound runtime.')
      harness = value
      runtimeStorage = storage
      catalogWatch = createCatalogWatch(catalogChanged, reportCatalogError)
      const unsubscribe = value.subscribeCommits(() => host.publishEvent({ type: 'pulses' }))
      try {
        pulses.bind(value, BACKGROUND_CONTEXT)
      } catch (error) {
        catalogWatch.close()
        catalogWatch = undefined
        unsubscribe()
        if (scanTimer) clearTimeout(scanTimer)
        scanTimer = undefined
        await catalogFlight
        catalogFlight = undefined
        await pulses.unbind()
        harness = undefined
        runtimeStorage = undefined
        throw error
      }
      const cleanup = async () => {
        if (release !== cleanup) return
        unsubscribe()
        catalogWatch?.close()
        catalogWatch = undefined
        if (scanTimer) clearTimeout(scanTimer)
        scanTimer = undefined
        catalogDirty = false
        await catalogFlight
        await pulses.unbind()
        harness = undefined
        runtimeStorage = undefined
        prepared.clear()
        ownerErrors.clear()
        release = undefined
      }
      release = cleanup
      return cleanup
    },
    requests: {
      view: (payload: unknown) => view(string(object(payload).workspaceId, 'workspace ID')),
      run,
      stop,
      transcript: async (payload: unknown) =>
        conversations.transcript(await ownedConversation(payload)),
    },
    dispose: async () => {
      await release?.()
      closed = true
    },
  } satisfies PluginServiceInstance
}
export default { create } satisfies PluginServiceContribution
