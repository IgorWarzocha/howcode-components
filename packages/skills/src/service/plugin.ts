import type { PluginServiceContribution } from '@howaboua/howcode-sdk/plugins'
import * as Schema from 'effect/Schema'
import { createSkillsService } from '../service.js'

const directoryPath = Schema.optionalKey(Schema.NullOr(Schema.String))
const chat = Schema.optionalKey(Schema.Boolean)
const configuredRequest = Schema.Struct({ directoryPath, chat })
const searchRequest = Schema.Struct({
  query: Schema.optionalKey(Schema.NullOr(Schema.String)),
  limit: Schema.optionalKey(Schema.NullOr(Schema.Number)),
})
const installRequest = Schema.Struct({
  source: Schema.String,
  local: Schema.optionalKey(Schema.Boolean),
  directoryPath,
  chat,
})
const removeRequest = Schema.Struct({ installedPath: Schema.String, directoryPath, chat })

export const skillsServiceContribution = {
  create(host) {
    if (!host.skillsPaths) throw new Error('Skills management requires host path callbacks.')
    const instance = createSkillsService(host.skillsPaths)
    return {
      requests: {
        searchPiSkills: async (payload: unknown) =>
          instance.service.searchPiSkills(
            await Schema.decodeUnknownPromise(searchRequest)(payload ?? {}),
          ),
        listConfiguredPiSkills: async (payload: unknown) =>
          instance.service.listConfiguredPiSkills(
            await Schema.decodeUnknownPromise(configuredRequest)(payload ?? {}),
          ),
        installPiSkill: async (payload: unknown) =>
          instance.service.installPiSkill(
            await Schema.decodeUnknownPromise(installRequest)(payload),
          ),
        removePiSkill: async (payload: unknown) =>
          instance.service.removePiSkill(await Schema.decodeUnknownPromise(removeRequest)(payload)),
      },
      dispose: instance.dispose,
    }
  },
} satisfies PluginServiceContribution

export default skillsServiceContribution
