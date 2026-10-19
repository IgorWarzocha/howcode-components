import type {
  PluginConversation,
  PluginServiceContribution,
  PluginServiceHost,
  PluginServiceInstance,
} from '@howaboua/howcode-sdk/plugins'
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
  function serial<T>(run: () => Promise<T>): Promise<T> {
    if (closed) return Promise.reject(new Error('Bots is closed.'))
    const result = queue.then(run)
    queue = result.catch(() => undefined)
    return result
  }
  const resident = createResident(host, serial)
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
  async function selectWorkspace(workspaceId: string) {
    for (const chat of await conversations.list(workspaceId))
      await conversations.selectExtension(chat.id, extensionName, true)
  }
  async function ensureMain(bot: Bot) {
    if (bot.mainConversationId) {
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
    const chat = await conversations.create(bot.workspaceId)
    await save({ ...bot, mainConversationId: chat.id, revision: bot.revision + 1 })
    await conversations.selectExtension(chat.id, extensionName, true)
    return chat
  }
  async function workspaceFor(conversationId: string) {
    return (await conversations.get(conversationId)).workspaceId
  }
  const requests = {
    ...resident.requests,
    view: (payload: unknown) =>
      serial(async () => {
        const input = object(payload)
        const conversationId =
          input.conversationId === undefined ? null : string(input.conversationId, 'conversation')
        if (await resident.owns(conversationId)) return { bot: null, isMain: false }
        const workspaceId = conversationId
          ? await workspaceFor(conversationId)
          : string(input.workspaceId, 'workspace')
        const bot = workspaceId ? await find(workspaceId) : undefined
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
        const previous = await find(workspaceId)
        if (previous?.registered) throw new Error('This workspace already has a bot.')
        const bot = await save({
          workspaceId,
          name: string(input.name, 'name'),
          instructions: string(input.instructions, 'instructions', true),
          avatar: string(input.avatar, 'avatar', true),
          registered: true,
          active: true,
          mainConversationId: previous?.mainConversationId ?? null,
          revision: (previous?.revision ?? 0) + 1,
        })
        await ensureMain(bot)
        await selectWorkspace(workspaceId)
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
        const next = await save({
          ...bot,
          active: action === 'activate',
          registered: action !== 'remove',
          revision: bot.revision + 1,
        })
        if (action === 'activate') await selectWorkspace(bot.workspaceId)
        return next
      }),
    main: (payload: unknown) =>
      serial(async () => {
        const input = object(payload)
        let bot = await registered(string(input.workspaceId, 'workspace'))
        if (input.replace === true) {
          if (!bot.active) throw new Error('Activate the bot before creating a replacement main.')
          if (revision(input.revision) !== bot.revision)
            throw new Error('Identity changed. Refresh and retry.')
          bot = await save({ ...bot, mainConversationId: null, revision: bot.revision + 1 })
        }
        if (!(bot.mainConversationId || bot.active))
          throw new Error('Activate the bot before creating its main conversation.')
        return ensureMain(bot)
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
          const workspaceId = await workspaceFor(sourceConversationId)
          if (!workspaceId) throw new Error('Conversation has no workspace.')
          const bot = await registered(workspaceId)
          if (!bot.active) throw new Error('Bot is inactive; no new handoffs are accepted.')
          if (bot.mainConversationId === sourceConversationId)
            throw new Error('The main conversation cannot memorise itself.')
          const main = await ensureMain(bot)
          return { bot, main }
        })
        const text = await conversations.compactContext(sourceConversationId)
        if (!text.trim()) throw new Error('There is no context to memorise.')
        const currentMain = await conversations.get(admitted.main.id)
        if (currentMain.workspaceId !== admitted.bot.workspaceId)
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
    workspaceAgent: (workspaceId: string) =>
      serial(async () => {
        const bot = await find(workspaceId)
        if (!bot?.registered) return undefined
        if (!bot.mainConversationId)
          throw new Error(
            'Main conversation is unavailable. Create its main conversation through Manage.',
          )
        // This capability is read-only: ensureMain may create, so never use it here.
        const main = await conversations.get(bot.mainConversationId)
        if (main.workspaceId !== workspaceId)
          throw new Error(
            'Main conversation moved to another workspace. Create a replacement through Manage.',
          )
        return { mainConversationId: main.id, acceptsNewWork: bot.active }
      }),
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
              if (await resident.owns(String(input.conversationId))) return undefined
              const workspaceId = await workspaceFor(String(input.conversationId))
              const bot = workspaceId ? await find(workspaceId) : undefined
              if (!bot?.registered) return undefined
              return `You are ${bot.name}, the bot inhabiting this workspace. This identity is shared across its conversations.\n${bot.instructions}`
            },
          },
        ],
      },
    ],
    beforeInput: (conversationId: string) =>
      serial(async () => {
        if (await resident.owns(conversationId)) return
        const workspaceId = await workspaceFor(conversationId)
        const bot = workspaceId ? await find(workspaceId) : undefined
        if (!bot?.registered) return
        if (!bot.active)
          throw new Error(`${bot.name} is inactive. Activate the workspace bot to start new work.`)
        await conversations.selectExtension(conversationId, extensionName, true)
      }),
    tools: [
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
