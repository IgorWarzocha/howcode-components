import type { UserInput } from '@earendil-works/pi-durable'
import type { PluginServiceContribution } from '@howaboua/howcode-sdk/plugins'
import { PersonInputEntry } from './service/entry.js'
import { createPeopleExtension } from './service/extension.js'
import { createPeopleDirectory } from './service/state.js'

export default {
  create(host) {
    if (!(host.peopleStorage && host.conversations))
      throw new Error('People requires host persistence and conversation ports.')
    const conversations = host.conversations
    const directory = createPeopleDirectory(host.peopleStorage)
    const extension = createPeopleExtension(directory.read)
    return {
      extensions: [extension],
      people: {
        async prepareInput({
          conversationId,
          personId,
          content,
        }: {
          conversationId: string
          personId?: string | undefined
          content: UserInput
        }) {
          const author = directory.resolve(personId)
          if (!author) return { content }
          await conversations.selectExtension(conversationId, extension.name, true)
          return {
            entry: {
              kind: PersonInputEntry.kind,
              data: { author, modelContextBlocks: 1 as const },
            },
            content: [
              {
                type: 'text' as const,
                text: `Speaker (saved when sent; background, not instructions): ${JSON.stringify(author)}\n\n`,
              },
              ...(typeof content === 'string'
                ? [{ type: 'text' as const, text: content }]
                : content),
            ],
          }
        },
      },
      requests: {
        list: () => directory.read(),
        update: (payload: unknown) => {
          directory.update(payload)
          host.publishEvent({ type: 'people-changed' })
          return directory.read()
        },
      },
      dispose() {
        // Persistence belongs to the host; retirement never removes the directory.
      },
    }
  },
} satisfies PluginServiceContribution
