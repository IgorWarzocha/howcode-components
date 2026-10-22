export const desktopQueryKeys = {
  skillsSettings: (directoryPath: string | null) => ['skills', 'settings', directoryPath] as const,
  configuredPiSkills: (directoryPath: string | null) =>
    ['skills', 'configured', directoryPath] as const,
  piSkillCatalog: (query: string, limit: number) => ['skills', 'catalog', query, limit] as const,
}
