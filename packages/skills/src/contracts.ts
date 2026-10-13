import type { PiConfiguredSkillSchema, PiSkillMutationResultSchema } from './schema.js'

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
  searchPiSkills: (request?: {
    query?: string | null | undefined
    limit?: number | null | undefined
  }) => Promise<PiSkillCatalogPage>
  listConfiguredPiSkills: (request?: {
    directoryPath?: string | null | undefined
    chat?: boolean | undefined
  }) => Promise<PiConfiguredSkill[]>
  installPiSkill: (request: {
    source: string
    local?: boolean | undefined
    directoryPath?: string | null | undefined
    chat?: boolean | undefined
  }) => Promise<PiSkillMutationResult>
  removePiSkill: (request: {
    installedPath: string
    directoryPath?: string | null | undefined
    chat?: boolean | undefined
  }) => Promise<PiSkillMutationResult>
}
