import { defineFeatureOperation } from '@howaboua/howcode-sdk/feature-operations'
import type {
  PluginConversation,
  PluginServiceContribution,
  PluginServiceHost,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
import * as Schema from 'effect/Schema'
import { type Bot, identityPatch, object, revision, string } from './contracts.js'
import { createResident } from './resident-service.js'
import { botStorage } from './storage.js'

const extensionName = 'workspace-bot-identity'
function create(host: PluginServiceHost): PluginServiceInstance {
  if (!(host.agent && host.conversations))
    throw new Error('Bots requires conversation and data-directory ports.')
  const conversations = host.conversations
  const storage = botStorage(host.agent.dataDirectory)
  let queue: Promise<unknown> = Promise.resolve()
  let closed = false
  const handoffs = new Map<string, Promise<{ mainConversationId: string }>>()
  const participationWarnings = new Map<string, string>()
  function serial<T>(run: () => Promise<T>): Promise<T> {
    if (closed) return Promise.reject(new Error('Bots is closed.'))
    const result = queue.then(run)
    queue = result.catch(() => undefined)
    return result
  }
  const resident = createResident(host, serial, async (workspaceId) =>
    Boolean((await find(workspaceId))?.registered),
  )
  async function find(workspaceId: string) {
    return (await storage.load()).find((bot) => bot.workspaceId === workspaceId)
  }
  async function registered(workspaceId: string) {
    const bot = await find(workspaceId)
    if (!bot?.registered) throw new Error('No bot inhabits this workspace.')
    return bot
  }
  async function save(bot: Bot) {
    await storage.save(bot)
    host.publishEvent({ type: 'bots', workspaceId: bot.workspaceId })
    return bot
  }
  function requireBoard() {
    if (!host.board) throw new Error('Board is unavailable. Restore it to use resident families.')
    return host.board
  }
  async function currentMain(bot: Bot): Promise<PluginConversation> {
    if (!bot.mainConversationId)
      throw new Error('Main conversation is unavailable. Create its main through Manage.')
    let main: PluginConversation
    try {
      main = await conversations.get(bot.mainConversationId)
    } catch (cause) {
      throw new Error(
        'Main conversation is unavailable. Use Manage → Create replacement main to recover; existing chats are preserved.',
        { cause },
      )
    }
    if (main.workspaceId !== bot.workspaceId)
      throw new Error(
        'Main conversation moved to another workspace. Use Manage → Create replacement main to recover.',
      )
    return main
  }
  async function familyAnchor(bot: Bot) {
    const board = requireBoard()
    // Legacy identities follow the actual continuing Board, not historical chat order.
    const anchor =
      bot.familyAnchorConversationId ??
      (bot.mainConversationId
        ? (await board.family(bot.mainConversationId))?.anchorConversationId
        : null)
    if (!anchor)
      throw new Error(
        'Resident family anchor is unavailable. Existing chats and Boards are preserved.',
      )
    try {
      await conversations.get(anchor)
      const family = await board.family(anchor)
      if (family?.anchorConversationId !== anchor)
        throw new Error('The saved anchor is no longer a Board root.')
    } catch (cause) {
      throw new Error(
        `Resident family anchor ${anchor} is unavailable. Restore its original conversation; a replacement Board will not be created.`,
        { cause },
      )
    }
    return anchor
  }
  async function designateMain(main: PluginConversation, anchorConversationId: string) {
    const board = requireBoard()
    try {
      if ((await board.family(main.id))?.anchorConversationId !== anchorConversationId)
        await board.enrol({ conversationId: main.id, anchorConversationId })
      await board.designateResident({ anchorConversationId, conversationId: main.id })
    } catch (cause) {
      throw new Error(
        `Resident conversation ${main.id} was preserved, but family setup is incomplete. Open its main again to retry.`,
        { cause },
      )
    }
  }
  async function mainBoardParticipation(
    bot: Bot,
    conversationId: string,
    action: 'grant' | 'revoke',
  ) {
    const installation = await resident.resolve()
    if (!installation) return
    if (installation.role !== 'installation')
      throw new Error('The main Board target is not the installation assistant.')
    const board = requireBoard()
    const target = {
      anchorConversationId: installation.familyAnchorConversationId,
      conversationId,
    }
    if (action === 'revoke') {
      await board.revokeParticipation(target)
      return
    }
    const participation = {
      ...target,
      // Native family anchors are unique and survive replacement/identity edits.
      agentName: `/root/workspace-${await familyAnchor(await registered(bot.workspaceId))}`,
    }
    await board.grantParticipation(participation)
    participationWarnings.delete(bot.workspaceId)
  }
  async function ensureMain(bot: Bot, replace = false) {
    requireBoard()
    const anchor =
      bot.familyAnchorConversationId || bot.mainConversationId ? await familyAnchor(bot) : null
    const created = replace || !bot.mainConversationId
    // Revoke before changing the saved pointer: a crash must not orphan the old grant.
    if (replace && bot.mainConversationId)
      await mainBoardParticipation(bot, bot.mainConversationId, 'revoke')
    const main = created
      ? await conversations.create(bot.workspaceId, { purpose: 'resident' })
      : await currentMain(bot)
    const familyAnchorConversationId = anchor ?? main.id
    // Persist the native ID before configuration, so retries repair this chat rather than create another.
    if (
      bot.mainConversationId !== main.id ||
      bot.familyAnchorConversationId !== familyAnchorConversationId
    )
      await save({
        ...bot,
        mainConversationId: main.id,
        familyAnchorConversationId,
        revision: bot.revision + 1,
      })
    await designateMain(main, familyAnchorConversationId)
    await mainBoardParticipation(bot, main.id, 'grant')
    if (created) await conversations.selectExtension(main.id, extensionName, true)
    return main
  }
  async function resolveWorkspaceAgent(workspaceId: string) {
    const installation = await resident.resolve(workspaceId)
    const bot = await find(workspaceId)
    if (installation && bot?.registered)
      throw new Error(
        'This workspace has conflicting installation and workspace residents. Resolve its ownership before continuing.',
      )
    if (installation) return installation
    if (!bot?.registered) return undefined
    const main = await currentMain(bot)
    const familyAnchorConversationId = await familyAnchor(bot)
    if ((await requireBoard().family(main.id))?.anchorConversationId !== familyAnchorConversationId)
      throw new Error(
        'Main conversation family setup is incomplete. Open its main through Manage to retry.',
      )
    return {
      mainConversationId: main.id,
      acceptsNewWork: bot.active,
      name: bot.name,
      familyAnchorConversationId,
      role: 'workspace' as const,
    }
  }
  async function botForConversation(conversationId: string) {
    if (await resident.owns(conversationId)) return undefined
    const workspaceId = await workspaceFor(conversationId)
    const bot = workspaceId ? await find(workspaceId) : undefined
    if (!bot?.registered) return undefined
    if (!(bot.familyAnchorConversationId || bot.mainConversationId)) return undefined
    const family = await requireBoard().family(conversationId)
    if (
      bot.familyAnchorConversationId &&
      family?.anchorConversationId !== bot.familyAnchorConversationId
    )
      return undefined
    const anchor = await familyAnchor(bot)
    return family?.anchorConversationId === anchor ? bot : undefined
  }
  async function workspaceFor(conversationId: string) {
    return (await conversations.get(conversationId)).workspaceId
  }
  function resolveResident(workspaceId?: string) {
    return workspaceId === undefined ? resident.resolve() : resolveWorkspaceAgent(workspaceId)
  }
  async function reconcileParticipation(bot: Bot) {
    if (!(bot.registered && bot.mainConversationId)) return
    try {
      await mainBoardParticipation(bot, bot.mainConversationId, 'grant')
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      participationWarnings.set(
        bot.workspaceId,
        `Workspace ${bot.workspaceId} (${bot.name}) cannot participate on the main Board: ${detail}`,
      )
    }
  }
  const requests = {
    ...resident.requests,
    'resident-view': async () => {
      const view = await resident.requests['resident-view']()
      return { ...view, warnings: [...view.warnings, ...participationWarnings.values()] }
    },
    'resident-setup': async (payload: unknown) => {
      const configured = await resident.requests['resident-setup'](payload)
      // Existing residents predate the main home; grant only their designated mains,
      // never sweep their historical conversations into the installation family.
      await serial(async () => {
        // The main setup must be valid; unrelated workspace failures remain local.
        await resident.resolve()
        for (const bot of await storage.load()) await reconcileParticipation(bot)
      })
      return configured
    },
    'resident-resolve': (payload: unknown) =>
      serial(() => {
        const input = object(payload)
        return resolveResident(
          input.workspaceId === undefined ? undefined : string(input.workspaceId, 'workspace'),
        )
      }),
    view: (payload: unknown) =>
      serial(async () => {
        const input = object(payload)
        const conversationId =
          input.conversationId === undefined ? null : string(input.conversationId, 'conversation')
        const bot = conversationId
          ? await botForConversation(conversationId)
          : await find(string(input.workspaceId, 'workspace'))
        return {
          bot: bot?.registered ? bot : null,
          isMain: bot?.mainConversationId === conversationId,
        }
      }),
    create: (payload: unknown) =>
      serial(async () => {
        const input = object(payload)
        const workspaceId = string(input.workspaceId, 'workspace')
        if (!(await conversations.workspaces()).some((workspace) => workspace.id === workspaceId))
          throw new Error('Workspace not found.')
        if (await resident.resolve(workspaceId))
          throw new Error(
            'This workspace is home to the installation assistant. Choose another workspace for a local bot.',
          )
        requireBoard()
        const previous = await find(workspaceId)
        if (previous?.registered) throw new Error('This workspace already has a bot.')
        const bot = await save({
          workspaceId,
          name: string(input.name, 'name'),
          instructions: string(input.instructions, 'instructions', true),
          avatar: string(input.avatar, 'avatar', true),
          registered: true,
          active: true,
          familyAnchorConversationId: previous?.familyAnchorConversationId ?? null,
          mainConversationId: previous?.mainConversationId ?? null,
          revision: (previous?.revision ?? 0) + 1,
        })
        await ensureMain(bot)
        return registered(workspaceId)
      }),
    edit: (payload: unknown) =>
      serial(async () => {
        const input = object(payload)
        const bot = await registered(string(input.workspaceId, 'workspace'))
        if (revision(input.revision) !== bot.revision)
          throw new Error('Identity changed. Read the current identity and retry.')
        return save({
          ...bot,
          ...identityPatch(input.patch),
          revision: bot.revision + 1,
        })
      }),
    lifecycle: (payload: unknown) =>
      serial(async () => {
        const input = object(payload)
        const bot = await registered(string(input.workspaceId, 'workspace'))
        if (revision(input.revision) !== bot.revision)
          throw new Error('Identity changed. Refresh and retry.')
        const action = string(input.action, 'action')
        if (!['activate', 'deactivate', 'remove'].includes(action))
          throw new Error('Invalid lifecycle action.')
        if (action === 'remove' && bot.mainConversationId)
          await mainBoardParticipation(bot, bot.mainConversationId, 'revoke')
        if (action === 'remove' && (bot.familyAnchorConversationId || bot.mainConversationId))
          await requireBoard().designateResident({
            anchorConversationId: await familyAnchor(bot),
            conversationId: null,
          })
        const next = await save({
          ...bot,
          active: action === 'activate',
          registered: action !== 'remove',
          revision: bot.revision + 1,
        })
        return next
      }),
    main: (payload: unknown) =>
      serial(async () => {
        const input = object(payload)
        const bot = await registered(string(input.workspaceId, 'workspace'))
        if (input.replace === true) {
          if (!bot.active) throw new Error('Activate the bot before creating a replacement main.')
          if (revision(input.revision) !== bot.revision)
            throw new Error('Identity changed. Refresh and retry.')
        }
        if (!(bot.mainConversationId || bot.active))
          throw new Error('Activate the bot before creating its main conversation.')
        return ensureMain(bot, input.replace === true)
      }),
    memorise: (payload: unknown) => {
      const sourceConversationId = string(object(payload).conversationId, 'conversation')
      if (closed) return Promise.reject(new Error('Bots is closed.'))
      if (handoffs.has(sourceConversationId))
        return Promise.reject(new Error('This conversation is already being memorised.'))
      const handoff = (async () => {
        if (await resident.owns(sourceConversationId))
          throw new Error(
            'Assistant conversations use their selected Notes and Board tools, not workspace-bot memorisation.',
          )
        const admitted = await serial(async () => {
          const bot = await botForConversation(sourceConversationId)
          if (!bot) throw new Error('This conversation is not in the workspace resident family.')
          if (!bot.active) throw new Error('Bot is inactive; no new handoffs are accepted.')
          if (bot.mainConversationId === sourceConversationId)
            throw new Error('The main conversation cannot memorise itself.')
          const main = await ensureMain(bot)
          return { bot, main }
        })
        const text = await conversations.compactContext(sourceConversationId)
        if (!text.trim()) throw new Error('There is no context to memorise.')
        const liveMain = await conversations.get(admitted.main.id)
        if (liveMain.workspaceId !== admitted.bot.workspaceId)
          throw new Error('Main conversation moved during compaction; no context was written.')
        await conversations.writeContext({
          conversationId: admitted.main.id,
          sourceConversationId,
          label: `Memorise · ${admitted.bot.name}`,
          text,
        })
        return { mainConversationId: admitted.main.id }
      })().finally(() => {
        handoffs.delete(sourceConversationId)
      })
      handoffs.set(sourceConversationId, handoff)
      return handoff
    },
  }
  return {
    bindRuntime: resident.bindRuntime,
    workspaceAgent: (workspaceId?: string) => serial(() => resolveResident(workspaceId)),
    conversationCreated: (conversation: PluginConversation) =>
      serial(async () => {
        if (!conversation.workspaceId) return
        const agent = await resolveWorkspaceAgent(conversation.workspaceId)
        if (!agent) return
        await requireBoard().enrol({
          conversationId: conversation.id,
          anchorConversationId: agent.familyAnchorConversationId,
        })
        if (agent.role === 'workspace')
          await conversations.selectExtension(conversation.id, extensionName, true)
      }),
    operations: [
      defineFeatureOperation({
        name: 'bots.resident.resolve',
        description:
          'Locate the existing installation assistant or a workspace resident without creating chats or residents.',
        capability: 'howcode.app-control',
        mcp: true,
        schema: Schema.Struct({ workspaceId: Schema.optionalKey(Schema.NonEmptyString) }),
        execute: ({ workspaceId }) =>
          serial(async () => (await resolveResident(workspaceId)) ?? null),
      }),
    ],
    requests,
    extensions: [
      resident.extension,
      {
        name: extensionName,
        sections: [
          {
            key: 'workspace-bot',
            // Identity reads must not wait on source-turn tool execution or compaction.
            render: async (input) => {
              const bot = await botForConversation(String(input.conversationId))
              if (!bot) return undefined
              return `You are ${bot.name}, the bot inhabiting this workspace. This identity is shared across its conversation family. Record useful work and decisions on your local Board when selected; use deliberate Notes lookups rather than copying other agents' context.\n${bot.instructions}`
            },
          },
        ],
      },
    ],
    beforeInput: (conversationId: string) =>
      serial(async () => {
        const bot = await botForConversation(conversationId)
        if (!bot) return
        if (!bot.active)
          throw new Error(`${bot.name} is inactive. Activate the workspace bot to start new work.`)
      }),
    tools: [
      ...resident.tools,
      {
        name: 'workspace_bot',
        description:
          'Read or edit your workspace identity. JSON: {action:"read"} or {action:"edit",revision,patch:{name?,instructions?,avatar?}}.',
        execute: async (input: string, context: { conversationId: string }) => {
          try {
            const request = object(JSON.parse(input))
            if (await resident.owns(context.conversationId))
              throw new Error(
                'This is the installation assistant, not a workspace bot. Edit its identity through Assistant settings.',
              )
            const workspaceId = await workspaceFor(context.conversationId)
            if (!workspaceId) throw new Error('Conversation has no workspace bot.')
            if (!(await botForConversation(context.conversationId)))
              throw new Error('Conversation is not in the workspace resident family.')
            if (request.action === 'read')
              return { text: JSON.stringify(await serial(() => registered(workspaceId))) }
            if (request.action !== 'edit') throw new Error('Expected read or edit.')
            return {
              text: JSON.stringify(
                await requests.edit({
                  workspaceId,
                  revision: request.revision,
                  patch: request.patch,
                }),
              ),
            }
          } catch (error) {
            return { text: error instanceof Error ? error.message : String(error), isError: true }
          }
        },
      },
    ],
    dispose: async () => {
      closed = true
      await queue
      await Promise.allSettled(handoffs.values())
      resident.dispose()
    },
  } satisfies PluginServiceInstance
}
export default { create } satisfies PluginServiceContribution
