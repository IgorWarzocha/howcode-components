import type { PluginServiceContribution } from '@howaboua/howcode-sdk/plugins'
import * as Schema from 'effect/Schema'
import { SkillsPreferencesUpdateSchema } from '../schema.js'
import { createSkillsService } from '../service.js'

const directoryPath = Schema.optionalKey(Schema.NullOr(Schema.String))
const configuredRequest = Schema.Struct({ directoryPath })
const settingsUpdateRequest = Schema.Struct({
  ...SkillsPreferencesUpdateSchema.fields,
  directoryPath,
})
const searchRequest = Schema.Struct({
  query: Schema.optionalKey(Schema.NullOr(Schema.String)),
  limit: Schema.optionalKey(Schema.NullOr(Schema.Number)),
})
const installRequest = Schema.Struct({
  source: Schema.String,
  local: Schema.optionalKey(Schema.Boolean),
  directoryPath,
})
const removeRequest = Schema.Struct({ installedPath: Schema.String, directoryPath })

export const skillsServiceContribution = {
  create(host) {
    if (!host.skillsPaths) throw new Error('Skills management requires host path callbacks.')
    const instance = createSkillsService(host.skillsPaths)
    return {
      requests: {
        getSkillsSettings: async (payload: unknown) =>
          instance.service.getSkillsSettings(
            await Schema.decodeUnknownPromise(configuredRequest)(payload ?? {}),
          ),
        updateSkillsSettings: async (payload: unknown) =>
          instance.service.updateSkillsSettings(
            await Schema.decodeUnknownPromise(settingsUpdateRequest)(payload),
          ),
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
