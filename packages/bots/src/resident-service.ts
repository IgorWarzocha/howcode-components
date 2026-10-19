import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import { type ConversationId, type Harness, LiveDoc } from '@earendil-works/pi-durable'
import { DEFAULT_WORKSPACE_ID } from '@howaboua/howcode-sdk/navigation'
import type {
  PluginConversation,
  PluginServiceHost,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
import { identityPatch, object, revision, string } from './contracts.js'
import {
  RESIDENT_DEFAULT_EXTENSIONS,
  RESIDENT_EXTENSION,
  type Resident,
  type ResidentView,
  strings,
} from './resident-contracts.js'
import { residentStorage } from './storage.js'

/** Uses Bots' mutation line; native runtime and ordinary conversations remain host-owned. */
export function createResident(
  host: PluginServiceHost,
  serial: <T>(run: () => Promise<T>) => Promise<T>,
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
  async function createConversation(extensions: string[]) {
    const chat = await conversations.create(DEFAULT_WORKSPACE_ID)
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
    return chat
  }
  async function owns(conversationId: string | null) {
    if (conversationId === null) return false
    return Boolean((await storage.load())?.conversationIds.includes(conversationId))
  }
  async function readHistory(ids: readonly string[], warnings: string[]) {
    const history: PluginConversation[] = []
    for (const id of ids) {
      try {
        history.push(await conversations.get(id))
      } catch (error) {
        warnings.push(
          `Conversation ${id} is unavailable; its binding has been preserved. ${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }
    return history
  }
  function extensionWarnings(
    names: readonly string[],
    available: readonly string[],
    selected: readonly string[] | null,
  ) {
    const warnings: string[] = []
    for (const name of names) {
      if (!available.includes(name))
        warnings.push(
          `Extension ${name} is unavailable. Install it or choose a substitute in assistant settings.`,
        )
      else if (selected && !selected.includes(name))
        warnings.push(
          `Extension ${name} is not selected in the current conversation. Use Tools to choose your implementation.`,
        )
    }
    return warnings
  }
  async function readStatus(
    resident: Resident | null,
    current: PluginConversation | null,
    warnings: string[],
  ): Promise<Pick<ResidentView, 'busy' | 'status'>> {
    if (!resident) return { busy: false, status: 'ready' }
    if (!current) return { busy: false, status: 'unavailable' }
    try {
      const working = await busy(resident)
      return { busy: working, status: working ? 'working' : 'ready' }
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : String(error))
      return { busy: true, status: 'unavailable' }
    }
  }
  const requests = {
    'resident-view': () =>
      serial(async () => {
        const resident = await storage.load()
        const warnings: string[] = []
        const inventory = await conversations.extensions()
        const history = await readHistory(resident?.conversationIds ?? [], warnings)
        const current = history.find((chat) => chat.id === resident?.currentConversationId) ?? null
        const selected = current ? await conversations.extensions(current.id) : inventory
        const status = await readStatus(resident, current, warnings)
        warnings.push(
          ...extensionWarnings(
            resident?.extensions ?? RESIDENT_DEFAULT_EXTENSIONS,
            inventory.available.map((item) => item.name),
            current ? selected.selected : null,
          ),
        )
        return {
          resident,
          current,
          history: history.reverse(),
          ...status,
          warnings,
          availableExtensions: inventory.available,
          selectedExtensions: selected.selected,
        }
      }),
    'resident-setup': (payload: unknown) =>
      serial(async () => {
        if (await storage.load()) throw new Error('Assistant is already set up.')
        const input = object(payload)
        const name = string(input.name, 'name')
        const instructions = string(input.instructions, 'instructions', true)
        const avatar = input.avatar === undefined ? '' : string(input.avatar, 'avatar', true)
        const extensions = await selection(input.extensions)
        const chat = await createConversation(extensions)
        return save({
          name,
          instructions,
          avatar,
          revision: 1,
          extensions,
          currentConversationId: chat.id,
          conversationIds: [chat.id],
        })
      }),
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
        const chat = await createConversation(extensions)
        await save({
          ...resident,
          currentConversationId: chat.id,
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
          return `You are ${resident.name}, the installation-wide assistant. Your identity is shared across your conversations. Use your selected Notes and Board tools for durable knowledge; Board owns summaries.\n${resident.instructions}`
        },
      },
    ],
  }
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
  return { requests, extension, owns, bindRuntime, dispose: () => release?.() }
}
