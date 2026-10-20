import type {
  PluginConversation,
  PluginConversations,
  PluginServiceHost,
} from '@howaboua/howcode-sdk/plugins'
import {
  RESIDENT_DEFAULT_EXTENSIONS,
  type Resident,
  type ResidentView,
} from './resident-contracts.js'

async function readHistory(
  conversations: PluginConversations,
  ids: readonly string[],
  warnings: string[],
) {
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
  isWorking: (resident: Resident) => Promise<boolean>,
  warnings: string[],
): Promise<Pick<ResidentView, 'busy' | 'status'>> {
  if (!resident) return { busy: false, status: 'ready' }
  if (!current || resident.setup?.conversationPrepared === false)
    return { busy: false, status: 'unavailable' }
  try {
    const working = await isWorking(resident)
    return { busy: working, status: working ? 'working' : 'ready' }
  } catch (error) {
    warnings.push(error instanceof Error ? error.message : String(error))
    return { busy: true, status: 'unavailable' }
  }
}

async function homeDirectory(
  host: PluginServiceHost,
  resident: Resident | null,
  warnings: string[],
) {
  if (!resident?.homeWorkspaceId) return null
  try {
    if (!host.workspaces) throw new Error('Workspace access is unavailable.')
    const workspace = (await host.workspaces.list()).find(
      (item) => item.id === resident.homeWorkspaceId,
    )
    if (!workspace?.path)
      throw new Error('The assistant home workspace has no available backing folder.')
    return workspace.path
  } catch (error) {
    warnings.push(
      `Assistant home folder unavailable. ${error instanceof Error ? error.message : String(error)}`,
    )
    return null
  }
}

function setupWarnings(resident: Resident | null) {
  const warnings: string[] = []
  if (resident?.setup?.conversationPrepared === false)
    warnings.push(
      'Assistant conversation preparation is incomplete. Retry setup; its conversation has been preserved.',
    )
  if (resident?.pendingConversationId)
    warnings.push(
      `Conversation ${resident.pendingConversationId} is awaiting family enrolment. Retry New conversation to finish it; its transcript has been preserved.`,
    )
  if (
    resident?.setup &&
    (resident.setup.launchStatus !== 'complete' || resident.setup.initiativeStatus !== 'complete')
  )
    warnings.push(
      resident.setup.blocker ??
        'Launch and initiative setup is incomplete. Continue in the assistant conversation and its Howcode setup Board thread.',
    )
  return warnings
}

export async function readResidentView(
  host: PluginServiceHost,
  resident: Resident | null,
  isWorking: (resident: Resident) => Promise<boolean>,
  models: () => Promise<ResidentView['setupModels']['available']>,
): Promise<ResidentView> {
  const conversations = host.conversations
  if (!conversations) throw new Error('Resident requires conversation ports.')
  const warnings: string[] = []
  const inventory = await conversations.extensions()
  const history = await readHistory(conversations, resident?.conversationIds ?? [], warnings)
  const current = history.find((chat) => chat.id === resident?.currentConversationId) ?? null
  const selected = current ? await conversations.extensions(current.id) : inventory
  const status = await readStatus(resident, current, isWorking, warnings)
  let availableModels: ResidentView['setupModels']['available'] = []
  try {
    availableModels = await models()
  } catch (error) {
    warnings.push(error instanceof Error ? error.message : String(error))
  }
  warnings.push(
    ...setupWarnings(resident),
    ...extensionWarnings(
      resident?.extensions ?? RESIDENT_DEFAULT_EXTENSIONS,
      inventory.available.map((item) => item.name),
      current ? selected.selected : null,
    ),
  )
  const home = await homeDirectory(host, resident, warnings)
  return {
    resident,
    current,
    history: history.reverse(),
    ...status,
    warnings: [...new Set(warnings)],
    homeDirectory: home,
    availableExtensions: inventory.available.map((item) => ({
      name: item.name,
      tools: [...item.tools],
    })),
    selectedExtensions: [...selected.selected],
    setupRequired: !(
      resident?.homeWorkspaceId &&
      resident.setup?.thread &&
      resident.setup.conversationPrepared &&
      resident.setup.kickoffStarted
    ),
    setupModels: { available: availableModels, selected: null },
  }
}
