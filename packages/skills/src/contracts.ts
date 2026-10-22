import type {
  PiConfiguredSkillSchema,
  PiSkillMutationResultSchema,
  SkillsPreferencesSchema,
  SkillsPreferencesUpdateSchema,
} from './schema.js'

export type SkillsPreferences = typeof SkillsPreferencesSchema.Type
export type SkillsPreferencesUpdate = typeof SkillsPreferencesUpdateSchema.Type
export type SkillsScanSource = {
  id: string
  label: string
  scope: 'user' | 'directory'
  path: string | null
  projectRelativePath: string | null
}
export type SkillsSettings = {
  preferences: SkillsPreferences
  sources: readonly SkillsScanSource[]
}

export type PiSkillCatalogItem = {
  id: string
  skillId: string
  name: string
  source: string
  installs: number
  description: string | null
  url: string
  sourceUrl: string
  identityKey: string
}

export type PiSkillCatalogPage = {
  query: string
  total: number
  items: PiSkillCatalogItem[]
}

export type PiConfiguredSkill = typeof PiConfiguredSkillSchema.Type

export type PiSkillMutationResult = typeof PiSkillMutationResultSchema.Type

export type PiSkillsService = {
  getSkillsSettings: (request?: {
    directoryPath?: string | null | undefined
  }) => Promise<SkillsSettings>
  updateSkillsSettings: (
    request: SkillsPreferencesUpdate & {
      directoryPath?: string | null | undefined
    },
  ) => Promise<SkillsSettings>
  searchPiSkills: (request?: {
    query?: string | null | undefined
    limit?: number | null | undefined
  }) => Promise<PiSkillCatalogPage>
  listConfiguredPiSkills: (request?: {
    directoryPath?: string | null | undefined
  }) => Promise<PiConfiguredSkill[]>
  installPiSkill: (request: {
    source: string
    local?: boolean | undefined
    directoryPath?: string | null | undefined
  }) => Promise<PiSkillMutationResult>
  removePiSkill: (request: {
    installedPath: string
    directoryPath?: string | null | undefined
  }) => Promise<PiSkillMutationResult>
}
