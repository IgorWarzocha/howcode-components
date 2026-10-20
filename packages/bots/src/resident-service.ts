import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import { type ConversationId, type Harness, LiveDoc } from '@earendil-works/pi-durable'
import type {
  PluginAgentTool,
  PluginConversation,
  PluginServiceHost,
  PluginServiceInstance,
  PluginWorkspaceAgent,
} from '@howaboua/howcode-sdk/plugins'
import { identityPatch, object, revision, string } from './contracts.js'
import {
  RESIDENT_DEFAULT_EXTENSIONS,
  RESIDENT_EXTENSION,
  type Resident,
  strings,
} from './resident-contracts.js'
import { residentSetup } from './resident-setup.js'
import { readResidentView } from './resident-view.js'
import { residentStorage } from './storage.js'

/** Uses Bots' mutation line; native runtime and ordinary conversations remain host-owned. */
export function createResident(
  host: PluginServiceHost,
  serial: <T>(run: () => Promise<T>) => Promise<T>,
  workspaceOccupied: (workspaceId: string) => Promise<boolean>,
) {
  if (!(host.conversations && host.agent)) throw new Error('Resident requires conversation ports.')
  const conversations = host.conversations
  const storage = residentStorage(host.agent.dataDirectory)
  let harness: Harness | undefined
  let release: (() => void) | undefined
  async function requireResident() {
    const resident = await storage.load()
    if (!resident) throw new Error('Set up your assistant first.')
    return resident
  }
  async function save(resident: Resident) {
    await storage.save(resident)
    host.publishEvent({ type: 'resident' })
    return resident
  }
  const setup = residentSetup(host, save, workspaceOccupied)
  function checkRevision(resident: Resident, value: unknown) {
    if (revision(value) !== resident.revision)
      throw new Error('Identity changed. Reload the current identity or keep your edits and retry.')
  }
  async function busy(resident: Resident) {
    if (!harness) throw new Error('Assistant runtime is unavailable. Wait for it to reconnect.')
    const source = resident.currentConversationId
    const id = Number(source)
    if (!Number.isSafeInteger(id) || id < 0 || String(id) !== source)
      throw new Error('Invalid resident conversation ID.')
    // Durable conversation IDs are nominal numbers; validate the wire ID before conversion.
    const live = await harness.snapshot(LiveDoc, id as ConversationId, BACKGROUND_CONTEXT)
    const inspection = await harness.inspect(BACKGROUND_CONTEXT)
    return Boolean(
      live?.run ||
        inspection.tasks.some(
          (task) => !task.record.background && String(task.record.conversationId) === source,
        ) ||
        inspection.submissions.some((submission) => String(submission.conversationId) === source),
    )
  }
  async function selection(value: unknown) {
    const extensions =
      value === undefined ? [...RESIDENT_DEFAULT_EXTENSIONS] : strings(value, 'extensions')
    if (!extensions.includes(RESIDENT_EXTENSION))
      throw new Error('Include installation-resident-identity to keep the assistant identity.')
    const inventory = await conversations.extensions()
    const missing = extensions.filter(
      (name) => !inventory.available.some((item) => item.name === name),
    )
    if (missing.length > 0)
      throw new Error(
        `Assistant extensions unavailable: ${missing.join(', ')}. Install them or explicitly select your substitute extensions.`,
      )
    return extensions
  }
  async function configureConversation(chat: PluginConversation, extensions: string[]) {
    try {
      const inventory = await conversations.extensions(chat.id)
      for (const name of inventory.selected)
        if (!extensions.includes(name)) await conversations.selectExtension(chat.id, name, false)
      for (const name of extensions) await conversations.selectExtension(chat.id, name, true)
    } catch (cause) {
      throw new Error(
        `Assistant setup could not configure conversation ${chat.id}. It has been preserved as an ordinary conversation; fix the extension selection and retry.`,
        { cause },
      )
    }
  }
  async function continuingAnchor(resident: Resident) {
    await conversations.get(resident.currentConversationId)
    if (!host.board)
      throw new Error('Board is unavailable; the assistant family cannot be resolved.')
    const family = await host.board.family(resident.currentConversationId)
    if (
      !family ||
      (resident.familyAnchorConversationId &&
        resident.familyAnchorConversationId !== family.anchorConversationId)
    )
      throw new Error(
        'The assistant family is unavailable. Restore its existing Board before starting new work.',
      )
    return family.anchorConversationId
  }
  async function resolve(workspaceId?: string): Promise<PluginWorkspaceAgent | undefined> {
    const resident = await storage.load()
    if (
      !resident?.homeWorkspaceId ||
      (workspaceId !== undefined && resident.homeWorkspaceId !== workspaceId)
    )
      return undefined
    const anchor = await continuingAnchor(resident)
    return {
      mainConversationId: resident.currentConversationId,
      acceptsNewWork: true,
      name: resident.name,
      familyAnchorConversationId: anchor,
      role: 'installation',
    }
  }
  async function owns(conversationId: string | null) {
    if (conversationId === null) return false
    return Boolean((await storage.load())?.conversationIds.includes(conversationId))
  }
  async function freshResident(input: Record<string, unknown>, workspaceId: string) {
    const choices = setup.choices(input)
    const model = await setup.model(input)
    const extensions = await selection(input.extensions)
    const chat = await conversations.create(workspaceId, { purpose: 'resident' })
    // Save the native ID before configuration so retry repairs the same chat.
    return save({
      name: 'Assistant',
      instructions: '',
      avatar: '',
      revision: 1,
      extensions,
      currentConversationId: chat.id,
      conversationIds: [chat.id],
      homeWorkspaceId: workspaceId,
      familyAnchorConversationId: chat.id,
      pendingConversationId: null,
      setup: {
        ...choices,
        conversationPrepared: false,
        kickoffStarted: false,
        model,
        thread: null,
        launchStatus: 'pending',
        initiativeStatus: 'pending',
        blocker: null,
      },
    })
  }
  async function returningSetup(
    resident: Resident,
    input: Record<string, unknown>,
    workspaceId: string,
  ) {
    checkRevision(resident, input.revision)
    if (resident.homeWorkspaceId && resident.homeWorkspaceId !== workspaceId)
      throw new Error(
        'The assistant already has a home. Changing it requires an explicit migration, not setup retry.',
      )
    const choices = setup.choices(input)
    const unchanged =
      resident.setup &&
      JSON.stringify(resident.setup.launch) === JSON.stringify(choices.launch) &&
      JSON.stringify(resident.setup.initiative) === JSON.stringify(choices.initiative)
    return save({
      ...resident,
      homeWorkspaceId: workspaceId,
      revision: resident.revision + 1,
      setup: unchanged
        ? resident.setup
        : {
            ...choices,
            conversationPrepared: resident.setup?.conversationPrepared ?? true,
            kickoffStarted: resident.setup?.kickoffStarted ?? false,
            model: resident.setup?.model ?? null,
            thread: resident.setup?.thread ?? null,
            launchStatus: 'pending',
            initiativeStatus: 'pending',
            blocker: null,
          },
    })
  }
  async function prepareConversation(resident: Resident) {
    if (!resident.setup || resident.setup.conversationPrepared) return resident
    await configureConversation(
      await conversations.get(resident.currentConversationId),
      resident.extensions,
    )
    if (!(host.setup && resident.setup.model)) throw new Error('Model setup is unavailable.')
    await host.setup.selectModel({
      conversationId: resident.currentConversationId,
      ...resident.setup.model,
    })
    return save({ ...resident, setup: { ...resident.setup, conversationPrepared: true } })
  }
  async function beginSetup(resident: Resident) {
    if (!resident.setup || resident.setup.kickoffStarted) return resident
    if (!(host.setup && resident.familyAnchorConversationId))
      throw new Error(
        'Setup conversation delivery is unavailable. Retry setup after the host reconnects.',
      )
    // The host resolves Bots again; never call this while holding the mutation line.
    await host.setup.begin({
      conversationId: resident.currentConversationId,
      requestId: `howcode-setup:${resident.familyAnchorConversationId}`,
      message:
        'Help me establish my selected Howcode setup. Read the canonical Howcode setup Board thread and your resident_setup facts. Configure and verify my chosen launch behaviour and initiative policy separately using your available tools. Keep blockers and required user actions explicit; do not downgrade my choices. Keep the same setup thread through retries. Then continue our conversation. Do not add a recurring app test routine.',
    })
    return serial(async () => {
      const current = await requireResident()
      if (!current.setup) throw new Error('Setup choices are unavailable.')
      return save({ ...current, setup: { ...current.setup, kickoffStarted: true } })
    })
  }
  const requests = {
    'resident-view': () =>
      serial(async () => readResidentView(host, await storage.load(), busy, setup.models)),
    'resident-setup': async (payload: unknown) => {
      const configured = await serial(async () => {
        const input = object(payload)
        let resident = await storage.load()
        if (resident) checkRevision(resident, input.revision)
        setup.choices(input)
        const workspace = await setup.home(input)
        resident = resident
          ? await returningSetup(resident, input, workspace.id)
          : await freshResident(input, workspace.id)
        return setup.family(await prepareConversation(resident))
      })
      return beginSetup(configured)
    },
    'resident-edit': (payload: unknown) =>
      serial(async () => {
        const input = object(payload)
        const resident = await requireResident()
        checkRevision(resident, input.revision)
        const patch = identityPatch(input.patch)
        const extensions =
          input.extensions === undefined ? resident.extensions : await selection(input.extensions)
        return save({ ...resident, ...patch, extensions, revision: resident.revision + 1 })
      }),
    'resident-new': (payload: unknown) =>
      serial(async () => {
        const resident = await requireResident()
        checkRevision(resident, object(payload).revision)
        if (await busy(resident))
          throw new Error(
            'Assistant is working. Stop or finish the current turn before starting a new conversation.',
          )
        const extensions = await selection(resident.extensions)
        if (!resident.homeWorkspaceId)
          throw new Error('Choose the assistant home folder before creating a new conversation.')
        if (!host.board)
          throw new Error(
            'Board is unavailable; the continuing assistant family cannot be preserved.',
          )
        const anchor = await continuingAnchor(resident)
        const chat = resident.pendingConversationId
          ? await conversations.get(resident.pendingConversationId)
          : await conversations.create(resident.homeWorkspaceId, { purpose: 'resident' })
        await save({ ...resident, pendingConversationId: chat.id })
        await configureConversation(chat, extensions)
        await host.board.enrol({ conversationId: chat.id, anchorConversationId: anchor })
        await host.board.designateResident({
          anchorConversationId: anchor,
          conversationId: chat.id,
        })
        await save({
          ...resident,
          familyAnchorConversationId: anchor,
          currentConversationId: chat.id,
          pendingConversationId: null,
          conversationIds: [...resident.conversationIds, chat.id],
          revision: resident.revision + 1,
        })
        return chat
      }),
    'resident-open': (payload: unknown) =>
      serial(async () => {
        const resident = await requireResident()
        const input = object(payload)
        const id =
          input.conversationId === undefined
            ? resident.currentConversationId
            : string(input.conversationId, 'conversation')
        if (!resident.conversationIds.includes(id))
          throw new Error('Conversation is not in assistant history.')
        if (id === resident.currentConversationId && resident.setup?.conversationPrepared === false)
          throw new Error(
            'Assistant conversation preparation is incomplete. Retry setup; its conversation has been preserved.',
          )
        return conversations.get(id)
      }),
  }
  const extension = {
    name: RESIDENT_EXTENSION,
    sections: [
      {
        key: 'resident-identity',
        render: async (input: { conversationId: unknown }) => {
          const resident = await storage.load()
          if (!resident?.conversationIds.includes(String(input.conversationId))) return undefined
          const progress = resident.setup
          const facts =
            progress &&
            (progress.launchStatus !== 'complete' || progress.initiativeStatus !== 'complete')
              ? await setup.launchFacts()
              : null
          return [
            `You are ${resident.name}, the main assistant. Work in your own home workspace; coordinate elsewhere through workspace residents or ordinary chats, never manufacture a persistent bot. Keep each workspace’s context and Board local. Board notices are passive; use an explicit message only when a resident should start work.`,
            'Document useful work and decisions on Board when selected. Notes remain agent-local; look up another agent’s Notes deliberately, not by default. You may pursue related conversational sidequests without an open browser; wind down when useful work is done. Follow standing instructions for proactive work; do not invent a blanket approval policy or recurring app-test ritual.',
            progress
              ? `Canonical Howcode setup thread: ${JSON.stringify(progress.thread)}. Selected launch: ${JSON.stringify(progress.launch)} (${progress.launchStatus}); selected initiative: ${JSON.stringify(progress.initiative)} (${progress.initiativeStatus}). Establish and verify these actual choices separately, using your tools and the real OS. Record operating conditions, evidence and blockers in this same thread; reuse it on retries. Never silently downgrade unattended launch. Use resident_setup to inspect launch facts, record launch evidence, verify the actual initiative policy or report a blocker.`
              : 'Your existing identity and conversation history are preserved. Ask the user to choose the missing home and setup preferences in assistant setup.',
            facts
              ? `Host launch facts (no secrets): ${JSON.stringify(facts)}. Boot, login, automatic restart and survival after logout are distinct; verify only the selected configuration. Privilege/credential blockers keep setup incomplete.`
              : '',
            resident.instructions,
          ]
            .filter(Boolean)
            .join('\n')
        },
      },
    ],
  }
  const tools: PluginAgentTool[] = [
    {
      name: 'resident_setup',
      description:
        'Main-assistant setup. JSON: {action:"inspect"|"verify-initiative"} or {action:"record-launch",evidence} or {action:"blocked",part:"launch"|"initiative",reason}. Record actual configuration evidence, not intended settings.',
      execute: async (raw, context) => {
        try {
          const input = object(JSON.parse(raw))
          const snapshot = await serial(requireResident)
          if (snapshot.currentConversationId !== context.conversationId)
            throw new Error(
              'Only the continuing main assistant may update setup. Open its current conversation.',
            )
          // Pulses inspects its actual home through Bots' resolver; release our line first.
          const inspection =
            input.action === 'verify-initiative'
              ? await setup.inspectInitiative(snapshot)
              : undefined
          return await serial(async () => {
            const resident = await requireResident()
            checkRevision(resident, snapshot.revision)
            if (resident.currentConversationId !== context.conversationId)
              throw new Error(
                'Only the continuing main assistant may update setup. Open its current conversation.',
              )
            return { text: JSON.stringify(await setup.action(resident, input, inspection)) }
          })
        } catch (error) {
          return { text: error instanceof Error ? error.message : String(error), isError: true }
        }
      },
    },
  ]
  const bindRuntime: NonNullable<PluginServiceInstance['bindRuntime']> = async (runtime) => {
    if (harness) throw new Error('Assistant runtime is already bound.')
    harness = runtime.harness
    const unsubscribe = harness.subscribeCommits(() => host.publishEvent({ type: 'resident' }))
    const cleanup = () => {
      if (release !== cleanup) return
      unsubscribe()
      harness = undefined
      release = undefined
    }
    release = cleanup
    return cleanup
  }
  return { requests, extension, tools, owns, resolve, bindRuntime, dispose: () => release?.() }
}
