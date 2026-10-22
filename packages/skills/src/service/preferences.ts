import type { SkillsPathsHost } from '@howaboua/howcode-sdk/skills-host'
import * as Schema from 'effect/Schema'
import type { SkillsPreferences, SkillsPreferencesUpdate } from '../contracts.js'
import { SkillsPreferencesSchema } from '../schema.js'

const legacyScanSourceIds = ['pi-user', 'pi-directory', 'agents-user', 'agents-directory']

export function createSkillsPreferences(host: SkillsPathsHost) {
  function validate(preferences: SkillsPreferences) {
    const sources = host.sources()
    for (const id of preferences.scanSourceIds) {
      if (!sources.some((source) => source.id === id))
        throw new Error(`Unknown skill scan source: ${id}`)
    }
    for (const scope of ['user', 'directory'] as const) {
      const id = preferences.installSourceIds[scope]
      if (!sources.some((source) => source.id === id && source.scope === scope))
        throw new Error(`Invalid ${scope} skill install destination: ${id}`)
    }
    return {
      scanSourceIds: [...new Set(preferences.scanSourceIds)],
      installSourceIds: preferences.installSourceIds,
    }
  }

  function read(): SkillsPreferences {
    const saved = host.readPreferences()
    if (saved !== undefined)
      return validate(Schema.decodeUnknownSync(SkillsPreferencesSchema)(JSON.parse(saved)))

    // Discovery previously included both conventions, regardless of the install-path toggle.
    const initial = validate({
      scanSourceIds: legacyScanSourceIds,
      installSourceIds: host.legacyInstallSourceIds(),
    })
    host.writePreferences(JSON.stringify(initial))
    return initial
  }

  function update(patch: SkillsPreferencesUpdate) {
    const current = read()
    const next = validate({
      scanSourceIds: patch.scanSourceIds ?? current.scanSourceIds,
      installSourceIds: patch.installSourceIds ?? current.installSourceIds,
    })
    host.writePreferences(JSON.stringify(next))
    return next
  }

  return { read, update }
}
