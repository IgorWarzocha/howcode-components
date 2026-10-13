/** Host-owned directory selection, shell preferences and external navigation. */
export type SkillsRendererPort = {
  openUrl: (url: string) => Promise<boolean>
  useAgentsSkillsPaths: boolean
  onUseAgentsSkillsPathsChange: (enabled: boolean) => void
  directoryPath: string | null
  onSetDirectoryScopeActive: (active: boolean) => void
  onDirectoryTargetSelected?: (() => void) | undefined
  subscribeDirectoryTarget: (listener: () => void) => () => void
  onClose: () => void
}
