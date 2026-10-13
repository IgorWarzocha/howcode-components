export const desktopQueryKeys = {
  configuredPiSkills: (directoryPath: string | null, chat: boolean) =>
    ['skills', 'configured', directoryPath, chat] as const,
  piSkillCatalog: (query: string, limit: number) => ['skills', 'catalog', query, limit] as const,
}
