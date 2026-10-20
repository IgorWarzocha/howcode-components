import type {
  PluginConversation,
  PluginConversations,
  PluginServiceHost,
} from '@howaboua/howcode-sdk/plugins'
import type { Resident, ResidentView } from './resident-contracts.js'

async function readCurrent(
  conversations: PluginConversations,
  resident: Resident | null,
  warnings: string[],
): Promise<PluginConversation | null> {
  if (!resident) return null
  try {
    return await conversations.get(resident.currentConversationId)
  } catch (error) {
    warnings.push(
      `Assistant conversation ${resident.currentConversationId} is unavailable; its binding has been preserved. ${error instanceof Error ? error.message : String(error)}`,
    )
    return null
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

function conversationWarnings(resident: Resident | null) {
  const warnings: string[] = []
  if (resident?.setup?.conversationPrepared === false)
    warnings.push('Assistant creation did not finish. Its conversation has been preserved.')
  if (resident?.pendingConversationId)
    warnings.push(
      'Another assistant conversation is awaiting Board access. Its transcript has been preserved.',
    )
  return warnings
}

export async function readResidentView(
  host: PluginServiceHost,
  resident: Resident | null,
  models: () => Promise<ResidentView['setupModels']['available']>,
): Promise<ResidentView> {
  const conversations = host.conversations
  if (!conversations) throw new Error('Resident requires conversation ports.')
  const warnings: string[] = []
  const inventory = await conversations.extensions()
  const current = await readCurrent(conversations, resident, warnings)
  const creationRequired =
    !resident?.homeWorkspaceId || resident.setup?.conversationPrepared === false
  let availableModels: ResidentView['setupModels']['available'] = []
  if (creationRequired) {
    try {
      availableModels = await models()
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : String(error))
    }
  }
  warnings.push(...conversationWarnings(resident))
  const home = await homeDirectory(host, resident, warnings)
  return {
    resident,
    current,
    warnings: [...new Set(warnings)],
    homeDirectory: home,
    availableExtensions: inventory.available.map((item) => ({
      name: item.name,
      tools: [...item.tools],
    })),
    creationRequired,
    setupModels: { available: availableModels, selected: null },
  }
}
