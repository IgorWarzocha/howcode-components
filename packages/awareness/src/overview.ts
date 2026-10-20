import type { PluginServiceHost } from '@howaboua/howcode-sdk/plugins'
import type { WorkspaceHostWorkspace } from '@howaboua/howcode-sdk/workspace-host'
import type { AwarenessConfig } from './contracts.js'
import { folderIntent } from './folder-intent.js'

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}
function timestamp(at: number | null) {
  return at === null ? { status: 'unknown' as const } : { status: 'known' as const, at }
}

export async function overview(
  host: PluginServiceHost,
  config: AwarenessConfig,
  workspaceId?: string,
  offset = 0,
  limit = 20,
) {
  if (!host.workspaces) throw new Error('Workspace identities are unavailable.')
  const identities = await host.workspaces.list()
  const selected = workspaceId ? identities.filter((entry) => entry.id === workspaceId) : identities
  if (workspaceId && selected.length === 0) throw new Error('Workspace not found.')
  const ordered = selected
    .map((workspace) => ({
      ...workspace,
      intent: folderIntent(config, workspace.path, workspace.id),
    }))
    .sort(
      (a, b) =>
        b.intent.priority - a.intent.priority ||
        (a.lastHumanMessageAt ?? Number.MAX_SAFE_INTEGER) -
          (b.lastHumanMessageAt ?? Number.MAX_SAFE_INTEGER) ||
        a.name.localeCompare(b.name),
    )
  const workspaces: Awaited<ReturnType<typeof describeWorkspace>>[] = []
  for (const workspace of ordered.slice(offset, offset + limit)) {
    workspaces.push(
      await describeWorkspace(host, workspace, workspace.intent, workspaceId ? 20 : 5),
    )
  }
  return {
    generatedAt: Date.now(),
    policyNotice:
      'Folder policies guide the assistant, not a sandbox. Observation-only permits information, not suggestions or initiated extra work. Direct human work remains valid.',
    attentionGuidance:
      'Older untouched work may deserve a question about review or blockers, not an automatic task. Consult the workspace resident; no bot means a classic workspace, not permission to take over its work.',
    ordering: 'Priority, then oldest known human message. Unknown human history is not inferred.',
    total: selected.length,
    offset,
    nextOffset: offset + workspaces.length < selected.length ? offset + workspaces.length : null,
    truncated: offset + workspaces.length < selected.length,
    workspaces,
  }
}

async function describeWorkspace(
  host: PluginServiceHost,
  workspace: WorkspaceHostWorkspace,
  intent: ReturnType<typeof folderIntent>,
  threadLimit: number,
) {
  const identity = { id: workspace.id, name: workspace.name, path: workspace.path, ...intent }
  if (intent.policy === 'off-limits') return { ...identity, attention: { status: 'excluded' } }
  const resident = await resolveResident(host, workspace.id)
  return {
    ...identity,
    resident,
    lastHumanMessage: timestamp(workspace.lastHumanMessageAt),
    lastHowcodeActivity: timestamp(workspace.lastHowcodeActivityAt),
    git: await gitProgress(host, workspace.path),
    board: await boardReferences(host, resident, threadLimit),
  }
}

async function gitProgress(host: PluginServiceHost, path: string | null) {
  if (!path) return { status: 'unavailable', reason: 'Workspace has no backing folder.' }
  if (!host.workspaces?.gitProgress)
    return { status: 'unavailable', reason: 'No Git progress capability is active.' }
  try {
    return {
      ...(await host.workspaces.gitProgress(path)),
      attribution: 'Git progress does not establish human activity.',
    }
  } catch (error) {
    return { status: 'unavailable', reason: message(error) }
  }
}

async function resolveResident(host: PluginServiceHost, workspaceId: string) {
  if (!host.conversations)
    return { status: 'unavailable' as const, reason: 'Resident resolver is unavailable.' }
  try {
    const resident = await host.conversations.workspaceAgent(workspaceId)
    return resident
      ? { status: 'available' as const, ...resident }
      : { status: 'none' as const, label: 'No bot' }
  } catch (error) {
    return { status: 'unavailable' as const, reason: message(error) }
  }
}

async function boardReferences(
  host: PluginServiceHost,
  resident: Awaited<ReturnType<typeof resolveResident>>,
  limit: number,
) {
  if (resident.status !== 'available')
    return {
      status: 'unavailable',
      reason:
        resident.status === 'none' ? 'No bot; no resident Board.' : 'Resident is unavailable.',
    }
  if (!host.board) return { status: 'unavailable', reason: 'Board capability is unavailable.' }
  try {
    const projection = await host.board.threads(resident.mainConversationId, {
      status: 'open',
      order: 'oldest',
      limit,
    })
    return {
      status: 'available',
      threads: projection.threads,
      truncated: projection.truncated,
      interpretation:
        'Open thread references only. Read the underlying Board for review needs and blockers; no review or blocked status is inferred.',
    }
  } catch (error) {
    return { status: 'unavailable', reason: message(error) }
  }
}
