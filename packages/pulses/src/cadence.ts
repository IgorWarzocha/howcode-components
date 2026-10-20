import type { Context } from '@earendil-works/chord'
import { NodeExecutionEnv } from '@earendil-works/pi-durable/env/node'
import type { FixedInitiativeState } from '@howaboua/howcode-sdk/fixed-initiative'
import type {
  PluginConversations,
  PluginWorkspace,
  PluginWorkspaceAgent,
} from '@howaboua/howcode-sdk/plugins'
import { parsePulseDefinition, parsePulseFrontmatter } from '@howaboua/pi-durable-pulses'
import { object } from './contracts.js'

const managedId = 'howcode-fixed-initiative'
const marker = 'howcode-fixed-initiative-v1'
const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u
const trailingSlash = /\/$/u
const lineEnding = /\r?\n/u
const managedFields = /^(schedule|enabled|target):/u
const enableFields = /^(enabled|target):/u

async function replaceDefinition(
  env: NodeExecutionEnv,
  directory: string,
  path: string,
  text: string,
  context: Context,
) {
  const mkdir = await env.createDir(directory, { recursive: true }, context)
  if (!mkdir.ok) throw mkdir.error
  const temporary = `${path}.${crypto.randomUUID()}.tmp`
  try {
    const write = await env.writeFile(temporary, text, context)
    if (!write.ok) throw write.error
    const replace = await env.renameFile(temporary, path, context)
    if (!replace.ok) throw replace.error
  } catch (error) {
    const cleanup = await env.remove(temporary, { force: true }, context)
    if (!cleanup.ok)
      throw new AggregateError(
        [error, cleanup.error],
        'Could not update managed Pulse or remove its temporary file.',
      )
    throw error
  }
}

export function fixedRequest(payload: unknown) {
  const input = object(payload)
  const minutes = input.everyMinutes
  if (
    minutes !== null &&
    (typeof minutes !== 'number' || !Number.isSafeInteger(minutes) || minutes < 1)
  )
    throw new Error(
      'everyMinutes must be a positive whole number, or null to disable fixed initiative.',
    )
  const concurrency = input.catchUpConcurrency
  if (
    concurrency !== undefined &&
    (typeof concurrency !== 'number' ||
      !Number.isSafeInteger(concurrency) ||
      concurrency < 1 ||
      concurrency > 32)
  )
    throw new Error('catchUpConcurrency must be a whole number from 1 to 32.')
  return { everyMinutes: minutes, catchUpConcurrency: concurrency }
}

async function mainHome(conversations: PluginConversations) {
  const homes: { workspace: PluginWorkspace; owner: PluginWorkspaceAgent }[] = []
  for (const workspace of await conversations.workspaces()) {
    const owner = await conversations.workspaceAgent(workspace.id)
    if (owner?.role === 'installation') homes.push({ workspace, owner })
  }
  if (homes.length !== 1)
    throw new Error('Choose one main assistant home before configuring fixed initiative.')
  const home = homes[0]
  if (!home?.workspace.directoryId)
    throw new Error('The main assistant home must have a backing folder.')
  return {
    workspaceId: home.workspace.id,
    root: home.workspace.directoryId,
    conversationId: home.owner.mainConversationId,
  }
}

export async function inspectFixedDefinition(
  conversations: PluginConversations,
  context: Context,
): Promise<Omit<FixedInitiativeState, 'catchUpConcurrency'>> {
  const home = await mainHome(conversations)
  const path = `${home.root.replace(trailingSlash, '')}/pulses/${managedId}/PULSE.md`
  const env = new NodeExecutionEnv({ cwd: home.root })
  const existing = await env.readTextFile(path, context)
  if (!existing.ok) {
    if (existing.error.code !== 'not_found') throw existing.error
    return {
      workspaceId: home.workspaceId,
      path,
      enabled: false,
      everyMinutes: null,
      target: 'resident',
      managed: false,
    }
  }
  if (parsePulseFrontmatter(existing.value).data.managedBy !== marker)
    throw new Error(`The fixed initiative path contains an unmanaged Pulse: ${path}`)
  const definition = parsePulseDefinition(
    { key: home.workspaceId, root: home.root },
    { id: managedId, text: existing.value },
  )
  if (definition.status === 'invalid') throw new Error(definition.error)
  if (definition.schedule.kind !== 'interval' || definition.target !== 'resident')
    throw new Error(`Managed fixed initiative must use an interval and resident target: ${path}`)
  return {
    workspaceId: home.workspaceId,
    path,
    enabled: definition.enabled,
    everyMinutes: definition.schedule.everyMs / 60_000,
    target: 'resident',
    managed: true,
  }
}

/** The explicit local-Node adapter owns file mutation; portable scheduling only reads definitions. */
export async function configureFixedDefinition(
  conversations: PluginConversations,
  everyMinutes: number | null,
  context: Context,
) {
  const home = await mainHome(conversations)
  const root = home.root
  const env = new NodeExecutionEnv({ cwd: root })
  const directory = `${root.replace(trailingSlash, '')}/pulses/${managedId}`
  const path = `${directory}/PULSE.md`
  const existing = await env.readTextFile(path, context)
  if (!existing.ok && existing.error.code !== 'not_found') throw existing.error
  let text: string
  if (existing.ok) {
    if (parsePulseFrontmatter(existing.value).data.managedBy !== marker)
      throw new Error(`Refusing to overwrite an unmanaged Pulse definition: ${path}`)
    const header = frontmatter.exec(existing.value)
    if (!header?.[1]) throw new Error(`Managed Pulse has invalid frontmatter: ${path}`)
    // Preserve user instructions and all unrelated metadata, including edits to the managed job.
    const retained = header[1]
      .split(lineEnding)
      .filter((line) => !(everyMinutes === null ? enableFields : managedFields).test(line))
    const schedule = everyMinutes === null ? '' : `schedule: every ${everyMinutes} minutes\n`
    text = `---\n${retained.join('\n')}\n${schedule}enabled: ${everyMinutes !== null}\ntarget: resident\n---\n${existing.value.slice(header[0].length)}`
  } else if (everyMinutes === null) {
    return {
      workspaceId: home.workspaceId,
      path,
      enabled: false,
      created: false,
    }
  } else {
    text = `---\ntitle: Main assistant initiative\nmanagedBy: ${marker}\nschedule: every ${everyMinutes} minutes\nenabled: true\ntarget: resident\n---\nReview your standing instructions and current Board. Decide whether useful attention or follow-up is warranted. Coordinate work elsewhere with its resident or a normal workspace chat; do not take over another workspace. Doing nothing is a valid outcome.\n`
  }
  await replaceDefinition(env, directory, path, text, context)
  return {
    workspaceId: home.workspaceId,
    path,
    enabled: everyMinutes !== null,
    created: !existing.ok,
  }
}
