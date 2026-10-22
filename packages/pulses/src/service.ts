import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BACKGROUND_CONTEXT, withAbortSignal } from '@earendil-works/chord/context'
import { configure, type Harness, type Storage } from '@earendil-works/pi-durable'
import { NodeExecutionEnv } from '@earendil-works/pi-durable/env/node'
import type { InputTaskAuthorization } from '@howaboua/howcode-sdk/input-delivery'
import type {
  PluginConversation,
  PluginRequestContext,
  PluginServiceContribution,
  PluginServiceHost,
  PluginServiceInstance,
  PluginToolContext,
} from '@howaboua/howcode-sdk/plugins'
import { createPulses, pulsesSkill } from '@howaboua/pi-durable-pulses'
import { configureFixedDefinition, fixedRequest, inspectFixedDefinition } from './cadence.js'
import { readDefinitions } from './catalog.js'
import { createCatalogWatch } from './catalog-watch.js'
import { nativeId, type PreparedConfiguration, prepareConfiguration } from './configuration.js'
import { object, string } from './contracts.js'
import { createManualAdmission } from './manual-admission.js'
import { cadenceOperations } from './operations.js'
import { pulseTranscript } from './transcript.js'
import { workspaceFromKey, workspaceView } from './view.js'

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}
type ManualAuthority = {
  authorization?: InputTaskAuthorization
  authorize?: () => Promise<InputTaskAuthorization>
  signal?: AbortSignal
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
  const manualAdmission = createManualAdmission<ManualAuthority>()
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
    resolveToolBinding: async (api) => {
      const caller = await conversations.get(String(api.conversationId))
      if (!caller.workspaceId) throw new Error('Pulses requires a workspace association.')
      return caller.workspaceId
    },
    withToolRunAuthorization: (api, request, admitRun, context) => {
      if (!host.inputDelivery) throw new Error('Shared accepted-work authorization is unavailable.')
      const signal = context.abortSignal
      return host.inputDelivery.withTaskAuthorization(
        {
          conversationId: String(api.conversationId),
          taskId: String(api.taskId),
          ...(signal ? { signal } : {}),
        },
        (authorize) =>
          manualAdmission.run(request, { authorize, ...(signal ? { signal } : {}) }, admitRun),
      )
    },
    admit: async (binding, definition, trigger, context) => {
      const manual = manualAdmission.prepare(binding.key, definition.id, trigger)
      // Receipt rejoin precedes this lazy host validation; native reads still precede task creation.
      if (manual?.authorize) manual.authorization = await manual.authorize()
      const config = await prepareConfiguration(
        conversations,
        runtime(),
        binding,
        definition,
        context,
      )
      const configKey = key(binding.key, definition.id)
      if (config === undefined) prepared.delete(configKey)
      else prepared.set(configKey, config)
    },
    admitTransaction: async (tx, admission) => {
      if (!host.inputDelivery)
        return {
          status: 'blocked',
          reason: 'Shared proactive admission is unavailable.',
        }
      return host.inputDelivery.acceptTask(
        tx,
        {
          source: 'howcode.pulses',
          scopeId: admission.binding.key,
          occurrenceId: admission.requestId,
          conversationId: String(admission.conversationId),
          taskId: admission.taskId,
          kind: 'explicit',
        },
        manualAdmission.authority(admission)?.authorization,
      )
    },
    submitInput: async (input, context) => {
      if (!host.inputDelivery) throw new Error('Shared accepted-work delivery is unavailable.')
      return host.inputDelivery.deliver({
        source: 'howcode.pulses',
        conversationId: String(input.conversationId),
        requestId: input.requestId,
        content: input.content,
        semantics: { kind: 'operational', label: 'Pulse' },
        acceptedWork: {
          taskId: String(input.taskId),
          conversationId: String(input.conversationId),
        },
        mode: 'continuation',
        whenBusy: 'reject',
        ...(context.abortSignal ? { signal: context.abortSignal } : {}),
      })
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
    writeResult: async (delivery, context) => {
      return conversations.writeContext({
        conversationId: String(delivery.parentConversationId),
        sourceConversationId: String(delivery.conversationId),
        label: `Pulse result · ${delivery.title}`,
        text: delivery.text,
        requestId: delivery.requestId,
        ...(context.abortSignal ? { signal: context.abortSignal } : {}),
      })
    },
    onError: reportCatalogError,
  })
  async function inspectFixed() {
    runtime()
    return {
      ...(await inspectFixedDefinition(conversations, BACKGROUND_CONTEXT)),
      catchUpConcurrency: (await pulses.configuration(BACKGROUND_CONTEXT)).concurrency,
    }
  }
  async function configureFixed(payload: unknown) {
    runtime()
    const request = fixedRequest(payload)
    await configureFixedDefinition(conversations, request.everyMinutes, BACKGROUND_CONTEXT)
    if (request.catchUpConcurrency !== undefined)
      await pulses.setConcurrency(request.catchUpConcurrency, BACKGROUND_CONTEXT)
    await pulses.scan(BACKGROUND_CONTEXT)
    host.publishEvent({ type: 'pulses' })
    return inspectFixed()
  }
  async function configureConcurrency(payload: unknown) {
    runtime()
    const request = fixedRequest({ ...object(payload), everyMinutes: null })
    if (request.catchUpConcurrency === undefined) throw new Error('Expected catchUpConcurrency.')
    await pulses.setConcurrency(request.catchUpConcurrency, BACKGROUND_CONTEXT)
    await pulses.scan(BACKGROUND_CONTEXT)
    return {
      catchUpConcurrency: (await pulses.configuration(BACKGROUND_CONTEXT)).concurrency,
    }
  }
  async function view(workspaceId: string) {
    const result = await workspaceView(runtime(), pulses, workspaceId)
    return { ...result, error: ownerErrors.get(workspaceId) ?? scanError }
  }
  async function run(payload: unknown, authority: ManualAuthority) {
    const input = object(payload)
    runtime()
    const request = {
      bindingKey: string(input.workspaceId, 'workspace ID'),
      pulseId: string(input.pulseId, 'pulse ID'),
      requestId: string(input.requestId, 'request ID'),
    }
    const context = authority.signal
      ? withAbortSignal(authority.signal, BACKGROUND_CONTEXT)
      : BACKGROUND_CONTEXT
    const task = await manualAdmission.run(request, authority, async () => {
      context.abortSignal?.throwIfAborted()
      return pulses.run(request, context)
    })
    return { taskId: task === undefined ? null : String(task) }
  }
  function runFromTool(payload: unknown, context: PluginToolContext) {
    if (!host.inputDelivery) throw new Error('Shared accepted-work authorization is unavailable.')
    return host.inputDelivery.withTaskAuthorization(
      {
        conversationId: context.conversationId,
        taskId: context.taskId,
        ...(context.signal ? { signal: context.signal } : {}),
      },
      (authorize) =>
        run(payload, { authorize, ...(context.signal ? { signal: context.signal } : {}) }),
    )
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
    inputSource: {
      explicitReady: (tx, scopeId, now) => pulses.explicitReady(tx, scopeId, now),
      reconcile: async () => {
        await pulses.scan(BACKGROUND_CONTEXT)
      },
    },
    fixedInitiative: { inspect: inspectFixed },
    operations: cadenceOperations({
      configure: configureFixed,
      inspect: inspectFixed,
      concurrency: configureConcurrency,
    }),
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
            if (request.action === 'run') {
              return {
                text: JSON.stringify(await runFromTool({ ...request, workspaceId }, context)),
              }
            }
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
        await pulses.bind(value, BACKGROUND_CONTEXT)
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
      configureFixed,
      inspectFixed,
      configureConcurrency,
      view: (payload: unknown) => view(string(object(payload).workspaceId, 'workspace ID')),
      run: (payload: unknown, context?: PluginRequestContext) =>
        run(
          payload,
          context?.inputAuthorization ? { authorization: context.inputAuthorization } : {},
        ),
      stop,
      transcript: (payload: unknown) => pulseTranscript(runtime(), pulses, conversations, payload),
    },
    dispose: async () => {
      await release?.()
      closed = true
    },
  } satisfies PluginServiceInstance
}
export default { create } satisfies PluginServiceContribution
